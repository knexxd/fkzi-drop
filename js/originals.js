/* =========================================================
   FKZI Originals: Mines, Dice, Crash (house edge 1%)
   ========================================================= */
(function () {
  'use strict';
  const { $, $$ } = App;
  const t = (...a) => App.t(...a);
  const E = window.SlotEngine;
  const round2 = (v) => Math.floor(v * 100) / 100;

  /* shared bet input (value in display currency) */
  function betField(id) {
    const def = App.cur === 'UAH' ? 40 : 1;
    const saved = localStorage.getItem('fkzi_obet_' + App.cur);
    return `<div class="field" style="margin:0"><label>${t('bet')} (${App.cur})</label><div class="bet-input">
      <input class="input" id="${id}" type="number" min="0" step="any" value="${saved || def}">
      <button class="mini" data-bm="0.5">½</button><button class="mini" data-bm="2">2×</button></div></div>`;
  }
  function bindBet(root, id) {
    const inp = $('#' + id, root);
    $$('[data-bm]', root).forEach(b => b.onclick = () => {
      if (inp.disabled) return;
      inp.value = Math.max(0.01, round2(parseFloat(inp.value || 0) * parseFloat(b.dataset.bm)));
    });
    return () => {
      const v = parseFloat(inp.value);
      const minUsd = 0.1;
      if (!(v > 0) || App.toUSD(v) < minUsd - 1e-9) { App.toast(t('min_amount', { amount: App.fmt(minUsd) }), 'err'); return 0; }
      localStorage.setItem('fkzi_obet_' + App.cur, v);
      return App.toUSD(v);
    };
  }

  function mount(root, g) {
    ({ mines: mountMines, dice: mountDice, crash: mountCrash })[g.model](root, g);
  }

  /* ======================= MINES ======================= */
  function mountMines(root, g) {
    const s = { active: false, mines: new Set(), picks: 0, bet: 0, count: +(localStorage.getItem('fkzi_mines') || 3) };
    root.innerHTML = `<div class="orig-wrap">
      <div class="orig-side">${betField('mBet')}
        <div class="field" style="margin:0"><label>${t('mines_count')}</label>
          <select class="select" id="mCount" style="width:100%;height:46px">${Array.from({ length: 24 }, (_, i) => i + 1).map(n => `<option ${n === s.count ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="mult-display"><div><span>${t('current_mult')}</span><b id="mCur">1.00x</b></div><div><span>${t('next_mult')}</span><b id="mNext">—</b></div></div>
        <button class="btn btn-green btn-lg btn-block" id="mGo">${t('start_game')}</button>
        <p class="muted center" style="font-size:13px" id="mMsg">${t('pick_tile')}</p>
      </div>
      <div class="orig-stage"><div class="mines-grid" id="mGrid">${Array.from({ length: 25 }, (_, i) => `<button class="tile" data-i="${i}" disabled></button>`).join('')}</div></div></div>`;
    const getBet = bindBet(root, 'mBet');
    const tiles = $$('.tile', root);
    const upd = () => {
      $('#mCur').textContent = E.minesMultiplier(s.count, s.picks).toFixed(2) + 'x';
      $('#mNext').textContent = s.picks < 25 - s.count ? E.minesMultiplier(s.count, s.picks + 1).toFixed(2) + 'x' : '—';
      const btn = $('#mGo');
      if (s.active) {
        btn.className = 'btn btn-gold btn-lg btn-block';
        btn.textContent = `${t('cashout')} ${App.fmt(s.bet * E.minesMultiplier(s.count, s.picks))}`;
        btn.disabled = s.picks === 0;
      } else {
        btn.className = 'btn btn-green btn-lg btn-block';
        btn.textContent = t('start_game');
        btn.disabled = false;
      }
      $('#mCount').disabled = s.active;
      $('#mBet').disabled = s.active;
    };
    $('#mCount').onchange = (e) => { s.count = +e.target.value; localStorage.setItem('fkzi_mines', s.count); upd(); };
    upd();

    const revealAll = (hit) => {
      tiles.forEach((tl, i) => {
        if (tl.classList.contains('gem') || tl.classList.contains('bomb')) return;
        tl.classList.add(s.mines.has(i) ? 'bomb' : 'gem', 'dim');
        tl.textContent = s.mines.has(i) ? '💣' : '💎';
        if (i === hit) tl.classList.remove('dim');
      });
      tiles.forEach(tl => tl.disabled = true);
    };
    const end = (won) => {
      s.active = false;
      App.busy = false;
      upd();
      void won;
    };
    const cashout = () => {
      const win = round2(s.bet * E.minesMultiplier(s.count, s.picks));
      App.settle(g.id, s.bet, win);
      App.jingle(true);
      $('#mMsg').innerHTML = `<b class="pos">${t('you_won', { amount: App.fmt(win) })}</b>`;
      revealAll(-1);
      end(true);
    };

    $('#mGo').onclick = () => {
      if (s.active) { cashout(); return; }
      const bet = getBet();
      if (!bet || !App.placeBet(bet)) return;
      s.bet = bet; s.picks = 0; s.active = true; App.busy = true;
      s.mines = new Set();
      while (s.mines.size < s.count) s.mines.add(Math.floor(Math.random() * 25));
      tiles.forEach(tl => { tl.className = 'tile'; tl.textContent = ''; tl.disabled = false; });
      $('#mMsg').textContent = t('pick_tile');
      upd();
    };
    tiles.forEach((tl, i) => tl.onclick = () => {
      if (!s.active || tl.classList.contains('gem')) return;
      if (s.mines.has(i)) {
        tl.classList.add('bomb'); tl.textContent = '💥';
        App.beep(120, 0.4, 'sawtooth', 0.08);
        revealAll(i);
        App.settle(g.id, s.bet, 0);
        $('#mMsg').innerHTML = `<b class="neg">${t('boom')}</b>`;
        end(false);
        return;
      }
      s.picks++;
      tl.classList.add('gem'); tl.textContent = '💎'; tl.disabled = true;
      App.beep(600 + s.picks * 50, 0.1, 'triangle', 0.05);
      upd();
      if (s.picks === 25 - s.count) cashout();
    });

    App.cleanup = () => {
      if (!s.active) return;
      if (s.picks > 0) App.settle(g.id, s.bet, round2(s.bet * E.minesMultiplier(s.count, s.picks)));
      else App.addBalance(s.bet); // refund an untouched round
    };
  }

  /* ======================= DICE ======================= */
  function mountDice(root, g) {
    const s = { target: +(localStorage.getItem('fkzi_dice_t') || 50), over: localStorage.getItem('fkzi_dice_o') === '1', rolling: false };
    root.innerHTML = `<div class="orig-wrap">
      <div class="orig-side">${betField('dBet')}
        <div class="toggle-group" style="display:flex"><button style="flex:1" id="dUnder">${t('roll_under')}</button><button style="flex:1" id="dOver">${t('roll_over')}</button></div>
        <div class="mult-display"><div><span>${t('chance')}</span><b id="dChance"></b></div><div><span>${t('multiplier')}</span><b id="dMult"></b></div></div>
        <div class="mult-display"><div><span>${t('payout')}</span><b id="dPay"></b></div></div>
        <button class="btn btn-green btn-lg btn-block" id="dGo">🎲 ${t('roll')}</button>
      </div>
      <div class="orig-stage"><div class="dice-stage">
        <div class="dice-result" id="dRes">50.00</div>
        <div class="range-wrap"><div class="range-track" id="dTrack"></div>
          <div class="dice-marker" id="dMark" style="left:50%;display:none">0</div>
          <input type="range" id="dRange" min="2" max="98" step="1" value="${s.target}"></div>
        <div class="dice-info"><div class="stat"><span>${s.over ? t('roll_over') : t('roll_under')}</span><b id="dTgt"></b></div>
          <div class="stat"><span>${t('chance')}</span><b id="dCh2"></b></div><div class="stat"><span>${t('multiplier')}</span><b id="dM2"></b></div></div>
      </div></div></div>`;
    const getBet = bindBet(root, 'dBet');
    const chance = () => (s.over ? 100 - s.target : s.target);
    const upd = () => {
      const c = chance(), m = E.diceMultiplier(c);
      $('#dUnder').classList.toggle('on', !s.over);
      $('#dOver').classList.toggle('on', s.over);
      $('#dChance').textContent = c.toFixed(2) + '%';
      $('#dCh2').textContent = c.toFixed(2) + '%';
      $('#dMult').textContent = m.toFixed(4) + 'x';
      $('#dM2').textContent = m.toFixed(4) + 'x';
      $('#dTgt').textContent = s.target.toFixed(2);
      $('#dTgt').previousElementSibling.textContent = s.over ? t('roll_over') : t('roll_under');
      const v = parseFloat($('#dBet').value) || 0;
      $('#dPay').textContent = App.fmt(App.toUSD(v) * m);
      const p = (s.target - 0) / 100 * 100;
      $('#dTrack').style.background = s.over
        ? `linear-gradient(90deg, var(--red) ${p}%, var(--green) ${p}%)`
        : `linear-gradient(90deg, var(--green) ${p}%, var(--red) ${p}%)`;
    };
    $('#dRange').oninput = (e) => { s.target = +e.target.value; localStorage.setItem('fkzi_dice_t', s.target); upd(); };
    $('#dBet').oninput = upd;
    $('#dUnder').onclick = () => { s.over = false; localStorage.setItem('fkzi_dice_o', '0'); upd(); };
    $('#dOver').onclick = () => { s.over = true; localStorage.setItem('fkzi_dice_o', '1'); upd(); };
    upd();

    let anim = 0;
    $('#dGo').onclick = () => {
      if (s.rolling) return;
      const bet = getBet();
      if (!bet || !App.placeBet(bet)) return;
      s.rolling = true; App.busy = true;
      $('#dGo').disabled = true;
      const roll = Math.floor(Math.random() * 10000) / 100;
      const win = s.over ? roll > s.target : roll < s.target;
      const mult = E.diceMultiplier(chance());
      s.pending = { bet, payout: win ? round2(bet * mult) : 0 }; // settled even if the player leaves mid-roll
      const res = $('#dRes'), mark = $('#dMark');
      res.className = 'dice-result';
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / 450);
        const v = k < 1 ? Math.random() * 100 : roll;
        res.textContent = v.toFixed(2);
        if (k < 1) { App.beep(400 + Math.random() * 400, 0.02, 'square', 0.015); anim = requestAnimationFrame(step); return; }
        mark.style.display = '';
        mark.style.left = `calc(18px + (100% - 36px) * ${roll / 100})`;
        mark.textContent = roll.toFixed(2);
        res.classList.add(win ? 'win' : 'lose');
        const payout = win ? round2(bet * mult) : 0;
        App.settle(g.id, bet, payout);
        s.pending = null;
        if (win) App.jingle(false); else App.beep(150, 0.25, 'sawtooth', 0.05);
        s.rolling = false; App.busy = false;
        $('#dGo').disabled = false;
      };
      anim = requestAnimationFrame(step);
    };
    App.cleanup = () => { cancelAnimationFrame(anim); if (s.pending) { App.settle(g.id, s.pending.bet, s.pending.payout); s.pending = null; } };
  }

  /* ======================= CRASH ======================= */
  const crashHistory = [];
  function mountCrash(root, g) {
    const s = { phase: 'idle', bet: 0, cashed: 0, crashAt: 1, t0: 0, m: 1, raf: 0, auto: +(localStorage.getItem('fkzi_crash_auto') || 2) };
    root.innerHTML = `<div class="orig-wrap">
      <div class="orig-side">${betField('cBetIn')}
        <div class="field" style="margin:0"><label>${t('auto_cashout')} (x)</label>
          <input class="input" id="cAuto" type="number" min="1.01" step="0.01" value="${s.auto}"></div>
        <button class="btn btn-green btn-lg btn-block" id="cGo">${t('place_bet')}</button>
        <p class="muted center" style="font-size:13px" id="cMsg">&nbsp;</p>
      </div>
      <div class="orig-stage" style="padding:16px"><div class="crash-stage">
        <canvas id="cCanvas"></canvas>
        <div class="crash-mult" id="cMult">1.00x<small>${t('place_bet')}</small></div>
        <div class="crash-history" id="cHist"></div>
      </div></div></div>`;
    const getBet = bindBet(root, 'cBetIn');
    const canvas = $('#cCanvas'), ctx = canvas.getContext('2d');
    const K = 0.00016; // growth speed
    const multAt = (ms) => Math.pow(Math.E, K * ms);

    const hist = () => {
      $('#cHist').innerHTML = crashHistory.slice(0, 14).map(v => `<span class="${v >= 2 ? 'hi' : 'lo'}">${v.toFixed(2)}x</span>`).join('');
    };
    hist();

    const draw = (elapsed, crashed) => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const padL = 40, padB = 30, padT = 40;
      const maxT = Math.max(8000, elapsed * 1.1);
      const maxM = Math.max(2, multAt(elapsed) * 1.15);
      // grid
      ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.font = '11px Segoe UI';
      for (let i = 0; i <= 4; i++) {
        const y = padT + (h - padT - padB) * i / 4;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w, y); ctx.stroke();
        ctx.fillText((maxM - (maxM - 1) * i / 4).toFixed(1) + 'x', 2, y + 4);
      }
      const X = (ms) => padL + (w - padL - 10) * ms / maxT;
      const Y = (m) => h - padB - (h - padT - padB) * (m - 1) / (maxM - 1);
      if (elapsed <= 0) return;
      const pts = [];
      for (let i = 0; i <= 80; i++) { const ms = elapsed * i / 80; pts.push([X(ms), Y(multAt(ms))]); }
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      const col = crashed ? '255,75,92' : '255,75,216';
      grad.addColorStop(0, `rgba(${col},0)`); grad.addColorStop(1, `rgba(${col},.35)`);
      ctx.beginPath(); ctx.moveTo(pts[0][0], h - padB);
      pts.forEach(p => ctx.lineTo(p[0], p[1]));
      ctx.lineTo(pts[pts.length - 1][0], h - padB); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.strokeStyle = crashed ? '#ff4b5c' : '#ff4bd8'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.stroke();
      const tip = pts[pts.length - 1];
      ctx.font = '34px Segoe UI Emoji, Apple Color Emoji, sans-serif';
      ctx.fillText(crashed ? '💥' : '🚀', tip[0] - 16, tip[1] + 10);
    };
    draw(0);

    const btnState = () => {
      const b = $('#cGo');
      if (!b) return;
      if (s.phase === 'flying' && !s.cashed) { b.className = 'btn btn-gold btn-lg btn-block'; b.textContent = `${t('cashout')} ${App.fmt(s.bet * s.m)}`; b.disabled = false; }
      else if (s.phase === 'flying') { b.disabled = true; }
      else { b.className = 'btn btn-green btn-lg btn-block'; b.textContent = t('place_bet'); b.disabled = s.phase === 'cooldown'; }
      $('#cBetIn').disabled = s.phase !== 'idle';
      $('#cAuto').disabled = s.phase !== 'idle';
    };

    const doCash = (m) => {
      if (s.cashed || s.phase !== 'flying') return;
      s.cashed = m;
      const win = round2(s.bet * m);
      App.settle(g.id, s.bet, win);
      App.jingle(false);
      $('#cMsg').innerHTML = `<b class="pos">${t('cashed_out')} ${m.toFixed(2)}x · +${App.fmt(win)}</b>`;
      btnState();
    };

    const frame = (now) => {
      const el = now - s.t0;
      s.m = multAt(el);
      if (!s.cashed && s.auto >= 1.01 && s.m >= s.auto && s.auto < s.crashAt) doCash(s.auto);
      if (s.m >= s.crashAt) {
        s.m = s.crashAt;
        const elC = Math.log(s.crashAt) / K;
        draw(elC, true);
        $('#cMult').className = 'crash-mult crashed';
        $('#cMult').innerHTML = `${s.crashAt.toFixed(2)}x<small>${t('crashed')} ${s.crashAt.toFixed(2)}x</small>`;
        if (!s.cashed) {
          App.settle(g.id, s.bet, 0);
          $('#cMsg').innerHTML = `<b class="neg">${t('you_lost')}</b>`;
        }
        App.beep(110, 0.5, 'sawtooth', 0.07);
        crashHistory.unshift(s.crashAt); hist();
        s.phase = 'cooldown'; App.busy = false; btnState();
        setTimeout(() => { if (s.phase === 'cooldown') { s.phase = 'idle'; btnState(); } }, 1200);
        return;
      }
      draw(el, false);
      $('#cMult').className = 'crash-mult';
      $('#cMult').innerHTML = `${s.m.toFixed(2)}x<small>${s.cashed ? t('cashed_out') + ' ' + s.cashed.toFixed(2) + 'x' : t('in_flight')}</small>`;
      if (!s.cashed) $('#cGo').textContent = `${t('cashout')} ${App.fmt(s.bet * s.m)}`;
      s.raf = requestAnimationFrame(frame);
    };

    $('#cGo').onclick = () => {
      if (s.phase === 'flying') { doCash(Math.floor(s.m * 100) / 100); return; }
      if (s.phase !== 'idle') return;
      const bet = getBet();
      s.auto = parseFloat($('#cAuto').value) || 0;
      localStorage.setItem('fkzi_crash_auto', s.auto);
      if (!bet || !App.placeBet(bet)) return;
      s.bet = bet; s.cashed = 0; s.crashAt = E.crashPoint(); s.phase = 'flying'; App.busy = true;
      $('#cMsg').innerHTML = '&nbsp;';
      btnState();
      s.t0 = performance.now();
      s.raf = requestAnimationFrame(frame);
    };
    btnState();

    App.cleanup = () => {
      cancelAnimationFrame(s.raf);
      // leaving mid-flight counts as cashing out at the current multiplier (if it hasn't crashed)
      if (s.phase === 'flying' && !s.cashed) App.settle(g.id, s.bet, round2(s.bet * Math.min(s.m, s.crashAt)));
    };
  }

  window.Originals = { mount };
})();
