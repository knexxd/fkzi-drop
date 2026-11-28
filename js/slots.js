/* =========================================================
   Slot machine UI: reels animation, win lines, anticipation,
   coin shower, free spins, autoplay, turbo, bonus buy, paytable
   ========================================================= */
(function () {
  'use strict';
  const { $, $$, esc } = App;
  const t = (...a) => App.t(...a);
  const E = window.SlotEngine;
  const MODEL = { lines: E.LINES, cluster: E.CLUSTER, classic: E.CLASSIC };
  const DIM = {
    lines: { cols: 5, rows: 3, h: 'clamp(220px, 40vw, 390px)' },
    cluster: { cols: 6, rows: 5, h: 'clamp(300px, 62vw, 500px)' },
    classic: { cols: 3, rows: 3, h: 'clamp(230px, 50vw, 380px)' }
  };
  const LINE_COLORS = ['#ffd84a', '#ff4b5c', '#3dd6ff', '#7dff6b', '#ff7ae0', '#ffa53d', '#b07bff', '#4bffc3', '#ff5f9e', '#6bb0ff'];
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const round2 = (v) => Math.round(v * 100) / 100;

  function isWild(g, s) { return g.model === 'lines' && s === E.LINES.WILD; }
  function isScatter(g, s) { return (g.model === 'lines' && s === E.LINES.SCATTER) || (g.model === 'cluster' && s === E.CLUSTER.SCATTER); }
  function cellHtml(g, s, extra) {
    let tag = '', cls = 'cell';
    if (isWild(g, s)) { tag = '<span class="sym-tag wild">WILD</span>'; cls += ' is-wild'; }
    else if (isScatter(g, s)) { tag = '<span class="sym-tag scatter">SCATTER</span>'; cls += ' is-scatter'; }
    if (extra) cls += ' ' + extra;
    return `<div class="${cls}"><div class="sym">${g.symbols[s]}</div>${tag}</div>`;
  }
  function randSym(g) {
    const w = MODEL[g.model].weights;
    const tot = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot;
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; }
    return 0;
  }
  function randGrid(g) {
    const d = DIM[g.model], grid = [];
    for (let c = 0; c < d.cols; c++) {
      const col = [];
      for (let r = 0; r < d.rows; r++) {
        let s = randSym(g);
        if (isScatter(g, s)) s = 0;
        col.push(s);
      }
      grid.push(col);
    }
    return grid;
  }

  let st = null; // current machine state
  const gone = (me) => st !== me || !me.alive; // machine was closed or replaced

  function betUSD() { return App.toUSD(st.bet); }

  function mount(root, g) {
    const d = DIM[g.model];
    const levels = App.betLevels();
    const savedBet = parseFloat(localStorage.getItem('fkzi_betv_' + App.cur));
    st = {
      g, alive: true, busy: false, auto: 0, turbo: localStorage.getItem('fkzi_turbo') === '1',
      fs: 0, fsTotal: 0, fsBet: 0, bet: savedBet >= levels[0] && savedBet <= App.maxBet() ? savedBet : levels[3],
      grid: randGrid(g), skip: null, cycle: null, shownWin: 0
    };
    const canBuy = (g.tags || []).includes('bonusbuy') && BONUS_BUY_PRICE[g.model];

    root.innerHTML = `
      <div class="machine" id="machine">
        <div class="machine-bg" style="${App.gameBg(g)}"></div>
        <div class="machine-rays"></div>
        <div class="machine-title"><span>${esc(g.name)}</span></div>
        <div class="reels-frame" id="frame">
          <div class="bulbs top"></div><div class="bulbs bottom"></div>
          <div class="reels-wrap">
            <div class="reels" id="reels" style="grid-template-columns:repeat(${d.cols},1fr);--reels-h:${d.h};--rows:${d.rows}"></div>
            <svg class="paylines" id="paylines" viewBox="0 0 ${d.cols * 100} ${d.rows * 100}" preserveAspectRatio="none"></svg>
            <div class="line-label" id="lineLabel"></div>
          </div>
        </div>
        <div class="fs-bar" id="fsBar" style="display:none"></div>
        <canvas class="coins" id="coins"></canvas>
        <div class="win-banner" id="banner"></div>
      </div>
      <div class="controls">
        <div class="ctrl-left">
          <div class="ctrl-box"><span>${t('balance')}</span><b id="cBal"></b></div>
          <div class="ctrl-box"><span>${t('win')}</span><b id="cWin" class="win-val">—</b></div>
        </div>
        <button class="spin-btn idle" id="spinBtn" title="Space"><span>⟳</span></button>
        <div class="ctrl-right">
          <div class="ctrl-box"><span>${t('bet')}</span>
            <div class="bet-ctrl"><button class="round-btn" id="betDn">−</button><button class="bet-val" id="cBet" title="${t('your_bet')}"></button><button class="round-btn" id="betUp">+</button></div></div>
          <div class="row" style="gap:6px;flex-wrap:wrap">
            <button class="opt-btn" id="autoBtn">${t('auto')}</button>
            <button class="opt-btn ${st.turbo ? 'on' : ''}" id="turboBtn">⚡ ${t('turbo')}</button>
            ${canBuy ? `<button class="opt-btn buy" id="buyBtn">🛒 ${t('buy_bonus')} · ${BONUS_BUY_PRICE[g.model]}x</button>` : ''}
          </div>
        </div>
      </div>`;
    $('#gameTopRight').innerHTML = `
      <button class="btn btn-ghost btn-sm" id="soundBtn">${App.sound ? '🔊' : '🔇'}</button>
      <button class="btn btn-ghost btn-sm" id="infoBtn">ℹ️ ${t('paytable')}</button>`;

    renderGrid(st.grid);
    updateBet();
    updateBal();

    $('#spinBtn').onclick = () => {
      if (st.auto > 0) { stopAuto(); return; }
      if (st.skip) { st.skip(); return; }
      spin();
    };
    $('#betDn').onclick = () => changeBet(-1);
    $('#betUp').onclick = () => changeBet(1);
    $('#cBet').onclick = openBetInput;
    $('#turboBtn').onclick = (e) => {
      st.turbo = !st.turbo;
      localStorage.setItem('fkzi_turbo', st.turbo ? '1' : '0');
      e.currentTarget.classList.toggle('on', st.turbo);
    };
    $('#autoBtn').onclick = openAuto;
    if (canBuy) $('#buyBtn').onclick = buyBonus;
    $('#infoBtn').onclick = () => paytable(g);
    $('#soundBtn').onclick = (e) => {
      App.sound = !App.sound;
      localStorage.setItem('aurum_sound', App.sound ? 'on' : 'off');
      e.currentTarget.textContent = App.sound ? '🔊' : '🔇';
    };

    const onKey = (e) => {
      if (e.code !== 'Space' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || $('#modalRoot').children.length) return;
      e.preventDefault();
      $('#spinBtn').click();
    };
    const onBal = () => updateBal();
    document.addEventListener('keydown', onKey);
    document.addEventListener('balance', onBal);

    App.cleanup = () => {
      st.alive = false;
      st.auto = 0;
      stopCycle();
      Coins.stop();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('balance', onBal);
      resolvePending(st);
      finishFsSilently();
    };
  }

  /* a round that was already decided but still animating when the player left */
  function resolvePending(s) {
    const p = s && s.pending;
    if (!p) return;
    s.pending = null;
    if (p.isFS) {
      if (!p.winAdded) s.fsTotal = round2(s.fsTotal + p.win);
      s.fs += p.award;
    } else {
      App.settle(s.g.id, p.cost, p.win);
      if (p.award) { s.fs = p.award; s.fsBet = p.bet; s.fsTotal = 0; }
    }
  }

  /* if the player leaves during free spins, play the rest instantly so no win is lost */
  function finishFsSilently() {
    const s = st;
    if (!s || (s.fs <= 0 && s.fsTotal <= 0)) return;
    const fn = s.g.model === 'lines' ? E.spinLines : E.spinCluster;
    let guard = 0;
    while (s.fs > 0 && guard++ < 500) {
      s.fs--;
      const r = fn(true);
      s.fsTotal += round2(r.total * s.fsBet);
      s.fs += r.fsAward;
    }
    App.settle(s.g.id, 0, round2(s.fsTotal), 'FS');
    s.fsTotal = 0;
  }

  function updateBal() { const b = $('#cBal'); if (b) b.textContent = App.fmt(App.balance()); }
  function updateBet() {
    const levels = App.betLevels();
    $('#cBet').textContent = App.fmtCur(st.bet);
    const lock = st.busy || st.fs > 0 || st.auto > 0;
    $('#cBet').disabled = lock;
    $('#betDn').disabled = lock || st.bet <= levels[0];
    $('#betUp').disabled = lock || st.bet >= levels[levels.length - 1];
    const buy = $('#buyBtn');
    if (buy) buy.disabled = lock;
    $('#autoBtn').disabled = st.busy || st.fs > 0;
  }
  // −/+ jump to the nearest preset level (also works after a custom bet)
  function changeBet(d) {
    const levels = App.betLevels();
    const next = d > 0 ? levels.find(v => v > st.bet + 1e-9) : levels.slice().reverse().find(v => v < st.bet - 1e-9);
    if (next !== undefined) setBet(next);
  }
  function setBet(v) {
    st.bet = Math.round(v * 100) / 100;
    localStorage.setItem('fkzi_betv_' + App.cur, st.bet);
    const levels = App.betLevels();
    App.beep(500 + levels.filter(x => x <= st.bet).length * 40, 0.05, 'triangle', 0.04);
    updateBet();
  }
  // tap on the bet amount -> type any bet
  function openBetInput() {
    if (st.busy || st.fs > 0 || st.auto > 0) return;
    const levels = App.betLevels(), min = levels[0], max = App.maxBet();
    const m = App.modal(`<div class="modal-head"><h3>${t('your_bet')}</h3><button class="modal-x" data-close>✕</button></div>
      <form class="modal-body" id="betForm">
        <div class="field"><label>${t('bet')} (${App.cur})</label>
          <input class="input" id="betIn" type="number" inputmode="decimal" min="${min}" max="${max}" step="any" value="${st.bet}"></div>
        <p class="muted" style="font-size:13px;margin:-6px 0 12px">${t('bet_range', { min: App.fmtCur(min), max: App.fmtCur(max) })}</p>
        <div class="amount-grid">${levels.map(v => `<button type="button" class="amount-btn ${v === st.bet ? 'on' : ''}" data-v="${v}">${App.fmtCur(v)}</button>`).join('')}</div>
        <div class="form-error" id="betErr"></div>
        <div class="row"><button type="button" class="btn btn-ghost" data-close style="flex:1">${t('cancel')}</button>
          <button class="btn btn-gold" type="submit" style="flex:1">${t('confirm')}</button></div>
      </form>`);
    const inp = $('#betIn', m);
    inp.focus(); inp.select();
    $$('[data-v]', m).forEach(b => b.onclick = () => {
      inp.value = b.dataset.v;
      $$('[data-v]', m).forEach(x => x.classList.toggle('on', x === b));
    });
    $('#betForm', m).onsubmit = (e) => {
      e.preventDefault();
      const v = parseFloat(String(inp.value).replace(',', '.'));
      if (!(v >= min && v <= max)) { $('#betErr', m).textContent = t('bet_range', { min: App.fmtCur(min), max: App.fmtCur(max) }); return; }
      App.closeModal();
      setBet(v);
    };
  }
  function setBusy(b) {
    st.busy = b;
    App.busy = b || st.fs > 0;
    const btn = $('#spinBtn');
    if (!btn) return;
    btn.classList.toggle('spinning', b && st.auto === 0);
    btn.classList.toggle('auto-on', st.auto > 0);
    btn.classList.toggle('idle', !b && st.auto === 0 && st.fs === 0);
    if (st.auto > 0) btn.innerHTML = `<span style="font-size:14px">${t('stop')}<br>${st.auto === Infinity ? '∞' : st.auto}</span>`;
    else btn.innerHTML = '<span>⟳</span>';
    btn.disabled = !st.skip && ((b && st.auto === 0) || st.fs > 0);
    updateBet();
  }

  /* win box with roll-up counter */
  let winAnim = 0;
  function setWin(usd, animate) {
    const w = $('#cWin');
    if (!w) return;
    cancelAnimationFrame(winAnim);
    if (!(usd > 0)) { w.textContent = '—'; st.shownWin = 0; return; }
    const from = st.shownWin || 0;
    st.shownWin = usd;
    w.classList.remove('bump'); void w.offsetWidth; w.classList.add('bump');
    if (!animate || usd - from <= 0) { w.textContent = App.fmt(usd); return; }
    const t0 = performance.now(), dur = st.turbo ? 300 : 700;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      w.textContent = App.fmt(from + (usd - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) winAnim = requestAnimationFrame(step);
    };
    winAnim = requestAnimationFrame(step);
  }

  /* ---------- grid rendering ---------- */
  function renderGrid(grid, dropMap) {
    const reels = $('#reels');
    reels.innerHTML = grid.map((col, c) => `<div class="reel"><div class="strip">${col.map((s, r) =>
      cellHtml(st.g, s, dropMap && r < dropMap[c] ? 'drop' : '')).join('')}</div></div>`).join('');
  }
  function cellAt(c, r) {
    const rs = $$('#reels .reel');
    return rs[c] && rs[c].querySelector('.strip').children[r];
  }
  function highlight(cells) {
    cells.forEach(([c, r]) => { const cell = cellAt(c, r); if (cell) cell.classList.add('win'); });
    $('#reels').classList.add('has-win');
    $('#frame').classList.add('winning');
  }
  function clearWin() {
    stopCycle();
    const reels = $('#reels');
    if (!reels) return;
    reels.classList.remove('has-win');
    $$('.cell.win', reels).forEach(c => c.classList.remove('win'));
    $('#paylines').innerHTML = '';
    $('#lineLabel').classList.remove('on');
    $('#frame').classList.remove('winning');
  }

  /* ---------- paylines (SVG) ---------- */
  function drawLines(wins) {
    const lines = MODEL[st.g.model].paylines;
    if (!lines) return;
    $('#paylines').innerHTML = wins.filter(w => w.line >= 0).map(w => {
      const all = lines[w.line].map((r, c) => `${c * 100 + 50},${r * 100 + 50}`);
      const col = LINE_COLORS[w.line % LINE_COLORS.length];
      // bright line only through the winning symbols; the rest of the payline is a faint dashed hint
      const winPts = all.slice(0, w.count).join(' ');
      const rest = w.count < all.length ? `<polyline class="pl-rest" points="${all.slice(w.count - 1).join(' ')}" stroke="${col}"/>` : '';
      return `${rest}<polyline class="pl-glow" points="${winPts}" stroke="${col}"/><polyline class="pl" points="${winPts}" stroke="${col}"/>`;
    }).join('');
  }
  function stopCycle() { if (st && st.cycle) { clearInterval(st.cycle); st.cycle = null; } }
  function startCycle(wins, bet) {
    stopCycle();
    if (!wins.length || st.auto > 0 || st.fs > 0) return;
    let i = 0;
    const show = () => {
      if (!st.alive || !$('#reels')) return stopCycle();
      const w = wins[i++ % wins.length];
      $$('#reels .cell.win').forEach(c => c.classList.remove('win'));
      highlight(w.cells);
      drawLines([w]);
      const lab = $('#lineLabel');
      lab.innerHTML = `${w.line >= 0 ? `<span style="color:${LINE_COLORS[w.line % 10]}">● </span>${t('line')} ${w.line + 1}` : 'SCATTER'} · ${w.count}× ${st.g.symbols[w.sym]} = <b>${App.fmt(w.mult * bet)}</b>`;
      lab.classList.remove('on'); void lab.offsetWidth; lab.classList.add('on');
    };
    st.cycle = setInterval(show, 1300);
  }

  /* ---------- reel spin with anticipation ---------- */
  function spinAnim(newGrid) {
    const g = st.g, rows = DIM[g.model].rows;
    const reels = $$('#reels .reel');
    const base = st.turbo ? 300 : 700, stagger = st.turbo ? 70 : 170, teaseMs = st.turbo ? 450 : 1100;
    const needForBonus = g.model === 'lines' ? 3 : g.model === 'cluster' ? 4 : Infinity;
    // durations: reels after the near-bonus point spin longer ("anticipation")
    const durs = [], tease = [];
    let scatSoFar = 0, extra = 0;
    for (let c = 0; c < reels.length; c++) {
      const teasing = scatSoFar >= needForBonus - 1 && scatSoFar < needForBonus + 2 && g.model !== 'classic';
      if (teasing) extra += teaseMs;
      durs.push(base + c * stagger + extra);
      tease.push(teasing);
      scatSoFar += newGrid[c].filter(s => isScatter(g, s)).length;
    }
    return Promise.all(reels.map((reel, c) => new Promise(res => {
      const strip = reel.querySelector('.strip');
      const dur = durs[c];
      const n = Math.round(dur / (st.turbo ? 45 : 50)) + 4;
      const fillers = Array.from({ length: n }, () => randSym(g));
      const syms = newGrid[c].concat(fillers, st.grid[c]);
      strip.innerHTML = syms.map(s => cellHtml(g, s)).join('');
      strip.style.transition = 'none';
      strip.style.transform = `translateY(-${(syms.length - rows) / syms.length * 100}%)`;
      reel.classList.remove('stopped');
      reel.classList.add('spinning');
      void strip.offsetHeight;
      strip.style.transition = `transform ${dur}ms cubic-bezier(.33,.05,.25,1.04)`;
      strip.style.transform = 'translateY(0)';
      let teaseTimer = 0;
      if (tease[c]) {
        setTimeout(() => {
          if (!st.alive) return;
          reel.classList.add('anticip');
          let k = 0;
          teaseTimer = setInterval(() => App.beep(300 + k++ * 40, 0.08, 'triangle', 0.035), 120);
        }, durs[c - 1] || 0);
      }
      setTimeout(() => {
        clearInterval(teaseTimer);
        reel.classList.remove('spinning', 'anticip');
        strip.style.transition = 'none';
        strip.innerHTML = newGrid[c].map(s => cellHtml(g, s)).join('');
        void reel.offsetWidth;
        reel.classList.add('stopped');
        const hasScatter = newGrid[c].some(s => isScatter(g, s));
        if (hasScatter) {
          $$('.cell.is-scatter', strip).forEach(x => x.classList.add('land'));
          App.beep(880, 0.18, 'triangle', 0.06);
          App.beep(1320, 0.18, 'triangle', 0.04, 0.06);
        } else App.beep(160 + c * 22, 0.07, 'square', 0.025);
        res();
      }, dur);
    })));
  }

  /* ---------- coin shower (canvas) ---------- */
  const Coins = (function () {
    let raf = 0, parts = [], until = 0, rate = 0;
    function spawn(cv, n) {
      for (let i = 0; i < n; i++) {
        parts.push({
          x: Math.random() * cv.clientWidth, y: -30 - Math.random() * 60,
          vx: (Math.random() - 0.5) * 2.4, vy: 1.5 + Math.random() * 3,
          r: 9 + Math.random() * 9, a: Math.random() * Math.PI * 2, va: 0.08 + Math.random() * 0.18
        });
      }
    }
    function frame() {
      const cv = $('#coins');
      if (!cv) { parts = []; return; }
      const ctx = cv.getContext('2d'), dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (performance.now() < until) spawn(cv, rate);
      parts.forEach(p => {
        p.vy += 0.12; p.x += p.vx; p.y += p.vy; p.a += p.va;
        const sx = Math.abs(Math.cos(p.a));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(Math.max(0.15, sx), 1);
        const gr = ctx.createRadialGradient(-p.r * 0.3, -p.r * 0.3, 1, 0, 0, p.r);
        gr.addColorStop(0, '#fff6c2'); gr.addColorStop(0.45, '#ffd34a'); gr.addColorStop(1, '#c47f0a');
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(120,70,0,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
        if (sx > 0.5) { ctx.fillStyle = 'rgba(140,80,0,.75)'; ctx.font = `bold ${p.r}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 1); }
        ctx.restore();
      });
      parts = parts.filter(p => p.y < h + 40);
      if (parts.length || performance.now() < until) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    }
    return {
      burst(ms, intensity) {
        until = performance.now() + ms;
        rate = intensity;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      },
      stop() { until = 0; parts = []; cancelAnimationFrame(raf); }
    };
  })();

  /* ---------- banners ---------- */
  function banner(html, ms, cls) {
    const b = $('#banner');
    if (!b) return Promise.resolve();
    b.innerHTML = `<div class="wb ${cls || ''}">${html}</div>`;
    return new Promise(res => {
      let done = false;
      const end = () => {
        if (done) return;
        done = true; st.skip = null;
        const el = $('.wb', b);
        if (el) { el.classList.add('out'); setTimeout(() => { if (b) b.innerHTML = ''; }, 250); }
        setBusy(st.busy); res();
      };
      st.skip = end;
      setBusy(st.busy);
      setTimeout(end, ms);
    });
  }
  async function bigWin(usd, mult, bet) {
    const tiers = [[50, t('epic_win'), 'epic'], [25, t('mega_win'), 'mega'], [10, t('big_win'), 'big']];
    const dur = st.turbo ? 1800 : 4200;
    App.jingle(true);
    Coins.burst(dur * 0.8, mult >= 50 ? 6 : mult >= 25 ? 4 : 2);
    const p = banner(`<div class="wb-rays"></div><div class="wb-t glow-text" id="bwTitle">${t('big_win')}</div><div class="wb-a" id="countUp">${App.fmt(0)}</div>`, dur, 'bigwin big');
    const t0 = performance.now(), countTime = dur * 0.7;
    let lastTier = '';
    const step = (now) => {
      const el = $('#countUp');
      if (!el || !st.skip) { if (el) el.textContent = App.fmt(usd); return; }
      const k = Math.min(1, (now - t0) / countTime);
      const cur = usd * (1 - Math.pow(1 - k, 2.2));
      el.textContent = App.fmt(cur);
      const tier = tiers.find(x => cur / bet >= x[0]) || tiers[2];
      if (tier[2] !== lastTier) {
        lastTier = tier[2];
        const title = $('#bwTitle'), wb = $('#banner .wb');
        if (title) { title.textContent = tier[1]; title.classList.remove('tier-up'); void title.offsetWidth; title.classList.add('tier-up'); }
        if (wb) wb.className = 'wb bigwin ' + tier[2];
        if (tier[2] !== 'big') { App.jingle(true); Coins.burst(dur * 0.6, tier[2] === 'epic' ? 7 : 5); }
      }
      if (k < 1 && now % 3 < 1.5) App.beep(700 + k * 600, 0.03, 'square', 0.012);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    await p;
    const el = $('#countUp');
    if (el) el.textContent = App.fmt(usd);
  }
  function showOrb(v) {
    const m = $('#machine');
    const o = document.createElement('div');
    o.className = 'orb';
    o.innerHTML = `<span>x${v}</span>`;
    m.appendChild(o);
    App.beep(660, 0.2, 'sawtooth', 0.04);
    App.beep(990, 0.3, 'triangle', 0.05, 0.15);
    return wait(st.turbo ? 700 : 1400).then(() => o.remove());
  }
  function fsBar() {
    const bar = $('#fsBar');
    if (!bar) return;
    const m = $('#machine');
    if (st.fs > 0 || st.fsTotal > 0) {
      bar.style.display = '';
      bar.innerHTML = `<span>🎁 ${t('free_spins')}: <b>${st.fs}</b></span><span>💰 ${t('win')}: <b>${App.fmt(st.fsTotal)}</b></span>`;
      m.classList.add('fs-mode');
    } else { bar.style.display = 'none'; m.classList.remove('fs-mode'); }
  }

  /* ---------- tumbles (cluster) ---------- */
  function sparkle(cell) {
    const r = cell.getBoundingClientRect(), m = $('#machine').getBoundingClientRect();
    for (let i = 0; i < 7; i++) {
      const p = document.createElement('i');
      p.className = 'spark';
      const ang = Math.random() * Math.PI * 2, dist = 30 + Math.random() * 45;
      p.style.left = (r.left - m.left + r.width / 2) + 'px';
      p.style.top = (r.top - m.top + r.height / 2) + 'px';
      p.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      $('#machine').appendChild(p);
      setTimeout(() => p.remove(), 650);
    }
  }
  async function playTumbles(res, bet) {
    const me = st;
    let running = 0;
    for (let i = 0; i < res.steps.length; i++) {
      if (gone(me)) return;
      const step = res.steps[i];
      highlight(step.cells);
      running += step.mult * bet;
      setWin(running, true);
      App.beep(520 + i * 90, 0.15, 'triangle', 0.05);
      await wait(st.turbo ? 380 : 800);
      if (gone(me)) return;
      step.cells.forEach(([c, r]) => { const cell = cellAt(c, r); if (cell) { cell.classList.add('pop'); sparkle(cell); } });
      App.beep(1200, 0.08, 'sine', 0.04);
      await wait(320);
      if (gone(me)) return;
      const next = res.steps[i + 1] ? res.steps[i + 1].grid : res.finalGrid;
      const drop = Array(DIM.cluster.cols).fill(0);
      step.cells.forEach(([c]) => drop[c]++);
      clearWin();
      renderGrid(next, drop);
      await wait(st.turbo ? 260 : 450);
    }
    st.grid = res.finalGrid.map(c => c.slice());
  }

  /* ---------- main spin ---------- */
  async function spin(opts = {}) {
    if (!st || !st.alive || st.busy) return;
    const me = st; // this round belongs to this machine only
    const g = st.g;
    const isFS = st.fs > 0;
    const bet = isFS ? st.fsBet : betUSD();
    let cost = 0;
    if (!isFS) {
      cost = opts.buy ? bet * BONUS_BUY_PRICE[g.model] : bet;
      if (!App.placeBet(cost)) { stopAuto(); return; }
    }
    setBusy(true);
    clearWin();
    if (!isFS) setWin(0);
    if (isFS) { st.fs--; fsBar(); }
    App.beep(300, 0.1, 'sine', 0.03);

    const force = opts.buy ? (g.model === 'lines' ? 3 : 4) : 0;
    const res = g.model === 'lines' ? E.spinLines(isFS, force) : g.model === 'cluster' ? E.spinCluster(isFS, force) : E.spinClassic();
    const first = g.model === 'cluster' ? res.initial : res.grid;
    // remember the round so it can be paid out even if the player leaves mid-animation
    me.pending = { isFS, cost, bet, win: round2(res.total * bet), award: res.fsAward, winAdded: false };

    await spinAnim(first);
    if (gone(me)) return;
    st.grid = first.map(c => c.slice());

    if (g.model === 'cluster') {
      await playTumbles(res, bet);
      if (gone(me)) return;
      if (res.orb) {
        await showOrb(res.orb);
        if (gone(me)) return;
      }
      if (res.scatters >= 4 || (isFS && res.scatters >= 3)) {
        const sc = [];
        st.grid.forEach((col, c) => col.forEach((s, r) => { if (s === E.CLUSTER.SCATTER) sc.push([c, r]); }));
        highlight(sc);
      }
    } else if (res.wins.length) {
      res.wins.forEach(w => highlight(w.cells));
      drawLines(res.wins);
    }

    const winUSD = round2(res.total * bet);
    const mult = winUSD / bet;
    if (isFS) { st.fsTotal = round2(st.fsTotal + winUSD); me.pending.winAdded = true; if (winUSD > 0) setWin(st.fsTotal, true); fsBar(); }
    else if (winUSD > 0) setWin(winUSD, true);

    if (winUSD > 0) {
      if (mult >= 10) await bigWin(winUSD, mult, bet);
      else {
        App.jingle(false);
        if (mult >= 3) Coins.burst(500, 1);
        await wait(st.turbo ? 300 : 900);
      }
    }
    if (gone(me)) return;

    if (!isFS) App.settle(g.id, cost, winUSD);

    // free spins trigger / retrigger
    if (res.fsAward > 0) {
      stopCycle();
      if (!isFS) { st.fs = res.fsAward; st.fsBet = bet; st.fsTotal = 0; st.shownWin = 0; }
      else st.fs += res.fsAward;
      me.pending = null;
      App.busy = true;
      fsBar();
      App.jingle(true);
      Coins.burst(1200, 2);
      await banner(`<div class="wb-rays"></div><div class="wb-t glow-text">${t('free_spins').toUpperCase()}</div><div class="wb-a">${t('fs_won', { n: res.fsAward })}</div>`, 2600, 'fs-intro');
      if (gone(me)) return;
    }
    me.pending = null;

    setBusy(false);

    if (st.fs > 0) { setTimeout(() => { if (!gone(me)) spin(); }, st.turbo ? 300 : 700); return; }

    if (isFS) { // free spins just ended
      const total = st.fsTotal;
      App.settle(g.id, 0, total, 'FS');
      st.fsTotal = 0;
      App.busy = false;
      if (total > 0) Coins.burst(1500, 3);
      await banner(`<div class="wb-rays"></div><div class="wb-t glow-text">${t('fs_total')}</div><div class="wb-a">${App.fmt(total)}</div>`, 3200, 'fs-intro');
      if (gone(me)) return;
      fsBar();
      setBusy(false);
    }

    // show each winning line in turn (like real slots) while idle
    if (g.model !== 'cluster' && res.wins && res.wins.length > 1 && st.auto === 0 && !isFS) startCycle(res.wins, bet);

    if (st.auto > 0) {
      if (st.auto !== Infinity) st.auto--;
      if (st.auto > 0) { setBusy(false); setTimeout(() => { if (!gone(me) && st.auto > 0) spin(); }, st.turbo ? 200 : 500); }
      else stopAuto();
    }
  }

  function stopAuto() {
    if (!st) return;
    st.auto = 0;
    setBusy(st.busy);
  }

  function openAuto() {
    if (st.busy || st.fs > 0) return;
    const m = App.modal(`<div class="modal-head"><h3>${t('auto')}</h3><button class="modal-x" data-close>✕</button></div>
      <div class="modal-body"><div class="amount-grid">
        ${[10, 25, 50, 100, 500, '∞'].map(n => `<button class="amount-btn" data-n="${n}">${n}</button>`).join('')}</div></div>`);
    $$('[data-n]', m).forEach(b => b.onclick = () => {
      App.closeModal();
      st.auto = b.dataset.n === '∞' ? Infinity : +b.dataset.n;
      setBusy(false);
      spin();
    });
  }

  function buyBonus() {
    if (st.busy || st.fs > 0) return;
    const price = betUSD() * BONUS_BUY_PRICE[st.g.model];
    App.confirm(t('buy_confirm', { price: App.fmt(price) }), () => {
      stopAuto();
      spin({ buy: true });
    });
  }

  /* ---------- paytable ---------- */
  function paytable(g) {
    const m = MODEL[g.model];
    const f = (v) => +(v * m.scale).toFixed(2);
    let items = '', info = '';
    if (g.model === 'lines') {
      for (let s = 8; s >= 0; s--) {
        const p = m.pays[s];
        items += `<div class="pt-item"><span class="s">${g.symbols[s]}</span><div>
          ${s === 8 ? '<b>WILD</b><br>' : ''}5× <b>${f(p[5])}x</b><br>4× <b>${f(p[4])}x</b><br>3× <b>${f(p[3])}x</b></div></div>`;
      }
      items += `<div class="pt-item"><span class="s">${g.symbols[9]}</span><div><b>SCATTER</b><br>5× <b>${f(m.scatterPay[5])}x</b><br>4× <b>${f(m.scatterPay[4])}x</b><br>3× <b>${f(m.scatterPay[3])}x</b></div></div>`;
      info = `<p>${t('lines_info')}</p><p>${t('wild_info')}</p><p>${t('scatter_info')}</p>`;
    } else if (g.model === 'cluster') {
      for (let s = 7; s >= 0; s--) {
        const p = m.pays[s];
        items += `<div class="pt-item"><span class="s">${g.symbols[s]}</span><div>12+ <b>${f(p[2])}x</b><br>10-11 <b>${f(p[1])}x</b><br>8-9 <b>${f(p[0])}x</b></div></div>`;
      }
      items += `<div class="pt-item"><span class="s">${g.symbols[8]}</span><div><b>SCATTER</b><br>6× <b>${f(m.scatterPay[6])}x</b><br>5× <b>${f(m.scatterPay[5])}x</b><br>4× <b>${f(m.scatterPay[4])}x</b></div></div>`;
      info = `<p>${t('cluster_info')}</p><p>${t('cluster_scatter')}</p>`;
    } else {
      for (let s = 6; s >= 0; s--) {
        items += `<div class="pt-item"><span class="s">${g.symbols[s]}</span><div>3× <b>${f(m.pays[s])}x</b>${s === 0 ? `<br>2× <b>${f(m.anyTwoCherry)}x</b>` : ''}</div></div>`;
      }
      info = `<p>${t('classic_info')}</p>`;
    }
    App.modal(`<div class="modal-head"><h3>${esc(g.name)} — ${t('paytable')}</h3><button class="modal-x" data-close>✕</button></div>
      <div class="modal-body"><p class="muted">${t('provider')}: ${esc(App.providerName(g.provider))} · ${t('rtp')}: ${RTP[g.model]}% · ${t('volatility')}: ${t('vol_' + g.vol)}</p>
      <p class="muted" style="font-size:13px">${t('pays')}</p>
      <div class="paytable-grid">${items}</div><div class="muted" style="font-size:14px;display:grid;gap:6px">${info}</div></div>`, { wide: true });
  }

  window.SlotUI = { mount };
})();
