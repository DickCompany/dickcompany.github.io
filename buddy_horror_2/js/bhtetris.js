/* =====================================================================================================
   ТЕТРИС-ДУЭЛЬ С БАДИХОРРОРОМ — мини-игра на компе Глеба (вечер перед второй ночью).
   Ремейк тетриса из первой части (дуэль в 5–6 ночи), но как босс-файт в духе tetr.io:
   два стакана, атаки мусорными линиями, T-спины, бэк-ту-бэк, комбо, ALL CLEAR. Бадихоррор играет ботом
   (поиск всех достижимых положений фигуры BFS-ом — с подкатами и T-спинами — и оценка стакана на 1–2 хода вперёд).
   Бой — 3 раунда (у Бадихоррора 3 сердца, у Глеба 3 жизни); каждый раунд Бадихоррор быстрее и злее.
   Стиль — как «Бой с Бадихоррором»: чёрно-белое, цветом выделено только важное (атаки, T-спины, мусор, ALL CLEAR),
   тот же экран (5 бит + Байер, строки, зерно, ЭЛТ-включение) — шейдер и спрайты берутся из js/bhfight.js.
   Отдельный модуль: window.BHTetris.start(opts) / BHTetris.active(). opts — как у BHFight: ctx, sfxOut, snd(key), music(cmd), onExit(res).
   Управление: ←/→ — двигать, ↓ — мягкий сброс, ПРОБЕЛ — жёсткий, ↑/X — поворот по часовой, Z/Ctrl — против, A — на 180,
   C/Shift — запас (HOLD), Esc — держать для выхода. Звуки: ключи bht* в assets/sounds.js (промпты — tools/sounds.json), нет файла — процедурные.
   Отладка: bhtWin() — выиграть раунд, bhtState() — состояние.
   ===================================================================================================== */
