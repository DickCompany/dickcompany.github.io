/* PS1-style "sealed archive" screen: drawn at ~240 lines into a canvas and blown up with hard
 * pixels, like a PlayStation memory-card error. Standalone (no three.js needed), ~12 fps. */
(function () {
  'use strict';
  var cv = null, ctx = null, W = 320, H = 240, bg = null, txtCache = {}, raf = 0, last = 0, t0 = 0;

  function bayer(x, y) {
    var m = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    return m[(y & 3) * 4 + (x & 3)] / 16 - 0.5;
  }
  function q5(v, d) { return Math.max(0, Math.min(255, Math.floor((v / 255) * 31 + 0.5 + d) / 31 * 255)); }

  // тёмный кафель станции, свет только над табличкой
  function buildBg() {
    bg = ctx.createImageData(W, H);
    var d = bg.data, cx = W / 2, cy = H * 0.36, TW = 24, TH = 12;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var dx = (x - cx) / 240, dy = (y - cy) / 240, k = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) * 1.25);
      k = 0.10 + 0.62 * k * k;
      var row = Math.floor(y / TH), xo = x + (row & 1) * TW / 2, tx = ((xo % TW) + TW) % TW, ty = y % TH;
      var id = Math.floor(xo / TW) * 37 + row * 91, v = 0.86 + ((id * 7919) % 17) / 100;
      var band = row === Math.floor(H * 0.8 / TH), low = row > Math.floor(H * 0.8 / TH);
      var c = band ? [150, 34, 26] : low ? [48, 92, 98] : [188, 182, 164];
      if (tx === 0 || ty === 0) { v *= 0.35; } else if (ty === 1) v *= 1.18; else if (ty === TH - 1) v *= 0.8;
      var b = bayer(x, y), i = (y * W + x) * 4;
      d[i] = q5(c[0] * v * k, b); d[i + 1] = q5(c[1] * v * k, b); d[i + 2] = q5(c[2] * v * k, b); d[i + 3] = 255;
    }
  }

  // crisp bitmap text: draw with the 2D API, then threshold alpha (no anti-aliasing)
  function text(str, px, color, shadow) {
    var key = str + '|' + px + '|' + color;
    var c = txtCache[key];
    if (!c) {
      c = document.createElement('canvas');
      var g = c.getContext('2d');
      var font = '900 ' + px + 'px "Arial Black", Arial, sans-serif';
      g.font = font;
      var w = Math.ceil(g.measureText(str).width) + 4, h = Math.ceil(px * 1.4) + 4;
      c.width = w; c.height = h;
      g.font = font; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      g.fillText(str, 2, h / 2);
      var im = g.getImageData(0, 0, w, h), d = im.data;
      var col = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
      var sh = shadow ? [parseInt(shadow.slice(1, 3), 16), parseInt(shadow.slice(3, 5), 16), parseInt(shadow.slice(5, 7), 16)] : null;
      var mask = new Uint8Array(w * h);
      for (var i = 0; i < w * h; i++) mask[i] = d[i * 4 + 3] > 120 ? 1 : 0;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var j = y * w + x, o = j * 4;
        if (mask[j]) { d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255; }
        else if (sh && x > 0 && y > 0 && mask[j - w - 1]) { d[o] = sh[0]; d[o + 1] = sh[1]; d[o + 2] = sh[2]; d[o + 3] = 255; }
        else d[o + 3] = 0;
      }
      g.putImageData(im, 0, 0);
      txtCache[key] = c;
    }
    return c;
  }
  function center(str, px, color, y, shadow, jx) {
    var c = text(str, px, color, shadow);
    ctx.drawImage(c, Math.round(W / 2 - c.width / 2 + (jx || 0)), Math.round(y - c.height / 2));
    return c;
  }
  // 5x7 bitmap font (uppercase Latin + Cyrillic + digits) — PS1 BIOS / memory-card menu look
  var G = {};
  (function () {
    var src = {
      'A': '.###.#...##...#######...##...##...#', 'B': '####.#...##...#####.#...##...#####.', 'C': '.###.#...##....#....#....#...#.###.',
      'D': '####.#...##...##...##...##...#####.', 'E': '######....#....####.#....#....#####', 'F': '######....#....####.#....#....#....',
      'G': '.###.#...##....#.####...##...#.###.', 'H': '#...##...##...#######...##...##...#', 'I': '.###...#....#....#....#....#...###.',
      'J': '..###...#....#....#.#..#.#..#..##..', 'K': '#...##..#.#.#..##...#.#..#..#.#...#', 'L': '#....#....#....#....#....#....#####',
      'M': '#...###.###.#.##.#.##...##...##...#', 'N': '#...##...###..##.#.##..###...##...#', 'O': '.###.#...##...##...##...##...#.###.',
      'P': '####.#...##...#####.#....#....#....', 'Q': '.###.#...##...##...##.#.##..#..##.#', 'R': '####.#...##...#####.#.#..#..#.#...#',
      'S': '.#####....#.....###.....#....#####.', 'T': '#####..#....#....#....#....#....#..', 'U': '#...##...##...##...##...##...#.###.',
      'V': '#...##...##...##...##...#.#.#...#..', 'W': '#...##...##...##.#.##.#.##.#.#.#.#.', 'X': '#...##...#.#.#...#...#.#.#...##...#',
      'Y': '#...##...#.#.#...#....#....#....#..', 'Z': '#####....#...#...#...#...#....#####',
      'Б': '######....#....####.#...##...#####.', 'Г': '######....#....#....#....#....#....', 'Д': '..##..#.#..#.#..#.#..#.#.######...#',
      'Ж': '#.#.##.#.#.###...#...###.#.#.##.#.#', 'З': '.###.#...#....#..##.....##...#.###.', 'И': '#...##...##..###.#.###..##...##...#',
      'Й': '..#..#...##..###.#.###..##...##...#', 'Л': '..###.#..#.#..#.#..#.#..#.#..##...#', 'П': '######...##...##...##...##...##...#',
      'У': '#...##...##...#.####....##...#.###.', 'Ф': '..#...###.#.#.##.#.##.#.#.###...#..', 'Ц': '#..#.#..#.#..#.#..#.#..#.#####....#',
      'Ч': '#...##...##...#.####....#....#....#', 'Ш': '#.#.##.#.##.#.##.#.##.#.##.#.######', 'Щ': '#.#.##.#.##.#.##.#.##.#.######....#',
      'Ъ': '##....#....#....###..#..#.#..#.###.', 'Ы': '#...##...##...###..##.#.##.#.###..#', 'Ь': '#....#....#....####.#...##...#####.',
      'Э': '.###.#...#....#..###....##...#.###.', 'Ю': '#..#.#.#.##.#.####.##.#.##.#.##..#.', 'Я': '.#####...##...#.####..#.#.#..##...#',
      '0': '.###.#...##..###.#.###..##...#.###.', '1': '..#...##....#....#....#....#...###.', '2': '.###.#...#....#...#...#...#...#####',
      '3': '####.....#....#.###.....#....#####.', '4': '...#...##..#.#.#..#.#####...#....#.', '5': '######....####.....#....##...#.###.',
      '6': '.###.#....#....####.#...##...#.###.', '7': '#####....#...#...#...#....#....#...', '8': '.###.#...##...#.###.#...##...#.###.',
      '9': '.###.#...##...#.####....#....#.###.',
      '.': '..............................#....', ',': '.........................#...#.....', ':': '.......#..........#................',
      '!': '..#....#....#....#....#.........#..', '?': '.###.#...#....#...#...#.........#..', '/': '....#....#...#...#...#...#....#....',
      '%': '##..###..#...#...#...#...#..###..##', '_': '..............................#####', '-': '...............###.................', '[': '.###..#....#....#....#....#....###.',
      ']': '.###....#....#....#....#....#..###.', '(': '...#...#...#....#....#.....#.....#.', ')': '.#.....#.....#....#....#...#...#...'
    };
    var alias = { 'А': 'A', 'В': 'B', 'Е': 'E', 'Ё': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P', 'С': 'C', 'Т': 'T', 'Х': 'X' };
    for (var k in src) G[k] = src[k];
    for (var a in alias) G[a] = src[alias[a]];
  })();
  function bitmap(str, scale, color, shadow) {
    var key = 'B|' + str + '|' + scale + '|' + color;
    if (txtCache[key]) return txtCache[key];
    str = str.toUpperCase();
    var adv = 6, w = (str.length * adv + 1) * scale + scale, h = 8 * scale + scale;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d');
    for (var pass = 0; pass < 2; pass++) {
      if (pass === 0 && !shadow) continue;
      g.fillStyle = pass === 0 ? shadow : color;
      var off = pass === 0 ? scale : 0;
      for (var i = 0; i < str.length; i++) {
        var gl = G[str[i]];
        if (!gl) continue;
        for (var p = 0; p < 35; p++) if (gl[p] === '#') g.fillRect((i * adv + (p % 5)) * scale + off, Math.floor(p / 5) * scale + off, scale, scale);
      }
    }
    txtCache[key] = c;
    return c;
  }
  function small(str, scale, color, y, shadow, jx) {
    var c = bitmap(str, scale, color, shadow || '#000000');
    ctx.drawImage(c, Math.round(W / 2 - c.width / 2 + (jx || 0)), Math.round(y - c.height / 2));
  }

  /* шрифт таблички нужен и сцене взрыва (breakout.js) */
  window.GLEB_SEAL = { text: function (g, w, str, scale, color, y, shadow, jx) { var c = bitmap(str, scale, color, shadow || '#000000'); g.drawImage(c, Math.round(w / 2 - c.width / 2 + (jx || 0)), Math.round(y - c.height / 2)); } };

  function rect(x, y, w, h, col) { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

  // broken memory card icon (pixel art)
  function card(cx, cy, t) {
    var x = cx - 14, y = cy - 18;
    rect(x - 1, y - 1, 30, 38, '#1a1418');
    rect(x, y, 28, 36, '#8a8492');
    rect(x + 2, y + 2, 24, 14, '#b8b2c0');
    rect(x + 4, y + 4, 20, 10, '#2a2836');
    for (var i = 0; i < 6; i++) rect(x + 3 + i * 4, y + 30, 2, 5, '#c8a040');
    rect(x + 6, y + 19, 16, 7, '#6a6472');
    // crack
    var cr = [[14, 0], [12, 6], [16, 11], [11, 17], [15, 23], [10, 29], [13, 36]];
    for (var k = 0; k < cr.length - 1; k++) {
      var a = cr[k], b = cr[k + 1], n = 6;
      for (var s = 0; s <= n; s++) rect(x + a[0] + (b[0] - a[0]) * s / n, y + a[1] + (b[1] - a[1]) * s / n, 1, 1, '#100c10');
    }
    // blinking red X
    if (Math.floor(t * 2.2) % 2 === 0) {
      for (var j = 0; j < 9; j++) { rect(cx + 12 + j, cy - 22 + j, 2, 2, '#ff3828'); rect(cx + 20 - j, cy - 22 + j, 2, 2, '#ff3828'); }
    }
  }

  function draw(now) {
    raf = requestAnimationFrame(draw);
    if (!document.body.classList.contains('game-sealed')) return;
    if (now - last < 80) return;            // ~12 fps is plenty and nearly free
    last = now;
    var t = (now - t0) / 1000;
    ctx.putImageData(bg, 0, 0);
    var s = Math.min(W, H) / 240;           // layout scale (portrait / landscape)
    var cy = H / 2;
    var glitch = (Math.sin(t * 1.7) > 0.93) || (Math.random() < 0.025);
    var jx = glitch ? (Math.random() * 6 - 3) | 0 : 0;

    card(W / 2, cy - 78 * s, t);
    var bs = Math.max(1, Math.round(s));
    // эмалевая табличка на стене
    var pw = 218 * s, ph = 84 * s, px = W / 2 - pw / 2, py = cy - 44 * s;
    rect(px + 4, py + 4, pw, ph, '#0c0a0a');
    rect(px, py, pw, ph, '#5a4a36'); rect(px + 1, py + 1, pw - 2, ph - 2, '#ece2c6');
    rect(px + 1, py + 1, pw - 2, 13 * s, '#c8201a');
    rect(px + 1, py + ph - 3, pw - 2, 2, '#b3a37c');
    rect(px, py + 60, 3, 9, '#6e3a1c'); rect(px + pw - 6, py + ph - 4, 6, 4, '#6e3a1c'); rect(px + 30, py + ph - 2, 9, 2, '#6e3a1c');
    small('СТАНЦИЯ ЗАКРЫТА', bs, '#fff3dc', cy - 37 * s, '#7c120e');
    center('АРХИВ ЗАПЕЧАТАН', Math.round(17 * s), '#1c1816', cy - 18 * s, '#c4b48c', jx);
    small('Клиент больше не отвечает.', bs, '#5b4d35', cy + 5 * s, '#ece2c6');
    small('Протокол GLEB RUN завершён.', bs, '#5b4d35', cy + 16 * s, '#ece2c6');
    small('Повторный запуск невозможен.', bs, '#5b4d35', cy + 27 * s, '#ece2c6');
    var err = Math.floor(t * 0.5) % 2 === 1;
    var chk = err ? 'ОШИБКА ЧТЕНИЯ [СЛОТ 1]' : 'ПРОВЕРКА КАРТЫ ПАМЯТИ' + '...'.slice(0, 1 + (Math.floor(t * 3) % 3));
    rect(W / 2 - 84 * s, cy + 54 * s, 168 * s, 17 * s, '#2b2827'); rect(W / 2 - 82 * s, cy + 56 * s, 164 * s, 13 * s, '#100b08');
    small(chk, bs, err ? '#ff5230' : '#ff9a1f', cy + 63 * s, '#100b08');
    small('ERR_SECRET_CONSUMED // 0XB1LL', bs, '#8a8270', cy + 84 * s);

    // PS1-ish glitch: shear a few rows and a coloured tear line
    if (glitch) {
      var gy = (Math.random() * H) | 0, gh = 2 + (Math.random() * 10 | 0);
      var strip = ctx.getImageData(0, gy, W, Math.min(gh, H - gy));
      ctx.putImageData(strip, (Math.random() * 16 - 8) | 0, gy);
      rect(0, (Math.random() * H) | 0, W, 1, Math.random() < 0.5 ? '#ff2a5a' : '#2affd0');
    }
    // vertical sync roll band
    var band = ((t * 22) % (H + 30)) - 15;
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(0, band | 0, W, 10);
  }

  function resize() {
    var w = window.innerWidth || 640, h = window.innerHeight || 480;
    var sc = 240 / Math.min(w, h);
    W = Math.max(160, Math.round(w * sc)); H = Math.max(160, Math.round(h * sc));
    cv.width = W; cv.height = H;
    ctx.imageSmoothingEnabled = false;
    buildBg();
    last = 0;
  }

  function start() {
    var host = document.getElementById('broken');
    if (!host || cv) return;
    cv = document.createElement('canvas');
    cv.className = 'broken-psx';
    host.insertBefore(cv, host.firstChild);
    ctx = cv.getContext('2d');
    host.classList.add('psx-on');
    t0 = performance.now();
    resize();
    window.addEventListener('resize', resize);
    raf = requestAnimationFrame(draw);
  }

  function check() { if (document.body && document.body.classList.contains('game-sealed')) start(); }
  // экран #broken в разметке стоит раньше этого скрипта — запускаемся сразу, не дожидаясь загрузки
  // three.js и встроенных звуков (иначе 1–2 секунды был виден старый HTML-вариант экрана)
  check();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check);
  // the archive can also get sealed live (end of the secret scene)
  try { new MutationObserver(check).observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
})();
