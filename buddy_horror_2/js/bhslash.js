/* =====================================================================================================
   БАДДИ КОМБАТ — мини-игра на компе Глеба (день перед третьей ночью). Третья игра Бадди-тренера:
   быстрый 2D-слэшер с видом сбоку, босс-файт один на один (как у Hollow Knight по ощущению управления) + раунды из файтинга.
   Глеб с фонарём-клинком против Бадихоррора. Бадди зовёт «наёмничков» с заднего плана (зрители на трибуне спрыгивают на ринг).
   3 раунда = 3 фазы босса (каждая — новые приёмы), у Глеба 3 попытки (как в тетрис-дуэли). В третьем раунде в Бадди влезает Воук.
   Стиль — как у двух прошлых игр на компе: чёрно-белое, цветом только важное (клинок/луч — голубой, опасность — красный,
   заряд/идеальный уворот — золото), тот же экран (5 бит + Байер, строки, зерно, ЭЛТ) — шейдер, шрифт и спрайты Бадди из js/bhfight.js,
   портреты — из js/bhtetris_portraits.js. Глеб нарисован кодом (пока нет своих спрайтов — промпты в tools/bhslash/PROMPTS.md).
   Отдельный модуль: window.BHSlash.start(opts) / BHSlash.active(). opts: ctx, sfxOut, snd(key,v,r), music(cmd), onExit(res).
   Управление (две раскладки сразу): WASD + мышь — A/D бег, ПРОБЕЛ прыжок, ЛКМ / J удар, SHIFT / K рывок, E / L луч (держать — лечение);
   стрелки — ←/→ бег, Z прыжок, X удар, C рывок, V луч. ↑/W + удар — вверх, ↓/S + удар в воздухе — отскок. Рывок сквозь удар впритык — «ИДЕАЛЬНО».
   Esc — держать для выхода. Звуки: ключи bhs* в assets/sounds.js (промпты — tools/sounds.json), нет файла — процедурные.
   Отладка: bhsGod() — бессмертие, bhsWin() — выиграть раунд, bhsState().
   ===================================================================================================== */
