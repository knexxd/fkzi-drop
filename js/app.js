/* =========================================================
   App core: state, accounts, money, router, pages
   All data is stored in the browser (localStorage).
   ========================================================= */
(function () {
  'use strict';

  const LS_USERS = 'aurum_users';
  const LS_SESSION = 'aurum_session';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // simple non-cryptographic hash (demo project only!)
  function hashPass(p) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    const s = 'aurum$' + p;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
  }

  const App = {
    lang: localStorage.getItem('aurum_lang') || 'en',
    cur: localStorage.getItem('aurum_cur') || 'USD',
    username: localStorage.getItem(LS_SESSION) || null,
    busy: false,          // true while a game round is running (blocks lang/currency switch)
    cleanup: null,        // called when leaving a page
    filter: { cat: 'all', provider: 'all', q: '' },
    sound: localStorage.getItem('aurum_sound') !== 'off',
    $, $$, esc
  };
  window.App = App;

  /* ---------------- i18n ---------------- */
  App.t = function (key, vars) {
    let s = (I18N[App.lang] && I18N[App.lang][key]) || I18N.en[key] || key;
    if (vars) Object.keys(vars).forEach(k => { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  };
  const t = App.t;

  /* ---------------- money ---------------- */
  App.rate = () => (App.cur === 'UAH' ? SITE.uahRate : 1);
  App.toUSD = (v) => v / App.rate();
  App.fromUSD = (usd) => usd * App.rate();
  App.fmt = function (usd, opts = {}) {
    const v = App.fromUSD(usd);
    const dec = opts.dec !== undefined ? opts.dec : 2;
    const num = v.toLocaleString(App.lang === 'uk' ? 'uk-UA' : 'en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    return App.cur === 'UAH' ? num + ' ₴' : '$' + num;
  };
  App.fmtShort = function (usd) {
    const v = App.fromUSD(usd);
    const num = v.toLocaleString(App.lang === 'uk' ? 'uk-UA' : 'en-US', { notation: 'compact', maximumFractionDigits: 2 });
    return App.cur === 'UAH' ? num + ' ₴' : '$' + num;
  };
  App.fmtCur = (v) => App.fmt(App.toUSD(v), { dec: v % 1 ? 2 : 0 });
  App.curSymbol = () => (App.cur === 'UAH' ? '₴' : '$');
  App.betLevels = () => (App.cur === 'UAH'
    ? [2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]
    : [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 250]);
  App.maxBet = () => (App.cur === 'UAH' ? 1000000 : 25000); // limit for a custom bet

  /* ---------------- accounts ---------------- */
  App.users = () => JSON.parse(localStorage.getItem(LS_USERS) || '{}');
  App.saveUsers = (u) => localStorage.setItem(LS_USERS, JSON.stringify(u));
  App.user = function () {
    if (!App.username) return null;
    return App.users()[App.username.toLowerCase()] || null;
  };
  App.updateUser = function (fn) {
    const all = App.users();
    const key = App.username.toLowerCase();
    if (!all[key]) return null;
    fn(all[key]);
    App.saveUsers(all);
    return all[key];
  };

  function newUser(name, email, pass) {
    return {
      name, email, pass: hashPass(pass), created: Date.now(),
      balance: SITE.startBalanceUSD,
      stats: { bets: 0, wagered: 0, won: 0, biggest: 0, biggestGame: '' },
      history: [], tx: [{ type: 'tx_bonus', amount: SITE.startBalanceUSD, t: Date.now() }],
      lastDaily: 0, lastWheel: 0, rakeback: 0, promos: []
    };
  }

  App.register = function (name, email, pass) {
    const all = App.users();
    const key = name.toLowerCase();
    if (all[key]) return t('err_user_exists');
    all[key] = newUser(name, email, pass);
    App.saveUsers(all);
    App.login(name, pass);
    toast(t('welcome_new', { amount: App.fmt(SITE.startBalanceUSD) }), 'ok');
    return null;
  };
  App.login = function (name, pass) {
    const u = App.users()[name.toLowerCase()];
    if (!u || u.pass !== hashPass(pass)) return t('err_bad_login');
    App.username = u.name;
    localStorage.setItem(LS_SESSION, u.name);
    renderChrome();
    route();
    return null;
  };
  App.askLogout = function () {
    if (App.busy) { toast(App.lang === 'uk' ? 'Зачекайте завершення раунду' : 'Wait until the round ends', 'err'); return; }
    App.confirm(t('logout_confirm'), App.logout, '🚪');
  };
  App.logout = function () {
    App.username = null;
    localStorage.removeItem(LS_SESSION);
    renderChrome();
    location.hash = '#/';
  };

  /* balance changes. returns false if not enough money */
  App.balance = () => (App.user() ? App.user().balance : 0);
  App.canAfford = (usd) => App.balance() + 1e-9 >= usd;
  App.addBalance = function (usd, txType) {
    const u = App.updateUser(u => {
      u.balance = Math.max(0, Math.round((u.balance + usd) * 1e6) / 1e6);
      if (txType) {
        u.tx.unshift({ type: txType, amount: usd, t: Date.now() });
        u.tx = u.tx.slice(0, 100);
      }
    });
    updateBalanceUI(usd >= 0 ? 'up' : 'down');
    return u;
  };
  // place a bet: debit + stats + rakeback
  App.placeBet = function (usd) {
    if (!App.user()) { App.openAuth('login'); toast(t('err_login_first'), 'err'); return false; }
    if (!App.canAfford(usd)) { insufficient(); return false; }
    const lvl = App.vipLevel();
    App.updateUser(u => {
      u.balance = Math.round((u.balance - usd) * 1e6) / 1e6;
      u.stats.bets++;
      u.stats.wagered += usd;
      u.rakeback += usd * lvl.rakeback;
    });
    updateBalanceUI('down');
    return true;
  };
  // credit a win and log the round in history
  App.settle = function (gameId, betUSD, winUSD, note) {
    const g = GAMES.find(x => x.id === gameId);
    App.updateUser(u => {
      u.balance = Math.round((u.balance + winUSD) * 1e6) / 1e6;
      u.stats.won += winUSD;
      if (winUSD > u.stats.biggest) { u.stats.biggest = winUSD; u.stats.biggestGame = g ? g.name : gameId; }
      u.history.unshift({ g: gameId, bet: betUSD, win: winUSD, t: Date.now(), note: note || '' });
      u.history = u.history.slice(0, 150);
    });
    if (winUSD > 0) updateBalanceUI('up');
    if (winUSD >= 20 && betUSD > 0 && winUSD / betUSD >= 10 || note === 'FS' && winUSD > 0) {
      pushWin(App.username, g, winUSD, true);
    }
  };
  function insufficient() {
    toast(t('insufficient'), 'err');
  }

  App.vipLevel = function (wagered) {
    const w = wagered !== undefined ? wagered : (App.user() ? App.user().stats.wagered : 0);
    let lvl = VIP_LEVELS[0];
    VIP_LEVELS.forEach(l => { if (w >= l.min) lvl = l; });
    return lvl;
  };

  /* ---------------- UI helpers ---------------- */
  function toast(msg, type) {
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; }, 3200);
    setTimeout(() => el.remove(), 3600);
  }
  App.toast = toast;

  App.modal = function (html, opts = {}) {
    App.closeModal();
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${opts.wide ? 'wide' : ''}">${html}</div>`;
    bg.addEventListener('mousedown', e => { if (e.target === bg && !opts.locked) App.closeModal(); });
    $('#modalRoot').appendChild(bg);
    $$('[data-close]', bg).forEach(b => b.addEventListener('click', App.closeModal));
    return bg;
  };
  App.closeModal = () => { $('#modalRoot').innerHTML = ''; };

  App.confirm = function (text, onYes, icon) {
    const m = App.modal(`<div class="modal-body center" style="padding-top:30px">
      <div style="font-size:50px;margin-bottom:10px">${icon || "🎁"}</div>
      <h3 style="margin-bottom:20px">${text}</h3>
      <div class="row" style="justify-content:center">
        <button class="btn btn-ghost" data-close>${t('cancel')}</button>
        <button class="btn btn-gold" id="cfYes">${t('confirm')}</button></div></div>`);
    $('#cfYes', m).onclick = () => { App.closeModal(); onYes(); };
  };

  function updateBalanceUI(dir) {
    const el = $('#balAmt');
    if (!el) return;
    const bal = App.balance();
    // phones: big numbers are shortened in the header so it always fits (e.g. $1.01M)
    const short = window.innerWidth <= 560 && App.fromUSD(bal) >= 100000;
    const txt = short ? App.fmtShort(bal) : App.fmt(bal);
    el.innerHTML = `<small>${t('balance')} · ${t('demo_badge')}</small><span class="amt-val" title="${App.fmt(bal)}">${txt}</span>`;
    el.classList.remove('flash-up', 'flash-down');
    void el.offsetWidth;
    if (dir) el.classList.add(dir === 'up' ? 'flash-up' : 'flash-down');
    document.dispatchEvent(new CustomEvent('balance'));
  }
  App.updateBalanceUI = updateBalanceUI;

  /* ---------------- sound (WebAudio synth, no files) ---------------- */
  let actx = null;
  App.beep = function (freq, dur = 0.08, type = 'sine', vol = 0.05, delay = 0) {
    if (!App.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = freq;
      const st = actx.currentTime + delay;
      g.gain.setValueAtTime(vol, st);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(st); o.stop(st + dur + 0.02);
    } catch (e) { /* ignore */ }
  };
  App.jingle = function (big) {
    const notes = big ? [523, 659, 784, 1047, 1319] : [659, 784, 1047];
    notes.forEach((n, i) => App.beep(n, 0.18, 'triangle', 0.06, i * 0.09));
  };

  /* ---------------- game art ---------------- */
  App.gameArt = function (g) {
    if (g.icon) return `<span>${g.icon}</span>`;
    const s = g.symbols;
    const main = g.model === 'classic' ? s[6] : s[7];
    return `<span class="sub b">${s[g.model === 'classic' ? 5 : 6]}</span>${main}<span class="sub a">${s[g.model === 'classic' ? 4 : 5]}</span>`;
  };
  App.gameBg = (g) => `background: radial-gradient(circle at 50% 30%, ${g.colors[1]} 0%, ${g.colors[0]} 75%)`;
  App.providerName = (id) => (PROVIDERS.find(p => p.id === id) || {}).name || id;

  function gameCard(g) {
    const tags = (g.tags || []).filter(x => x !== 'original' || g.model).slice(0, 2)
      .map(x => `<span class="tag tag-${x}">${x === 'bonusbuy' ? 'BUY' : t(x)}</span>`).join('');
    return `<div class="game-card" data-game="${g.id}">
      <div class="gc-bg" style="${App.gameBg(g)}"></div>
      <div class="gc-tags">${tags}</div>
      <div class="gc-rtp">${RTP[g.model]}%</div>
      <div class="gc-art">${App.gameArt(g)}</div>
      <div class="gc-info"><div class="gc-name">${esc(g.name)}</div><div class="gc-prov">${esc(App.providerName(g.provider))}</div></div>
      <div class="gc-hover"><div class="play-circle">▶</div></div>
    </div>`;
  }
  function bindCards(root) {
    $$('[data-game]', root).forEach(c => c.addEventListener('click', () => { location.hash = '#/game/' + c.dataset.game; }));
  }

  /* ---------------- chrome: sidebar, header, footer ---------------- */
  function renderSidebar() {
    const r = currentRoute();
    const item = (href, ico, key, match) =>
      `<a class="nav-item ${match ? 'active' : ''}" href="${href}"><span class="ico">${ico}</span>${t(key)}</a>`;
    $('#sidebar').innerHTML = `
      <a class="logo" href="#/"><div class="logo-mark">${SITE.name[0]}</div><div class="logo-text">${SITE.name}<small>${SITE.tagline}</small></div></a>
      ${item('#/', '🏠', 'nav_home', r.page === 'home')}
      ${item('#/slots', '🎰', 'nav_slots', r.page === 'slots')}
      ${item('#/originals', '💣', 'nav_originals', r.page === 'originals')}
      ${item('#/providers', '🏢', 'nav_providers', r.page === 'providers')}
      <div class="nav-sep"></div>
      ${item('#/bonuses', '🎁', 'nav_bonuses', r.page === 'bonuses')}
      ${item('#/vip', '👑', 'nav_vip', r.page === 'vip')}
      ${App.user() ? item('#/wallet', '💳', 'wallet', r.page === 'wallet') : ''}
      ${App.user() ? item('#/profile', '👤', 'profile', r.page === 'profile') : ''}
      ${item('#/about', 'ℹ️', 'nav_about', r.page === 'about')}
      <div class="side-prefs">
        <div class="toggle-group"><button data-slang="en" class="${App.lang === 'en' ? 'on' : ''}">EN</button><button data-slang="uk" class="${App.lang === 'uk' ? 'on' : ''}">UA</button></div>
        <div class="toggle-group"><button data-scur="USD" class="${App.cur === 'USD' ? 'on' : ''}">$</button><button data-scur="UAH" class="${App.cur === 'UAH' ? 'on' : ''}">₴</button></div>
      </div>
      ${App.user() ? `<button class="nav-item nav-logout" id="sideLogout"><span class="ico">🚪</span>${t('logout')}</button>` : ''}
      <div class="sidebar-promo"><b>${t('hero1_title')}</b><p>${t('hero1_text', { amount: App.fmt(SITE.startBalanceUSD, { dec: 0 }) })}</p>
        <a class="btn btn-gold btn-sm" href="#/bonuses">${t('nav_bonuses')}</a></div>`;
    $$('#sidebar a').forEach(a => a.addEventListener('click', closeSidebar));
    const sl = $('#sideLogout');
    if (sl) sl.onclick = () => { closeSidebar(); App.askLogout(); };
    $$('[data-slang]').forEach(b => b.onclick = () => setPref('lang', b.dataset.slang));
    $$('[data-scur]').forEach(b => b.onclick = () => setPref('cur', b.dataset.scur));
  }
  function closeSidebar() { $('#sidebar').classList.remove('open'); $('#sidebarOverlay').classList.remove('open'); }

  function renderHeader() {
    const u = App.user();
    const lvl = App.vipLevel();
    $('#header').innerHTML = `
      <button class="burger" id="burger">☰</button>
      <div class="header-search"><input id="hdrSearch" placeholder="${t('search')}" value="${esc(App.filter.q)}"></div>
      <div class="header-right">
        <div class="toggle-group" title="${t('language')}">
          <button data-lang="en" class="${App.lang === 'en' ? 'on' : ''}">EN</button>
          <button data-lang="uk" class="${App.lang === 'uk' ? 'on' : ''}">UA</button></div>
        <div class="toggle-group" title="${t('currency')}">
          <button data-cur="USD" class="${App.cur === 'USD' ? 'on' : ''}">$ USD</button>
          <button data-cur="UAH" class="${App.cur === 'UAH' ? 'on' : ''}">₴ UAH</button></div>
        ${u ? `
          <div class="balance-pill"><div class="amt" id="balAmt"></div>
            <a class="btn btn-gold" href="#/wallet">＋ <span class="hide-sm">${t('deposit')}</span></a></div>
          <div class="user-menu-wrap">
            <button class="avatar" id="avatarBtn" title="${esc(u.name)}">${esc(u.name[0].toUpperCase())}<span class="lvl-dot" style="background:${lvl.color}"></span></button>
            <div class="user-menu" id="userMenu">
              <div class="um-head"><b>${esc(u.name)}</b><span style="color:${lvl.color}">${t('lvl_' + lvl.id)}</span></div>
              <a href="#/profile">👤 ${t('profile')}</a>
              <a href="#/wallet">💳 ${t('wallet')}</a>
              <a href="#/bonuses">🎁 ${t('nav_bonuses')}</a>
              <a href="#/profile/settings">⚙️ ${t('settings')}</a>
              <button class="um-logout" id="menuLogout">🚪 ${t('logout')}</button>
            </div>
          </div>
        ` : `
          <button class="btn btn-ghost" id="btnLogin">${t('login')}</button>
          <button class="btn btn-gold" id="btnReg">${t('register')}</button>`}
      </div>`;
    if (u) updateBalanceUI();
    if (u) {
      const menu = $('#userMenu');
      $('#avatarBtn').onclick = (e) => { e.stopPropagation(); menu.classList.toggle('open'); };
      $$('a', menu).forEach(a => a.addEventListener('click', () => menu.classList.remove('open')));
      $('#menuLogout').onclick = () => { menu.classList.remove('open'); App.askLogout(); };
    }
    $('#burger').onclick = () => { $('#sidebar').classList.add('open'); $('#sidebarOverlay').classList.add('open'); };
    $$('[data-lang]').forEach(b => b.onclick = () => setPref('lang', b.dataset.lang));
    $$('[data-cur]').forEach(b => b.onclick = () => setPref('cur', b.dataset.cur));
    const s = $('#hdrSearch');
    s.addEventListener('input', () => {
      App.filter.q = s.value;
      if (currentRoute().page !== 'slots') { location.hash = '#/slots'; setTimeout(() => { const x = $('#hdrSearch'); x.focus(); x.setSelectionRange(99, 99); }, 30); }
      else renderGamesList();
    });
    if (!u) {
      $('#btnLogin').onclick = () => App.openAuth('login');
      $('#btnReg').onclick = () => App.openAuth('register');
    }
  }

  function setPref(k, v) {
    if (App.busy) { toast(App.lang === 'uk' ? 'Зачекайте завершення раунду' : 'Wait until the round ends', 'err'); return; }
    if (k === 'lang') { App.lang = v; localStorage.setItem('aurum_lang', v); document.documentElement.lang = v === 'uk' ? 'uk' : 'en'; }
    if (k === 'cur') { App.cur = v; localStorage.setItem('aurum_cur', v); }
    renderChrome();
    route();
  }
  App.setPref = setPref;

  function renderFooter() {
    const owners = SITE.owners.map((o, i) => `<li>${i === 0 ? '👑 ' : '• '}<b>${esc(o[App.lang] || o.en)}</b> — ${t(o.role)}</li>`).join('');
    $('#footer').innerHTML = `
      <div class="footer-grid">
        <div><a class="logo" href="#/" style="padding-left:0"><div class="logo-mark">${SITE.name[0]}</div><div class="logo-text">${SITE.name}<small>${SITE.tagline}</small></div></a>
          <p>${t('footer_disc')}</p></div>
        <div><h4>${t('owners')}</h4><ul class="owners-list">${owners}</ul></div>
        <div><h4>${t('nav_home')}</h4>
          <p><a href="#/slots">${t('nav_slots')}</a> · <a href="#/originals">${t('nav_originals')}</a> · <a href="#/providers">${t('nav_providers')}</a></p>
          <p><a href="#/bonuses">${t('nav_bonuses')}</a> · <a href="#/vip">${t('nav_vip')}</a> · <a href="#/about">${t('nav_about')}</a></p>
          <p style="margin-top:10px">${t('footer_rg')}</p></div>
      </div>
      <div class="footer-bottom"><span>© ${new Date().getFullYear()} ${SITE.name} ${SITE.tagline}. ${t('rights')}</span>
        <span class="row"><span class="badge-18">18+</span> <span>🟢 <b id="online">${1200 + Math.floor(Math.random() * 400)}</b> ${t('players_online')}</span></span></div>`;
  }

  function renderChrome() {
    renderSidebar();
    renderHeader();
    renderFooter();
    $('#tickerLabel').textContent = t('live_wins');
    $$('#tickerTrack .win-chip').forEach(c => { c.querySelector('.wa').textContent = App.fmt(+c.dataset.usd); });
  }
  App.renderChrome = renderChrome;

  /* ---------------- auth modal ---------------- */
  App.openAuth = function (mode) {
    const isReg = mode === 'register';
    const m = App.modal(`
      <div class="auth-banner">🎰<b>${isReg ? t('hero1_text', { amount: App.fmt(SITE.startBalanceUSD, { dec: 0 }) }) : SITE.name + ' ' + SITE.tagline}</b></div>
      <div class="modal-head"><h3>${isReg ? t('register') : t('login')}</h3><button class="modal-x" data-close>✕</button></div>
      <form class="modal-body" id="authForm" autocomplete="off">
        <div class="field"><label>${t('username')}</label><input class="input" name="u" maxlength="16"></div>
        ${isReg ? `<div class="field"><label>${t('email')}</label><input class="input" name="e" type="email"></div>` : ''}
        <div class="field"><label>${t('password')}</label><input class="input" name="p" type="password"></div>
        ${isReg ? `<div class="field"><label>${t('confirm_password')}</label><input class="input" name="p2" type="password"></div>
        <label class="check"><input type="checkbox" name="agree"> ${t('agree_18')}</label>` : ''}
        <div class="form-error" id="authErr"></div>
        <button class="btn btn-gold btn-lg btn-block" type="submit">${isReg ? t('register') : t('login')}</button>
        <p class="center muted" style="margin-top:14px;font-size:14px">${isReg ? t('have_account') : t('no_account')}
          <a href="#" id="authSwitch" style="color:var(--gold);font-weight:700">${isReg ? t('login') : t('register')}</a></p>
      </form>`);
    $('#authSwitch', m).onclick = (e) => { e.preventDefault(); App.openAuth(isReg ? 'login' : 'register'); };
    $('[name=u]', m).focus();
    $('#authForm', m).onsubmit = (e) => {
      e.preventDefault();
      const f = e.target;
      const u = f.u.value.trim(), p = f.p.value;
      let err = null;
      if (!u || !p || (isReg && (!f.e.value.trim() || !f.p2.value))) err = t('err_fill');
      else if (isReg && !/^[A-Za-z0-9_]{3,16}$/.test(u)) err = t('err_user_short');
      else if (isReg && p.length < 4) err = t('err_pass_short');
      else if (isReg && p !== f.p2.value) err = t('err_pass_match');
      else if (isReg && !f.agree.checked) err = t('err_agree');
      if (!err) err = isReg ? App.register(u, f.e.value.trim(), p) : App.login(u, p);
      if (err) { $('#authErr', m).textContent = err; return; }
      if (!isReg) toast(t('welcome_back', { name: App.username }), 'ok');
      App.closeModal();
    };
  };

  /* ---------------- live wins ticker (simulated) ---------------- */
  const BOT_NAMES = ['dima_ua', 'kotyk777', 'sasha.k', 'lucky_max', 'olenka', 'vlad_pro', 'ihor99', 'nastya_win', 'bogdan', 'roma_slot',
    'katya.v', 'serhii_k', 'zhenya', 'artem_x', 'yulia', 'misha_bet', 'taras', 'andrii', 'sofia', 'denys'];
  function pushWin(name, g, usd, real) {
    const track = $('#tickerTrack');
    if (!track || !g) return;
    const masked = real ? name : name.slice(0, 3) + '***';
    const chip = document.createElement('div');
    chip.className = 'win-chip';
    chip.dataset.usd = usd;
    chip.innerHTML = `<div class="gi" style="${App.gameBg(g)}">${g.icon || g.symbols[g.model === 'classic' ? 6 : 7]}</div>
      <div><div class="wn">${esc(masked)} · ${esc(g.name)}</div><div class="wa">${App.fmt(usd)}</div></div>`;
    chip.onclick = () => { location.hash = '#/game/' + g.id; };
    track.prepend(chip);
    while (track.children.length > 14) track.lastChild.remove();
  }
  function fakeWin() {
    const g = GAMES[Math.floor(Math.random() * GAMES.length)];
    const r = Math.random();
    const usd = r < 0.6 ? 2 + Math.random() * 40 : r < 0.9 ? 40 + Math.random() * 300 : 300 + Math.random() * 4000;
    pushWin(BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)], g, Math.round(usd * 100) / 100, false);
  }

  /* ---------------- router ---------------- */
  function currentRoute() {
    const h = location.hash.replace(/^#\/?/, '');
    const [page, arg] = h.split('/');
    return { page: page || 'home', arg };
  }
  App.route = route;
  function route() {
    if (App.cleanup) { try { App.cleanup(); } catch (e) { console.error(e); } App.cleanup = null; }
    App.busy = false;
    const r = currentRoute();
    const view = $('#view');
    renderSidebar();
    window.scrollTo(0, 0);
    const pages = { home: pageHome, slots: pageSlots, originals: pageOriginals, providers: pageProviders, provider: pageProvider,
      game: pageGame, bonuses: pageBonuses, vip: pageVip, profile: pageProfile, wallet: pageWallet, about: pageAbout };
    (pages[r.page] || pageHome)(view, r.arg);
  }

  /* ---------------- pages ---------------- */
  function pageHome(view) {
    const slots = GAMES.filter(g => !g.tags.includes('original'));
    const popular = GAMES.filter(g => g.tags.includes('popular')).slice(0, 12);
    const fresh = GAMES.filter(g => g.tags.includes('new'));
    view.innerHTML = `
      <div class="hero" id="hero">
        <div class="hero-slide on" style="background:linear-gradient(110deg,#2b0f57 0%,#6a1b6e 55%,#c98a1a 130%)">
          <div class="hs-text"><h2>${t('hero1_title')}<br><span class="glow-text">${App.fmt(SITE.startBalanceUSD, { dec: 0 })}</span></h2>
          <p>${t('hero1_text', { amount: App.fmt(SITE.startBalanceUSD, { dec: 0 }) })}</p>
          <button class="btn btn-gold btn-lg" data-hero="reg">${App.user() ? t('play_now') : t('register')}</button></div>
          <div class="hero-art">💰<span style="left:-60px;top:10px">💵</span><span style="right:-40px;bottom:0">💎</span></div></div>
        <div class="hero-slide" style="background:linear-gradient(110deg,#3a0631 0%,#a01c78 60%,#ff5cc8 130%)">
          <div class="hs-text"><h2>${t('hero2_title')}</h2><p>${t('hero2_text')}</p>
          <button class="btn btn-gold btn-lg" data-hero="buy">${t('play_now')}</button></div>
          <div class="hero-art">🍭<span style="left:-60px;top:0">🍬</span><span style="right:-30px;bottom:10px">🧁</span></div></div>
        <div class="hero-slide" style="background:linear-gradient(110deg,#06241a 0%,#12613f 60%,#21d07a 140%)">
          <div class="hs-text"><h2>${t('hero3_title')}</h2><p>${t('hero3_text')}</p>
          <button class="btn btn-gold btn-lg" data-hero="orig">${t('play_now')}</button></div>
          <div class="hero-art">🚀<span style="left:-70px;top:20px">💣</span><span style="right:-40px;bottom:0">🎲</span></div></div>
        <div class="hero-dots"><button class="on"></button><button></button><button></button></div>
      </div>

      <div class="cats-row">
        <div class="cat-tile" data-cat="popular" style="background:linear-gradient(135deg,#ff4b5c,#a0153f)"><span class="ci">🔥</span>${t('popular')}<small>${t('games_count', { n: GAMES.filter(g => g.tags.includes('popular')).length })}</small></div>
        <div class="cat-tile" data-cat="bonusbuy" style="background:linear-gradient(135deg,#f5c542,#b86e0c);color:#2a1800"><span class="ci">🛒</span>${t('bonusbuy')}<small>${t('games_count', { n: GAMES.filter(g => g.tags.includes('bonusbuy')).length })}</small></div>
        <div class="cat-tile" data-cat="cluster" style="background:linear-gradient(135deg,#8b5cff,#4a1fb8)"><span class="ci">🍬</span>${t('cluster')}<small>${t('games_count', { n: GAMES.filter(g => g.model === 'cluster').length })}</small></div>
        <div class="cat-tile" data-cat="original" style="background:linear-gradient(135deg,#21d07a,#0c7044)"><span class="ci">💣</span>${t('original')}<small>${t('games_count', { n: GAMES.filter(g => g.tags.includes('original')).length })}</small></div>
      </div>

      <div class="section"><div class="section-head"><h3>🔥 ${t('top_games')}</h3><a href="#/slots" data-cat-link="popular">${t('all')} →</a></div>
        <div class="games-grid">${popular.map(gameCard).join('')}</div></div>
      <div class="section"><div class="section-head"><h3>✨ ${t('new_games')}</h3><a href="#/slots" data-cat-link="new">${t('all')} →</a></div>
        <div class="games-grid">${fresh.map(gameCard).join('')}</div></div>
      <div class="section"><div class="section-head"><h3>🏢 ${t('our_providers')}</h3><a href="#/providers">${t('all')} →</a></div>
        ${providersGrid()}</div>`;
    bindCards(view);
    bindProviders(view);
    $$('[data-cat]', view).forEach(c => c.onclick = () => { App.filter.cat = c.dataset.cat; App.filter.provider = 'all'; location.hash = '#/slots'; });
    $$('[data-cat-link]', view).forEach(c => c.onclick = () => { App.filter.cat = c.dataset.catLink; App.filter.provider = 'all'; });
    $$('[data-hero]', view).forEach(b => b.onclick = () => {
      const k = b.dataset.hero;
      if (k === 'reg') { if (App.user()) location.hash = '#/game/sugar-storm'; else App.openAuth('register'); }
      if (k === 'buy') { App.filter.cat = 'bonusbuy'; location.hash = '#/slots'; }
      if (k === 'orig') location.hash = '#/originals';
    });
    // hero carousel
    const slides = $$('.hero-slide', view), dots = $$('.hero-dots button', view);
    let idx = 0;
    const show = (i) => { idx = i; slides.forEach((s, j) => s.classList.toggle('on', j === i)); dots.forEach((d, j) => d.classList.toggle('on', j === i)); };
    dots.forEach((d, i) => d.onclick = () => show(i));
    const timer = setInterval(() => show((idx + 1) % slides.length), 5000);
    App.cleanup = () => clearInterval(timer);
    void slots;
  }

  function providersGrid() {
    return `<div class="providers-grid">${PROVIDERS.map(p => {
      const n = GAMES.filter(g => g.provider === p.id).length;
      const initials = p.name.split(' ').map(w => w[0]).join('').slice(0, 2);
      return `<div class="provider-card" data-prov="${p.id}"><div class="prov-logo" style="background:${p.color}">${initials}</div>
        <div><b>${esc(p.name)}</b><span>${t('games_count', { n })}</span></div></div>`;
    }).join('')}</div>`;
  }
  function bindProviders(root) {
    $$('[data-prov]', root).forEach(c => c.onclick = () => { location.hash = '#/provider/' + c.dataset.prov; });
  }

  function filteredGames() {
    const f = App.filter;
    return GAMES.filter(g => {
      if (f.provider !== 'all' && g.provider !== f.provider) return false;
      if (f.q && !g.name.toLowerCase().includes(f.q.toLowerCase().trim())) return false;
      switch (f.cat) {
        case 'all': return true;
        case 'video': return g.model === 'lines';
        case 'cluster': return g.model === 'cluster';
        case 'classic': return g.model === 'classic';
        default: return (g.tags || []).includes(f.cat);
      }
    });
  }
  function renderGamesList() {
    const box = $('#gamesBox');
    if (!box) return;
    const list = filteredGames();
    box.innerHTML = list.length ? `<div class="games-grid">${list.map(gameCard).join('')}</div>`
      : `<div class="panel center muted" style="padding:50px">🔍 ${t('no_games')}</div>`;
    $('#gamesCount').textContent = t('games_count', { n: list.length });
    bindCards(box);
  }

  function pageSlots(view) {
    const cats = ['all', 'popular', 'new', 'bonusbuy', 'video', 'cluster', 'classic', 'original'];
    const icons = { all: '🎮', popular: '🔥', new: '✨', bonusbuy: '🛒', video: '🎰', cluster: '🍬', classic: '🍒', original: '💣' };
    view.innerHTML = `<div class="section-head"><h1 class="page-title" style="margin:0">🎰 ${t('nav_slots')}</h1><span class="muted" id="gamesCount"></span></div>
      <div class="filters-row" style="margin-top:14px">
        <div class="chips">${cats.map(c => `<button class="chip ${App.filter.cat === c ? 'on' : ''}" data-c="${c}">${icons[c]} ${t(c)}</button>`).join('')}</div>
        <select class="select" id="provSel"><option value="all">${t('all_providers')}</option>
          ${PROVIDERS.map(p => `<option value="${p.id}" ${App.filter.provider === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      </div><div id="gamesBox"></div>`;
    $$('[data-c]', view).forEach(b => b.onclick = () => {
      App.filter.cat = b.dataset.c;
      $$('[data-c]', view).forEach(x => x.classList.toggle('on', x === b));
      renderGamesList();
    });
    $('#provSel', view).onchange = (e) => { App.filter.provider = e.target.value; renderGamesList(); };
    renderGamesList();
  }

  function pageOriginals(view) {
    const list = GAMES.filter(g => g.tags.includes('original'));
    view.innerHTML = `<h1 class="page-title">💣 ${t('nav_originals')}</h1>
      <p class="muted" style="margin-top:-8px;margin-bottom:18px">${t('hero3_text')}</p>
      <div class="games-grid">${list.map(gameCard).join('')}</div>`;
    bindCards(view);
  }

  function pageProviders(view) {
    view.innerHTML = `<h1 class="page-title">🏢 ${t('nav_providers')}</h1>${providersGrid()}`;
    bindProviders(view);
  }
  function pageProvider(view, id) {
    const p = PROVIDERS.find(x => x.id === id);
    if (!p) return pageProviders(view);
    const list = GAMES.filter(g => g.provider === id);
    view.innerHTML = `<div class="row" style="margin-bottom:18px;gap:16px"><a class="btn btn-ghost btn-sm" href="#/providers">← ${t('back')}</a>
      <div class="prov-logo" style="background:${p.color}">${p.name.split(' ').map(w => w[0]).join('').slice(0, 2)}</div>
      <div><h1 style="font-size:26px">${esc(p.name)}</h1><span class="muted">${t('games_count', { n: list.length })}</span></div></div>
      <div class="games-grid">${list.map(gameCard).join('')}</div>`;
    bindCards(view);
  }

  function pageGame(view, id) {
    const g = GAMES.find(x => x.id === id);
    if (!g) { location.hash = '#/slots'; return; }
    const top = `<div class="game-top"><a class="btn btn-ghost btn-sm" href="#/slots">← ${t('back')}</a>
      <div><h2>${esc(g.name)}</h2><div class="meta">${esc(App.providerName(g.provider))} · ${t('rtp')} ${RTP[g.model]}%${g.vol ? ' · ' + t('volatility') + ': ' + t('vol_' + g.vol) : ''}</div></div>
      <div class="right" id="gameTopRight"></div></div>`;
    if (!App.user()) {
      view.innerHTML = `<div class="game-page">${top}
        <div class="machine"><div class="machine-bg" style="${App.gameBg(g)}"></div>
        <div class="game-locked" style="position:relative;z-index:1"><div style="font-size:90px">${App.gameArt(g).replace(/class="sub [ab]"/g, 'style="display:none"')}</div>
        <h2 style="margin:10px 0 18px">${t('err_login_first')}</h2>
        <div class="row" style="justify-content:center"><button class="btn btn-ghost btn-lg" id="gl1">${t('login')}</button>
        <button class="btn btn-gold btn-lg" id="gl2">${t('register')}</button></div></div></div></div>`;
      $('#gl1').onclick = () => App.openAuth('login');
      $('#gl2').onclick = () => App.openAuth('register');
      return;
    }
    view.innerHTML = `<div class="game-page" id="gamePage">${top}<div id="gameMount"></div></div>`;
    const mount = $('#gameMount');
    if (['lines', 'cluster', 'classic'].includes(g.model)) window.SlotUI.mount(mount, g);
    else window.Originals.mount(mount, g);
  }

  /* ---- bonuses ---- */
  const WHEEL = [1, 5, 2, 10, 3, 25, 2, 50, 1, 5, 3, 100];
  const WHEEL_COLORS = ['#8b5cff', '#ff4bd8', '#3d8bff', '#f5a742', '#21d07a', '#ff4b5c'];
  function timeLeft(ms) {
    const h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000);
    return (h ? h + 'h ' : '') + m + 'm ' + s + 's';
  }
  function pageBonuses(view) {
    const u = App.user();
    const now = Date.now();
    const dailyLeft = u ? u.lastDaily + 86400000 - now : 0;
    const wheelLeft = u ? u.lastWheel + 3600000 - now : 0;
    const segAngle = 360 / WHEEL.length;
    const conic = WHEEL.map((_, i) => `${WHEEL_COLORS[i % WHEEL_COLORS.length]} ${i * segAngle}deg ${(i + 1) * segAngle}deg`).join(',');
    const labels = WHEEL.map((v, i) => {
      const a = i * segAngle + segAngle / 2 - 90;
      return `<div class="wheel-label" style="transform: rotate(${a}deg) translate(56px, -8px)">${App.fmt(v, { dec: 0 })}</div>`;
    }).join('');
    const lvl = App.vipLevel();
    view.innerHTML = `<h1 class="page-title">🎁 ${t('bonuses_title')}</h1>
      <div class="grid-3" style="margin-bottom:18px">
        <div class="bonus-card" style="background:linear-gradient(145deg,#4a1fb8,#8b2a9e)"><span class="bi">📅</span>
          <h3>${t('daily_bonus')}</h3><p>${t('daily_text')}</p>
          <div class="bottom">${dailyLeft > 0 ? `<button class="btn btn-ghost" disabled>⏳ ${t('come_back', { time: timeLeft(dailyLeft) })}</button>` : `<button class="btn btn-gold" id="bDaily">${t('claim')}</button>`}</div></div>
        <div class="bonus-card" style="background:linear-gradient(145deg,#0c7044,#178a7a)"><span class="bi">💸</span>
          <h3>${t('rakeback')} · ${(lvl.rakeback * 100).toFixed(2)}%</h3><p>${t('rakeback_text')}</p>
          <div class="bottom"><p style="margin-bottom:10px;color:#fff;font-weight:800">${t('rakeback_available', { amount: App.fmt(u ? u.rakeback : 0) })}</p>
          <button class="btn btn-gold" id="bRake">${t('claim')}</button></div></div>
        <div class="bonus-card" style="background:linear-gradient(145deg,#b86e0c,#a0153f)"><span class="bi">🎟️</span>
          <h3>${t('promo_code')}</h3><p>${t('promo_text')}</p>
          <div class="bottom row"><input class="input" id="promoIn" placeholder="WELCOME" style="text-transform:uppercase">
          <button class="btn btn-gold" id="bPromo">${t('activate')}</button></div></div>
      </div>
      <div class="panel center"><h3>🎡 ${t('wheel')}</h3><p class="sub">${t('wheel_text')}</p>
        <div class="wheel-wrap"><div class="wheel-pointer">▼</div>
          <div class="wheel" id="wheel" style="background:conic-gradient(${conic})">${labels}</div><div class="wheel-center">${SITE.name[0]}</div></div>
        ${wheelLeft > 0 ? `<button class="btn btn-ghost" disabled>⏳ ${t('come_back', { time: timeLeft(wheelLeft) })}</button>` : `<button class="btn btn-purple btn-lg" id="bWheel">${t('spin_wheel')}</button>`}
      </div>`;
    const need = () => { if (!App.user()) { App.openAuth('register'); return false; } return true; };
    const d = $('#bDaily');
    if (d) d.onclick = () => {
      if (!need()) return;
      const opts = [5, 10, 10, 15, 20, 25, 50, 100];
      const amt = opts[Math.floor(Math.random() * opts.length)];
      App.updateUser(u => { u.lastDaily = Date.now(); });
      App.addBalance(amt, 'tx_bonus');
      App.jingle(true);
      toast(t('claimed', { amount: App.fmt(amt) }), 'ok');
      pageBonuses(view);
    };
    $('#bRake').onclick = () => {
      if (!need()) return;
      const amt = Math.floor(App.user().rakeback * 100) / 100;
      if (amt < 0.01) { toast(t('nothing_claim'), 'err'); return; }
      App.updateUser(u => { u.rakeback -= amt; });
      App.addBalance(amt, 'tx_rakeback');
      toast(t('claimed', { amount: App.fmt(amt) }), 'ok');
      pageBonuses(view);
    };
    $('#bPromo').onclick = () => {
      if (!need()) return;
      // case and spaces don't matter: "fidi midi", "FidiMidi" and "FIDI MIDI" are the same code
      const norm = (s) => s.toUpperCase().replace(/\s+/g, '');
      const typed = norm($('#promoIn').value);
      const code = Object.keys(SITE.promoCodes).find(k => norm(k) === typed) || typed;
      const amt = SITE.promoCodes[code];
      if (!amt) { toast(t('promo_bad'), 'err'); return; }
      if (App.user().promos.includes(code)) { toast(t('promo_used'), 'err'); return; }
      App.updateUser(u => { u.promos.push(code); });
      App.addBalance(amt, 'tx_promo');
      App.jingle(true);
      toast(t('promo_ok', { amount: App.fmt(amt) }), 'ok');
      $('#promoIn').value = '';
    };
    const w = $('#bWheel');
    if (w) w.onclick = () => {
      if (!need()) return;
      w.disabled = true;
      const i = Math.floor(Math.random() * WHEEL.length);
      const target = 360 * 6 + (360 - (i * segAngle + segAngle / 2));
      $('#wheel').style.transform = `rotate(${target}deg)`;
      let ticks = 0;
      const tick = setInterval(() => { App.beep(900 - ticks * 15, 0.03, 'square', 0.02); if (++ticks > 40) clearInterval(tick); }, 100);
      App.updateUser(u => { u.lastWheel = Date.now(); });
      setTimeout(() => {
        App.addBalance(WHEEL[i], 'tx_wheel');
        App.jingle(true);
        toast(t('claimed', { amount: App.fmt(WHEEL[i]) }), 'ok');
        setTimeout(() => { if (currentRoute().page === 'bonuses') pageBonuses(view); }, 1500);
      }, 4700);
      App.cleanup = () => clearInterval(tick);
    };
  }

  /* ---- VIP ---- */
  const VIP_GEMS = { bronze: '🥉', silver: '🥈', gold: '🥇', platinum: '💠', diamond: '💎' };
  function pageVip(view) {
    const u = App.user();
    const w = u ? u.stats.wagered : 0;
    const cur = App.vipLevel(w);
    const idx = VIP_LEVELS.indexOf(cur);
    const next = VIP_LEVELS[idx + 1];
    const pct = next ? Math.min(100, (w - cur.min) / (next.min - cur.min) * 100) : 100;
    view.innerHTML = `<h1 class="page-title">👑 ${t('vip_title')}</h1>
      <div class="panel" style="margin-bottom:20px;background:linear-gradient(120deg,#1b1438,#2a1a52)">
        <p class="muted" style="margin-bottom:14px">${t('vip_text')}</p>
        ${u ? `<div class="row" style="justify-content:space-between;margin-bottom:10px">
          <span>${t('vip_your_level')}: <span class="lvl-badge" style="background:${cur.color}22;color:${cur.color}">${VIP_GEMS[cur.id]} ${t('lvl_' + cur.id)}</span></span>
          <span class="muted">${next ? t('vip_progress', { a: App.fmt(w, { dec: 0 }), b: App.fmt(next.min, { dec: 0 }) }) : t('vip_max')}</span></div>
          <div class="progress"><div style="width:${pct}%"></div></div>`
        : `<button class="btn btn-gold" id="vipReg">${t('register')}</button>`}
      </div>
      <div class="vip-levels">${VIP_LEVELS.map(l => `<div class="vip-card ${l === cur && u ? 'current' : ''}">
        <span class="vip-gem">${VIP_GEMS[l.id]}</span><b style="color:${l.color}">${t('lvl_' + l.id)}</b>
        <span>${t('wager_need', { amount: App.fmt(l.min, { dec: 0 }) })}</span>
        <div class="rb">${(l.rakeback * 100).toFixed(2)}%</div><span>${t('rakeback')}</span></div>`).join('')}</div>`;
    const r = $('#vipReg');
    if (r) r.onclick = () => App.openAuth('register');
  }

  /* ---- profile ---- */
  function fmtDate(ts) {
    return new Date(ts).toLocaleString(App.lang === 'uk' ? 'uk-UA' : 'en-US', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function pageProfile(view, tab) {
    const u = App.user();
    if (!u) { App.openAuth('login'); location.hash = '#/'; return; }
    tab = tab || 'stats';
    const lvl = App.vipLevel();
    const s = u.stats;
    const profit = s.won - s.wagered;
    let body = '';
    if (tab === 'stats') {
      body = `<div class="stats-grid">
        <div class="stat"><span>${t('balance')}</span><b>${App.fmt(u.balance)}</b></div>
        <div class="stat"><span>${t('total_bets')}</span><b>${s.bets}</b></div>
        <div class="stat"><span>${t('total_wagered')}</span><b>${App.fmt(s.wagered)}</b></div>
        <div class="stat"><span>${t('total_won')}</span><b>${App.fmt(s.won)}</b></div>
        <div class="stat"><span>${t('profit')}</span><b class="${profit >= 0 ? 'pos' : 'neg'}">${profit >= 0 ? '+' : ''}${App.fmt(profit)}</b></div>
        <div class="stat"><span>${t('biggest_win')}</span><b>${App.fmt(s.biggest)}</b><small class="muted">${esc(s.biggestGame || '—')}</small></div>
      </div>`;
    } else if (tab === 'bets') {
      body = u.history.length ? `<div class="table-wrap"><table class="tbl"><tr><th>${t('game')}</th><th>${t('time')}</th><th>${t('bet')}</th><th>${t('multiplier')}</th><th>${t('win')}</th></tr>
        ${u.history.map(h => {
          const g = GAMES.find(x => x.id === h.g) || { name: h.g };
          const mult = h.bet > 0 ? (h.win / h.bet).toFixed(2) + 'x' : (h.note === 'FS' ? t('free_spins') : '—');
          return `<tr><td>${esc(g.name)}</td><td class="muted">${fmtDate(h.t)}</td><td>${App.fmt(h.bet)}</td><td>${mult}</td>
            <td class="${h.win > h.bet ? 'pos' : h.win > 0 ? '' : 'neg'}">${App.fmt(h.win)}</td></tr>`;
        }).join('')}</table></div>` : `<p class="muted center" style="padding:30px">${t('no_history')}</p>`;
    } else if (tab === 'tx') {
      body = u.tx.length ? `<div class="table-wrap"><table class="tbl"><tr><th>${t('type')}</th><th>${t('time')}</th><th>${t('amount')}</th><th>${t('status')}</th></tr>
        ${u.tx.map(x => `<tr><td>${t(x.type)}</td><td class="muted">${fmtDate(x.t)}</td>
          <td class="${x.amount >= 0 ? 'pos' : 'neg'}">${x.amount >= 0 ? '+' : ''}${App.fmt(x.amount)}</td><td>✅ ${t('st_done')}</td></tr>`).join('')}</table></div>`
        : `<p class="muted center" style="padding:30px">${t('no_history')}</p>`;
    } else if (tab === 'settings') {
      body = `<div class="grid-2"><div>
        <div class="field"><label>${t('language')}</label><select class="select" style="width:100%;height:46px" id="sLang">
          <option value="en" ${App.lang === 'en' ? 'selected' : ''}>English</option><option value="uk" ${App.lang === 'uk' ? 'selected' : ''}>Українська</option></select></div>
        <div class="field"><label>${t('currency')}</label><select class="select" style="width:100%;height:46px" id="sCur">
          <option value="USD" ${App.cur === 'USD' ? 'selected' : ''}>USD ($)</option><option value="UAH" ${App.cur === 'UAH' ? 'selected' : ''}>UAH (₴)</option></select></div>
        <label class="check"><input type="checkbox" id="sSound" ${App.sound ? 'checked' : ''}> 🔊 ${t('sound')}</label>
        </div><div>
        <div class="field"><label>${t('email')}</label><input class="input" value="${esc(u.email)}" disabled></div>
        <button class="btn btn-ghost" id="sReset">🔄 ${t('reset_balance')} (${App.fmt(SITE.startBalanceUSD, { dec: 0 })})</button>
        <button class="btn btn-red" id="sOut" style="margin-left:8px">${t('logout')}</button></div></div>`;
    }
    view.innerHTML = `<div class="profile-head"><div class="avatar">${esc(u.name[0].toUpperCase())}</div>
      <div><h2>${esc(u.name)}</h2><span class="lvl-badge" style="background:${lvl.color}22;color:${lvl.color}">${VIP_GEMS[lvl.id]} ${t('lvl_' + lvl.id)}</span>
      <span class="muted" style="margin-left:8px;font-size:13px">${t('member_since')} ${new Date(u.created).toLocaleDateString(App.lang === 'uk' ? 'uk-UA' : 'en-US')}</span></div>
      <div style="margin-left:auto" class="row"><a class="btn btn-gold" href="#/wallet">${t('deposit')}</a><a class="btn btn-ghost" href="#/wallet/withdraw">${t('withdraw')}</a></div></div>
      <div class="panel"><div class="tabs">
        ${['stats', 'bets', 'tx', 'settings'].map(k => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${t({ stats: 'stats', bets: 'bet_history', tx: 'transactions', settings: 'settings' }[k])}</button>`).join('')}
      </div>${body}</div>`;
    $$('[data-tab]', view).forEach(b => b.onclick = () => { location.hash = '#/profile/' + b.dataset.tab; });
    if (tab === 'settings') {
      $('#sLang').onchange = (e) => setPref('lang', e.target.value);
      $('#sCur').onchange = (e) => setPref('cur', e.target.value);
      $('#sSound').onchange = (e) => { App.sound = e.target.checked; localStorage.setItem('aurum_sound', App.sound ? 'on' : 'off'); };
      $('#sReset').onclick = () => App.confirm(t('reset_balance') + '?', () => {
        const diff = SITE.startBalanceUSD - App.balance();
        App.addBalance(diff, 'tx_reset');
        toast(t('reset_done', { amount: App.fmt(SITE.startBalanceUSD) }), 'ok');
        route();
      });
      $('#sOut').onclick = App.askLogout;
    }
  }

  /* ---- wallet ---- */
  function pageWallet(view, tab) {
    const u = App.user();
    if (!u) { App.openAuth('login'); location.hash = '#/'; return; }
    tab = tab === 'withdraw' ? 'withdraw' : 'deposit';
    const amounts = App.cur === 'UAH' ? [500, 1000, 2500, 5000, 10000, 50000] : [10, 25, 50, 100, 500, 1000];
    const methods = [['card', '💳'], ['crypto', '₿'], ['bank', '🏦'], ['wallet', '👛']];
    const minW = App.cur === 'UAH' ? 400 : 10;
    view.innerHTML = `<h1 class="page-title">💳 ${t('wallet')}</h1>
      <div class="grid-2">
        <div class="panel"><div class="tabs">
          <button class="${tab === 'deposit' ? 'on' : ''}" data-wt="deposit">${t('deposit')}</button>
          <button class="${tab === 'withdraw' ? 'on' : ''}" data-wt="withdraw">${t('withdraw')}</button></div>
          <div class="note">ℹ️ ${tab === 'deposit' ? t('deposit_note') : t('withdraw_note')}</div>
          <div class="field"><label>${t('method')}</label><div class="methods">
            ${methods.map(([k, i], n) => `<button class="method ${n === 0 ? 'on' : ''}" data-m="${k}"><span class="mi">${i}</span>${t('m_' + k)}</button>`).join('')}</div></div>
          <div class="field"><label>${t('choose_amount')} (${App.cur})</label><div class="amount-grid">
            ${amounts.map((a, n) => `<button class="amount-btn ${n === 2 ? 'on' : ''}" data-a="${a}">${App.fmtCur(a)}</button>`).join('')}</div>
            <input class="input" id="wAmt" type="number" min="1" step="any" value="${amounts[2]}"></div>
          ${tab === 'withdraw' ? `<p class="muted" style="font-size:13px;margin-bottom:12px">${t('min_amount', { amount: App.fmtCur(minW) })}</p>` : ''}
          <button class="btn ${tab === 'deposit' ? 'btn-gold' : 'btn-purple'} btn-lg btn-block" id="wGo">${tab === 'deposit' ? t('deposit') : t('withdraw')}</button>
        </div>
        <div class="panel"><h3>${t('balance')}</h3><div style="font-size:40px;font-weight:900;margin:6px 0 20px" class="glow-text">${App.fmt(u.balance)}</div>
          <h3 style="margin-bottom:10px">${t('transactions')}</h3>
          ${u.tx.length ? `<table class="tbl">${u.tx.slice(0, 8).map(x => `<tr><td>${t(x.type)}</td><td class="muted">${fmtDate(x.t)}</td>
            <td class="${x.amount >= 0 ? 'pos' : 'neg'}" style="text-align:right">${x.amount >= 0 ? '+' : ''}${App.fmt(x.amount)}</td></tr>`).join('')}</table>` : `<p class="muted">${t('no_history')}</p>`}
          <a href="#/profile/tx" class="muted" style="display:inline-block;margin-top:12px">${t('transactions')} →</a></div>
      </div>`;
    $$('[data-wt]', view).forEach(b => b.onclick = () => { location.hash = '#/wallet/' + b.dataset.wt; });
    $$('[data-m]', view).forEach(b => b.onclick = () => $$('[data-m]', view).forEach(x => x.classList.toggle('on', x === b)));
    $$('[data-a]', view).forEach(b => b.onclick = () => {
      $$('[data-a]', view).forEach(x => x.classList.toggle('on', x === b));
      $('#wAmt').value = b.dataset.a;
    });
    $('#wGo').onclick = () => {
      const v = parseFloat($('#wAmt').value);
      if (!(v > 0)) return;
      const usd = App.toUSD(v);
      const btn = $('#wGo');
      if (tab === 'withdraw') {
        if (v < minW) { toast(t('min_amount', { amount: App.fmtCur(minW) }), 'err'); return; }
        if (!App.canAfford(usd)) { toast(t('err_no_money'), 'err'); return; }
      }
      btn.disabled = true;
      btn.innerHTML = '⏳ ...';
      setTimeout(() => {
        if (tab === 'deposit') {
          App.addBalance(usd, 'tx_deposit');
          toast(t('deposit_ok', { amount: App.fmt(usd) }), 'ok');
          App.jingle();
        } else {
          App.addBalance(-usd, 'tx_withdraw');
          toast(t('withdraw_ok', { amount: App.fmt(usd) }), 'ok');
        }
        if (currentRoute().page === 'wallet') pageWallet(view, tab);
      }, 900);
    };
  }

  /* ---- about ---- */
  function pageAbout(view) {
    const grads = ['linear-gradient(135deg,#ffe07a,#ff9d2e)', 'linear-gradient(135deg,#8b5cff,#ff4bd8)', 'linear-gradient(135deg,#3d8bff,#21d07a)'];
    view.innerHTML = `<h1 class="page-title">ℹ️ ${t('about_title')}</h1>
      <div class="panel" style="margin-bottom:20px"><p style="font-size:16px">${t('about_text', { site: SITE.name + ' ' + SITE.tagline })}</p></div>
      <h2 style="margin-bottom:14px">${t('owners')}</h2>
      <div class="owners-grid" style="margin-bottom:24px">${SITE.owners.map((o, i) => {
        const name = o[App.lang] || o.en;
        const ini = name.split(' ').map(w => w[0]).join('');
        return `<div class="owner-card ${i === 0 ? 'lead' : ''}">${i === 0 ? '<span class="crown">👑</span>' : '<span class="crown">⭐</span>'}
          <div class="owner-ava" style="background:${grads[i % 3]};color:${i === 0 ? '#2a1800' : '#fff'}">${esc(ini)}</div>
          <b>${esc(name)}</b><span>${t(o.role)}</span>
          <div class="owner-share"><span>${t('share')}</span><b>${o.share}%</b></div>
          <p class="owner-story">${esc(o.story[App.lang] || o.story.en)}</p>
          <ul class="owner-deeds">${(o.deeds[App.lang] || o.deeds.en).map(d => `<li>${esc(d)}</li>`).join('')}</ul></div>`;
      }).join('')}</div>
      <h2 style="margin-bottom:14px">${t('features')}</h2>
      <div class="grid-2">
        <div class="panel">🎰 ${t('f1', { n: GAMES.length, p: PROVIDERS.length })}</div>
        <div class="panel">👤 ${t('f2')}</div>
        <div class="panel">🎁 ${t('f3')}</div>
        <div class="panel">🌐 ${t('f4')}</div>
      </div>`;
  }

  /* ---------------- init ---------------- */
  App.init = function () {
    document.documentElement.lang = App.lang === 'uk' ? 'uk' : 'en';
    if (App.username && !App.user()) { App.username = null; localStorage.removeItem(LS_SESSION); }
    renderChrome();
    $('#sidebarOverlay').onclick = closeSidebar;
    window.addEventListener('hashchange', route);
    route();
    for (let i = 0; i < 8; i++) fakeWin();
    setInterval(fakeWin, 2600);
    setInterval(() => { const o = $('#online'); if (o) o.textContent = Math.max(900, +o.textContent + Math.floor(Math.random() * 21) - 10); }, 4000);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { App.closeModal(); const m = $('#userMenu'); if (m) m.classList.remove('open'); } });
    document.addEventListener('click', e => { const m = $('#userMenu'); if (m && !e.target.closest('.user-menu-wrap')) m.classList.remove('open'); });
  };
})();
