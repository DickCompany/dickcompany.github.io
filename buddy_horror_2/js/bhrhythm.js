/* =====================================================================================================
   БАДДИ БИТ — мини-игра на компе Глеба (вечер перед четвёртой ночью). Четвёртая игра Бадди-тренера: ритм-баттл.
   Соперник поёт фразу — Глеб повторяет её стрелками, нота в ноту. 4 песни (музыка и MIDI пользователя):
   1–3 — против Бадихоррора, в 4-й в провод влезает Воук и поёт сам («Голос — есть»).
   Чарты — js/bhrhythm_charts.js (tools/bhrhythm/chart.py из MIDI: дорожки «Бадди» — соперник, «Глеб» — игрок).
   Песни — assets/bhrhythm_songs.js (tools/bhrhythm/pack_songs.py), подгружается только при запуске игры.
   Стиль — как у прошлых игр на компе: тот же экран (5 бит + Байер, строки, зерно, ЭЛТ — шейдер из js/bhfight.js), чёрно-белое,
   цветом только важное: стрелки полос и опасность. Графика: свой атлас window.__bhrArt (tools/bhrhythm/build_art.py из листов
   ChatGPT, промпты — tools/bhrhythm/prompts/), пока его нет — спрайты из «Бадди Комбат» (window.__bhsArt) и рисунок кодом.
   Отдельный модуль: window.BHRhythm.start(opts) / BHRhythm.active(). opts: ctx, sfxOut, snd(key,v,r), music(cmd), onExit(res).
   Управление: ←↓↑→ или WASD (или D F J K) — ноты; ENTER / ПРОБЕЛ / Z — выбрать; Esc — держать для выхода.
   Звуки: ключи bhr* в assets/sounds.js (промпты — tools/sounds.json), нет файла — процедурные.
   Отладка: bhrGod() — без проигрыша, bhrWin() — песня пройдена, bhrState(), bhrSong(n) — сразу песня n (1–4).
   ===================================================================================================== */
