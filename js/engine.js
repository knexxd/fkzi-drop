/* =========================================================
   Slot math engine (pure logic, no DOM)
   Three machine models:
     - lines   : 5x3, 10 paylines, wild + scatter, free spins x2
     - cluster : 6x5 "pay anywhere" (8+ same symbols), tumbles,
                 free spins with multiplier orbs
     - classic : 3x3, 5 paylines, 3-of-a-kind only
   All win values are multipliers of the TOTAL bet.
   ========================================================= */
(function (root) {
  'use strict';

  function pickWeighted(weights, total) {
    let r = Math.random() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r < 0) return i;
    }
    return weights.length - 1;
  }
  const sum = (a) => a.reduce((s, v) => s + v, 0);

  /* ---------------- LINES MODEL ---------------- */
  const LINES_5x3 = [
    [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2],
    [0, 1, 2, 1, 0], [2, 1, 0, 1, 2], [0, 0, 1, 2, 2],
    [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1]
  ];

  const LINES = {
    reels: 5, rows: 3,
    // symbols: 0-3 low, 4-7 high, 8 wild, 9 scatter
    weights: [11, 11, 11, 11, 5, 4, 3, 2.4, 2.2, 1.4], // bonus ~1 in 240 spins
    WILD: 8, SCATTER: 9,
    // pays[symbol][count] (per line, multiple of total bet)
    pays: [
      [0, 0, 0, 0.1, 0.3, 1],
      [0, 0, 0, 0.1, 0.3, 1],
      [0, 0, 0, 0.15, 0.4, 1.25],
      [0, 0, 0, 0.15, 0.4, 1.25],
      [0, 0, 0, 0.5, 2, 8],
      [0, 0, 0, 0.75, 3, 12],
      [0, 0, 0, 1, 5, 20],
      [0, 0, 0, 2, 15, 100],
      [0, 0, 0, 2, 15, 100]
    ],
    scatterPay: { 3: 2, 4: 10, 5: 50 },
    freeSpins: { 3: 10, 4: 12, 5: 15 },
    fsMultiplier: 3,
    fsWildBoost: 5,
    scale: 5.54, // calibrated: RTP ~94.5%, hit ~27%, half of wins < bet
    paylines: LINES_5x3
  };

  function reelWeights(m, reel, isFS) {
    const w = m.weights.slice();
    if (isFS) w[m.WILD] *= m.fsWildBoost; // more wilds during free spins
    if (reel === 0) w[m.WILD] = 0; // no wild on the first reel
    return w;
  }

  function genLinesGrid(m, isFS) {
    const grid = [];
    for (let r = 0; r < m.reels; r++) {
      const w = reelWeights(m, r, isFS), t = sum(w), col = [];
      for (let row = 0; row < m.rows; row++) col.push(pickWeighted(w, t));
      grid.push(col);
    }
    return grid;
  }

  function evalLines(m, grid, isFS) {
    const wins = [];
    let total = 0;
    m.paylines.forEach((line, li) => {
      let base = -1;
      for (let r = 0; r < m.reels; r++) {
        const s = grid[r][line[r]];
        if (s !== m.WILD) { base = s; break; }
      }
      if (base === m.SCATTER) return;
      if (base === -1) base = m.WILD;
      let count = 0;
      for (let r = 0; r < m.reels; r++) {
        const s = grid[r][line[r]];
        if (s === base || s === m.WILD) count++; else break;
      }
      const pay = (m.pays[base] || [])[count] || 0;
      if (pay > 0) {
        const mult = pay * m.scale * (isFS ? m.fsMultiplier : 1);
        total += mult;
        const cells = [];
        for (let r = 0; r < count; r++) cells.push([r, line[r]]);
        wins.push({ line: li, sym: base, count, mult, cells });
      }
    });
    // scatters
    const scat = [];
    grid.forEach((col, r) => col.forEach((s, row) => { if (s === m.SCATTER) scat.push([r, row]); }));
    let fsAward = 0;
    if (scat.length >= 3) {
      const n = Math.min(5, scat.length);
      const mult = m.scatterPay[n] * m.scale * (isFS ? m.fsMultiplier : 1);
      total += mult;
      wins.push({ line: -1, sym: m.SCATTER, count: n, mult, cells: scat });
      fsAward = isFS ? 5 : m.freeSpins[n];
    }
    return { wins, total, fsAward, scatters: scat.length };
  }

  function spinLines(isFS, forceScatters) {
    const m = LINES;
    const grid = genLinesGrid(m, isFS);
    if (forceScatters) placeScatters(grid, m.SCATTER, forceScatters, m.rows);
    const res = evalLines(m, grid, isFS);
    return Object.assign({ model: 'lines', grid }, res);
  }

  function placeScatters(grid, SC, n, rows) {
    // ensure exactly at least n scatters on distinct reels
    const reels = grid.map((_, i) => i).sort(() => Math.random() - 0.5);
    let have = 0;
    grid.forEach(col => col.forEach(s => { if (s === SC) have++; }));
    for (const r of reels) {
      if (have >= n) break;
      if (grid[r].includes(SC)) continue;
      grid[r][Math.floor(Math.random() * rows)] = SC;
      have++;
    }
  }

  /* ---------------- CLUSTER MODEL ---------------- */
  const CLUSTER = {
    cols: 6, rows: 5,
    // 0-3 low, 4-7 high, 8 scatter
    weights: [13, 13, 12, 12, 9, 8, 7, 5, 1.5], // bonus ~1 in 450 spins
    fsWeights: [20, 18, 5, 5, 14, 11, 8, 6, 1.2], // free spins: fewer symbol kinds -> more clusters
    SCATTER: 8,
    // pays by count bucket: [8-9, 10-11, 12+]
    pays: [
      [0.1, 0.25, 0.75], [0.15, 0.3, 1], [0.2, 0.4, 1.5], [0.25, 0.5, 2],
      [0.4, 0.9, 4], [0.5, 1, 5], [0.8, 1.5, 8], [1.5, 4, 15]
    ],
    minCount: 8,
    scatterPay: { 4: 3, 5: 5, 6: 100 },
    freeSpins: 10,
    orbChance: 0.6,
    orbValues: [2, 3, 4, 5, 8, 10, 15, 20, 25, 50, 100],
    orbWeights: [24, 20, 16, 12, 9, 7, 4, 3, 2, 1, 0.3],
    scale: 4.59 // calibrated: RTP ~94.5%
  };

  function genCell(m, isFS) { const w = isFS && m.fsWeights ? m.fsWeights : m.weights; return pickWeighted(w, sum(w)); }
  function genClusterGrid(m, isFS) {
    const g = [];
    for (let c = 0; c < m.cols; c++) {
      const col = [];
      for (let r = 0; r < m.rows; r++) col.push(genCell(m, isFS));
      g.push(col);
    }
    return g;
  }
  const cloneGrid = (g) => g.map(c => c.slice());

  function spinCluster(isFS, forceScatters) {
    const m = CLUSTER;
    let grid = genClusterGrid(m, isFS);
    if (forceScatters) placeScatters(grid, m.SCATTER, forceScatters, m.rows);
    const initial = cloneGrid(grid);
    const steps = [];
    let total = 0;
    let scatters = 0;
    grid.forEach(col => col.forEach(s => { if (s === m.SCATTER) scatters++; }));

    for (let guard = 0; guard < 50; guard++) {
      const counts = {};
      grid.forEach(col => col.forEach(s => { if (s !== m.SCATTER) counts[s] = (counts[s] || 0) + 1; }));
      const winSyms = Object.keys(counts).map(Number).filter(s => counts[s] >= m.minCount);
      if (!winSyms.length) break;
      let mult = 0;
      const cells = [];
      winSyms.forEach(s => {
        const n = counts[s];
        const b = n >= 12 ? 2 : n >= 10 ? 1 : 0;
        mult += m.pays[s][b] * m.scale;
        grid.forEach((col, c) => col.forEach((v, r) => { if (v === s) cells.push([c, r]); }));
      });
      total += mult;
      steps.push({ grid: cloneGrid(grid), cells, mult, syms: winSyms.map(s => ({ sym: s, count: counts[s] })) });
      // tumble: remove winners, drop down, refill from top
      const winSet = new Set(cells.map(([c, r]) => c + ':' + r));
      grid = grid.map((col, c) => {
        const keep = col.filter((v, r) => !winSet.has(c + ':' + r));
        const fill = [];
        while (fill.length + keep.length < m.rows) fill.push(genCell(m, isFS));
        return fill.concat(keep);
      });
    }

    let scatterWin = 0, fsAward = 0;
    if (scatters >= 4) {
      scatterWin = m.scatterPay[Math.min(6, scatters)] * m.scale;
      fsAward = isFS ? 5 : m.freeSpins;
    } else if (isFS && scatters >= 3) {
      fsAward = 5;
    }

    // multiplier orbs only during free spins
    let orb = 0;
    if (isFS && Math.random() < m.orbChance) {
      orb = m.orbValues[pickWeighted(m.orbWeights, sum(m.orbWeights))];
      if (Math.random() < 0.15) orb += m.orbValues[pickWeighted(m.orbWeights, sum(m.orbWeights))];
    }
    const tumbleWin = total;
    if (orb && tumbleWin > 0) total = tumbleWin * orb;
    total += scatterWin;

    return {
      model: 'cluster', initial, steps, finalGrid: grid,
      total, tumbleWin, scatterWin, scatters, fsAward, orb
    };
  }

  /* ---------------- CLASSIC MODEL ---------------- */
  const CLASSIC = {
    reels: 3, rows: 3,
    // 0 cherry ... 6 top (diamond/seven)
    weights: [15, 13, 12, 9, 6, 4, 2.2],
    pays: [0.4, 0.6, 0.8, 1.5, 3, 8, 25], // 3-of-a-kind, per line
    anyTwoCherry: 0.15,
    paylines: [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]],
    scale: 5.27 // calibrated: RTP ~94.5%
  };

  function spinClassic() {
    const m = CLASSIC, t = sum(m.weights);
    const grid = [];
    for (let r = 0; r < m.reels; r++) {
      const col = [];
      for (let row = 0; row < m.rows; row++) col.push(pickWeighted(m.weights, t));
      grid.push(col);
    }
    const wins = [];
    let total = 0;
    m.paylines.forEach((line, li) => {
      const a = grid[0][line[0]], b = grid[1][line[1]], c = grid[2][line[2]];
      if (a === b && b === c) {
        const mult = m.pays[a] * m.scale;
        total += mult;
        wins.push({ line: li, sym: a, count: 3, mult, cells: [[0, line[0]], [1, line[1]], [2, line[2]]] });
      } else if (a === 0 && b === 0) {
        const mult = m.anyTwoCherry * m.scale;
        total += mult;
        wins.push({ line: li, sym: 0, count: 2, mult, cells: [[0, line[0]], [1, line[1]]] });
      }
    });
    return { model: 'classic', grid, wins, total, fsAward: 0, scatters: 0 };
  }

  /* ---------------- ORIGINALS ---------------- */
  const HOUSE_EDGE = 0.01;

  // Mines: multiplier after k safe picks with m mines on 25 tiles
  function minesMultiplier(mines, picks) {
    let p = 1;
    for (let i = 0; i < picks; i++) p *= (25 - mines - i) / (25 - i);
    return picks === 0 ? 1 : (1 - HOUSE_EDGE) / p;
  }

  // Dice: roll 0.00-99.99, win if roll < target (under) or > target (over)
  function diceMultiplier(chance) { return (100 * (1 - HOUSE_EDGE)) / chance; }

  // Crash point: house edge 1%
  function crashPoint() {
    const r = Math.random();
    if (r < HOUSE_EDGE) return 1.0;
    return Math.max(1, Math.floor((0.99 / (1 - r)) * 100) / 100);
  }

  root.SlotEngine = {
    LINES, CLUSTER, CLASSIC,
    spinLines, spinCluster, spinClassic,
    minesMultiplier, diceMultiplier, crashPoint, HOUSE_EDGE,
    // simulation helper for RTP calibration
    simulate(model, spins) {
      let bet = 0, won = 0, fsTriggers = 0;
      const spinFn = { lines: spinLines, cluster: spinCluster, classic: spinClassic }[model];
      for (let i = 0; i < spins; i++) {
        bet += 1;
        const r = spinFn(false);
        won += r.total;
        let fs = r.fsAward;
        if (fs) fsTriggers++;
        let guard = 0;
        while (fs > 0 && guard++ < 500) {
          fs--;
          const f = spinFn(true);
          won += f.total;
          fs += f.fsAward;
        }
      }
      return { rtp: won / bet, fsRate: fsTriggers / spins };
    },
    // average value of a bonus round (for pricing "bonus buy")
    simulateBonus(model, rounds) {
      const spinFn = model === 'lines' ? spinLines : spinCluster;
      let won = 0;
      for (let i = 0; i < rounds; i++) {
        const r = spinFn(false, model === 'lines' ? 3 : 4);
        won += r.total;
        let fs = r.fsAward, guard = 0;
        while (fs > 0 && guard++ < 500) {
          fs--;
          const f = spinFn(true);
          won += f.total;
          fs += f.fsAward;
        }
      }
      return won / rounds;
    }
  };
})(window);