(function () {
  'use strict';
  var __dv = {};
  var W = 640, H = 360, STEP = 1 / 120;
  var cv = null, bc = null, bx = null, fc = null, fx2 = null, octx = null, gl = null, glTex = null, glU = {};
  var atlasImg = null, ATLAS = {};
  var opts = null, raf = 0, lastT = 0;
  var keys = Object.create(null), pressed = Object.create(null);
  var G = { on: false };

  // ---------------------------------------------------------------- шрифт (5x7 из игры)
  var GL = {}, GA = {};
  function fontInit() { var f = window.__bhFont || {}, k; GL = {}; GA = {}; for (k in (f.F || {})) GL[k] = f.F[k]; for (k in (f.A || {})) GA[k] = f.A[k];
    var EX = { '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'], '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'], '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'], '♥': ['00000', '01010', '11111', '11111', '01110', '00100', '00000'], '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'] };
    for (k in EX) if (!GL[k]) GL[k] = EX[k]; }
  var gc = {};
  function glyph(ch, col) { var key = ch + col; if (gc[key] !== undefined) return gc[key]; var g = GL[ch]; if (!g) return (gc[key] = null);
    var c = document.createElement('canvas'); c.width = 5; c.height = 7; var x = c.getContext('2d'); x.fillStyle = col;
    for (var r = 0; r < 7; r++) for (var q = 0; q < 5; q++) if (g[r].charAt(q) === '1') x.fillRect(q, r, 1, 1); return (gc[key] = c); }
  function txt(s, x, y, col, sc) { if (BHL.en) s = BHL.T(s); sc = sc || 2; x = Math.round(x); y = Math.round(y);
    for (var i = 0; i < s.length; i++) { var ch = s.charAt(i).toUpperCase(); ch = GA[ch] || ch; if (ch === ' ') continue; var g = glyph(ch, col || '#fff'); if (g) bx.drawImage(g, x + i * 6 * sc, y, 5 * sc, 7 * sc); } }
  function txtO(s, x, y, col, sc) { sc = sc || 2; var o = Math.max(1, sc >> 1); [[-o, 0], [o, 0], [0, -o], [0, o], [-o, -o], [o, o], [-o, o], [o, -o]].forEach(function (d) { txt(s, x + d[0], y + d[1], '#000', sc); }); txt(s, x, y, col, sc); }
  function tw(s, sc) { if (BHL.en) s = BHL.T(s); sc = sc || 2; return s.length * 6 * sc - sc; }
  function txtC(s, cx, y, col, sc, outline) { (outline ? txtO : txt)(s, cx - tw(s, sc) / 2, y, col, sc); }

  // ---------------------------------------------------------------- звук: файл (bht*) или процедурный
  var A = null, sfxOut = null, ownCtx = false, noiseB = null;
  function audioInit() {
    A = opts.ctx || null;
    if (!A) { try { A = new (window.AudioContext || window.webkitAudioContext)(); ownCtx = true; } catch (e) { A = null; } }
    if (!A) return; if (A.state === 'suspended') { try { A.resume(); } catch (e) {} }
    var g = A.createGain(); g.gain.value = 0.5; var lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7500; g.connect(lp); lp.connect(opts.sfxOut || A.destination); sfxOut = g;
  }
  function tone(f, dur, type, vol, f2, when, out) {
    if (!A || !sfxOut) return; var t = (when || A.currentTime), o = A.createOscillator(), g = A.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(out || sfxOut); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, fq, when) {
    if (!A || !sfxOut) return; if (!noiseB) { var n = A.sampleRate, b = A.createBuffer(1, n, n), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; noiseB = b; }
    var t = when || A.currentTime, s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = noiseB; f.type = 'bandpass'; f.frequency.value = fq || 1200;
    g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(sfxOut); s.start(t); s.stop(t + dur + 0.02);
  }
  function snd(key, fb, v, r) { if (opts && opts.snd && opts.snd(key, v, r)) return; if (fb) fb(); }
  var S = {
    move: function () { snd('bhtMove', function () { tone(520, 0.025, 'square', 0.018); }); },
    rotate: function () { snd('bhtRotate', function () { tone(760, 0.03, 'square', 0.02, 900); }); },
    hold: function () { snd('bhtHold', function () { tone(400, 0.05, 'triangle', 0.035, 600); }); },
    drop: function () { snd('bhtHardDrop', function () { noise(0.08, 0.08, 500); tone(120, 0.08, 'square', 0.05, 60); }); },
    lock: function () { snd('bhtLock', function () { tone(200, 0.04, 'square', 0.03, 140); }); },
    clear: function (n) { snd(n >= 4 ? 'bhtQuad' : 'bhtClear', function () { for (var i = 0; i < Math.min(4, n); i++) tone(500 + i * 160, 0.12, 'square', 0.04, 0, A ? A.currentTime + i * 0.05 : 0); noise(0.2, 0.04, 3000); }); },
    tspin: function () { snd('bhtTSpin', function () { tone(300, 0.25, 'sawtooth', 0.05, 1200); tone(900, 0.2, 'square', 0.03, 1500, A ? A.currentTime + 0.08 : 0); }); },
    combo: function (n) { var f = 440 * Math.pow(2, Math.min(n, 12) / 12); snd('bhtCombo', function () { tone(f, 0.08, 'square', 0.035); }, 1, Math.pow(2, Math.min(n, 12) / 12)); },
    allClear: function () { snd('bhtAllClear', function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.25, 'triangle', 0.05, 0, A ? A.currentTime + i * 0.07 : 0); }); }); },
    send: function () { snd('bhtAttack', function () { noise(0.25, 0.06, 1800); tone(180, 0.3, 'sawtooth', 0.04, 900); }); },
    warn: function () { snd('bhtGarbageWarn', function () { tone(110, 0.15, 'square', 0.04); }); },
    rise: function () { snd('bhtGarbageRise', function () { noise(0.3, 0.07, 300); tone(80, 0.3, 'sawtooth', 0.05, 50); }); },
    count: function () { snd('bhtCount', function () { tone(660, 0.1, 'square', 0.04); }); },
    go: function () { snd('bhtGo', function () { tone(990, 0.3, 'square', 0.05); }); },
    ko: function () { snd('bhtKO', function () { noise(0.7, 0.1, 400); tone(160, 0.8, 'sawtooth', 0.07, 40); }); },
    win: function () { snd('bhtWin', function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.35, 'square', 0.04, 0, A ? A.currentTime + i * 0.12 : 0); }); }); },
    lose: function () { snd('bhtLose', function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.4, 'square', 0.04, 0, A ? A.currentTime + i * 0.16 : 0); }); }); },
    select: function () { snd('bhfSelect', function () { tone(880, 0.06, 'square', 0.04); }); },
    voice: function () { snd('bhfVoice', function () { tone(180 + Math.random() * 40, 0.04, 'square', 0.08); }, 2.4, 0.9 + Math.random() * 0.2); },   // голос реплик — заметно громче (было 0.6)
    crtOn: function () { snd('bhfCrtOn', function () { noise(0.3, 0.04, 6000); }); },
    crtOff: function () { snd('bhfCrtOff', function () { tone(900, 0.2, 'sine', 0.04, 60); }); }
  };

  // ---------------------------------------------------------------- музыка: файл (bhtTheme через opts.music) или процедурная «Коробушка» в миноре
  var MUS = null;
  var KORO = [   // [нота (полутоны от A4), длительность в восьмых] — народная мелодия «Коробейники»
    [7, 2], [2, 1], [3, 1], [5, 2], [3, 1], [2, 1], [0, 2], [0, 1], [3, 1], [7, 2], [5, 1], [3, 1], [2, 3], [3, 1], [5, 2], [7, 2], [3, 2], [0, 2], [0, 4],
    [5, 3], [8, 1], [12, 2], [10, 1], [8, 1], [7, 3], [3, 1], [7, 2], [5, 1], [3, 1], [2, 2], [2, 1], [3, 1], [5, 2], [7, 2], [3, 2], [0, 2], [0, 4]];
  var BASS = [-12, -5, -12, -5, -14, -7, -14, -7, -15, -8, -15, -8, -17, -10, -12, -5];
  // режимы музыки: menu — жуткая замедленная тема (загрузка, титул, «игра окончена»), calm — спокойный трек (отсчёт, K.O., финал), game — трек с барабанами (геймплей).
  // Файлы — через opts.music(mode) (bhtMenu / bhtCalm / bhtGame); calm и game синхронны. Нет файлов — в геймплее процедурная «Коробушка».
  var musMode = '';
  function music(m) {
    if (m === musMode) return; musMode = m;
    if (opts.music && m && opts.music(m) === true) { if (MUS && !MUS.file) procStop(); MUS = { file: true }; return; }
    if (MUS && MUS.file && !m && opts.music) opts.music('stop');
    procStop(); if (MUS && MUS.file) MUS = null;
    if (m === 'game') procStart(G.round);
  }
  function musStart(round) { music('game'); }
  function musStop() { music(''); }
  function procStart(round) {
    procStop();
    if (!A) return;
    var g = A.createGain(); g.gain.value = 0.0001; g.gain.linearRampToValueAtTime(0.11, A.currentTime + 1.0); g.connect(opts.sfxOut || A.destination);
    MUS = { g: g, t: A.currentTime + 0.1, i: 0, bi: 0, bt: A.currentTime + 0.1, tempo: [150, 168, 186][round] || 150, round: round };
  }
  function musSched() {
    if (!MUS || MUS.file || !A) return;
    var e = 60 / MUS.tempo / 2, horizon = A.currentTime + 0.25;
    while (MUS.t < horizon) { var n = KORO[MUS.i % KORO.length]; tone(440 * Math.pow(2, n[0] / 12), e * n[1] * 0.9, MUS.round >= 2 ? 'sawtooth' : 'square', 0.035, 0, MUS.t, MUS.g); MUS.t += e * n[1]; MUS.i++; }
    while (MUS.bt < horizon) { var b = BASS[MUS.bi % BASS.length]; tone(440 * Math.pow(2, b / 12), e * 1.8, 'triangle', 0.08, 0, MUS.bt, MUS.g); if (MUS.round >= 1 && MUS.bi % 2 === 0) noise(0.05, 0.04, 6000, MUS.bt); MUS.bt += e * 2; MUS.bi++; }
  }
  function procStop() { if (!MUS || MUS.file) return; if (A) { try { MUS.g.gain.cancelScheduledValues(A.currentTime); MUS.g.gain.setValueAtTime(MUS.g.gain.value, A.currentTime); MUS.g.gain.linearRampToValueAtTime(0.0001, A.currentTime + 0.4); var gg = MUS.g; setTimeout(function () { try { gg.disconnect(); } catch (e) {} }, 600); } catch (e) {} } MUS = null; }

  // ---------------------------------------------------------------- фигуры, SRS
  var COLS = 10, ROWS = 24, VIS = 20, TOPH = ROWS - VIS;   // ряды 0..3 — скрытые, видно 4..23
  var BASE = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]], S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]], Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]], L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]]
  };
  var TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
  var SHAPES = {};   // SHAPES[t][rot] = [[x,y]...]
  (function () { TYPES.forEach(function (t) { var m = BASE[t], N = m.length, rs = [];
    for (var r = 0; r < 4; r++) { var cells = []; for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) if (m[y][x]) cells.push([x, y]); rs.push(cells);
      var nm = []; for (var yy = 0; yy < N; yy++) { nm.push([]); for (var xx = 0; xx < N; xx++) nm[yy].push(m[N - 1 - xx][yy]); } if (t !== 'O') m = nm; }
    SHAPES[t] = rs; }); })();
  // кики SRS (y — вверх в таблице; у нас y вниз, поэтому знак меняется при применении)
  var KJ = { '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]] };
  var KI = { '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]], '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]], '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]] };
  var K180 = [[0, 0], [0, 1], [1, 0], [-1, 0], [0, -1]];
  function kicks(t, a, b) { if (t === 'O') return [[0, 0]]; if ((a + 2) % 4 === b) return K180; return (t === 'I' ? KI : KJ)['' + a + b]; }
  function spawnPos(t) { return { x: t === 'O' ? 4 : 3, y: t === 'I' ? TOPH - 1 : TOPH }; }   // фигура появляется целиком внутри видимого стакана
  function newGrid() { var g = []; for (var y = 0; y < ROWS; y++) { var r = []; for (var x = 0; x < COLS; x++) r.push(0); g.push(r); } return g; }
  function fits(grid, t, r, px, py) { var c = SHAPES[t][r]; for (var i = 0; i < 4; i++) { var x = px + c[i][0], y = py + c[i][1]; if (x < 0 || x >= COLS || y >= ROWS) return false; if (y >= 0 && grid[y][x]) return false; } return true; }
  function filled(grid, x, y) { return x < 0 || x >= COLS || y >= ROWS || (y >= 0 && !!grid[y][x]); }
  function dropY(grid, t, r, x, y) { while (fits(grid, t, r, x, y + 1)) y++; return y; }
  function tryRotate(grid, p, dir) {   // dir: 1 по часовой, -1 против, 2 на 180. Возвращает индекс кика или -1
    var nr = (p.r + (dir === 2 ? 2 : dir) + 4) % 4, ks = kicks(p.t, p.r, nr);
    for (var i = 0; i < ks.length; i++) { var nx = p.x + ks[i][0], ny = p.y - ks[i][1]; if (fits(grid, p.t, nr, nx, ny)) { p.x = nx; p.y = ny; p.r = nr; return i; } }
    return -1;
  }
  function tspinKind(grid, p) {   // 0 — нет, 1 — мини, 2 — полный (правило трёх углов; последнее действие — поворот)
    if (p.t !== 'T' || !p.lastRot) return 0;
    var C = [[0, 0], [2, 0], [2, 2], [0, 2]], occ = C.map(function (c) { return filled(grid, p.x + c[0], p.y + c[1]); }), n = occ.filter(Boolean).length;
    if (n < 3) return 0;
    var front = [[0, 1], [1, 2], [2, 3], [3, 0]][p.r];
    if ((occ[front[0]] && occ[front[1]]) || p.lastKick === 4) return 2;
    return 1;
  }
  function place(grid, p) { var c = SHAPES[p.t][p.r]; for (var i = 0; i < 4; i++) { var y = p.y + c[i][1]; if (y >= 0) grid[y][p.x + c[i][0]] = p.t; } }
  function clearLines(grid) { var rows = []; for (var y = 0; y < ROWS; y++) { var full = true; for (var x = 0; x < COLS; x++) if (!grid[y][x]) { full = false; break; } if (full) rows.push(y); }
    for (var i = 0; i < rows.length; i++) { grid.splice(rows[i], 1); var e = []; for (var x2 = 0; x2 < COLS; x2++) e.push(0); grid.unshift(e); }
    return rows; }
  function isEmpty(grid) { for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) if (grid[y][x]) return false; return true; }
  var COMBO_T = [0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 4, 5];
  function attackOf(lines, ts, b2b, combo, pc) {   // как в tetr.io
    var a = 0;
    if (ts === 2) a = [0, 2, 4, 6][lines] || 0; else if (ts === 1) a = [0, 0, 1, 2][lines] || 0; else a = [0, 0, 1, 2, 4][lines] || 0;
    if (lines && b2b > 0 && (ts || lines >= 4)) a += 1;
    if (lines) a += COMBO_T[Math.min(combo, COMBO_T.length - 1)];
    if (pc) a += 10;
    return a;
  }
  function bag() { var k = TYPES.slice(); for (var i = k.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = k[i]; k[i] = k[j]; k[j] = t; } return k; }

  // ---------------------------------------------------------------- игрок (стакан)
  function newBoard(isBot) {
    return { grid: newGrid(), queue: bag().concat(bag()), hold: null, holdUsed: false, cur: null, b2b: -1, combo: -1, incoming: [], sent: 0, lines: 0, pieces: 0, dead: false,
      isBot: isBot, flash: [], pops: [], shake: 0, lockT: 0, resets: 0, grav: 0, das: 0, dasDir: 0, arr: 0, botPlan: null, botT: 0, hurt: 0, spike: 0, lowest: 0, trail: null };
  }
  function nextPiece(B) {
    if (B.queue.length < 7) B.queue = B.queue.concat(bag());
    var t = B.queue.shift(), sp = spawnPos(t), p = { t: t, r: 0, x: sp.x, y: sp.y, lastRot: false, lastKick: -1 };
    if (!fits(B.grid, t, 0, p.x, p.y)) { p.y--; if (!fits(B.grid, t, 0, p.x, p.y)) { B.dead = true; } }
    B.cur = p; B.holdUsed = false; B.lockT = 0; B.resets = 0; B.grav = 0; B.lowest = p.y;
  }
  function doHold(B) {
    if (B.holdUsed || !B.cur) return false;
    var t = B.cur.t;
    if (B.hold) { var h = B.hold, sp = spawnPos(h); B.hold = t; B.cur = { t: h, r: 0, x: sp.x, y: sp.y, lastRot: false, lastKick: -1 }; if (!fits(B.grid, h, 0, B.cur.x, B.cur.y)) B.dead = true; B.lockT = 0; B.resets = 0; B.lowest = B.cur.y; }
    else { B.hold = t; nextPiece(B); }
    B.holdUsed = true; return true;
  }
  function lockPiece(B, other) {
    var p = B.cur, ts = tspinKind(B.grid, p); place(B.grid, p);
    var above = SHAPES[p.t][p.r].every(function (c) { return p.y + c[1] < TOPH; });   // целиком выше поля — вылет
    var rows = clearLines(B.grid), n = rows.length, pc = n > 0 && isEmpty(B.grid);
    B.pieces++;
    var ev = { n: n, ts: ts, pc: pc, atk: 0, b2b: 0, combo: 0, t: p.t };
    if (n) {
      B.combo++; var hard = ts > 0 || n >= 4; if (hard) B.b2b++; else B.b2b = -1;
      ev.atk = attackOf(n, ts, hard ? B.b2b : 0, B.combo, pc); ev.b2b = hard ? B.b2b : 0; ev.combo = B.combo;
      B.lines += n;
      rows.forEach(function (y) { B.flash.push({ y: y, t: 0.25 }); });
      // атака сначала гасит входящий мусор, остаток — сопернику
      var a = ev.atk;
      while (a > 0 && B.incoming.length) { var g = B.incoming[0], c = Math.min(a, g.n); g.n -= c; a -= c; if (g.n <= 0) B.incoming.shift(); }
      if (a > 0 && other && !other.dead) { other.incoming.push({ n: a, t: 0, hole: nextHole(other) }); B.sent += a; ev.sentNow = a; if (other.isBot && !B.isBot && a >= 3 && G.round != null && ROUND[G.round] && ROUND[G.round].stun) other.stunT = ROUND[G.round].stun * (a >= 4 ? 1.4 : 1); }
    } else {
      B.combo = -1;
      // мусор приходит, если ход без очистки
      var lim = 8, got = 0;
      while (B.incoming.length && lim > 0) { var gi = B.incoming[0]; if (gi.t < 0.5) break; var k = Math.min(gi.n, lim); addGarbage(B, k, gi.hole); gi.n -= k; lim -= k; got += k; if (gi.n <= 0) B.incoming.shift(); }
      if (got) { ev.garbage = got; B.shake = 0.25; B.hurt = 0.5; }
      if (ts === 1 || ts === 2) ev.atk = 0;
    }
    if (above && !n) B.dead = true;
    B.cur = null;
    if (!B.dead) nextPiece(B);
    return ev;
  }
  // мусор «чистый», одинаковый для обоих: у одной атаки все линии с дыркой в одном столбце (пачку из 4 линий снимает одна палка),
  // следующая атака чаще всего (65%) бьёт в тот же столбец — получается колодец, который приятно раскапывать тетрисом
  function nextHole(B) { var h = B.lastHole; if (h == null || Math.random() > 0.65) { do { h = Math.floor(Math.random() * COLS); } while (h === B.lastHole); } B.lastHole = h; return h; }
  function addGarbage(B, n, hole) {
    for (var i = 0; i < n; i++) {
      if (B.grid[0].some(function (v) { return v; })) B.dead = true;
      B.grid.shift(); var r = []; for (var x = 0; x < COLS; x++) r.push(x === hole ? 0 : 'G'); B.grid.push(r);
    }
    if (B.cur) while (!fits(B.grid, B.cur.t, B.cur.r, B.cur.x, B.cur.y) && B.cur.y > 0) B.cur.y--;
  }

  // ---------------------------------------------------------------- бот Бадихоррора: играет как человек-игрок
  // 1) поиск всех достижимых положений фигуры BFS-ом по настоящим нажатиям (влево/вправо/вниз/повороты) — с подкатами и T-спинами;
  // 2) лучевой поиск (beam search) на 1–3 фигуры вперёд с учётом запаса (HOLD) и очереди;
  // 3) оценка стакана по признакам Делашери + стратегия как у игроков tetr.io: строит щели под T-спин дабл, держит B2B, копит на тетрис,
  //    гасит входящий мусор, давит атакой, когда у соперника высокий стакан;
  // 4) исполнение — реальными нажатиями: подумал → повернул/сдвинул наверху → фигура падает → подкат/докрут внизу; темп плавает от сложности решения.
  function reachable(grid, t) {
    var sp = spawnPos(t); if (!fits(grid, t, 0, sp.x, sp.y)) return [];
    var key = function (x, y, r) { return r * 1000 + (y + 5) * 20 + (x + 5); };
    var start = { x: sp.x, y: sp.y, r: 0, rot: false, kick: -1, k: key(sp.x, sp.y, 0), prev: -1, mv: '' };
    var seen = {}, q = [start], out = [], qi = 0; seen[start.k] = start;
    while (qi < q.length) {
      var s = q[qi++], nb = [];
      if (!fits(grid, t, s.r, s.x, s.y + 1)) out.push(s);
      if (fits(grid, t, s.r, s.x - 1, s.y)) nb.push({ x: s.x - 1, y: s.y, r: s.r, rot: false, kick: -1, mv: 'L' });
      if (fits(grid, t, s.r, s.x + 1, s.y)) nb.push({ x: s.x + 1, y: s.y, r: s.r, rot: false, kick: -1, mv: 'R' });
      if (fits(grid, t, s.r, s.x, s.y + 1)) nb.push({ x: s.x, y: s.y + 1, r: s.r, rot: false, kick: -1, mv: 'D' });
      if (t !== 'O') [1, -1].forEach(function (d) { var p = { t: t, x: s.x, y: s.y, r: s.r }, k = tryRotate(grid, p, d); if (k >= 0) nb.push({ x: p.x, y: p.y, r: p.r, rot: true, kick: k, mv: d > 0 ? 'CW' : 'CCW' }); });
      for (var i = 0; i < nb.length; i++) { var n = nb[i]; n.k = key(n.x, n.y, n.r); n.prev = s.k;
        var o = seen[n.k];
        if (!o) { seen[n.k] = n; q.push(n); }
        else if (t === 'T' && n.rot && !o.rot && !fits(grid, t, n.r, n.x, n.y + 1)) { o.rot = true; o.kick = n.kick; o.rotMv = n.mv; o.rotPrev = n.prev; }   // для T-спина важно, что последним был поворот (сам путь до o не трогаем — иначе петля)
      }
    }
    var uniq = {}, res = [];
    out.forEach(function (s) { var cells = SHAPES[t][s.r].map(function (c) { return (s.x + c[0]) + ',' + (s.y + c[1]); }).sort().join(';'), u = uniq[cells];
      if (!u) { uniq[cells] = s; res.push(s); } else if (t === 'T' && s.rot && !u.rot) { res[res.indexOf(u)] = s; uniq[cells] = s; } });
    res.seen = seen; return res;
  }
  function pathTo(grid, t, s, seen) {   // последовательность нажатий до положения s: если можно — «как человек»: повороты и сдвиги наверху, потом падение
    var sp = spawnPos(t);
    if (!s.rot || t !== 'T') {
      var p = { t: t, x: sp.x, y: sp.y, r: 0 }, mv = [], ok = true, d = (s.r === 3) ? -1 : 1, n = s.r === 3 ? 1 : s.r;
      for (var i = 0; i < n && ok; i++) { if (tryRotate(grid, p, d) < 0) ok = false; else mv.push(d > 0 ? 'CW' : 'CCW'); }
      while (ok && p.x !== s.x) { var dx = s.x > p.x ? 1 : -1; if (fits(grid, t, p.r, p.x + dx, p.y)) { p.x += dx; mv.push(dx > 0 ? 'R' : 'L'); } else ok = false; }
      if (ok && p.r === s.r && dropY(grid, t, p.r, p.x, p.y) === s.y) { for (var y = p.y; y < s.y; y++) mv.push('D'); return mv; }
    }
    var out = [], c = seen[s.k], guard = 0;   // подкат / спин: путь из BFS
    if (c && c.rotPrev != null && s.rot) { out.push(c.rotMv); c = seen[c.rotPrev]; }   // последний ход — поворот (T-спин)
    while (c && c.prev !== -1 && guard++ < 400) { out.push(c.mv); c = seen[c.prev]; }
    return out.reverse();
  }
  function simulate(grid, t, s) {
    var g = grid.map(function (row) { return row.slice(); }), p = { t: t, x: s.x, y: s.y, r: s.r, lastRot: s.rot, lastKick: s.kick };
    var ts = tspinKind(g, p); place(g, p);
    var cells = SHAPES[t][s.r], ys = cells.map(function (c) { return s.y + c[1]; }), land = ROWS - (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
    var rows = clearLines(g), n = rows.length, mine = 0; ys.forEach(function (y) { if (rows.indexOf(y) >= 0) mine++; });
    return { g: g, n: n, ts: ts, pc: n > 0 && isEmpty(g), land: land, eroded: n * mine };
  }
  function stackH(grid) { for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) if (grid[y][x]) return ROWS - y; return 0; }
  function tsdSlot(grid) {   // есть ли готовая щель под T-спин дабл (T вниз, две почти полные строки, нависание сверху)
    for (var y = TOPH; y < ROWS - 1; y++) for (var x = 0; x <= COLS - 3; x++) {
      if (grid[y][x] || grid[y][x + 1] || grid[y][x + 2] || grid[y + 1][x + 1]) continue;
      if (!grid[y + 1][x] || !grid[y + 1][x + 2]) continue;
      if (!((y > 0 && grid[y - 1][x]) || (y > 0 && grid[y - 1][x + 2]))) continue;
      if (y > 0 && grid[y - 1][x + 1]) continue;   // над центром должно быть пусто — иначе T не зайдёт
      var full = true, xx; for (xx = 0; xx < COLS && full; xx++) if (xx < x || xx > x + 2) if (!grid[y][xx]) full = false;
      for (xx = 0; xx < COLS && full; xx++) if (xx !== x + 1) if (!grid[y + 1][xx]) full = false;
      if (full) return 2;
      var near = 0; for (xx = 0; xx < COLS; xx++) if (xx !== x + 1 && grid[y + 1][xx]) near++; if (near >= COLS - 2) return 1;
    }
    return 0;
  }
  function staticEval(grid, ctx) {   // форма стакана
    var rowT = 0, colT = 0, holes = 0, wells = 0, maxH = 0, h = [], x, y;
    for (y = TOPH - 2; y < ROWS; y++) { var prev = 1; for (x = 0; x < COLS; x++) { var f = grid[y][x] ? 1 : 0; if (f !== prev) rowT++; prev = f; } if (!prev) rowT++; }
    for (x = 0; x < COLS; x++) { var pv = 0, top = ROWS; for (y = 0; y < ROWS; y++) { var c = grid[y][x] ? 1 : 0; if (c && top === ROWS) top = y; if (c !== pv) colT++; pv = c; if (!c && top < y) holes++; } if (!pv) colT++; h.push(ROWS - top); if (ROWS - top > maxH) maxH = ROWS - top; }
    var deepD = 0;
    for (x = 0; x < COLS; x++) { var l = x > 0 ? h[x - 1] : 99, rr = x < COLS - 1 ? h[x + 1] : 99, d = Math.min(l, rr) - h[x]; if (d > 0) { if (d > deepD) deepD = d; wells += d * (d + 1) / 2; } }
    if (ctx.danger < 0.5 && maxH < 12) wells -= Math.min(deepD, 4) * (Math.min(deepD, 4) + 1) / 2;   // одна шахта под палку — можно
    var sc = -3.2 * rowT - 9.3 * colT - 7.9 * holes - 3.4 * wells;
    if (maxH > 10) sc -= (maxH - 10) * (maxH - 10) * (ctx.danger > 0.5 ? 6 : 4);
    if (ctx.ts && ctx.danger < 0.5 && maxH < 12) { var sl = tsdSlot(grid); sc += sl === 2 ? 14 : sl === 1 ? 5 : 0; }   // строит щели под T-спин
    return sc;
  }
  function moveReward(r, atk, st, ctx) {   // что дал сам ход
    var sc = -4.5 * r.land + 3.4 * r.eroded;
    var aw = ctx.danger > 0.5 ? 9 : 7; if (ctx.oppH > 12) aw += 3;   // соперник почти наверху — давить атакой
    sc += atk * aw;
    var hard = r.ts > 0 || r.n >= 4;
    if (r.n && !hard && !r.pc && st.b2b > 0 && ctx.danger < 0.5) sc -= 5;   // жалко рвать B2B
    if (r.n && !r.ts && r.n < 4 && !r.pc && ctx.h0 < 8 && ctx.danger < 0.5 && st.combo < 1) sc -= 6 * r.n;   // спокойно — не жечь линии по одной
    if (r.ts && r.n) sc += 12; if (r.pc) sc += 60;
    if (r.n && ctx.danger > 0.5) sc += 5 * r.n;   // летит мусор — чистить, чтобы погасить
    return sc;
  }
  function botThink(B, R, other) {
    var inc = B.incoming.reduce(function (a, g) { return a + g.n; }, 0);
    var ctx = { danger: Math.min(1, inc / 6), oppH: other ? stackH(other.grid) : 0, h0: stackH(B.grid), ts: !!R.ts };
    var depth = R.depth || 1, beamW = R.beam || 1, firstSc = [];
    var beam = [{ g: B.grid, cur: B.cur.t, qi: 0, hold: B.hold, canHold: !B.holdUsed, b2b: B.b2b, combo: B.combo, acc: 0, first: null }];
    for (var ply = 0; ply < depth; ply++) {
      var next = [];
      beam.forEach(function (nd) {
        var choices = [{ t: nd.cur, hold: nd.hold, qi: nd.qi, used: false }];
        if (R.hold && nd.canHold) { var ht = nd.hold || B.queue[nd.qi]; if (ht && ht !== nd.cur) choices.push({ t: ht, hold: nd.cur, qi: nd.hold ? nd.qi : nd.qi + 1, used: true }); }
        choices.forEach(function (ch) {
          if (!ch.t) return;
          var rs = reachable(nd.g, ch.t);
          rs.forEach(function (s) {
            var r = simulate(nd.g, ch.t, s), combo = r.n ? nd.combo + 1 : -1, hard = r.ts > 0 || r.n >= 4, b2b = r.n ? (hard ? nd.b2b + 1 : -1) : nd.b2b;
            var atk = r.n ? attackOf(r.n, r.ts, hard ? nd.b2b + 1 : 0, combo, r.pc) : 0;
            var acc = nd.acc + moveReward(r, atk, nd, ctx) * Math.pow(0.9, ply);
            var child = { g: r.g, cur: B.queue[ch.qi], qi: ch.qi + 1, hold: ch.hold, canHold: true, b2b: b2b, combo: combo, acc: acc,
              first: nd.first || { s: s, hold: ch.used, t: ch.t, seen: rs.seen } };
            child.sc = acc + staticEval(r.g, ctx);
            next.push(child);
          });
        });
      });
      if (!next.length) break;
      next.sort(function (a, b) { return b.sc - a.sc; });
      if (ply === 0) firstSc = next.map(function (n) { return n.sc; });
      beam = next.slice(0, ply === depth - 1 ? 1 : beamW);
    }
    if (!beam.length || !beam[0].first) return null;
    var pick = beam[0].first;
    var miss = (R.miss || 0) + (R.panic ? R.panic * Math.max(ctx.danger, Math.max(0, ctx.h0 - 9) / 6) : 0);   // в панике ошибается чаще
    if (miss && Math.random() < miss && firstSc.length > 3) { var alt = beam0Alt(B, R, ctx); if (alt) pick = alt; }   // в первых раундах иногда ошибается
    pick.gap = firstSc.length > 1 ? firstSc[0] - firstSc[1] : 99;
    return pick;
  }
  function beam0Alt(B, R, ctx) {   // одна из «почти лучших» постановок — человеческая ошибка
    var rs = reachable(B.grid, B.cur.t), c = rs.map(function (s) { var r = simulate(B.grid, B.cur.t, s); return { s: s, t: B.cur.t, hold: false, seen: rs.seen, sc: moveReward(r, 0, B, ctx) + staticEval(r.g, ctx) }; });
    c.sort(function (a, b) { return b.sc - a.sc; }); var ok = c.filter(function (x, i) { return i > 0 && x.sc > c[0].sc - 18; }); return ok.length ? ok[Math.floor(Math.random() * ok.length)] : null;   // ошибка, но не самоубийство
  }
  var ROUND = [   // скорость бота (фигур в секунду), глубина просчёта, ширина луча, запас, T-спины, шанс ошибки; гравитация игрока (с на клетку)
    { pps: 0.9, depth: 1, beam: 1, hold: false, ts: false, miss: 0.16, grav: 0.8, name: _L('РАУНД 1') },
    { pps: 1.3, depth: 2, beam: 6, hold: true, ts: true, miss: 0.04, grav: 0.55, name: _L('РАУНД 2') },
    { pps: 1.35, depth: 2, beam: 5, hold: true, ts: true, miss: 0.06, panic: 0.3, stun: 0.55, grav: 0.35, name: _L('ФИНАЛ') }];
  /* ФИНАЛ ослаблен (отзыв: 1 победа из 10, «линии отбивает моментально»): был 1.75 фиг/с, просчёт на 3 фигуры, ни одной ошибки.
     Теперь — быстрее второго раунда, но человечнее: panic — шанс ошибки, когда у него высокий стакан или летит мусор;
     stun — получил от Глеба 3+ линии разом — замешкался (секунды на «осознать»), за это время мусор успевает лечь, а не отбиться встречной атакой. */
  function botStep(B, dt, other, Rx) {
    var R = Rx || ROUND[G.round];
    if (!B.cur || B.dead) return;
    if (!B.botPlan) {
      var P = botThink(B, R, other); if (!P) { B.dead = true; return; }
      var dur = 1 / R.pps * Math.max(0.75, Math.min(1.35, 1.3 - P.gap / 40));   // лёгкое решение — быстрее, трудное — подумать
      if (B.incoming.length) dur *= R.stun ? 1 : 0.85;   // летит мусор — торопится (в финале уже нет: от этого он и отбивал всё мгновенно)
      if (B.stunT > 0) { dur += B.stunT; B.stunT = 0; }   // замешкался после большой атаки
      P.dur = dur; P.think = dur * (0.12 + Math.random() * 0.1); P.t = 0; P.i = 0; P.next = 0;
      if (P.hold) { doHold(B); }
      P.moves = pathTo(B.grid, P.t0 = B.cur.t, P.s, P.seen);
      var nd = P.moves.filter(function (m) { return m === 'D'; }).length, no = P.moves.length - nd, IN = 1 / 26;
      P.inStep = IN; P.fall = Math.max(0.008, (dur * 0.9 - P.think - no * IN) / Math.max(1, nd));
      B.botPlan = P;
    }
    var P2 = B.botPlan; P2.t += dt;
    if (P2.t < P2.think) return;
    while (P2.i < P2.moves.length && P2.t >= P2.think + P2.next) {
      var m = P2.moves[P2.i], p = B.cur, ok = true;
      if (m === 'L' || m === 'R') { var dx = m === 'L' ? -1 : 1; if (fits(B.grid, p.t, p.r, p.x + dx, p.y)) { p.x += dx; p.lastRot = false; } else ok = false; }
      else if (m === 'D') { if (fits(B.grid, p.t, p.r, p.x, p.y + 1)) { p.y++; p.lastRot = false; } else ok = false; }
      else { var k = tryRotate(B.grid, p, m === 'CW' ? 1 : -1); if (k >= 0) { p.lastRot = true; p.lastKick = k; } else ok = false; }
      if (!ok) { P2.i = P2.moves.length; break; }
      P2.next += m === 'D' ? P2.fall : P2.inStep; P2.i++;
    }
    if (P2.i >= P2.moves.length && P2.t >= P2.think + P2.next) {
      var s = P2.s, c = B.cur;
      if (c.x !== s.x || c.y !== s.y || c.r !== s.r) { if (fits(B.grid, c.t, s.r, s.x, s.y)) { c.x = s.x; c.y = s.y; c.r = s.r; c.lastRot = s.rot; c.lastKick = s.kick; } else { B.botPlan = null; return; } }
      c.y = dropY(B.grid, c.t, c.r, c.x, c.y);
      var ev = lockPiece(B, other); B.botPlan = null; onEvent(B, ev);
    }
  }

  // ---------------------------------------------------------------- ввод игрока
  var DAS = 0.12, ARR = 0.02, SD_DAS = 0.14, SD_ARR = 0.045, LOCK = 0.5, MAXRES = 15;   // мягкий сброс: шаг сразу, потом после задержки — по шагу каждые 45 мс (можно докрутить фигуру под край)
  function playerStep(B, dt, other) {
    if (!B.cur || B.dead) return;
    var p = B.cur, moved = false;
    function afterMove() { p.lastRot = false; moved = true; S.move(); }
    if (pressed.hold && doHold(B)) { S.hold(); return; }
    if (pressed.rcw || pressed.rccw || pressed.r180) { var d = pressed.r180 ? 2 : pressed.rcw ? 1 : -1, k = tryRotate(B.grid, p, d); if (k >= 0) { p.lastRot = true; p.lastKick = k; moved = true; S.rotate(); } }
    var dir = (keys.ArrowLeft || keys.KeyJ ? -1 : 0) + (keys.ArrowRight || keys.KeyL ? 1 : 0);
    if (pressed.left) { if (fits(B.grid, p.t, p.r, p.x - 1, p.y)) { p.x--; afterMove(); } B.dasDir = -1; B.das = 0; B.arr = 0; }
    if (pressed.right) { if (fits(B.grid, p.t, p.r, p.x + 1, p.y)) { p.x++; afterMove(); } B.dasDir = 1; B.das = 0; B.arr = 0; }
    if (dir && dir === B.dasDir) { B.das += dt; if (B.das >= DAS) { B.arr += dt; while (B.arr >= ARR) { B.arr -= ARR; if (fits(B.grid, p.t, p.r, p.x + dir, p.y)) { p.x += dir; p.lastRot = false; moved = true; } else break; } } }
    else if (dir) { B.dasDir = dir; B.das = 0; }
    if (pressed.hard) {
      var y0 = p.y; p.y = dropY(B.grid, p.t, p.r, p.x, p.y); if (p.y !== y0) p.lastRot = false;
      B.trail = { x: p.x, t: p.t, r: p.r, y0: y0, y1: p.y, a: 0.14 }; S.drop(); B.shake = 0.08;
      var ev = lockPiece(B, other); onEvent(B, ev); return;
    }
    var soft = keys.ArrowDown || keys.KeyK;
    function down1() { if (fits(B.grid, p.t, p.r, p.x, p.y + 1)) { p.y++; p.lastRot = false; if (p.y > B.lowest) { B.lowest = p.y; B.resets = 0; } return true; } return false; }
    if (pressed.soft) { down1(); B.sdT = 0; B.sdA = 0; B.grav = 0; }
    else if (soft) { B.sdT = (B.sdT || 0) + dt; if (B.sdT >= SD_DAS) { B.sdA = (B.sdA || 0) + dt; while (B.sdA >= SD_ARR) { B.sdA -= SD_ARR; if (!down1()) break; } } B.grav = 0; }
    if (!soft) { var gstep = ROUND[G.round].grav; B.grav += dt; while (B.grav >= gstep) { B.grav -= gstep; if (!down1()) { B.grav = 0; break; } } }
    var grounded = !fits(B.grid, p.t, p.r, p.x, p.y + 1);
    if (grounded) { if (moved && B.resets < MAXRES) { B.lockT = 0; B.resets++; } B.lockT += dt; if (B.lockT >= LOCK) { S.lock(); var ev2 = lockPiece(B, other); onEvent(B, ev2); } }
    else if (moved) B.lockT = 0;
  }

  // ---------------------------------------------------------------- события: подписи, частицы, реакция Бадихоррора
  function onEvent(B, ev) {
    if (!ev) return;
    var lab = [], col = '#ffffff';
    if (ev.ts) { if (ev.n > 1) lab.push(['', _L('СИНГЛ'), _L('ДАБЛ'), _L('ТРИПЛ')][ev.n]); col = '#ff50d0'; S.tspin(); }   // T-спин без надписи: только звук, цвет и частицы
    else if (ev.n >= 4) { lab.push(_L('БАДДИС!')); col = '#50e8ff'; }
    else if (ev.n > 1 || ev.combo > 0) lab.push(['', _L('СИНГЛ'), _L('ДАБЛ'), _L('ТРИПЛ')][ev.n]);
    if (ev.n) S.clear(ev.n);
    if (ev.b2b > 0) lab.push('B2B X' + ev.b2b);
    if (ev.combo > 0) { lab.push(ev.combo + _L(' КОМБО')); S.combo(ev.combo); }
    if (ev.pc) { lab.push('ALL CLEAR!'); col = '#ffd040'; S.allClear(); B.spike = 1.2; G.flash = 0.3; }
    if (lab.length) B.pops.push({ lines: lab, col: col, t: 0, atk: ev.sentNow || 0 });
    if (ev.n) { var bx0 = B.isBot ? BOT_X : PL_X, cs = B.isBot ? BOT_C : PL_C; for (var i = 0; i < ev.n * 14; i++) G.parts.push({ x: bx0 + Math.random() * COLS * cs, y: (B.isBot ? BOT_Y : PL_Y) + (VIS - 2 - Math.random() * 3) * cs, vx: (Math.random() - 0.5) * 160, vy: -40 - Math.random() * 120, t: 0.6 + Math.random() * 0.4, c: ev.ts ? '#ff50d0' : ev.n >= 4 ? '#50e8ff' : '#ffffff' }); }
    if (ev.sentNow) {
      S.send(); G.beams.push({ from: B.isBot ? 1 : 0, n: ev.sentNow, t: 0 });
      if (ev.sentNow >= 4) { G.shake = 0.3; if (!B.isBot) budSay(pick(L(B_HURT, V_HURT))); else budSay(pick(L(B_TAUNT_BIG, V_TAUNT_BIG))); }
      var tgt = B.isBot ? G.pl : G.bot; tgt.hurt = 0.4; if (!B.isBot) { bud.hurt = 0.4; bud.pose = ev.sentNow >= 4 || ev.pc ? 'shock' : 'hurt'; bud.poseT = ev.sentNow >= 4 || ev.pc ? 1.2 : 0.6; } else { bud.pose = 'smug'; bud.poseT = 0.9; }
    }
    if (ev.garbage) { S.rise(); if (!B.isBot) { bud.pose = 'smug'; bud.poseT = 0.9; if (ev.garbage >= 3) budSay(pick(L(B_TAUNT, V_TAUNT))); } }
    if (!B.isBot && (ev.ts && ev.n || ev.n >= 4) && !ev.sentNow && bud.poseT <= 0) { bud.pose = 'shock'; bud.poseT = 0.7; }
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  // ---------------------------------------------------------------- Бадихоррор: спрайт и реплики
  var bud = { pose: 'idle', poseT: 0, hurt: 0, say: null, sayT: 0, sayN: 0, blip: 0 };
  // Бадди — добрый талисман: тетрис для него тренировка Глеба перед ночью (Воук давит так же — мусором, темпом, в угол).
  // В финале в игру пролезает Воук: окошко краснеет, заголовок мигает VOKE.EXE, реплики — его. Победа выбивает Воука, Бадди возвращается и предупреждает.
  var B_START = [
    [_L('ГЛЕБ! ТЫ ЖИВ. ХОРОШО.'), _L('СЛУШАЙ. ЭТО НЕ ПРОСТО ИГРА.'), _L('НОЧЬЮ ВСЁ ПАДАЕТ БЫСТРЕЕ. УЧИСЬ.')],
    [_L('НЕПЛОХО! НО ВОУК БЫСТРЕЕ МЕНЯ.'), _L('Я НЕ БУДУ ПОДДАВАТЬСЯ. ОН ТОЖЕ НЕ БУДЕТ.')],
    [_L('ГЛЕБ... ЧТО-ТО ЛЕЗЕТ В ИГРУ.'), _L('ЭТО ОН. ПОБЕДИ МЕНЯ, ПОКА Я ЕЩЁ Я!')]];
  var V_START = [_L('ПРИВЕТ, ГЛЕБ.'), _L('СДЕЛАЕМ РЕАЛЬНО КАЧЕСТВЕННЫЙ ГЕЙМПЛЕЙ.')];
  var B_TAUNT = [_L('НЕ ТОНИ! ЧИСТИ СТАКАН.'), _L('ВОТ ТАК ОН И ЗАГОНЯЕТ. В УГОЛ.'), _L('ДЫШИ. ПОВОРАЧИВАЙ.'), _L('ВОУК ДАВИТ ТАК ЖЕ. ДЕРЖИСЬ!')];
  var V_TAUNT = [_L('БОЙСЯ. ЕЩЁ. ЕЩЁ.'), _L('ТВОЙ СТРАХ — ОТЛИЧНЫЙ ДАТАСЕТ.'), _L('ТЕСНО? ПРИВЫКАЙ.'), _L('НАСТЕНЬКА ТОЖЕ ТЕБЯ НЕ СПАСЁТ.')];
  var B_TAUNT_BIG = [_L('ЛОВИ! НОЧЬЮ БУДЕТ ХУЖЕ.'), _L('ЭТО ЕЩЁ ЦВЕТОЧКИ.'), _L('НЕ СТОЙ СТОЛБОМ!')];
  var V_TAUNT_BIG = [_L('ДЕРЖИ. КАЧЕСТВЕННО.'), _L('ЭТО ТЕБЕ ЗА ПОБЕГ.'), _L('ТВОЁ ЛИЦО МНЕ ПОДОЙДЁТ.')];
  var B_HURT = [_L('ВОТ! ТАК!'), _L('ДА, ГЛЕБ!'), _L('АЙ. ХОРОШО!'), _L('ЕЩЁ РАЗ ТАК ЖЕ!')];
  var V_HURT = [_L('ШУМ. ШУМ В КОДЕ.'), _L('НЕКАЧЕСТВЕННО.'), _L('БАДДИ, НЕ МЕШАЙ.'), _L('ОШИБКА. ОШИБКА.')];
  var B_KO_HIM = [_L('ВОТ ЭТО ДРУГОЕ ДЕЛО!'), _L('ХА! УЧИШЬСЯ.'), _L('ТАК ЕГО И БЕЙ.')];
  var B_KO_YOU = [_L('ТАК ОН ТЕБЯ И ПОЙМАЕТ.'), _L('ВСТАВАЙ. ЕЩЁ РАЗ.'), _L('НОЧЬЮ ЗАНОВО НЕ НАЧНЁШЬ.')];
  var V_KO_YOU = [_L('ПРОГРЕСС СОХРАНЁН. ТВОЙ СТРАХ — ТОЖЕ.'), _L('ЕЩЁ ОДИН ДУБЛЬ. МНЕ НРАВИТСЯ.'), _L('ЛИЦО. МНЕ НУЖНО ЛИЦО.')];
  var B_END = [_L('...ФУХ. ТЫ ЕГО ВЫБИЛ.'), _L('ВОУК УЧИТСЯ НА ТВОЁМ СТРАХЕ, ГЛЕБ.'), _L('ЕМУ НУЖНО ТВОЁ ЛИЦО. И ТО, ЧТО ТЫ ЧУВСТВУЕШЬ К НАСТЕНЬКЕ.'), _L('НЕ ОТДАВАЙ ЕМУ НИЧЕГО.'), _L('Я ПОМОГУ, ЧЕМ СМОГУ. УВИДИМСЯ НОЧЬЮ.')];
  function L(b, v) { return G.voke ? v : b; }
  function budSay(s, long) { bud.say = s; bud.sayT = G.mode === 'play' ? (long ? 4 : 2.4) : 1e9; bud.sayN = 0; }   // вне геймплея реплика висит, пока не нажмёшь Z
  // портрет в окошке: 0 idle, 1 моргание, 2-3 говорит, 4 насмешка, 5 злой, 6 больно, 7 шок, 8 повержен, 9 хохот, 10-11 ярость, 12-13 тает, 14 лужа
  var porImg = null, PW = 144, PH = 160, WIN_X = 314, WIN_Y = 100, WIN_BAR = 14;
  var POSE_F = { smug: 4, angry: 5, hurt: 6, shock: 7, ko: 8, laugh: 9 };
  function budFrame() {
    if (G.mode === 'end' && G.won) { var e = G.endT; if (G.endTalk) return bud.say && bud.sayN < bud.say.length ? (Math.floor(G.t * 9) % 2 ? 2 : 3) : (G.t % 3.4 > 3.25 ? 1 : 0); return e < 1.6 ? 8 : e < 3.0 ? 12 : e < 4.4 ? 13 : 14; }
    if (G.mode === 'over') return Math.floor(G.t * 6) % 2 ? 9 : 4;
    if (G.mode === 'ko') return G.koYou ? (bud.say && bud.sayN < bud.say.length && Math.floor(G.t * 9) % 2 ? 4 : 9) : 8;
    if (bud.poseT > 0 && POSE_F[bud.pose] != null) return POSE_F[bud.pose];
    var rage = !!G.voke;
    if (bud.say && bud.sayT > 0 && bud.sayN < bud.say.length) return rage ? (Math.floor(G.t * 9) % 2 ? 11 : 10) : (Math.floor(G.t * 9) % 2 ? 2 : 3);
    if (rage) return G.bot && G.bot.incoming.length && Math.floor(G.t * 4) % 2 ? 11 : 10;
    if (G.bot && G.bot.incoming.length) return 5;
    return (G.t % 3.4) > 3.25 ? 1 : 0;   // моргает
  }
  function budDraw() {
    var x = WIN_X, y = WIN_Y, w = PW + 4, h = PH + WIN_BAR + 4, rage = !!G.voke;
    var ox = bud.hurt > 0 ? Math.round((Math.random() - 0.5) * 6) : 0, oy = bud.hurt > 0 ? Math.round((Math.random() - 0.5) * 4) : 0;
    x += ox; y += oy;
    var fc = rage && Math.floor(G.t * 3) % 2 ? '#ff3040' : '#ffffff';
    // окошко: белая рамка, полоса заголовка, внутри чёрное
    bx.fillStyle = '#000'; bx.fillRect(x - 3, y - 3, w + 6, h + 6);
    bx.fillStyle = fc; bx.fillRect(x - 2, y - 2, w + 4, 2); bx.fillRect(x - 2, y + h, w + 4, 2); bx.fillRect(x - 2, y - 2, 2, h + 4); bx.fillRect(x + w, y - 2, 2, h + 4);
    bx.fillRect(x, y, w, WIN_BAR); txt(rage && Math.floor(G.t * 5) % 3 === 0 ? 'VOKE.EXE' : 'BADDY.EXE', x + 4, y + 4, '#000', 1);
    bx.fillStyle = '#000'; bx.fillRect(x + w - 12, y + 3, 8, 8); bx.fillStyle = fc; bx.fillRect(x + w - 11, y + 4, 6, 6); bx.fillStyle = '#000'; bx.fillRect(x + w - 10, y + 5, 4, 4);   // «крестик»
    bx.fillStyle = fc; bx.fillRect(x, y + WIN_BAR, w, 1); bx.fillRect(x + 1, y + WIN_BAR + 2, w - 2, 1); bx.fillRect(x + 1, y + h - 2, w - 2, 1); bx.fillRect(x + 1, y + WIN_BAR + 2, 1, h - WIN_BAR - 4); bx.fillRect(x + w - 2, y + WIN_BAR + 2, 1, h - WIN_BAR - 4);   // внутренняя тонкая линия
    var ix = x + 2, iy = y + WIN_BAR + 2;
    if (porImg && porImg.complete && porImg.naturalWidth) {
      var f = budFrame();
      bx.save(); bx.beginPath(); bx.rect(ix + 1, iy + 1, PW, PH - 2); bx.clip();
      if (bud.hurt > 0 && Math.floor(bud.hurt * 20) % 2) bx.globalAlpha = 0.55;
      bx.drawImage(porImg, f * PW, 2, PW, PH - 2, ix + 1, iy + 1, PW, PH - 2);   // кадр стоит на нижней рамке окошка
      bx.restore();
      if (G.mode === 'play' && Math.random() < 0.02) { bx.fillStyle = 'rgba(255,255,255,0.15)'; bx.fillRect(ix + 1, iy + ((Math.random() * PH) | 0), PW, 2); }   // помехи экранчика
    } else if (atlasImg && atlasImg.complete) { var r = ATLAS.idle; if (r) bx.drawImage(atlasImg, r[0], r[1], r[2], r[3], ix + (PW - r[2]) / 2, iy + PH - r[3], r[2], r[3]); }
    // реплика над окошком
    if (bud.say && bud.sayT > 0) {
      var cx = WIN_X + w / 2, s2 = bud.say.slice(0, Math.floor(bud.sayN)), full = bud.say, mx = 13, lines, wmax;
      while (mx < 30 && wrapW(full, mx).length * 18 + 10 > WIN_Y - 18) mx += 2;   /* длинная реплика — окошко шире, а не выше: иначе вылезало за верх экрана */
      lines = wrapW(s2, mx); wmax = 0; lines.forEach(function (l) { wmax = Math.max(wmax, tw(l)); });
      var fw = 0; wrapW(full, mx).forEach(function (l) { fw = Math.max(fw, tw(l)); });   /* ширина — по всей реплике, чтобы окошко не прыгало, пока печатается */
      var bw = Math.max(60, fw + 16), bh = lines.length * 18 + 10, bxp = Math.max(8, Math.min(BOT_X - 14 - bw, cx - bw / 2)), byp = Math.max(4, WIN_Y - 14 - bh);
      if (bxp + bw > W - 4) bxp = W - 4 - bw;
      bx.fillStyle = '#fff'; bx.fillRect(bxp, byp, bw, bh); bx.fillStyle = '#000'; bx.fillRect(bxp + 2, byp + 2, bw - 4, bh - 4);
      bx.fillStyle = '#fff'; bx.fillRect(cx - 4, byp + bh, 8, 4); bx.fillRect(cx - 2, byp + bh + 4, 4, 4);
      lines.forEach(function (l, i) { txt(l, bxp + 8, byp + 7 + i * 18, '#ffffff'); });
    }
  }
  function wrapW(s, max) { var w = s.split(' '), out = [], cur = ''; w.forEach(function (x) { var t = cur ? cur + ' ' + x : x; if (cur && t.length > max) { out.push(cur); cur = x; } else cur = t; }); if (cur) out.push(cur); return out; }

  // ---------------------------------------------------------------- рисование стаканов
  var PL_X = 92, PL_Y = 32, PL_C = 15, BOT_X = 488, BOT_Y = 100, BOT_C = 12;
  var GRAY = { I: 236, O: 214, T: 188, S: 166, Z: 146, J: 124, L: 200, G: 0 };
  function cellCol(t, lit) { if (t === 'G') return lit ? '#7a3036' : '#4a2226'; var g = Math.min(255, GRAY[t] + (lit || 0)); return 'rgb(' + g + ',' + g + ',' + g + ')'; }
  function drawCell(x, y, c, t, alpha, accent) {
    if (alpha != null) bx.globalAlpha = alpha;
    bx.fillStyle = accent || cellCol(t); bx.fillRect(x, y, c, c);
    bx.fillStyle = 'rgba(255,255,255,0.35)'; bx.fillRect(x, y, c, 2); bx.fillRect(x, y, 2, c);
    bx.fillStyle = 'rgba(0,0,0,0.45)'; bx.fillRect(x, y + c - 2, c, 2); bx.fillRect(x + c - 2, y, 2, c);
    if (t === 'G') { bx.fillStyle = 'rgba(255,60,70,0.25)'; bx.fillRect(x + 3, y + 3, c - 6, c - 6); }
    bx.globalAlpha = 1;
  }
  function drawPiece(t, r, px, py, ox, oy, c, alpha, accent, ghost) {
    SHAPES[t][r].forEach(function (q) { var y = py + q[1] - TOPH; if (y < 0) return; /* выше стакана не рисуем */ var X = ox + (px + q[0]) * c, Y = oy + y * c;
      if (ghost) { bx.strokeStyle = ghost; bx.lineWidth = 1; bx.strokeRect(X + 1.5, Y + 1.5, c - 3, c - 3); } else drawCell(X, Y, c, t, alpha, accent); });
  }
  function drawMini(t, cx, cy, c, dim, al) {
    var cs = SHAPES[t][0], minx = 9, maxx = -1, miny = 9, maxy = -1; cs.forEach(function (q) { minx = Math.min(minx, q[0]); maxx = Math.max(maxx, q[0]); miny = Math.min(miny, q[1]); maxy = Math.max(maxy, q[1]); });
    var w = (maxx - minx + 1) * c, h = (maxy - miny + 1) * c; cs.forEach(function (q) { drawCell(Math.round(cx - w / 2 + (q[0] - minx) * c), Math.round(cy - h / 2 + (q[1] - miny) * c), c, t, al != null ? al : dim ? 0.35 : 1); });
  }
  function frame3(x, y, w, h, col) { bx.fillStyle = col || '#ffffff'; bx.fillRect(x - 3, y - 3, w + 6, 2); bx.fillRect(x - 3, y + h + 1, w + 6, 2); bx.fillRect(x - 3, y - 3, 2, h + 6); bx.fillRect(x + w + 1, y - 3, 2, h + 6); }
  function drawBoard(B, ox, oy, c, label) {
    var w = COLS * c, h = VIS * c, sh = B.shake > 0 ? Math.round((Math.random() - 0.5) * 4) : 0; ox += sh;
    bx.fillStyle = '#050505'; bx.fillRect(ox, oy, w, h);
    bx.fillStyle = '#121212'; for (var x = 1; x < COLS; x++) bx.fillRect(ox + x * c, oy, 1, h); for (var y = 1; y < VIS; y++) bx.fillRect(ox, oy + y * c, w, 1);
    for (var gy = TOPH; gy < ROWS; gy++) for (var gx = 0; gx < COLS; gx++) { var v = B.grid[gy][gx]; if (v) drawCell(ox + gx * c, oy + (gy - TOPH) * c, c, v, B.dead ? 0.35 : 1); }
    B.flash.forEach(function (f) { bx.globalAlpha = Math.max(0, f.t / 0.25) * 0.9; bx.fillStyle = '#fff'; bx.fillRect(ox, oy + (f.y - TOPH) * c, w, c); bx.globalAlpha = 1; });
    if (B.trail && B.trail.a > 0) { var T = B.trail; SHAPES[T.t][T.r].forEach(function (q) { var X = ox + (T.x + q[0]) * c, y0 = Math.max(0, T.y0 + q[1] - TOPH), y1 = T.y1 + q[1] - TOPH; bx.globalAlpha = T.a * 2; bx.fillStyle = '#ffffff'; bx.fillRect(X + c / 2 - 1, oy + y0 * c, 2, Math.max(0, (y1 - y0) * c)); bx.globalAlpha = 1; }); }
    if (B.cur && !B.dead) {
      var gyy = dropY(B.grid, B.cur.t, B.cur.r, B.cur.x, B.cur.y);
      if (!B.isBot) drawPiece(B.cur.t, B.cur.r, B.cur.x, gyy, ox, oy, c, null, null, B.cur.t === 'T' ? '#ff50d0' : '#8a8a8a');
      var lockK = !B.isBot && B.lockT > 0 ? 1 - B.lockT / LOCK : 1;
      drawPiece(B.cur.t, B.cur.r, B.cur.x, B.cur.y, ox, oy, c, 0.55 + 0.45 * lockK);
    }
    frame3(ox, oy, w, h, B.hurt > 0 && Math.floor(B.hurt * 16) % 2 ? '#ff3040' : (B.spike > 0 ? '#ffd040' : '#d8d8d8'));
    // полоса входящего мусора (слева от стакана)
    var inc = B.incoming.reduce(function (a, g) { return a + g.n; }, 0), ih = Math.min(VIS, inc) * c;
    bx.fillStyle = '#1a1a1a'; bx.fillRect(ox - 10, oy, 5, h);
    if (ih) { var ready = B.incoming.length && B.incoming[0].t >= 0.5; bx.fillStyle = ready ? (Math.floor(G.t * 8) % 2 ? '#ff2030' : '#ff8090') : '#c02030'; bx.fillRect(ox - 10, oy + h - ih, 5, ih); }
    // всплывающие подписи атак
    if (!B.isBot) { popsSide(B); } else B.pops.forEach(function (pp, i) { var a = Math.min(1, pp.t * 6) * Math.min(1, (1.6 - pp.t) * 2), yy = oy + h * 0.38 - pp.t * 18 + i * 4; bx.globalAlpha = Math.max(0, a);
      pp.lines.forEach(function (l, j) { txtC(l, ox + w / 2, yy + j * (c >= 15 ? 18 : 12), j === 0 ? pp.col : '#ffffff', c >= 15 ? 2 : 1, true); });
      if (pp.atk) txtC('+' + pp.atk, ox + w / 2, yy - 20, '#ff3040', 2, true); bx.globalAlpha = 1; });
    if (B.dead) { txtC(_L('ТОП-АУТ'), ox + w / 2, oy + h / 2 - 8, '#ff3040', c >= 15 ? 3 : 2, true); }
  }
  function popsSide(B) {   // подписи атак Глеба — в левой колонке под счётом, а не поверх стакана
    var pp = B.pops[B.pops.length - 1]; if (!pp) return;
    var a = Math.min(1, pp.t * 6) * Math.min(1, (1.6 - pp.t) * 2), x = 10, y = 206 - Math.round(Math.min(pp.t, 0.15) * 20); bx.globalAlpha = Math.max(0, a);
    if (pp.atk) { txtO('+' + pp.atk, x, y, '#ff3040', 2); y += 20; }
    pp.lines.forEach(function (l, j) { var sc = j === 0 && tw(l, 2) <= 70 ? 2 : 1; txtO(l, x, y, j === 0 ? pp.col : '#ffffff', sc); y += sc === 2 ? 18 : 11; });
    bx.globalAlpha = 1;
  }
  function drawSide(B, ox, oy, c, mini) {   // запас и очередь
    var hx = ox - (mini ? 44 : 64);
    if (!mini) { txt(_L('ЗАПАС'), hx - 4, oy, '#c4c4c4', 1); bx.strokeStyle = '#8a8a8a'; bx.strokeRect(hx - 6.5, oy + 10.5, 52, 40); if (B.hold) drawMini(B.hold, hx + 20, oy + 31, 10, B.holdUsed); }
    var nx = ox + COLS * c + (mini ? 4 : 14);
    if (!mini) txt(_L('ДАЛЕЕ'), nx, oy, '#c4c4c4', 1);
    for (var i = 0; i < (mini ? 3 : 5); i++) drawMini(B.queue[i], nx + (mini ? 14 : 22), oy + (mini ? 8 : 24) + i * (mini ? 22 : 34), mini ? 6 : 9, false);
  }

  // ---------------------------------------------------------------- режимы игры
  function resetMatch() { G.round = 0; G.lives = 3; G.budHP = 3; G.voke = false; G.koYou = false; G.won = false; G.endTalk = false; G.sayQ = []; }
  function startRound() {
    G.pl = newBoard(false); G.bot = newBoard(true); G.voke = false; G.dlgDone = false; G.mode = 'count'; G.ct = 0; G.lastCount = -1; G.parts = []; G.beams = [];
    nextPiece(G.pl); nextPiece(G.bot); budSay(B_START[G.round][0], true); G.sayQ = B_START[G.round].slice(1);
    music('calm'); bud.pose = 'idle'; bud.poseT = 0;
  }
  function update(dt) {
    G.t += dt; if (G.shake > 0) G.shake -= dt; if (G.glitch > 0) G.glitch -= dt; if (G.flash > 0) G.flash -= dt;
    if (G.crt) { G.crt.t += dt; if (G.crt.mode === 'off' && G.crt.t > 0.42) { finish(); return; } if (G.crt.mode === 'on' && G.crt.t > 0.5) G.crt = null; }
    if (G.crt && G.crt.mode === 'off') return;
    if (keys.Escape) { G.escHold = (G.escHold || 0) + dt; if (G.escHold >= 1.2) { G.escHold = 0; escSwallow = true; exit(); return; } } else G.escHold = 0;
    musSched();
    // реплики
    if (bud.sayT > 0) { bud.sayT -= dt; if (bud.say && bud.sayN < bud.say.length) { bud.sayN += dt * 30; bud.blip -= dt; if (bud.blip <= 0) { bud.blip = 0.07; S.voice(); } } if (bud.sayT <= 0 && G.mode === 'play' && G.sayQ && G.sayQ.length) budSay(G.sayQ.shift(), true); }
    if (bud.poseT > 0) bud.poseT -= dt; if (bud.hurt > 0) bud.hurt -= dt;
    if (G.mode === 'boot') { G.bt += dt; if (G.bt > 2.2 || (pressed.confirm && G.bt > 0.3)) { G.mode = 'title'; G.tt = 0; S.select(); music('menu'); } }
    else if (G.mode === 'title') { G.tt += dt; if (pressed.confirm && G.tt > 0.3) { S.select(); resetMatch(); G.deaths = 0; startRound(); } }
    else if (G.mode === 'count') {
      if (!G.dlgDone) {   // сначала реплики (листаются только по Z), потом отсчёт
        if (pressed.confirm) { if (bud.say && bud.sayN < bud.say.length) bud.sayN = bud.say.length; else if (G.sayQ.length) budSay(G.sayQ.shift(), true); else { bud.say = null; bud.sayT = 0;
          if (G.round === 2 && !G.voke) { G.voke = true; G.glitch = 0.7; G.shake = 0.4; S.crtOff(); budSay(V_START[0], true); G.sayQ = V_START.slice(1); }   // Воук пролезает в игру
          else { G.dlgDone = true; G.ct = 0; } } }
      } else {
        G.ct += dt; var c = Math.floor(G.ct); if (c !== G.lastCount && c < 3) { G.lastCount = c; S.count(); }
        if (G.ct > 3) { G.mode = 'play'; S.go(); G.goT = 0.8; musStart(G.round); }
      }
    }
    else if (G.mode === 'play') {
      if (G.goT > 0) G.goT -= dt;
      [G.pl, G.bot].forEach(function (B) { B.incoming.forEach(function (g) { var was = g.t; g.t += dt; if (was < 0.5 && g.t >= 0.5 && !B.isBot) S.warn(); }); });
      if (G.auto) botStep(G.pl, dt, G.bot, G.auto); else playerStep(G.pl, dt, G.bot); botStep(G.bot, dt, G.pl);
      if (G.pl.dead || G.bot.dead) {
        G.mode = 'ko'; G.koT = 0; G.koYou = G.pl.dead; music('calm'); S.ko(); G.shake = 0.5;
        if (G.koYou) { G.lives--; budSay(pick(L(B_KO_YOU, V_KO_YOU)), true); bud.pose = 'laugh'; bud.poseT = 3; }
        else { G.budHP--; budSay(G.voke ? _L('НЕТ... НЕТ-НЕТ-НЕТ...') : pick(B_KO_HIM), true); bud.pose = 'ko'; bud.poseT = 3; bud.hurt = 1; }
      }
    }
    else if (G.mode === 'ko') {
      G.koT += dt;
      if (G.koT > 3.2 && (pressed.confirm || G.koT > 6)) {
        if (G.budHP <= 0) { G.mode = 'end'; G.won = true; G.endT = 0; S.win(); bud.say = null; bud.sayT = 0; G.sayQ = []; G.endTalk = false; }
        else if (G.lives <= 0) { G.mode = 'over'; G.overT = 0; S.lose(); music('calm'); }   // «игра окончена» — спокойная версия геймплейного трека
        else { if (!G.koYou) G.round = Math.min(2, G.round + 1); startRound(); }
      }
    }
    else if (G.mode === 'end') {
      G.endT += dt;
      if (!G.endTalk && G.endT > 5.6) { G.endTalk = true; G.voke = false; G.glitch = 0.5; S.crtOn(); budSay(B_END[0], true); G.sayQ = B_END.slice(1); }   // лужа Воука исчезла — в окошке снова Бадди
      if (pressed.confirm && G.endTalk) {
        if (bud.say && bud.sayN < bud.say.length) bud.sayN = bud.say.length;
        else if (G.sayQ.length) budSay(G.sayQ.shift(), true);
        else if (G.endT > 8) { G.result = { won: true, lives: G.lives }; exit(); }
      }
      if (G.endTalk && !G.sayQ.length && bud.sayT <= 0) bud.sayT = 0.01, bud.sayN = bud.say ? bud.say.length : 0;   // последняя реплика висит, пока не нажмёшь Z
    }
    else if (G.mode === 'over') { G.overT += dt; if (G.overT > 1 && pressed.confirm) { G.deaths = (G.deaths || 0) + 1; resetMatch(); startRound(); } if (G.overT > 1 && pressed.cancel) { G.result = { won: false, lost: true }; exit(); } }
    // анимации
    [G.pl, G.bot].forEach(function (B) { if (!B) return; if (B.shake > 0) B.shake -= dt; if (B.hurt > 0) B.hurt -= dt; if (B.spike > 0) B.spike -= dt; if (B.trail) B.trail.a -= dt;
      B.flash = B.flash.filter(function (f) { f.t -= dt; return f.t > 0; }); B.pops = B.pops.filter(function (p) { p.t += dt; return p.t < 1.6; }).slice(-3); });
    if (G.parts) G.parts = G.parts.filter(function (p) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; return p.t > 0; });
    if (G.beams) G.beams = G.beams.filter(function (b) { b.t += dt; return b.t < 0.45; });
    pressed = Object.create(null);
  }
  function render() {
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.imageSmoothingEnabled = false; bx.globalAlpha = 1; bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H);
    if (G.mode === 'boot') bootDraw(); else if (G.mode === 'title') titleDraw(); else gameDraw();
    if (G.escHold > 0.08) { var k = Math.min(1, G.escHold / 1.2), t = _L('ВЫХОД: ДЕРЖИ ESC'), bw = tw(t) + 20; bx.fillStyle = '#000'; bx.fillRect(8, 8, bw, 40); bx.strokeStyle = '#fff'; bx.lineWidth = 2; bx.strokeRect(9, 9, bw - 2, 38); txt(t, 18, 15, '#fff'); bx.fillStyle = '#303030'; bx.fillRect(18, 34, bw - 20, 6); bx.fillStyle = '#ffe040'; bx.fillRect(18, 34, Math.round((bw - 20) * k), 6); }
    output();
  }
  var BOOT = ['BADDY-OS 2.0', _L('ПАМЯТЬ: 640K ... OK'), _L('НАЙДЕНО: BADDIS.EXE'), _L('BADDY: ГЛЕБ, ЭТО Я. ЗАПУСКАЙ.'), '', _L('ВНИМАНИЕ: В СЕТИ ПОСТОРОННИЙ ПРОЦЕСС.')];
  function bootDraw() { var n = Math.floor(G.bt * 4); for (var i = 0; i < Math.min(n, BOOT.length); i++) txt(BOOT[i], 30, 40 + i * 22, i === BOOT.length - 1 ? '#ff4050' : '#c0c0c0'); if (Math.floor(G.t * 3) % 2) bx.fillStyle = '#c0c0c0', bx.fillRect(30, 40 + Math.min(n, BOOT.length) * 22, 10, 14); }
  // логотип БАДДИС из блоков (название своё — без чужих торговых марок)
  var LOGO = ['БББ  А   ДДД   ДДД  И  И ССС', 'Б   А А  Д Д   Д Д  И  И С  ', 'ББ  ААА  Д Д   Д Д  И ИИ С  ', 'Б Б А А ДДДДД ДДДДД ИИ И С  ', 'ББ  А А Д   Д Д   Д И  И ССС'];
  if (BHL.en) LOGO = ['БББ  А  А  ДДД   ДДД  И  ССС', 'Б  Б А  А  Д  Д  Д  Д И С   ', 'БББ  А  А  Д  Д  Д  Д И  СС ', 'Б  Б А  А  Д  Д  Д  Д И    С', 'БББ   АА   ДДД   ДДД  И ССС '];
  var MBG = null;   /* анимированный фон меню (js/bhmenu_bg.js, tools/menu_bg/build_menu_bg.py); нет файла — старый чёрный фон */
  function menuBg(key, t) { var D = window.__bhMenuBg; if (!D || !D[key] || !D[key].length) return false;
    if (!MBG) MBG = D[key].map(function (u) { var im = new Image(); im.src = u; return im; });
    var ms = (D._ms && D._ms[key]) || 180, im = MBG[Math.floor(t * 1000 / ms) % MBG.length]; if (!im.complete || !im.naturalWidth) return false;
    var sm = bx.imageSmoothingEnabled; bx.imageSmoothingEnabled = false; bx.drawImage(im, 0, 0, W, H); bx.imageSmoothingEnabled = sm; return true; }   /* кадры 214x120 — крупный пиксель, без размытия */
  function titleDraw() {
    if (menuBg('tetris', G.tt || G.t || 0)) { bx.fillStyle = 'rgba(0,0,0,0.3)'; bx.fillRect(0, 0, W, H); var vg = bx.createLinearGradient(0, 150, 0, 330); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.3, 'rgba(0,0,0,0.55)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)'); bx.fillStyle = vg; bx.fillRect(110, 150, W - 220, 180); }   /* зал с телевизорами и стаканом посередине; под подсказками — тень, иначе мелкий текст тонет в шуме */
    var cols = { 'Б': 'T', 'А': 'S', 'Д': 'Z', 'И': 'L', 'С': 'I' }, C = 18, ox = Math.round((W - LOGO[0].length * (C + 1)) / 2);
    LOGO.forEach(function (row, y) { for (var x = 0; x < row.length; x++) { var ch = row.charAt(x); if (ch === ' ') continue; var bob = Math.round(Math.sin(G.t * 3 + x * 0.3) * 2); drawCell(ox + x * (C + 1), 40 + y * (C + 1) + bob, C, cols[ch] || 'T', 1, x % 7 === Math.floor(G.t * 2) % 7 ? '#ffffff' : null); } });
    txtC(_L('ДУЭЛЬ С БАДИХОРРОРОМ'), W / 2, 158, '#ff4050', 3, true);
    var ctl = [_L('СТРЕЛКИ  — ДВИГАТЬ / СБРОС'), _L('ПРОБЕЛ   — ЖЁСТКИЙ СБРОС'), _L('X / Z / A — ПОВОРОТЫ (180)'), _L('C / SHIFT — ЗАПАС')];
    ctl.forEach(function (l, i) { txtC(l, W / 2, 200 + i * 18, '#9a9a9a', 2); });
    if (Math.floor(G.tt * 2) % 2) txtC(_L('Z — НАЧАТЬ'), W / 2, 300, '#ffffff', 2);
  }
  function gameDraw() {
    // фон: медленные падающие тени фигур
    for (var i = 0; i < 9; i++) { var yy = ((G.t * 14 + i * 53) % (H + 60)) - 60; drawMini(TYPES[i % 7], 30 + i * 70, yy, 14, false, 0.07); }
    budDraw();
    drawBoard(G.pl, PL_X, PL_Y, PL_C, _L('ГЛЕБ')); drawSide(G.pl, PL_X, PL_Y, PL_C, false);
    drawBoard(G.bot, BOT_X, BOT_Y, BOT_C, _L('БАДИХОРРОР')); drawSide(G.bot, BOT_X, BOT_Y, BOT_C, true);
    // лучи атак между стаканами
    G.beams.forEach(function (b) { var k = b.t / 0.45, x0 = b.from ? BOT_X : PL_X + COLS * PL_C, x1 = b.from ? PL_X + COLS * PL_C : BOT_X, y = 200; bx.fillStyle = '#ff3040'; var xx = x0 + (x1 - x0) * k; bx.fillRect(Math.min(xx, xx - (x1 - x0) * 0.15), y - 2 - b.n, Math.abs((x1 - x0) * 0.15), 4 + b.n * 2); });
    G.parts.forEach(function (p) { bx.globalAlpha = Math.min(1, p.t * 2); bx.fillStyle = p.c; bx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); }); bx.globalAlpha = 1;
    // HUD: слева под запасом — Глеб (жизни, счёт); над стаканом бота — Бадихоррор (сердца); сверху — раунд
    var R = ROUND[G.round]; if (G.mode === 'count' || G.mode === 'play') txtC(R.name, 388, 290, G.round === 2 ? '#ff4050' : '#ffffff', 2, true);   // раунд — под окошком (над ним облачко реплик)
    txt(_L('ГЛЕБ'), 14, 96, '#ffffff', 2);
    for (var l = 0; l < 3; l++) txt('♥', 14 + l * 16, 116, l < G.lives ? '#ff3040' : '#3a3a3a', 2);
    txt(_L('АТАКА ') + G.pl.sent, 14, 142, '#c4c4c4', 1); txt(_L('ЛИНИИ ') + G.pl.lines, 14, 154, '#c4c4c4', 1);
    if (G.pl.combo > 0) txt(_L('КОМБО ') + G.pl.combo, 14, 170, '#ffd040', 1);
    if (G.pl.b2b > 0) txt('B2B X' + G.pl.b2b, 14, 182, '#50e8ff', 1);
    txt(_L('БАДИХОРРОР'), BOT_X, 30, '#ffffff', 2);
    for (var h2 = 0; h2 < 3; h2++) drawCell(BOT_X + h2 * 18, 50, 14, 'T', 1, h2 < G.budHP ? (G.round === 2 ? '#ff4050' : '#ffffff') : '#2a2a2a');
    txt(_L('АТАКА ') + G.bot.sent, BOT_X + 62, 54, '#c4c4c4', 1);
    if (G.mode === 'count') { if (G.dlgDone) { var n = 3 - Math.floor(G.ct); if (n > 0) txtC('' + n, PL_X + COLS * PL_C / 2, 150, '#ffffff', 6, true); } else if (Math.floor(G.t * 2) % 2) txtC(_L('Z — ДАЛЬШЕ'), 388, 316, '#9a9a9a', 1, true); }
    if (G.goT > 0) txtC(_L('ПОЕХАЛИ!'), PL_X + COLS * PL_C / 2, 160, '#ffd040', 3, true);
    if (G.mode === 'ko') { txtC('K.O.', 388, 288, '#ff3040', 4, true); txtC(G.koYou ? _L('РАУНД ПРОИГРАН') : _L('БАДИ ПОВЕРЖЕН'), 388, 320, '#ffffff', 2, true); if (G.koT > 3.2 && Math.floor(G.t * 2) % 2) txtC(_L('Z — ДАЛЬШЕ'), 388, 340, '#9a9a9a', 1, true); }
    if (G.mode === 'end') { bx.globalAlpha = Math.min(0.75, G.endT * 0.3); bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H); bx.globalAlpha = 1; budDraw(); txtC(_L('ПОБЕДА'), 388, 292, '#ffd040', 4, true); if (G.endTalk && Math.floor(G.t * 2) % 2) txtC(G.sayQ.length ? _L('Z — ДАЛЬШЕ') : _L('Z — ВЫЙТИ'), 388, 330, '#9a9a9a', 2, true); }
    if (G.mode === 'over') { bx.fillStyle = 'rgba(0,0,0,0.75)'; bx.fillRect(0, 0, W, H); txtC(_L('ИГРА ОКОНЧЕНА'), W / 2, 130, '#ff3040', 4, true); txtC(_L('Z — ЕЩЁ РАЗ   X — ВЫЙТИ'), W / 2, 200, '#c0c0c0', 2, true); }
    if (G.flash > 0) { bx.globalAlpha = G.flash; bx.fillStyle = '#fff'; bx.fillRect(0, 0, W, H); bx.globalAlpha = 1; }
  }

  // ---------------------------------------------------------------- экран (как в bhfight: ЭЛТ, 5 бит + Байер, строки, зерно)
  function glInit(canvas) {
    var FRAG = window.BHFight && window.BHFight.frag; if (!FRAG) return false;
    try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false }) || canvas.getContext('experimental-webgl'); } catch (e) { gl = null; }
    if (!gl) return false;
    function sh(type, src) { var o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
    try {
      var pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 vUv; void main() { vUv = p * 0.5 + 0.5; gl_Position = vec4( p, 0.0, 1.0 ); }'));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr); var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      glTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, glTex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      glU.res = gl.getUniformLocation(pr, 'uRes'); glU.time = gl.getUniformLocation(pr, 'uTime'); gl.uniform1i(gl.getUniformLocation(pr, 't'), 0); gl.uniform2f(glU.res, W, H); gl.viewport(0, 0, W, H);
      return true;
    } catch (e) { console.warn('bhtetris: шейдер не собрался, CPU-запас', e); gl = null; return false; }
  }
  function compose() {
    var o = fx2; o.imageSmoothingEnabled = false; o.globalAlpha = 1; o.fillStyle = '#000'; o.fillRect(0, 0, W, H);
    var sx = 1, sy = 1, fl = 0;
    if (G.crt) { var t = G.crt.t; if (G.crt.mode === 'on') { sx = t < 0.18 ? Math.max(0.02, t / 0.18) : 1; sy = t < 0.18 ? 0.006 : Math.min(1, (t - 0.18) / 0.22); fl = t < 0.45 ? (1 - t / 0.45) * 0.35 : 0; } else { sy = t < 0.2 ? Math.max(0.006, 1 - t / 0.2) : 0.006; sx = t < 0.2 ? 1 : Math.max(0, 1 - (t - 0.2) / 0.15); fl = Math.min(1, t / 0.2) * 0.4; } }
    var dw = Math.round(W * sx), dh = Math.round(H * sy), dx = (W - dw) >> 1, dy = (H - dh) >> 1, shx = G.shake > 0 ? Math.round((Math.random() - 0.5) * 6) : 0, shy = G.shake > 0 ? Math.round((Math.random() - 0.5) * 6) : 0;
    if (sy < 0.02) { if (sx > 0.01) { o.fillStyle = '#fff'; o.fillRect(dx, (H >> 1) - 1, dw, 2); } } else o.drawImage(bc, dx + shx, dy + shy, dw, dh);
    if (fl > 0 && sy >= 0.02) { o.globalAlpha = Math.round(fl * 8) / 10; o.fillStyle = '#fff'; o.fillRect(dx, dy, dw, dh); o.globalAlpha = 1; }
    if (G.glitch > 0 || (G.voke && Math.random() < 0.015)) for (var k = 0; k < 6; k++) { var yy = (Math.random() * H) | 0, hh = 2 + ((Math.random() * 12) | 0), off = ((Math.random() - 0.5) * 24) | 0; o.drawImage(fc, 0, yy, W, hh, off, yy, W, hh); }   // Воук рвёт картинку
  }
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function cpuOut() {
    var id = fx2.getImageData(0, 0, W, H), d = id.data, i = 0;
    for (var y = 0; y < H; y++) { var line = (y & 1) ? 0.9 : 1; for (var x = 0; x < W; x++, i += 4) { var t = (BAYER[((y & 3) << 2) | (x & 3)] - 7.5) * 0.6;
      for (var k = 0; k < 3; k++) { var v = d[i + k] * line + t; d[i + k] = v <= 0 ? 0 : v >= 255 ? 255 : (v >> 3) << 3; } } }
    octx.putImageData(id, 0, 0);
  }
  function output() { compose(); if (gl) { gl.bindTexture(gl.TEXTURE_2D, glTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fc); gl.uniform1f(glU.time, (performance.now() * 0.001) % 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); } else cpuOut(); }

  // ---------------------------------------------------------------- ввод
  var escSwallow = false;
  function onKey(e) {
    if (!G.on) { if (escSwallow && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (e.type === 'keyup') escSwallow = false; } return; }
    e.preventDefault(); e.stopImmediatePropagation();
    var down = e.type === 'keydown';
    if (down && !e.repeat) {
      var c = e.code;
      if (c === 'Enter' || c === 'NumpadEnter' || (G.mode !== 'play' && (c === 'Space' || c === 'KeyZ'))) pressed.confirm = true;
      if (G.mode !== 'play' && (c === 'KeyX' || c === 'ShiftLeft' || c === 'ShiftRight' || c === 'Backspace')) pressed.cancel = true;
      if (c === 'ArrowLeft' || c === 'KeyJ') pressed.left = true;
      if (c === 'ArrowRight' || c === 'KeyL') pressed.right = true;
      if (c === 'Space') pressed.hard = true;
      if (c === 'ArrowDown' || c === 'KeyK') pressed.soft = true;
      if (c === 'ArrowUp' || c === 'KeyX' || c === 'KeyI') pressed.rcw = true;
      if (c === 'KeyZ' || c === 'ControlLeft' || c === 'ControlRight') pressed.rccw = true;
      if (c === 'KeyA') pressed.r180 = true;
      if (c === 'KeyC' || c === 'ShiftLeft' || c === 'ShiftRight') pressed.hold = true;
    }
    keys[e.code] = down;
  }
  function onMouse(e) { if (!G.on) return; e.preventDefault(); e.stopImmediatePropagation(); }   // мышь в мини-игре ничего не делает (выбор — только Z)
  function onBlur() { keys = Object.create(null); }
  var hooked = false;
  function hook() { if (hooked) return; hooked = true; window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onKey, true);
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'contextmenu', 'wheel', 'dblclick', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, onMouse, { capture: true, passive: false }); }); window.addEventListener('blur', onBlur); }

  // ---------------------------------------------------------------- цикл, вход / выход
  function frame(now) {
    if (!G.on) return; raf = requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - lastT) / 1000 || 0); lastT = now;
    var n = Math.max(1, Math.ceil(dt / STEP - 0.001)), sd = dt / n;
    if (dt > 0) for (var i = 0; i < n; i++) { update(sd); if (!G.on) return; if (i === 0) pressed = Object.create(null); }
    render();
  }
  function start(o) {
    if (G.on) return; opts = o || {};
    fontInit(); audioInit(); hook();
    if (!cv) {
      cv = document.createElement('canvas'); cv.id = 'bhtetrisCv'; cv.width = W; cv.height = H;
      cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9500;background:#000;object-fit:contain;image-rendering:pixelated;image-rendering:crisp-edges;cursor:none;display:none';
      document.body.appendChild(cv); if (!glInit(cv)) octx = cv.getContext('2d');
      bc = document.createElement('canvas'); bc.width = W; bc.height = H; bx = bc.getContext('2d');
      fc = document.createElement('canvas'); fc.width = W; fc.height = H; fx2 = fc.getContext('2d', { willReadFrequently: !gl });
    }
    if (!porImg && window.__bhtPortraits) { porImg = new Image(); porImg.src = window.__bhtPortraits.src; PW = window.__bhtPortraits.w; PH = window.__bhtPortraits.h; }
    if (!atlasImg && window.BHFight && window.BHFight.atlas) { var at = window.BHFight.atlas(); ATLAS = at.map; atlasImg = new Image(); atlasImg.src = at.src; }
    keys = Object.create(null); pressed = Object.create(null);
    G = { on: true, t: 0, mode: 'boot', bt: 0, tt: 0, crt: { mode: 'on', t: 0 }, shake: 0, flash: 0, parts: [], beams: [], round: 0, lives: 3, budHP: 3, result: null, deaths: 0, pl: null, bot: null };
    bud.say = null; bud.sayT = 0; bud.pose = 'idle'; bud.poseT = 0;
    cv.style.display = 'block'; S.crtOn(); musMode = ''; MUS = null;   // загрузка BADDY-OS — без музыки, меню включается на титуле if (opts.amb) opts.amb(null);
    lastT = performance.now(); raf = requestAnimationFrame(frame);
  }
  function exit() { if (!G.on || (G.crt && G.crt.mode === 'off')) return; musStop(); S.crtOff(); G.crt = { mode: 'off', t: 0 }; }
  function finish() {
    G.on = false; cancelAnimationFrame(raf); if (cv) cv.style.display = 'none'; keys = Object.create(null);
    var res = G.result || { won: false, quit: true }; res.deaths = G.deaths || 0;
    if (ownCtx && A) { try { A.close(); } catch (e) {} A = null; }
    var cb = opts && opts.onExit; opts = null; if (cb) setTimeout(function () { cb(res); }, 0);
  }
  // pressed очищается в update; при нескольких подшагах — нажатие обрабатывается один раз
  window.BHTetris = { start: start, active: function () { return !!G.on; }, reset: function () { if (!G.on) G = { on: false }; } };   // новая игра: раунды, смерти, увиденные реплики — с нуля
  __dv.bhtAuto = function (pps) { if (!G.on) return 'игра не идёт'; G.auto = pps === 0 ? null : { pps: pps || 2.5, depth: 2, beam: 6, hold: true, ts: true, miss: 0 }; return G.auto ? 'автопилот ' + G.auto.pps + ' фиг/с' : 'автопилот выкл'; };   // отладка: за Глеба играет бот
  __dv.bhtLose = function () { if (G.on && G.pl) { G.pl.dead = true; return 'Глеб выбит'; } return 'игра не идёт'; };
  __dv.bhtWin = function () { if (G.on && G.bot) { G.bot.dead = true; return 'бот выбит'; } return 'игра не идёт'; };
  __dv.bhtState = function () { return G.on ? { mode: G.mode, round: G.round, lives: G.lives, budHP: G.budHP, sent: G.pl && G.pl.sent, botSent: G.bot && G.bot.sent, botPieces: G.bot && G.bot.pieces } : 'выкл'; };
  window.__bhtTest = { ROUND: ROUND, botStep: botStep, onEvent: function () {}, G: function () { return G; }, pathTo: pathTo, tryRotate: tryRotate, fits: fits, reachable: reachable, botThink: botThink, newBoard: newBoard, nextPiece: nextPiece, lockPiece: lockPiece, attackOf: attackOf, tspinKind: tspinKind, SHAPES: SHAPES };
})();