(function () {
  'use strict';
  var __dv = {};
  var W = 640, H = 360, STEP = 1 / 120, FLOOR = 300, AL = 26, AR = 614;
  var cv = null, bc = null, bx = null, fc = null, fx2 = null, octx = null, gl = null, glTex = null, glU = {};
  var atlasImg = null, ATLAS = {}, porImg = null, PW = 144, PH = 160;
  var opts = null, raf = 0, lastT = 0;
  var keys = Object.create(null), pressed = Object.create(null), released = Object.create(null);
  var G = { on: false };

  // ---------------------------------------------------------------- шрифт (5x7 из игры)
  var GL = {}, GA = {};
  function fontInit() { var f = window.__bhFont || {}, k; GL = {}; GA = {}; for (k in (f.F || {})) GL[k] = f.F[k]; for (k in (f.A || {})) GA[k] = f.A[k];
    var EX = { '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'], '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'], '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
      '♥': ['00000', '01010', '11111', '11111', '01110', '00100', '00000'], '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'], ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
      '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'], '—': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'], '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
      ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'], '«': ['00000', '00101', '01010', '10100', '01010', '00101', '00000'], '»': ['00000', '10100', '01010', '00101', '01010', '10100', '00000'] };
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
  function wrap(s, n) { var w = s.split(' '), out = [], cur = ''; w.forEach(function (x) { if ((cur + ' ' + x).trim().length > n) { out.push(cur.trim()); cur = x; } else cur += ' ' + x; }); if (cur.trim()) out.push(cur.trim()); return out; }

  // ---------------------------------------------------------------- звук: файл (bhs*) или процедурный
  var A = null, sfxOut = null, ownCtx = false, noiseB = null;
  function audioInit() {
    A = opts.ctx || null;
    if (!A) { try { A = new (window.AudioContext || window.webkitAudioContext)(); ownCtx = true; } catch (e) { A = null; } }
    if (!A) return; if (A.state === 'suspended') { try { A.resume(); } catch (e) {} }
    var g = A.createGain(); g.gain.value = 0.5; var lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7500; g.connect(lp); lp.connect(opts.sfxOut || A.destination); sfxOut = g;
  }
  function tone(f, dur, type, vol, f2, when) {
    if (!A || !sfxOut) return; var t = (when || A.currentTime), o = A.createOscillator(), g = A.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(sfxOut); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, fq, when) {
    if (!A || !sfxOut) return; if (!noiseB) { var n = A.sampleRate, b = A.createBuffer(1, n, n), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; noiseB = b; }
    var t = when || A.currentTime, s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = noiseB; f.type = 'bandpass'; f.frequency.value = fq || 1200;
    g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(sfxOut); s.start(t); s.stop(t + dur + 0.02);
  }
  function snd(key, fb, v, r) { if (opts && opts.snd && opts.snd(key, v, r)) return; if (fb) fb(); }
  var S = {
    tail: function () { snd('bhsTail', function () { noise(0.18, 0.08, 900); tone(140, 0.15, 'sawtooth', 0.04, 70); }); },
    upper: function () { snd('bhsUpper', function () { noise(0.16, 0.07, 2400); tone(200, 0.2, 'square', 0.04, 700); }); },
    trapCast: function () { snd('bhsTrapCast', function () { noise(0.3, 0.1, 300); tone(70, 0.35, 'sawtooth', 0.05, 40); }); },
    trapLock: function () { snd('bhsTrapLock', function () { tone(880, 0.05, 'square', 0.025); }); },
    trapSpike: function () { snd('bhsTrapSpike', function () { noise(0.2, 0.12, 2000); tone(300, 0.1, 'square', 0.05, 900); }); },
    warpSink: function () { snd('bhsWarpSink', function () { tone(220, 0.35, 'sine', 0.04, 60); noise(0.3, 0.04, 400); }); },
    warpOut: function () { snd('bhsWarpOut', function () { noise(0.2, 0.08, 3000); tone(120, 0.25, 'sawtooth', 0.05, 500); }); },
    rainCast: function () { snd('bhsRainCast', function () { tone(600, 0.5, 'sawtooth', 0.05, 1500); noise(0.4, 0.06, 4000); }); },
    rainFall: function () { snd('bhsRainFall', function () { tone(1800, 0.3, 'sine', 0.02, 600); noise(0.1, 0.04, 5000); }); },
    slash: function (n) { snd('bhsSlash', function () { noise(0.09, 0.07, 2600 + n * 500); tone(900 + n * 120, 0.05, 'triangle', 0.02, 400); }, 0.9, 0.95 + Math.random() * 0.1); },
    heavy: function () { snd('bhsHeavy', function () { noise(0.16, 0.09, 1600); tone(300, 0.12, 'sawtooth', 0.03, 120); }); },
    hit: function () { snd('bhsHit', function () { noise(0.07, 0.1, 900); tone(160, 0.08, 'square', 0.05, 80); }, 1, 0.9 + Math.random() * 0.2); },
    jump: function () { snd('bhsJump', function () { tone(300, 0.08, 'square', 0.025, 600); }); },
    land: function () { snd('bhsLand', function () { noise(0.05, 0.04, 500); }); },
    dash: function () { snd('bhsDash', function () { noise(0.14, 0.06, 3200); tone(600, 0.1, 'sine', 0.02, 1400); }); },
    hurt: function () { snd('bhsHurt', function () { tone(220, 0.25, 'sawtooth', 0.06, 70); noise(0.15, 0.08, 700); }); },
    beam: function () { snd('bhsBeam', function () { tone(1200, 0.35, 'sawtooth', 0.04, 300); noise(0.3, 0.05, 5000); }); },
    heal: function () { snd('bhsHeal', function () { tone(520, 0.3, 'sine', 0.05, 1040); }); },
    healCharge: function () { snd('bhsHealCharge', function () { tone(260, 0.5, 'sine', 0.02, 520); }); },
    perfect: function () { snd('bhsPerfect', function () { tone(1400, 0.25, 'triangle', 0.05, 2000); tone(700, 0.3, 'sine', 0.03); }); },
    pogo: function () { snd('bhsPogo', function () { tone(500, 0.06, 'square', 0.04, 900); }); },
    deflect: function () { snd('bhsDeflect', function () { tone(1800, 0.08, 'square', 0.04, 2600); noise(0.05, 0.05, 6000); }); },
    wind: function () { snd('bhsBossWind', function () { tone(140, 0.3, 'sawtooth', 0.04, 220); }); },
    bossSlash: function () { snd('bhsBossSlash', function () { noise(0.22, 0.11, 1200); tone(120, 0.2, 'sawtooth', 0.05, 60); }); },
    punch: function () { snd('bhsBossPunch', function () { noise(0.12, 0.1, 600); tone(90, 0.12, 'square', 0.06, 50); }); },
    leap: function () { snd('bhsBossLeap', function () { noise(0.2, 0.06, 800); tone(200, 0.2, 'sine', 0.03, 400); }); },
    slam: function () { snd('bhsBossSlam', function () { noise(0.4, 0.14, 250); tone(55, 0.4, 'sine', 0.09, 35); }); },
    knife: function () { snd('bhsKnife', function () { noise(0.08, 0.05, 4000); tone(1500, 0.06, 'triangle', 0.02, 900); }); },
    summon: function () { snd('bhsSummon', function () { tone(110, 0.6, 'sawtooth', 0.04, 220); tone(165, 0.6, 'sawtooth', 0.03, 330); }); },
    bossDrop: function () { snd('bhsBossDrop', function () { noise(0.5, 0.14, 500); tone(90, 0.4, 'sawtooth', 0.06, 40); }); },
    ignite: function () { snd('bhsIgnite', function () { tone(220, 0.35, 'sawtooth', 0.025, 880); noise(0.2, 0.04, 5000); }); },
    minionPunch: function () { snd('bhsMinionPunch', function () { noise(0.06, 0.05, 2000); tone(200, 0.05, 'square', 0.02, 120); }, 0.8, 0.9 + Math.random() * 0.2); },
    crowd: function () { snd('bhsCrowd', function () { noise(0.6, 0.03, 1200); }, 0.6, 0.9 + Math.random() * 0.2); },
    shove: function () { snd('bhsShove', function () { noise(0.3, 0.12, 400); tone(110, 0.25, 'sawtooth', 0.05, 50); }); },
    charge: function () { snd('bhsCharge', function () { tone(880, 0.06, 'square', 0.025); tone(1320, 0.1, 'square', 0.02, null, A ? A.currentTime + 0.06 : 0); }); },
    lowHp: function () { snd('bhsLowHp', function () { tone(440, 0.08, 'square', 0.03); tone(330, 0.12, 'square', 0.03, null, A ? A.currentTime + 0.1 : 0); }); },
    tired: function () { snd('bhsTired', function () { noise(0.4, 0.04, 700); }); },
    minionJump: function () { snd('bhsMinionJump', function () { tone(400, 0.12, 'square', 0.02, 700); }); },
    minionDie: function () { snd('bhsMinionDie', function () { tone(600, 0.15, 'square', 0.03, 120); noise(0.1, 0.05, 1500); }); },
    blasterCharge: function () { snd('bhsBlasterCharge', function () { tone(200, 0.7, 'sawtooth', 0.03, 900); }); },
    blasterFire: function () { snd('bhsBlasterFire', function () { noise(0.5, 0.12, 1800); tone(80, 0.5, 'sawtooth', 0.06, 60); }); },
    bossDash: function () { snd('bhsBossDash', function () { noise(0.25, 0.09, 2400); }); },
    stagger: function () { snd('bhsStagger', function () { tone(300, 0.4, 'square', 0.04, 90); }); },
    bossHurt: function () { snd('bhsBossHurt', function () { tone(180, 0.2, 'sawtooth', 0.05, 110); }); },
    round: function () { snd('bhsRound', function () { tone(220, 0.4, 'square', 0.05); tone(330, 0.4, 'square', 0.04, null, A && A.currentTime + 0.12); }); },
    fight: function () { snd('bhsFight', function () { tone(440, 0.15, 'square', 0.06); tone(660, 0.3, 'square', 0.06, null, A && A.currentTime + 0.1); }); },
    ko: function () { snd('bhsKO', function () { tone(110, 0.9, 'sawtooth', 0.07, 40); noise(0.6, 0.1, 400); }); },
    win: function () { snd('bhsWin', function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.25, 'square', 0.04, null, A && A.currentTime + i * 0.12); }); }); },
    lose: function () { snd('bhsLose', function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'square', 0.04, null, A && A.currentTime + i * 0.16); }); }); },
    move: function () { snd('bhsMenuMove', function () { tone(700, 0.03, 'square', 0.02); }); },
    ok: function () { snd('bhsMenuOk', function () { tone(900, 0.06, 'square', 0.03, 1300); }); },
    blip: function () { snd('bhsTalk', function () { tone(260 + Math.random() * 60, 0.03, 'square', 0.015); }, 0.5); },
    voke: function () { snd('bhsVoke', function () { noise(0.8, 0.08, 300); tone(60, 0.8, 'sawtooth', 0.06, 30); }); },
    crtOn: function () { snd('bhfCrtOn', function () { noise(0.3, 0.04, 6000); }); },
    crtOff: function () { snd('bhfCrtOff', function () { tone(800, 0.2, 'sine', 0.03, 60); }); }
  };
  // музыка: game.js (opts.music: menu / fight / over / stop)
  var musMode = '';
  var ambFb = null;   // запасной эмбиент (нет файла bhsAmb): тихий низкий шум ветра
  function ambFallback(on, red) {
    if (ambFb) { try { ambFb.g.gain.setTargetAtTime(0, A.currentTime, 0.3); ambFb.s.stop(A.currentTime + 1.2); } catch (e) {} ambFb = null; }
    if (!on || !A || !sfxOut) return; noise(0.01, 0.0001, 100);
    var s0 = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s0.buffer = noiseB; s0.loop = true; f.type = 'lowpass'; f.frequency.value = red ? 220 : 380; g.gain.value = 0; g.gain.setTargetAtTime(red ? 0.16 : 0.11, A.currentTime, 0.6);
    s0.connect(f); f.connect(g); g.connect(sfxOut); s0.start(); ambFb = { s: s0, g: g };
  }
  function music(m) { if (m === musMode) return; musMode = m; var ok = opts && opts.music ? opts.music(m || 'stop') : false; ambFallback((m === 'amb' || m === 'ambv') && !ok, m === 'ambv'); }   // amb / ambv — трек стихает, играет эмбиент арены (диалоги, выход на ринг)

  // ---------------------------------------------------------------- спрайты Бадди (атлас bhfight) и портреты
  var SPR_K = 1.45;
  function spr(name, cx, by, k, flip, col) {   // по центру низа
    var r = ATLAS[name]; if (!r || !atlasImg || !atlasImg.complete) return null; k = k || SPR_K;
    var w = r[2] * k, h = r[3] * k, x = Math.round(cx - w / 2), y = Math.round(by - h);
    bx.save(); if (flip) { bx.translate(Math.round(cx) * 2, 0); bx.scale(-1, 1); }
    bx.drawImage(atlasImg, r[0], r[1], r[2], r[3], x, y, Math.round(w), Math.round(h));
    if (col) { bx.globalCompositeOperation = 'source-atop'; }
    bx.restore();
    if (col) tint(name, x, y, Math.round(w), Math.round(h), flip, col);
    return [x, y, w, h];
  }
  // ---- свои спрайты (tools/bhslash/build_art.py -> js/bhslash_art.js): Глеб, Бадди сбоку, наёмнички, фон, логотип, сердца
  var artImg = null, ART = null;
  function artOk() { return !!(ART && artImg && artImg.complete && artImg.naturalWidth); }
  function art(name, x, y, flip, col) {   // по точке привязки (ноги), лист смотрит вправо
    var r = ART && ART[name]; if (!r || !artOk()) return null;
    var w = r[2], h = r[3], dx = Math.round(flip ? x - (w - r[4]) : x - r[4]), dy = Math.round(y - r[5]);
    if (!col) { bx.save(); if (flip) { bx.translate(dx * 2 + w, 0); bx.scale(-1, 1); } bx.drawImage(artImg, r[0], r[1], w, h, dx, dy, w, h); bx.restore(); }
    else tintImg(artImg, r, dx, dy, w, h, flip, col);
    return [dx, dy, w, h];
  }
  function tintImg(img, r, x, y, w, h, flip, col) {
    if (!tintC) { tintC = document.createElement('canvas'); tintX = tintC.getContext('2d'); }
    tintC.width = w; tintC.height = h; tintX.imageSmoothingEnabled = false; tintX.clearRect(0, 0, w, h); tintX.save(); if (flip) { tintX.translate(w, 0); tintX.scale(-1, 1); } tintX.drawImage(img, r[0], r[1], r[2], r[3], 0, 0, w, h); tintX.restore();
    if (col === '#ffffff') { tintX.globalCompositeOperation = 'source-atop'; tintX.fillStyle = col; tintX.fillRect(0, 0, w, h); }
    else { tintX.globalCompositeOperation = 'multiply'; tintX.fillStyle = col; tintX.fillRect(0, 0, w, h); tintX.globalCompositeOperation = 'destination-in'; tintX.save(); if (flip) { tintX.translate(w, 0); tintX.scale(-1, 1); } tintX.drawImage(img, r[0], r[1], r[2], r[3], 0, 0, w, h); tintX.restore(); }
    tintX.globalCompositeOperation = 'source-over'; bx.drawImage(tintC, x, y);
  }
  var tintC = null, tintX = null;
  function tint(name, x, y, w, h, flip, col) {   // покрасить силуэт (вспышка удара / красный Воук)
    var r = ATLAS[name]; if (!tintC) { tintC = document.createElement('canvas'); tintX = tintC.getContext('2d'); }
    tintC.width = w; tintC.height = h; tintX.imageSmoothingEnabled = false; tintX.clearRect(0, 0, w, h); tintX.save(); if (flip) { tintX.translate(w, 0); tintX.scale(-1, 1); }
    tintX.drawImage(atlasImg, r[0], r[1], r[2], r[3], 0, 0, w, h); tintX.restore();
    if (col === '#ffffff') { tintX.globalCompositeOperation = 'source-atop'; tintX.fillStyle = col; tintX.fillRect(0, 0, w, h); }   /* вспышка удара — белый силуэт */
    else { tintX.globalCompositeOperation = 'multiply'; tintX.fillStyle = col; tintX.fillRect(0, 0, w, h); tintX.globalCompositeOperation = 'destination-in'; tintX.save(); if (flip) { tintX.translate(w, 0); tintX.scale(-1, 1); } tintX.drawImage(atlasImg, r[0], r[1], r[2], r[3], 0, 0, w, h); tintX.restore(); }   /* перекрасить только белые линии, чёрное остаётся чёрным */
    tintX.globalCompositeOperation = 'source-over';
    bx.drawImage(tintC, x, y);
  }

  // ---------------------------------------------------------------- баланс
  var ROUNDS = [
    { hp: 40, walk: 70, gap: [0.7, 1.1], moves: ['punch', 'slash', 'slam', 'tail', 'upper'], tired: 0.45, minions: 0 },   /* новые: хвост-подсечка (за спиной), подброс (над головой) */
    { hp: 52, walk: 88, gap: [0.55, 0.9], moves: ['punch', 'slash', 'slam', 'knives', 'summon', 'tail', 'upper', 'trap'], tired: 0.3, minions: 2 },   /* новая: тень-капкан (издалека, против лечения и стояния на месте) */
    { hp: 64, walk: 104, gap: [0.42, 0.75], moves: ['punch', 'slash', 'slam', 'knives', 'summon', 'blaster', 'dash', 'tail', 'upper', 'trap', 'warp'], tired: 0.2, minions: 3 }   /* новая: нырок за спину; под Воуком ещё кровавый дождь (rain) */
  ];
  var PL = { hbH: 72, hp: 5, spd: 160, acc: 1700, jump: 440, g: 1450, gFall: 1900, dash: 400, dashT: 0.17, dashCd: 0.42, iDash: 0.16 };
  var DMG = { s1: 1, s2: 1, s3: 2, up: 1.2, pogo: 1.4, beam: 5, knife: 1.5 };

  // ---------------------------------------------------------------- реплики (портрет Бадди в окошке)
  var TXT = {
    // приставка: «@x» — говорит Глеб (n спокоен, a злится, s в шоке, w хмурится, m ухмыляется); «#x» — эмоция Бадди (n, y хитрый, a злится, w устал, k подмигнул, h весёлый) или Воука (n, r ярость, x оскал)
    intro: [_L('#hГлеб. Это опять я. Не бойся — это тренировка.'), _L('@nТренировка? В компьютере?'), _L('#nТретья ночь будет другой. Они будут бить, а не пугать.'), _L('@sБить?!'), _L('#yБей. Уходи рывком. Накопишь заряд — свети. Держи свет — лечись.'), _L('#kИ не жалей меня. Я выдержу.'), _L('@aЛадно. Сам напросился.')],
    r2: [_L('#yНеплохо. А теперь — с подмогой.'), _L('#hМои зрители тоже хотят на ринг.'), _L('@wИх там... много.')],
    r3: [_L('#nПоследний раунд.'), _L('#wЕсли что-то пойдёт не так — бей сильнее. Не останавливайся.'), _L('@w«Не так» — это как?')],
    voke: [_L('#rЭТО УЖЕ НЕ ТРЕНИРОВКА.'), _L('#xДАЙ МНЕ ПОСМОТРЕТЬ НА ТВОЁ ЛИЦО, ГЛЕБ.'), _L('@sБадди?.. Это не ты.')],
    lostRound: [[_L('#nВставай. Ещё раз.')], [_L('#yРывок — твой друг. Сквозь удар — можно.')], [_L('#aНе жадничай. Удар-два — и назад.')]],
    win: [_L('#w...Он опять лез через меня. Ты его выбил.'), _L('@sЭто был Воук? Здесь?'), _L('#nНочью он не будет играть по правилам. И я не смогу помочь.'), _L('#yСвети ему в лицо. Он этого не любит.'), _L('#kИди. Я буду рядом. В мониторе.'), _L('@mПонял. Свечу в лицо.')],
    over: [_L('#nНичего. Это тренировка — тут можно проиграть. Ночью — нельзя.'), _L('@wЕщё раз. Я понял, где ошибся.')],   /* проигрыш Бадди (раунды 1–3): он учит, а не жалуется */
    overVoke: [_L('@sОн... сильнее, чем я думал.'), _L('#wВоук не будет ждать, пока ты встанешь. Давай заново.')]   /* проиграл Воуку: удивляется Глеб, Бадди отвечает */
  };

  // ---------------------------------------------------------------- состояние раунда
  function newPlayer() { return { x: 170, y: FLOOR, vx: 0, vy: 0, face: 1, ground: true, coyote: 0, jbuf: 0, hp: PL.hp, inv: 0, dashT: 0, dashCd: 0, airDash: true, atk: null, combo: 0, comboT: 0, energy: 0, heal: 0, lHold: 0, hurtT: 0, step: 0, dead: false, perfectT: 0, trail: [] }; }
  function newBoss(r) { var R = ROUNDS[r]; return { x: 470, y: FLOOR, vy: 0, face: -1, hp: R.hp, max: R.hp, st: 'idle', t: 0, next: 1.0, last: '', streak: 0, poise: 0, hurt: 0, flash: 0, hits: [], air: false, voke: false, afterimg: [], dead: false, k: 0 }; }
  function startRound(r) {
    G.dlg = null; G.chainT = null; G.round = r; G.p = newPlayer(); G.b = newBoss(r); G.fx = []; G.proj = []; G.minions = []; G.traps = []; G.rain = []; G.waves = []; G.blasters = []; G.spect = makeSpect(); G.hitstop = 0; G.slow = 0;
    G.mode = 'roundIn'; G.rt = 0; music('amb');   /* реплики и выход на ринг — под эмбиент, трек боя стартует с «БОЙ» */
    var lines = r === 0 ? (G.introDone ? null : TXT.intro) : r === 1 ? TXT.r2 : TXT.r3;
    if (lines && !(G.retry && r > 0)) { if (G.fadeIn > 0) G.sayAfterFade = lines; else say(lines); } G.entr = !G.retry && !!ART && !!ART.b_drop0; if (G.entr) { G.b.y = -400; G.b.intro = 'b_drop0'; } G.retry = false;
    if (r === 0) G.introDone = true;
  }
  function introTick() {   // выход на ринг: Бадди падает сверху и проламывает пол, Глеб зажигает клинок
    var b = G.b, p = G.p, t = G.rt; if (!G.entr) return;
    if (t < 0.6) { var u = 1 - t / 0.6; b.y = FLOOR - u * u * 380; b.intro = 'b_drop0'; }
    else { b.y = FLOOR; if (!b.landed) { b.landed = true; S.bossDrop(); G.shake = 0.35; fxDust(b.x - 34, FLOOR); fxDust(b.x + 34, FLOOR); }
      b.intro = t < 0.72 ? 'b_drop1' : t < 0.84 ? 'b_drop2' : t < 1.2 ? 'b_drop3' : null; }
    p.intro = t > 0.2 && t < 1.75 ? 'g_ign' + Math.min(3, Math.floor((t - 0.2) / 0.3)) : null;
    if (t > 0.5 && !p.ignSnd) { p.ignSnd = true; S.ignite(); }
  }
  function makeSpect() { var a = []; for (var i = 0; i < 14; i++) a.push({ x: 40 + i * 43 + (Math.random() - 0.5) * 14, y: 250 + (i % 2) * 6, ph: Math.random() * 6, used: false }); return a; }

  // ---------------------------------------------------------------- диалог (окошко BADDY.EXE снизу)
  function say(lines, cb) {   // «@x» — говорит Глеб с эмоцией x, «#x» — эмоция Бадди (Воука), без приставки — нейтрально
    var vk = lines === TXT.voke, pre = function (l) { var c = l.charAt(0); return c === '@' || c === '#'; };
    G.dlg = { lines: lines.map(function (l) { return pre(l) ? l.slice(2) : l; }), who: lines.map(function (l) { return l.charAt(0) === '@' ? 'g' : vk ? 'v' : 'b'; }), emo: lines.map(function (l) { return pre(l) ? l.charAt(1) : 'n'; }), i: 0, n: 0, cb: cb || null, blip: 0, voke: vk }; }
  function dlgUpdate(dt) {
    var D = G.dlg; if (!D) return false; var s = D.lines[D.i] || '';
    if (D.n < s.length) { D.n = Math.min(s.length, D.n + dt * 42); D.blip -= dt; if (D.blip <= 0) { D.blip = 0.06; S.blip(); } }
    if (pressed.confirm || pressed.attack) { if (D.n < s.length) D.n = s.length; else { D.i++; D.n = 0; if (D.i >= D.lines.length) { G.dlg = null; if (D.cb) D.cb(); } } }
    return true;
  }

  // ---------------------------------------------------------------- обновление
  function update(dt) {
    G.t += dt; if (G.shake > 0) G.shake -= dt; if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 3); if (G.glitch > 0) G.glitch -= dt;
    if (G.crt) { G.crt.t += dt; if (G.crt.mode === 'on' && G.crt.t > 0.7) { G.crt = null; } else if (G.crt && G.crt.mode === 'off' && G.crt.t > 0.55) { finish(); return; } }
    if (keys.Escape) { G.escT = (G.escT || 0) + dt; if (G.escT >= ESC_HOLD) { G.escT = 0; escSwallow = true; G.result = G.result || { quit: true }; exit(); return; } } else G.escT = 0;   /* как в тетрисе и бою с Бадихоррором: 1.2 с */
    if (G.mode === 'boot') { G.bt += dt; if (G.bt > 1.6 || pressed.confirm) { G.mode = 'title'; G.sel = 0; music('menu'); } return; }
    if (G.mode === 'title') {
      if (pressed.up || pressed.left) { G.sel = (G.sel + 2) % 3; S.move(); } if (pressed.down || pressed.right) { G.sel = (G.sel + 1) % 3; S.move(); }
      if (pressed.confirm || pressed.attack) { S.ok(); if (G.sel === 0) { G.lives = 3; G.deaths = 0; startRound(0); } else if (G.sel === 1) G.mode = 'help'; else { G.result = { quit: true }; exit(); } }
      if (pressed.cancel) { G.result = { quit: true }; exit(); }
      return; }
    if (G.mode === 'help') { if (pressed.confirm || pressed.cancel || pressed.attack) { S.ok(); G.mode = 'title'; } return; }
    if (G.mode === 'over') { G.ot += dt; if (dlgUpdate(dt)) return; if (G.ot > 1.0) { G.osel = G.osel || 0; if (pressed.up || pressed.down || pressed.left || pressed.right) { G.osel = 1 - G.osel; S.move(); }   /* ЕЩЁ РАЗ / ВЫЙТИ — выбор, как в меню */
      if (pressed.confirm || pressed.attack) { S.ok(); if (G.osel === 0) { G.lives = 3; startRound(0); } else { G.result = { lost: true }; exit(); } } else if (pressed.cancel) { G.result = { lost: true }; exit(); } } return; }
    if (dlgUpdate(dt)) { if (G.mode === 'play') { /* реплика посреди боя (Воук) — бой на паузе */ } return; }
    if (G.fadeIn > 0) { G.fadeIn -= dt; if (G.fadeIn <= 0 && G.sayAfterFade) { var sa = G.sayAfterFade; G.sayAfterFade = null; say(sa); return; } }
    if (G.mode === 'roundIn' && (G.fadeIn > 0 || G.sayAfterFade)) { tickFx(dt); playerTick(dt, true); return; }   // ждём, пока проявится экран
    if (G.mode === 'roundIn') { G.rt += dt; introTick(); if (G.rt > 0.05 && !G.rIn1) { G.rIn1 = true; S.round(); } if (G.rt > 1.3 && !G.rIn2) { G.rIn2 = true; S.fight(); music('fight'); } if (G.rt > 1.9) { G.mode = 'play'; G.rIn1 = G.rIn2 = false; G.b.intro = null; G.p.intro = null; G.b.y = FLOOR; } tickFx(dt); playerTick(dt, true); return; }
    if (G.mode === 'ko') { G.kt += dt; tickFx(dt); playerTick(dt * 0.3, true); bossVisualTick(dt);
      var koEnd = G.koYou ? 2.4 : 2.6; if (G.kt > koEnd - 0.6) G.fadeOut = Math.min(1, (G.kt - (koEnd - 0.6)) / 0.6);   /* экран гаснет пиксельной решёткой */
      if (G.kt > koEnd && !G.koNext) { G.koNext = true; G.fadeOut = 0; if (!(G.koYou && G.lives <= 0) && !(!G.koYou && G.round >= 2)) G.fadeIn = 0.7; afterKO(); } return; }
    if (G.mode === 'end') { G.et += dt; if (!G.dlg && G.et > 1.2 && !G.endTalked) { G.endTalked = true; music('amb'); say(TXT.win, function () { G.endDone = true; music('menu'); }); } if (G.endDone && (pressed.confirm || pressed.attack)) { G.result = { won: true, deaths: G.deaths }; exit(); } return; }
    if (G.hype > 0) G.hype -= dt;
    if (G.mode !== 'play') return;
    if (G.hitstop > 0) { G.hitstop -= dt; return; }
    var sd = G.slow > 0 ? dt * 0.35 : dt; if (G.slow > 0) G.slow -= dt;
    playerTick(sd, false); bossTick(sd); projTick(sd); minionTick(sd); tickFx(sd);
    if (G.god) G.p.hp = PL.hp;
    if (G.p.hp <= 0 && !G.p.dead) koPlayer();
    else if (G.b.hp <= 0 && !G.b.dead) koBoss();
  }

  // ---------------------------------------------------------------- Глеб
  function playerTick(dt, locked) {
    var p = G.p; if (!p) return;
    if (p.inv > 0) p.inv -= dt; if (p.dashCd > 0) p.dashCd -= dt; if (p.landT > 0) p.landT -= dt; if (p.beamT > 0) p.beamT -= dt; if (p.getupT > 0) { p.getupT -= dt; locked = true; } if (p.comboT > 0) p.comboT -= dt; else p.combo = 0; if (p.hurtT > 0) p.hurtT -= dt; if (p.perfectT > 0) p.perfectT -= dt;
    if (p.dead) { p.vy += PL.g * dt; p.y = Math.min(FLOOR, p.y + p.vy * dt); p.x += p.vx * dt; p.vx *= 0.92; return; }
    var L = !locked && (keys.ArrowLeft || keys.KeyA), R = !locked && (keys.ArrowRight || keys.KeyD), U = !locked && (keys.ArrowUp || keys.KeyW), Dn = !locked && (keys.ArrowDown || keys.KeyS);
    // ввод заранее (буфер)
    if (!locked) { if (pressed.jump) p.jbuf = 0.15; if (pressed.attack) p.abuf = 0.2; if (pressed.dash) p.dbuf = 0.15; }   /* буфер щедрее: нажатие чуть раньше времени не теряется */
    p.jbuf = Math.max(0, (p.jbuf || 0) - dt); p.abuf = Math.max(0, (p.abuf || 0) - dt); p.dbuf = Math.max(0, (p.dbuf || 0) - dt);
    // лечение / луч (L): держать на земле — лечение; отпустить быстро — луч
    var lDown = !locked && (keys.KeyL || keys.KeyE || keys.KeyV);
    if (lDown) { p.lHold += dt; if (p.lHold > 0.22 && p.ground && p.energy >= 1 && p.hp < PL.hp && !p.atk && p.dashT <= 0) { if (p.heal === 0) S.healCharge(); p.heal += dt; p.vx *= 0.8; if (p.heal >= 0.85) { p.heal = 0; p.lHold = -99; p.energy -= 1; p.hp = Math.min(PL.hp, p.hp + 1); S.heal(); if (artOk() && ART.hl4) G.fx.push({ k: 'seq', fr: ['hl4', 'hl4', 'hl5', 'hl5'], x: p.x, y: p.y - 34, t: 0.4, max: 0.4 }); else fxRing(p.x, p.y - 30, '#50e8ff'); } } }
    else { if (p.lHold > 0 && p.lHold <= 0.22 && p.energy >= 1 && !p.atk) fireBeam(); p.lHold = 0; p.heal = 0; }
    var healing = p.heal > 0;
    // рывок
    if (p.dbuf > 0 && p.dashCd <= 0 && (p.ground || p.airDash) && !healing) { p.dbuf = 0; p.dashT = PL.dashT; p.dashCd = PL.dashCd; p.inv = Math.max(p.inv, PL.iDash); if (!p.ground) p.airDash = false; p.vy = 0; p.atk = null; p.dashFace = R ? 1 : L ? -1 : p.face; p.face = p.dashFace; S.dash(); p.dashPerf = 0.13; }
    if (p.dashT > 0) { p.dashT -= dt; p.x += p.dashFace * PL.dash * dt; p.trail.push({ x: p.x, y: p.y, f: p.face, t: 0.18 }); if (p.dashPerf > 0) p.dashPerf -= dt; }
    else {
      var want = healing ? 0 : (R ? 1 : 0) - (L ? 1 : 0), atkSlow = p.atk && p.ground ? 0.35 : 1;
      var tv = want * PL.spd * atkSlow; p.vx += Math.sign(tv - p.vx) * Math.min(Math.abs(tv - p.vx), PL.acc * dt * (p.ground ? 1 : 0.7));
      if (want && !p.atk) p.face = want;
      // прыжок: койот, буфер, высота от длительности
      if (p.ground) { p.coyote = 0.09; p.airDash = true; } else p.coyote -= dt;
      if (p.jbuf > 0 && p.coyote > 0 && !healing) { p.vy = -PL.jump; p.ground = false; p.coyote = 0; p.jbuf = 0; S.jump(); }
      var jh = !locked && (keys.Space || keys.KeyZ);
      if (!p.ground) { p.vy += (p.vy < 0 && jh ? PL.g : PL.gFall) * dt; if (p.vy < 0 && !jh) p.vy += PL.gFall * 1.4 * dt; p.vy = Math.min(p.vy, 720); }
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (p.y >= FLOOR) { if (!p.ground && p.vy > 200) { S.land(); fxDust(p.x, FLOOR); p.landT = 0.12; } p.y = FLOOR; p.vy = 0; p.ground = true; } else p.ground = false;
    p.x = Math.max(AL + 10, Math.min(AR - 10, p.x));
    // тело босса: не пройти насквозь (кроме рывка)
    var b = G.b; if (b && !b.dead && !b.sunk && p.dashT <= 0 && Math.abs(p.y - b.y) < 120 && !b.air) { var dx = p.x - b.x; if (Math.abs(dx) < 34) { p.x = b.x + (dx >= 0 ? 34 : -34); p.x = Math.max(AL + 10, Math.min(AR - 10, p.x)); } }
    // удар
    if (p.abuf > 0 && !p.atk && p.dashT <= 0 && !healing) { p.abuf = 0;
      var kind = U ? 'up' : (Dn && !p.ground) ? 'down' : null;
      if (!kind) { p.combo = p.comboT > 0 ? Math.min(3, p.combo + 1) : 1; kind = 's' + p.combo; p.comboT = 0.55; if (p.combo === 3) p.comboT = 0; }
      p.atk = { k: kind, t: 0, dur: kind === 's3' ? 0.42 : kind === 'up' ? 0.36 : 0.26, hitIds: {} };   /* удар вверх — дольше: иначе спам им выгоднее комбо */   /* после третьего удара — пауза дольше: закликать не выйдет */ if (kind === 's3') S.heavy(); else S.slash(p.combo || 1);
      if (kind === 's3' && p.ground) p.vx = p.face * 220;
    }
    if (p.atk) { var a = p.atk; a.t += dt; if (a.t > 0.04 && a.t < (a.k === 's3' ? 0.18 : 0.13)) playerHit(a); if (a.t >= a.dur) p.atk = null; }
    if (Math.abs(p.vx) > 20 && p.ground) p.step += dt * Math.abs(p.vx) / 30;
    for (var i = p.trail.length - 1; i >= 0; i--) { p.trail[i].t -= dt; if (p.trail[i].t <= 0) p.trail.splice(i, 1); }
  }
  function atkBox(a) { var p = G.p, f = p.face;
    if (a.k === 'up') return [p.x - 26, p.y - 104, 52, 56];
    if (a.k === 'down') return [p.x - 24, p.y - 6, 48, 46];
    var w = a.k === 's3' ? 66 : 54; return [f > 0 ? p.x + 6 : p.x - 6 - w, p.y - 58, w, 44]; }
  function ov(a, b) { return a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1]; }
  function bossBox(b) { return [b.x - 34, b.y - 150, 68, 150]; }
  function pBox(p) { return [p.x - 10, p.y - PL.hbH, 20, PL.hbH]; }
  // попадание удара Бадди — только по нарисованному: прямоугольник удара ограничивает зону, а урон — если Глеб касается непрозрачных пикселей
  // текущего кадра (раньше прямоугольники торчали за кулак/хвост на 20–60 px — били «воздухом»)
  var MASK = {}, maskC = null;
  function artMask(name) {
    if (MASK[name] !== undefined) return MASK[name]; var r = ART && ART[name]; if (!r || !artOk()) return null;
    try { if (!maskC) maskC = document.createElement('canvas'); maskC.width = r[2]; maskC.height = r[3]; var x = maskC.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, r[2], r[3]); x.drawImage(artImg, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
      var d = x.getImageData(0, 0, r[2], r[3]).data, m = new Uint8Array(r[2] * r[3]); for (var i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 100 ? 1 : 0; MASK[name] = m; } catch (e) { MASK[name] = null; }
    return MASK[name]; }
  function bossDrawn() { var b = G.b, bn = b.intro || bossArt(); if (!bn || !ART[bn]) return null;
    return { n: bn, x: b.x, y: b.y + (b.st === 'warp' && b.wsink > 0 ? Math.round(b.wsink * 150) : 0), flip: (b.face < 0) !== (b.st === 'tail' && !/_tail$/.test(bn)) }; }
  function spriteTouch(box) {   // box — в координатах экрана; true, если в нём есть непрозрачный пиксель текущего кадра Бадди
    if (!artOk()) return true; var D = bossDrawn(); if (!D) return true; var r = ART[D.n], m = artMask(D.n); if (!m) return true;
    var w = r[2], h = r[3], dx = Math.round(D.flip ? D.x - (w - r[4]) : D.x - r[4]), dy = Math.round(D.y - r[5]);
    var x0 = Math.max(0, Math.floor(box[0] - dx)), x1 = Math.min(w, Math.ceil(box[0] + box[2] - dx)), y0 = Math.max(0, Math.floor(box[1] - dy)), y1 = Math.min(h, Math.ceil(box[1] + box[3] - dy));
    for (var yy = y0; yy < y1; yy++) for (var xx = x0; xx < x1; xx++) if (m[yy * w + (D.flip ? w - 1 - xx : xx)]) return true;
    return false; }
  function bossStrike(hb) {   // удар Бадди задел Глеба: в зоне удара И по пикселям кадра (2 px допуска)
    var pb = pBox(G.p); if (hb && !ov(hb, pb)) return false;
    var q = [pb[0] - 2, pb[1] - 2, pb[2] + 4, pb[3] + 4]; if (hb) { var x0 = Math.max(q[0], hb[0]), y0 = Math.max(q[1], hb[1]), x1 = Math.min(q[0] + q[2], hb[0] + hb[2]), y1 = Math.min(q[1] + q[3], hb[1] + hb[3]); q = [x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0)]; }
    return spriteTouch(q); }   /* куда можно попасть по Глебу: по росту спрайта (стоит ~85 px, в ударе/беге ~70–77) */
  function playerHit(a) {
    var p = G.p, box = atkBox(a), dmg = DMG[a.k === 'down' ? 'pogo' : a.k] || 1, hitAny = false;
    var b = G.b; if (b && !b.dead && !b.sunk && !a.hitIds.boss && ov(box, bossBox(b))) { a.hitIds.boss = true; damageBoss(dmg, a.k); hitAny = true; }
    G.minions.forEach(function (m, i) { if (m.dead || a.hitIds['m' + m.id] || m.st === 'bg' || m.st === 'leap') return; if (ov(box, [m.x - 13, m.y - 40, 26, 40])) { a.hitIds['m' + m.id] = true; m.hp -= dmg; m.hurt = 0.15; m.atk = null; m.cd = 0.6; m.vx = p.face * 160; hitAny = true; S.hit(); gainEnergy(0.2); if (m.hp <= 0) killMinion(m); } });
    G.proj.forEach(function (q) { if (q.dead || q.refl || q.passed || a.hitIds['p' + q.id]) return; if (ov(box, [q.x - 8, q.y - 5, 16, 10])) { a.hitIds['p' + q.id] = true; hitAny = true; parryKnife(q, a); } });
    if (hitAny && a.k === 'down') { p.vy = -390; p.airDash = true; S.pogo(); }
    if (hitAny && a.k !== 'down') { p.vx -= p.face * 60; }
  }
  // ножи: отбил рано — нож просто сбит вверх, урона нет; отбил в последний миг (нож уже почти в Глебе) — летит точно в Бадди;
  // весь веер точно (он прилетает разом, так что это один взмах в последний миг) — КОНТРА: ножи бьют сильнее, первый попавший сбивает Бадди с ног
  var PARRY_PERF = 0.05;   /* «последний миг»: до Глеба ножу осталось лететь меньше 0.075 с (по времени, а не по пикселям: вблизи ножи летят медленнее) */
  function parryKnife(q, a) { var p = G.p, b = G.b, perf = a.k !== 'down' && Math.max(0, Math.abs(q.x - p.x) - 17) / Math.max(1, Math.abs(q.vx)) < PARRY_PERF;
    q.refl = true;
    if (!perf) { q.weak = true; if (q.vol) q.vol.weak = true; q.vx = -q.vx * 0.3; q.vy = -260 - Math.random() * 60; S.deflect(); gainEnergy(0.08); fxSpark(q.x, q.y, '#9a9a9a'); return; }   /* рано — сбил в сторону, нож падает */
    var tx = b && !b.dead ? b.x : (q.vx > 0 ? AL : AR), sp = Math.abs(q.vx) * 1.5, tt = Math.max(0.08, Math.abs(tx - q.x) / sp);
    q.vx = (tx >= q.x ? 1 : -1) * sp; q.vy = b && !b.dead ? ((b.y - 90) - q.y) / tt : 0;   /* точно — прямо Бадди в грудь */
    S.deflect(); gainEnergy(0.25); fxSpark(q.x, q.y, '#ffd040'); if (!a.perfFx) { a.perfFx = true; S.perfect(); fxRing(q.x, q.y, '#ffd040'); G.hitstop = Math.max(G.hitstop, 0.05); }
    var V = q.vol; if (V) { V.perf++; if (V.perf >= V.n && !V.weak) {   /* весь веер — точно: КОНТРА */
      G.proj.forEach(function (k) { if (k.vol === V) k.contra = true; }); G.fx.push({ k: 'txt', s: _L('КОНТРА!'), x: p.x, y: p.y - 100, t: 0.9, max: 0.9, col: '#ff6030' }); G.slow = Math.max(G.slow, 0.3); } }
  }
  function gainEnergy(v) { var p = G.p; var was = Math.floor(p.energy); p.energy = Math.min(3, p.energy + v); if (Math.floor(p.energy) > was) { fxRing(p.x, p.y - 30, '#ffd040'); S.charge(); } }   /* ячейка заряда полная — звон */
  function fireBeam() { var p = G.p; p.energy -= 1; S.beam(); G.shake = 0.12; p.beamT = 0.3;
    var y = p.y - 36, x0 = p.x + p.face * 12, x1 = p.face > 0 ? AR : AL; G.fx.push({ k: 'beam', x0: x0, x1: x1, y: y, t: 0.28, max: 0.28 });
    var box = [Math.min(x0, x1), y - 16, Math.abs(x1 - x0), 32];
    if (G.b && !G.b.dead && ov(box, bossBox(G.b))) damageBoss(DMG.beam, 'beam', G.b.x - p.face * 30, y + 8);
    G.minions.forEach(function (m) { if (!m.dead && m.st !== 'bg' && ov(box, [m.x - 13, m.y - 40, 26, 40])) killMinion(m); });
    G.proj.forEach(function (q) { if (ov(box, [q.x - 8, q.y - 5, 16, 10])) q.dead = true; });
  }
  function hurtPlayer(n, fromX) {
    var p = G.p; if (p.inv > 0 || p.dead) {
      if (p.dashT > 0 && p.dashPerf > 0 && !p.perfDone) { p.perfDone = true; p.perfectT = 0.7; G.slow = 0.4; gainEnergy(0.6); S.perfect(); fxRing(p.x, p.y - 30, '#ffd040'); fxSpr('fx_star', p.x, p.y - 40, 1.2, 0.35, false, '#ffd040'); setTimeout(function () { if (G.p) G.p.perfDone = false; }, 400); }   /* рывок сквозь удар впритык */
      return false; }
    p.hp -= n; if (p.hp === 1) setTimeout(function () { if (G.on && G.p === p && p.hp === 1) S.lowHp(); }, 350);   /* последнее сердце — тревожный сигнал */
    p.inv = 0.8; p.hurtT = 0.35; p.atk = null; p.heal = 0; p.vx = (p.x < fromX ? -1 : 1) * 260; p.vy = -220; p.ground = false; G.shake = 0.3; G.hitstop = 0.08; G.flash = 0.16; S.hurt(); fxSpark(p.x, p.y - 30, '#ff3040'); fxSpr('fx_star', p.x, p.y - 36, 0.8, 0.2, false, '#ff3040');
    return true; }

  // ---------------------------------------------------------------- Бадихоррор
  function damageBoss(d, k, hx, hy) {   // hx, hy — где вспышка (нож/луч попадают в Бадди, а не у Глеба в руке)
    var b = G.b; if (b.dead || b.sunk) return;   /* ушёл в тень — не достать */ var mul = b.st === 'tired' ? 1.5 : b.st === 'stagger' ? 1.4 : 1;
    b.hp -= d * mul; b.flash = 0.1; b.trail = Math.max(b.trail || 0, b.hp + d * mul); b.trailT = 0.45; if (b.st !== 'stagger' && b.st !== 'tired') b.press = (b.press || 0) + 0.4 * d; if (d * mul >= 2) { if (G.b.voke && !(G.hype > 0)) S.crowd(); G.hype = 0.9; } b.hurt = 0.18; if (!b.air && (b.st === 'idle' || b.st === 'walk' || b.st === 'recover')) b.x += (G.p.x < b.x ? 1 : -1) * (k === 's3' ? 10 : 4); if (b.st !== 'stagger' && b.st !== 'tired') b.poise += d * mul;   /* в оглушении/усталости запас не копится — без цепочки стаггеров */ G.hitstop = k === 's3' || k === 'beam' ? 0.07 : 0.04; S.hit(); if (Math.random() < 0.35) S.bossHurt();
    var fxX = hx != null ? hx : G.p.x + G.p.face * 34, fxY = hy != null ? hy : G.p.y - 28; fxSpark(fxX - G.p.face * 4, fxY - 12, '#ffffff'); fxSpr(k === 's3' || k === 'beam' ? 'fx_hitC' : 'fx_hit', fxX, fxY, k === 's3' ? 0.9 : 0.6, 0.18, G.p.face < 0); gainEnergy(k === 'beam' ? 0 : k === 's3' ? 0.35 : 0.22);
    if (b.poise >= (G.round === 2 ? 22 : 17) && b.st !== 'stagger' && !b.air) { b.poise = 0; setB('stagger', 1.1); S.stagger(); G.shake = 0.2; }
    if (G.round === 2 && !b.voke && b.hp <= b.max * 0.5) vokeTakeover();
  }
  function contraHit() {   // первый нож КОНТРЫ, попавший в Бадди, сбивает его с ног (дальше — свободные удары)
    var b = G.b; if (!b || b.dead || G.contraT > G.t) return; G.contraT = G.t + 1.5;
    S.crowd(); G.hype = 0.9; G.flash = Math.max(G.flash, 0.25); G.shake = 0.3; fxRing(b.x, b.y - 80, '#ff6030'); fxSpr('fx_star', b.x, b.y - 120, 1.2, 0.4, false, '#ffd040');
    if (!b.air && b.st !== 'roar') { b.poise = 0; b.contact = false; b.vx = 0; setB('stagger', 1.3); S.stagger(); } }
  function setB(st, t) { var b = G.b; b.st = st; b.t = 0; b.dur = t || 0; b.hitDone = false; }
  function vokeTakeover() { var b = G.b; G.chainT = G.t; fxSpr('fx_redburst', b.x, FLOOR, 2.2, 0.9); b.voke = true; b.air = false; b.y = FLOOR; b.contact = false; b.vx = 0; G.glitch = 1.2; S.voke(); G.flash = 0.6; G.shake = 0.5; setB('roar', 1.2); music('ambv'); say(TXT.voke, function () { music('fight'); }); }
  function pickMove() {
    var b = G.b, R = ROUNDS[G.round], p = G.p, d = Math.abs(p.x - b.x), M = R.moves.slice(), wts = [];
    M.forEach(function (m) { var w = 1;
      if (m === 'punch') w = d < 140 ? 3 : 0.6; if (m === 'slash') w = d < 190 ? 2.5 : 0.8; if (m === 'slam') w = d > 150 ? 2.2 : 1; if (m === 'knives') w = d > 180 ? 2 : 0.7;
      if (m === 'summon') w = G.minions.filter(function (q) { return !q.dead; }).length < R.minions ? 1.4 : 0; if (m === 'blaster') w = 1.3; if (m === 'dash') w = d > 200 ? 1.8 : 0.8;
      var above = d < 100 && p.y < FLOOR - 24;   /* Глеб в воздухе рядом / над головой */
      if (m === 'tail') w = d < 120 ? 0.7 : 0.1;   /* в основном — ответ, когда Глеб зашёл за спину (см. endMove) */
      if (m === 'upper') w = above ? 4 : d < 90 ? 1.1 : 0.1;
      if (m === 'trap') w = p.heal > 0 ? 5 : d > 160 ? 1.6 : 0.5;   /* лечится / держит дистанцию — капкан под ноги */
      if (m === 'warp') w = d > 220 ? 1.8 : 0.6;
      if ((b.cds || {})[m] > G.t) w = 0;
      if (m === b.last) w *= 0.25; if (b.voke) w *= m === 'blaster' || m === 'dash' ? 1.4 : 1; wts.push(w); });
    if (b.voke) { var rw = (b.cds || {}).rain > G.t || b.last === 'rain' ? 0 : 1.3; M.push('rain'); wts.push(rw); }   /* кровавый дождь — только под Воуком */
    var tot = wts.reduce(function (s, v) { return s + v; }, 0), r = Math.random() * tot; for (var i = 0; i < M.length; i++) { r -= wts[i]; if (r <= 0) return M[i]; } return M[0];
  }
  var WIND = { punch: 0.45, slash: 0.6, slam: 0.42, knives: 0.45, summon: 0.75, blaster: 0.5, dash: 0.55, tail: 0.38, upper: 0.36, trap: 0.5, warp: 0.35, rain: 0.65 };
  var MOVE_CD = { upper: 2, trap: 4.5, warp: 6, rain: 9 };   /* не чаще, чем раз в N с */
  function bossTick(dt) {
    var b = G.b, p = G.p, R = ROUNDS[G.round]; if (!b || b.dead) return; var spd = b.voke ? 1.22 : 1;
    b.t += dt * spd; if (b.flash > 0) b.flash -= dt; if (b.trailT > 0) b.trailT -= dt; else if (b.trail > b.hp) b.trail = Math.max(b.hp, b.trail - b.max * 0.7 * dt); if (b.hurt > 0) b.hurt -= dt; b.k += dt;
    for (var i = b.afterimg.length - 1; i >= 0; i--) { b.afterimg[i].t -= dt; if (b.afterimg[i].t <= 0) b.afterimg.splice(i, 1); }
    var dx = p.x - b.x, dist = Math.abs(dx);
    // против «встал вплотную и закликал»: копит давление от ударов и стояния рядом — и отталкивает (короткий замах, рывком можно увернуться)
    b.press = Math.max(0, (b.press || 0) - dt * 0.9); if (dist < 90 && !p.dead) b.press += dt * 0.55;
    var onHead = dist < 60 && p.y < b.y - 100 && !p.dead && !b.air; if (onHead) b.press += dt * 2.4;   /* против «пого по голове»: Глеб висит над Бадди и бьёт вниз — тот быстро стряхивает его толчком */
    if (b.sunk) b.press = 0;
    if (b.press >= 1.7 && (b.st === 'idle' || b.st === 'walk' || b.st === 'recover') && !b.air) { b.press = 0; setB('shoveW', b.voke ? 0.2 : 0.28); S.wind(); b.flash = 0.1; b.face = dx >= 0 ? 1 : -1; }
    if ((b.st === 'idle' || b.st === 'walk') && dist < 70 && p.y < b.y - 90 && !p.dead && R.moves.indexOf('upper') >= 0 && !((b.cds || {}).upper > G.t)) { b.press = 0; b.last = 'upper'; b.face = dx >= 0 ? 1 : -1; setB('upperW', WIND.upper / (b.voke ? 1.2 : 1)); S.wind(); b.flash = 0.06; }   /* прыгнул на голову — подброс */
    else if (b.st === 'idle' || b.st === 'walk') {
      if (b.st === 'idle' || dist > 70) b.face = dx >= 0 ? 1 : -1;
      b.next -= dt * spd * (dist < 100 ? 1.9 : 1);   /* вплотную Бадди атакует чаще */
      if (dist > 150 && b.next > 0.15) { b.st = 'walk'; b.x += b.face * R.walk * spd * dt; } else b.st = 'idle';
      if (b.next <= 0) { var m = pickMove(); b.last = m; b.streak++; b.face = dx >= 0 ? 1 : -1; setB(m + 'W', WIND[m] / (b.voke ? 1.2 : 1)); S.wind(); b.flash = 0.06; }
    }
    else if (b.st === 'shoveW') { if (b.t >= b.dur) { setB('shove', 0); S.shove(); G.shake = 0.25; fxSpr('fx_dust', b.x, FLOOR, 1.5, 0.35); fxRing(b.x, b.y - 70, b.voke ? '#ff3040' : '#ffffff'); if (Math.abs(p.x - b.x) < 120 && p.y > b.y - 260) { if (hurtPlayer(1, b.x)) { p.vx = (p.x < b.x ? -1 : 1) * 460; p.vy = -300; } }   /* толчок достаёт и над головой (раньше висящий сверху Глеб был вне досягаемости) — увернуться можно рывком */ } }
    else if (b.st === 'shove') { if (b.t > 0.35) endMove(0.3); }
    else if (/W$/.test(b.st)) { if (b.t >= b.dur) startMove(b.st.slice(0, -1)); }
    else moveTick(dt * spd);
    b.x = Math.max(AL + 40, Math.min(AR - 40, b.x));
    // касание тела — урон только в атаке/прыжке/рывке
    if (b.contact && ov(bossBox(b), pBox(p)) && bossStrike(null)) hurtPlayer(1, b.x);
  }
  function endMove(rec) { var b = G.b, R = ROUNDS[G.round], p = G.p; b.contact = false; b.sunk = false;
    if (R.moves.indexOf('tail') >= 0 && b.last !== 'tail' && !p.dead && (p.x - b.x) * b.face < 0 && Math.abs(p.x - b.x) < 150 && p.y > FLOOR - 60 && Math.random() < 0.75) { b.last = 'tail'; setB('tailW', WIND.tail / (b.voke ? 1.2 : 1)); S.wind(); b.flash = 0.06; return; }   /* зашёл за спину во время атаки — хвостом под ноги */
    if (b.streak >= 3 && Math.random() < R.tired && !b.voke) { b.streak = 0; setB('tired', 1.7); S.tired(); return; }
    setB('recover', rec || 0.4); b.next = R.gap[0] + Math.random() * (R.gap[1] - R.gap[0]); }
  function startMove(m) { var b = G.b, p = G.p; setB(m, 0); if (MOVE_CD[m]) { b.cds = b.cds || {}; b.cds[m] = G.t + MOVE_CD[m]; }
    if (m === 'tail') { S.tail(); }
    if (m === 'upper') { S.upper(); if (!(artOk() && ART.b_upper)) G.fx.push({ k: 'pillar', x: b.x + b.face * 20, t: 0.22, max: 0.22, col: b.voke ? '#ff3040' : '#ffffff' }); }
    if (m === 'trap') { S.trapCast(); G.shake = 0.15; fxDust(b.x, FLOOR); G.traps.push({ x: b.x + b.face * 30, t: 0, ph: 'slide' }); if (b.voke) G.traps.push({ x: b.x + b.face * 30, t: 0, ph: 'slide', ahead: true }); }   /* под Воуком — два капкана: под Глебом и на шаг впереди него */
    if (m === 'warp') { S.warpSink(); b.sunk = true; b.wx = b.x; b.contact = false; }
    if (m === 'rain') { S.rainCast(); G.glitch = 0.5; startRain(); }
    if (m === 'punch') { b.vx = b.face * 330; S.punch(); }
    if (m === 'slash') { S.bossSlash(); }
    if (m === 'slam') { b.air = true; b.sx = b.x; b.tx = Math.max(AL + 50, Math.min(AR - 50, p.x)); b.contact = true; S.leap(); }
    if (m === 'knives') { var n = b.voke ? 5 : 3, x0 = b.x + b.face * 40, y0 = b.y - 100, dxk = Math.abs(p.x - x0), Tk = Math.max(0.32, dxk / 330), vxk = Math.max(140, dxk / Tk), V = { n: n, perf: 0, weak: false };
      for (var i = 0; i < n; i++) { var yT = FLOOR - 36 + (i - (n - 1) / 2) * (b.voke ? 8 : 14);   /* веер по высоте: 3 ножа — грудь ±14 px, 5 ножей — ±16 px: весь веер помещается в один взмах */
        G.proj.push({ id: ++G.pid, k: 'knife', x: x0, y: y0, vx: b.face * vxk, vy: (yT - y0 - 30 * Tk * Tk) / Tk, t: 0, dead: false, refl: false, vol: V }); } S.knife(); }   /* прыжок — веер проходит под ногами; рывок — сквозь */
    if (m === 'summon') { summonMinions(); S.summon(); }
    if (m === 'blaster') { var hi = Math.random() < 0.5; var side = p.x < W / 2 ? 1 : -1; G.blasters.push({ x: side > 0 ? AR - 20 : AL + 20, dir: -side, y: hi ? FLOOR - 92 : FLOOR - 18, t: 0, fire: false }); if (b.voke) G.blasters.push({ x: side > 0 ? AL + 20 : AR - 20, dir: side, y: hi ? FLOOR - 18 : FLOOR - 92, t: -0.45, fire: false }); S.blasterCharge(); }
    if (m === 'dash') { b.vx = b.face * 620; b.contact = true; S.bossDash(); }
  }
  function moveTick(dt) {
    var b = G.b, p = G.p;
    if (b.st === 'punch') { b.x += b.vx * dt; b.vx *= Math.pow(0.02, dt); var hb = [b.face > 0 ? b.x + 20 : b.x - 80, b.y - 110, 60, 50]; if (b.t > 0.05 && b.t < 0.28 && bossStrike(hb)) hurtPlayer(1, b.x); if (b.t > 0.4) endMove(0.45); }
    else if (b.st === 'slash') { var hs = [b.face > 0 ? b.x : b.x - 170, b.y - 70, 170, 64]; if (b.t > 0.04 && b.t < 0.2 && bossStrike(hs)) hurtPlayer(1, b.x); if (b.t < 0.2 && !artOk()) G.fx.push({ k: 'arc', x: b.x, y: b.y - 40, f: b.face, t: 0.12, max: 0.12 }); if (b.t > 0.5) endMove(0.55); }
    else if (b.st === 'slam') { var T = 0.7, u = Math.min(1, b.t / T); b.x = b.sx + (b.tx - b.sx) * u; b.y = FLOOR - Math.sin(u * Math.PI) * 170; b.face = p.x >= b.x ? 1 : -1;
      if (u >= 1) { b.y = FLOOR; b.air = false; b.contact = false; S.slam(); G.shake = 0.35; fxDust(b.x, FLOOR); fxDust(b.x - 30, FLOOR); fxDust(b.x + 30, FLOOR); fxSpr('fx_dust', b.x, FLOOR, 1.4, 0.4); G.waves.push({ x: b.x, dir: 1, t: 0 }, { x: b.x, dir: -1, t: 0 }); if (G.b.voke) setTimeout(function () { if (G.b && G.mode === 'play') G.waves.push({ x: G.b.x, dir: 1, t: 0 }, { x: G.b.x, dir: -1, t: 0 }); }, 260); endMove(0.55); } }
    else if (b.st === 'knives') { if (b.t > 0.35) endMove(0.35); }
    else if (b.st === 'summon') { if (b.t > 0.5) endMove(0.3); }
    else if (b.st === 'blaster') { if (b.t > 0.9) endMove(0.3); }
    else if (b.st === 'dash') { b.x += b.vx * dt; b.afterimg.push({ x: b.x, f: b.face, t: 0.25 }); if (b.x <= AL + 41 || b.x >= AR - 41 || b.t > 0.9) { b.vx = 0; endMove(0.5); } }
    else if (b.st === 'tail') { var f = b.face, ht = f > 0 ? [b.x - 150, b.y - 38, 190, 38] : [b.x - 40, b.y - 38, 190, 38]; if (b.t > 0.03 && b.t < 0.2 && bossStrike(ht)) hurtPlayer(1, b.x); if (b.t < 0.05 && !b.sweepFx) { b.sweepFx = true; if (!(artOk() && ART.b_tail)) G.fx.push({ k: 'sweep', x: b.x, f: -f, t: 0.2, max: 0.2, col: b.voke ? '#ff3040' : '#ffffff' }); } if (b.t > 0.42) { b.sweepFx = false; endMove(0.45); } }   /* хвост — низко, за спину: перепрыгнуть или рывок */
    else if (b.st === 'upper') { var hu = [b.x + b.face * 20 - 55, b.y - 250, 110, 210]; if (b.t > 0.04 && b.t < 0.2 && bossStrike(hu)) { if (hurtPlayer(1, b.x)) p.vy = -380; } if (b.t > 0.45) endMove(0.5); }   /* столб над головой и вплотную перед ним: отойти или рывок */
    else if (b.st === 'trap') { if (b.t > 0.5) endMove(0.5); }
    else if (b.st === 'warp') { var wt = b.t;
      if (wt < 0.3) { b.wsink = wt / 0.3; }   /* уходит в свою тень */
      else if (wt < 0.75) { b.wsink = 1; if (wt < 0.6) { var behind = p.x - p.face * 48; if (behind < AL + 40 || behind > AR - 40) behind = p.x + p.face * 48; b.wtx = Math.max(AL + 40, Math.min(AR - 40, behind)); } if (Math.abs(b.wtx - b.wx) > 2) b.wdir = b.wtx > b.wx ? 1 : -1; b.wx += Math.sign(b.wtx - b.wx) * Math.min(Math.abs(b.wtx - b.wx), 900 * dt); }   /* тень скользит Глебу за спину; за 0.15 с до выхода цель уже не меняется */
      else if (wt < 1.11) { if (!b.wout) { b.wout = true; b.x = b.wtx; b.wx = b.x; b.sunk = false; S.warpOut(); fxDust(b.x, FLOOR); } b.wsink = Math.max(0, 1 - (wt - 0.75) / 0.15); b.face = p.x >= b.x ? 1 : -1; b.tele = true; }   /* вылез, развернулся к Глебу, глаза вспыхнули — пора уходить */
      else { b.tele = false; b.wsink = 0; var hw = [b.face > 0 ? b.x : b.x - 105, b.y - 200, 105, 200]; if (wt < 1.26 && bossStrike(hw)) hurtPlayer(1, b.x); if (wt < 1.16 && !b.wfx) { b.wfx = true; S.bossSlash(); if (!artOk()) G.fx.push({ k: 'arc', x: b.x, y: b.y - 40, f: b.face, t: 0.12, max: 0.12 }); } if (wt > 1.56) { b.wout = false; b.wfx = false; endMove(0.55); } } }
    else if (b.st === 'rain') { if (b.t > 2.9) endMove(0.6); }   /* ждёт, пока упадёт третья волна (под Воуком время идёт в 1.22 раза быстрее: 2.9 = ~2.4 с) — без атаки поверх дождя */
    else if (b.st === 'recover' || b.st === 'tired' || b.st === 'stagger' || b.st === 'roar') { if (b.t >= b.dur) { b.st = 'idle'; if (b.next <= 0) b.next = 0.3; } }
  }
  function bossVisualTick(dt) { var b = G.b; if (b) { b.k += dt; if (b.flash > 0) b.flash -= dt; if (b.dead) { b.dt = (b.dt || 0) + dt; } } }

  // ---------------------------------------------------------------- снаряды, волны, бластеры
  function projTick(dt) {
    var p = G.p, pb = pBox(p);
    G.proj.forEach(function (q) { if (q.dead) return; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (!q.refl) q.vy += 60 * dt; else if (q.weak) q.vy += 900 * dt;   /* сбитый нож падает */
      if (q.x < AL - 20 || q.x > AR + 20 || q.y > FLOOR + 4 || q.y < -20) { q.dead = true; if (q.y > FLOOR) fxSpark(q.x, FLOOR, '#888'); return; }
      if (q.refl) { if (!q.weak && G.b && !G.b.dead && ov([q.x - 8, q.y - 5, 16, 10], bossBox(G.b))) { q.dead = true; damageBoss(q.contra ? (G.b.voke ? 1.4 : 2) / (G.b.st === 'stagger' ? 1.4 : 1) : DMG.knife, 'knife', q.x, q.y + 6);   /* нож КОНТРЫ — 2 урона (у Воука ножей 5 — по 1.4), без надбавки за оглушение, которое он сам и вызвал */ if (q.contra) contraHit(); } }
      else if (ov([q.x - 7, q.y - 4, 14, 8], pb)) { if (hurtPlayer(1, q.x)) q.dead = true; else q.passed = true; } });   /* пролетел сквозь неуязвимого Глеба — уже не отбить (иначе после попадания его отбрасывало за ножи и он отбивал их со спины) */
    G.proj = G.proj.filter(function (q) { return !q.dead; });
    G.waves.forEach(function (w) { w.t += dt; w.x += w.dir * 270 * dt; if (ov([w.x - 12, FLOOR - 26, 24, 26], pb)) hurtPlayer(1, w.x - w.dir * 20); });
    G.waves = G.waves.filter(function (w) { return w.x > AL - 30 && w.x < AR + 30; });
    G.blasters.forEach(function (bl) { bl.t += dt; if (bl.t > 0.7 && !bl.fire) { bl.fire = true; S.blasterFire(); G.shake = 0.25; }
      if (bl.fire && bl.t < 1.2) { var x0 = bl.dir > 0 ? bl.x : AL, w = bl.dir > 0 ? AR - bl.x : bl.x - AL; if (ov([x0, bl.y - 14, w, 28], pb)) hurtPlayer(1, bl.x); } });
    G.blasters = G.blasters.filter(function (bl) { return bl.t < 1.5; });
    G.traps.forEach(function (tr) { tr.t += dt;   /* тень-капкан: ползёт под Глеба -> замирает и мигает -> шипы */
      if (tr.ph === 'slide') { var tx = tr.ahead ? Math.max(AL + 30, Math.min(AR - 30, p.x + p.face * 90)) : p.x; if (Math.abs(tx - tr.x) > 2) tr.dir = tx > tr.x ? 1 : -1; tr.x += Math.sign(tx - tr.x) * Math.min(Math.abs(tx - tr.x), 520 * dt); if (tr.t > 1.1 || (tr.t > 0.35 && Math.abs(tx - tr.x) < 6)) { tr.ph = 'lock'; tr.t = 0; S.trapLock && S.trapLock(); } }
      else if (tr.ph === 'lock') { if (tr.t > 0.34) { tr.ph = 'spike'; tr.t = 0; S.trapSpike(); G.shake = Math.max(G.shake, 0.18); } }
      else if (tr.ph === 'spike') { if (tr.t < 0.42 && ov([tr.x - 32, FLOOR - 96, 64, 96], pb)) hurtPlayer(1, tr.x); if (tr.t > 0.55) tr.dead = true; } });   /* шипы 96 px: не перепрыгнуть, держатся 0.42 с — дольше неуязвимости рывка: надо уйти в сторону */
    G.traps = G.traps.filter(function (tr) { return !tr.dead; });
    G.rain.forEach(function (k) { k.t += dt; if (k.t < 0) return; if (!k.snd) { k.snd = true; if (k.lead) S.rainFall(); } k.y += 640 * dt;
      if (ov([k.x - 4, k.y - 14, 8, 18], pb)) hurtPlayer(1, k.x);
      if (k.y >= FLOOR) { k.dead = true; if (artOk() && ART.fx_burst) fxSpr('fx_burst', k.x, FLOOR - 4, 1, 0.14, false, '#ff3040'); else if (k.lead) fxDust(k.x, FLOOR); } });
    G.rain = G.rain.filter(function (k) { return !k.dead; });
  }
  // кровавый дождь (Воук): 3 волны ножей сверху на всю арену, в каждой — одно окно; окна не у стен и не под Воуком, каждое следующее — в стороне от прошлого
  function startRain() { var b = G.b, gap = null;
    function okG(g) { return g >= AL + 90 && g <= AR - 90 && Math.abs(g - b.x) >= 90; }
    for (var w = 0; w < 3; w++) { var g = null, tries = 0;
      if (gap == null) { do { g = AL + 90 + Math.random() * (AR - AL - 180); } while (!okG(g) && ++tries < 60); }
      else { var c = []; for (var dd = 70; dd <= 120; dd += 5) { if (okG(gap + dd)) c.push(gap + dd); if (okG(gap - dd)) c.push(gap - dd); } if (!c.length) for (dd = 40; dd <= 160; dd += 5) { if (okG(gap + dd)) c.push(gap + dd); if (okG(gap - dd)) c.push(gap - dd); } g = c.length ? c[(Math.random() * c.length) | 0] : gap; }   /* следующее окно — в 70–120 px от прошлого (добежать можно), не у стен и не под Воуком */
      gap = g;
      var first = true, nk = 19; for (var ki = 0; ki < nk; ki++) { var x = AL + 6 + ki * (AR - AL - 12) / (nk - 1); if (Math.abs(x - g) < 52) continue;   /* от стены до стены, крайние — вплотную к стенам: в углу не спрятаться */ G.rain.push({ x: x, y: -24, t: -(0.62 + w * 0.55), wave: w, gap: g, lead: first }); first = false; } } }

  // ---------------------------------------------------------------- наёмнички: зрители с заднего плана спрыгивают на ринг
  function summonMinions() {
    var n = Math.min(ROUNDS[G.round].minions, ROUNDS[G.round].minions - G.minions.filter(function (q) { return !q.dead; }).length); if (G.b.voke) n = Math.max(n, 2);
    var free = G.spect.filter(function (s) { return !s.used; }); free.sort(function (a, b) { return Math.abs(a.x - G.p.x) - Math.abs(b.x - G.p.x); }); free = free.slice(-Math.max(1, n + 2));
    for (var i = 0; i < n && free.length; i++) { var s = free.splice((Math.random() * free.length) | 0, 1)[0]; s.used = true;
      G.minions.push({ id: ++G.pid, st: 'leap', t: i * 0.25, sx: s.x, sy: s.y, x: s.x, y: s.y, tx: Math.max(AL + 30, Math.min(AR - 30, s.x + (Math.random() - 0.5) * 60)), hp: 2, vx: 0, face: 1, hurt: 0, dead: false, spec: s, ph: Math.random() * 6 }); }
  }
  function minionTick(dt) {
    var p = G.p;
    G.minions.forEach(function (m) { if (m.dead) { m.dt += dt; return; } m.ph += dt * 9; if (m.hurt > 0) m.hurt -= dt;
      if (m.st === 'leap') { m.t += dt; if (m.t < 0) return; if (!m.jumped) { m.jumped = true; S.minionJump(); } var u = Math.min(1, m.t / 0.6); m.x = m.sx + (m.tx - m.sx) * u; m.y = m.sy + (FLOOR - m.sy) * u - Math.sin(u * Math.PI) * 90; if (u >= 1) { m.st = 'run'; m.y = FLOOR; fxDust(m.x, FLOOR); } return; }
      m.cd = Math.max(0, (m.cd || 0) - dt);
      if (m.atk) { m.atk.t += dt; m.vx *= 0.85; m.x += m.vx * dt;   /* замах 0.35 с, потом удар кулаком перед собой */
        if (m.atk.t > 0.35 && m.atk.t < 0.5 && !m.atk.hit && ov([m.face > 0 ? m.x + 4 : m.x - 34, m.y - 30, 30, 24], pBox(p))) { m.atk.hit = true; hurtPlayer(1, m.x); }
        if (m.atk.t > 0.7) { m.atk = null; m.cd = 0.8; } return; }
      m.face = p.x >= m.x ? 1 : -1; var dxm = Math.abs(p.x - m.x), want = dxm < 30 ? 0 : m.face * (G.b.voke ? 120 : 95); m.vx += (want - m.vx) * Math.min(1, dt * 4); m.x += m.vx * dt; m.x = Math.max(AL + 10, Math.min(AR - 10, m.x));
      if (dxm < 44 && Math.abs(p.y - m.y) < 40 && m.cd <= 0 && m.hurt <= 0) { m.atk = { t: 0 }; S.minionPunch(); } });
    G.minions = G.minions.filter(function (m) { return !m.dead || m.dt < 0.6; });
  }
  function killMinion(m) { m.dead = true; m.dt = 0; S.minionDie(); fxSpr('fx_hit', m.x, m.y - 10, 0.45, 0.18); gainEnergy(0.3); fxSpark(m.x, m.y - 20, '#ffffff'); if (m.spec) setTimeout(function () { m.spec.used = false; }, 6000); }

  // ---------------------------------------------------------------- эффекты
  function fxSpr(name, x, y, k, dur, flip, col) { if (artOk() && ART[name]) G.fx.push({ k: 'spr', name: name, x: x, y: y, sc: k || 1, t: dur || 0.25, max: dur || 0.25, flip: !!flip, col: col || null }); }
  function fxSpark(x, y, col) { for (var i = 0; i < 8; i++) { var a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 160; G.fx.push({ k: 'pt', x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, t: 0.3 + Math.random() * 0.2, col: col }); } }
  function fxDust(x, y) { fxSpr('fx_dust', x, y, 0.6, 0.25); for (var i = 0; i < 6; i++) G.fx.push({ k: 'pt', x: x + (Math.random() - 0.5) * 20, y: y - 2, vx: (Math.random() - 0.5) * 120, vy: -30 - Math.random() * 60, t: 0.35, col: '#9a9a9a' }); }
  function fxRing(x, y, col) { G.fx.push({ k: 'ring', x: x, y: y, t: 0.4, max: 0.4, col: col }); }
  function tickFx(dt) { G.fx.forEach(function (f) { f.t -= dt; if (f.k === 'pt') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 300 * dt; } }); G.fx = G.fx.filter(function (f) { return f.t > 0; }); }

  // ---------------------------------------------------------------- нокауты и раунды
  function koPlayer() { var p = G.p; p.dead = true; p.vx = (p.x < G.b.x ? -1 : 1) * 160; p.vy = -260; G.mode = 'ko'; G.kt = 0; G.koYou = true; G.koNext = false; S.ko(); G.shake = 0.5; G.flash = 0.6; G.deaths++; G.lives--; }
  function koBoss() { var b = G.b; b.dead = true; b.air = false; b.y = FLOOR; G.mode = 'ko'; G.kt = 0; G.koYou = false; G.koNext = false; S.ko(); G.shake = 0.6; G.flash = 0.8; G.minions.forEach(function (m) { if (!m.dead) killMinion(m); }); G.proj = []; G.waves = []; G.blasters = []; G.traps = []; G.rain = []; }
  function afterKO() {
    if (G.koYou) {
      if (G.lives <= 0) { G.mode = 'over'; G.ot = 0; G.osel = 0; music('over'); S.lose(); say(G.b && G.b.voke ? TXT.overVoke : TXT.over); return; }
      G.retry = true; var lr = TXT.lostRound[(G.deaths - 1) % TXT.lostRound.length]; startRound(G.round); G.p.getupT = 1.1; if (G.fadeIn > 0) G.sayAfterFade = lr; else say(lr); return; }   /* экран проявляется, Глеб встаёт — и только потом реплика */
    if (G.round >= 2) { G.mode = 'end'; G.et = 0; G.endTalked = false; G.endDone = false; S.win(); music('menu'); return; }
    startRound(G.round + 1);
  }

  // ---------------------------------------------------------------- отрисовка
  function render() {
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.imageSmoothingEnabled = false; bx.globalAlpha = 1; bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H);
    if (G.mode === 'boot') { drawBoot(); output(); return; }
    if (G.mode === 'title' || G.mode === 'help') { drawTitle(); output(); return; }
    var shx = G.shake > 0 ? Math.round((Math.random() - 0.5) * 8 * Math.min(1, G.shake * 3)) : 0, shy = G.shake > 0 ? Math.round((Math.random() - 0.5) * 6 * Math.min(1, G.shake * 3)) : 0;
    bx.save(); bx.translate(shx, shy);
    drawArena(); drawSpect(); drawWaves(); drawTraps(); drawBlasters(); drawBoss(); drawMinions(); drawPlayer(); drawProj(); drawRain(); drawFx(); drawMirror();
    bx.restore();
    if (!G.dlg) drawHud();   /* во время реплик интерфейс боя прячется — окно диалога сверху */
    if (G.mode === 'roundIn' && !G.dlg && !(G.fadeIn > 0) && !G.sayAfterFade) { var n = G.round + 1, pop = Math.min(1, (G.rt < 1.3 ? G.rt : G.rt - 1.3) * 6);
      if (artOk() && ART.w_round) { if (G.rt < 1.3) { var wr = word('w_round', W / 2 - 24, 104, 1.1 * (1.6 - 0.6 * pop)); if (ART.d1 && wr) digits('' + n, wr[0] + wr[2] + 8, wr[1], wr[3] / ART.d1[3], '#ffd040'); else txtO('' + n, (wr ? wr[0] + wr[2] + 10 : W / 2 + 60), 108, '#ffd040', 6); } else word('w_fight', W / 2, 98, 1.5 * (1.6 - 0.6 * pop), '#ff3040'); }
      else if (G.rt < 1.3) txtC(_L('РАУНД ') + n, W / 2, 118, '#ffffff', 5, true); else txtC(_L('БОЙ!'), W / 2, 118, '#ff3040', 6, true); }
    if (G.mode === 'ko') { if (!(artOk() && word('w_ko', W / 2, 96, 1.4 + Math.max(0, 0.6 - G.kt) * 2, '#ff3040'))) txtC('K.O.', W / 2, 110, '#ff3040', 6, true); if (G.kt > 0.6) { var sub = G.koYou ? 'w_glebko' : (G.round >= 2 ? 'w_win' : 'w_rwin'); if (!(artOk() && word(sub, W / 2, 158, 1))) txtC(G.koYou ? _L('ГЛЕБ ПОВЕРЖЕН') : (G.round >= 2 ? _L('ПОБЕДА') : _L('РАУНД ЗА ТОБОЙ')), W / 2, 170, '#ffffff', 2, true); }   /* подпись под «К.О.» — спрайтом */ }
    if (G.mode === 'end') { bx.globalAlpha = Math.min(0.6, G.et * 0.3); bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H); bx.globalAlpha = 1; if (G.p) drawGlebAt(G.p.x, FLOOR, G.p.face, 'win', G.t, null); if (!(artOk() && word('w_win', W / 2, 56, 1.3, '#ffd040'))) txtC(_L('ПОБЕДА'), W / 2, 70, '#ffd040', 5, true); if (G.endDone && Math.floor(G.t * 2) % 2) txtC(_L('Z — ВЫЙТИ'), W / 2, 340, '#9a9a9a', 1, true); }
    if (G.mode === 'over') { bx.fillStyle = 'rgba(0,0,0,0.6)'; bx.fillRect(0, 0, W, H); if (!G.dlg) {   /* итог — надписи со своего листа в красной рамке, всё по центру окна */
        var oh = 186, oy = Math.round((H - oh) / 2); pxFrame(110, oy, 420, oh, true);
        if (!(artOk() && word('w_over', W / 2, oy + 20, 1))) txtC(_L('ИГРА ОКОНЧЕНА'), W / 2, oy + 28, '#ff3040', 3, true);
        if (G.ot > 1.0) [['w_retry', _L('ЕЩЁ РАЗ')], ['w_quit', _L('ВЫЙТИ')]].forEach(function (o2, i) { var on = (G.osel || 0) === i, y = oy + 72 + i * 52, wr2 = artOk() && word(o2[0], W / 2, y, 1, on ? null : '#5a5a5a'); if (!wr2) { txtC(o2[1], W / 2, y + 10, on ? '#ffffff' : '#7a7a7a', 2, true); wr2 = [W / 2 - 40, y, 80, 30]; }
          if (on) { var cy2 = wr2[1] + Math.round(wr2[3] / 2) - 1, d2 = Math.floor(G.t * 3) % 2; pxArrow(wr2[0] - 26 - d2, cy2, -1); pxArrow(wr2[0] + wr2[2] + 25 + d2, cy2, 1); } }); } }
    var fa = G.fadeOut > 0 ? G.fadeOut : G.fadeIn > 0 ? G.fadeIn / 0.7 : 0; if (fa > 0) pxFade(fa);
    if (G.dlg) drawDlg();
    if (G.slow > 0) { bx.fillStyle = 'rgba(255,208,64,0.07)'; bx.fillRect(0, 0, W, H); }
    if (G.flash > 0) { bx.globalAlpha = Math.min(0.8, G.flash); bx.fillStyle = G.koYou || (G.p && G.p.hurtT > 0) ? '#ff2030' : '#fff'; bx.fillRect(0, 0, W, H); bx.globalAlpha = 1; }
    output();
  }
  function drawBoot() { var t = G.bt; txt('BADDY-OS 3.0', 30, 40, '#9a9a9a', 1); if (t > 0.3) txt(_L('ЗАГРУЗКА BADDYKOMBAT.EXE...'), 30, 56, '#9a9a9a', 1); if (t > 0.8) txt(_L('ТРЕНИРОВКА: ОБЯЗАТЕЛЬНА'), 30, 72, '#9a9a9a', 1); if (t > 1.2) txt(_L('ГОТОВО.'), 30, 88, '#ffffff', 1); }
  function drawTitle() {
    var t = G.t, mb = artOk() && ART['mbg' + (Math.floor(t / 0.18) % 9)];   /* фон меню — 9 кадров анимации (180 мс), 320x180 -> 2x */
    if (mb) { bx.drawImage(artImg, mb[0], mb[1], mb[2], mb[3], 0, 0, W, H); menuFx(t); } else drawArena(true);
    var y0 = 66 + Math.round(Math.sin(t * 1.4) * 2);
    if (artOk() && ART.ui_logo) { var lr = ART.ui_logo; bx.drawImage(artImg, lr[0], lr[1], lr[2], lr[3], Math.round(W / 2 - lr[2] / 2), y0, lr[2], lr[3]); }
    else { txtC(_L('БАДДИ'), W / 2, y0, '#ffffff', 7, true); txtC(_L('КОМБАТ'), W / 2, y0 + 56, '#ff3040', 7, true); }
    if (G.mode === 'help') {
      pxFrame(70, 148, 500, 176, false);
      var L = [['', _L('WASD + МЫШЬ'), _L('СТРЕЛКИ')], [_L('БЕГ'), 'A / D', _L('ВЛЕВО / ВПРАВО')], [_L('ПРЫЖОК (ДЕРЖИ — ВЫШЕ)'), _L('ПРОБЕЛ'), 'Z'], [_L('УДАР, 3 В СЕРИЮ'), _L('ЛКМ / J'), 'X'], [_L('РЫВОК (СКВОЗЬ УДАР)'), 'SHIFT / K', 'C'], [_L('ЛУЧ / ДЕРЖАТЬ — ЛЕЧЕНИЕ'), 'E / L', 'V'], [_L('УДАР ВВЕРХ'), _L('W + УДАР'), _L('ВВЕРХ + X')], [_L('ОТСКОК В ВОЗДУХЕ'), _L('S + УДАР'), _L('ВНИЗ + X')], [_L('ВЫЙТИ'), _L('ESC (ДЕРЖАТЬ)'), '']];
      L.forEach(function (r, i) { var c0 = i === 0 ? '#9a9a9a' : '#ffffff'; txt(r[0], 84, 160 + i * 17, c0, 1); txt(r[1], 300, 160 + i * 17, i === 0 ? '#9a9a9a' : '#50e8ff', 1); txt(r[2], 448, 160 + i * 17, i === 0 ? '#9a9a9a' : '#50e8ff', 1); });   /* две раскладки сразу: WASD + мышь (как в самой игре) и классика стрелки + Z/X/C */
      return; }
    var it = [_L('БОЙ'), _L('УПРАВЛЕНИЕ'), _L('ВЫЙТИ')];
    var MW = ['m_fight', 'm_help', 'm_quit'];
    if (artOk() && ART.m_help) MW.forEach(function (nm, i) { var on = G.sel === i, r = ART[nm], base = 214 + i * 32, x = Math.round(W / 2 - r[2] / 2), y = base - r[3];   /* пункты меню — спрайтами, выровнены по низу букв */
      tintImg(artImg, r, x, y, r[2], r[3], false, on ? '#ffd040' : '#8a8a8a');
      if (on) { var d3 = Math.floor(t * 3) % 2, cy3 = base - 12; pxArrow(x - 26 - d3, cy3, -1, '#ffd040'); pxArrow(x + r[2] + 25 + d3, cy3, 1, '#ffd040'); } });
    else it.forEach(function (s, i) { var on = G.sel === i, y = 188 + i * 22; txtC(s, W / 2, y, on ? '#ffd040' : '#b0b0b0', 2, true);
      if (on) { var hw = Math.round(tw(s, 2) / 2) + 10 + (Math.floor(t * 3) % 2), cy = y + 6; pxArrow(W / 2 - hw - 16, cy, -1, '#ffd040'); pxArrow(W / 2 + hw + 16, cy, 1, '#ffd040'); } });   /* ◀ выбранный пункт ▶ — как на макете */
  }
  function menuFx(t) {   // фон меню живёт: звёзды-кресты мерцают, по горизонту дышит красное зарево, вверх летят искры
    var st = (window.__bhsArt && window.__bhsArt.stars) || [];
    bx.globalCompositeOperation = 'lighter';
    var gl = 0.10 + 0.07 * Math.sin(t * 1.3); bx.fillStyle = 'rgba(255,40,70,' + gl.toFixed(3) + ')'; for (var r = 0; r < 4; r++) bx.fillRect(Math.round(W / 2 - 120 + r * 30), 300 + r * 4, Math.round(240 - r * 60), 26 - r * 4);
    st.forEach(function (s, i) { var a = 0.5 + 0.5 * Math.sin(t * (1.6 + i * 0.37) + i * 1.9); if (a < 0.15) return; var L = Math.round((s[2] * 5 + 3) * (0.6 + 0.4 * a)); bx.fillStyle = 'rgba(255,70,100,' + (0.35 + 0.5 * a).toFixed(2) + ')'; bx.fillRect(s[0] - L, s[1], L * 2 + 1, 1); bx.fillRect(s[0], s[1] - L, 1, L * 2 + 1); if (s[2] > 1) { bx.fillStyle = 'rgba(255,200,210,' + (0.4 * a).toFixed(2) + ')'; bx.fillRect(s[0] - 1, s[1] - 1, 3, 3); } });
    for (var e = 0; e < 22; e++) { var ex = (e * 131 + Math.sin(t * 0.7 + e) * 12 + 640) % W, ey = H - ((t * (10 + e % 6 * 4) + e * 47) % (H + 20)); bx.fillStyle = e % 3 ? 'rgba(255,50,80,0.5)' : 'rgba(255,160,170,0.6)'; bx.fillRect(Math.round(ex), Math.round(ey), e % 4 ? 1 : 2, e % 4 ? 1 : 2); }
    bx.globalCompositeOperation = 'source-over';
  }
  function drawArena(title) {
    var t = G.t;
    if (artOk() && ART.bg_far) { var rb = ART.bg_far; bx.drawImage(artImg, rb[0], rb[1], rb[2], rb[3], 0, FLOOR - rb[5], rb[2], rb[3]); if (!(G.b && G.b.voke)) drawSkyStars(t); if (G.b && G.b.voke) { var vk2 = ART.bg_voke, gl2 = Math.random() < 0.05 ? Math.round((Math.random() - 0.5) * 10) : 0; if (vk2) bx.drawImage(artImg, vk2[0], vk2[1], vk2[2], vk2[3], gl2, 0, vk2[2], vk2[3]); drawVokeChains(t, gl2);
        var cr = ART[(Math.floor(G.t * 4) % 2 && (G.mode === 'ko' || G.hype > 0)) ? 'crowd1' : 'crowd0']; if (cr) for (var ci = 0; ci < 2; ci++) bx.drawImage(artImg, cr[0], cr[1], cr[2], cr[3], ci * 320, FLOOR - cr[3], 320, cr[3]); } bx.fillStyle = '#ffffff'; bx.fillRect(0, FLOOR, W, 1);   /* под Воуком фон краснеет и подмигивает */
      for (var a0 = 0; a0 < 26; a0++) { var ax0 = (a0 * 97 + t * (14 + a0 % 5) * 3) % W, ay0 = (a0 * 53 + t * (22 + a0 % 7)) % FLOOR; bx.fillStyle = a0 % 4 ? '#3a3a3a' : '#6a6a6a'; bx.fillRect(ax0 | 0, ay0 | 0, 1, 1); }
      return; }   /* свой фон: небо, стойки-небоскрёбы, луна, прожекторы, трибуна с наёмничками, ринг */
    // небо: луна-прожектор и далёкие стойки дата-центра
    bx.fillStyle = '#0d0d0d'; bx.beginPath(); bx.arc(W / 2, 92, 70, 0, Math.PI * 2); bx.fill(); bx.fillStyle = '#161616'; bx.beginPath(); bx.arc(W / 2, 92, 56, 0, Math.PI * 2); bx.fill();
    for (var i = 0; i < 16; i++) { var x = i * 42 + 6, h = 70 + ((i * 37) % 50); bx.fillStyle = '#111'; bx.fillRect(x, FLOOR - 40 - h, 30, h); if (((i * 7 + Math.floor(t * 2)) % 9) === 0) { bx.fillStyle = '#2a4a50'; bx.fillRect(x + 6, FLOOR - 30 - h + 10, 3, 2); } }
    // прожекторы
    bx.fillStyle = 'rgba(255,255,255,0.035)'; bx.beginPath(); bx.moveTo(140, 0); bx.lineTo(60, FLOOR); bx.lineTo(260, FLOOR); bx.closePath(); bx.fill(); bx.beginPath(); bx.moveTo(500, 0); bx.lineTo(380, FLOOR); bx.lineTo(580, FLOOR); bx.closePath(); bx.fill();
    // пол-ринг: белая линия, канаты, отражение
    bx.fillStyle = '#ffffff'; bx.fillRect(0, FLOOR, W, 2); bx.fillStyle = '#1a1a1a'; bx.fillRect(0, FLOOR + 2, W, H - FLOOR - 2);
    for (var k = 0; k < 12; k++) { bx.fillStyle = k % 2 ? '#222' : '#151515'; bx.fillRect(k * 56, FLOOR + 10 + (k % 3), 40, 2); }
    bx.fillStyle = '#5a5a5a'; bx.fillRect(AL - 4, FLOOR - 70, 4, 70); bx.fillRect(AR, FLOOR - 70, 4, 70); bx.fillStyle = '#3a3a3a'; bx.fillRect(AL, FLOOR - 64, AR - AL, 1); bx.fillRect(AL, FLOOR - 40, AR - AL, 1);
    // пепел
    for (var a = 0; a < 26; a++) { var px = (a * 97 + t * (14 + a % 5) * 3) % W, py = (a * 53 + t * (22 + a % 7)) % FLOOR; bx.fillStyle = a % 4 ? '#3a3a3a' : '#6a6a6a'; bx.fillRect(px | 0, py | 0, 1, 1); }
  }
  // декор фона: обычная арена — звёзды мерцают в чёрном небе (над луной и между прожекторами); под Воуком — цепи свисают с неба и качаются, вверх летят искры
  var SKY_STARS = [[58, 16, 0], [150, 40, 2], [206, 14, 1], [292, 30, 3], [348, 12, 2], [412, 22, 0], [468, 48, 1], [560, 22, 2], [618, 54, 3], [118, 72, 1], [512, 80, 0], [250, 62, 2]];
  function drawSkyStars(t) { if (!ART.fx_spark0) return;
    SKY_STARS.forEach(function (q, i) { var ph = Math.sin(t * (0.9 + (i % 4) * 0.35) + i * 1.7); if (ph < -0.35) return;   /* часть времени звезда гаснет */
      var fr = ph > 0.75 ? 'fx_spark0' : ph > 0.2 ? 'fx_spark' + (q[2] === 0 ? 1 : q[2]) : 'fx_spark2'; art(fr, q[0], q[1] + 8, false, ph > 0.75 ? '#6e6e6e' : '#464646'); }); }   /* серые, не белые — не отвлекают от боя */
  var VOKE_CHAINS = [[40, ['fx_chain5', 'fx_chain3'], 0], [112, ['fx_chain5', 'fx_chain2'], 1.3], [188, ['fx_chain0'], 2.1], [456, ['fx_chain4', 'fx_chain5'], 0.6], [532, ['fx_chain4', 'fx_chain2'], 2.7], [602, ['fx_chain3'], 1.9]];
  function drawVokeChains(t, gl) { if (!ART.fx_chain0) return;
    var ct = G.chainT != null ? G.t - G.chainT : 9, u = Math.min(1, ct / 0.7), drop = u >= 1 ? 0 : -(1 - (1 - Math.pow(1 - u, 3)) - 0.12 * Math.sin(u * Math.PI * 3) * u) * 260;   /* захват: цепи падают сверху и пружинят */
    VOKE_CHAINS.forEach(function (c, i) { var a = 0.045 * Math.sin(t * 1.25 + c[2]) + (ct < 1.2 ? 0.08 * Math.sin(ct * 14 + i) * (1.2 - ct) : 0); bx.save(); bx.translate(c[0] + gl, Math.round(drop)); bx.rotate(a); var y = 0;
      c[1].forEach(function (nm) { var r = ART[nm]; if (!r) return; y += r[3] - 2; art(nm, 0, y, false, '#ff7070'); }); bx.restore(); });
    if (ART.fx_spark1) for (var e = 0; e < 7; e++) { var ey = FLOOR - 40 - ((t * (18 + e * 4) + e * 61) % 230), ex = (e * 93 + Math.sin(t * 0.8 + e) * 14) % W; if (Math.floor(t * 6 + e) % 5) art(e % 3 ? 'fx_spark2' : 'fx_spark1', ex, ey, false, '#ff5060'); } }   /* искры поднимаются над трибуной */
  function minionShape(x, y, k, col, eye, face, ph, run) {   // «наёмничек»: чёрный силуэт с белой обводкой, уши Бадди, белые глаза
    k = k || 1; var w = 22 * k, h = 34 * k, bob = run ? Math.abs(Math.sin(ph)) * 3 * k : Math.sin(ph) * 1 * k, X0 = Math.round(x - w / 2), Y0 = Math.round(y - h - bob);
    bx.fillStyle = col; bx.fillRect(X0 - 1, Y0 + 7 * k - 1, w + 2, h - 7 * k + 2); bx.fillRect(X0 + 3 * k - 1, Y0 - 1, 5 * k + 2, 9 * k + 2); bx.fillRect(X0 + w - 8 * k - 1, Y0 - 1, 5 * k + 2, 9 * k + 2);
    bx.fillStyle = '#000'; bx.fillRect(X0, Y0 + 7 * k, w, h - 7 * k); bx.fillRect(X0 + 3 * k, Y0, 5 * k, 9 * k); bx.fillRect(X0 + w - 8 * k, Y0, 5 * k, 9 * k);
    bx.fillStyle = eye; var ex = face > 0 ? 3 * k : 0; bx.fillRect(X0 + 5 * k + ex, Y0 + 12 * k, 3 * k, 3 * k); bx.fillRect(X0 + 13 * k + ex, Y0 + 12 * k, 3 * k, 3 * k);
    if (run) { bx.fillStyle = col; var l = Math.sin(ph) * 4 * k; bx.fillRect(X0 + 4 * k + l, Y0 + h, 4 * k, 3 * k); bx.fillRect(X0 + w - 8 * k - l, Y0 + h, 4 * k, 3 * k); }
  }
  function drawSpect() {
    if (artOk() && ART.bg_far) return;   /* зрители уже нарисованы на трибуне фона */
    var hype = G.mode === 'ko' ? 1 : 0;
    G.spect.forEach(function (s) { if (s.used) return; var jump = hype ? Math.abs(Math.sin(G.t * 8 + s.ph)) * 6 : 0; minionShape(s.x, s.y - jump, 0.62, '#4a4a4a', G.b && G.b.voke ? '#ff3040' : '#9a9a9a', 0, G.t * 2 + s.ph, false); });
  }
  function drawWaves() { if (artOk() && ART.fx_spikes) { var rs = ART.fx_spikes; G.waves.forEach(function (w) { var k3 = 0.7 + 0.1 * Math.sin(w.t * 30), ww = Math.round(rs[2] * k3), hh = Math.round(rs[3] * k3); tintImg(artImg, rs, Math.round(w.x - ww / 2), FLOOR - hh, ww, hh, w.dir < 0, '#ff3040'); }); return; } G.waves.forEach(function (w) { var h = 22 + Math.sin(w.t * 30) * 3; bx.fillStyle = '#ff3040'; bx.fillRect(Math.round(w.x - 4), FLOOR - h, 8, h); bx.fillStyle = '#ffffff'; bx.fillRect(Math.round(w.x - 2), FLOOR - h + 3, 4, h - 3); }); }
  function drawBlasters() {
    G.blasters.forEach(function (bl) { if (bl.t < 0) return; if (artOk() && ART.sk0) { var skn = bl.fire ? 'sk4' : 'sk' + Math.min(3, Math.floor(bl.t / 0.7 * 4)), rk = ART[skn], wob = bl.fire ? Math.round((Math.random() - 0.5) * 3) : 0; bx.drawImage(artImg, rk[0], rk[1], rk[2], rk[3], Math.round(bl.x - rk[2] / 2) + wob, Math.round(bl.y - rk[3] / 2), rk[2], rk[3]);
        if (!bl.fire) { var xa = bl.dir > 0 ? bl.x : AL, wa = bl.dir > 0 ? AR - bl.x : bl.x - AL, u5 = bl.t / 0.7, lsn = u5 < 0.3 ? 'ls0' : u5 < 0.55 ? 'ls1' : u5 < 0.8 ? 'ls2' : 'ls3', lr = ART[lsn];   /* прицел: точки -> стрелки >>> -> линия -> мигающая толстая */
          if (lr && (lsn !== 'ls3' || Math.floor(bl.t * 16) % 2)) { var fl5 = bl.dir < 0; for (var lx = 0; lx < wa; lx += lr[2]) { var lw = Math.min(lr[2], wa - lx), dxl = fl5 ? xa + wa - lx - lw : xa + lx; bx.save(); if (fl5) { bx.translate(dxl * 2 + lw, 0); bx.scale(-1, 1); } bx.drawImage(artImg, lr[0], lr[1], lw, lr[3], dxl, Math.round(bl.y - lr[3] / 2), lw, lr[3]); bx.restore(); } }
          else if (!lr && Math.floor(bl.t * 12) % 2) { bx.fillStyle = 'rgba(255,48,64,0.35)'; bx.fillRect(xa, bl.y - 1, wa, 2); } }
        else if (bl.t < 1.2) { var rbm = ART.fx_beam, xb2 = bl.dir > 0 ? bl.x + rk[2] / 2 : AL, wb2 = bl.dir > 0 ? AR - bl.x - rk[2] / 2 : bl.x - rk[2] / 2 - AL, th2 = Math.round(30 * Math.min(1, (1.2 - bl.t) * 4)); th2 = th2 >= 22 ? rbm[3] : th2 >= 10 ? rbm[3] / 2 : rbm[3] / 4;   /* толщина ступенями — без мыла */ bx.save(); if (bl.dir < 0) { bx.translate(xb2 * 2 + wb2, 0); bx.scale(-1, 1); } bx.drawImage(artImg, rbm[0], rbm[1], rbm[2], rbm[3], xb2, bl.y - th2 / 2, wb2, th2); bx.restore(); bx.fillStyle = '#50e8ff'; bx.fillRect(xb2, bl.y - th2 / 2 - 2, wb2, 2); bx.fillRect(xb2, bl.y + th2 / 2, wb2, 2); }
        return; }
      var r = ATLAS[bl.fire ? 'gb4' : bl.t > 0.45 ? 'gb2' : 'gb0'];
      if (r && atlasImg) { var k = 0.55, w = r[2] * k, h = r[3] * k; bx.save(); bx.translate(bl.x, bl.y); if (bl.dir < 0) bx.scale(-1, 1); bx.rotate(-Math.PI / 2); bx.drawImage(atlasImg, r[0], r[1], r[2], r[3], -w / 2, -h / 2, w, h); bx.restore(); }
      if (!bl.fire) { if (Math.floor(bl.t * 12) % 2) { bx.fillStyle = 'rgba(255,48,64,0.35)'; var x0 = bl.dir > 0 ? bl.x : AL, w2 = bl.dir > 0 ? AR - bl.x : bl.x - AL; bx.fillRect(x0, bl.y - 1, w2, 2); } }
      else if (bl.t < 1.2) { var x1 = bl.dir > 0 ? bl.x + 20 : AL, w3 = bl.dir > 0 ? AR - bl.x - 20 : bl.x - 20 - AL, th = 26 * Math.min(1, (1.2 - bl.t) * 4); bx.fillStyle = '#ffffff'; bx.fillRect(x1, bl.y - th / 2, w3, th); bx.fillStyle = '#50e8ff'; bx.fillRect(x1, bl.y - th / 2, w3, 2); bx.fillRect(x1, bl.y + th / 2 - 2, w3, 2); } });
  }
  function bossPose() {
    var b = G.b;
    if (b.dead) return b.dt > 0.6 ? 'kneel' : 'tired';
    if (b.st === 'stagger') return 'kneel'; if (b.st === 'tired') return 'tired'; if (b.st === 'roar') return 'angry';
    if (b.st === 'punchW') return 'crouch'; if (b.st === 'punch') return 'punch';
    if (b.st === 'slashW') return b.face > 0 ? 'swingL' : 'swingR'; if (b.st === 'slash') return 'slash';
    if (b.st === 'slamW') return 'crouch'; if (b.st === 'slam') return b.y < FLOOR - 40 ? 'swingU' : 'swingD';
    if (b.st === 'knivesW') return 'pocket1'; if (b.st === 'knives') return 'pocket2';
    if (b.st === 'summonW' || b.st === 'summon') return Math.floor(b.t * 6) % 2 ? 'cross1' : 'cross2';
    if (b.st === 'blasterW' || b.st === 'blaster') return 'aura';
    if (b.st === 'dashW') return 'crouch'; if (b.st === 'dash') return 'punch';
    if (b.st === 'walk') return 'walk' + (1 + Math.floor(b.k * 7) % 4);
    if (b.st === 'recover') return 'stand2';
    return 'idle';
  }
  function bossArt() { var nm = bossArt0(); if (G.b.voke && nm && nm.indexOf('b_') === 0 && ART['v_' + nm.slice(2)]) return 'v_' + nm.slice(2); return nm; }   /* под Воуком: есть красноглазая версия кадра — берём её */
  function bossArt0() {   // поза Бадди сбоку (свои листы); под Воуком — свои красноглазые позы
    var b = G.b, v = b.voke;
    if (b.dead) return v ? 'v_defeat' : 'b_defeat'; if (b.st === 'stagger') return 'b_stagger'; if (b.st === 'tired') return 'b_tired'; if (b.st === 'roar') return b.t < 0.5 ? 'b_roar' : 'v_aura';
    if (b.st === 'shoveW') return v ? 'v_crouch' : 'b_crouch'; if (b.st === 'shove') return v ? 'v_roar' : 'b_roar';   /* отталкивание: присел — рёв волной
 */
    if (b.st === 'punchW' || b.st === 'dashW') return v ? 'v_punchW' : 'b_punchW'; if (b.st === 'punch') return v ? 'v_punch' : 'b_punch';
    if (b.st === 'slashW') return v ? 'v_crouch' : 'b_slashW'; if (b.st === 'slash') return v ? 'v_lunge' : 'b_slash';
    if (b.st === 'slamW') return v ? 'v_crouch' : 'b_crouch'; if (b.st === 'slam') return b.y < FLOOR - 30 ? 'b_air' : 'b_slam';
    if (b.st === 'knivesW') return 'b_knifeW'; if (b.st === 'knives') return 'b_knife';
    if (b.st === 'summonW' || b.st === 'summon') return 'b_summon';
    if (b.st === 'blasterW' || b.st === 'blaster') return v ? 'v_rage' : 'b_cast';
    if (b.st === 'dash') return v ? 'v_rdash' : 'b_dash';
    if (b.st === 'tailW') return ART.b_tailW ? 'b_tailW' : v ? 'v_crouch' : 'b_crouch'; if (b.st === 'tail') return ART.b_tail ? 'b_tail' : v ? 'v_slash2' : 'b_slash';
    if (b.st === 'upperW') return ART.b_upperW ? 'b_upperW' : v ? 'v_crouch' : 'b_crouch'; if (b.st === 'upper') return ART.b_upper ? 'b_upper' : 'b_air';
    if (b.st === 'trapW' || b.st === 'trap') return ART.b_trap ? 'b_trap' : v ? 'v_rage' : 'b_cast';
    if (b.st === 'warpW') return v ? 'v_crouch' : 'b_crouch'; if (b.st === 'warp') return b.wsink > 0.01 && ART.b_sink ? 'b_sink' : b.t > 1.11 ? (ART.b_warpSlash ? 'b_warpSlash' : v ? 'v_lunge' : 'b_slash') : v ? 'v_crouch' : 'b_crouch';
    if (b.st === 'rainW' || b.st === 'rain') return ART.v_rain ? 'v_rain' : 'v_rage';
    if (b.hurt > 0 && (b.st === 'idle' || b.st === 'walk' || b.st === 'recover')) return 'b_hit';
    if (b.st === 'walk') return v ? 'v_walk' + (1 + Math.floor(b.k * 5) % 2) : 'b_walk' + (1 + Math.floor(b.k * 9) % 6);
    if (b.st === 'recover') return b.last === 'slam' && b.t < 0.3 ? 'b_slam' : v ? 'v_idle1' : 'b_reach';
    return v ? 'v_idle' + (1 + Math.floor(b.k * 5) % 3) : 'b_idle';
  }
  // мокрый пол: бойцы, клинки и лучи отражаются в нём и рябят
  function drawMirror() {
    for (var i = 0; i < 24; i++) { var sy = FLOOR - 4 - i * 3, dy = FLOOR + 4 + i * 2; if (dy + 2 > H) break; bx.globalAlpha = 0.34 * (1 - i / 24); bx.drawImage(bx.canvas, 0, sy, W, 2, Math.round(Math.sin(G.t * 2.4 + i * 0.7) * (0.5 + i * 0.09)), dy, W, 2); } bx.globalAlpha = 1;
  }
  function drawBoss() {
    var b = G.b; if (!b) return; if (b.st === 'warp') { drawWarpFx(b); if (b.wsink >= 0.99) return; } var pose = bossPose(), flip = b.face < 0 && pose !== 'idle' && pose !== 'tired' && pose !== 'kneel' && pose !== 'aura' && pose.indexOf('cross') !== 0;
    b.afterimg.forEach(function (a, i) { if (i % 2) return; bx.globalAlpha = Math.min(0.7, a.t * 2); if (!art('b_dash', a.x, FLOOR, a.f < 0, b.voke ? '#ff3040' : '#50e8ff')) spr('punch', a.x, FLOOR, SPR_K, a.f < 0, b.voke ? '#ff3040' : '#50e8ff'); bx.globalAlpha = 1; });
    // тень
    if (b.y > FLOOR - 300) pxShadow(b.x, 74 * (1 - (FLOOR - b.y) / 400));
    var wobble = b.st === 'idle' ? Math.round(Math.sin(b.k * 3) * 1.5) : 0, telegraph = (/W$/.test(b.st) || b.tele) && Math.floor(b.t * 14) % 2 === 0;
    var col = b.flash > 0 ? '#ffffff' : telegraph ? '#ff3040' : (b.voke && !artOk() && Math.floor(G.t * 6) % 3 === 0) ? '#ff3040' : null;
    if (b.dead && b.dt > 1.2) bx.globalAlpha = Math.max(0.2, 1 - (b.dt - 1.2));
    var bxp = b.x + (b.hurt > 0 ? Math.round((Math.random() - 0.5) * 4) : 0), bn = artOk() ? (b.intro || bossArt()) : null, bfl = b.intro ? false : (b.face < 0) !== (b.st === 'tail' && !/_tail$/.test(bn)), sk = b.st === 'warp' && b.wsink > 0 ? b.wsink : 0;   /* хвост временной позой — разворот спиной; уходит в тень — по пояс в полу */
    if (sk > 0) { bx.save(); bx.beginPath(); bx.rect(0, 0, W, FLOOR); bx.clip(); }
    var vcol = !col && b.voke && bn && bn.indexOf('b_') === 0 ? '#ff8a90' : col;   /* под Воуком кадр без своей красноглазой версии — белое в красный (как одержимый) */
    var r = artOk() ? art(bn, bxp, b.y + wobble + Math.round(sk * 150), bfl, vcol) : null; if (sk > 0) bx.restore(); if (!r) r = spr(pose, bxp, b.y + wobble, SPR_K, flip, col);
    bx.globalAlpha = 1;
    if (!r) { bx.fillStyle = col || '#fff'; bx.fillRect(b.x - 34, b.y - 150, 68, 150); }
    if (b.voke && artOk() && b.st !== 'roar' && Math.floor(G.t * 2) % 4 === 0) { var rb2 = ART.fx_redburst; if (rb2) { var w4 = Math.round(rb2[2] * 1.3), h4 = Math.round(rb2[3] * 1.3); bx.globalAlpha = 0.4; bx.drawImage(artImg, rb2[0], rb2[1], rb2[2], rb2[3], Math.round(b.x - w4 / 2), Math.round(b.y - h4 + 4), w4, h4); bx.globalAlpha = 1; } }
    if (b.voke && r && !artOk()) { bx.fillStyle = '#ff3040'; bx.fillRect(Math.round(b.x - 12), Math.round(b.y - 124), 4, 3); bx.fillRect(Math.round(b.x + 8), Math.round(b.y - 124), 4, 3); }   // глаза Воука
    if (b.st === 'tired' && Math.floor(G.t * 3) % 2) txtC('!', b.x + 40, b.y - 170, '#ffd040', 2, true);
  }
  function shFrame(base, n, fps) { return base + (Math.floor(G.t * fps) % n); }
  function drawWarpFx(b) {   // нырок: лужа под ним (уходит) -> тень ползёт к Глебу -> на месте выхода лужа шевелится -> вылез: шипастая лужа
    var vc = b.voke ? '#ff3040' : null, wt = b.t;
    if (!(artOk() && ART.fx_pool0)) { if (b.wsink > 0) drawShadowPool(b.wx, b.wsink); return; }
    if (wt < 0.3) { art(shFrame('fx_pool', 2, 8), b.wx, FLOOR + 3, false, vc); art('fx_vortex', b.wx, FLOOR - 2, Math.floor(G.t * 10) % 2 === 0, vc); }
    else if (wt < 0.75 && Math.abs(b.wtx - b.wx) > 3) art(shFrame('fx_slide', 4, 12), b.wx, FLOOR + 3, b.wdir < 0, vc);   /* лист нарисован ползущим вправо */
    else if (wt < 0.75) art('fx_emerge' + Math.max(0, Math.min(4, Math.floor((wt - 0.45) / 0.06))), b.wx, FLOOR + 3, b.face < 0, vc);
    else if (b.wsink > 0) art('fx_pool3', b.wx, FLOOR + 3, false, vc); }
  function drawShadowPool(x, k) {   // лужа тени (нырок Бадди и капкан): чёрный овал с рваной белой (красной) кромкой
    var w = Math.round(34 + 30 * k), c = G.b && G.b.voke ? '#ff3040' : '#ffffff'; bx.fillStyle = '#000'; bx.fillRect(Math.round(x - w), FLOOR - 3, w * 2, 6);
    bx.fillStyle = c; for (var i = -w; i < w; i += 4) { if ((i / 4 + Math.floor(G.t * 10)) % 3 === 0) continue; bx.fillRect(Math.round(x + i), FLOOR - 4 - ((i / 4) % 2 ? 1 : 0), 3, 1); } }
  function drawTraps() {
    G.traps.forEach(function (tr) { var red = tr.ph === 'lock' && Math.floor(tr.t * 16) % 2 === 0;
      if (tr.ph !== 'spike' && artOk() && ART.fx_slide0) { var vc2 = G.b && G.b.voke ? '#ff3040' : null;
        if (tr.ph === 'slide') art(shFrame('fx_slide', 4, 12), tr.x, FLOOR + 3, tr.dir < 0, vc2);
        else art('fx_pool' + (tr.t < 0.12 ? 1 : 2 + (Math.floor(tr.t * 16) % 2)), tr.x, FLOOR + 3, false, red ? '#ff3040' : vc2);   /* вздулась, мигает красным — сейчас шипы */
        return; }
      if (tr.ph !== 'spike') { var w = 30; bx.fillStyle = '#000'; bx.fillRect(Math.round(tr.x - w), FLOOR - 3, w * 2, 6); bx.fillStyle = red ? '#ff3040' : (tr.ph === 'lock' ? '#ffffff' : '#7a7a7a'); for (var i = -w; i < w; i += 3) if (((i / 3) | 0) % 2 === 0) bx.fillRect(Math.round(tr.x + i), FLOOR - 4, 2, 1);
        if (tr.ph === 'lock') { bx.fillStyle = red ? '#ff3040' : '#ffffff'; bx.fillRect(Math.round(tr.x - 1), FLOOR - 14, 2, 6); bx.fillRect(Math.round(tr.x - 1), FLOOR - 6, 2, 2); } return; }   /* «!» над тенью, пока мигает */
      var up = Math.min(1, tr.t / 0.06) * (tr.t > 0.42 ? Math.max(0, 1 - (tr.t - 0.42) / 0.13) : 1), hh = Math.round(96 * up);
      if (artOk() && ART.fx_trap1) { var fn = tr.t < 0.06 ? 'fx_trap0' : tr.t < 0.42 ? 'fx_trap1' : 'fx_trap2'; art(fn, tr.x, FLOOR + 2, false, G.b && G.b.voke ? '#ff3040' : null); return; }   /* свои кадры: пробились -> во весь рост -> осыпаются */
      if (artOk() && ART.fx_spikes && !ART.fx_trap) { var rs = ART.fx_spikes, ww = 64; tintImg(artImg, rs, Math.round(tr.x - ww / 2), FLOOR - hh, ww, Math.max(1, hh), false, G.b && G.b.voke ? '#ff3040' : '#ffffff'); }
      else if (artOk() && ART.fx_trap) { var rt = ART.fx_trap; tintImg(artImg, rt, Math.round(tr.x - rt[2] / 2), FLOOR - hh, rt[2], Math.max(1, hh), false, G.b && G.b.voke ? '#ff3040' : '#ffffff'); }
      else for (var j = -28; j <= 28; j += 14) { var sh = Math.round(hh * (1 - Math.abs(j) / 60)); bx.fillStyle = '#ffffff'; for (var yy = 0; yy < sh; yy += 2) { var hw = Math.max(1, Math.round(5 * (1 - yy / sh))); bx.fillRect(Math.round(tr.x + j - hw), FLOOR - yy - 2, hw * 2, 2); } } }); }
  function drawRain() {
    G.rain.forEach(function (k) {
      if (k.t < 0 && k.t > -0.6) { if (artOk() && ART.fx_drip0) { var di = Math.min(4, Math.floor((k.t + 0.6) / 0.12)); art('fx_drip' + di, k.x, 44, false, '#ff3040'); } else if (Math.floor(k.t * 14) % 2) { bx.fillStyle = '#ff3040'; bx.fillRect(Math.round(k.x - 2), 20, 4, 6); bx.fillRect(Math.round(k.x), 30, 1, 3); } return; }   /* капля под потолком наливается — сюда упадёт нож */   /* метки под потолком: где упадут */
      if (k.t < 0) return; if (artOk() && ART.p_knife) { var kr = ART.p_knife; bx.save(); bx.translate(Math.round(k.x), Math.round(k.y)); bx.rotate(Math.PI / 2); bx.scale(-1, 1); tintImg(artImg, kr, -kr[2] / 2, -kr[3] / 2, kr[2], kr[3], false, '#ff3040'); bx.restore(); }
      else { bx.fillStyle = '#ff3040'; bx.fillRect(Math.round(k.x - 1), Math.round(k.y - 14), 3, 14); bx.fillStyle = '#ffffff'; bx.fillRect(Math.round(k.x), Math.round(k.y - 12), 1, 10); } });
    var gp = {}; G.rain.forEach(function (k) { if (k.t < 0 && k.t > -0.6) gp[k.wave] = k.gap; }); for (var w in gp) { if (Math.floor(G.t * 8) % 2) { bx.fillStyle = '#ffd040'; bx.fillRect(Math.round(gp[w] - 14), FLOOR + 4, 28, 2); } } }   /* окно в дожде подсвечено золотом на полу */
  function drawMinions() { G.minions.forEach(function (m) { if (m.st === 'leap' && m.t < 0) return; if (!m.dead) pxShadow(m.x, 22 * (1 - (FLOOR - m.y) / 200)); if (m.dead) { bx.globalAlpha = Math.max(0, 1 - m.dt * 2); } var k = 1;   /* без сжатия на лету: прыжок с трибуны — в полный размер */ var mf = m.dead ? (m.dt < 0.22 && ART && ART.m_down ? 'm_down' : 'm_poof') : m.hurt > 0 ? (ART && ART.m_tumble ? 'm_tumble' : 'm_hit') : m.st === 'leap' ? 'm_leap' : m.atk ? (m.atk.t < 0.35 ? 'm_punchW' : 'm_punch') : Math.abs(m.vx) < 15 ? 'm_idle' + (Math.floor(m.ph / 4) % 2) : 'm_run' + (Math.floor(m.ph / 1.2) % 3); if (!(artOk() && k > 0.95 ? art(mf, m.x, m.y, m.face < 0, m.hurt > 0 ? '#ff3040' : null) : artOk() ? artScaled(mf, m.x, m.y, k, m.face < 0) : null)) minionShape(m.x, m.y, k, m.hurt > 0 ? '#ff3040' : '#ffffff', G.b.voke ? '#ff3040' : '#ffffff', m.face, m.ph, m.st === 'run'); bx.globalAlpha = 1; }); }
  function artScaled(name, x, y, k, flip) { var r = ART[name]; if (!r) return null; var w = Math.round(r[2] * k), h = Math.round(r[3] * k), dx = Math.round(x - r[4] * k), dy = Math.round(y - r[5] * k); bx.save(); if (flip) { bx.translate(dx * 2 + w, 0); bx.scale(-1, 1); } bx.drawImage(artImg, r[0], r[1], r[2], r[3], dx, dy, w, h); bx.restore(); return [dx, dy, w, h]; }
  function drawProj() { G.proj.forEach(function (q) { var a = Math.atan2(q.vy, q.vx); bx.save(); bx.translate(q.x, q.y); bx.rotate(a); if (artOk() && ART.p_knife) { var kr = ART.p_knife; bx.scale(-1, 1); if (q.weak) tintImg(artImg, kr, -kr[2] / 2, -kr[3] / 2, kr[2], kr[3], false, '#8a8a8a');   /* сбит рано — серый, без следа */
          else if (q.refl) { var kc = q.contra ? '#ff6030' : '#ffd040'; for (var tg = q.contra ? 3 : 2; tg >= 1; tg--) { bx.globalAlpha = 0.25 * (4 - tg); tintImg(artImg, kr, -kr[2] / 2 + tg * 10, -kr[3] / 2, kr[2], kr[3], false, kc); } bx.globalAlpha = 1; tintImg(artImg, kr, -kr[2] / 2, -kr[3] / 2, kr[2], kr[3], false, kc); } else bx.drawImage(artImg, kr[0], kr[1], kr[2], kr[3], -kr[2] / 2, -kr[3] / 2, kr[2], kr[3]); bx.restore(); return; }   /* отбитый нож — тот же спрайт, золотой, со следом */ var kc2 = q.weak ? '#8a8a8a' : q.contra ? '#ff6030' : q.refl ? '#ffd040' : null; bx.fillStyle = kc2 || '#ffffff'; bx.fillRect(-9, -2, 14, 4); bx.fillStyle = kc2 || '#ff3040'; bx.fillRect(5, -1, 5, 2); bx.restore(); }); }
  function pxFrame(x, y, w, h, red) {   // рамка-окно чистым пикселем: чёрное нутро, белая (красная) кромка со срезанными углами, тонкая внутренняя линия
    var fc = red ? '#ff3040' : '#ffffff', fd = red ? '#7a1020' : '#5a5a5a';
    bx.fillStyle = '#000'; bx.fillRect(x + 2, y + 2, w - 4, h - 4);
    bx.fillStyle = fc; bx.fillRect(x + 3, y, w - 6, 2); bx.fillRect(x + 3, y + h - 2, w - 6, 2); bx.fillRect(x, y + 3, 2, h - 6); bx.fillRect(x + w - 2, y + 3, 2, h - 6);
    bx.fillRect(x + 2, y + 2, 1, 1); bx.fillRect(x + w - 3, y + 2, 1, 1); bx.fillRect(x + 2, y + h - 3, 1, 1); bx.fillRect(x + w - 3, y + h - 3, 1, 1);
    bx.fillStyle = fd; bx.fillRect(x + 5, y + 5, w - 10, 1); bx.fillRect(x + 5, y + h - 6, w - 10, 1); bx.fillRect(x + 5, y + 5, 1, h - 10); bx.fillRect(x + w - 6, y + 5, 1, h - 10); }
  var BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function pxFade(a) {   // затемнение крупной пиксельной решёткой (Байер 4x4, клетка 4 px), а не прозрачностью
    bx.fillStyle = '#000'; var lim = a * 16;
    for (var y = 0; y < H; y += 4) for (var x = 0; x < W; x += 4) if (BAY[((y >> 2) & 3) * 4 + ((x >> 2) & 3)] < lim) bx.fillRect(x, y, 4, 4); }
  function pxArrow(x, cy, dir, col) {   // стрелка ▶ (dir > 0) / ◀ (dir < 0) пикселями: заливка + чёрная обводка, x — острие
    var H2 = 8, M = H2 + 2;
    for (var pass = 0; pass < 2; pass++) { var g = pass ? 0 : 1; bx.fillStyle = pass ? (col || '#ffffff') : '#000';
      for (var q = -H2 - g; q <= H2 + g; q++) { var len = H2 + 1 + g - Math.abs(q); if (len <= 0) continue; len = Math.min(M + g, len + (pass ? 0 : 1));
        if (dir > 0) bx.fillRect(x - (M + 1) + g * 0 + (pass ? 0 : -1), cy + q, len, 1); else bx.fillRect(x + (M + 1) - len + (pass ? 0 : 1), cy + q, len, 1); } } }
  function pxShadow(cx, w) {   // тень под персонажем — пиксельный овал (3 строки), а не прямоугольник
    w = Math.max(6, Math.round(w)); bx.fillStyle = '#060606'; bx.fillRect(Math.round(cx - w / 2) + 3, FLOOR + 1, w - 6, 1); bx.fillRect(Math.round(cx - w / 2), FLOOR + 2, w, 1); bx.fillRect(Math.round(cx - w / 2) + 3, FLOOR + 3, w - 6, 1); }
  function pxArc(cx, cy, r, a0, a1, col, th) {   // дуга/кольцо пикселями (без сглаживания векторной обводки)
    bx.fillStyle = col; th = th || 1; var n = Math.max(12, Math.round(Math.abs(a1 - a0) * r * 1.2));
    for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n, x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r); bx.fillRect(x, y, th, th); } }
  function drawFx() {
    G.fx.forEach(function (f) {
      if (f.k === 'pt') { bx.fillStyle = f.col; bx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2); }
      else if (f.k === 'ring') { var u = 1 - f.t / f.max, r = Math.round(10 + u * 34); if (u < 0.8 || Math.floor(u * 20) % 2) pxArc(f.x, f.y, r, 0, Math.PI * 2, f.col, 2); }   /* кольцо пикселями, гаснет миганием, а не прозрачностью */
      else if (f.k === 'beam' && artOk() && ART.fx_beam) { var rbm = ART.fx_beam, bl = Math.abs(f.x1 - f.x0), bh = f.t / f.max > 0.45 ? rbm[3] : Math.max(2, Math.round(rbm[3] / 2)), fl = f.x1 < f.x0; if (Math.floor(G.t * 30) % 2 || f.t / f.max > 0.3) tintImg(artImg, rbm, Math.round(Math.min(f.x0, f.x1)), Math.round(f.y - bh / 2), Math.round(bl), bh, !fl, '#50e8ff'); }   /* луч Глеба — спрайт луча (голубой), тоньшает и мигает на исходе */
      else if (f.k === 'beam') { var th = 22 * (f.t / f.max); bx.fillStyle = '#ffffff'; bx.fillRect(Math.min(f.x0, f.x1), f.y - th / 2, Math.abs(f.x1 - f.x0), th); bx.fillStyle = '#50e8ff'; bx.fillRect(Math.min(f.x0, f.x1), f.y - th / 2 - 2, Math.abs(f.x1 - f.x0), 2); bx.fillRect(Math.min(f.x0, f.x1), f.y + th / 2, Math.abs(f.x1 - f.x0), 2); }
      else if (f.k === 'spr') { var u2 = 1 - f.t / f.max, nm2 = f.name, sc = f.sc * (u2 < 0.25 ? 0.75 : 1);   /* масштаб ступенями: мелкое — уменьшенной копией _h, крупное — 1x / 2x; без сжатия на лету */
        if (sc < 0.75 && ART[nm2 + '_h']) { nm2 += '_h'; sc *= 2; } sc = sc >= 1.5 ? 2 : sc >= 0.5 ? 1 : 0.5; var r2 = ART[nm2]; if (r2) { var w2 = Math.round(r2[2] * sc), h2 = Math.round(r2[3] * sc), dx2 = Math.round(f.x - w2 / 2), dy2 = Math.round(f.y - h2 + (f.name === 'fx_dust' || f.name === 'fx_redburst' ? 0 : h2 / 2)); bx.globalAlpha = Math.min(1, (f.t / f.max) * 2); if (f.col) tintImg(artImg, r2, dx2, dy2, w2, h2, f.flip, f.col); else { bx.save(); if (f.flip) { bx.translate(dx2 * 2 + w2, 0); bx.scale(-1, 1); } bx.drawImage(artImg, r2[0], r2[1], r2[2], r2[3], dx2, dy2, w2, h2); bx.restore(); } bx.globalAlpha = 1; } }
      else if (f.k === 'seq') { var sq = ART[f.fr[Math.min(f.fr.length - 1, Math.floor((1 - f.t / f.max) * f.fr.length))]]; if (sq) bx.drawImage(artImg, sq[0], sq[1], sq[2], sq[3], Math.round(f.x - sq[2] / 2), Math.round(f.y - sq[3] / 2 - (1 - f.t / f.max) * 10), sq[2], sq[3]); }
      else if (f.k === 'txt') { var u3 = 1 - f.t / f.max; if (u3 < 0.7 || Math.floor(u3 * 20) % 2) txtC(f.s, f.x, Math.round(f.y - u3 * 16), Math.floor(G.t * 12) % 2 ? f.col : '#ffd040', 3, true); }   /* «КОНТРА!» — всплывает и мигает */
      else if (f.k === 'sweep') { var u4 = 1 - f.t / f.max, x4 = f.x + f.f * (20 + u4 * 130); bx.fillStyle = f.col; for (var q4 = 0; q4 < 6; q4++) bx.fillRect(Math.round(x4 - f.f * q4 * 14), FLOOR - 10 - (q4 % 2) * 4 - Math.round(Math.sin(u4 * Math.PI) * 8), 10, 2); }   /* хвост: низкий росчерк за спиной */
      else if (f.k === 'pillar') { var u5 = 1 - f.t / f.max; if (u5 < 0.8 || Math.floor(u5 * 20) % 2) { bx.fillStyle = f.col; for (var q5 = 0; q5 < 5; q5++) bx.fillRect(Math.round(f.x - 40 + q5 * 20), Math.round(FLOOR - 60 - u5 * 190 - (q5 % 2) * 20), 2, 26); } }   /* подброс: росчерки вверх */
      else if (f.k === 'arc') { var s0 = f.f > 0 ? -1.2 : Math.PI - 0.6, s1 = f.f > 0 ? 0.6 : Math.PI + 1.2; pxArc(f.x, f.y, 120, s0, s1, '#ff3040', 3); pxArc(f.x, f.y, 112, s0, s1, '#ffffff', 1); }
    });
  }
  // Глеб — рисованный кодом пиксельный человечек: охранник в куртке, фонарь-клинок (голубой)
  function drawPlayer() {
    var p = G.p; if (!p) return;
    if (!p.dead || p.y > FLOOR - 20) pxShadow(p.x, 34 * (1 - (FLOOR - p.y) / 300));
    p.trail.forEach(function (t, i) { if (i % 2) return; bx.globalAlpha = Math.min(0.6, t.t * 3); drawGlebAt(t.x, t.y, t.f, 'dash', G.t, '#50e8ff'); bx.globalAlpha = 1; });
    if (p.inv > 0 && p.dashT <= 0 && !p.dead && Math.floor(p.inv * 16) % 2) return;
    var st = p.dead ? 'dead' : p.dashT > 0 ? 'dash' : p.heal > 0 ? 'heal' : p.atk ? p.atk.k : !p.ground ? (p.vy < 0 ? 'jump' : 'fall') : Math.abs(p.vx) > 25 ? 'run' : 'idle';
    drawGlebAt(p.x, p.y, p.face, st, p.atk ? p.atk.t : p.step, p.hurtT > 0 ? '#ff3040' : null, p);
    if (p.heal > 0) { var hlr = artOk() && ART['hl' + Math.min(3, Math.floor(p.heal / 0.85 * 4))]; if (hlr) bx.drawImage(artImg, hlr[0], hlr[1], hlr[2], hlr[3], Math.round(p.x - hlr[2] / 2), Math.round(p.y - 34 - hlr[3] / 2), hlr[2], hlr[3]); else pxArc(p.x, p.y - 30, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p.heal / 0.85), '#50e8ff', 2); }   /* зарядка лечения — искры стягиваются к Глебу */
    if (p.perfectT > 0 && !(artOk() && word('w_perfect', p.x, p.y - 120, 0.45, '#ffd040'))) txtC(_L('ИДЕАЛЬНО!'), p.x, p.y - 86, '#ffd040', 1, true);
  }
  function glebArt(st, t, p) {   // кадр Глеба со своих листов
    if (p && p.intro && ART[p.intro]) return p.intro; if (p && p.getupT > 0) return 'g_getup'; if (p && p.beamT > 0) return 'g_beam'; if (p && p.landT > 0 && st === 'idle') return 'g_land';
    if (st === 'idle') return 'g_idle' + (Math.floor(G.t * 4) % 4); if (st === 'run') return 'g_run' + (Math.floor(t * 1.1) % 4);
    if (st === 'jump') return 'g_jump'; if (st === 'fall') return 'g_fall'; if (st === 'dash') return 'g_dash'; if (st === 'heal') return 'g_heal'; if (st === 'dead') return 'g_dead';
    if (st === 'hurt') return 'g_hurt'; if (st === 'win') return 'g_win'; if (st === 'up') return 'g_up'; if (st === 'down') return 'g_down';
    if ((st === 's1' || st === 's2' || st === 's3') && p && !p.ground) return 'g_airs';   /* удар в прыжке */
    if (st === 's1') return t < 0.06 ? 'g_s1a' : 'g_s1b'; if (st === 's2') return 'g_s2'; if (st === 's3') return t < 0.09 ? 'g_s3a' : 'g_s3b';
    return 'g_idle0';
  }
  function drawGlebAt(x, y, f, st, t, col, p) {
    if (artOk() && ART.g_idle0) { if (p && p.hurtT > 0 && !p.dead) st = 'hurt'; if (art(glebArt(st, t, p), x, y, f < 0, col && col !== '#ffffff' ? col : null)) return; }
    drawGlebCode(x, y, f, st, t, col, p);
  }
  function drawGlebCode(x, y, f, st, t, col, p) {   // как спрайты Бадди: чёрная заливка, белая обводка, белые детали; клинок фонаря — голубой
    var c = col || '#ffffff', X = Math.round(x), Y = Math.round(y), s = 2, body = [], det = [], blade = [];
    function B(px, py, w, h) { body.push([px, py, w, h]); } function D(px, py, w, h) { det.push([px, py, w, h]); } function L(px, py) { blade.push([px, py]); }
    function sx(px, w) { return f > 0 ? X + px * s : X - (px + w) * s; }
    if (st === 'dead') { B(-15, -7, 22, 7); B(7, -9, 8, 8); D(-13, -5, 18, 1); D(11, -6, 2, 2); }
    else {
      var bob = st === 'idle' ? (Math.sin(t * 2.5) > 0 ? 1 : 0) : 0, crouch = st === 'heal' ? 3 : 0, run = st === 'run';
      var l1 = run ? Math.round(Math.sin(t * 2.2) * 4) : 0, air = st === 'jump' || st === 'fall' || st === 'down' || st === 'up';
      var ty = -30 + crouch + bob;
      // ноги и ботинки
      if (air) { B(-5, -14, 4, 9); B(1, -12, 4, 8); B(-6, -6, 5, 2); B(1, -5, 5, 2); }
      else { B(-5 + l1, -12, 4, 11); B(1 - l1, -12, 4, 11); B(-6 + l1, -2, 6, 2); B(1 - l1, -2, 6, 2); }
      // куртка охранника: пояс, молния, шеврон
      B(-6, ty, 12, 19); D(-6, ty + 11, 12, 1); D(0, ty + 2, 1, 9); D(-5, ty + 3, 3, 2);
      // голова, кепка, глаз
      B(-4, ty - 10, 9, 10); B(-5, ty - 13, 10, 4); B(4, ty - 11, 4, 2); D(2, ty - 6, 2, 2); D(-5, ty - 10, 10, 1);
      // рука с фонарём-клинком
      var a = st;
      if (a === 's1' || a === 's2' || a === 's3') { var u = Math.min(1, t / (a === 's3' ? 0.18 : 0.13)), ang = (a === 's2' ? 1 : -1) * (-1.2 + u * 2.4); if (a === 's3') ang = -1.6 + u * 3.0;
        B(4, ty + 5, 6, 3); var ln = a === 's3' ? 30 : 24; for (var i = 4; i < ln; i += 2) L(9 + Math.cos(ang) * i, ty + 6 + Math.sin(ang) * i); }
      else if (a === 'up') { B(-1, ty - 14, 3, 14); for (var j = 0; j < 22; j += 2) L(0, ty - 16 - j); }
      else if (a === 'down') { B(-1, ty + 12, 3, 9); for (var k2 = 0; k2 < 20; k2 += 2) L(0, ty + 22 + k2); }
      else if (a === 'dash') { B(5, ty + 6, 7, 3); for (var d2 = 0; d2 < 14; d2 += 2) L(12 + d2, ty + 7); }
      else if (a === 'heal') { B(-3, ty + 4, 8, 3); D(0, ty + 1, 2, 3); }
      else { B(4, ty + 4, 3, 10); for (var q = 0; q < 12; q += 2) L(5 + q * 0.6, ty + 14 + q); }
    }
    bx.fillStyle = c; body.forEach(function (r) { bx.fillRect(sx(r[0], r[2]) - 1, Y + r[1] * s - 1, r[2] * s + 2, r[3] * s + 2); });   // обводка
    bx.fillStyle = '#000'; body.forEach(function (r) { bx.fillRect(sx(r[0], r[2]) + 1, Y + r[1] * s + 1, r[2] * s - 2, r[3] * s - 2); });
    bx.fillStyle = c; det.forEach(function (r) { bx.fillRect(sx(r[0], r[2]), Y + r[1] * s, r[2] * s, r[3] * s); });
    var hot = st === 's1' || st === 's2' || st === 's3' || st === 'up' || st === 'down' || st === 'dash' || st === 'run';
    bx.fillStyle = col && col !== '#ffffff' ? col : hot ? '#50e8ff' : '#2a6a78'; blade.forEach(function (q) { bx.fillRect(sx(q[0], 2), Math.round(Y + q[1] * s), 2 * s, 2 * s); });
    // след удара — дуга
    if ((st === 's1' || st === 's2' || st === 's3') && t > 0.03 && t < 0.16) { var hy = -24 + (st === 'heal' ? 3 : 0); bx.strokeStyle = 'rgba(80,232,255,0.6)'; bx.lineWidth = st === 's3' ? 5 : 3; bx.beginPath(); var r0 = (st === 's3' ? 34 : 28) * s; var A0 = f > 0 ? -1.2 : Math.PI + 1.2, A1 = f > 0 ? 1.2 : Math.PI - 1.2; bx.arc(X + f * 8 * s, Y + hy * s, r0, Math.min(A0, A1), Math.max(A0, A1)); bx.stroke(); }
    if (st === 'up' && t < 0.16) { bx.strokeStyle = 'rgba(80,232,255,0.6)'; bx.lineWidth = 3; bx.beginPath(); bx.arc(X, Y - 70, 46, -Math.PI + 0.4, -0.4); bx.stroke(); }
    if (st === 'down' && t < 0.16) { bx.strokeStyle = 'rgba(80,232,255,0.6)'; bx.lineWidth = 3; bx.beginPath(); bx.arc(X, Y - 10, 44, 0.4, Math.PI - 0.4); bx.stroke(); }
  }
  function digits(str, x, y, k, col) {   // цифры со своего листа — рядом со стилизованными надписями
    var cx = x; for (var i = 0; i < str.length; i++) { var r = ART && ART['d' + str.charAt(i)]; if (!r) continue; var w = Math.round(r[2] * k), h = Math.round(r[3] * k); if (col) tintImg(artImg, r, cx, y, w, h, false, col); else bx.drawImage(artImg, r[0], r[1], r[2], r[3], cx, y, w, h); cx += w + 2; } return cx; }
  function word(name, cx, y, k, col) {   // надпись боя со своего листа (по центру), цвет — умножением на белые буквы
    var r = ART && ART[name]; if (!r || !artOk()) return null; k = k >= 1.5 ? 2 : k >= 0.8 ? 1 : k;   /* масштаб ступенями 2x/1x — пиксели ровные, без мыла */
    var w = Math.round(r[2] * k), h = Math.round(r[3] * k), x = Math.round(cx - w / 2);
    if (col) tintImg(artImg, r, x, y, w, h, false, col); else bx.drawImage(artImg, r[0], r[1], r[2], r[3], x, y, w, h); return [x, y, w, h]; }
  function drawHud() {
    var p = G.p, b = G.b; if (!p || !b) return;
    // Глеб: маски-сердца + заряд
    txt(_L('ГЛЕБ'), 16, 14, '#ffffff', 2);
    for (var i = 0; i < PL.hp; i++) { var hr = artOk() && ART[i < p.hp ? 'ui_heart' : 'ui_heartE']; if (hr) bx.drawImage(artImg, hr[0], hr[1], hr[2], hr[3], 16 + i * 22, 34, hr[2], hr[3]); else txt('♥', 16 + i * 18, 36, i < p.hp ? '#ffffff' : '#333333', 2); }
    // заряд: 3 чётких ячейки в белой рамке (в цвет сердец), неполная ячейка — тусклая и растёт
    var BY = 58, SW = 30, SH = 8, bw2 = 3 * SW + 4 * 2 + 2;   /* по 2 px чёрного зазора и слева, и справа от ячеек */
    bx.fillStyle = '#ffffff'; bx.fillRect(16, BY, bw2, SH + 4); bx.fillStyle = '#000'; bx.fillRect(17, BY + 1, bw2 - 2, SH + 2);
    for (var e = 0; e < 3; e++) { var fill = Math.max(0, Math.min(1, p.energy - e)), cx2 = 18 + e * (SW + 2) + 1; bx.fillStyle = '#1c1c1c'; bx.fillRect(cx2, BY + 2, SW, SH); if (fill > 0) { bx.fillStyle = fill >= 1 ? '#50e8ff' : '#2a7c8c'; bx.fillRect(cx2, BY + 2, Math.round(SW * fill), SH); if (fill >= 1) { bx.fillStyle = '#c8f8ff'; bx.fillRect(cx2, BY + 2, SW, 1); } } }
    var ub = [0, 0, bw2, SH + 4];
    var co = artOk() && ART.ui_coin;
    for (var l = 0; l < 3; l++) { if (co) { bx.globalAlpha = l < G.lives ? 1 : 0.22; bx.drawImage(artImg, co[0], co[1], co[2], co[3], 16 + (ub ? ub[2] + 8 : 80) + l * (co[2] + 4), BY + Math.round(((ub ? ub[3] : 25) - co[3]) / 2), co[2], co[3]); bx.globalAlpha = 1;   /* потраченная попытка — тусклая монетка */ } else { bx.fillStyle = l < G.lives ? '#ffd040' : '#333'; bx.fillRect(16 + l * 10, 70, 6, 6); } }
    // Бадди: полоса жизни, раунд
    var nm = b.voke && Math.floor(G.t * 5) % 3 === 0 ? _L('ВОУК') : _L('БАДИХОРРОР'), bbr = artOk() && ART.ui_bossbar, bbi = bbr && ART.ui_bossbar_in;
    var bdg = artOk() && ART.ui_bossbadge;
    if (bdg) {   /* полоса босса: чёткая пиксельная рамка как у шкалы Глеба, деления по 10%, пустая часть — тёмная штриховка; голова-бейдж «держит» правый конец */
      var BX1 = W - 12 - bdg[2] + 10, BX0 = BX1 - 250, BY0 = 30, BH = 14, ix = BX0 + 3, iy = BY0 + 3, iw = BX1 - BX0 - 6, ih = BH - 6, vc = '#ffffff';   /* рамка всегда белая — под Воуком красное небо, красная рамка бы терялась */
      txtO(nm, BX1 - 16 - tw(nm, 2), 12, b.voke ? '#ff3040' : '#ffffff', 2);   // с обводкой — читается и на красном небе
      bx.fillStyle = vc; bx.fillRect(BX0 + 1, BY0, BX1 - BX0 - 2, BH); bx.fillRect(BX0, BY0 + 1, BX1 - BX0, BH - 2);   // рамка со скошенными углами
      bx.fillStyle = '#000'; bx.fillRect(BX0 + 2, BY0 + 2, BX1 - BX0 - 4, BH - 4);
      bx.fillStyle = '#1c1c1c'; for (var hx = 0; hx < iw; hx += 2) bx.fillRect(ix + hx, iy + ((hx >> 1) & 1) * 2, 1, ih - 2);   // штриховка пустоты
      var hp = Math.max(0, b.hp / b.max), tr2 = Math.max(hp, (b.trail || 0) / b.max), wh = Math.round(iw * hp), wt = Math.round(iw * tr2);
      bx.fillStyle = '#ffd040'; bx.fillRect(ix + iw - wt, iy, wt, ih);
      if (wh > 0) { bx.fillStyle = b.voke ? '#ff3040' : '#ffffff'; bx.fillRect(ix + iw - wh, iy, wh, ih); bx.fillStyle = b.voke ? '#ff9aa6' : '#ffffff'; bx.fillRect(ix + iw - wh, iy, wh, 1); bx.fillStyle = b.voke ? '#9a1020' : '#8a8a8a'; bx.fillRect(ix + iw - wh, iy + ih - 2, wh, 2); }   // блик сверху, тень снизу
      bx.fillStyle = '#000'; for (var tk2 = 1; tk2 < 10; tk2++) bx.fillRect(ix + Math.round(iw * tk2 / 10), iy, 1, ih);   // деления
      if (hp > 0 && hp < 0.25 && Math.floor(G.t * 6) % 2) { bx.fillStyle = '#ff3040'; bx.fillRect(ix + iw - wh, iy, wh, ih); }   // мало здоровья — мигает
      // левый конец — шипы, как у Бадди на голове
      for (var dy5 = 0; dy5 < BH; dy5++) { var c5 = Math.abs(dy5 - (BH - 1) / 2), ext = Math.round(7 - c5); bx.fillStyle = vc; bx.fillRect(BX0 - ext, BY0 + dy5, ext + 2, 1); if (ext > 2 && dy5 > 1 && dy5 < BH - 2) { bx.fillStyle = '#000'; bx.fillRect(BX0 - ext + 2, BY0 + dy5, ext, 1); } }   // левый конец — остриё
      // бейдж на круглой плашке: чёрный диск с кромкой, полоса уходит под него
      var bcx = BX1 - 12 + Math.round(bdg[2] / 2), bcy = BY0 + BH / 2, R1 = 25;
      for (var dy2 = -R1; dy2 <= R1; dy2++) { var hw2 = Math.floor(Math.sqrt(R1 * R1 - dy2 * dy2)); bx.fillStyle = vc; bx.fillRect(bcx - hw2, bcy + dy2, hw2 * 2 + 1, 1); }
      for (var dy3 = -(R1 - 2); dy3 <= R1 - 2; dy3++) { var hw3 = Math.floor(Math.sqrt((R1 - 2) * (R1 - 2) - dy3 * dy3)); bx.fillStyle = '#000'; bx.fillRect(bcx - hw3, bcy + dy3, hw3 * 2 + 1, 1); }
      bx.fillStyle = b.voke ? '#5a0a14' : '#262626'; for (var dy4 = -(R1 - 5); dy4 <= R1 - 5; dy4 += 2) { var hw4 = Math.floor(Math.sqrt((R1 - 5) * (R1 - 5) - dy4 * dy4)); bx.fillRect(bcx - hw4, bcy + dy4, hw4 * 2 + 1, 1); }   // внутри — строки, как у экрана
      var shk = b.hurt > 0 ? Math.round((Math.random() - 0.5) * 3) : 0;   // голова вздрагивает от удара
      bx.drawImage(artImg, bdg[0], bdg[1], bdg[2], bdg[3], bcx - Math.round(bdg[2] / 2) + shk, bcy - Math.round(bdg[3] / 2) + 1, bdg[2], bdg[3]);
      for (var r = 0; r < 3; r++) { var px5 = BX0 + 4 + r * 14, py5 = BY0 + BH + 8, dc = r < G.round ? '#ffd040' : r === G.round ? '#ffffff' : '#3a3a3a';   /* раунды — ромбики: пройден — золотой, текущий — белый мигает, впереди — серый */
        if (r === G.round && Math.floor(G.t * 3) % 2) dc = '#9a9a9a';
        for (var dd = -4; dd <= 4; dd++) { var ww = 4 - Math.abs(dd); bx.fillStyle = dc; bx.fillRect(px5 - ww, py5 + dd, ww * 2 + 1, 1); }
        if (r >= G.round) { bx.fillStyle = '#000'; for (var de = -2; de <= 2; de++) { var we = 2 - Math.abs(de); bx.fillRect(px5 - we, py5 + de, we * 2 + 1, 1); } } }
    } else {
    var nm = b.voke && Math.floor(G.t * 5) % 3 === 0 ? _L('ВОУК') : _L('БАДИХОРРОР'), bw = 260, bxp = W - 16 - bw; txt(nm, W - 16 - tw(nm, 2), 14, b.voke ? '#ff3040' : '#ffffff', 2);
      bx.fillStyle = '#fff'; bx.fillRect(bxp - 2, 34, bw + 4, 12); bx.fillStyle = '#000'; bx.fillRect(bxp, 36, bw, 8);
      var hp = Math.max(0, b.hp / b.max), tr2 = Math.max(hp, (b.trail || 0) / b.max); bx.fillStyle = '#ffd040'; bx.fillRect(bxp + bw - Math.round(bw * tr2), 36, Math.round(bw * tr2), 8);   /* жёлтый «хвост» — сколько снял последним ударом */
      bx.fillStyle = b.voke ? '#ff3040' : '#ffffff'; bx.fillRect(bxp + bw - Math.round(bw * hp), 36, Math.round(bw * hp), 8);
      for (var r = 0; r < 3; r++) { var pr2 = artOk() && ART.ui_pip; if (pr2 && r < G.round) bx.drawImage(artImg, pr2[0], pr2[1], pr2[2], pr2[3], W - 16 - (3 - r) * 16, 52, pr2[2], pr2[3]); else { bx.fillStyle = r < G.round ? '#ffd040' : r === G.round ? '#ffffff' : '#333'; bx.fillRect(W - 16 - (3 - r) * 16, 52, 10, 10); } }
    }
    if (artOk() && ART.w_round && ART.d1) { var tr = ART.w_round, tk = 0.34, rw_ = Math.round(tr[2] * tk), rh_ = Math.round(tr[3] * tk), dw = Math.round(ART.d1[2] * tk); var tx0 = Math.round(W / 2 - (rw_ + 4 + dw) / 2); bx.globalAlpha = 0.8; bx.drawImage(artImg, tr[0], tr[1], tr[2], tr[3], tx0, 8, rw_, rh_); digits('' + (G.round + 1), tx0 + rw_ + 4, 8, tk, '#ffd040'); bx.globalAlpha = 1; }   /* «РАУНД N» сверху — теми же спрайтами, что и большая надпись */
    else txtC(_L('РАУНД ') + (G.round + 1), W / 2, 14, '#9a9a9a', 1);
  }
  // портреты (portraits.png): эмоция -> [рот закрыт, рот открыт]
  var POR = { g: { n: [0, 3], a: [1, 4], s: [2, 6], w: [5, 24], m: [7, 25] },   /* 24–30 — свои «рот открыт» (gleb_open / buddy_open) */
              b: { n: [8, 11], y: [12, 27], a: [14, 29], w: [10, 26], k: [15, 30], h: [13, 28] },
              v: { n: [16, 18], r: [21, 18], x: [23, 18] } };
  function drawDlg() {
    var D = G.dlg, x = 20, y = 10, w = 600, h = 104, who = D.who ? D.who[D.i] : 'b', emo = D.emo ? D.emo[D.i] : 'n', gl = who === 'g', vk = who === 'v';   /* окно — сверху: снизу персонажи, их головы не лезут на рамку */
    // рамка — чистым пикселем (у сгенерированной рамки были грязные заклёпки и ступеньки): чёрное окно, белая кромка 2 px со срезанными углами, тонкая внутренняя линия
    pxFrame(x, y, w, h, vk);
    var ubx = true;
    var talking = D.n < (D.lines[D.i] || '').length, set = (POR[who] || POR.b)[emo] || (POR[who] || POR.b).n;
    var fi = talking && Math.floor(G.t * 8) % 2 ? set[1] : set[0];
    if (vk && Math.random() < 0.08) fi = [17, 19, 20, 22][Math.floor(Math.random() * 4)];   // Воук сбоит
    var pr = artOk() && ART['pr' + fi], ix = x + 14, iy = y + 12, iw = 72, ih = 80;   /* своё окошко под портрет внутри рамки: голова целиком помещается, срез тела стоит на нижней кромке */
    if (pr) { bx.fillStyle = vk ? '#ff3040' : '#ffffff'; bx.fillRect(ix - 2, iy - 2, iw + 4, 2); bx.fillRect(ix - 2, iy + ih, iw + 4, 2); bx.fillRect(ix - 2, iy, 2, ih); bx.fillRect(ix + iw, iy, 2, ih); }
    if (pr) { bx.save(); bx.beginPath(); bx.rect(ix, iy, iw, ih); bx.clip(); var gx = (vk && Math.random() < 0.1) ? Math.round((Math.random() - 0.5) * 6) : 0;
      bx.drawImage(artImg, pr[0], pr[1], pr[2], pr[3], ix + gx, iy, iw, ih);   /* кадр с листа ровно в окошко */   /* портрет стоит на нижнем крае окна */
      bx.restore(); }
    else if (porImg && porImg.complete && porImg.naturalWidth) { var fr = vk ? (Math.floor(G.t * 9) % 2 ? 11 : 10) : G.mode === 'over' ? 9 : talking ? (Math.floor(G.t * 9) % 2 ? 2 : 3) : 0; bx.save(); bx.beginPath(); bx.rect(ix, iy, iw, ih); bx.clip(); bx.drawImage(porImg, fr * PW, 2, PW, PH - 2, ix - 26, iy, PW, PH - 2); bx.restore(); }
    var s = (D.lines[D.i] || '').slice(0, Math.floor(D.n)), ls = wrap(s, 38), tx = x + 104;
    txt(gl ? _L('ГЛЕБ') : vk ? _L('ВОУК') : _L('БАДИХОРРОР'), tx, y + 14, gl ? '#50e8ff' : vk ? '#ff3040' : '#ffd040', 2);
    ls.forEach(function (l, i) { txt(l, tx, y + 40 + i * 19, vk ? '#ff3040' : '#ffffff', 2); });
    if (!talking && Math.floor(G.t * 2) % 2) { bx.fillStyle = vk ? '#ff3040' : '#ffffff'; for (var tr = 0; tr < 4; tr++) bx.fillRect(x + w - 30 + tr, y + h - 22 + tr, 8 - tr * 2, 1); }   /* ▼ — можно листать */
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
    } catch (e) { console.warn('bhslash: шейдер не собрался, CPU-запас', e); gl = null; return false; }
  }
  function compose() {
    var o = fx2; o.imageSmoothingEnabled = false; o.globalAlpha = 1; o.fillStyle = '#000'; o.fillRect(0, 0, W, H);
    var sx = 1, sy = 1, fl = 0;
    if (G.crt) { var t = G.crt.t; if (G.crt.mode === 'on') { sx = t < 0.18 ? Math.max(0.02, t / 0.18) : 1; sy = t < 0.18 ? 0.006 : Math.min(1, (t - 0.18) / 0.22); fl = t < 0.45 ? (1 - t / 0.45) * 0.35 : 0; } else { sy = t < 0.2 ? Math.max(0.006, 1 - t / 0.2) : 0.006; sx = t < 0.2 ? 1 : Math.max(0, 1 - (t - 0.2) / 0.3); } }
    var dw = Math.round(W * sx), dh = Math.round(H * sy), dx = (W - dw) >> 1, dy = (H - dh) >> 1;
    if (sy < 0.02) { if (sx > 0.01) { o.fillStyle = '#fff'; o.fillRect(dx, (H >> 1) - 1, dw, 2); } } else o.drawImage(bc, dx, dy, dw, dh);
    if (fl > 0 && sy >= 0.02) { o.globalAlpha = Math.round(fl * 8) / 10; o.fillStyle = '#fff'; o.fillRect(dx, dy, dw, dh); o.globalAlpha = 1; }
    if (G.glitch > 0 || (G.b && G.b.voke && Math.random() < 0.02)) for (var k = 0; k < 6; k++) { var yy = (Math.random() * H) | 0, hh = 2 + ((Math.random() * 12) | 0), off = ((Math.random() - 0.5) * 24) | 0; o.drawImage(fc, 0, yy, W, hh, off, yy, W, hh); }   // Воук рвёт картинку
  }
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function cpuOut() {
    var id = fx2.getImageData(0, 0, W, H), d = id.data, i = 0;
    for (var y = 0; y < H; y++) { var line = (y & 1) ? 0.9 : 1; for (var x = 0; x < W; x++, i += 4) { var t = (BAYER[((y & 3) << 2) | (x & 3)] - 7.5) * 0.6;
      for (var k = 0; k < 3; k++) { var v = d[i + k] * line + t; d[i + k] = v <= 0 ? 0 : v >= 255 ? 255 : (v >> 3) << 3; } } }
    octx.putImageData(id, 0, 0);
  }
  var ESC_HOLD = 1.2;
  function escHoldDraw() {   // полоска «держи Esc» в левом верхнем углу — такая же, как в тетрисе и бою с Бадихоррором (и в любом экране игры)
    if (!(G.escT > 0.08)) return; var k = Math.min(1, G.escT / ESC_HOLD), t = _L('ВЫХОД: ДЕРЖИ ESC'), bw = tw(t) + 20;
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.globalAlpha = 1;
    bx.fillStyle = '#000'; bx.fillRect(8, 8, bw, 40); bx.fillStyle = '#fff'; bx.fillRect(8, 8, bw, 2); bx.fillRect(8, 46, bw, 2); bx.fillRect(8, 8, 2, 40); bx.fillRect(6 + bw, 8, 2, 40);
    txt(t, 18, 15, '#ffffff'); bx.fillStyle = '#303030'; bx.fillRect(18, 34, bw - 20, 6); bx.fillStyle = '#ffe040'; bx.fillRect(18, 34, Math.round((bw - 20) * k), 6);
  }
  function output() { escHoldDraw(); compose(); if (gl) { gl.bindTexture(gl.TEXTURE_2D, glTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fc); gl.uniform1f(glU.time, (performance.now() * 0.001) % 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); } else cpuOut(); }

  // ---------------------------------------------------------------- ввод
  var escSwallow = false;   // после выхода по зажатому Esc глотаем его автоповтор до отпускания, чтобы игра не открыла паузу (как в тетрисе и бою с Бадихоррором)
  function onKey(e) {
    if (!G.on) { if (escSwallow && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (e.type === 'keyup') escSwallow = false; } return; }
    e.preventDefault(); e.stopImmediatePropagation();
    var down = e.type === 'keydown', c = e.code;
    if (!down && c === 'Escape') escSwallow = false;   // отпустил ещё во время выключения ЭЛТ — глотать больше нечего
    if (down && !e.repeat) {
      if (c === 'Enter' || c === 'NumpadEnter' || c === 'KeyZ' || (G.mode !== 'play' && G.mode !== 'roundIn' && c === 'Space')) pressed.confirm = true;
      if (c === 'KeyX' || c === 'Backspace') { if (G.mode === 'play') pressed.attack = true; else pressed.cancel = true; }
      if (c === 'KeyJ') pressed.attack = true;
      if (c === 'Space' || (G.mode === 'play' && c === 'KeyZ')) pressed.jump = true;
      if (c === 'KeyK' || c === 'KeyC' || c === 'ShiftLeft' || c === 'ShiftRight') pressed.dash = true;
      if (c === 'ArrowUp' || c === 'KeyW') pressed.up = true; if (c === 'ArrowDown' || c === 'KeyS') pressed.down = true; if (c === 'ArrowLeft' || c === 'KeyA') pressed.left = true; if (c === 'ArrowRight' || c === 'KeyD') pressed.right = true;
    }
    keys[c] = down;
  }
  function onMouse(e) { if (!G.on) return; e.preventDefault(); e.stopImmediatePropagation();   // ЛКМ — удар (в меню — выбрать)
    if (e.type !== 'mousedown') return; if (e.button === 0) { if (G.mode === 'play') pressed.attack = true; else pressed.confirm = true; } }   /* ПКМ не используется — в браузерах ломает управление */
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
      cv = document.createElement('canvas'); cv.id = 'bhslashCv'; cv.width = W; cv.height = H;
      cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9500;background:#000;object-fit:contain;image-rendering:pixelated;image-rendering:crisp-edges;cursor:none;display:none';
      document.body.appendChild(cv); if (!glInit(cv)) octx = cv.getContext('2d');
      bc = document.createElement('canvas'); bc.width = W; bc.height = H; bx = bc.getContext('2d');
      fc = document.createElement('canvas'); fc.width = W; fc.height = H; fx2 = fc.getContext('2d', { willReadFrequently: !gl });
    }
    if (!porImg && window.__bhtPortraits) { porImg = new Image(); porImg.src = window.__bhtPortraits.src; PW = window.__bhtPortraits.w; PH = window.__bhtPortraits.h; }
    if (!atlasImg && window.BHFight && window.BHFight.atlas) { var at = window.BHFight.atlas(); ATLAS = at.map; atlasImg = new Image(); atlasImg.src = at.src; }
    if (!artImg && window.__bhsArt) { ART = window.__bhsArt.map; artImg = new Image(); artImg.src = window.__bhsArt.src; }
    keys = Object.create(null); pressed = Object.create(null);
    G = { on: true, t: 0, mode: 'boot', bt: 0, crt: { mode: 'on', t: 0 }, shake: 0, flash: 0, glitch: 0, fx: [], proj: [], minions: [], waves: [], blasters: [], spect: makeSpect(), round: 0, lives: 3, deaths: 0, pid: 0, result: null, p: null, b: null, dlg: null, introDone: false };
    cv.style.display = 'block'; S.crtOn(); musMode = '';
    lastT = performance.now(); raf = requestAnimationFrame(frame);
  }
  function exit() { if (!G.on || (G.crt && G.crt.mode === 'off')) return; music(''); S.crtOff(); G.crt = { mode: 'off', t: 0 }; }
  function finish() {
    G.on = false; cancelAnimationFrame(raf); if (cv) cv.style.display = 'none'; keys = Object.create(null);
    var res = G.result || { quit: true }; res.deaths = G.deaths || 0;
    if (ownCtx && A) { try { A.close(); } catch (e) {} A = null; }
    var cb = opts && opts.onExit; opts = null; if (cb) setTimeout(function () { cb(res); }, 0);
  }
  window.BHSlash = { start: start, active: function () { return !!G.on; }, reset: function () { if (!G.on) G = { on: false }; } };   // новая игра: вступление, раунды — с нуля
  __dv.bhsGod = function () { if (!G.on) return 'игра не идёт'; G.god = !G.god; return G.god ? 'бессмертие вкл' : 'бессмертие выкл'; };
  __dv.bhsWin = function () { if (G.on && G.b && G.mode === 'play') { G.b.hp = 0; return 'раунд выигран'; } return 'не в бою'; };
  __dv.bhsState = function () { return G.on ? { mode: G.mode, round: G.round, lives: G.lives, hp: G.p && G.p.hp, energy: G.p && +G.p.energy.toFixed(2), boss: G.b && { hp: +G.b.hp.toFixed(1), st: G.b.st, voke: G.b.voke }, minions: G.minions.length } : 'выкл'; };
  window.__bhsTest = { get G() { return G; }, keys: function () { return keys; }, pr: function () { return pressed; }, press: function (k) { pressed[k] = true; } };
})();
