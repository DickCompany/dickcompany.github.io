/* =====================================================================================================
   «БАДДИ: БЕЗДНА» — мини-игра на компе в прологе ночи 6 (ВОССТАНОВЛЕНИЕ). Шутер от первого лица 2.5D:
   карта-сетка, стены и пол с текстурами, враги и предметы — спрайты лицом к камере (лучевой движок, свой).
   Один длинный уровень, 5 зон: Корзина → Серверные → Архив памяти (синяя карта) → Павильон (жёлтая карта) → Ядро (босс в 2 фазы).
   Арт — листы tools/night6/doom/src -> js/bhdoom_art.js (tools/night6/doom/build_art.py). Музыка — её треки (n6d*), через opts.music.
   Модуль: window.BHDoom.start(opts) / BHDoom.active(). opts: ctx, sfxOut, snd(key,v), music(cmd), text(s,scale,col)->canvas, onExit(res).
   Управление: WASD, мышь / ←→ поворот, ЛКМ / CTRL выстрел, 1–3 оружие, E дверь, SHIFT бег, ESC — держать для выхода.
   Отладка: bhdGod(), bhdZone(n), bhdBoss(), bhdState(), bhdWin().
   ===================================================================================================== */
(function () {
  'use strict';
  var __dv = {};
  var W = 384, H = 216, VH = 164, HALF = VH / 2, HUDW = null;   // VH = H - высота панели (52, tools/night6/doom/build_art.py)
  var OW = 640, OH = 360, sm, bc, bx, fc, fx2, gl = null, glTex = null, glU = {}, octx = null;   // экран как у прошлых мини-игр: 640x360 + общий ЭЛТ-шейдер (BHFight.frag), мир рисуется в 384x216 и растягивается
  var cv, cx, idata, buf, zbuf = new Float32Array(W), opts = null, G = { on: false }, raf = 0, lastT = 0;
  var TTL = null;   // анимированный титул: фон 8 кадров и логотип 12 кадров (build_art.py, src/title)
  var ART = null, artImg = null, artPix = null, AWID = 0, SPR = {}, TEX = {};
  var keys = Object.create(null), mouseDX = 0, mdown = false, locked = false;

  // ------------------------------------------------------------------ арт
  function artReady() { return artImg && artImg.complete && artImg.naturalWidth > 0; }
  function artInit() {
    if (artPix || !artReady()) return !!artPix;
    var c = document.createElement('canvas'); c.width = artImg.naturalWidth; c.height = artImg.naturalHeight; var x = c.getContext('2d'); x.drawImage(artImg, 0, 0);
    artPix = new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer); AWID = c.width; return true;
  }
  function spr(n) {   // кадр атласа как массив пикселей (для мира) + прямоугольник (для HUD)
    var s = SPR[n]; if (s) return s; var m = ART[n]; if (!m) return null;
    var px = new Uint32Array(m[2] * m[3]); for (var y = 0; y < m[3]; y++) for (var x = 0; x < m[2]; x++) px[y * m[2] + x] = artPix[(m[1] + y) * AWID + m[0] + x];
    s = SPR[n] = { w: m[2], h: m[3], ox: m[4], oy: m[5], px: px, sx: m[0], sy: m[1] }; return s;
  }
  var TEXFB = { w_sewer: 'w_pipes', f_catwalk: 'f_grate' };   // текстуры второй волны (prompts_v2/walls_v2) — пока их нет, берём близкие
  function tex(n) { if (TEX[n]) return TEX[n]; var s = spr(n) || (TEXFB[n] && spr(TEXFB[n])); if (!s) return null; TEX[n] = s.px; return s.px; }
  function blit(n, dx, dy, sc, alpha, flip) { var m = ART[n]; if (!m || !artImg) return; sc = sc || 1; cx.save(); if (alpha != null) cx.globalAlpha = alpha;
    if (flip) { cx.translate(dx + m[2] * sc, dy); cx.scale(-1, 1); cx.drawImage(artImg, m[0], m[1], m[2], m[3], 0, 0, m[2] * sc, m[3] * sc); } else cx.drawImage(artImg, m[0], m[1], m[2], m[3], dx, dy, m[2] * sc, m[3] * sc); cx.restore(); }
  function txt(s, x, y, sc, col, center) { if (!opts || !opts.text) return; var b = opts.text(s, sc || 1, col || '#e8e8e8'); cx.drawImage(b, center ? Math.round(x - b.width / 2) : x, y); return b.width; }
  function txtW(s, sc) { return opts && opts.text ? opts.text(s, sc || 1, '#fff').width : 0; }

  // ------------------------------------------------------------------ звук: файлы (bhd*) или простая замена
  function snd(k, v) { if (opts && opts.snd && opts.snd(k, v == null ? 0.8 : v)) return true; fb(k, v == null ? 0.8 : v); return false; }
  function fb(k, v) {
    var A = opts && opts.ctx, out = opts && opts.sfxOut; if (!A || !out) return; var t = A.currentTime;
    var tone = function (f0, f1, d, type, vol) { var o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); g.gain.setValueAtTime(vol * v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.02); };
    var noise = function (d, vol, hp) { var n = Math.floor(A.sampleRate * d), b = A.createBuffer(1, n, A.sampleRate), ch = b.getChannelData(0); for (var i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n); var s = A.createBufferSource(), g = A.createGain(), f = A.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 400; s.buffer = b; g.gain.value = vol * v; s.connect(f); f.connect(g); g.connect(out); s.start(t); };
    if (k === 'bhdLamp') tone(1400, 500, 0.12, 'square', 0.05);
    else if (k === 'bhdFlash') { noise(0.35, 0.25, 300); tone(2200, 300, 0.3, 'sawtooth', 0.05); }
    else if (k === 'bhdStap') { noise(0.05, 0.12, 2000); tone(900, 600, 0.04, 'square', 0.04); }
    else if (k === 'bhdHurt') tone(220, 90, 0.25, 'sawtooth', 0.12);
    else if (k === 'bhdPickup' || k === 'bhdKey' || k === 'bhdSecret') tone(600, 1300, 0.12, 'square', 0.06);
    else if (k === 'bhdDoor') { noise(0.5, 0.1, 150); tone(90, 60, 0.5, 'sawtooth', 0.04); }
    else if (k === 'bhdLocked') tone(160, 120, 0.2, 'square', 0.08);
    else if (k.indexOf('bhdEnDie') === 0 || k.indexOf('bhdBoss') === 0 || k.indexOf('bhdShell') === 0) { noise(0.4, 0.14, 200); tone(300, 60, 0.4, 'sawtooth', 0.08); }
    else if (k.indexOf('bhdEn') === 0) { tone(180 + Math.random() * 200, 90, 0.18, 'sawtooth', 0.06); }
    else if (k === 'bhdMenu') tone(500, 700, 0.06, 'square', 0.04);
    else if (k === 'bhdBoom') { noise(0.6, 0.3, 80); tone(120, 30, 0.6, 'sawtooth', 0.12); }
    else if (k === 'bhdBlink') { tone(1800, 200, 0.18, 'sine', 0.06); noise(0.12, 0.05, 3000); }
    else if (k === 'bhdBonus') { tone(1300, 1900, 0.07, 'square', 0.04); }
    else if (k === 'bhdPower') { tone(300, 1200, 0.5, 'sawtooth', 0.06); tone(600, 2400, 0.5, 'sine', 0.05); }
    else if (k === 'bhdTrap') { noise(0.9, 0.12, 60); tone(70, 40, 0.9, 'sawtooth', 0.08); }
  }
  function music(c) { if (G.mus === c) return; G.mus = c; if (opts && opts.music) opts.music(c); }

  // ------------------------------------------------------------------ уровень
  var WALLN = ['files', 'winerr', 'code', 'trash', 'rack', 'pipes', 'hazard', 'door', 'paper', 'paperbad', 'window', 'tilegl', 'truss', 'curtain', 'core', 'flesh', 'sewer'];
  var WI = {}; WALLN.forEach(function (n, i) { WI[n] = i + 1; });
  var ZONES = [
    { n: _L('КОРЗИНА'), f: 'f_papers', c: 'f_tile', l: 0.85, fog: 0.16 }, { n: _L('СЕРВЕРНЫЕ'), f: 'f_grate', c: 'f_pipes', l: 0.7, fog: 0.2 },
    { n: _L('АРХИВ ПАМЯТИ'), f: 'f_conc', c: 'f_lamp', l: 1.0, fog: 0.14 }, { n: _L('ПАВИЛЬОН'), f: 'f_tape', c: 'f_truss', l: 0.78, fog: 0.17 }, { n: _L('ЯДРО'), f: 'f_circuit', c: 'f_void', l: 0.95, fog: 0.12 },
    { n: _L('ОТСТОЙНИК'), f: 'f_catwalk', c: 'f_pipes', l: 0.62, fog: 0.22 }];   // 6-я зона (индекс 5): кислотный слив за Архивом, там синяя карта
  var MW = 84, MH = 48, M, Z, DOOR, HZ, TRAPS;   // HZ: кислота на полу (урон), TRAPS: засады — стены, которые открываются по триггеру   // M: 0 пол, 1..16 стена, 40+ дверь (40 обычная, 41 синяя, 42 жёлтая); Z — зона клетки
  var ET = {   // враги: hp, скорость, урон, дальность атаки, рост (в стенах), летает, очки боли
    pismi: { hp: 16, sp: 3.3, dmg: 7, rng: 0.9, hgt: 0.42, pain: 0.7, melee: 1 },
    bill: { hp: 36, sp: 3.8, dmg: 12, rng: 0.95, hgt: 0.86, pain: 0.5, melee: 1 },
    slime: { hp: 70, sp: 1.2, dmg: 14, rng: 9, hgt: 0.62, pain: 0.25, shot: 'goo', ssp: 6.5 },
    owl: { hp: 26, sp: 3.0, dmg: 10, rng: 1.0, hgt: 0.5, fly: 0.38, pain: 0.6, melee: 1 },
    cop: { hp: 50, sp: 1.8, dmg: 9, rng: 12, hgt: 0.9, pain: 0.45, shot: 'bolt', ssp: 11, burst: 2 },
    bro: { hp: 150, sp: 2.1, dmg: 26, rng: 1.05, hgt: 1.0, pain: 0.2, melee: 1 },
    // новые (пока арта нет — перекрашенные кадры base; промпты: tools/night6/doom/prompts_v2)
    spark: { hp: 10, sp: 5.2, dmg: 24, rng: 0.85, hgt: 0.36, pain: 0, melee: 1, boom: 1.7, base: 'pismi', tint: 0x60e8ff },   // ЗАМЫКАНИЕ: бежит и взрывается, взрыв цепляет и своих
    wraith: { hp: 40, sp: 2.2, dmg: 8, rng: 10, hgt: 0.62, fly: 0.3, pain: 0.4, shot: 'static', ssp: 9, spread: 3, blink: 1, base: 'owl', tint: 0xb070ff, ghost: 1 },   // ПОМЕХА: мерцает рядом и бьёт веером
    tank: { hp: 260, sp: 1.25, dmg: 26, rng: 13, hgt: 1.15, pain: 0.1, shot: 'rocket', ssp: 7, boom: 1.5, base: 'bro', tint: 0xff5040 }   // ШКАФ: ракеты с уроном по площади
  };
  function cellAt(x, y) { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= MW || y >= MH) return 1; return M[y * MW + x]; }
  function solid(x, y) { var c = cellAt(x, y); if (c === 0) return false; if (c >= 40) { var d = DOOR[Math.floor(y) * MW + Math.floor(x)]; return !d || d.o < 0.9; } return true; }
  function build() {
    M = new Int16Array(MW * MH).fill(-1); Z = new Int8Array(MW * MH).fill(-1); DOOR = {}; HZ = new Uint8Array(MW * MH); TRAPS = [];
    var trap = function (id, wallCells, closet) { TRAPS.push({ id: id, w: wallCells, c: closet, done: false }); };
    var room = function (x0, y0, x1, y1, w) { for (var y = y0 - 1; y <= y1 + 1; y++) for (var x = x0 - 1; x <= x1 + 1; x++) { if (x < 0 || y < 0 || x >= MW || y >= MH) continue; var i = y * MW + x; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) M[i] = 0; else if (M[i] === -1) M[i] = WI[w]; } };
    var wall = function (x, y, w) { M[y * MW + x] = WI[w]; };
    var door = function (x, y, k) { M[y * MW + x] = 40 + (k || 0); var ax = solid2(x - 1, y) && solid2(x + 1, y) ? 1 : 0; DOOR[y * MW + x] = { x: x, y: y, o: 0, k: k || 0, ax: ax, st: 0, t: 0 }; };
    var solid2 = function (x, y) { var c = M[y * MW + x]; return c > 0 && c < 40; };
    // зона 1 — Корзина
    room(2, 2, 8, 8, 'files'); room(5, 9, 5, 12, 'winerr'); room(1, 13, 12, 22, 'files'); [[4, 16], [9, 16], [4, 19], [9, 19]].forEach(function (p) { wall(p[0], p[1], 'trash'); });
    room(13, 17, 17, 17, 'winerr'); room(18, 13, 24, 22, 'trash'); room(21, 10, 21, 12, 'code'); wall(20, 17, 'code'); wall(22, 17, 'code');
    // зона 2 — Серверные
    room(16, 2, 28, 9, 'rack'); for (var y = 4; y <= 7; y++) { wall(19, y, 'rack'); wall(23, y, 'rack'); wall(26, y, 'rack'); }
    room(29, 5, 33, 5, 'pipes'); room(34, 1, 42, 10, 'hazard'); wall(37, 4, 'pipes'); wall(39, 7, 'pipes'); wall(37, 7, 'hazard'); room(38, 11, 38, 15, 'pipes');
    // зона 3 — Архив памяти
    room(32, 16, 44, 24, 'paper'); [34, 36, 41, 43].forEach(function (x) { M[15 * MW + x] = WI.window; }); wall(36, 21, 'paperbad'); wall(40, 19, 'paperbad');
    room(45, 20, 45, 20, 'paper'); room(46, 14, 54, 22, 'tilegl'); wall(50, 18, 'tilegl');
    room(40, 25, 40, 28, 'paperbad'); room(41, 28, 47, 28, 'paperbad'); room(48, 25, 60, 33, 'paperbad'); wall(52, 28, 'window'); wall(56, 30, 'paper'); wall(52, 29, 'paper');
    room(27, 20, 31, 20, 'paperbad');
    // зона 4 — Павильон
    room(27, 21, 27, 24, 'truss'); room(14, 25, 30, 38, 'truss'); for (var q = 28; q <= 31; q++) wall(18, q, 'curtain'); for (q = 32; q <= 35; q++) wall(24, q, 'curtain'); wall(20, 34, 'truss'); wall(26, 28, 'truss'); wall(28, 35, 'truss');
    room(31, 32, 37, 32, 'curtain'); room(37, 33, 37, 35, 'core');
    // зона 5 — Ядро (арена босса)
    room(36, 36, 60, 46, 'core'); [[41, 39], [41, 43], [55, 39], [55, 43]].forEach(function (p) { wall(p[0], p[1], 'flesh'); });
    // зона 6 — Отстойник (за Архивом): кислотный зал с мостками, комната с синей картой, засады в стенах
    room(62, 29, 63, 29, 'sewer'); room(64, 20, 80, 38, 'sewer');
    for (var hy = 20; hy <= 38; hy++) for (var hx = 64; hx <= 80; hx++) if (hy !== 24 && hy !== 34 && hx !== 72 && !(hy >= 28 && hy <= 30 && hx <= 66) && !(hx === 80 && hy >= 35)) HZ[hy * MW + hx] = 1;   // мостки: y24, y34, x72, пятачок у входа и сход x80 к двери комнаты с синей картой
    [[68, 27], [76, 27], [68, 31], [76, 31], [70, 22], [74, 36]].forEach(function (p) { wall(p[0], p[1], 'pipes'); });
    room(77, 40, 82, 46, 'pipes'); for (var kx = 78; kx <= 81; kx++) HZ[43 * MW + kx] = 1;
    room(65, 41, 69, 44, 'hazard'); trap('keyb', [[66, 39], [67, 39], [68, 39], [66, 40], [67, 40], [68, 40]], [65, 41, 69, 44]);   // засада 1: откроется, когда возьмёшь синюю карту
    room(70, 15, 74, 18, 'pipes'); trap('keyb', [[71, 19], [72, 19], [73, 19]], [70, 15, 74, 18]);
    // засада в Павильоне — за жёлтой картой
    room(10, 34, 12, 38, 'curtain'); trap('keyy', [[13, 35], [13, 36], [13, 37]], [10, 34, 12, 38]);
    // засада в Серверных — у фотовспышки нет, у степлера
    room(43, 2, 46, 6, 'rack'); trap('stapler', [[42, 3], [42, 4]], [43, 2, 46, 6]);
    for (var i = 0; i < M.length; i++) if (M[i] === -1) M[i] = WI.files;
    door(15, 17); door(21, 11); door(31, 5); door(38, 13); door(45, 20); door(29, 20, 1); door(33, 32, 2); door(37, 35); door(61, 29); door(80, 39);
    TRAPS.forEach(function (T) { T.w.forEach(function (c) { M[c[1] * MW + c[0]] = WI.pipes; }); });   // засады замурованы до триггера
    // зоны: заливка от семян, двери — границы
    [[5, 5], [20, 3], [35, 20], [20, 30], [45, 40], [70, 24]].forEach(function (s, z) { var q2 = [s[1] * MW + s[0]]; Z[q2[0]] = z;
      for (var k = 0; k < q2.length; k++) { var c = q2[k], cx0 = c % MW, cy0 = (c / MW) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var nx = cx0 + d[0], ny = cy0 + d[1], n = ny * MW + nx; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) return; if (Z[n] >= 0) return; Z[n] = z; if (M[n] === 0) q2.push(n); }); } });
    var q3 = []; for (i = 0; i < M.length; i++) if (Z[i] >= 0 && M[i] === 0) q3.push(i);   // ничьи клетки (за дверями) — зона соседа
    for (var k5 = 0; k5 < q3.length; k5++) { var c5 = q3[k5], x5 = c5 % MW, y5 = (c5 / MW) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var nx = x5 + d[0], ny = y5 + d[1], n = ny * MW + nx; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || Z[n] >= 0) return; Z[n] = Z[c5]; if (M[n] === 0 || M[n] >= 40) q3.push(n); }); }
    TRAPS.forEach(function (T) { var c = T.c, zz = Z[T.w[0][1] * MW + T.w[0][0] + 1] >= 0 ? -1 : -1; for (var yy = c[1] - 1; yy <= c[3] + 1; yy++) for (var xx = c[0] - 1; xx <= c[2] + 1; xx++) { var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(function (d) { return Z[(yy + d[1]) * MW + xx + d[0]]; }).filter(function (v) { return v >= 0; }); if (Z[yy * MW + xx] < 0 && nb.length) zz = nb[0]; }
      T.w.forEach(function (w) { var best = -1; [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].forEach(function (d) { var v = Z[(w[1] + d[1]) * MW + w[0] + d[0]]; if (best < 0 && v >= 0 && M[(w[1] + d[1]) * MW + w[0] + d[0]] === 0) best = v; }); if (best >= 0) zz = best; });
      for (var y6 = c[1] - 1; y6 <= c[3] + 1; y6++) for (var x6 = c[0] - 1; x6 <= c[2] + 1; x6++) Z[y6 * MW + x6] = zz < 0 ? 0 : zz; T.w.forEach(function (w) { Z[w[1] * MW + w[0]] = zz < 0 ? 0 : zz; }); });   // засада — зона той комнаты, куда открывается
    for (i = 0; i < M.length; i++) if (Z[i] < 0) Z[i] = 0;
    DOOR[35 * MW + 37].boss = true;   // дверь в Ядро захлопнется за спиной
  }
  function things() {   // враги, предметы, декор
    var T = [], e = function (k, x, y, st) { T.push({ t: 'e', k: k, x: x + 0.5, y: y + 0.5, st: st }); }, p = function (k, x, y) { T.push({ t: 'p', k: k, x: x + 0.5, y: y + 0.5 }); }, d = function (k, x, y, block) { T.push({ t: 'd', k: k, x: x + 0.5, y: y + 0.5, block: block }); };
    // 1
    d('books', 7, 3); d('bag', 2, 7, 1); d('cone', 8, 8); d('deadplant', 11, 21); d('bag', 1, 22, 1); d('cone', 12, 13); d('books', 24, 13); d('bag', 18, 22, 1);
    e('pismi', 3, 20); e('pismi', 10, 14); e('pismi', 8, 21); e('bill', 21, 15); e('slime', 20, 21); e('pismi', 23, 21);
    p('flashgun', 21, 19); p('ammo', 19, 14); p('food', 2, 21); p('floppy', 1, 13); p('food', 12, 22);
    // 2
    d('cable', 22, 9); d('barrel', 16, 2, 1); d('barrel', 28, 9, 1); d('exit', 33, 5); d('barrel', 34, 10, 1); d('cable', 42, 1);
    e('bill', 17, 3); e('bill', 27, 8); e('cop', 25, 3); e('pismi', 21, 5); e('pismi', 21, 6); e('cop', 36, 3); e('cop', 41, 8); e('owl', 40, 2); e('bro', 40, 5);
    p('stapler', 35, 9); p('staples', 41, 1); p('medkit', 27, 2); p('battery', 16, 9); p('ammo', 24, 9); p('floppy', 42, 10);
    // 3
    d('chair', 36, 19); d('cabinet', 44, 16, 1); d('lamp', 33, 23); d('tv', 40, 17, 1); d('pc', 39, 17, 1); d('phone', 41, 18); d('mug', 38, 18); d('coffee', 35, 24); d('books', 32, 16);
    d('chair', 50, 26); d('cabinet', 48, 33, 1); d('cabinet', 60, 33, 1); d('pc', 55, 25, 1); d('lamp', 58, 26); d('photo', 47, 14);
    e('owl', 35, 18); e('owl', 42, 22); e('slime', 38, 23); e('cop', 43, 17); e('bill', 48, 16); e('bill', 52, 20); e('pismi', 50, 15); e('pismi', 51, 15); e('pismi', 53, 18);
    e('cop', 50, 27); e('cop', 58, 30); e('bro', 54, 31); e('slime', 49, 32); e('spark', 57, 26); e('spark', 58, 27);
    p('food', 59, 32); p('medkit', 60, 25); p('floppy', 54, 21); p('ammo', 46, 22); p('staples', 33, 24); p('battery', 54, 14);
    // 4
    d('spot', 16, 26, 1); d('spot', 29, 26, 1); d('spot', 15, 33, 1); d('cage', 22, 36, 1); d('cone', 27, 37); d('goo', 21, 27); d('barrel', 30, 38, 1); d('cable', 25, 30);
    e('pismi', 16, 30); e('pismi', 17, 31); e('pismi', 22, 29); e('pismi', 23, 30); e('pismi', 28, 33); e('pismi', 29, 34);
    e('bill', 20, 37); e('bill', 27, 31); e('owl', 22, 26); e('owl', 26, 36); e('cop', 15, 27); e('cop', 29, 29); e('bro', 17, 36); e('bro', 28, 27); e('slime', 21, 32);
    e('spark', 22, 35); e('wraith', 25, 33); e('cop', 16, 37);
    p('keyy', 15, 37); p('medkit', 30, 25); p('medkit', 14, 38); p('ammo', 19, 25); p('staples', 25, 38); p('battery', 23, 33); p('floppy', 14, 25);
    // засады (стоят в стенах до триггера — 'w' = ждёт)
    e('bill', 11, 35, 'w'); e('bill', 11, 37, 'w'); e('spark', 10, 36, 'w'); e('spark', 12, 34, 'w');
    e('cop', 44, 3, 'w'); e('cop', 45, 5, 'w'); e('owl', 44, 4, 'w');
    e('spark', 66, 42, 'w'); e('spark', 68, 42, 'w'); e('bro', 67, 43, 'w'); e('wraith', 65, 41, 'w'); e('bill', 69, 44, 'w');
    e('tank', 72, 16, 'w'); e('cop', 70, 17, 'w'); e('cop', 74, 17, 'w');
    // 6 — Отстойник
    d('barrel', 64, 28, 1); d('barrel', 64, 30, 1); d('cable', 72, 20); d('goo', 70, 26); d('goo', 75, 33); d('cage', 80, 20, 1); d('barrel', 78, 37, 1); d('spot', 77, 46, 1);
    e('slime', 69, 22); e('slime', 77, 36); e('cop', 72, 24); e('cop', 80, 34); e('wraith', 66, 35); e('wraith', 78, 22); e('owl', 72, 29); e('owl', 74, 30);
    e('spark', 72, 33); e('spark', 72, 35); e('tank', 80, 44); e('bill', 78, 41); e('bill', 81, 45);
    p('keyb', 82, 43); p('medkit', 72, 38); p('battery', 64, 24); p('staples', 80, 24); p('ammo', 64, 34); p('floppy', 73, 15); p('medkit', 77, 40); p('food', 63, 29);
    // 5
    d('goo', 40, 37); d('goo', 57, 45); d('goo', 48, 45); p('medkit', 37, 46); p('medkit', 60, 36); p('ammo', 60, 46); p('staples', 36, 37);
    // мелкие бонусы выше 100 (кофе +2 здоровья, значок +2 щита), усиленный щит и кристалл — у тайников
    p('coffee', 1, 20); p('coffee', 12, 21); p('badge', 18, 13); p('coffee', 26, 2); p('badge', 16, 8); p('coffee', 58, 31); p('badge', 46, 21); p('crystal', 53, 20); p('coffee', 29, 25); p('badge', 22, 32); p('cell', 15, 25); p('coffee', 71, 37); p('badge', 64, 29); p('coffee', 36, 45); p('badge', 59, 36);
    return T;
  }
  var PKS = { food: 'p_food', medkit: 'p_medkit', ammo: 'p_ammo', staples: 'p_staples', battery: 'p_battery', cell: 'p_battery', coffee: 'p_coffee', badge: 'p_badge', crystal: 'p_crystal', keyb: 'p_keyb', keyy: 'p_keyy', floppy: 'p_floppy', flashgun: 'p_flashgun', stapler: 'p_stapler' };   // оружие на полу — своя иконка без руки (build_art.py)

  // ------------------------------------------------------------------ игра
  function newGame() {
    build(); var T = things();
    G.p = { x: 5.5, y: 4.5, a: Math.PI / 2, hp: 100, ar: 0, wpn: 0, nx: null, low: 1, has: [1, 0, 0], ammo: [0, 0, 0], keys: [0, 0, 0], cd: 0, bob: 0, fire: 0, hurt: 0, face: 0, faceT: 0, grin: 0, dead: false };
    G.E = []; G.P = []; G.D = []; G.shots = []; G.fx = []; G.boss = null; G.zone = 0; G.zoneMsg = { t: 2.5, z: 0 }; G.msg = null; G.secrets = 0; G.kills = 0; G.total = 0; G.flow = null; G.flowT = 0; G.alert = 0;
    T.forEach(function (o) {
      if (o.t === 'e') { var et = ET[o.k]; G.E.push({ k: o.k, x: o.x, y: o.y, hp: et.hp, st: o.st === 'w' ? 'wait' : 'idle', t: 0, f: 0, ft: 0, cd: 1 + Math.random(), a: Math.random() * 6.28, flyT: Math.random() * 6 }); G.total++; }
      else if (o.t === 'p') G.P.push(o); else G.D.push(o);
    });
    G.secTotal = G.P.filter(function (o) { return o.k === 'floppy'; }).length; G.hzT = 0;
    G.mode = 'play'; G.t = 0; G.flash = 0; G.dmgFlash = 0; G.dlg = null; G.paused = false; G.fightT = 0; G.musP = null; G.bossOn = false; G.mus = null; G.oofT = -9; G.shake = 0;   /* «ЕЩЁ РАЗ»: без хвоста боевого трека и с живым боссом */
    dialog([{ who: 'b', f: 0, t: _L('ПРИВЕТ, ГЛЕБ! ЭТО МОЯ ПОСЛЕДНЯЯ ИГРА. Я ОСТАВИЛ ЕЁ ДЛЯ ТЕБЯ.') }, { who: 'b', f: 0, t: _L('ДОЙДИ ДО ЯДРА. ТАМ ТЕБЯ КОЕ-КТО ЖДЁТ. ЧЕСТНО-ЧЕСТНО.') }, { who: 'g', f: 1, t: _L('БАДДИ?.. ТЫ ЖЕ... ЛАДНО. ПОИГРАЕМ.') }]);
  }
  function dialog(L, cb) { G.dlg = { L: L, i: 0, t: 0, cb: cb }; music('dialog'); }
  function dlgNext() { var D = G.dlg; if (!D) return; var full = D.L[D.i].t.length; if (D.t * 45 < full) { D.t = 99; return; } D.i++; D.t = 0; snd('bhdMenu', 0.4); if (D.i >= D.L.length) { G.dlg = null; G.mus = null; if (D.cb) D.cb(); } }
  function say(s, t) { G.msg = { s: s, t: t || 2.2 }; }

  // ----- поле расстояний до Глеба (враги обходят стены)
  function flowUpdate() {
    var F = G.flow || (G.flow = new Int16Array(MW * MH)); F.fill(-1); var s = Math.floor(G.p.y) * MW + Math.floor(G.p.x), q = [s]; F[s] = 0;
    for (var i = 0; i < q.length; i++) { var c = q[i], x = c % MW, y = (c / MW) | 0, d = F[c]; if (d > 40) continue;
      for (var k = 0; k < 4; k++) { var nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0), n = ny * MW + nx; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || F[n] >= 0) continue; var m = M[n]; if (m > 0 && m < 40) continue; if (m >= 40 && DOOR[n].k && DOOR[n].o < 0.9) continue; F[n] = d + 1; q.push(n); } }
  }
  function los(x0, y0, x1, y1) { var dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy), n = Math.ceil(d / 0.2); for (var i = 1; i < n; i++) if (solid(x0 + dx * i / n, y0 + dy * i / n)) return false; return true; }
  function moveC(o, dx, dy, r) { var nx = o.x + dx; if (!solid(nx + Math.sign(dx) * r, o.y - r * 0.7) && !solid(nx + Math.sign(dx) * r, o.y + r * 0.7) && !blockD(nx, o.y, r, o)) o.x = nx; var ny = o.y + dy; if (!solid(o.x - r * 0.7, ny + Math.sign(dy) * r) && !solid(o.x + r * 0.7, ny + Math.sign(dy) * r) && !blockD(o.x, ny, r, o)) o.y = ny; }
  function blockD(x, y, r, self) { for (var i = 0; i < G.D.length; i++) { var d = G.D[i]; if (d.block && Math.abs(d.x - x) < r + 0.25 && Math.abs(d.y - y) < r + 0.25) return true; } if (self && self !== G.p && G.p && Math.hypot(G.p.x - x, G.p.y - y) < r + 0.25) return true; return false; }

  // ----- оружие: 0 фонарь-бластер (бесконечный), 1 фотовспышка (дробовик), 2 степлер (очередь)
  var WP = [{ n: 'lamp', rate: 0.32, ammo: -1 }, { n: 'flash', rate: 0.95, ammo: 1 }, { n: 'stap', rate: 0.095, ammo: 1 }];
  // смена оружия, как в старом Думе: старое уходит вниз за край, новое поднимается; пока рука внизу — не стреляет
  function setWpn(n) { var p = G.p; if (!p || p.dead) return; p.nx = n === p.wpn ? null : n; }
  function wpnTick(dt) {
    var p = G.p; if (p.nx != null && p.fire > 0) return;   /* кадр выстрела доигрывает */
    if (p.nx != null) { p.low = Math.min(1, p.low + dt / 0.16); if (p.low >= 1) { p.wpn = p.nx; p.nx = null; } }
    else if (p.low > 0) p.low = Math.max(0, p.low - dt / 0.2);
  }
  function fire() {
    var p = G.p, w = WP[p.wpn]; if (p.cd > 0 || p.nx != null || p.low > 0.25) return; if (w.ammo > 0 && p.ammo[p.wpn] <= 0) { var nx = p.has[2] && p.ammo[2] > 0 ? 2 : 0; if (nx !== p.wpn) setWpn(nx); else snd('bhdLocked', 0.3); return; }
    p.cd = w.rate; p.fire = p.wpn === 1 ? 0.5 : p.wpn === 2 ? 0.08 : 0.22; shotNoise(p.wpn === 0 ? 6 : 10);   /* шум выстрела: по проходам, закрытые двери и стены глушат; фонарик тише */
    if (w.ammo > 0) p.ammo[p.wpn]--;
    if (p.wpn === 0) { G.shots.push({ x: p.x + Math.cos(p.a) * 0.3, y: p.y + Math.sin(p.a) * 0.3, dx: Math.cos(p.a), dy: Math.sin(p.a), sp: 16, dmg: rd(8), own: 'p', c: 'lamp', life: 1.2 }); snd('bhdLamp', 0.55); }
    else if (p.wpn === 1) { G.flash = 0.25; snd('bhdFlash', 0.9); for (var k = 0; k < 7; k++) hitscan(p.a + (k - 3) * 0.045 + (Math.random() - 0.5) * 0.02, 13, 1); }
    else { snd('bhdStap', 0.45); hitscan(p.a + (Math.random() - 0.5) * 0.05, 7, 0); }
  }
  function hitscan(a, dmg, flash) {   // ближайший враг на луче до стены
    var p = G.p, dx = Math.cos(a), dy = Math.sin(a), wd = rayDist(p.x, p.y, dx, dy), best = null, bt = wd;
    allFoes().forEach(function (e) { if (e.st === 'dead') return; var ox = e.x - p.x, oy = e.y - p.y, t = ox * dx + oy * dy; if (t <= 0.1 || t >= bt) return; var pr = Math.abs(ox * dy - oy * dx), rad = e.boss ? 0.9 : 0.32 + (ET[e.k] ? ET[e.k].hgt * 0.1 : 0); if (pr < rad) { bt = t; best = e; } });
    if (best) { var dm = flash ? dmg * Math.max(0.35, 1.25 - bt / 9) : dmg; hurtE(best, rd(dm), p, 'p'); G.fx.push({ k: flash ? 'spark' : 'staple', x: p.x + dx * (bt - 0.2), y: p.y + dy * (bt - 0.2), t: 0.25 }); }
    else G.fx.push({ k: 'puff', x: p.x + dx * (wd - 0.08), y: p.y + dy * (wd - 0.08), t: 0.2 });
  }
  function rayDist(x, y, dx, dy) { for (var t = 0.05; t < 30; t += 0.05) if (solid(x + dx * t, y + dy * t)) return t; return 30; }
  function allFoes() { return G.boss ? G.E.concat([G.boss]) : G.E; }
  function rd(v) { return Math.max(1, Math.round(v * (3 + Math.floor(Math.random() * 6)) / 5.5)); }   // разброс урона как в Думе: x0.55..x1.45 (в среднем как было)
  function hurtE(e, d, src, atk) {   // src {x,y} — откуда удар (отбрасывание), atk — кто бил: 'p' или враг (драки между врагами)
    if (e.boss) return hurtBoss(e, d);
    if (e.st === 'dead') return; e.hp -= d;
    if (src) { var kdx = e.x - src.x, kdy = e.y - src.y, kl = Math.hypot(kdx, kdy) || 1, kv = d * 2.2 / Math.max(25, ET[e.k].hp); e.kx = (e.kx || 0) + kdx / kl * kv; e.ky = (e.ky || 0) + kdy / kl * kv; }   /* отбрасывание: тяжёлых меньше */
    if (atk === 'p') e.tgt = null; else if (atk && atk !== e && atk.st !== 'dead' && atk.k !== e.k && e.st !== 'wait') e.tgt = atk;   /* задел чужой — враги дерутся (свой вид своих не трогает) */
    if (e.st === 'idle' || e.st === 'wait') { e.st = 'chase'; snd('bhdEnSee_' + e.k, 0.6); wake(e); }
    if (e.hp <= 0) { e.st = 'dead'; e.t = 0; e.f = 6; G.kills++; if (atk === 'p' || !atk) G.p.grin = 0.6; snd('bhdEnDie_' + e.k, 0.8); if (ET[e.k].boom && !e.blown) { e.blown = 1; var ex = e.x, ey = e.y; setTimeout(function () { if (G.on && G.p) boom(ex, ey, ET[e.k].boom, ET[e.k].dmg, e); }, 90); } return; }
    if (Math.random() < ET[e.k].pain) { e.st = 'pain'; e.t = 0.28; snd('bhdEnPain', 0.5); }
  }
  function shotNoise(R) {   // кто слышит выстрел: волна по свободным клеткам (закрытая дверь = стена), до R клеток пути
    var p = G.p, H = G.hear || (G.hear = new Int16Array(MW * MH)); H.fill(-1); var s0 = Math.floor(p.y) * MW + Math.floor(p.x), q = [s0]; H[s0] = 0;
    for (var i = 0; i < q.length; i++) { var c = q[i], x = c % MW, y = (c / MW) | 0; if (H[c] >= R) continue;
      for (var k = 0; k < 4; k++) { var nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0), n = ny * MW + nx; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || H[n] >= 0 || solid(nx + 0.5, ny + 0.5)) continue; H[n] = H[c] + 1; q.push(n); } }
    G.E.forEach(function (e) { if (e.st !== 'idle') return; if (H[Math.floor(e.y) * MW + Math.floor(e.x)] >= 0) { e.st = 'chase'; e.cd = 0.3 + Math.random() * 0.6; snd('bhdEnSee_' + e.k, 0.5); } }); }
  function wake(e0) {   // увидел один — поднимает соседей в той же зоне
    var z0 = Z[Math.floor(e0.y) * MW + Math.floor(e0.x)]; G.E.forEach(function (e) { if (e.st !== 'idle') return; if (Math.hypot(e.x - e0.x, e.y - e0.y) < 7 && Z[Math.floor(e.y) * MW + Math.floor(e.x)] === z0 && los(e.x, e.y, e0.x, e0.y)) {   /* только те, кто видит поднявшего тревогу */ e.st = 'chase'; e.cd = 0.4 + Math.random(); } }); }
  function sepE(dt) {   // расталкивание: радиус по росту, двигаем через moveC (в стены не выпихивает)
    var A = G.E, k = Math.min(1, dt * 14); A.forEach(function (e) { if (!(e.kx || e.ky)) return; moveC(e, e.kx * dt, e.ky * dt, 0.18); var kf = Math.max(0, 1 - dt * 7); e.kx *= kf; e.ky *= kf; if (Math.abs(e.kx) + Math.abs(e.ky) < 0.05) e.kx = e.ky = 0; });   /* отбрасывание врагов */
    for (var i = 0; i < A.length; i++) { var a = A[i]; if (a.st === 'dead' || a.st === 'wait') continue; var ra = 0.22 + ET[a.k].hgt * 0.12;
      for (var j = i + 1; j < A.length; j++) { var b = A[j]; if (b.st === 'dead' || b.st === 'wait') continue; var rb = 0.22 + ET[b.k].hgt * 0.12, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), rr = ra + rb; if (d >= rr) continue;
        if (d < 1e-4) { var r0 = Math.random() * 6.28; dx = Math.cos(r0); dy = Math.sin(r0); d = 0; } else { dx /= d; dy /= d; } var ps = (rr - Math.min(d, rr)) * 0.5 * k;
        moveC(a, -dx * ps, -dy * ps, 0.18); moveC(b, dx * ps, dy * ps, 0.18); } } }
  function hurtP(d, from) {
    var p = G.p; if (p.dead || G.god) return; var a = Math.min(p.ar, Math.round(d * (p.arT === 2 ? 0.5 : 0.34))); p.ar -= a; if (p.ar <= 0) p.arT = 0; p.hp -= d - a; p.hurt = 0.35; snd('bhdHurt', 0.7);   /* щит: обычный гасит треть, усиленный половину */
    G.dmgFlash = Math.min(0.6, Math.max(G.dmgFlash, 0.08 + (d - a) * 0.013)); if (d - a >= 20) p.ouch = 0.8;   /* сильный удар — лицо «ой!» */   /* чем больнее, тем краснее */
    if (from && from.x != null) { var kdx = p.x - from.x, kdy = p.y - from.y, kl = Math.hypot(kdx, kdy) || 1, kv = Math.min(4, d * 0.11); p.kx = (p.kx || 0) + kdx / kl * kv; p.ky = (p.ky || 0) + kdy / kl * kv; }   /* отбрасывание */
    if (from) { var ang = Math.atan2(from.y - p.y, from.x - p.x) - p.a; ang = Math.atan2(Math.sin(ang), Math.cos(ang)); p.face = ang > 0.4 ? 2 : ang < -0.4 ? 1 : 0; p.faceT = 0.6; }
    if (p.hp <= 0) { p.hp = 0; p.dead = true; G.mode = 'die'; G.t = 0; snd('bhdDie', 0.9); music(''); }
  }

  // ----- босс: фаза 1 — заражённый Бадди, фаза 2 — оболочка Глеба
  function bossStart() {
    var D = DOOR[35 * MW + 37]; D.st = -1; D.lock = true; G.bossOn = true;
    dialog([{ who: 'b', f: 2, t: _L('ГЛЕБ... Я... ЗАРАЖЁН. ОН ВНУТРИ МЕНЯ.') }, { who: 'b', f: 1, t: _L('СТРЕЛЯЙ. ПОЖАЛУЙСТА. ПОКА Я ЕЩЁ Я.') }], function () {
      G.boss = { boss: 1, ph: 1, x: 52.5, y: 41.5, hp: 900, max: 900, st: 'idle', t: 1.2, f: 0, cd: 1.5, a: 0, sum: 0 }; snd('bhdBossRoar', 1); music('boss'); });
  }
  function hurtBoss(b, d) {
    if (b.st === 'burst' || b.st === 'rise' || b.st === 'die') return; b.hp -= d; b.hit = 0.1;
    if (b.hp <= 0) { if (b.ph === 1) { b.st = 'burst'; b.t = 0; snd('bhdBossBurst', 1); G.E.forEach(function (e) { if (e.st !== 'dead') { e.hp = 0; e.st = 'dead'; e.f = 6; e.t = 0; } }); }
      else { b.st = 'die'; b.t = 0; snd('bhdShellScream', 1); music(''); } }
  }
  function bossTick(dt) {
    var b = G.boss, p = G.p; if (!b) return; b.t -= dt; b.hit = Math.max(0, (b.hit || 0) - dt); var dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy);
    if (b.ph === 1) {
      if (b.st === 'burst') { b.t2 = (b.t2 || 0) + dt; b.f = b.t2 < 0.7 ? 9 : b.t2 < 1.6 ? 10 : 11; G.shake = 0.3;
        if (b.t2 > 3.2 && !b.next) { b.next = 1; dialog([{ who: 'g', f: 2, t: _L('ЭТО... Я?') }, { who: 's', f: 0, t: _L('ПРИВЕТ, ГЛЕБ.') }, { who: 's', f: 1, t: _L('ЭТО ЖЕ Я. НЕ СТРЕЛЯЙ.') }, { who: 'g', f: 3, t: _L('ТЫ НЕ Я.') }, { who: 's', f: 2, t: _L('ПОКА ЧТО.') }, { who: 's', f: 3, t: _L('ЗНАЧИТ, ПО-ПЛОХОМУ.') }], function () {
          G.boss = { boss: 1, ph: 2, x: b.x, y: b.y, hp: 650, max: 650, st: 'rise', t: 1.0, f: 9, cd: 1.0, shell: 1 }; G.D.push({ k: 'shellcorpse', x: b.x + 0.01, y: b.y, spr: 'b_bud11' }); snd('bhdShellVoice1', 1); music('boss'); }); }
        return; }
      if (b.st === 'idle') { b.f = Math.floor(G.t * 3) % 2; if (b.t <= 0) b.st = 'walk'; }
      if (b.st !== 'walk') b.a = Math.atan2(dy, dx);
      if (b.st === 'walk') { b.a = Math.atan2(dy, dx) + Math.sin(G.t * 0.7) * 0.9; b.f = 1 + Math.floor(G.t * 4) % 2; if (d > 3) moveC(b, Math.cos(b.a) * 1.2 * dt, Math.sin(b.a) * 1.2 * dt, 0.8);   /* идёт дугой — видно бок */ b.cd -= dt;
        if (b.cd <= 0) { var r = Math.random(), hpF = b.hp / b.max; b.st = r < 0.42 ? 'orb' : r < 0.72 ? 'slam' : (G.E.filter(function (e) { return e.st !== 'dead'; }).length < 5 ? 'summon' : 'orb'); b.t = b.st === 'orb' ? 1.1 : b.st === 'slam' ? 1.3 : 1.5; b.done = 0; b.cd = 1.1 + hpF * 1.4; } }
      if (b.st === 'orb') { b.f = b.t > 0.6 ? 4 : 6; if (!b.done && b.t < 0.6) { b.done = 1; var a0 = Math.atan2(dy, dx); for (var k = -2; k <= 2; k++) G.shots.push({ x: b.x, y: b.y, dx: Math.cos(a0 + k * 0.16), dy: Math.sin(a0 + k * 0.16), sp: 6.5, dmg: 12, own: 'e', c: 'orb', life: 4 }); snd('bhdBossOrb', 0.9); } if (b.t <= 0) b.st = 'walk'; }
      if (b.st === 'slam') { b.f = b.t > 0.7 ? 4 : 5; if (!b.done && b.t < 0.7) { b.done = 1; G.shake = 0.4; snd('bhdBossSlam', 1); for (var k2 = 0; k2 < 14; k2++) { var a1 = k2 / 14 * Math.PI * 2; G.shots.push({ x: b.x, y: b.y, dx: Math.cos(a1), dy: Math.sin(a1), sp: 4.2, dmg: 14, own: 'e', c: 'wave', life: 4 }); } } if (b.t <= 0) b.st = 'walk'; }
      if (b.st === 'summon') { b.f = 7; if (!b.done && b.t < 0.9) { b.done = 1; snd('bhdBossSummon', 0.9); [['pismi', -2, 0], ['bill', 2, 0], ['pismi', 0, 2]].forEach(function (s) { var x = b.x + s[1], y = b.y + s[2]; if (!solid(x, y)) { G.E.push({ k: s[0], x: x, y: y, hp: ET[s[0]].hp, st: 'chase', t: 0, f: 0, ft: 0, cd: 1, a: 0, flyT: 0 }); G.fx.push({ k: 'gate', x: x, y: y, t: 0.6 }); } }); } if (b.t <= 0) b.st = 'walk'; }
      if (b.hit > 0 && b.st === 'walk') b.f = 8;
      if (d < 1.4) { b.cd2 = (b.cd2 || 0) - dt; if (b.cd2 <= 0) { b.cd2 = 1; hurtP(rd(18), b); } }
      return;
    }
    // фаза 2 — оболочка: быстрее, прыгает по арене, говорит голосом Глеба
    if (b.st === 'die') { b.t2 = (b.t2 || 0) + dt; b.f = b.t2 < 0.8 ? 8 : b.t2 < 1.6 ? 9 : b.t2 < 2.6 ? 10 : 11; if (b.t2 > 3.6 && !b.won) { b.won = 1; G.mode = 'win'; G.t = 0; G.sel = 0; mdown = false; music('win'); if (document.pointerLockElement === cv) try { document.exitPointerLock(); } catch (e) {} } return; }
    if (b.st === 'rise') { b.f = b.t > 0.5 ? 9 : 3; if (b.t <= 0) { b.st = 'run'; b.t = 0; } return; }
    b.cd -= dt; b.vT = (b.vT || 6) - dt; if (b.vT <= 0) { b.vT = 7 + Math.random() * 4; var v = [_L('ЭТО ЖЕ Я'), _L('НЕ СТРЕЛЯЙ'), _L('НАСТЯ ЖДЁТ'), _L('МЫ ОДНО И ТО ЖЕ')][Math.floor(Math.random() * 4)]; say('« ' + v + ' »', 2); snd('bhdShellVoice' + (1 + Math.floor(Math.random() * 3)), 0.9); }
    if (b.st === 'run' || b.st === 'leap') b.a = b.st === 'leap' ? Math.atan2(b.ty - b.sy, b.tx - b.sx) : Math.atan2(dy, dx) + Math.sin(G.t * 1.3) * 1.2;
    if (b.st === 'run') { b.f = Math.floor(G.t * 7) % 3; var sp = 3.4; if (d > 1.0) moveC(b, Math.cos(b.a) * sp * dt, Math.sin(b.a) * sp * dt, 0.45); if (d < 1.2) { b.st = 'reach'; b.t = 0.45; b.done = 0; }
      if (b.cd <= 0) { b.cd = 1.4 + b.hp / b.max * 1.6; var r2 = Math.random(); if (r2 < 0.45) { b.st = 'leap'; b.t = 0.9; b.sx = b.x; b.sy = b.y; var a2 = Math.random() * 6.28, tx = p.x + Math.cos(a2) * 3, ty = p.y + Math.sin(a2) * 3; if (solid(tx, ty)) { tx = p.x; ty = p.y; } b.tx = tx; b.ty = ty; snd('bhdShellLeap', 0.9); } else if (r2 < 0.75) { b.st = 'scream'; b.t = 1.0; b.done = 0; snd('bhdShellScream', 0.9); } } }
    else if (b.st === 'leap') { var k3 = 1 - b.t / 0.9; b.x = b.sx + (b.tx - b.sx) * k3; b.y = b.sy + (b.ty - b.sy) * k3; b.z = Math.sin(k3 * Math.PI) * 0.6; b.f = 4; if (b.t <= 0) { b.z = 0; b.st = 'run'; G.shake = 0.25; if (Math.hypot(p.x - b.x, p.y - b.y) < 1.3) hurtP(rd(20), b); } }
    else if (b.st === 'scream') { b.f = b.t > 0.5 ? 6 : 8; if (!b.done && b.t < 0.6) { b.done = 1; var a3 = Math.atan2(dy, dx); for (var k4 = -3; k4 <= 3; k4++) G.shots.push({ x: b.x, y: b.y, dx: Math.cos(a3 + k4 * 0.12), dy: Math.sin(a3 + k4 * 0.12), sp: 8, dmg: 9, own: 'e', c: 'scream', life: 3 }); } if (b.t <= 0) b.st = 'run'; }
    else if (b.st === 'reach') { b.f = 7; if (!b.done && b.t < 0.2) { b.done = 1; if (d < 1.6) hurtP(rd(16), b); } if (b.t <= 0) { b.st = 'run'; b.cd = Math.max(b.cd, 0.6); } }
    if (b.hit > 0 && b.st === 'run') b.f = 5;
  }

  // ----- кадр игры
  function tick(dt) {
    var p = G.p; G.t += dt; G.flash = Math.max(0, G.flash - dt); G.dmgFlash = Math.max(0, G.dmgFlash - dt); G.shake = Math.max(0, (G.shake || 0) - dt); G.alert = Math.max(0, G.alert - dt);
    if (G.msg) { G.msg.t -= dt; if (G.msg.t <= 0) G.msg = null; } if (G.zoneMsg) { G.zoneMsg.t -= dt; if (G.zoneMsg.t <= 0) G.zoneMsg = null; }
    if (G.dlg) { G.dlg.t += dt; return; }
    // ход
    var run = keys.ShiftLeft || keys.ShiftRight, sp = (run ? 4.6 : 2.9) * dt, fx = Math.cos(p.a), fy = Math.sin(p.a), mx = 0, my = 0;
    if (keys.KeyW || keys.ArrowUp) { mx += fx; my += fy; } if (keys.KeyS || keys.ArrowDown) { mx -= fx; my -= fy; } if (keys.KeyA) { mx += fy; my -= fx; } if (keys.KeyD) { mx -= fy; my += fx; }
    var ml = Math.hypot(mx, my), px0 = p.x, py0 = p.y; if (ml > 0) { moveC(p, mx / ml * sp, my / ml * sp, 0.26); p.bob += dt * (run ? 11 : 8); } p.vx = (p.x - px0) / Math.max(dt, 0.001); p.vy = (p.y - py0) / Math.max(dt, 0.001);
    if (p.kx || p.ky) { moveC(p, p.kx * dt, p.ky * dt, 0.26); var kf = Math.max(0, 1 - dt * 6); p.kx *= kf; p.ky *= kf; if (Math.abs(p.kx) + Math.abs(p.ky) < 0.05) p.kx = p.ky = 0; }
    if (HZ[Math.floor(p.y) * MW + Math.floor(p.x)]) { G.hzT -= dt; if (G.hzT <= 0) { G.hzT = 0.8; var ar0 = p.ar, at0 = p.arT; p.ar = 0; hurtP(4); p.ar = ar0; p.arT = at0; snd('bhdAcid', 0.55); } } else G.hzT = 0;   // кислота: 5 в секунду (как жижа в Думе), щит не спасает
    if (keys.ArrowLeft) p.a -= 2.6 * dt; if (keys.ArrowRight) p.a += 2.6 * dt; p.a += mouseDX * 0.0028; mouseDX = 0;
    p.cd = Math.max(0, p.cd - dt); p.fire = Math.max(0, p.fire - dt); p.hurt = Math.max(0, p.hurt - dt); p.faceT = Math.max(0, p.faceT - dt); p.grin = Math.max(0, p.grin - dt); p.ouch = Math.max(0, (p.ouch || 0) - dt); wpnTick(dt);
    p.ramp = (mdown || keys.ControlLeft || keys.ControlRight) && !p.dead ? (p.ramp || 0) + dt : 0;   /* долго жмёт огонь — ярость */
    if (mdown || keys.ControlLeft || keys.ControlRight) fire();
    // зона и музыка
    var z = Z[Math.floor(p.y) * MW + Math.floor(p.x)]; if (z !== G.zone && M[Math.floor(p.y) * MW + Math.floor(p.x)] === 0) { G.zone = z; G.zoneMsg = { t: 2.5, z: z }; if (z === 4 && !G.bossOn) bossStart(); }
    // музыка: бой — пока рядом есть живой враг, который знает о Глебе (по пути, а не сквозь стены); после боя ещё 4 с держим, потом спокойная
    var near = G.E.some(function (e) { if (e.st === 'idle' || e.st === 'dead') return false; var fd = G.flow ? G.flow[Math.floor(e.y) * MW + Math.floor(e.x)] : -1; return fd >= 0 ? fd < 14 : Math.hypot(e.x - p.x, e.y - p.y) < 10; });
    G.fightT = near ? 4 : Math.max(0, (G.fightT || 0) - dt);
    if (!G.boss && !G.bossOn && !G.dlg) music(G.fightT > 0 ? 'fight' : 'calm');
    // двери
    for (var k in DOOR) { var D = DOOR[k]; if (D.st > 0) { D.o = Math.min(1, D.o + dt * 1.6); if (D.o >= 1) { D.t += dt; if (D.t > 4 && Math.hypot(p.x - D.x - 0.5, p.y - D.y - 0.5) > 1.2 && !G.E.some(function (e) { return e.st !== 'dead' && Math.floor(e.x) === D.x && Math.floor(e.y) === D.y; })) { D.st = -1; snd('bhdDoor', 0.4); } } }
      else if (D.st < 0) { D.o = Math.max(0, D.o - dt * 1.6); if (D.o <= 0) { D.st = 0; D.t = 0; } if (Math.floor(p.x) === D.x && Math.floor(p.y) === D.y && !D.lock) D.st = 1; } }
    if (G.bossOn && Math.floor(p.y) <= 35 && p.y < 36.2) { /* дверь Ядра заперта — назад нельзя */ }
    // поле
    G.flowT -= dt; if (G.flowT <= 0) { G.flowT = 0.35; flowUpdate(); }
    // враги
    G.E.forEach(function (e) { enemyTick(e, dt); });
    sepE(dt);   /* враги расталкивают друг друга: не стоят друг в друге и не бьют пачкой из одной точки */
    bossTick(dt);
    // снаряды
    for (var i = G.shots.length - 1; i >= 0; i--) { var s = G.shots[i]; s.life -= dt; var st = s.sp * dt, hit = false;
      s.x += s.dx * st; s.y += s.dy * st; if (solid(s.x, s.y) || s.life <= 0) { if (s.boom) boom(s.x - s.dx * 0.3, s.y - s.dy * 0.3, s.boom, s.dmg, null, s.own === 'p' ? 'p' : s.src); else G.fx.push({ k: 'puff', x: s.x - s.dx * 0.1, y: s.y - s.dy * 0.1, t: 0.2 }); G.shots.splice(i, 1); continue; }
      if (s.own === 'p') { var foes = allFoes(); for (var j = 0; j < foes.length; j++) { var e = foes[j]; if (e.st === 'dead') continue; if (Math.hypot(e.x - s.x, e.y - s.y) < (e.boss ? 0.9 : 0.38)) { hurtE(e, s.dmg, { x: s.x - s.dx, y: s.y - s.dy }, 'p'); hit = true; break; } } }
      else if (Math.hypot(p.x - s.x, p.y - s.y) < 0.35) { if (s.boom) boom(s.x, s.y, s.boom, s.dmg, null, s.src); else hurtP(s.dmg, { x: s.x - s.dx, y: s.y - s.dy }); hit = true; }
      else { for (var j2 = 0; j2 < G.E.length; j2++) { var e2 = G.E[j2]; if (e2 === s.src || e2.st === 'dead' || e2.st === 'wait' || (s.src && e2.k === s.src.k)) continue; if (Math.hypot(e2.x - s.x, e2.y - s.y) < 0.38) { if (s.boom) boom(s.x, s.y, s.boom, s.dmg, null, s.src); else hurtE(e2, s.dmg, { x: s.x - s.dx, y: s.y - s.dy }, s.src); hit = true; break; } } }   /* шальной снаряд задевает чужих */
      if (hit) { G.fx.push({ k: 'spark', x: s.x, y: s.y, t: 0.2 }); G.shots.splice(i, 1); } }
    for (i = G.fx.length - 1; i >= 0; i--) { G.fx[i].t -= dt; if (G.fx[i].t <= 0) G.fx.splice(i, 1); }
    // предметы
    for (i = G.P.length - 1; i >= 0; i--) { var o = G.P[i]; if (Math.hypot(o.x - p.x, o.y - p.y) > 0.55) continue; if (pick(o)) G.P.splice(i, 1); }
  }
  function trapFire(id) {   // засада: стена уезжает, ждущие враги — в бой
    TRAPS.forEach(function (T) { if (T.done || T.id !== id) return; T.done = true; T.w.forEach(function (c) { M[c[1] * MW + c[0]] = 0; });
      G.E.forEach(function (e) { if (e.st === 'wait' && e.x >= T.c[0] - 0.5 && e.x <= T.c[2] + 1.5 && e.y >= T.c[1] - 0.5 && e.y <= T.c[3] + 1.5) { e.st = 'chase'; e.cd = 0.6 + Math.random() * 0.8; } });
      G.shake = 0.35; snd('bhdDoor', 0.9); snd('bhdTrap', 0.9); });
    G.flowT = 0; }
  function boom(x, y, r, dmg, own, atk) {   // взрыв: по Глебу и по всем врагам рядом (ЗАМЫКАНИЯ рвутся цепочкой)
    G.fx.push({ k: 'boom', x: x, y: y, t: 0.45, r: r }); G.shake = Math.max(G.shake || 0, 0.3); snd('bhdBoom', 0.9);
    var p = G.p, dp = Math.hypot(p.x - x, p.y - y); if (dp < r && los(x, y, p.x, p.y)) hurtP(Math.round(dmg * (1 - dp / r * 0.6)), { x: x, y: y });
    G.E.forEach(function (e) { if (e.st === 'dead' || e.st === 'wait' || e === own) return; var de = Math.hypot(e.x - x, e.y - y); if (de < r) hurtE(e, dmg * (1 - de / r * 0.6), { x: x, y: y }, atk || own); }); }
  function pick(o) {
    var p = G.p, k = o.k; setTimeout(function () { trapFire(k); }, 0);
    if (k === 'medkit') { if (p.hp >= 100) return false; p.hp = Math.min(100, p.hp + 25); say(_L('АПТЕЧКА +25')); snd('bhdHealth', 0.7); }
    else if (k === 'food') { if (p.hp >= 100) return false; p.hp = Math.min(100, p.hp + 10); say(_L('КОНСЕРВЫ +10')); snd('bhdHealth', 0.6); }
    else if (k === 'battery') { if (p.ar >= 100) return false; p.ar = Math.min(100, p.ar + 25); if (!p.arT) p.arT = 1; say(_L('ЗАРЯД ЩИТА +25')); snd('bhdPickup', 0.7); }
    else if (k === 'cell') { if (p.ar >= 200) return false; p.ar = 200; p.arT = 2; say(_L('УСИЛЕННЫЙ ЩИТ!')); snd('bhdPower', 0.9); }   /* как синяя броня: 200, гасит половину */
    else if (k === 'coffee') { if (p.hp >= 200) return false; p.hp = Math.min(200, p.hp + 2); say(ART && ART.p_hbonus ? _L('ЭНЕРГЕТИК +2') : _L('КОФЕ +2')); snd('bhdBonus', 0.5); }   /* мелкие бонусы — выше 100 */
    else if (k === 'badge') { if (p.ar >= 200) return false; p.ar = Math.min(200, p.ar + 2); if (!p.arT) p.arT = 1; say(ART && ART.p_abonus ? _L('ПРЕДОХРАНИТЕЛЬ +2 ЩИТА') : _L('ЗНАЧОК +2 ЩИТА')); snd('bhdBonus', 0.5); }
    else if (k === 'crystal') { if (p.hp >= 200) return false; p.hp = Math.min(200, p.hp + 100); p.grin = 1; say(_L('КРИСТАЛЛ ДУШИ +100!')); snd('bhdPower', 0.9); }
    else if (k === 'ammo') { p.ammo[1] += 8; say(_L('ЛАМПЫ-ВСПЫШКИ +8')); snd('bhdPickup', 0.7); }
    else if (k === 'staples') { p.ammo[2] += 50; say(_L('СКОБЫ +50')); snd('bhdPickup', 0.7); }
    else if (k === 'flashgun') { p.has[1] = 1; p.ammo[1] += 10; setWpn(1); p.grin = 1; say(_L('ФОТОВСПЫШКА! (2)')); snd('bhdWeapon', 0.9); }
    else if (k === 'stapler') { p.has[2] = 1; p.ammo[2] += 60; setWpn(2); p.grin = 1; say(_L('СТЕПЛЕР! (3)')); snd('bhdWeapon', 0.9); }
    else if (k === 'keyb') { p.keys[0] = 1; say(_L('СИНЯЯ КАРТА')); snd('bhdKey', 0.8); }
    else if (k === 'keyy') { p.keys[1] = 1; say(_L('ЖЁЛТАЯ КАРТА')); snd('bhdKey', 0.8); }
    else if (k === 'floppy') { G.secrets++; say(_L('ДИСКЕТА: ') + G.secrets + _L(' ИЗ ') + G.secTotal); snd('bhdSecret', 0.8); }
    return true;
  }
  function use() {
    var p = G.p, tx = Math.floor(p.x + Math.cos(p.a) * 1.0), ty = Math.floor(p.y + Math.sin(p.a) * 1.0), D = DOOR[ty * MW + tx];
    if (!D) { if (G.t - (G.oofT || -9) > 0.45 && [0.5, 0.8, 1.0].some(function (r) { return solid(p.x + Math.cos(p.a) * r, p.y + Math.sin(p.a) * r); })) { G.oofT = G.t; snd('bhdOof', 0.7); } return; }   /* упёрся в стену — «уф» */
    if (D.lock) { say(_L('ЗАПЕРТО')); snd('bhdLocked', 0.6); return; }
    if (D.k === 1 && !p.keys[0]) { say(_L('НУЖНА СИНЯЯ КАРТА')); snd('bhdLocked', 0.6); return; }
    if (D.k === 2 && !p.keys[1]) { say(_L('НУЖНА ЖЁЛТАЯ КАРТА')); snd('bhdLocked', 0.6); return; }
    if (D.st <= 0 && D.o < 1) { D.st = 1; D.t = 0; snd('bhdDoor', 0.6); }
  }
  function enemyTick(e, dt) {
    var et = ET[e.k], p = G.p; if (e.tgt && (e.tgt.st === 'dead' || G.boss)) e.tgt = null; var T = e.tgt || p, dx = T.x - e.x, dy = T.y - e.y, d = Math.hypot(dx, dy);   /* T — цель: Глеб или враг, который задел */
    if (e.st === 'dead') { e.t += dt; e.f = e.t < 0.35 ? 6 : 7; return; }
    if (e.st === 'wait') { e.f = 0; return; }
    e.flyT += dt;
    if (e.st === 'idle') { e.f = 0; 
      if (d < 13 && los(e.x, e.y, p.x, p.y)) {   /* видит; на выстрел будит shotNoise() */ e.st = 'chase'; snd('bhdEnSee_' + e.k, 0.6); wake(e); } return; }
    if (et.boom && et.melee && d < et.rng && e.st !== 'pain') { e.hp = 0; e.st = 'dead'; e.t = 0; e.f = 6; G.kills++; e.blown = 1; boom(e.x, e.y, et.boom, et.dmg, e); return; }   // ЗАМЫКАНИЕ добежало
    if (et.blink) { e.bl = (e.bl == null ? 2 + Math.random() * 2 : e.bl) - dt; if (e.bl <= 0 && e.st === 'chase') { e.bl = 3 + Math.random() * 2.5; for (var tr = 0; tr < 12; tr++) { var ba = Math.random() * 6.28, bd = 2.6 + Math.random() * 2.4, nx = p.x + Math.cos(ba) * bd, ny = p.y + Math.sin(ba) * bd; if (!solid(nx, ny) && !HZ[Math.floor(ny) * MW + Math.floor(nx)] && los(nx, ny, p.x, p.y)) { G.fx.push({ k: 'gate', x: e.x, y: e.y, t: 0.5 }); e.x = nx; e.y = ny; G.fx.push({ k: 'gate', x: nx, y: ny, t: 0.5 }); snd('bhdBlink', 0.6); e.cd = Math.min(e.cd, 0.5); break; } } } }
    if (e.st === 'chase' && !G.boss && T === p) { if (d < 13 && los(e.x, e.y, p.x, p.y)) e.lost = 0; else { e.lost = (e.lost || 0) + dt; var fl = G.flow ? G.flow[Math.floor(e.y) * MW + Math.floor(e.x)] : -1;   /* потерял Глеба надолго и далеко — успокаивается на месте */
        if (e.lost > 7 && (fl < 0 || fl > 16)) { e.st = 'idle'; e.lost = 0; e.f = 0; return; } } }
    if (e.st === 'pain') { e.f = 5; e.t -= dt; if (e.t <= 0) e.st = 'chase'; return; }
    if (e.st === 'atk') { e.t -= dt; e.f = e.t > 0.25 ? 3 : 4;
      e.a = Math.atan2(dy, dx);
      var shoot = function (spr) { var lead = et.ssp ? d / et.ssp * 0.6 : 0, tx2 = T.x + (T === p ? p.vx || 0 : 0) * lead, ty2 = T.y + (T === p ? p.vy || 0 : 0) * lead, a0 = Math.atan2(ty2 - e.y, tx2 - e.x); for (var q = 0; q < (et.spread || 1); q++) { var a = a0 + (q - ((et.spread || 1) - 1) / 2) * (spr || 0.14) + (Math.random() - 0.5) * 0.06; G.shots.push({ x: e.x, y: e.y, dx: Math.cos(a), dy: Math.sin(a), sp: et.ssp || 9, dmg: rd(et.dmg), own: 'e', src: e, c: et.shot, life: 3.5, boom: et.shot === 'rocket' ? et.boom : 0 }); } };
      if (!e.done && e.t < 0.25) { e.done = 1; if (et.melee) { if (d < et.rng + 0.35) { if (T === p) hurtP(rd(et.dmg), e); else hurtE(T, rd(et.dmg), e, e); } } else { shoot(); e.left = (et.burst || 1) - 1; e.bt = 0.16; } snd('bhdEnAtk_' + e.k, 0.6); }
      if (e.left > 0) { e.bt -= dt; if (e.bt <= 0) { e.left--; e.bt = 0.16; shoot(); snd('bhdEnAtk_' + e.k, 0.4); } }
      if (e.t <= 0 && !(e.left > 0)) { e.st = 'chase'; e.cd = et.melee ? 0.6 : 1.1 + Math.random() * 1.0; } return; }
    // погоня
    e.cd -= dt; var see = d < 14 && los(e.x, e.y, T.x, T.y); if (T !== p && !see) { e.tgt = null; return; }
    if (e.cd <= 0 && see && d < et.rng) { if (!et.melee && Math.random() > Math.max(0.3, 1.15 - d / et.rng)) e.cd = 0.3 + Math.random() * 0.4;   /* чем дальше, тем реже решается выстрелить */
      else { e.st = 'atk'; e.t = 0.55; e.done = 0; return; } }
    var keep = !et.melee && see && d < 4.5;   // стрелки держат дистанцию
    var tx = T.x, ty = T.y;
    if (!see && G.flow) { var cx0 = Math.floor(e.x), cy0 = Math.floor(e.y), best = G.flow[cy0 * MW + cx0], bx = cx0, by = cy0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (s) { var n = (cy0 + s[1]) * MW + cx0 + s[0], v = G.flow[n]; if (v >= 0 && (best < 0 || v < best)) { best = v; bx = cx0 + s[0]; by = cy0 + s[1]; } }); tx = bx + 0.5; ty = by + 0.5;
      var Dn = DOOR[by * MW + bx]; if (Dn && Dn.st <= 0 && Dn.o < 1 && !Dn.k && !Dn.lock) { Dn.st = 1; Dn.t = 0; } }
    var mx = tx - e.x, my = ty - e.y, ml = Math.hypot(mx, my) || 1, sp = et.sp * dt * (keep ? -0.5 : 1);
    if (keep || (!et.melee && see && Math.random() < 0.004)) e.strafe = e.strafe || (Math.random() < 0.5 ? 1 : -1);
    if (!et.melee && see && d < 9) { var sa = sp * 0.6 * (e.strafe || 1); moveC(e, -my / ml * sa, mx / ml * sa, 0.28); if (Math.random() < 0.01) e.strafe = -(e.strafe || 1); }   // стрелки ходят боком
    e.a = Math.atan2(my, mx);
    if (d > (et.melee ? 0.7 : 1.5)) { var ox = e.x, oy = e.y; moveC(e, mx / ml * sp, my / ml * sp, et.hgt < 0.5 ? 0.18 : 0.28); if (Math.abs(e.x - ox) + Math.abs(e.y - oy) < sp * 0.2) { e.side = (e.side || 1); moveC(e, -my / ml * sp * e.side, mx / ml * sp * e.side, 0.28); if (Math.random() < 0.02) e.side = -e.side; } }
    e.ft += dt * et.sp * 1.6; e.f = [0, 1, 2, 1][Math.floor(e.ft) % 4];
    e.stepT = (e.stepT || 0) - dt; if (e.stepT <= 0 && d < 9) { e.stepT = 0.9 + Math.random(); if (Math.random() < 0.25) snd('bhdEnIdle_' + e.k, 0.35); }
  }

  // ------------------------------------------------------------------ отрисовка мира (лучевой движок)
  function shade(c, s) { if (s >= 256) return c; return 0xff000000 | ((((c >>> 16) & 255) * s >> 8) << 16) | ((((c >>> 8) & 255) * s >> 8) << 8) | (((c & 255) * s) >> 8); }
  // вдали текстуры берутся усреднёнными (2, 4, 8 точек): дальний пол и потолок не рябят кашей
  var MIP = {};
  function mip(n, T, l) {
    if (!T || l < 1) return T; l = Math.min(3, l); var k = n + l; if (MIP[k]) return MIP[k]; var s = 1 << l, o = new Uint32Array(4096), x, y, i, j;
    for (y = 0; y < 64; y += s) for (x = 0; x < 64; x += s) { var r = 0, g = 0, b = 0; for (j = 0; j < s; j++) for (i = 0; i < s; i++) { var c = T[(y + j) * 64 + x + i]; r += c & 255; g += (c >>> 8) & 255; b += (c >>> 16) & 255; } var q = s * s, v = (0xff000000 | (Math.round(b / q) << 16) | (Math.round(g / q) << 8) | Math.round(r / q)) >>> 0; for (j = 0; j < s; j++) for (i = 0; i < s; i++) o[(y + j) * 64 + x + i] = v; }
    return (MIP[k] = o);
  }
  function lod(d) { return d < 2.6 ? 0 : d < 5.2 ? 1 : d < 10 ? 2 : 3; }
  function wallAt(x, y) { return x < 0 || y < 0 || x >= MW || y >= MH || (M[y * MW + x] > 0 && M[y * MW + x] < 40); }
  function render() {
    var p = G.p, dirX = Math.cos(p.a), dirY = Math.sin(p.a), FOV = 0.66, plX = -dirY * FOV, plY = dirX * FOV, bobY = Math.round(Math.sin(p.bob) * 1.5);
    var amb = 1 + G.flash * 2.4, posX = p.x, posY = p.y;
    // пол и потолок
    for (var y = 0; y < VH; y++) {
      var isF = y > HALF, rowP = isF ? y - HALF + 0.5 : HALF - y + 0.5, rowD = (HALF) / rowP;
      var rx0 = dirX - plX, ry0 = dirY - plY, rx1 = dirX + plX, ry1 = dirY + plY, sX = rowD * (rx1 - rx0) / W, sY = rowD * (ry1 - ry0) / W, fX = posX + rowD * rx0, fY = posY + rowD * ry0;
      var lit = Math.max(0, Math.min(256, 256 * amb / (1 + rowD * 0.17))), o = y * W, lv = lod(rowD);
      for (var x = 0; x < W; x++) { var cxI = fX | 0, cyI = fY | 0; fX += sX; fY += sY; if (cxI < 0 || cyI < 0 || cxI >= MW || cyI >= MH) { buf[o + x] = 0xff000000; continue; }
        var zz = ZONES[Z[cyI * MW + cxI]], tn0 = isF ? zz.f : zz.c, T = mip(tn0, tex(tn0), lv); if (!T) { buf[o + x] = 0xff101010; continue; }
        var tx = ((fX - sX - cxI) * 64) & 63, ty = ((fY - sY - cyI) * 64) & 63, ao = 1; if (tx < 14 && wallAt(cxI - 1, cyI)) ao = 0.5 + tx * 0.036; else if (tx > 49 && wallAt(cxI + 1, cyI)) ao = 0.5 + (63 - tx) * 0.036; if (ty < 14 && wallAt(cxI, cyI - 1)) ao *= 0.5 + ty * 0.036; else if (ty > 49 && wallAt(cxI, cyI + 1)) ao *= 0.5 + (63 - ty) * 0.036;   /* тень у стен */
        var cc = shade(T[ty * 64 + tx], lit * zz.l * ao | 0);
        if (isF && HZ[cyI * MW + cxI] && ART && ART.f_acid0) { var TA = tex(Math.floor(G.t * 3) % 2 ? 'f_acid1' : 'f_acid0'); cc = shade(TA[ty * 64 + tx], Math.min(256, lit * 1.4) | 0); }
        else if (isF && HZ[cyI * MW + cxI]) { var gl2 = (lit * (0.55 + 0.25 * Math.sin(G.t * 3 + cxI * 0.7 + cyI))) | 0; var gg = (cc >>> 8) & 255, lu2 = (((cc >>> 16) & 255) + gg + (cc & 255)) / 3; cc = 0xff000000 | (Math.min(255, lu2 * 0.25 + gl2 * 0.05) << 16) | (Math.min(255, lu2 * 0.75 + gl2 * 0.32) << 8) | Math.min(255, lu2 * 0.35 + gl2 * 0.08); }   // кислота: светится зелёным, пульсирует
        buf[o + x] = cc; }
    }
    // стены
    for (x = 0; x < W; x++) {
      var camX = 2 * x / W - 1, rdx = dirX + plX * camX, rdy = dirY + plY * camX, mX = Math.floor(posX), mY = Math.floor(posY), ddx = Math.abs(1 / rdx), ddy = Math.abs(1 / rdy), stX, stY, sdx, sdy, side = 0, hit = 0, dist = 30, u = 0, tn = 'w_files', guard = 0;
      if (rdx < 0) { stX = -1; sdx = (posX - mX) * ddx; } else { stX = 1; sdx = (mX + 1 - posX) * ddx; } if (rdy < 0) { stY = -1; sdy = (posY - mY) * ddy; } else { stY = 1; sdy = (mY + 1 - posY) * ddy; }
      while (!hit && guard++ < 80) {
        if (sdx < sdy) { sdx += ddx; mX += stX; side = 0; } else { sdy += ddy; mY += stY; side = 1; }
        if (mX < 0 || mY < 0 || mX >= MW || mY >= MH) { hit = 1; dist = 30; break; }
        var c = M[mY * MW + mX]; if (c === 0) continue;
        if (c >= 40) { var D = DOOR[mY * MW + mX]; if ((D.ax === 0 && side !== 0) || (D.ax === 1 && side !== 1)) { // зашли сбоку: косяк
            hit = 1; dist = side === 0 ? sdx - ddx : sdy - ddy; var wx0 = side === 0 ? posY + dist * rdy : posX + dist * rdx; u = wx0 - Math.floor(wx0); tn = 'w_pipes'; break; }
          var dd = side === 0 ? (mX - posX + (1 - stX) / 2 + stX * 0.5) / rdx : (mY - posY + (1 - stY) / 2 + stY * 0.5) / rdy, wx = side === 0 ? posY + dd * rdy : posX + dd * rdx;
          if (Math.floor(wx) !== (side === 0 ? mY : mX)) continue; var fr = wx - Math.floor(wx); if (fr < D.o) continue;
          hit = 1; dist = dd; u = fr - D.o; tn = 'w_door'; G._dk = D.k; if (D.k && ART && ART[D.k === 1 ? 'w_doorb' : 'w_doory']) { tn = D.k === 1 ? 'w_doorb' : 'w_doory'; G._dk = 0; } else if (D.boss && ART && ART.w_doorcore) tn = 'w_doorcore'; break; }
        hit = 1; dist = side === 0 ? sdx - ddx : sdy - ddy; var wx2 = side === 0 ? posY + dist * rdy : posX + dist * rdx; u = wx2 - Math.floor(wx2); tn = 'w_' + WALLN[c - 1];
        if ((side === 0 && rdx < 0) || (side === 1 && rdy > 0)) u = 1 - u;
      }
      dist = Math.max(0.05, dist); zbuf[x] = dist;
      var lh = VH / dist, y0 = Math.floor(HALF - lh / 2) + bobY, y1 = Math.floor(HALF + lh / 2) + bobY, T2 = mip(tn, tex(tn), lod(dist)), txc = Math.min(63, (u * 64) | 0), zn = ZONES[Z[Math.max(0, Math.min(MH - 1, mY)) * MW + Math.max(0, Math.min(MW - 1, mX))]] || ZONES[0];
      var lt = Math.max(0, Math.min(256, 256 * amb * zn.l * (side ? 0.78 : 1) / (1 + dist * 0.17))) | 0, step = 64 / lh, tp = (Math.max(0, y0) - (HALF - lh / 2 + bobY)) * step;
      var kc = tn === 'w_door' && G._dk ? (G._dk === 1 ? 0xffff5020 : 0xff20d0ff) : 0;
      for (var yy = Math.max(0, y0); yy < Math.min(VH, y1); yy++) { var ty2 = (tp | 0) & 63; tp += step; var col = T2 ? T2[ty2 * 64 + txc] : 0xff404040; if (kc && (ty2 > 26 && ty2 < 34)) col = kc; buf[yy * W + x] = shade(col, lt); }
      G._dk = 0;
    }
    // спрайты: враги, босс, предметы, декор, снаряды, эффекты
    var L = [];
    G.D.forEach(function (d) { L.push({ x: d.x, y: d.y, n: d.spr || ('p_' + d.k), h: d.spr ? 1.6 : propH(d.k), z: 0 }); });
    G.P.forEach(function (o) { var hc = ART && ART.p_cell, own = ART && { coffee: 'p_hbonus', badge: 'p_abonus', crystal: 'p_soul' }[o.k]; if (own && !ART[own]) own = null; L.push({ x: o.x, y: o.y, n: own || (o.k === 'cell' && hc ? 'p_cell' : PKS[o.k]), tint: o.k === 'cell' && !hc ? 0x5080ff : 0, h: o.k === 'flashgun' || o.k === 'stapler' ? 0.32 : o.k === 'coffee' || o.k === 'badge' ? 0.16 : 0.24, z: 0.02 + Math.sin(G.t * 3 + o.x) * 0.02 }); });
    G.E.forEach(function (e) { if (e.st === 'wait') return; var et = ET[e.k], own = !!ART['e_' + e.k + '0'], bk = own ? e.k : (et.base || e.k), r = spr('e_' + bk + '0'); if (!r) return;
      var n = 'e_' + bk + e.f, flip = e.st !== 'dead' && (Math.floor(e.ft * 0.5) % 2 === 1) && bk === 'pismi';
      if (e.f <= 2 && e.st !== 'dead' && ART['e_' + bk + '_r0_0']) {   // 8 направлений (лист rot_<враг>.png): 0 — к нам лицом, 4 — спиной; 5..7 — зеркало 3..1
        var va = Math.atan2(posY - e.y, posX - e.x) - (e.a || 0), ro = ((Math.round(va / (Math.PI / 4)) % 8) + 8) % 8, fr = e.st === 'chase' ? Math.floor(e.ft) % 4 : 0;
        flip = ro > 4; if (flip) ro = 8 - ro; if (ART['e_' + bk + '_r' + ro + '_' + fr]) { n = 'e_' + bk + '_r' + ro + '_' + fr; r = spr('e_' + bk + '_r0_0') || r; } }   /* рост — по своему листу поворотов */
      L.push({ x: e.x, y: e.y, n: n, sc: et.hgt / r.h, z: et.fly && e.st !== 'dead' ? et.fly + Math.sin(e.flyT * 3) * 0.06 : 0, flip: flip, red: e.st === 'pain', tint: own ? 0 : et.tint, ghost: et.ghost && !own ? (0.55 + 0.35 * Math.sin(e.flyT * 9)) : 0 }); });
    if (G.boss) { var b = G.boss, bp = b.shell ? 'b_shell' : 'b_bud', bn = bp + b.f, br = spr(bp + '0'), bfl = false;
      if (ART && ART[bp + '_r0_0'] && (b.st === 'walk' || b.st === 'run' || b.st === 'idle')) {   // повороты босса (prompts_v2/boss_*): как у врагов
        var bva = Math.atan2(posY - b.y, posX - b.x) - (b.a || 0), bro2 = ((Math.round(bva / (Math.PI / 4)) % 8) + 8) % 8, bfr = b.st === 'idle' ? 0 : Math.floor(G.t * (b.shell ? 7 : 4)) % 4; bfl = bro2 > 4; if (bfl) bro2 = 8 - bro2;
        if (ART[bp + '_r' + bro2 + '_' + bfr]) { bn = bp + '_r' + bro2 + '_' + bfr; br = spr(bp + '_r0_0') || br; } }
      if (br) L.push({ x: b.x, y: b.y, n: bn, sc: (b.shell ? 1.25 : 2.8) / br.h, z: b.z || 0, red: b.hit > 0, glow: 0.8, flip: bfl }); }
    var FXH = { lamp: 0.16, goo: 0.2, bolt: 0.16, orb: 0.32, wave: 0.3, scream: 0.3, rocket: 0.26, static: 0.22, gate: 0.8, boom: 1.4, puff: 0.18, spark: 0.16, staple: 0.12 }, fr2 = Math.floor(G.t * 10) % 2;
    G.shots.forEach(function (s) { var z0 = s.c === 'wave' ? 0.05 : 0.38, fn = 'fx_' + s.c + fr2, sfl = false;
      if (ART && ART['fx_' + s.c + '_r0_0']) {   /* снаряд с 8 сторон (лист prompts_v2/proj_*): 0 — летит на нас, 4 — от нас; 5..7 — зеркало 3..1 */
        var sva = Math.atan2(posY - s.y, posX - s.x) - Math.atan2(s.dy, s.dx), sro = ((Math.round(sva / (Math.PI / 4)) % 8) + 8) % 8; sfl = sro > 4; if (sfl) sro = 8 - sro;
        if (ART['fx_' + s.c + '_r' + sro + '_' + fr2]) fn = 'fx_' + s.c + '_r' + sro + '_' + fr2; }
      if (ART && ART[fn]) L.push({ x: s.x, y: s.y, n: fn, h: FXH[s.c] || 0.2, z: z0 - (FXH[s.c] || 0.2) / 2, glow: 1, flip: sfl }); else L.push({ x: s.x, y: s.y, shot: s.c, z: z0 }); });
    G.fx.forEach(function (f) { var z0 = f.k === 'boom' ? 0.35 : 0.4, k2 = f.k === 'staple' ? 'spark' : f.k, fn = 'fx_' + k2 + (k2 === 'boom' ? Math.min(3, Math.floor((1 - f.t / 0.45) * 4)) : k2 === 'gate' ? fr2 : 0), hh = (FXH[k2] || 0.2) * (k2 === 'boom' ? (f.r || 1.5) / 1.5 : 1);
      if (ART && ART[fn]) L.push({ x: f.x, y: f.y, n: fn, h: hh, z: Math.max(0, z0 - hh / 2), glow: 1 }); else L.push({ x: f.x, y: f.y, fx: f.k, t: f.t, z: z0, r: f.r }); });
    var inv = 1 / (plX * dirY - dirX * plY);
    L.forEach(function (s) { var rx = s.x - posX, ry = s.y - posY; s.tx = inv * (dirY * rx - dirX * ry); s.ty = inv * (-plY * rx + plX * ry); });
    L.sort(function (a, b2) { return b2.ty - a.ty; });
    L.forEach(function (s) { if (s.ty <= 0.12) return; drawSprite(s, bobY, amb); });
  }
  function propH(k) { return { barrel: 0.62, rack: 1.0, spot: 0.9, cabinet: 0.72, lamp: 0.7, chair: 0.55, tv: 0.45, pc: 0.5, cage: 0.75, exit: 0.3, cone: 0.32, goo: 0.1, books: 0.3, bag: 0.4, cable: 0.9, deadplant: 0.42, phone: 0.15, mug: 0.12, coffee: 0.15, photo: 0.2 }[k] || 0.4; }
  function drawSprite(s, bobY, amb) {
    var scrX = (W / 2) * (1 + s.tx / s.ty), dist = s.ty, scale = VH / dist, lt = Math.max(0, Math.min(256, 256 * amb * Math.max(s.glow || 0.42, 1 / (1 + dist * 0.13)))) | 0;
    if (s.shot || s.fx) {   // снаряды и вспышки — светящиеся кружки
      var col = s.shot === 'lamp' ? 0xffffd890 : s.shot === 'goo' ? 0xff30e060 : s.shot === 'bolt' ? 0xff3040ff : s.shot === 'orb' ? 0xff40ff70 : s.shot === 'wave' ? 0xff30ff90 : s.shot === 'scream' ? 0xffd0d0e0 : s.shot === 'rocket' ? 0xff2070ff : s.shot === 'static' ? 0xffff60c0 : s.fx === 'boom' ? 0xff30a0ff : s.fx === 'gate' ? 0xff40ff60 : s.fx === 'spark' ? 0xffc0f0ff : s.fx === 'staple' ? 0xffe0e0e0 : 0xff8090a0;
      var rad = (s.fx === 'boom' ? (s.r || 1.5) * (0.25 + 0.75 * (1 - s.t / 0.45)) * 0.7 : s.shot === 'rocket' ? 0.13 : s.shot === 'orb' ? 0.16 : s.shot === 'wave' ? 0.2 : s.fx === 'gate' ? 0.4 * (s.t / 0.6) + 0.1 : s.fx ? 0.07 : 0.08) * scale, cy = HALF + bobY - (s.z - 0.5) * scale;
      for (var yy = Math.max(0, Math.floor(cy - rad)); yy < Math.min(VH, cy + rad); yy++) for (var xx = Math.max(0, Math.floor(scrX - rad)); xx < Math.min(W, scrX + rad); xx++) { if (zbuf[xx] < dist) continue; var q = Math.hypot(xx - scrX, yy - cy) / rad; if (q > 1) continue; if (s.fx === 'boom' && ((xx * 7 + yy * 13) & 3) === 0 && q > 0.6) continue; buf[yy * W + xx] = q < (s.fx === 'boom' ? 0.3 : 0.45) ? 0xffffffff : s.fx === 'boom' && q > 0.7 ? 0xff1030d0 : col; }
      return; }
    var S = spr(s.n); if (!S) return; var sc = s.sc || (s.h / S.h), hgt = S.h * sc * scale, wid = S.w * sc * scale, ox = S.ox * sc * scale, oy = S.oy * sc * scale;
    var bottom = HALF + bobY + 0.5 * scale - s.z * scale - oy, top = bottom - hgt, left = scrX - wid / 2 + ox;
    var x0 = Math.max(0, Math.floor(left)), x1 = Math.min(W, Math.ceil(left + wid)), y0 = Math.max(0, Math.floor(top)), y1 = Math.min(VH, Math.ceil(bottom));
    for (var x = x0; x < x1; x++) { if (zbuf[x] < dist) continue; var u = Math.floor((x - left) / wid * S.w); if (s.flip) u = S.w - 1 - u; if (u < 0 || u >= S.w) continue;
      for (var y = y0; y < y1; y++) { var v = Math.floor((y - top) / hgt * S.h); if (v < 0 || v >= S.h) continue; var c = S.px[v * S.w + u]; if ((c >>> 24) < 128) continue; if (s.ghost && (((x ^ y) & 1) === 0 || Math.random() > s.ghost)) continue;
        if (s.tint) { var lum = (((c >>> 16) & 255) * 3 + ((c >>> 8) & 255) * 6 + (c & 255)) / 10; c = 0xff000000 | (Math.min(255, lum * (s.tint & 255) / 150) << 16) | (Math.min(255, lum * ((s.tint >>> 8) & 255) / 150) << 8) | Math.min(255, lum * ((s.tint >>> 16) & 255) / 150); }   /* буфер — ABGR: tint 0xRRGGBB раскладываем наоборот */
        c = shade(c, lt); if (s.red) c = (c & 0xff00ffff) | 0x00e00000 | (c & 0xff); buf[y * W + x] = c; } }
  }

  // ------------------------------------------------------------------ HUD, оружие, экраны
  var DIG = { '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001', '5': '111100111001111',
    '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111', '-': '000000111000000' };
  function drawHud() {
    var p = G.p, w = WP[p.wpn], fr = p.fire > 0 ? (p.wpn === 1 ? (p.fire > 0.38 ? 1 : 2) : 1) : 0;
    if (p.wpn === 1 && p.cd > 0.2 && p.fire <= 0) fr = 3; if (p.wpn === 2 && p.fire > 0) fr = Math.floor(G.t * 30) % 2 ? 1 : 2; if (p.wpn === 0 && p.fire > 0.1) fr = 1; else if (p.wpn === 0 && p.fire > 0) fr = 2;
    var gn = 'g_' + w.n + fr, gm = ART[gn] || ART['g_' + w.n + '0'];
    if (gm) { var sc = 0.78, bx = Math.sin(G.p.bob * 0.5) * 5, by = Math.abs(Math.cos(G.p.bob * 0.5)) * 4 + (p.fire > 0 ? 4 : 0) + p.low * p.low * (gm[3] * sc + 4);   /* low: 0 — в руках, 1 — за нижним краем */
      cx.drawImage(artImg, gm[0], gm[1], gm[2], gm[3], Math.round(W / 2 - gm[2] * sc / 2 + 30 + bx + (gn === 'g_flash3' && ART[gn] ? gm[4] * sc / 2 : 0)), Math.round(VH - gm[3] * sc + 8 + by), Math.round(gm[2] * sc), Math.round(gm[3] * sc)); }   /* у кадра перезарядки справа тёмный клин рукава (ox = его ширина) */
    if (G.flash > 0) { cx.fillStyle = 'rgba(255,250,240,' + (G.flash * 2.4).toFixed(2) + ')'; cx.fillRect(0, 0, W, VH); }
    if (G.dmgFlash > 0) { cx.fillStyle = 'rgba(200,0,0,' + (G.dmgFlash * 1.2).toFixed(2) + ')'; cx.fillRect(0, 0, W, VH); }
    // панель
    blit('hud_panel', 0, VH, 1);
    var HW = HUDW || { ammo: [14, 18, 40, 20], hp: [100, 18, 40, 20], face: [190, 9, 35, 35], ar: [273, 18, 40, 20], k0: [362, 19, 11, 11], k1: [375, 19, 11, 11], k2: [388, 19, 11, 11] };
    function win(r) { return [r[0], VH + r[1], r[2], r[3]]; }
    function num(r, s, col, lab) {   // число своим пиксельным шрифтом 3x5 (x2) по центру окошка, тень в 1 пиксель; всё обрезано рамкой окна
      var R = win(r), Z = 2, gw = 3 * Z, gap = Z, tw = s.length * (gw + gap) - gap, x0 = Math.round(R[0] + (R[2] - tw) / 2), y0 = Math.round(R[1] + (R[3] - 5 * Z) / 2);
      cx.save(); cx.beginPath(); cx.rect(R[0] + 1, R[1] + 1, R[2] - 2, R[3] - 2); cx.clip();
      if (ART.hd_0) {   /* рисованные цифры (prompts_v2/hud_digits) */
        var hh = R[3] - 4, ws = [], tw2 = 0; for (var j = 0; j < s.length; j++) { var m0 = ART['hd_' + (s[j] === '-' ? 'dash' : s[j] === '%' ? 'pct' : s[j])]; ws.push(m0); if (m0) tw2 += m0[2] * hh / ART.hd_0[3] + 2; }   /* масштаб — по высоте цифры, прочерк остаётся тонким */
        var xx2 = Math.round(R[0] + (R[2] - tw2) / 2); ws.forEach(function (m0) { if (!m0) return; var kk = hh / ART.hd_0[3], w0 = Math.round(m0[2] * kk), h0 = Math.round(m0[3] * kk); cx.drawImage(artImg, m0[0], m0[1], m0[2], m0[3], xx2, R[1] + 2 + Math.round((hh - h0) / 2), w0, h0); xx2 += w0 + 2; });
        if (col === '#ff4040' && Math.floor(G.t * 4) % 2) { cx.fillStyle = 'rgba(255,0,0,0.25)'; cx.fillRect(R[0], R[1], R[2], R[3]); }
        cx.restore(); if (lab) { txt(lab, R[0] + R[2] / 2 + 1, R[1] - 10, 1, '#000', true); txt(lab, R[0] + R[2] / 2, R[1] - 11, 1, '#d8c090', true); } return; }
      for (var pass = 0; pass < 2; pass++) { cx.fillStyle = pass ? col : '#3a2400';
        for (var i = 0; i < s.length; i++) { var g = DIG[s[i]]; if (!g) continue;
          for (var yy = 0; yy < 5; yy++) for (var xx = 0; xx < 3; xx++) if (g[yy * 3 + xx] === '1') cx.fillRect(x0 + i * (gw + gap) + xx * Z + (pass ? 0 : 1), y0 + yy * Z + (pass ? 0 : 1), Z, Z); } }
      cx.restore();
      if (lab) { txt(lab, R[0] + R[2] / 2 + 1, R[1] - 10, 1, '#000', true); txt(lab, R[0] + R[2] / 2, R[1] - 11, 1, '#d8c090', true); }
    }
    num(HW.ammo, w.ammo < 0 ? '--' : String(p.ammo[p.wpn]), '#ffd040', _L('ПАТРОНЫ'));
    num(HW.hp, String(p.hp), p.hp < 30 ? '#ff4040' : '#ffd040', _L('ЗДОРОВЬЕ'));
    num(HW.ar, String(p.ar), p.arT === 2 ? '#60c0ff' : '#70e090', _L('ЩИТ'));
    function icon(r, name, on) {   // иконка предмета в маленьком окошке; не найден — тёмный силуэт
      var R = win(r), m = ART[name]; if (!m) return; var s2 = Math.min((R[2] - 1) / m[2], (R[3] - 1) / m[3]);
      cx.globalAlpha = on ? 1 : 0.18; cx.drawImage(artImg, m[0], m[1], m[2], m[3], Math.round(R[0] + R[2] / 2 - m[2] * s2 / 2), Math.round(R[1] + R[3] / 2 - m[3] * s2 / 2), Math.round(m[2] * s2), Math.round(m[3] * s2)); cx.globalAlpha = 1;
    }
    icon(HW.k0, 'p_keyb', p.keys[0]); icon(HW.k1, 'p_keyy', p.keys[1]); icon(HW.k2, 'p_floppy', G.secrets > 0);
    var kR = win(HW.k0), k1 = win(HW.k1), kE = win(HW.k2), kc = (kR[0] + k1[0] + k1[2]) / 2 - 3;   // «КЛЮЧИ» над синим и жёлтым, счёт дискет — над дискетой
    txt(_L('КЛЮЧИ'), kc + 1, kR[1] - 10, 1, '#000', true); txt(_L('КЛЮЧИ'), kc, kR[1] - 11, 1, '#d8c090', true);
    txt(G.secrets + '/' + G.secTotal, kE[0] + 2, kE[1] - 10, 1, '#000'); txt(G.secrets + '/' + G.secTotal, kE[0] + 1, kE[1] - 11, 1, '#a0e0a0');
    // лицо — вписано в центральное окошко
    var col = Math.max(0, Math.min(4, Math.floor((100 - p.hp) / 20))), row = 0, fc = col, fx = null;   /* здоровье выше 100 — как полное (раньше уходило в минус и лицо пропадало) */
    if (p.dead) { row = 3; fc = 3; } else if (G.god) { row = 3; fc = 4; } else if (p.ouch > 0) { fx = ART['fo' + col] ? 'fo' + col : 'face32'; } else if (p.hurt > 0) { row = 3; fc = 0; } else if (p.faceT > 0) { row = p.face; } else if ((p.ramp || 0) > 1.6 && ART['fr' + col]) { fx = 'fr' + col; } else if (p.grin > 0) { row = 3; fc = 1; } else if (Math.floor(G.t / 2.3) % 5 === 4) row = Math.floor(G.t / 2.3) % 2 ? 1 : 2;   /* как у Думгая: смерть > бессмертие > «ой» > больно > взгляд на удар > ярость > ухмылка */
    var fn = fx || 'face' + row + fc, fm = ART[fn] || ART['face' + 0 + col], FR = win(HW.face);
    if (fm) { var fs = Math.min(FR[2] / fm[2], FR[3] / fm[3]); cx.save(); cx.beginPath(); cx.rect(FR[0], FR[1], FR[2], FR[3] + 1); cx.clip(); cx.drawImage(artImg, fm[0], fm[1], fm[2], fm[3], Math.round(FR[0] + FR[2] / 2 - fm[2] * fs / 2), Math.round(FR[1] + FR[3] - fm[3] * fs) + 1, Math.round(fm[2] * fs), Math.round(fm[3] * fs)); cx.restore(); }
    // сообщения
    if (G.msg) txt(G.msg.s, 6, 6, 1, '#f0e0a0');
    /* надпись «ЗОНА N: …» убрана — мешала на экране (зона по-прежнему считается для босса и музыки) */
    if (G.boss) { var b = G.boss; var ub = ART.ui_boss; if (ub) { cx.drawImage(artImg, ub[0], ub[1], ub[2], ub[3], 56, 2, ub[2], ub[3]); cx.fillStyle = b.shell ? '#c0c0d0' : '#40ff70'; cx.fillRect(93, 15, Math.max(0, 221 * b.hp / b.max), 7); cx.fillStyle = 'rgba(255,255,255,0.35)'; cx.fillRect(93, 15, Math.max(0, 221 * b.hp / b.max), 1); txt(b.shell ? _L('ОБОЛОЧКА') : _L('БАДДИ'), W / 2, 39, 1, b.shell ? '#e0e0f0' : '#80ff90', true); }   /* рамка полосы (prompts_v2/ui_frames) */
      else { cx.fillStyle = '#200000'; cx.fillRect(60, 18, 264, 8); cx.fillStyle = b.shell ? '#c0c0d0' : '#40ff70'; cx.fillRect(61, 19, Math.max(0, 262 * b.hp / b.max), 6); txt(b.shell ? _L('ОБОЛОЧКА') : _L('БАДДИ'), W / 2, 6, 1, b.shell ? '#e0e0f0' : '#80ff90', true); } }
    if (!locked && G.mode === 'play' && !G.dlg) { cx.fillStyle = '#ffffff'; cx.fillRect(W / 2 - 1, HALF, 3, 1); cx.fillRect(W / 2, HALF - 1, 1, 3); }
  }
  function drawDlg() {
    var D = G.dlg; if (!D) return; var L = D.L[D.i], n = Math.min(L.t.length, Math.floor(D.t * 45));
    var ud = ART.ui_dlg, FX0 = 92, FY0 = 126, TW0 = W - 110, PB = [14, 124, 70, 76];   /* без рамки — как было; с рамкой (prompts_v2/ui_frames) — портрет в нише, текст в окне */
    if (ud) { var DX = 8, DY = 110; cx.drawImage(artImg, ud[0], ud[1], ud[2], ud[3], DX, DY, ud[2], ud[3]); PB = [DX + 25, DY + 27, 51, 50];   /* чёрная ниша рамки: x 24..76, y 26..77 */ FX0 = DX + 99; FY0 = DY + 24; TW0 = 246; }
    else { cx.fillStyle = 'rgba(0,0,0,0.82)'; cx.fillRect(8, 120, W - 16, 84); cx.fillStyle = L.who === 'g' ? '#80e0a0' : L.who === 's' ? '#d0d0e0' : '#80ffa0'; cx.fillRect(8, 120, W - 16, 1); }
    var pn = L.who === 'g' ? 'dg' + L.f : L.who === 's' ? (ART['ds' + L.f] ? 'ds' + L.f : 'b_shell6') : 'db' + L.f, pm = ART[pn];
    if (pm) { var s = Math.min(PB[2] / pm[2], PB[3] / pm[3]), pw = Math.round(pm[2] * s), ph = Math.round(pm[3] * s); cx.save(); cx.beginPath(); cx.rect(PB[0], PB[1], PB[2], PB[3]); cx.clip(); cx.drawImage(artImg, pm[0], pm[1], pm[2], pm[3], PB[0] + Math.round((PB[2] - pw) / 2), PB[1] + PB[3] - ph, pw, ph); cx.restore(); }
    txt(L.who === 'g' ? _L('ГЛЕБ') : L.who === 's' ? _L('ОБОЛОЧКА') : _L('БАДДИ'), FX0, FY0, 1, L.who === 'g' ? '#90f0b0' : L.who === 's' ? '#d8d8f0' : '#a0ffb0');
    var words = L.t.slice(0, n).split(' '), line = '', ly = FY0 + 16; words.forEach(function (wd) { if (txtW(line + wd + ' ', 1) > TW0) { txt(line, FX0, ly, 1, '#f0f0f0'); line = ''; ly += 12; } line += wd + ' '; }); txt(line, FX0, ly, 1, '#f0f0f0');
    if (n >= L.t.length && Math.floor(G.t * 3) % 2) txt('>', ud ? FX0 + TW0 - 4 : W - 20, ud ? FY0 + 52 : 192, 1, '#80ffa0');
  }
  // ------------------------------------------------------------------ экраны меню (на слое 640x360)
  function T(s, x, y, sc, col, center) { if (!opts || !opts.text) return 0; var b = opts.text(s, sc, col), k = opts.text(s, sc, '#000'), X = center ? Math.round(x - b.width / 2) : Math.round(x); bx.drawImage(k, X + sc, y + sc); bx.drawImage(b, X, y); return b.width; }
  function TW(s, sc) { return opts && opts.text ? opts.text(s, sc, '#fff').width : 0; }
  function bgFull(n, dim) { var m = ART && ART[n]; bx.fillStyle = '#000'; bx.fillRect(0, 0, OW, OH); if (m && artReady()) bx.drawImage(artImg, m[0], m[1], m[2], m[3], 0, 0, OW, OH); if (dim) { bx.fillStyle = 'rgba(0,0,0,' + dim + ')'; bx.fillRect(0, 0, OW, OH); } }
  function arrow(x, cy, col) { for (var pass = 0; pass < 2; pass++) { bx.fillStyle = pass ? col : '#000'; for (var q = -7; q <= 7; q++) { var len = 8 - Math.abs(q); if (pass) bx.fillRect(x - 9, cy + q, len, 1); else bx.fillRect(x - 10, cy + q, len + 2, 1); } } }
  function logo(y) {   // «БАДДИ:» белым, «БЕЗДНА» кислотно-зелёным со стекающими каплями, глитч изредка
    var gx = Math.random() < 0.03 ? Math.round((Math.random() - 0.5) * 6) : 0;
    T(_L('БАДДИ:'), OW / 2 + gx, y, 4, '#ffffff', true);
    var b = opts.text(_L('БЕЗДНА'), 8, Math.random() < 0.03 ? '#ffffff' : '#40ff70'), k = opts.text(_L('БЕЗДНА'), 8, '#000'), X = Math.round(OW / 2 - b.width / 2) + gx, Y = y + 42;
    for (var i = 0; i < 16; i++) { var dx = X + 10 + ((i * 53) % Math.max(1, b.width - 20)), len = 8 + ((i * 37) % 24) + Math.round(Math.sin(G.t * 1.1 + i * 1.7) * 3); bx.fillStyle = '#000'; bx.fillRect(dx - 2, Y + b.height - 14, 10, len + 6); bx.fillStyle = '#2ec85a'; bx.fillRect(dx, Y + b.height - 14, 6, len); bx.fillRect(dx + 1, Y + b.height - 14 + len, 4, 3); }
    for (var ox = -3; ox <= 3; ox += 3) for (var oy = -3; oy <= 3; oy += 3) if (ox || oy) bx.drawImage(k, X + ox, Y + oy);
    bx.drawImage(b, X, Y);
  }
  function menu(items, y0) { G.btns = []; for (var k = 0; k < items.length; k++) { var y = y0 + k * 30, on = G.sel === k, w = TW(items[k], 3); if (on) arrow(Math.round(OW / 2 - w / 2 - 14), y + 10, '#ffd040'); T(items[k], OW / 2, y, 3, on ? '#ffd040' : '#ffffff', true); G.btns.push([OW / 2 - w / 2 - 34, y - 4, w + 68, 30]); } }
  var MENU = { title: [_L('НОВАЯ ИГРА'), _L('ВЫКЛЮЧИТЬ')], over: [_L('ЕЩЁ РАЗ'), _L('ВЫКЛЮЧИТЬ')], win: [_L('ВЫКЛЮЧИТЬ')] };
  function drawBoot() {
    bx.fillStyle = '#000'; bx.fillRect(0, 0, OW, OH); var t = G.mt, L = ['BADDY-OS 3.0', _L('ЗАГРУЗКА: БЕЗДНА.EXE'), _L('ЯДРО . . . . . ПОВРЕЖДЕНО'), _L('ЗОН: 5   ДИСКЕТ: 5   БОССОВ: 2'), _L('ЧТО-ТО ЗОВЁТ ТЕБЯ ИЗНУТРИ')];
    for (var i = 0; i < L.length; i++) if (t > 0.25 * i) T(L[i], 30, 30 + i * 22, 2, i === 4 ? '#40ff70' : '#9a9a9a');
    if (Math.floor(t * 3) % 2) { bx.fillStyle = '#9a9a9a'; bx.fillRect(30, 30 + L.length * 22, 10, 14); }
  }
  function imgOk(i) { return i && i.complete && i.naturalWidth > 0; }
  function titleBg() {   // кадры мягко перетекают друг в друга: половину шага стоит, половину — переход
    var q = G.t / 0.16, a = Math.floor(q) % TTL.bn, k = Math.max(0, (q % 1) * 2 - 1);
    function f(i, al) { bx.globalAlpha = al; bx.drawImage(TTL.bgI, (i % TTL.bc) * OW, Math.floor(i / TTL.bc) * OH, OW, OH, 0, 0, OW, OH); }
    f(a, 1); if (k > 0) f((a + 1) % TTL.bn, k); bx.globalAlpha = 1;
  }
  function titleLogo() { var i = Math.floor(G.t / 0.12) % TTL.ln; bx.drawImage(TTL.loI, (i % TTL.lc) * TTL.lw, Math.floor(i / TTL.lc) * TTL.lh, TTL.lw, TTL.lh, Math.round(OW / 2 - TTL.lw / 2) + 8, 4, TTL.lw, TTL.lh); }
  function drawTitle() {
    if (TTL && imgOk(TTL.bgI) && imgOk(TTL.loI)) {
      titleBg(); for (var s = 0; s < 12; s++) { bx.fillStyle = 'rgba(0,0,0,' + (s * 0.065).toFixed(3) + ')'; bx.fillRect(0, 252 + s * 4, OW, 4); } bx.fillStyle = 'rgba(0,0,0,0.78)'; bx.fillRect(0, 300, OW, 60);
      titleLogo(); menu(MENU.title, 274);
      T(_L('5 ЗОН  ·  2 БОССА  ·  5 ДИСКЕТ'), OW / 2, 333, 1, '#9a9a9a', true);
      T(_L('WASD — ХОД  ·  МЫШЬ — ВЗГЛЯД  ·  ЛКМ — ОГОНЬ  ·  1-3 — ОРУЖИЕ  ·  E — ДВЕРЬ  ·  SHIFT — БЕГ'), OW / 2, 346, 1, '#9a9a9a', true);
      return; }
    bgFull('bg_title', 0.18); bx.fillStyle = 'rgba(0,0,0,0.55)'; bx.fillRect(0, 196, OW, 140);
    logo(14);
    T(_L('5 ЗОН  ·  2 БОССА  ·  5 ДИСКЕТ'), OW / 2, 202, 1, '#9a9a9a', true);
    T(_L('WASD — ХОД  ·  МЫШЬ — ВЗГЛЯД  ·  ЛКМ — ОГОНЬ  ·  1-3 — ОРУЖИЕ  ·  E — ДВЕРЬ  ·  SHIFT — БЕГ'), OW / 2, 216, 1, '#9a9a9a', true);
    menu(MENU.title, 250);
  }
  function drawOver() { bgFull('bg_over', 0.35); var k = Math.min(1, G.t * 2); bx.globalAlpha = k; T(_L('ГИБЕЛЬ'), OW / 2, 40, 6, '#ff3040', true); bx.globalAlpha = 1; if (G.t > 0.5) T(_L('УБИТО: ') + G.kills + _L(' ИЗ ') + G.total, OW / 2, 104, 2, '#f0f0f0', true); if (G.t > 0.8) menu(MENU.over, 250); }
  function drawWin() { bgFull('bg_win', 0.3); bx.fillStyle = 'rgba(0,0,0,0.55)'; bx.fillRect(0, 226, OW, 134);   /* текст — сверху и снизу, персонаж в центре кадра открыт */
    var k = Math.min(1, G.t * 2); bx.globalAlpha = k; T(_L('ЯДРО ЧИСТО'), OW / 2, 14, 5, '#40ff70', true); bx.globalAlpha = 1;
    if (G.t > 0.6) T(_L('УБИТО: ') + G.kills + _L(' ИЗ ') + G.total + _L('   ·   ДИСКЕТЫ: ') + G.secrets + _L(' ИЗ ') + G.secTotal, OW / 2, 236, 1, '#c8c8c8', true);
    if (G.t > 1.4) T(_L('ТЫ ДОШЁЛ. Я ВСЁ ЕЩЁ ТУТ, ГЛЕБ. — Б.'), OW / 2, 254, 2, '#a0ffb0', true);
    if (G.t > 2.5) menu(MENU.win, 296); }
  // ЭЛТ: включение (полоска -> кадр) и выключение (кадр -> полоска -> точка), как у арены / слэшера
  function compose() {
    var o = fx2; o.imageSmoothingEnabled = false; o.fillStyle = '#000'; o.fillRect(0, 0, OW, OH); var sx = 1, sy = 1, fl = 0;
    if (G.crt) { var t = G.crt.t; if (G.crt.mode === 'on') { sx = t < 0.18 ? Math.max(0.02, t / 0.18) : 1; sy = t < 0.18 ? 0.006 : Math.min(1, (t - 0.18) / 0.22); fl = t < 0.45 ? (1 - t / 0.45) * 0.35 : 0; } else { sy = t < 0.2 ? Math.max(0.006, 1 - t / 0.2) : 0.006; sx = t < 0.2 ? 1 : Math.max(0, 1 - (t - 0.2) / 0.3); } }
    var dw = Math.round(OW * sx), dh = Math.round(OH * sy), dx = (OW - dw) >> 1, dy = (OH - dh) >> 1;
    if (sy < 0.02) { if (sx > 0.01) { o.fillStyle = '#fff'; o.fillRect(dx, (OH >> 1) - 1, dw, 2); } } else o.drawImage(bc, dx, dy, dw, dh);
    if (fl > 0 && sy >= 0.02) { o.globalAlpha = Math.round(fl * 8) / 10; o.fillStyle = '#fff'; o.fillRect(dx, dy, dw, dh); o.globalAlpha = 1; }
  }
  function output() {
    compose();
    if (gl) { gl.bindTexture(gl.TEXTURE_2D, glTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fc); gl.uniform1f(glU.time, (performance.now() * 0.001) % 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    else if (octx) octx.drawImage(fc, 0, 0);
  }
  function glInit(canvas) {
    var FRAG = window.BHFight && window.BHFight.frag; if (!FRAG) return false;
    try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true }) || canvas.getContext('experimental-webgl'); } catch (e) { gl = null; }
    if (!gl) return false;
    function sh(type, src) { var o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
    try {
      var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 vUv; void main() { vUv = p * 0.5 + 0.5; gl_Position = vec4( p, 0.0, 1.0 ); }'));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr); var bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      glTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, glTex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      glU.res = gl.getUniformLocation(pr, 'uRes'); glU.time = gl.getUniformLocation(pr, 'uTime'); gl.uniform1i(gl.getUniformLocation(pr, 't'), 0); gl.uniform2f(glU.res, OW, OH); gl.viewport(0, 0, OW, OH);
      return true;
    } catch (e) { console.warn('bhdoom: шейдер не собрался', e); gl = null; return false; }
  }
  function crtOn() { snd('bhaCrtOn', 0.6); }
  var escSwallow = false;
  function exit(res) { if (!G.on || (G.crt && G.crt.mode === 'off')) return; escSwallow = true; G.paused = false; G.result = res || G.result || { quit: true }; music(''); snd('bhaCrtOff', 0.6); G.crt = { mode: 'off', t: 0 }; mdown = false; if (document.pointerLockElement === cv) try { document.exitPointerLock(); } catch (e) {} }
  function activate(k) {
    if (G.mode === 'title') { if (k === 0) { snd('bhdMenu', 0.6); newGame(); lockMouse(); } else exit({ quit: true }); return; }   /* мышь захватываем сразу — этим же кликом/Enter (жест пользователя) */
    if (G.mode === 'over') { if (k === 0) { snd('bhdMenu', 0.6); newGame(); lockMouse(); } else exit({ quit: true, lost: true }); return; }
    if (G.mode === 'win' && G.t > 2.5) exit({ win: true, secrets: G.secrets, kills: G.kills });
  }

  // ------------------------------------------------------------------ цикл
  function frame(now) {
    if (!G.on) return; raf = requestAnimationFrame(frame); var dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    if (G.crt) { G.crt.t += dt; if (G.crt.mode === 'on' && G.crt.t > 0.5) G.crt = null; else if (G.crt && G.crt.mode === 'off' && G.crt.t > 0.55) { finish(G.result); return; } }
    var off = G.crt && G.crt.mode === 'off';
    G.rt = (G.rt || 0) + dt;
    if (!off && G.escHeld) { G.escT = (G.escT || 0) + dt; if (G.escT >= ESC_HOLD) { G.escHeld = false; G.escT = 0; exit(G.mode === 'over' ? { quit: true, lost: true } : { quit: true }); } } else if (!G.escHeld) G.escT = 0;
    bx.imageSmoothingEnabled = false;
    if (G.mode === 'boot') { G.mt += dt; G.t += dt; drawBoot(); if (G.mt > 1.6 && artInit()) { G.mode = 'title'; G.sel = 0; G.t = 0; music('menu'); } }
    else if (G.mode === 'title') { G.t += dt; drawTitle(); }
    else if (G.mode === 'play' || G.mode === 'die') {
      if (G.mode === 'play' && !off && !G.paused) { for (var ti = 0; ti < (window.__bhdTS || 1); ti++) { if (window.__bhdBot) window.__bhdBot(dt); if (G.mode === 'play' && !G.paused) tick(dt); } }   /* __bhdTS/__bhdBot — только для теста проходимости */ else if (G.paused) {} else { G.t += dt; if (G.mode === 'die') G.p.a += dt * 0.15; }
      render(); var sh = G.shake > 0 ? Math.round((Math.random() - 0.5) * 6) : 0; cx.putImageData(idata, sh, sh);
      drawHud(); drawDlg();
      if (G.mode === 'die') { cx.fillStyle = 'rgba(120,0,0,' + Math.min(0.6, G.t * 0.4).toFixed(2) + ')'; cx.fillRect(0, 0, W, VH); if (G.t > 1.6) { G.mode = 'over'; G.t = 0; G.sel = 0; music('over'); if (document.pointerLockElement === cv) try { document.exitPointerLock(); } catch (e) {} } }
      bx.drawImage(sm, 0, 0, OW, OH); if (G.paused) drawPause(); }
    else if (G.mode === 'over') { G.t += dt; drawOver(); }
    else if (G.mode === 'win') { G.t += dt; drawWin(); }
    escBar(); output();
  }
  function pauseOn() { if (G.mode !== 'play' || G.paused || (G.crt && G.crt.mode === 'off')) return; G.paused = true; G.pauseAt = G.rt; mdown = false; keys = Object.create(null); snd('bhdMenu', 0.4); if (G.mus === 'fight' || G.mus === 'boss') { G.musP = G.mus; music('calm'); } }   /* в паузе боя — спокойный трек */
  function pauseOff() { if (!G.paused) return; G.paused = false; if (G.musP) { music(G.musP); G.musP = null; } mdown = false; lockMouse(); snd('bhdMenu', 0.4); }
  function lockMouse() { if (!locked && cv && cv.requestPointerLock) try { var r = cv.requestPointerLock(); if (r && r.catch) r.catch(function () {}); } catch (er) {} }
  function frameBox(x, y, w, h, col) { bx.fillStyle = '#000'; bx.fillRect(x, y, w, h); bx.fillStyle = col || '#fff'; bx.fillRect(x + 2, y, w - 4, 2); bx.fillRect(x + 2, y + h - 2, w - 4, 2); bx.fillRect(x, y + 2, 2, h - 4); bx.fillRect(x + w - 2, y + 2, 2, h - 4); bx.fillStyle = '#303030'; bx.fillRect(x + 5, y + 5, w - 10, 1); }
  function drawPause() {   // пауза — как в арене и других мини-играх: тёмный кадр, рамка, подсказки
    bx.fillStyle = 'rgba(0,0,0,0.7)'; bx.fillRect(0, 0, OW, OH); if (ART && ART.ui_pause) { var up = ART.ui_pause; bx.drawImage(artImg, up[0], up[1], up[2], up[3], 170, 117, up[2], up[3]); } else frameBox(170, 130, 300, 96);
    T(_L('ПАУЗА'), OW / 2, 146, 3, '#ffffff', true); T(_L('ЛКМ / ENTER — ДАЛЬШЕ'), OW / 2, 184, 1, '#9a9a9a', true); T(_L('ДЕРЖИ ESC — ВЫКЛЮЧИТЬ'), OW / 2, 200, 1, '#9a9a9a', true); }
  var ESC_HOLD = 1.2;
  function escBar() {   // «держи Esc» — та же рамка в левом верхнем углу, что в арене, тетрисе и бою с Бадихоррором
    if (!(G.escT > 0.08) || (G.crt && G.crt.mode === 'off')) return; var k = Math.min(1, G.escT / ESC_HOLD), t = _L('ВЫХОД: ДЕРЖИ ESC'), bw = TW(t, 1) + 20;
    frameBox(8, 8, bw, 40); T(t, 18, 15, 1, '#ffffff'); bx.fillStyle = '#303030'; bx.fillRect(18, 34, bw - 20, 6); bx.fillStyle = '#ffe040'; bx.fillRect(18, 34, Math.round((bw - 20) * k), 6); }
  function overBtn() { if (!G.btns) return -1; for (var i = 0; i < G.btns.length; i++) { var q = G.btns[i]; if (G.mx >= q[0] && G.mx < q[0] + q[2] && G.my >= q[1] && G.my < q[1] + q[3]) return i; } return -1; }
  function click() {
    if (G.crt && G.crt.mode === 'off') return;
    if (G.mode === 'boot') { G.mt = 99; return; }
    if (G.mode === 'title' || G.mode === 'over' || G.mode === 'win') { var b = overBtn(); if (b >= 0) G.sel = b; if (b >= 0 || G.kbd) activate(G.sel); return; }
    if (G.dlg) { dlgNext(); return; }
  }
  // ------------------------------------------------------------------ ввод
  var hooked = false;
  function hook() {
    if (hooked) return; hooked = true;
    window.addEventListener('keydown', function (e) { if (!G.on) { if (escSwallow && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); } return; } keys[e.code] = true; e.preventDefault(); e.stopImmediatePropagation();
      if (e.code === 'Escape') { if (!e.repeat) { G.escHeld = true; G.escT = 0; } return; }
      if (e.repeat) return;
      if (G.paused) { if (e.code === 'Enter' || e.code === 'Space') pauseOff(); return; }
      if (G.mode === 'play' && e.code === 'KeyP') { pauseOn(); return; }
      if (G.mode !== 'play') { var n = (MENU[G.mode] || []).length;
        if (G.mode === 'boot') { G.mt = 99; return; }
        if (n && (e.code === 'KeyW' || e.code === 'ArrowUp')) { G.sel = (G.sel + n - 1) % n; snd('bhdMenu', 0.3); }
        else if (n && (e.code === 'KeyS' || e.code === 'ArrowDown')) { G.sel = (G.sel + 1) % n; snd('bhdMenu', 0.3); }
        else if (e.code === 'Enter' || e.code === 'Space') activate(G.sel);
        return; }
      if (G.dlg) { if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') dlgNext(); return; }
      if (e.code === 'Digit1') setWpn(0); if (e.code === 'Digit2' && G.p.has[1]) setWpn(1); if (e.code === 'Digit3' && G.p.has[2]) setWpn(2); if (e.code === 'KeyE' || e.code === 'Space') use(); }, true);
    window.addEventListener('keyup', function (e) { if (!G.on) { if (escSwallow && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); escSwallow = false; } return; } keys[e.code] = false; e.stopImmediatePropagation();
      if (e.code === 'Escape') { var tap = G.escHeld && G.escT < 0.35; G.escHeld = false; G.escT = 0; if (tap && G.mode === 'play' && !(G.crt && G.crt.mode === 'off')) { if (G.paused) { if (G.rt - (G.pauseAt || 0) > 0.5) pauseOff(); } else pauseOn(); } } }, true);
    window.addEventListener('blur', function () { if (G.on) { keys = Object.create(null); mdown = false; G.escHeld = false; pauseOn(); } });
    window.addEventListener('mousedown', function (e) { if (!G.on) return; e.stopImmediatePropagation(); if (e.button !== 0) return;
      if (G.mode === 'play' && G.paused) { pauseOff(); return; }   /* клик снимает паузу и снова захватывает мышь — без выстрела */
      if (G.mode === 'play' && !G.dlg) { if (!locked) { lockMouse(); return; } mdown = true; } else { if (G.mode === 'play' && !locked) lockMouse(); click(); } }, true);
    window.addEventListener('mouseup', function (e) { if (!G.on) return; e.stopImmediatePropagation(); if (e.button === 0) mdown = false; }, true);
    window.addEventListener('mousemove', function (e) { if (!G.on) return; if (locked) { mouseDX += e.movementX || 0; return; }
      var r = cv.getBoundingClientRect(), s2 = Math.min(r.width / OW, r.height / OH), ox = r.left + (r.width - OW * s2) / 2, oy = r.top + (r.height - OH * s2) / 2;
      G.mx = (e.clientX - ox) / s2; G.my = (e.clientY - oy) / s2; var b = overBtn(); if (b >= 0 && b !== G.sel) { G.sel = b; snd('bhdMenu', 0.25); } }, true);
    document.addEventListener('pointerlockchange', function () { var was = locked; locked = document.pointerLockElement === cv; if (was && !locked && G.on && G.mode === 'play' && !G.dlg) pauseOn(); });   /* Esc в браузере сам снимает захват — ставим паузу, как в арене */
  }
  function start(o) {
    if (G.on) return; opts = o || {}; hook();
    if (!cv) {
      cv = document.createElement('canvas'); cv.id = 'bhdoomCv'; cv.width = OW; cv.height = OH;
      cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9500;background:#000;object-fit:contain;image-rendering:pixelated;image-rendering:crisp-edges;cursor:none;display:none';
      document.body.appendChild(cv); if (!glInit(cv)) octx = cv.getContext('2d');
      sm = document.createElement('canvas'); sm.width = W; sm.height = H; cx = sm.getContext('2d'); idata = cx.createImageData(W, VH); buf = new Uint32Array(idata.data.buffer);
      bc = document.createElement('canvas'); bc.width = OW; bc.height = OH; bx = bc.getContext('2d');
      fc = document.createElement('canvas'); fc.width = OW; fc.height = OH; fx2 = fc.getContext('2d', { willReadFrequently: !gl });
    }
    if (!artImg && window.__bhdArt) { ART = window.__bhdArt.map; HUDW = window.__bhdArt.hud || null; artImg = new Image(); artImg.src = window.__bhdArt.src; var tt = window.__bhdArt.title; if (tt) { TTL = tt; tt.bgI = new Image(); tt.bgI.src = tt.bg; tt.loI = new Image(); tt.loI.src = tt.logo; } }
    keys = Object.create(null); mdown = false; G = { on: true, mode: 'boot', t: 0, mt: 0, mus: null, sel: 0, btns: [], mx: -1, my: -1, crt: { mode: 'on', t: 0 }, result: null }; cv.style.display = 'block'; crtOn();
    lastT = performance.now(); raf = requestAnimationFrame(frame);
  }
  function finish(res) {
    G.on = false; cancelAnimationFrame(raf); if (cv) cv.style.display = 'none'; keys = Object.create(null); mdown = false; music('');
    if (document.pointerLockElement === cv) try { document.exitPointerLock(); } catch (e) {}
    var cb = opts && opts.onExit; opts = null; if (cb) setTimeout(function () { cb(res || { quit: true }); }, 0);
  }
  window.BHDoom = { start: start, active: function () { return !!G.on; }, stop: function () { if (G.on) finish({ quit: true }); } };
  __dv.bhdGod = function () { G.god = !G.god; return G.god ? 'бессмертие вкл' : 'выкл'; };
  __dv.bhdZone = function (n) { if (!G.on || !G.p) return 'нет игры'; var S = [[5.5, 4.5], [20.5, 3.5], [35.5, 20.5], [20.5, 30.5], [37.5, 37.5], [63.5, 29.5]][n] || [5.5, 4.5]; G.p.x = S[0]; G.p.y = S[1]; G.p.keys = [1, 1, 0]; G.p.has = [1, 1, 1]; G.p.ammo = [0, 30, 200]; return 'зона ' + n; };
  __dv.bhdBoss = function () { if (!G.on || !G.p) return 'нет игры'; G.p.x = 37.5; G.p.y = 37.5; G.p.a = Math.PI / 4; G.p.has = [1, 1, 1]; G.p.ammo = [0, 40, 300]; return 'к босу'; };
  __dv.bhdWin = function () { if (G.boss) { G.boss.hp = 1; hurtBoss(G.boss, 5); return 'урон боссу'; } return 'нет босса'; };
  __dv.bhdState = function () { if (!G.on) return 'выкл'; var p = G.p; return p ? { mode: G.mode, zone: G.zone, x: +p.x.toFixed(2), y: +p.y.toFixed(2), hp: p.hp, wpn: p.wpn, ammo: p.ammo, keys: p.keys, foes: G.E.filter(function (e) { return e.st !== 'dead'; }).length, boss: G.boss && { ph: G.boss.ph, hp: G.boss.hp, st: G.boss.st }, dlg: !!G.dlg } : { mode: G.mode }; };
  __dv.__solidAt = function (x, y) { return solid(x, y); }; window.__bhdInt = { DOOR: function () { return DOOR; }, ET: ET, MW: MW, MH: MH, fire: function () { fire(); }, use: function () { use(); }, dlgNext: function () { if (G.dlg) dlgNext(); } };  __dv.__hzAt = function (x, y) { return HZ[Math.floor(y) * MW + Math.floor(x)] | 0; }; __dv.__cellAt = function (x, y) { return cellAt(x, y); };   /* отладка */
  __dv.bhdCheck = function () {   // отладка: всё ли достижимо от старта (двери считаем открытыми, засады — открытыми)
    if (!M) return 'нет карты'; var R = new Uint8Array(MW * MH), q = [4 * MW + 5], open = function (i) { var m = M[i]; if (m === 0 || m >= 40) return true; return TRAPS.some(function (T) { return T.w.some(function (c) { return c[1] * MW + c[0] === i; }); }); }; R[q[0]] = 1;
    for (var k = 0; k < q.length; k++) { var c = q[k], x = c % MW, y = (c / MW) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var n = (y + d[1]) * MW + x + d[0]; if (!R[n] && open(n)) { R[n] = 1; q.push(n); } }); }
    var bad = []; G.P.concat(G.E).forEach(function (o) { if (!R[Math.floor(o.y) * MW + Math.floor(o.x)]) bad.push((o.k) + '@' + Math.floor(o.x) + ',' + Math.floor(o.y)); });
    return 'cells=' + q.length + ' enemies=' + G.E.length + ' bad=' + bad.join(' ') + ' secTotal=' + G.secTotal; };
  window.__bhdTest = { get G() { return G; }, keys: function () { return keys; }, click: click, act: function (k) { activate(k | 0); }, aim: function (a) { if (G.p) G.p.a = a; } };
})();