(function () {
  'use strict';
  var __dv = {};
  var W = 640, H = 360;
  var cv = null, bc = null, bx = null, fc = null, fx2 = null, octx = null, gl = null, glTex = null, glU = {};
  var opts = null, raf = 0, lastT = 0;
  var keys = Object.create(null), pressed = Object.create(null);
  var G = { on: false }, god = false;
  var LANE_COL = ['#60b0ff', '#ffffff', '#ffd040', '#ff7a30'];   // ← ↓ ↑ →
  var LANE_KEYS = [['ArrowLeft', 'KeyA'], ['ArrowDown', 'KeyS'], ['ArrowUp', 'KeyW'], ['ArrowRight', 'KeyD']];
  var JUDGE = [[0.045, _L('ИДЕАЛЬНО'), '#ffd040', 350, 0.024], [0.09, _L('ХОРОШО'), '#ffffff', 200, 0.018], [0.14, _L('ПЛОХО'), '#a0a0a0', 50, 0.006]], MISS_WIN = 0.16;
  var PROG_KEY = 'bhr_prog_v1', GHOST_KEY = 'bhr_ghost_v1';
  function ghostOn() { try { return localStorage.getItem(GHOST_KEY) === '1'; } catch (e) { return false; } }   /* гост-таппинг: по умолчанию ВЫКЛ — лишнее нажатие = промах */
  function ghostSet(v) { try { localStorage.setItem(GHOST_KEY, v ? '1' : '0'); } catch (e) {} }

  // ---------------------------------------------------------------- шрифт (5x7 из игры, как в bhslash.js)
  var GLF = {}, GA = {};
  function fontInit() { var f = window.__bhFont || {}, k; GLF = {}; GA = {}; for (k in (f.F || {})) GLF[k] = f.F[k]; for (k in (f.A || {})) GA[k] = f.A[k];
    var EX = { '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'], '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'], '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
      '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'], ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'], '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
      '—': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'], '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'], ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
      '«': ['00000', '00101', '01010', '10100', '01010', '00101', '00000'], '»': ['00000', '10100', '01010', '00101', '01010', '10100', '00000'], 'x': ['00000', '10001', '01010', '00100', '01010', '10001', '00000'],
      '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'] };
    for (k in EX) if (!GLF[k]) GLF[k] = EX[k]; }
  var gcache = {};
  function glyph(ch, col) { var key = ch + col; if (gcache[key] !== undefined) return gcache[key]; var g = GLF[ch]; if (!g) return (gcache[key] = null);
    var c = document.createElement('canvas'); c.width = 5; c.height = 7; var x = c.getContext('2d'); x.fillStyle = col;
    for (var r = 0; r < 7; r++) for (var q = 0; q < 5; q++) if (g[r].charAt(q) === '1') x.fillRect(q, r, 1, 1); return (gcache[key] = c); }
  function txt(s, x, y, col, sc) { if (BHL.en) s = BHL.T(s); sc = sc || 2; x = Math.round(x); y = Math.round(y);
    for (var i = 0; i < s.length; i++) { var ch = s.charAt(i); if (ch !== 'x') ch = ch.toUpperCase(); ch = GA[ch] || ch; if (ch === ' ') continue; var g = glyph(ch, col || '#fff'); if (g) bx.drawImage(g, x + i * 6 * sc, y, 5 * sc, 7 * sc); } }
  function txtO(s, x, y, col, sc) { sc = sc || 2; var o = Math.max(1, sc >> 1); [[-o, 0], [o, 0], [0, -o], [0, o], [-o, -o], [o, o], [-o, o], [o, -o]].forEach(function (d) { txt(s, x + d[0], y + d[1], '#000', sc); }); txt(s, x, y, col, sc); }
  function tw(s, sc) { if (BHL.en) s = BHL.T(s); sc = sc || 2; return s.length * 6 * sc - sc; }
  function txtC(s, cx, y, col, sc, outline) { (outline ? txtO : txt)(s, cx - tw(s, sc) / 2, y, col, sc); }
  function wrap(s, n) { var w = s.split(' '), out = [], cur = ''; w.forEach(function (x) { if ((cur + ' ' + x).trim().length > n) { out.push(cur.trim()); cur = x; } else cur += ' ' + x; }); if (cur.trim()) out.push(cur.trim()); return out; }

  // ---------------------------------------------------------------- звук
  var A = null, sfxOut = null, musOut = null, ownCtx = false, noiseB = null;
  function audioInit() {
    A = opts.ctx || null;
    if (!A) { try { A = new (window.AudioContext || window.webkitAudioContext)(); ownCtx = true; } catch (e) { A = null; } }
    if (!A) return; if (A.state === 'suspended') { try { A.resume(); } catch (e) {} }
    var g = A.createGain(); g.gain.value = 0.5; var lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7500; g.connect(lp); lp.connect(opts.sfxOut || A.destination); sfxOut = g;
    musOut = A.createGain(); musOut.gain.value = 1; musOut.connect(opts.musOut || opts.sfxOut || A.destination);   /* песни — по ползунку МУЗЫКА игры */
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
    blip: function (w) { var k = w === 'g' ? 'bhrBlipG' : w === 'v' ? 'bhrBlipV' : w === 'b' ? 'bhrBlipB' : 'bhrBlip'; snd(k, function () { snd('bhrBlip', function () { tone(w === 'v' ? 200 + Math.random() * 60 : w === 'g' ? 980 + Math.random() * 120 : 700 + Math.random() * 100, 0.03, w === 'v' ? 'sawtooth' : 'square', 0.02); }, 0.5); }, 0.6, 0.94 + Math.random() * 0.12); },
    bad: function () { snd('bhrBadHit', function () { noise(0.35, 0.1, 2600); tone(110, 0.4, 'sawtooth', 0.07, 45); }); },
    combo: function () { snd('bhrComboLost', function () { tone(520, 0.16, 'square', 0.04, 200); }, 0.7); },
    glitch: function () { snd('bhrGlitch', function () { noise(0.12, 0.04, 5000); }, 0.6, 0.9 + Math.random() * 0.2); },
    ending: function () { snd('bhrEnding', function () { [392, 523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.3, 'square', 0.05, null, A ? A.currentTime + i * 0.14 : 0); }); }); },
    unlock: function () { snd('bhrUnlock', function () { [784, 1046, 1318].forEach(function (f, i) { tone(f, 0.12, 'square', 0.05, null, A ? A.currentTime + i * 0.06 : 0); }); }); },
    select: function () { snd('bhrSelect', function () { tone(660, 0.05, 'square', 0.04); }); },
    confirm: function () { snd('bhrConfirm', function () { tone(523, 0.08, 'square', 0.05); tone(784, 0.14, 'square', 0.05, null, A ? A.currentTime + 0.08 : 0); }); },
    back: function () { snd('bhrBack', function () { tone(392, 0.08, 'square', 0.04, 260); }); },
    count: function (n) { snd(['bhrCountGo', 'bhrCount1', 'bhrCount2', 'bhrCount3'][n], function () { tone(n ? 440 : 880, n ? 0.12 : 0.3, 'square', 0.06); }); },
    miss: function () { snd('bhrMiss', function () { tone(180 + Math.random() * 60, 0.18, 'sawtooth', 0.05, 90); noise(0.1, 0.03, 900); }, 0.8, 0.9 + Math.random() * 0.2); },
    lose: function () { snd('bhrLose', function () { noise(0.5, 0.08, 2500); tone(300, 0.9, 'sawtooth', 0.06, 60); }); },
    retry: function () { snd('bhrRetry', function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.12, 'square', 0.05, null, A ? A.currentTime + i * 0.07 : 0); }); }); },
    clear: function () { snd('bhrClear', function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.18, 'square', 0.05, null, A ? A.currentTime + i * 0.09 : 0); }); }); },
    voke: function () { snd('bhrVokeIn', function () { noise(0.9, 0.1, 3000); tone(90, 1.2, 'sawtooth', 0.08, 40); }); },
    crtOn: function () { snd('bhrCrtOn', function () { noise(0.25, 0.05, 4000); tone(60, 0.3, 'sine', 0.05); }); },
    pause: function () { snd('bhrPause', function () { tone(500, 0.25, 'square', 0.04, 90); }); },
    vokeOut: function () { snd('bhrVokeOut', function () { noise(0.6, 0.08, 2000); tone(220, 0.7, 'sawtooth', 0.06, 30); }); },
    rank: function (s) { snd('bhrRank', function () { tone(s === 'S' ? 880 : 520, 0.18, 'square', 0.06); noise(0.08, 0.05, 3000); }); },
    holdDrop: function () { snd('bhrHoldDrop', function () { tone(330, 0.12, 'triangle', 0.04, 160); }, 0.7); },
    comboUp: function () { snd('bhrComboUp', function () { [660, 880].forEach(function (f, i) { tone(f, 0.08, 'square', 0.035, null, A ? A.currentTime + i * 0.06 : 0); }); }, 0.8); },
    crtOff: function () { snd('bhrCrtOff', function () { tone(1200, 0.2, 'sine', 0.04, 80); }); }
  };
  function music(m) { if (opts && opts.music) return opts.music(m || 'stop'); return false; }

  // ---------------------------------------------------------------- песни: подгрузка и декодирование
  var songBuf = {}, songsReq = false, menuSrc = null, songNorm = {}, LIVE = [];
  var MUS_REF = 0.07, MENU_REF = 0.05;   /* целевой «активный» RMS песен и меню: файлы автора свёдены громко (−13 дБ), без выравнивания они глушили все звуки */
  function bufNorm(key, b, ref) {   // коэффициент громкости буфера (как sndMeasure в game.js, по каждому 4-му сэмплу)
    if (songNorm[key]) return songNorm[key]; var d = b.getChannelData(0), pk = 0, i, a, sum = 0, cnt = 0;
    for (i = 0; i < d.length; i += 4) { a = d[i] < 0 ? -d[i] : d[i]; if (a > pk) pk = a; }
    var gate = Math.max(0.003, pk * 0.06); for (i = 0; i < d.length; i += 4) { a = d[i]; if (a > gate || a < -gate) { sum += a * a; cnt++; } }
    var rms = cnt ? Math.sqrt(sum / cnt) : 0.1; return (songNorm[key] = Math.max(0.05, Math.min(3, ref / rms)));
  }
  function track(s) { LIVE.push(s); s.onended = function () { var i = LIVE.indexOf(s); if (i >= 0) LIVE.splice(i, 1); }; return s; }
  function killAll() { LIVE.slice().forEach(function (s) { try { s.stop(0); } catch (e) {} }); LIVE = []; menuSrc = null; G.inst = G.vox = null; }   /* выход: ни одна песня/меню не остаётся играть */
  function songsScript(cb) {
    if (window.__bhrSongs) { cb(true); return; }
    if (songsReq) { var iv = setInterval(function () { if (window.__bhrSongs || songsReq === 'fail') { clearInterval(iv); cb(!!window.__bhrSongs); } }, 100); return; }
    songsReq = true; var s = document.createElement('script'); s.src = 'assets/bhrhythm_songs.js';
    s.onload = function () { cb(!!window.__bhrSongs); }; s.onerror = function () { songsReq = 'fail'; cb(false); }; document.head.appendChild(s);
  }
  function decode(key, cb) {
    if (songBuf[key]) { cb(songBuf[key]); return; }
    var d = window.__bhrSongs && window.__bhrSongs[key]; if (!d || !A) { cb(null); return; }
    try { var b64 = d.slice(d.indexOf(',') + 1), bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      var done = false, ok = function (b) { if (done) return; done = true; songBuf[key] = b; cb(b); }, bad = function () { if (done) return; done = true; cb(null); };
      var p = A.decodeAudioData(u.buffer, ok, bad); if (p && p.then) p.then(ok, bad); } catch (e) { cb(null); }
  }
  function menuMusic(on) {
    if (menuSrc) { try { var t = A.currentTime; menuSrc.g.gain.cancelScheduledValues(t); menuSrc.g.gain.setValueAtTime(menuSrc.g.gain.value, t); menuSrc.g.gain.linearRampToValueAtTime(0, t + 0.3); menuSrc.s.stop(t + 0.35); } catch (e) {} menuSrc = null; }
    if (!on || !A) return;
    decode('menu', function (b) { if (!b || !G.on || menuSrc || (G.mode !== 'title' && G.mode !== 'boot') || (G.crt && G.crt.mode === 'off')) return; var s = track(A.createBufferSource()), g = A.createGain(); s.buffer = b; s.loop = true; g.gain.setValueAtTime(0, A.currentTime); g.gain.linearRampToValueAtTime(bufNorm('menu', b, MENU_REF), A.currentTime + 0.6); s.connect(g); g.connect(musOut); s.start(); menuSrc = { s: s, g: g }; });
  }

  // ---------------------------------------------------------------- графика: свой атлас или спрайты «Бадди Комбат»
  var artImg = null, ART = {}, bhsImg = null, BHS = {}, BGA = null;   /* BGA: анимированные фоны window.__bhrBg (8 кадров на фон) */
  function imgOk(im) { return im && im.complete && im.naturalWidth > 0; }
  function sprite(name, x, y, k, flip, alpha, q) {   // кадр атласа по точке привязки (ноги); q = {sx, sy, dx, dy} — сжатие/растяжение от ног и сдвиг
    var r = null, im = null;
    if (imgOk(artImg) && ART[name]) { r = ART[name]; im = artImg; }
    if (!r) { var alias = BHS_ALIAS[name]; if (alias && imgOk(bhsImg) && BHS[alias]) { r = BHS[alias]; im = bhsImg; k = (k || 1) * 1.45; } }
    if (!r) return false; k = k || 1;
    var w = r[2] * k, h = r[3] * k, ax = (r[4] || r[2] / 2) * k, ay = (r[5] || r[3]) * k;
    bx.save(); if (alpha != null) bx.globalAlpha = alpha; bx.translate(Math.round(x + (q ? q.dx || 0 : 0)), Math.round(y + (q ? q.dy || 0 : 0))); bx.scale((flip ? -1 : 1) * (q ? q.sx || 1 : 1), q ? q.sy || 1 : 1);
    bx.drawImage(im, r[0], r[1], r[2], r[3], -Math.round(ax), -Math.round(ay), Math.round(w), Math.round(h)); bx.restore(); return true;
  }
  /* имена кадров своего атласа -> запасные кадры «Бадди Комбат» (пока пользователь не сгенерировал листы) */
  var BHS_ALIAS = { gl_idle0: 'g_idle0', gl_idle1: 'g_idle1', gl_l: 'g_s1a', gl_d: 'g_down0', gl_u: 'g_up', gl_r: 'g_s2', gl_miss: 'g_hurt', gl_win: 'g_win', gl_dead: 'g_dead',
    bd_idle0: 'b_idle', bd_idle1: 'b_idle', bd_l: 'b_slash', bd_d: 'b_crouch', bd_u: 'b_roar', bd_r: 'b_punch', bd_lose: 'b_tired',
    vk_idle0: 'v_idle1', vk_idle1: 'v_idle2', vk_l: 'v_slash2', vk_d: 'v_crouch', vk_u: 'v_roar', vk_r: 'v_punch', vk_lose: 'v_stagger' };
  var POR = { g: { n: [0, 3], a: [1, 4], s: [2, 6], w: [5, 24], m: [7, 25] }, b: { n: [8, 11], y: [12, 27], a: [14, 29], w: [10, 26], k: [15, 30], h: [13, 28] }, v: { n: [16, 18], r: [21, 18], x: [23, 18] } };
  function porFrame(fi) { if (imgOk(artImg) && ART['pr' + fi]) return [artImg, ART['pr' + fi]]; if (imgOk(bhsImg) && BHS['pr' + fi]) return [bhsImg, BHS['pr' + fi]]; return null; }

  // ---------------------------------------------------------------- тексты
  var TXT = {
    pre: [
      [_L('#n Опять ты. Хорошо. Сегодня без кулаков.'), _L('#y Сегодня — голос. Я пою, ты повторяешь. Нота в ноту.'), _L('@s Петь? Я? Я на смене даже кашлять боюсь.'),
        _L('#n Ночью всё решает ритм. Свет, пауза, свет. Сбился — и тебя слышно.'), _L('@n Ладно. Стрелки — как его ноты. Понял.')],
      [_L('#h Неплохо. Для охранника.'), _L('#n Вторая — про старое крыло. Ритм там рваный. Как удары в дверь.'), _L('@a Можно без двери? Мне её хватило.'), _L('#y Нельзя. Пой.')],
      [_L('#n Третья. Холодная.'), _L('#w Пой ровно, Глеб. Он слушает.'), _L('@s Кто — он?'), _L('#k ...Пой.')],
      [_L('#a Стой. В проводе что-то шуршит...'), _L('#w Глеб, не смотри на экран. Не смотри н—'), '%v', _L('@m ...Он что, в игре?!')]
    ],
    voke: [_L('Голос — есть.'), _L('Дыхание — есть.'), _L('Спой мне, сорок седьмой. Своим голосом. Пока он ещё твой.')],
    endV: [_L('Голос... не отдал...'), _L('Ничего. Я подожду. Я умею ждать за шторой.')],
    end: [_L('#y Ты выпел его из провода. Слышал? Он злится.'), _L('#n Запомни ритм. Ночью он тебе пригодится.'), _L('@s Ночью? Четвёртой?..'), _L('#k ...Иди, Глеб. Он видел, куда ты смотришь.')],
    overB: [_L('Сбился. Ещё раз — с начала фразы.'), _L('Не слушай себя. Слушай меня.'), _L('Пауза — тоже нота, Глеб.')],
    overV: [_L('Твой голос теперь мой.'), _L('Ещё раз? Давай. Мне нравится, как ты фальшивишь.')]
  };

  // ---------------------------------------------------------------- прогресс
  function progGet() { try { return Math.max(0, Math.min(4, +(localStorage.getItem(PROG_KEY) || 0))); } catch (e) { return 0; } }
  function progSet(n) { try { localStorage.setItem(PROG_KEY, String(Math.max(progGet(), n))); } catch (e) {} }

  // ---------------------------------------------------------------- диалог
  function say(lines, cb) {   // «@x» — Глеб с эмоцией x, «#x» — Бадди, «%v» — вставка реплик Воука
    var L = [], who = [], emo = [];
    lines.forEach(function (l) {
      if (l === '%v') { TXT.voke.forEach(function (v) { L.push(v); who.push('v'); emo.push(Math.random() < 0.5 ? 'r' : 'n'); }); return; }
      var c = l.charAt(0); if (c === '@' || c === '#') { L.push(l.slice(3)); who.push(c === '@' ? 'g' : 'b'); emo.push(l.charAt(1)); } else { L.push(l); who.push('v'); emo.push('n'); }
    });
    G.dlg = { lines: L, who: who, emo: emo, i: 0, n: 0, cb: cb || null, blip: 0 };
  }
  function sayV(lines, cb) { G.dlg = { lines: lines.slice(), who: lines.map(function () { return 'v'; }), emo: lines.map(function () { return 'n'; }), i: 0, n: 0, cb: cb || null, blip: 0 }; }
  function dlgUpdate(dt) {
    var D = G.dlg; if (!D) return false; var s = D.lines[D.i] || '';
    if (D.who[D.i] === 'v' && !D.vk) { D.vk = true; S.voke(); G.glitch = 0.6; if (G.voke && G.vkRev === false && G.vkTr == null) { G.vkTr = 0; G.vkDir = 1; music('ambv'); } }   /* Воук влез в провод — Бадди и сцена «ломаются» в него */
    if (D.n < s.length) { D.n = Math.min(s.length, D.n + dt * 40); D.blip -= dt; if (D.blip <= 0) { D.blip = D.who[D.i] === 'v' ? 0.09 : 0.065; S.blip(D.who[D.i]); } }
    if (pressed.confirm) { if (D.n < s.length) D.n = s.length; else { D.i++; D.n = 0; D.vk = D.who[D.i - 1] === 'v' && D.who[D.i] === 'v'; if (D.i >= D.lines.length) { G.dlg = null; if (D.cb) D.cb(); } } }
    return true;
  }
  function pxFrame(x, y, w, h, red) {
    var c1 = red ? '#ff3040' : '#ffffff', c2 = red ? '#7a1020' : '#5a5a5a';
    bx.fillStyle = '#000'; bx.fillRect(x + 2, y + 2, w - 4, h - 4);
    bx.fillStyle = c1; bx.fillRect(x + 3, y, w - 6, 2); bx.fillRect(x + 3, y + h - 2, w - 6, 2); bx.fillRect(x, y + 3, 2, h - 6); bx.fillRect(x + w - 2, y + 3, 2, h - 6);
    bx.fillStyle = c2; bx.fillRect(x + 5, y + 5, w - 10, 1); bx.fillRect(x + 5, y + h - 6, w - 10, 1); bx.fillRect(x + 5, y + 5, 1, h - 10); bx.fillRect(x + w - 6, y + 5, 1, h - 10);
  }
  var BOX_IN = { ui_box: { p: [24, 17, 87, 69], t: [126, 17, 448, 69] }, ui_box_v: { p: [27, 23, 86, 58], t: [128, 23, 442, 58] } };   /* внутренние рамки окошка (из листа 600x104): портрет слева, текст справа */
  function drawDlg() {
    var D = G.dlg, x = 20, y = 10, w = 600, h = 104, who = D.who[D.i], emo = D.emo[D.i], vk = who === 'v', gl2 = who === 'g';
    if (D.pi !== D.i) { D.ts = G.t; D.slide = D.i === 0 || D.who[D.i - 1] !== who; D.pi = D.i; }   /* новая реплика: толчок портрета; новый говорящий — выезжает */
    var bn = vk ? 'ui_box_v' : 'ui_box', art = imgOk(artImg) && ART[bn], talking = D.n < (D.lines[D.i] || '').length, mouth = talking && Math.floor(G.t * 7) % 2 ? 1 : 0;
    var pn = 'p' + who + '_' + emo + mouth; if (!(imgOk(artImg) && ART[pn])) pn = 'p' + who + '_n' + mouth;   /* свои портреты: p<g|b|v>_<эмоция><0 рот закрыт|1 говорит> */
    if (vk && imgOk(artImg) && Math.random() < 0.06 && ART.pv_x0) pn = 'pv_x0';
    var nameCol = gl2 ? '#50e8ff' : vk ? '#ff3040' : '#ffd040', name = gl2 ? _L('ГЛЕБ') : vk ? _L('ВОУК') : _L('БАДИХОРРОР'), s = (D.lines[D.i] || '').slice(0, Math.floor(D.n));
    var age = G.t - (D.ts || 0), e = Math.max(0, 1 - age / 0.18), pop = e * e;
    if (art && ART[pn]) {
      var B = BOX_IN[bn], R = ART[bn]; bx.drawImage(artImg, R[0], R[1], R[2], R[3], x, y, w, h);
      var P = ART[pn], pr = B.p, k = vk ? Math.min(pr[2] / P[2], (pr[3] + 8) / (P[3] - 10)) : Math.min(pr[2] / P[2], (pr[3] + 6) / P[3]), pw = P[2] * k, ph = P[3] * k;   /* Воук: окошко «в проводе» ниже, а над его головой в кадре портрета 10 px пустоты — масштаб по самой голове, иначе он мельче Глеба и Бадди */
      var px = x + pr[0] + (pr[2] - pw) / 2 - (D.slide ? pop * 14 : 0), py = y + pr[1] + pr[3] + 6 - ph - (talking && mouth ? 1 : 0) + pop * 3;   /* низ портрета (срез плеч с обводкой) прячем под рамку */
      if (vk && Math.random() < 0.1) px += Math.round((Math.random() - 0.5) * 6);
      bx.save(); bx.beginPath(); bx.rect(x + pr[0], y + pr[1], pr[2], pr[3]); bx.clip();
      bx.globalAlpha = D.slide ? 1 - pop * 0.7 : 1; var sc = 1 + pop * 0.06;
      bx.translate(px + pw / 2, py + ph); bx.scale(sc, sc); bx.drawImage(artImg, P[0], P[1], P[2], P[3], Math.round(-pw / 2), Math.round(-ph), Math.round(pw), Math.round(ph)); bx.restore();
      var tr = B.t, tx = x + tr[0] + 6, ty = y + tr[1] + (vk ? 3 : 4), lh = 16, ls = wrap(s, Math.floor((tr[2] - 12) / 12));
      txt(name, tx, ty, nameCol, 2); bx.fillStyle = nameCol; bx.globalAlpha = 0.45; bx.fillRect(tx, ty + 15, tw(name, 2), 1); bx.globalAlpha = 1;
      ls.forEach(function (l, i) { txt(l, tx, ty + 20 + i * lh, vk ? '#ff6070' : '#ffffff', 2); });
      if (!talking && Math.floor(G.t * 2) % 2) { bx.fillStyle = nameCol; var ax = x + tr[0] + tr[2] - 16, ay = y + tr[1] + tr[3] - 10; for (var q = 0; q < 4; q++) bx.fillRect(ax + q, ay + q, 8 - q * 2, 1); }
      return;
    }
    /* запасной вид: окно кодом + кадры «Бадди Комбат» */
    pxFrame(x, y, w, h, vk);
    var set = (POR[who] || POR.b)[emo] || (POR[who] || POR.b).n, fi = talking && Math.floor(G.t * 8) % 2 ? set[1] : set[0];
    if (vk && Math.random() < 0.08) fi = [17, 19, 20, 22][Math.floor(Math.random() * 4)];
    var P2 = imgOk(artImg) && ART[pn] ? [artImg, ART[pn]] : porFrame(fi), ix = x + 14, iy = y + 12, iw = 72, ih = 80;
    if (P2) { bx.fillStyle = vk ? '#ff3040' : '#ffffff'; bx.fillRect(ix - 2, iy - 2, iw + 4, 2); bx.fillRect(ix - 2, iy + ih, iw + 4, 2); bx.fillRect(ix - 2, iy, 2, ih); bx.fillRect(ix + iw, iy, 2, ih);
      var gx = vk && Math.random() < 0.1 ? Math.round((Math.random() - 0.5) * 6) : 0; bx.drawImage(P2[0], P2[1][0], P2[1][1], P2[1][2], P2[1][3], ix + gx, iy - pop * 3, iw, ih); }
    var ls2 = wrap(s, 38), tx2 = x + 104;
    txt(name, tx2, y + 14, nameCol, 2);
    ls2.forEach(function (l, i) { txt(l, tx2, y + 40 + i * 19, vk ? '#ff3040' : '#ffffff', 2); });
    if (!talking && Math.floor(G.t * 2) % 2) { bx.fillStyle = vk ? '#ff3040' : '#ffffff'; for (var tr2 = 0; tr2 < 4; tr2++) bx.fillRect(x + w - 30 + tr2, y + h - 22 + tr2, 8 - tr2 * 2, 1); }
  }

  // ---------------------------------------------------------------- песня
  function charts() { return window.__bhrCharts || []; }
  function songLoad(i) {   // i: 0..3 — экран загрузки, потом реплики, потом счёт и песня
    var C = charts()[i]; if (!C) return; songStop(); menuMusic(false); music('stop');
    G.mode = 'load'; G.si = i; G.loadT = 0; G.loadOk = 0; G.chart = C; G.voke = C.opp === 'voke';
    songsScript(function (ok) {
      if (!ok) { G.loadErr = true; return; }
      var need = ['s' + (i + 1) + 'i', 's' + (i + 1) + 'v'], got = 0;
      need.forEach(function (k) { decode(k, function (b) { if (!b) G.loadErr = true; got++; if (got === need.length && !G.loadErr && G.mode === 'load' && G.si === i) songPre(i); }); });
    });
  }
  function songPre(i) {
    G.mode = 'pre'; G.opp = G.voke ? 'vk' : 'bd'; G.oppPose = null; G.glPose = null; G.health = 0.5; G.notes = []; G.judge = null;
    G.vkRev = G.voke && !(G.retry || G.free) ? false : true; G.vkTr = null;   /* сюжет песни 4: сначала обычная сцена с Бадди */
    var lines = TXT.pre[i]; if (G.retry || G.free) { G.retry = false; songCount(); return; }
    music('amb');   /* повтор и выбор песен — без реплик */
    say(lines, function () { if (G.voke) G.vokeIn = 1; songCount(); });
  }
  function songCount() {
    var C = G.chart, b = 60 / C.bpm; G.mode = 'count'; G.pauseT = null; G.vkRev = true; G.vkTr = null; music('stop'); G.cT = -0.4; G.cStep = 4; G.beat = b;
    G.notes = C.notes.map(function (n) { return { t: n[0], lane: n[1], hold: n[2], who: n[3], hit: false, miss: false, done: false, held: 0, holding: false }; }); unjack(G.notes); addBad(G.notes, G.si);
    G.score = 0; G.misses = 0; G.combo = 0; G.maxCombo = 0; G.hits = 0; G.acc = 0; G.health = 0.5; G.judge = null; G.oppPose = null; G.glPose = null; G.recFx = [0, 0, 0, 0, 0, 0, 0, 0]; G.fx = [];
  }
  function songStart() {
    var i = G.si, bi = songBuf['s' + (i + 1) + 'i'], bv = songBuf['s' + (i + 1) + 'v']; if (!A || !bi) { G.mode = 'title'; return; }
    var t0 = A.currentTime + 0.12;
    var k = bufNorm('s' + (i + 1) + 'i', bi, MUS_REF);   /* вокал — тем же коэффициентом: баланс голоса и минуса как у автора */
    function src(b, gain) { var s = track(A.createBufferSource()), g = A.createGain(); s.buffer = b; g.gain.value = gain; s.connect(g); g.connect(musOut); s.start(t0); return { s: s, g: g }; }
    G.inst = src(bi, k); G.vox = bv ? src(bv, k) : null; G.voxLv = k; G.voxOff = false; G.t0 = t0; G.len = bi.duration; G.mode = 'play'; G.voxMute = 0;
  }
  function songPause() {   // свернули игру / ушли на другую вкладку: песня встаёт, а не доигрывает без игрока
    if (!G.on || G.mode !== 'play' || G.pauseT != null) return;
    G.pauseT = songT(); [G.inst, G.vox].forEach(function (q) { if (q) try { q.s.stop(0); } catch (e) {} }); G.inst = G.vox = null;
    G.mode = 'pause'; G.pSel = 0; G.pT = 0; keys = Object.create(null); music('pause'); S.pause();
    for (var r = 0; r < G.notes.length; r++) { var n = G.notes[r]; if (n.holding) { n.holding = false; n.done = true; } }   /* зажатую ноту засчитываем как отпущенную без штрафа */
  }
  function songResume() {   // отсчёт 3-2-1 по долям, песня продолжается с той же секунды
    G.mode = 'resume'; G.rT = 0; G.rStep = 4; music('stop');
  }
  function songResumeGo() {
    var i = G.si, bi = songBuf['s' + (i + 1) + 'i'], bv = songBuf['s' + (i + 1) + 'v'], off = Math.max(0, G.pauseT), t0 = A.currentTime + 0.05, k = G.voxLv || 1;
    function src(b, gain) { var s = track(A.createBufferSource()), g = A.createGain(); s.buffer = b; g.gain.value = gain; s.connect(g); g.connect(musOut); s.start(t0, Math.min(off, b.duration - 0.01)); return { s: s, g: g }; }
    G.inst = src(bi, k); G.vox = bv ? src(bv, G.voxOff ? 0 : k) : null; G.t0 = t0 - off; G.pauseT = null; G.mode = 'play';
  }
  function songStop() { [G.inst, G.vox].forEach(function (q) { if (!q) return; try { var t = A.currentTime; q.g.gain.cancelScheduledValues(t); q.g.gain.setValueAtTime(q.g.gain.value, t); q.g.gain.linearRampToValueAtTime(0, t + 0.08); q.s.stop(t + 0.1); } catch (e) {} }); G.inst = G.vox = null; }
  function songT() { if (G.pauseT != null) return G.pauseT; if (!A || G.t0 == null) return 0; return A.currentTime - G.t0 - (A.outputLatency || A.baseLatency || 0); }
  function laneOf(code) { for (var l = 0; l < 4; l++) if (LANE_KEYS[l].indexOf(code) >= 0) return l; return -1; }
  var POSE = ['l', 'd', 'u', 'r'];
  var BAD_RATE = [0.16, 0.3, 0.28, 0.36], BAD_HURT = 0.34;   /* доля фраз Глеба с «помехой» по песням; сколько шкалы снимает нажатие */
  var JACK = 0.26;   /* нота в той же полосе раньше, чем через 0.26 с после предыдущей (или конца длинной) — одной клавишей не прожать */
  function unjack(notes) {   // разводит такие «очереди» по соседним стрелкам; отдельно для Глеба и соперника (соперник поёт то же, что потом Глеб)
    [0, 1].forEach(function (who) {
      var ns = notes.filter(function (n) { return n.who === who; }), end = [-9, -9, -9, -9], prev = -1, drop = [];
      ns.forEach(function (n) {
        var L = n.lane, same = function (l) { return ns.some(function (m) { return m !== n && m.lane === l && m.placed && Math.abs(m.t - n.t) < 0.01; }); };
        if (n.t - end[L] >= JACK && !same(L)) { n.placed = true; end[L] = n.t + n.hold; prev = L; return; }
        var cand = [L + 1, L - 1, L + 2, L - 2, L + 3, L - 3].map(function (l) { return ((l % 4) + 4) % 4; }).filter(function (l, i, a) { return l !== L && a.indexOf(l) === i; });
        var free = cand.filter(function (l) { return n.t - end[l] >= JACK && !same(l); }), pick = free.filter(function (l) { return l !== prev; })[0];
        if (pick == null) pick = free[0];
        if (pick == null) { var best = -1, bg = 0.12; cand.forEach(function (l) { var g = n.t - end[l]; if (g >= bg && !same(l)) { bg = g; best = l; } }); pick = best >= 0 ? best : null; }
        if (pick == null) { drop.push(n); return; }
        n.lane = pick; n.placed = true; end[pick] = n.t + n.hold; prev = pick;
      });
      drop.forEach(function (n) { notes.splice(notes.indexOf(n), 1); });
    });
    return notes;
  }
  function addBad(notes, si) {   // «помехи»: в чужой полосе рядом с настоящей нотой Глеба. Не жать! Пропустить — можно
    var seed = 977 + si * 131, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, add = [], last = -9;
    var gl = notes.filter(function (n) { return n.who === 1; });
    function busy(l, t) { for (var j = 0; j < gl.length; j++) { var m = gl[j]; if (m.lane === l && t > m.t - 0.32 && t < m.t + m.hold + 0.32) return true; } return false; }
    gl.forEach(function (n, k) { if (k < 3 || n.t - last < 0.9 || rnd() >= (BAD_RATE[si] || 0.2)) return;   /* не в первых нотах и не очередью */
      for (var tr = 0; tr < 8; tr++) { var l = Math.floor(rnd() * 4); if (l === n.lane || busy(l, n.t)) continue; add.push({ t: n.t, lane: l, hold: 0, who: 1, bad: true, hit: false, miss: false, done: false, held: 0, holding: false }); last = n.t; break; } });
    add.forEach(function (b) { notes.push(b); }); notes.sort(function (a, b) { return a.t - b.t; });
  }
  function badHit(n) {
    n.hit = true; n.done = true; G.misses++; if (G.combo >= 10) S.combo(); G.combo = 0; G.health -= BAD_HURT; G.badHits = (G.badHits || 0) + 1;
    G.judge = { s: _L('ПОМЕХА!'), c: '#ff3040', t: 0 }; G.glPose = { p: 'miss', t: 0.7 }; G.glitch = Math.max(G.glitch, 0.55); G.shake = 0.4; G.recFx[4 + n.lane] = 0; G.badFx = { lane: n.lane, t: 0 }; S.bad(); voxCut();
    if (G.health <= 0 && !god) songLose();
  }
  function hitLane(l) {
    if (G.mode !== 'play') return; var t = songT(), best = null, bd = 1e9;
    var bad = null, bbd = 1e9;
    G.notes.forEach(function (n) { if (n.who !== 1 || n.lane !== l || n.hit || n.miss || n.done) return; var d = Math.abs(n.t - t);
      if (n.bad) { if (d <= JUDGE[1][0] && d < bbd) { bbd = d; bad = n; } return; }   /* у «помехи» окно уже: задевает только явное нажатие */
      if (d <= MISS_WIN && d < bd) { bd = d; best = n; } });
    G.recFx[4 + l] = 1;
    if (!best && bad) { badHit(bad); return; }
    if (!best) { if (!ghostOn()) { G.misses++; if (G.combo >= 10) S.combo(); G.combo = 0; G.health -= 0.035; G.judge = { s: _L('МИМО'), c: '#a0a0a0', t: 0 }; G.glPose = { p: 'miss_' + 'ldur'.charAt(l), t: 0.3 }; S.miss(); voxCut(); if (G.health <= 0 && !god) songLose(); } return; }   /* гост-таппинг ВЫКЛ (по умолчанию): нажатие мимо нот — промах; ВКЛ в меню — не наказывается */
    var J = JUDGE[2]; for (var k = 0; k < JUDGE.length; k++) if (bd <= JUDGE[k][0]) { J = JUDGE[k]; break; }
    best.hit = true; G.score += J[3]; G.health = Math.min(1, G.health + J[4]); G.combo++; if (G.combo % 50 === 0) S.comboUp(); G.maxCombo = Math.max(G.maxCombo, G.combo); G.hits++; G.acc += J === JUDGE[0] ? 1 : J === JUDGE[1] ? 0.75 : 0.35;
    G.judge = { s: J[1], c: J[2], t: 0 }; G.glPose = { p: POSE[l], t: Math.max(0.3, best.hold), lane: l }; G.recFx[4 + l] = 2;
    if (best.hold > 0) best.holding = true; else best.done = true;
    if (J === JUDGE[0]) G.fx.push({ x: laneX(1, l), y: REC_Y, t: 0, c: LANE_COL[l], l: l });
    voxOn();
  }
  function voxOn() { if (G.vox && G.voxOff) { G.voxOff = false; G.voxMute = 0; try { var t = A.currentTime; G.vox.g.gain.cancelScheduledValues(t); G.vox.g.gain.setTargetAtTime(G.voxLv || 1, t, 0.03); } catch (e) {} } }   /* был баг: ждал voxMute > 0, а он к этому времени уже 0 — голос не возвращался */
  function voxCut() { if (!G.vox) return; G.voxOff = true; G.voxMute = 0.45; try { var t = A.currentTime; G.vox.g.gain.cancelScheduledValues(t); G.vox.g.gain.setTargetAtTime(0, t, 0.015); } catch (e) {} }
  function missNote(n, soft) {
    n.miss = true; n.done = true; G.misses++; if (G.combo >= 10) S.combo(); G.combo = 0; G.health -= soft ? 0.02 : 0.045; G.judge = { s: _L('ПРОМАХ'), c: '#ff3040', t: 0 }; G.glPose = { p: 'miss_' + 'ldur'.charAt(n.lane), t: 0.45 };   /* промах — своя поза на каждую стрелку (лист gleb_miss.png); старая gl_miss — на красную «помеху» */ S.miss();
    voxCut();
    if (G.health <= 0 && !god) songLose();
  }
  function songLose() { G.health = 0; songStop(); S.lose(); G.judge = null; G.mode = 'over'; G.ot = 0; G.oSel = 0; G.overLine = (G.voke ? TXT.overV : TXT.overB)[Math.floor(Math.random() * (G.voke ? TXT.overV : TXT.overB).length)]; music(G.voke ? 'overv' : 'over'); }
  function songClear() {
    songStop(); S.clear(); G.mode = 'clear'; G.ct = 0; G.rankSnd = 0; music(G.voke ? 'clearv' : 'clear');   /* экран победы — свой эмбиент (после джингла) */
    if (!G.free) { G.unlockNew = G.si >= 3 && progGet() < 4; progSet(G.si + 1); G.storyScore = (G.storyScore || 0) + G.score; }
    var acc = G.hits ? G.acc / (G.hits + G.misses) : 0; G.rank = acc > 0.95 ? 'S' : acc > 0.85 ? 'A' : acc > 0.7 ? 'B' : acc > 0.5 ? 'C' : 'D'; G.accPct = Math.round(acc * 100);
  }
  function playUpdate(dt) {
    var t = songT(), C = G.chart, b = 60 / C.bpm, lastEnd = 0;
    G.beatF = t / b; if (G.voxMute > 0) { G.voxMute -= dt; if (G.voxMute <= 0) voxOn(); }   /* после промаха голос возвращается сам через ~0.45 с (или раньше — с первой попавшей нотой) */
    for (var l = 0; l < 4; l++) { var held = false; for (var q = 0; q < LANE_KEYS[l].length; q++) if (keys[LANE_KEYS[l][q]]) held = true; G.recHeld = G.recHeld || []; G.recHeld[l] = held; }
    G.notes.forEach(function (n) {
      lastEnd = Math.max(lastEnd, n.t + n.hold);
      if (n.who === 0) {   // соперник поёт сам
        if (!n.done && t >= n.t) { n.done = true; voxOn(); G.oppPose = { p: POSE[n.lane], t: Math.max(0.3, n.hold + 0.1), lane: n.lane }; G.recFx[n.lane] = 2;
          if (G.voke && G.health > 0.12) { G.health -= 0.006; G.glitch = Math.max(G.glitch, 0.15); } }
        if (n.hold > 0 && t >= n.t && t <= n.t + n.hold) { G.oppPose = G.oppPose || { p: POSE[n.lane], t: 0.12, lane: n.lane }; if (G.oppPose.lane === n.lane) G.oppPose.t = Math.max(G.oppPose.t, 0.12); }   /* Воук тянет голос на себя */
        if (n.hold > 0 && t >= n.t && t <= n.t + n.hold) G.recFx[n.lane] = Math.max(G.recFx[n.lane], 1.2);
        return;
      }
      if (n.bad) { if (!n.done && t > n.t + MISS_WIN) n.done = true; return; }   // «помеху» пропустили — так и надо
      if (n.holding) {
        if (t >= n.t + n.hold) { n.holding = false; n.done = true; }
        else if (!G.recHeld[n.lane]) { n.holding = false; n.done = true; if (n.t + n.hold - t > 0.15) { G.combo = 0; G.health -= 0.02; G.judge = { s: _L('ОТПУСТИЛ'), c: '#a0a0a0', t: 0 }; S.holdDrop(); } }
        else { G.health = Math.min(1, G.health + 0.05 * dt); G.score += Math.round(120 * dt); G.recFx[4 + n.lane] = 2; if (G.glPose && G.glPose.lane === n.lane) G.glPose.t = Math.max(G.glPose.t, 0.12); }
        return;
      }
      if (!n.hit && !n.miss && t > n.t + MISS_WIN) missNote(n);
    });
    if (G.mode !== 'play') return;
    if (G.oppPose) { G.oppPose.t -= dt; if (G.oppPose.t <= 0) G.oppPose = null; }
    if (G.glPose) { G.glPose.t -= dt; if (G.glPose.t <= 0) G.glPose = null; }
    if (G.judge) G.judge.t += dt;
    for (var r = 0; r < 8; r++) G.recFx[r] = Math.max(0, G.recFx[r] - dt * 6);
    G.fx = G.fx.filter(function (f) { f.t += dt; return f.t < 0.35; });
    if (G.badFx) { G.badFx.t += dt; if (G.badFx.t > 0.5) G.badFx = null; }
    if (G.voke && Math.random() < 0.004) { G.glitch = Math.max(G.glitch, 0.25); S.glitch(); }
    if (t > Math.max(lastEnd + 1.2, Math.min(G.len, lastEnd + 4))) songClear();
  }

  // ---------------------------------------------------------------- обновление
  var ESC_HOLD = 1.2;
  function update(dt) {
    G.t += dt; if (G.vkTr != null) { G.vkTr += dt; G.glitch = Math.max(G.glitch, 0.35); if (Math.random() < dt * 6) { G.shake = Math.max(G.shake, 0.12); S.glitch(); } if (G.vkTr >= VK_TR) { G.vkTr = null; G.vkRev = G.vkDir >= 0; G.glitch = 0.7; G.shake = 0.3; } }
    if (G.glitch > 0) G.glitch -= dt; if (G.shake > 0) G.shake -= dt;
    if (keys.Escape && !(G.crt && G.crt.mode === 'off')) { G.escT = (G.escT || 0) + dt; if (G.escT >= ESC_HOLD) { escSwallow = true; G.result = G.result || { quit: true }; exit(); } } else G.escT = 0;
    if (G.crt) { G.crt.t += dt; if (G.crt.mode === 'on' && G.crt.t > 0.5) G.crt = null; else if (G.crt && G.crt.mode === 'off' && G.crt.t > 0.55) { finish(); return; } }
    if (G.crt && G.crt.mode === 'off') return;   /* экран гаснет: песня не должна стартовать «в спину» выходу */
    if (G.mode === 'boot') { G.bt += dt; if (G.bt > 1.6 || (G.bt > 0.4 && pressed.confirm)) { G.mode = 'title'; G.menu = 'main'; G.sel = 0; menuMusic(true); } return; }
    if (dlgUpdate(dt)) return;
    if (G.mode === 'title') {   /* сюжет: песни 1→4 подряд, после 4-й — концовка. Выбор песен — только когда все четыре спеты */
      var items = menuItems(), n = items.length;
      if (pressed.up) { G.sel = (G.sel + n - 1) % n; S.select(); } if (pressed.down) { G.sel = (G.sel + 1) % n; S.select(); }
      if (pressed.confirm) { var it = items[G.sel];
        if (it.id === 'quit') { S.back(); G.result = { quit: true }; exit(); }
        else if (it.id === 'back') { S.back(); G.menu = 'main'; G.sel = 1; }
        else if (it.id === 'free') { S.confirm(); G.menu = 'free'; G.sel = 0; }
        else if (it.id === 'ghost') { ghostSet(!ghostOn()); S.select(); }
        else if (it.id === 'story') { S.confirm(); G.free = false; G.storyScore = 0; songLoad(0); }
        else { S.confirm(); G.free = true; songLoad(it.id); } }
      return;
    }
    if (G.mode === 'load') { G.loadT += dt; if (G.loadErr && pressed.confirm) { G.loadErr = false; G.mode = 'title'; G.menu = 'main'; G.sel = 0; menuMusic(true); } return; }
    if (G.mode === 'count') {
      var vk = G.vokeIn > 0; if (vk) { G.vokeIn -= dt; if (G.vokeIn > 0) return; }
      G.cT += dt; var b = 60 / G.chart.bpm, step = 3 - Math.floor(G.cT / b);
      if (G.cT >= 0 && step !== G.cStep && step >= 0) { G.cStep = step; S.count(step); }
      if (G.cT >= b * 4 - 0.12) songStart();
      return;
    }
    if (G.mode === 'play') { if (document.hidden) { songPause(); return; } playUpdate(dt); return; }
    if (G.mode === 'pause') { G.pT += dt; if (document.hidden) return;
      if (pressed.up || pressed.down || pressed.left || pressed.right) { G.pSel = 1 - G.pSel; S.select(); }
      if (pressed.confirm && G.pT > 0.3) { if (G.pSel === 0) { S.confirm(); songResume(); } else { S.retry(); G.pauseT = null; G.retry = true; songPre(G.si); } }
      return; }
    if (G.mode === 'resume') { G.rT += dt; var rb = 60 / G.chart.bpm, rs = 3 - Math.floor(G.rT / rb);
      if (rs !== G.rStep && rs >= 1) { G.rStep = rs; S.count(rs); }
      if (G.rT >= rb * 3) songResumeGo();
      return; }
    if (G.mode === 'over') { G.ot += dt; if (G.ot < 1.2) return;
      if (pressed.up || pressed.down || pressed.left || pressed.right) { G.oSel = 1 - G.oSel; S.select(); }
      if (pressed.confirm) { if (G.oSel === 0) { S.retry(); music('stop'); G.retry = true; songPre(G.si); } else if (G.free) { S.back(); music('stop'); toMenu(); } else { music('stop'); G.result = { lost: true }; exit(); } }
      return; }
    if (G.mode === 'clear') { G.ct += dt; if (!G.rankSnd && G.ct > 0.5) { G.rankSnd = 1; S.rank(G.rank); } if (G.ct < 1.0 || !pressed.confirm) return;
      if (G.free) { toMenu(); return; }
      if (G.si >= 3) { G.mode = 'endV'; G.vkRev = true; G.vkTr = null; music('ambv'); sayV(TXT.endV, function () { if (!G.free) { G.vkTr = 0; G.vkDir = -1; S.vokeOut(); } music('amb'); say(TXT.end, function () { G.result = { won: true }; G.mode = 'fin'; G.ft = 0; G.finSnd = 0; S.ending(); music('clear'); }); }); return; }
      songLoad(G.si + 1); return; }
    if (G.mode === 'fin') { G.ft += dt; if (G.unlockNew && !G.finSnd && G.ft > 2.2) { G.finSnd = 1; S.unlock(); } if (G.ft > 1.2 && pressed.confirm) exit(); return; }
  }

  function menuItems() {
    if (G.menu === 'free') { var C = charts(), L = []; for (var i = 0; i < 4; i++) L.push({ id: i, s: (i + 1) + '. ' + (C[i] ? C[i].title : '???') }); L.push({ id: 'back', s: _L('НАЗАД') }); return L; }
    var done = progGet() >= 4;
    var gh = { id: 'ghost', s: _L('ГОСТ-ТАППИНГ: ') + (ghostOn() ? _L('ВКЛ') : _L('ВЫКЛ')) };
    return done ? [{ id: 'story', s: _L('ИСТОРИЯ') }, { id: 'free', s: _L('ВЫБОР ПЕСНИ') }, gh, { id: 'quit', s: _L('ВЫЙТИ') }] : [{ id: 'story', s: _L('НАЧАТЬ') }, gh, { id: 'quit', s: _L('ВЫЙТИ') }];
  }
  function toMenu() { songStop(); music('stop'); G.mode = 'title'; G.menu = 'free'; G.sel = Math.max(0, G.si || 0); G.notes = []; G.dlg = null; menuMusic(true); }

  // ---------------------------------------------------------------- рисование
  var REC_Y = 46, LANE_W = 56, FLOOR_Y = 281;   /* пол сцены на фоне: доски 268–288, белая кромка на 288 */
  function laneX(side, l) { return (side ? 372 : 40) + l * LANE_W + LANE_W / 2; }
  var ARROW = ['...#...', '..##...', '.######', '#######', '.######', '..##...', '...#...'];   // ← 7x7 (остальные — поворотом)
  var arrowC = {};
  function arrowImg(l, col, fill) {   // пиксельная стрелка 21x21 (7x7 по 3 px) с обводкой
    var key = l + col + fill; if (arrowC[key]) return arrowC[key];
    var c = document.createElement('canvas'); c.width = c.height = 27; var x = c.getContext('2d'), cell = 3, o = 3, N = ARROW.length - 1;
    function at(r, q) { if (l === 0) return ARROW[r].charAt(q) === '#'; if (l === 3) return ARROW[r].charAt(N - q) === '#'; if (l === 2) return ARROW[q].charAt(r) === '#'; return ARROW[q].charAt(N - r) === '#'; }
    for (var pass = 0; pass < 2; pass++) for (var r = 0; r <= N; r++) for (var q = 0; q <= N; q++) if (at(r, q)) {
      if (pass === 0) { x.fillStyle = '#000'; x.fillRect(o + q * cell - 2, o + r * cell - 2, cell + 4, cell + 4); }
      else { x.fillStyle = fill ? col : '#000'; x.fillRect(o + q * cell, o + r * cell, cell, cell); if (!fill) { x.fillStyle = col; x.fillRect(o + q * cell, o + r * cell, cell, 1); x.fillRect(o + q * cell, o + r * cell, 1, cell); x.fillRect(o + q * cell + cell - 1, o + r * cell, 1, cell); x.fillRect(o + q * cell, o + r * cell + cell - 1, cell, 1); } }
    }
    return (arrowC[key] = c);
  }
  var LN = ['l', 'd', 'u', 'r'];
  function artC(name, cx, cy, h, alpha) {   // кадр атласа по центру, высотой h (пропорции кадра)
    if (!imgOk(artImg) || !ART[name]) return false; var r = ART[name], w = Math.round(r[2] * h / r[3]); if (alpha != null) bx.globalAlpha = alpha;
    bx.drawImage(artImg, r[0], r[1], r[2], r[3], Math.round(cx - w / 2), Math.round(cy - h / 2), w, Math.round(h)); bx.globalAlpha = 1; return true;
  }
  function drawArrow(l, cx, cy, col, fill, k, kind) {   // kind: note | strum | press | glow (кадры ui_<kind>_<l|d|u|r> своего атласа)
    var s = Math.round(27 * 1.6 * (k || 1)); if (kind && artC('ui_' + kind + '_' + LN[l], cx, cy, s)) return;
    var im = arrowImg(l, col, fill); bx.drawImage(im, Math.round(cx - s / 2), Math.round(cy - s / 2), s, s);
  }
  function countDraw(n, f) {   // цифра отсчёта из атласа (лист count.png): на ударе впрыгивает крупнее и оседает; нет кадра — false (рисуется шрифтом)
    var nm = 'ui_count_' + n; if (!imgOk(artImg) || !ART[nm]) return false;
    var k = 1 + Math.max(0, 1 - f * 5) * 0.3; return artC(nm, W / 2, 150, ART[nm][3] * k, f > 0.85 ? Math.max(0, (1 - f) / 0.15) : 1);
  }
  function splashDraw(name, cx, cy, alpha) {   // кадр вспышки из атласа в родном размере, по центру
    if (alpha === 0) return true; var r = imgOk(artImg) && ART[name]; if (!r) return false;
    bx.drawImage(artImg, r[0], r[1], r[2], r[3], Math.round(cx - r[2] / 2), Math.round(cy - r[3] / 2), r[2], r[3]); return true;
  }
  function drawBad(l, cx, cy) {   // «помеха»: чёрная стрелка с красным контуром, дрожит и двоится
    var j = Math.floor(G.t * 14) % 3 - 1, s = 43;
    if (artC('ui_bad_' + LN[l], cx + j, cy, s)) return;
    bx.globalAlpha = 0.5; bx.drawImage(arrowImg(l, '#ff3040', true), Math.round(cx - s / 2) + 3 - j, Math.round(cy - s / 2), s, s); bx.globalAlpha = 1;
    bx.drawImage(arrowImg(l, '#ff3040', false), Math.round(cx - s / 2) + j, Math.round(cy - s / 2), s, s);
    bx.fillStyle = '#ff3040'; for (var q = 0; q < 5; q++) { var px = cx - 16 + ((q * 7 + Math.floor(G.t * 20) * 5) % 32), py = cy - 14 + ((q * 11 + Math.floor(G.t * 20) * 3) % 28); bx.fillRect(px, py, 2, 2); }
    bx.fillStyle = '#fff'; bx.fillRect(cx - 7, cy - 1, 14, 2);
  }
  function speed() { return G.chart ? (G.chart.bpm >= 165 ? 360 : G.chart.bpm >= 145 ? 320 : 290) : 300; }   // пикселей в секунду
  function vkVis() {   // песня 4: Воук «виден» (фон, спрайт) — после превращения; во время превращения — мигает кусками
    if (!G.voke) return false; if (G.vkTr == null) return G.vkRev !== false;
    var k = G.vkTr / VK_TR, slot = Math.floor(G.t * 13), h = ((slot * 2654435761) >>> 0) % 1000 / 1000, p = 0.15 + k * 0.85;
    return G.vkDir < 0 ? h >= p : h < p;   /* vkDir -1: Воук отключается — сцена «ломается» обратно в Бадди */
  }
  var VK_TR = 1.6;
  function bgFrame(key, beatPos) {   // номер кадра анимированного фона: по доле (в песне) или по времени гифки
    var fr = BGA && BGA[key], n = fr ? fr.length : 8, ms = (window.__bhrBg && window.__bhrBg._ms && window.__bhrBg._ms[key]) || 180;
    var x = Math.floor(beatPos != null ? beatPos : G.t * 1000 / ms); return ((x % n) + n) % n;
  }
  function drawStage() {
    var bt = G.beatF || G.t * 2, pulse = Math.max(0, 1 - (bt % 1) * 3);
    var vv = vkVis(), bkey = vv ? 'bg_voke' : 'bg', bheld = (G.mode === 'play' || G.mode === 'pause' || G.mode === 'resume') && G.beatF != null;
    var bfr = BGA && BGA[bkey], bfi = bgFrame(bkey, bheld ? G.beatF * 2 : null);   /* в песне — 2 кадра на долю, вне песни — темп гифки */
    if (bfr && imgOk(bfr[bfi])) { bx.drawImage(bfr[bfi], 0, 0, W, H);
      var ofr = G.vkTr != null && BGA && BGA[vv ? 'bg' : 'bg_voke'];   /* превращение: рваные полосы другого фона со сдвигом — «лаги» */
      if (ofr && imgOk(ofr[bfi])) for (var ti = 0; ti < 6; ti++) { var ty = Math.floor(Math.random() * H), th = 4 + Math.floor(Math.random() * 26), tx = Math.round((Math.random() - 0.5) * 40); bx.drawImage(ofr[bfi], 0, ty, W, th, tx, ty, W, th); } }
    else if (imgOk(artImg) && ART[bkey]) { var r = ART[bkey]; bx.drawImage(artImg, r[0], r[1], r[2], r[3], 0, 0, W, H); }
    else {   // запас: сцена кодом — тёмный зал, колонки, пол, зрители-силуэты качаются в такт
      bx.fillStyle = G.voke ? '#0a0004' : '#05060a'; bx.fillRect(0, 0, W, H);
      for (var y = 0; y < 120; y += 4) { bx.fillStyle = 'rgba(255,255,255,' + (0.015 + 0.02 * pulse * (y / 120)) + ')'; bx.fillRect(0, 150 + y, W, 1); }
      bx.fillStyle = '#16161c'; bx.fillRect(0, 286, W, 74); bx.fillStyle = '#ffffff'; bx.fillRect(0, 286, W, 2);
      for (var s = 0; s < 2; s++) { var sx = s ? 420 : 140, sy = 196; bx.fillStyle = '#000'; bx.fillRect(sx, sy, 80, 90); bx.fillStyle = '#fff'; bx.fillRect(sx, sy, 80, 2); bx.fillRect(sx, sy, 2, 90); bx.fillRect(sx + 78, sy, 2, 90);
        var rr = 18 + pulse * 3; bx.beginPath(); bx.arc(sx + 40, sy + 32, rr, 0, 7); bx.strokeStyle = '#fff'; bx.lineWidth = 2; bx.stroke(); bx.beginPath(); bx.arc(sx + 40, sy + 70, 10 + pulse * 2, 0, 7); bx.stroke(); }
      for (var c = 0; c < 14; c++) { var cx = 20 + c * 46, hy = 330 - ((c * 37) % 9) - (Math.floor(bt + c * 0.5) % 2) * 3; bx.fillStyle = '#000'; bx.beginPath(); bx.arc(cx, hy, 13, 0, 7); bx.fill(); bx.fillRect(cx - 18, hy + 8, 36, 30); bx.fillStyle = '#2a2a30'; bx.fillRect(cx - 18, hy + 8, 36, 1); }
      if (G.voke) { bx.fillStyle = 'rgba(255,48,64,' + (0.05 + 0.08 * pulse) + ')'; bx.fillRect(0, 0, W, H); }
    }
  }
  var ANIM = { op: { o: null, t0: -9, a: 0 }, gl: { o: null, t0: -9, a: 0 } };
  function animQ(st, pose, hold, idle, bt) {   // баунс при новой ноте, дрожь на длинной, мягкий бит в айдле
    if (st.t0 > G.t) st.t0 = -9;   /* после перезахода G.t снова с нуля — старый толчок давал гигантский масштаб, Глеб пропадал */
    if (pose !== st.o) { st.t0 = G.t; st.a = pose ? 1 : 0.45; st.o = pose; }   /* новая нота (новый объект позы) или возврат в айдл — толчок */
    var e = Math.max(0, 1 - (G.t - st.t0) / 0.16), pop = st.a * e * e;   /* затухание ~0.16 с, ease-out */
    var q = { sx: 1 + pop * 0.07, sy: 1 - pop * 0.09, dx: 0, dy: 0 };
    if (pose && G.t - st.t0 < 0.05) { q.sx = 1 - 0.05 * st.a; q.sy = 1 + 0.08 * st.a; }   /* первые кадры — вытянулся, потом «приземлился» */
    if (hold) { var j = Math.floor(G.t * 30); q.dx = ((j * 7919) % 3) - 1; q.dy = ((j * 104729) % 3) - 1; q.sy *= 1 + Math.sin(G.t * 46) * 0.012; }   /* тянет ноту — мелкая дрожь */
    if (idle) { var ph = bt - Math.floor(bt), b = Math.max(0, 1 - ph / 0.4); b = b * b; q.sy *= 1 - b * 0.035; q.sx *= 1 + b * 0.022; }   /* айдл: присед на каждую долю */
    return q;
  }
  function drawChars() {
    var held = G.mode === 'play' || G.mode === 'pause' || G.mode === 'resume';   /* в паузе всё замирает: доля берётся из песни, а она стоит */
    var bpm = G.chart ? G.chart.bpm : 120, bt = held && G.beatF != null ? G.beatF : G.t * bpm / 60, bob = ((Math.floor(bt) % 2) + 2) % 2;   /* до первой доли bt < 0: было «idle-1» — кадра нет, рисовался запасной цветной человечек */
    var live = G.mode === 'play' || G.mode === 'pre' || G.mode === 'count', t = G.mode === 'play' ? songT() : 0, oh = false, gh = false;
    if (G.mode === 'play') (G.notes || []).forEach(function (n) { if (n.who === 0 && n.hold > 0 && t >= n.t && t <= n.t + n.hold) oh = true; if (n.who === 1 && n.holding) gh = true; });
    var op = G.voke && !vkVis() ? 'bd' : G.opp || 'bd', opPose = G.oppPose ? op + '_' + G.oppPose.p : op + '_idle' + bob;   /* песня 4: до превращения на сцене ещё Бадди */
    if (G.mode === 'over' || (G.mode === 'fin' && G.voke)) opPose = op + '_idle' + bob; else if (G.mode === 'clear' || G.mode === 'fin') opPose = op + '_lose';   /* финал после песни 4: Воук ушёл, Бадди просто стоит */
    var oq = animQ(ANIM.op, held ? G.oppPose : null, oh && !!G.oppPose, live && !G.oppPose || G.mode === 'over', bt);
    if (G.vkTr != null && Math.random() < 0.25) oq.dx = Math.round((Math.random() - 0.5) * 14);
    if (!sprite(opPose, 180, FLOOR_Y + (/_d$/.test(opPose) ? 7 : 0), 1, false, null, oq))   /* присед: ступней не видно — опускаем на доски, иначе «висит» */ drawStick(180, FLOOR_Y, G.oppPose && G.oppPose.p, G.voke ? '#ff3040' : '#ffd040');
    var gp = G.mode === 'over' ? 'gl_dead' : G.mode === 'clear' || G.mode === 'fin' ? 'gl_win' : G.glPose ? 'gl_' + G.glPose.p : 'gl_idle' + bob;
    if (/^gl_miss_/.test(gp) && !(imgOk(artImg) && ART[gp])) gp = 'gl_miss';   /* листа промахов ещё нет — общая поза промаха */
    var gq = animQ(ANIM.gl, held ? G.glPose : null, gh && !!G.glPose, live && !G.glPose, bt);
    if (!sprite(gp, 470, FLOOR_Y, 1, !(imgOk(artImg) && ART[gp]), null, gq)) drawStick(470, FLOOR_Y, G.glPose && G.glPose.p, '#50e8ff');   /* свой атлас: Глеб уже смотрит влево; запасной из «Бадди Комбат» смотрит вправо — отражаем */
  }
  function drawStick(x, y, p, col) {   // совсем запасной: человечек-силуэт с микрофоном
    bx.fillStyle = col; bx.fillRect(x - 10, y - 70, 20, 40); bx.fillRect(x - 12, y - 92, 24, 22); bx.fillRect(x - 10, y - 30, 7, 30); bx.fillRect(x + 3, y - 30, 7, 30);
    var ax = p === 'l' ? -26 : p === 'r' ? 26 : 0, ay = p === 'u' ? -40 : p === 'd' ? 10 : -10; bx.fillRect(x + ax - 3, y - 60 + ay, 6, 18);
  }
  function drawLanes() {
    var t = G.mode === 'play' ? songT() : -1, sp = speed(), b = G.chart ? 60 / G.chart.bpm : 0.5;
    for (var side = 0; side < 2; side++) for (var l = 0; l < 4; l++) {
      var x = laneX(side, l), fx = G.recFx[side * 4 + l] || 0, held = side && G.recHeld && G.recHeld[l];
      drawArrow(l, x, REC_Y, fx > 1.2 ? LANE_COL[l] : held ? '#ffffff' : '#5a5a66', fx > 1.2 || held, fx > 1.2 ? 1.08 : held ? 0.94 : 1, fx > 1.2 ? 'glow' : held ? 'press' : 'strum');
      if (side && G.badFx && G.badFx.lane === l && splashDraw('ui_splash_x_' + Math.min(3, Math.floor(G.badFx.t / 0.4 * 4)), x, REC_Y, G.badFx.t < 0.4 ? 1 : 0)) {}
      else if (side && G.badFx && G.badFx.lane === l) { bx.globalAlpha = Math.max(0, 1 - G.badFx.t * 2); bx.strokeStyle = '#ff3040'; bx.lineWidth = 3; bx.strokeRect(x - 26, REC_Y - 26, 52, 52); bx.globalAlpha = 1; }
    }
    if (!G.notes) return;
    for (var i = 0; i < G.notes.length; i++) { var n = G.notes[i]; if (n.miss) continue;
      if (n.done && !n.holding && !(n.who === 0 && n.hold > 0 && t <= n.t + n.hold)) continue;   /* у соперника полоска держится до конца ноты (раньше пропадала сразу) */
      if (n.bad) { if (!n.done) { var by = REC_Y + (n.t - t) * sp; if (by > H + 40) break; drawBad(n.lane, laneX(1, n.lane), by); } continue; }
      var dy = (n.t - t) * sp, y = REC_Y + dy, side2 = n.who, x2 = laneX(side2, n.lane), col = LANE_COL[n.lane];
      if (y > H + 40) break;
      if (n.hold > 0) { var y1 = Math.max(REC_Y, y), y2 = REC_Y + (n.t + n.hold - t) * sp; if (y2 > y1) { var hb = imgOk(artImg) && ART['ui_hold_' + LN[n.lane]], he = imgOk(artImg) && ART['ui_holdend_' + LN[n.lane]];
        if (hb) { var eh = he ? Math.round(he[3] * 12 / he[2]) : 0, yb = Math.max(y1, y2 - eh); bx.drawImage(artImg, hb[0], hb[1], hb[2], hb[3], x2 - 6, y1, 12, Math.max(0, yb - y1)); if (he) bx.drawImage(artImg, he[0], he[1], he[2], he[3], x2 - 6, yb, 12, y2 - yb); }
        else { bx.fillStyle = '#000'; bx.fillRect(x2 - 6, y1, 12, y2 - y1); bx.fillStyle = col; bx.fillRect(x2 - 4, y1, 8, y2 - y1); bx.fillStyle = '#000'; bx.fillRect(x2 - 1, y1, 2, y2 - y1); } } }
      if (!n.hit && !(n.who === 0 && n.done)) drawArrow(n.lane, x2, y, col, true, 1, 'note');
    }
    G.fx.forEach(function (f) { var k = f.t / 0.35, sn = 'ui_splash_' + 'ldur'.charAt(f.l) + '_' + Math.min(3, Math.floor(k * 4));   /* своя анимация вспышки (лист splash.png), иначе — квадрат кодом */
      if (f.l != null && splashDraw(sn, f.x, f.y)) return; bx.strokeStyle = f.c; bx.lineWidth = 2; bx.globalAlpha = 1 - k; bx.strokeRect(f.x - 22 - k * 14, f.y - 22 - k * 14, 44 + k * 28, 44 + k * 28); bx.globalAlpha = 1; });
  }
  function drawHud() {
    var x = 170, y = 318, w = 300, h = 10, hp = Math.max(0, Math.min(1, G.health));
    bx.fillStyle = '#000'; bx.fillRect(x - 3, y - 3, w + 6, h + 6); bx.fillStyle = '#fff'; bx.fillRect(x - 3, y - 3, w + 6, 2); bx.fillRect(x - 3, y + h + 1, w + 6, 2); bx.fillRect(x - 3, y - 3, 2, h + 6); bx.fillRect(x + w + 1, y - 3, 2, h + 6);
    var split = x + Math.round(w * (1 - hp)), hf = G.voke ? 'ui_hp_vk' : 'ui_hp_bd';
    if (imgOk(artImg) && ART.ui_hp_frame && ART[hf] && ART.ui_hp_gl) {   /* своя полоска (лист hpbar.png): чёрная подложка, заливки по долям, рамка сверху */
      var ra = ART[hf], rg = ART.ui_hp_gl, sw = split - x; bx.fillStyle = '#000'; bx.fillRect(x - 3, y - 3, w + 6, h + 6);
      var fo = function (r, dir) { var per = Math.max(1, r[2] - w), v = ((G.t || 0) * 14 * dir) % per; return Math.floor(v < 0 ? v + per : v); };   /* узор заливок 1:1 ползёт к границе */
      if (sw > 0) bx.drawImage(artImg, ra[0] + fo(ra, -1), ra[1], sw, ra[3], x, y, sw, h);
      if (w - sw > 0) bx.drawImage(artImg, rg[0] + fo(rg, 1), rg[1], w - sw, rg[3], split, y, w - sw, h);
      var rf = ART.ui_hp_frame; bx.drawImage(artImg, rf[0], rf[1], rf[2], rf[3], x - 3, y - 3, rf[2], rf[3]);
    } else { bx.fillStyle = G.voke ? '#ff3040' : '#ffd040'; bx.fillRect(x, y, split - x, h); bx.fillStyle = '#50e8ff'; bx.fillRect(split, y, x + w - split, h); }
    var bump = Math.max(0, 1 - ((G.beatF || 0) % 1) * 4) * 4, P1 = porFrame(G.voke ? 16 : 8), P2 = porFrame(hp < 0.2 ? 2 : 0);
    var ic1 = 'ic_' + (G.voke ? 'vk' : 'bd') + (hp > 0.8 ? '_l' : '_n'), ic2 = 'ic_gl' + (hp < 0.2 ? '_l' : '_n');   /* свои иконки: соперник смотрит вправо, Глеб — влево; «_l» — проигрывает */
    if (imgOk(artImg) && ART[ic1] && ART[ic2]) { var ih1 = ART[ic1][3] + bump, ih2 = ART[ic2][3] + bump, iw1 = ART[ic1][2] * ih1 / ART[ic1][3], iw2 = ART[ic2][2] * ih2 / ART[ic2][3];   /* иконки-головы 1:1 (48 px), впритык к границе полосы */
      artC(ic1, split - iw1 / 2 + 3, y + 3, ih1); artC(ic2, split + iw2 / 2 - 3, y + 3, ih2); P1 = P2 = null; }
    if (P1) bx.drawImage(P1[0], P1[1][0], P1[1][1], P1[1][2], P1[1][3], split - 40 - bump, y - 18 - bump / 2, 36 + bump, 40 + bump);
    if (P2) { bx.save(); bx.translate(split + 40 + bump, y - 18 - bump / 2); bx.scale(-1, 1); bx.drawImage(P2[0], P2[1][0], P2[1][1], P2[1][2], P2[1][3], 0, 0, 36 + bump, 40 + bump); bx.restore(); }
    txt(_L('ОЧКИ ') + (G.score || 0) + _L('   ПРОМАХИ ') + (G.misses || 0) + _L('   КОМБО ') + (G.combo || 0), 170, 349, '#d0d0d0', 1);
    if (G.judge && G.judge.t < 0.6) { var k = Math.min(1, G.judge.t * 8), yy = 128 - G.judge.t * 20; bx.globalAlpha = Math.min(1, (0.6 - G.judge.t) * 4); txtC(G.judge.s, W / 2, yy, G.judge.c, 3, true); if (G.combo >= 10) txtC('x' + G.combo, W / 2, yy + 26, '#ffffff', 2, true); bx.globalAlpha = 1; }
    if (G.chart && (G.beatF || 0) < 20) { bx.globalAlpha = Math.max(0, Math.min(1, (20 - (G.beatF || 0)) / 4)); txt(G.chart.title, 10, 349, '#c4c4d0', 1); bx.globalAlpha = 1; }   /* название — в начале песни, дальше по этому месту идут ноты */
  }
  function drawTitle() {   // фон меню — анимированный зал (bg_menu); лого со стрелками сверху, пункты по центру, подсказки снизу на тёмной плашке
    var bt = G.t * 2, pulse = Math.max(0, 1 - (bt % 1) * 3), mf = BGA && BGA.bg_menu, mi = bgFrame('bg_menu');
    bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H);
    if (mf && imgOk(mf[mi])) bx.drawImage(mf[mi], 0, 0, W, H);
    if (imgOk(artImg) && ART.ui_logo) {   /* логотип-картинка (свои стрелки внутри): в такт чуть «подпрыгивает» */
      var r = ART.ui_logo, k = 0.9 * (1 + pulse * 0.035), lw = Math.round(r[2] * k), lh = Math.round(r[3] * k); bx.drawImage(artImg, r[0], r[1], r[2], r[3], (W - lw) >> 1, 94 - (lh >> 1), lw, lh);
    } else { for (var i = 0; i < 4; i++) drawArrow(i, 220 + i * 66, 52 + (Math.floor(bt + i) % 2) * 3, LANE_COL[i], true, 1.1); txtC(_L('БАДДИ БИТ'), W / 2, 96 - pulse * 2, '#ffffff', 6, true); txtC(_L('РИТМ-БАТТЛ С БАДИХОРРОРОМ'), W / 2, 150, '#ffd040', 2); }
    var items = menuItems(), fr = G.menu === 'free', y0 = fr ? 182 : 194;
    if (fr) txtC(_L('ВЫБОР ПЕСНИ'), W / 2, y0 - 18, '#50e8ff', 1, true);
    items.forEach(function (it, s) { var on = s === G.sel, y = y0 + s * 22, red = fr && it.id === 3;
      if (on) { bx.fillStyle = '#000'; bx.fillRect(189, y - 6, 262, 24); bx.fillStyle = red ? '#ff3040' : '#ffffff'; bx.fillRect(190, y - 5, 260, 22); }
      txtC(it.s, W / 2, y, on ? '#000000' : red ? '#ff3040' : '#ffffff', 2, !on); });
    var l1 = !fr && progGet() < 4 ? (progGet() ? _L('ЧЕТЫРЕ ПЕСНИ ПОДРЯД. ПРОИГРАЛ — ПОВТОРИ ПЕСНЮ') : _L('ЧЕТЫРЕ ПЕСНИ ПОДРЯД')) : '', l2 = _L('НОТЫ: СТРЕЛКИ ИЛИ A S W D.  КРАСНЫЕ ПОМЕХИ НЕ ЖАТЬ');
    bx.globalAlpha = 0.72; bx.fillStyle = '#000';
    if (l1) bx.fillRect((W - tw(l1, 1)) / 2 - 8, 312, tw(l1, 1) + 16, 15);
    bx.fillRect((W - tw(l2, 1)) / 2 - 8, 336, tw(l2, 1) + 16, 15); bx.globalAlpha = 1;
    if (l1) txtC(l1, W / 2, 316, '#a0a0a8', 1);
    txtC(l2, W / 2, 340, '#a0a0a8', 1);
  }
  function render() {
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.imageSmoothingEnabled = false; bx.globalAlpha = 1; bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H);
    if (G.mode === 'boot') { var a = Math.min(1, G.bt / 0.5); bx.globalAlpha = a; txtC('BUDDY OS', W / 2, 150, '#ffffff', 3); txtC(_L('ЗАГРУЗКА МУЗЫКАЛЬНОГО МОДУЛЯ...'), W / 2, 190, '#a0a0a0', 1); bx.globalAlpha = 1; output(); return; }
    if (G.mode === 'title') { drawTitle(); output(); return; }
    if (G.mode === 'load') { txtC(G.loadErr ? _L('ПЕСНЯ НЕ ЗАГРУЗИЛАСЬ') : _L('ЗАГРУЗКА') + '...'.slice(0, 1 + Math.floor(G.loadT * 3) % 3), W / 2, 160, G.loadErr ? '#ff3040' : '#ffffff', 3); if (G.loadErr) txtC(_L('НЕТ ФАЙЛА assets/bhrhythm_songs.js — ENTER'), W / 2, 200, '#a0a0a0', 1); output(); return; }
    var sh = G.shake > 0 ? Math.round((Math.random() - 0.5) * 6) : 0;
    bx.save(); bx.translate(sh, 0);
    drawStage(); drawChars(); bx.restore();
    if (G.mode === 'play' || G.mode === 'count' || G.mode === 'over' || G.mode === 'clear' || G.mode === 'pre' || G.mode === 'pause' || G.mode === 'resume') { if (!G.dlg) { drawLanes(); drawHud(); } }
    if (G.mode === 'pause') { bx.globalAlpha = 0.6; bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H); bx.globalAlpha = 1; txtC(_L('ПАУЗА'), W / 2, 120, '#ffffff', 5, true);
      [_L('ДАЛЬШЕ'), _L('ЗАНОВО')].forEach(function (s, i) { var on = G.pSel === i, xx = W / 2 + (i ? 80 : -80); if (on) { bx.fillStyle = '#fff'; bx.fillRect(xx - 64, 196, 128, 22); } txtC(s, xx, 200, on ? '#000' : '#a0a0a0', 2); }); }
    if (G.mode === 'resume') { var rs2 = 3 - Math.floor(G.rT / (60 / G.chart.bpm)); if (rs2 >= 1 && !countDraw(rs2, G.rT / (60 / G.chart.bpm) % 1)) txtC(String(rs2), W / 2, 140, '#ffffff', 6, true); }
    if (G.mode === 'count' && !(G.vokeIn > 0) && G.cT >= 0) { var st = 3 - Math.floor(G.cT / (60 / G.chart.bpm)); if (st >= 0 && st <= 3 && !(st > 0 && countDraw(st, G.cT / (60 / G.chart.bpm) % 1))) txtC(st === 0 ? _L('ПОЁМ!') : String(st), W / 2, 140, st === 0 ? '#ffd040' : '#ffffff', 6, true); }
    if (G.vokeIn > 0) { bx.fillStyle = 'rgba(255,48,64,0.25)'; bx.fillRect(0, 0, W, H); txtC(_L('ВОУК В ПРОВОДЕ'), W / 2, 150, '#ff3040', 4, true); }
    if (G.mode === 'over') { bx.globalAlpha = Math.min(0.75, G.ot * 0.6); bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H); bx.globalAlpha = 1; sprite('gl_dead', W / 2, 252, 1, true);   /* ниже строки-реплики: спрайт 99 px не залезает в текст */
      txtC(G.voke ? _L('ГОЛОС ОТНЯТ') : _L('СБИЛСЯ'), W / 2, 62, '#ff3040', 5, true); txtC(G.overLine || '', W / 2, 112, G.voke ? '#ff3040' : '#ffffff', 2, true);
      if (G.ot > 1.2) { [_L('ЕЩЁ РАЗ'), G.free ? _L('В МЕНЮ') : _L('ВЫЙТИ')].forEach(function (s, i) { var on = G.oSel === i, xx = W / 2 + (i ? 80 : -80); if (on) { bx.fillStyle = '#fff'; bx.fillRect(xx - 64, 266, 128, 22); } txtC(s, xx, 270, on ? '#000' : '#a0a0a0', 2); }); } }
    if (G.mode === 'clear') { bx.globalAlpha = Math.min(0.7, G.ct); bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H); bx.globalAlpha = 1;
      txtC(_L('ПЕСНЯ ПРОЙДЕНА'), W / 2, 80, '#ffd040', 4, true); txtC(G.chart.title, W / 2, 124, '#ffffff', 2);
      txtC(_L('ОЧКИ ') + G.score + _L('    ТОЧНОСТЬ ') + G.accPct + _L('%    КОМБО ') + G.maxCombo, W / 2, 160, '#ffffff', 2); if (imgOk(artImg) && ART['ui_rank_' + G.rank]) { txtC(_L('ОЦЕНКА'), W / 2 - 46, 196, '#ffffff', 4, true);   /* буква-штамп (лист rank.png): выскакивает вместе со звуком ранга */
        if (G.ct > 0.5) { var rk = Math.max(0, 1 - (G.ct - 0.5) / 0.14); artC('ui_rank_' + G.rank, W / 2 + 82, 208, 64 * (1 + rk * 0.7), Math.min(1, (G.ct - 0.5) * 8)); } }
      else txtC(_L('ОЦЕНКА ') + G.rank, W / 2, 196, G.rank === 'S' ? '#ffd040' : '#50e8ff', 4, true);
      if (G.ct > 1 && Math.floor(G.t * 2) % 2) txtC(G.free ? _L('ENTER — В МЕНЮ') : G.si >= 3 ? 'ENTER' : _L('ENTER — ПЕСНЯ ') + (G.si + 2) + _L(' ИЗ 4'), W / 2, 290, '#a0a0a0', 2); }
    if (G.mode === 'fin') { bx.globalAlpha = Math.min(0.6, G.ft * 0.6); bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H); bx.globalAlpha = 1;   /* финал: на сцене Глеб победил, соперник выдохся */
      if (G.ft > 0.3) txtC(_L('ВСЕ ПЕСНИ СПЕТЫ'), W / 2, 64, '#ffd040', 4, true); if (G.ft > 0.9) txtC(_L('ГОЛОС ОСТАЛСЯ ТВОИМ'), W / 2, 108, '#50e8ff', 2, true);
      if (G.ft > 1.5) txtC(_L('ИТОГО ОЧКОВ ') + (G.storyScore || 0), W / 2, 136, '#ffffff', 2, true);
      if (G.unlockNew && G.ft > 2.2 && Math.floor(G.t * 3) % 3) txtC(_L('ОТКРЫТ ВЫБОР ПЕСЕН'), W / 2, 166, '#ffffff', 2, true);
      if (G.ft > 1.2 && Math.floor(G.t * 2) % 2) txtC(_L('ENTER — ВЫЙТИ'), W / 2, 330, '#a0a0a0', 2, true); }
    if (G.dlg) drawDlg();
    output();
  }

  // ---------------------------------------------------------------- экран (ЭЛТ, 5 бит + Байер, строки, зерно — шейдер bhfight.js)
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
    } catch (e) { console.warn('bhrhythm: шейдер не собрался, CPU-запас', e); gl = null; return false; }
  }
  function compose() {
    var o = fx2; o.imageSmoothingEnabled = false; o.globalAlpha = 1; o.fillStyle = '#000'; o.fillRect(0, 0, W, H);
    var sx = 1, sy = 1, fl = 0;
    if (G.crt) { var t = G.crt.t; if (G.crt.mode === 'on') { sx = t < 0.18 ? Math.max(0.02, t / 0.18) : 1; sy = t < 0.18 ? 0.006 : Math.min(1, (t - 0.18) / 0.22); fl = t < 0.45 ? (1 - t / 0.45) * 0.35 : 0; } else { sy = t < 0.2 ? Math.max(0.006, 1 - t / 0.2) : 0.006; sx = t < 0.2 ? 1 : Math.max(0, 1 - (t - 0.2) / 0.3); } }
    var dw = Math.round(W * sx), dh = Math.round(H * sy), dx = (W - dw) >> 1, dy = (H - dh) >> 1;
    if (sy < 0.02) { if (sx > 0.01) { o.fillStyle = '#fff'; o.fillRect(dx, (H >> 1) - 1, dw, 2); } } else o.drawImage(bc, dx, dy, dw, dh);
    if (fl > 0 && sy >= 0.02) { o.globalAlpha = Math.round(fl * 8) / 10; o.fillStyle = '#fff'; o.fillRect(dx, dy, dw, dh); o.globalAlpha = 1; }
    if (G.glitch > 0) for (var k = 0; k < 6; k++) { var yy = (Math.random() * H) | 0, hh = 2 + ((Math.random() * 12) | 0), off = ((Math.random() - 0.5) * 24) | 0; o.drawImage(fc, 0, yy, W, hh, off, yy, W, hh); }   // Воук рвёт картинку
  }
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function cpuOut() {
    var id = fx2.getImageData(0, 0, W, H), d = id.data, i = 0;
    for (var y = 0; y < H; y++) { var line = (y & 1) ? 0.9 : 1; for (var x = 0; x < W; x++, i += 4) { var t = (BAYER[((y & 3) << 2) | (x & 3)] - 7.5) * 0.6;
      for (var k = 0; k < 3; k++) { var v = d[i + k] * line + t; d[i + k] = v <= 0 ? 0 : v >= 255 ? 255 : (v >> 3) << 3; } } }
    octx.putImageData(id, 0, 0);
  }
  function escHoldDraw() {
    if (!(G.escT > 0.08)) return; var k = Math.min(1, G.escT / ESC_HOLD), t = _L('ВЫХОД: ДЕРЖИ ESC'), bw = tw(t) + 20;
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.globalAlpha = 1;
    bx.fillStyle = '#000'; bx.fillRect(8, 8, bw, 40); bx.fillStyle = '#fff'; bx.fillRect(8, 8, bw, 2); bx.fillRect(8, 46, bw, 2); bx.fillRect(8, 8, 2, 40); bx.fillRect(6 + bw, 8, 2, 40);
    txt(t, 18, 15, '#ffffff'); bx.fillStyle = '#303030'; bx.fillRect(18, 34, bw - 20, 6); bx.fillStyle = '#ffe040'; bx.fillRect(18, 34, Math.round((bw - 20) * k), 6);
  }
  function output() { escHoldDraw(); compose(); if (gl) { gl.bindTexture(gl.TEXTURE_2D, glTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fc); gl.uniform1f(glU.time, (performance.now() * 0.001) % 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); } else cpuOut(); }

  // ---------------------------------------------------------------- ввод
  var escSwallow = false;
  function onKey(e) {
    if (!G.on) { if (escSwallow && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (e.type === 'keyup') escSwallow = false; } return; }
    e.preventDefault(); e.stopImmediatePropagation();
    var down = e.type === 'keydown', c = e.code;
    if (!down && c === 'Escape') escSwallow = false;
    if (down && !e.repeat) {
      if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space' || c === 'KeyZ') pressed.confirm = true;
      if (c === 'ArrowUp' || c === 'KeyW') pressed.up = true; if (c === 'ArrowDown' || c === 'KeyS') pressed.down = true;
      if (c === 'ArrowLeft' || c === 'KeyA') pressed.left = true; if (c === 'ArrowRight' || c === 'KeyD') pressed.right = true;
      var l = laneOf(c); if (l >= 0 && G.mode === 'play') hitLane(l);   /* попадание — прямо в обработчике клавиши (время точнее кадра) */
    }
    keys[c] = down;
  }
  function onMouse(e) { if (!G.on) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.type === 'mousedown' && e.button === 0) pressed.confirm = true; }
  function onBlur() { keys = Object.create(null); if (G.on && G.mode === 'play') songPause(); }
  function onVis() { if (document.hidden && G.on && G.mode === 'play') songPause(); }
  var hooked = false;
  function hook() { if (hooked) return; hooked = true; window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onKey, true);
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'contextmenu', 'wheel', 'dblclick', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, onMouse, { capture: true, passive: false }); }); window.addEventListener('blur', onBlur); document.addEventListener('visibilitychange', onVis); }

  // ---------------------------------------------------------------- цикл, вход / выход
  function frame(now) {
    if (!G.on) return; raf = requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - lastT) / 1000 || 0); lastT = now;
    update(dt); pressed = Object.create(null); if (!G.on) return;
    render();
  }
  function start(o) {
    if (G.on) return; opts = o || {};
    fontInit(); audioInit(); hook();
    if (!cv) {
      cv = document.createElement('canvas'); cv.id = 'bhrhythmCv'; cv.width = W; cv.height = H;
      cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9500;background:#000;object-fit:contain;image-rendering:pixelated;image-rendering:crisp-edges;cursor:none;display:none';
      document.body.appendChild(cv); if (!glInit(cv)) octx = cv.getContext('2d');
      bc = document.createElement('canvas'); bc.width = W; bc.height = H; bx = bc.getContext('2d');
      fc = document.createElement('canvas'); fc.width = W; fc.height = H; fx2 = fc.getContext('2d', { willReadFrequently: !gl });
    }
    if (!BGA && window.__bhrBg) { BGA = {}; for (var bk in window.__bhrBg) if (Array.isArray(window.__bhrBg[bk])) BGA[bk] = window.__bhrBg[bk].map(function (u) { var im = new Image(); im.src = u; return im; }); }
    if (!artImg && window.__bhrArt) { ART = window.__bhrArt.map; artImg = new Image(); artImg.src = window.__bhrArt.src; }
    if (!bhsImg && window.__bhsArt) { BHS = window.__bhsArt.map; bhsImg = new Image(); bhsImg.src = window.__bhsArt.src; }
    keys = Object.create(null); pressed = Object.create(null);
    ANIM = { op: { o: null, t0: -9, a: 0 }, gl: { o: null, t0: -9, a: 0 } };
    G = { on: true, t: 0, mode: 'boot', bt: 0, crt: { mode: 'on', t: 0 }, shake: 0, glitch: 0, sel: 0, recFx: [0, 0, 0, 0, 0, 0, 0, 0], fx: [], result: null };
    cv.style.display = 'block'; S.crtOn(); songsScript(function () {});   /* песни начинают грузиться сразу, пока идёт заставка */
    lastT = performance.now(); raf = requestAnimationFrame(frame);
  }
  function exit() { if (!G.on || (G.crt && G.crt.mode === 'off')) return; songStop(); menuMusic(false); music('stop'); S.crtOff(); G.crt = { mode: 'off', t: 0 }; }
  function finish() {
    G.on = false; cancelAnimationFrame(raf); if (cv) cv.style.display = 'none'; keys = Object.create(null); songStop(); menuMusic(false); killAll(); music('stop');
    var res = G.result || { quit: true }; res.rhythm = true;
    if (ownCtx && A) { try { A.close(); } catch (e) {} A = null; }
    var cb = opts && opts.onExit; opts = null; if (cb) setTimeout(function () { cb(res); }, 0);
  }
  window.BHRhythm = { start: start, active: function () { return !!G.on; }, progress: progGet, reset: function () { try { localStorage.removeItem(PROG_KEY); } catch (e) {} if (!G.on) G = { on: false }; } };   // новая игра: открытые песни и прогресс — с нуля (настройка гост-таппинга остаётся)
  __dv.bhrGod = function () { god = !god; return god ? 'без проигрыша' : 'обычный режим'; };
  __dv.bhrWin = function () { if (G.mode === 'play') { songClear(); return 'песня пройдена'; } return 'не в песне'; };
  __dv.bhrLose = function () { if (G.mode === 'play') { songLose(); return 'проигрыш'; } return 'не в песне'; };
  __dv.bhrSong = function (n) { if (!G.on) return 'игра не запущена'; G.free = false; songLoad(Math.max(1, Math.min(4, n | 0)) - 1); return 'песня ' + n; };
  __dv.bhrState = function () { return { on: G.on, mode: G.mode, song: G.si, t: G.mode === 'play' ? +songT().toFixed(2) : null, health: G.health, score: G.score, misses: G.misses, combo: G.combo, prog: progGet(), menu: G.menu, free: !!G.free, vox: G.vox ? +G.vox.g.gain.value.toFixed(2) : null, voxOff: !!G.voxOff, bad: (G.notes || []).filter(function (n) { return n.bad; }).length, live: LIVE.length }; };
  __dv.bhrUnlock = function () { try { localStorage.setItem(PROG_KEY, '4'); } catch (e) {} return 'выбор песен открыт'; };
  __dv.bhrReset = function () { try { localStorage.removeItem(PROG_KEY); } catch (e) {} return 'прогресс сброшен'; };
})();
