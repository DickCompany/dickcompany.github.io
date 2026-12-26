/* =====================================================================================================
   БАДДИ: СМЕРТЕЛЬНАЯ АРЕНА — мини-игра на компе Глеба (вечер перед пятой ночью). Пятая игра Бадди-тренера.
   Перенос «СГТ Арены» из первой части (fnaf_buddy_horror.html, n7* + BBHArenaCampaignPatch): твин-стик шутер сверху —
   WASD бег, мышь прицел, ЛКМ (держать) стрельба, ПРОБЕЛ прыжок (неуязвим в полёте), SHIFT навык из магазина.
   Опыт -> очки улучшений, монеты -> магазин предметов, враги и мини-боссы из первой части, но:
     · 10 спроектированных уровней (у каждого своя цель, своя комната, свой набор врагов; новый враг всегда представлен
       табличкой и появляется гарантированно), а не бесконечный рандом по таймеру;
     · улучшения не выдёргивают из боя: очки копятся и тратятся в перерыве между уровнями (в первой части меню
       открывалось посреди толпы); смерть — уровень заново со сборкой на его начало, а не потеря всего забега;
     · враги выходят из порталов с телеграфом и не ближе 130 px к Глебу (раньше — из-за края прямо в него);
     · 5-й уровень — случайный мини-босс (4 архетипа × 6 вариантов, «мешок» без повторов), 10-й — буллет-хелл с Бадди,
       после него вторая фаза — Воук (с чекпоинтом на начале второй фазы);
     · музыка — 4 фазы одного трека автора (фаза 1: ур. 1–4, фаза 2: ур. 5–9, фаза 3: Бадди, фаза 4: Воук), переключение
       синхронное, с той же позиции такта (opts.music('p1'..'p4'), см. pcMusicA в game.js);
     · без выделений памяти на кадр в горячих циклах: удаление swap-pop, кэш спрайтов и силуэтов, фон уровня — один раз.
   Стиль — как у прошлых игр на компе: чёрно-белое, цветом только важное (выстрелы Глеба — голубые, опасность — красная,
   монеты — золото), тот же экран (ЭЛТ-шейдер из js/bhfight), спрайты Глеба / Бадди / Воука / наёмничков — js/bhslash_art.js.
   Отдельный модуль: window.BHArena.start(opts) / active() / stats(). opts: ctx, sfxOut, snd(key,v,r), music(cmd), onExit(res).
   Esc — коротко пауза, держать — выход. Звуки: ключи bha* (промпты — tools/sounds.json, tools/bharena/SOUNDS.md).
   Отладка: bhaLevel(n), bhaGod(), bhaWin(), bhaState(), bhaMoney(n).
   Исходники: tools/bharena/src/*.js -> python tools/bharena/build.py -> js/bharena.js
   ===================================================================================================== */
(function () {
  'use strict';
  var __dv = {};
  var W = 640, H = 360, STEP = 1 / 60, TOP = 30, AX0 = 14, AY0 = TOP + 10, AX1 = W - 14, AY1 = H - 10;   // поле боя (внутри рамки)
  var cv = null, bc = null, bx = null, fc = null, fx2 = null, octx = null, gl = null, glTex = null, glU = {};
  var artImg = null, ART = null, art2Img = null, ART2 = null, BGI = {}, opts = null, raf = 0, lastT = 0;   // ART2 — свой атлас арены (js/bharena_art.js), ART — запас из «Бадди Комбат»
  var keys = Object.create(null), pressed = Object.create(null), mouse = { x: W / 2, y: H / 2, down: false, cl: false };
  var G = { on: false };
  var SAVE_KEY = 'bh2_arena';
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rm(arr, i) { var l = arr.length - 1; if (i !== l) arr[i] = arr[l]; arr.pop(); }   // удаление без сдвига массива
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }   // честное перемешивание (в первой части — sort(random), с перекосом)
  function pickW(o) { var tot = 0, k; for (k in o) tot += o[k]; var r = Math.random() * tot; for (k in o) { r -= o[k]; if (r <= 0) return k; } return k; }
  function angTo(ax, ay, bx2, by) { return Math.atan2(by - ay, bx2 - ax); }
  function dist(ax, ay, bx2, by) { var dx = bx2 - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }

  // ---------------------------------------------------------------- враги (база — n7ArenaSpawnEnemy первой части)
  //   hp / spd — на 1-м уровне; дальше растут (lvMul). xp, coin — награда. shape — силуэт (кэшируется), eye — цвет глаз.
  var EN = {
    grunt:    { name: _L('НАЁМНИЧЕК'), hp: 2, spd: 46, r: 9, xp: 1, coin: 1, art: 'm_run', k: 0.62, eye: '#ffffff' },
    swift:    { name: _L('ШУСТРИК'), hp: 1, spd: 74, r: 7, xp: 1, coin: 1, art: 'm_run', k: 0.5, eye: '#50e8ff', desc: _L('быстрый, но хлипкий') },
    gunner:   { name: _L('СТРЕЛОК'), hp: 2, spd: 48, r: 9, xp: 1, coin: 2, shape: 'gunner', eye: '#ff3040', desc: _L('держит дистанцию и стреляет') },
    pest:     { name: _L('КЛИН'), hp: 1, spd: 52, r: 7, xp: 1, coin: 1, shape: 'pest', eye: '#9cff60', desc: _L('вплотную — клинит оружие') },
    tank:     { name: _L('ТОЛСТЯК'), hp: 7, spd: 30, r: 15, xp: 3, coin: 3, shape: 'tank', eye: '#ffffff', desc: _L('медленный и толстый') },
    orbiter:  { name: _L('КРУЖАЛО'), hp: 3, spd: 64, r: 9, xp: 2, coin: 2, shape: 'orb', eye: '#50e8ff', desc: _L('ходит кругами вокруг тебя') },
    sentinel: { name: _L('СОНЯ'), hp: 8, spd: 44, r: 14, xp: 3, coin: 3, shape: 'sentinel', eye: '#ff3040', desc: _L('спит, пока не подойдёшь') },
    splitter: { name: _L('ДЕЛЁНЫШ'), hp: 5, spd: 42, r: 13, xp: 3, coin: 2, shape: 'splitter', eye: '#ffb040', desc: _L('делится надвое') },
    mirage:   { name: _L('МИРАЖ'), hp: 3, spd: 34, r: 9, xp: 2, coin: 2, shape: 'mirage', eye: '#c890ff', desc: _L('мигает рядом с тобой') },
    clinger:  { name: _L('СЛИЗЕНЬ'), hp: 4, spd: 42, r: 11, xp: 2, coin: 2, shape: 'slime', eye: '#9cff60', desc: _L('лопается слизью — замедляет') },
    seer:     { name: _L('ГЛАЗ'), hp: 4, spd: 40, r: 10, xp: 2, coin: 2, shape: 'eye', eye: '#ff3040', desc: _L('пятится и стреляет') },
    mortar:   { name: _L('МОРТИРА'), hp: 5, spd: 26, r: 12, xp: 3, coin: 3, shape: 'mortar', eye: '#ffb040', desc: _L('медленные тяжёлые ядра') },
    razor:    { name: _L('БРИТВА'), hp: 2, spd: 118, r: 6, xp: 3, coin: 2, shape: 'razor', eye: '#ffffff', desc: _L('очень быстрая') },
    brute:    { name: _L('ГРОМИЛА'), hp: 10, spd: 36, r: 17, xp: 4, coin: 4, shape: 'brute', eye: '#ff3040', desc: _L('тяжёлый, бьёт больно') },
    golden:   { name: _L('КОПИЛКА'), hp: 2, spd: 78, r: 8, xp: 2, coin: 7, shape: 'golden', eye: '#ffd040', desc: _L('убегает с монетами') },
    giant:    { name: _L('ГИГАНТ'), hp: 18, spd: 22, r: 22, xp: 5, coin: 5, shape: 'giant', eye: '#ff3040', desc: _L('рассыпается на мелочь') },
    // уникальные (BBHArenaCampaignPatch.spawnUnique / tickUnique)
    rattle:   { name: _L('ИГЛОХОД'), hp: 4, spd: 58, r: 9, xp: 2, coin: 2, shape: 'rattle', eye: '#ffb040', desc: _L('замирает и бросается') },
    welder:   { name: _L('ЯКОРЬ'), hp: 7, spd: 52, r: 13, xp: 3, coin: 3, shape: 'welder', eye: '#ff3040', desc: _L('встаёт на якорь и бьёт веером') },
    slag:     { name: _L('ШЛАК'), hp: 8, spd: 36, r: 13, xp: 3, coin: 3, shape: 'slag', eye: '#ff6a30', desc: _L('взрывается кольцом — выйди из круга') },
    lurker:   { name: _L('ЛУРКЕР'), hp: 6, spd: 50, r: 11, xp: 3, coin: 3, shape: 'lurker', eye: '#ff3040', desc: _L('пропадает из виду') },
    coil:     { name: _L('КАТУШКА'), hp: 6, spd: 66, r: 11, xp: 3, coin: 3, shape: 'coil', eye: '#ffd040', desc: _L('ходит, только когда не смотришь') },
    stalker:  { name: _L('ФРАКТАЛ'), hp: 6, spd: 46, r: 11, xp: 3, coin: 3, shape: 'stalker', eye: '#c890ff', desc: _L('прыгает сквозь пространство') },
    minion:   { name: _L('НАЁМНИЧЕК'), hp: 2, spd: 96, r: 7, xp: 1, coin: 0, art: 'm_run', k: 0.5, eye: '#ffd040' },
    decoy:    { name: _L('ДВОЙНИК'), hp: 11, spd: 46, r: 11, xp: 0, coin: 0, shape: 'decoy', eye: '#c890ff' },
    // события (первая часть: n7TrySpawnGhost / n7TrySpawnMoneybag): не считаются в цель уровня
    ghostY:   { name: _L('ЖЁЛТЫЙ ПРИЗРАК'), hp: 3, spd: 82, r: 8, xp: 2, coin: 3, shape: 'ghost', eye: '#ffe14d', desc: _L('вселяется: враг быстрее и уворачивается') },
    ghostR:   { name: _L('КРАСНЫЙ ПРИЗРАК'), hp: 3, spd: 104, r: 8, xp: 2, coin: 3, shape: 'ghost', eye: '#ff4d4d', desc: _L('вселяется: вокруг врага сферы') },
    moneybag: { name: _L('МЕШОК ДЕНЕГ'), hp: 5, spd: 150, r: 10, xp: 3, coin: 0, shape: 'bag', eye: '#ffd040', desc: _L('убегает с деньгами — догони') }
  };
  var ELITE = {   // элиты (makeElite первой части): цветная аура
    medic:     { name: _L('ЦЕЛИТЕЛЬ'), col: '#65ff9a' }, aegis: { name: _L('ЭГИДА'), col: '#63b8ff' },
    fireburst: { name: _L('ПАЛЬНИК'), col: '#ff6a42' }, overclock: { name: _L('ПЕРЕГОН'), col: '#ffe260' }, executioner: { name: _L('ПАЛАЧ'), col: '#ff4764' }
  };

  // ---------------------------------------------------------------- улучшения (карточки за очки опыта; n7OfferUpgrade)
  var UPG = [
    { id: 'dmg', name: _L('УРОН +1'), ic: 'D', ok: function (P) { return P.dmg < 12; }, apply: function (P) { P.dmg += 1; } },
    { id: 'rate', name: _L('ТЕМП ОГНЯ'), ic: 'R', ok: function (P) { return P.fire > 0.11; }, apply: function (P) { P.fire = Math.max(0.1, P.fire * 0.9); } },
    { id: 'range', name: _L('ДАЛЬНОСТЬ'), ic: '>', ok: function (P) { return P.range < 420; }, apply: function (P) { P.range = Math.min(420, P.range + 45); } },
    { id: 'pierce', name: _L('ПРОБИТИЕ +1'), ic: 'P', ok: function (P) { return P.pierce < 4; }, apply: function (P) { P.pierce += 1; } },
    { id: 'heart', name: _L('СЕРДЦЕ +1'), ic: '♥', ok: function (P) { return P.maxHp < 14; }, apply: function (P) { P.maxHp += 2; P.hp = Math.min(P.maxHp, P.hp + 1); } },
    { id: 'speed', name: _L('СКОРОСТЬ БЕГА'), ic: 'S', ok: function (P) { return P.spd < 240; }, apply: function (P) { P.spd = Math.min(240, P.spd + 16); } },
    { id: 'size', name: _L('КРУПНЫЕ ПУЛИ'), ic: 'O', ok: function (P) { return P.bsize < 8; }, apply: function (P) { P.bsize += 1.2; } },
    { id: 'jump', name: _L('ЛЁГКИЙ ПРЫЖОК'), ic: 'J', ok: function (P) { return P.jumpCd > 0.36; }, apply: function (P) { P.jumpCd = Math.max(0.35, P.jumpCd - 0.1); P.jumpDur = Math.min(0.54, P.jumpDur + 0.03); } },
    { id: 'magnet', name: _L('МАГНИТ'), ic: 'M', ok: function (P) { return P.magnet < 4; }, apply: function (P) { P.magnet += 1; } },
    { id: 'heal', name: _L('ЛЕЧЕНИЕ +2'), ic: '+', ok: function (P) { return P.hp < P.maxHp; }, apply: function (P) { P.hp = Math.min(P.maxHp, P.hp + 2); } },
    { id: 'crit', name: _L('КРИТ +7%'), ic: 'C', ok: function (P) { return P.crit < 6; }, apply: function (P) { P.crit += 1; } },
    { id: 'dodge', name: _L('УКЛОН +6%'), ic: 'U', ok: function (P) { return P.dodge < 0.36; }, apply: function (P) { P.dodge = Math.min(0.36, P.dodge + 0.06); } },
    { id: 'luck', name: _L('УДАЧА'), ic: '$', ok: function (P) { return P.luck < 3; }, apply: function (P) { P.luck += 0.5; } },
    { id: 'regen', name: _L('РЕГЕНЕРАЦИЯ'), ic: 'H', ok: function (P) { return P.regen < 3; }, apply: function (P) { P.regen += 1; } },
    // с минусом (оранжевые): плюс сильнее обычной карты, но что-то отнимают; в раздаче не больше одной
    { id: 'tiny', minus: true, name: _L('МЕЛКИЕ ПУЛИ'), desc: _L('ТЕМП +18% · ПУЛИ МЕЛЬЧЕ'), ic: 'o', ok: function (P) { return P.bsize > 2.3 && P.fire > 0.11; }, apply: function (P) { P.fire = Math.max(0.08, P.fire * 0.85); P.bsize = Math.max(2, P.bsize - 1); } },
    { id: 'bigshot', minus: true, name: _L('ЯДРА'), desc: _L('ПУЛИ x1.5 · ДАЛЬНОСТЬ -40'), ic: 'Q', ok: function (P) { return P.bsize < 7 && P.range > 150; }, apply: function (P) { P.bsize = Math.min(9, P.bsize * 1.5); P.range = Math.max(110, P.range - 40); } },
    { id: 'grow', minus: true, name: _L('ВЫШЕ РОСТОМ'), desc: _L('СЕРДЦЕ +1 · ТЫ КРУПНЕЕ, В ТЕБЯ ЛЕГЧЕ ПОПАСТЬ'), ic: '^', ok: function (P) { return P.size < 1.45 && P.maxHp < 14; }, apply: function (P) { P.size = Math.min(1.5, P.size + 0.15); P.maxHp += 2; P.hp += 2; } },
    { id: 'shrinkme', minus: true, name: _L('ПОНИЖЕ'), desc: _L('ТЫ МЕЛЬЧЕ, ПРОМАХИВАЮТСЯ · УРОН -10%'), ic: 'v', ok: function (P) { return P.size > 0.72; }, apply: function (P) { P.size = Math.max(0.65, P.size - 0.12); P.dmgMul *= 0.9; } },
    { id: 'heavy', minus: true, name: _L('ТЯЖЁЛАЯ РУКА'), desc: _L('УРОН +1 · ТЕМП -12%'), ic: 'D', ok: function (P) { return P.dmg < 12; }, apply: function (P) { P.dmg += 1; P.fire = Math.min(0.6, P.fire * 1.12); } },
    { id: 'scope', minus: true, name: _L('ОПТИКА'), desc: _L('ДАЛЬНОСТЬ +80 · БЕГ -12'), ic: '>', ok: function (P) { return P.range < 420 && P.spd > 112; }, apply: function (P) { P.range = Math.min(460, P.range + 80); P.spd -= 12; } },
    { id: 'rush', minus: true, name: _L('НАПРОЛОМ'), desc: _L('БЕГ +28 · СЕРДЦЕ -1'), ic: 'S', ok: function (P) { return P.maxHp > 4 && P.spd < 250; }, apply: function (P) { P.spd += 28; P.maxHp -= 2; P.hp = Math.min(P.hp, P.maxHp); } }
  ];
  // ---------------------------------------------------------------- предметы магазина: всё из первой части (n7ItemPool + аксессуары), цены растут со стаками, уровнем и покупками
  //   acc — аксессуар (берётся один раз); minus — предмет с минусом (оранжевый)
  var ITEMS = [   // t — редкость 1..4 (цена, цвет полосы, шанс на витрине растёт с уровнем); minus — с минусом (оранжевый)
    { id: 'magnet', t: 1, name: _L('МАГНИТ СБОРА'), price: 5, desc: _L('МОНЕТЫ ЛЕТЯТ ИЗДАЛЕКА'), apply: function (P) { P.magnet++; } },
    { id: 'regen', t: 1, name: _L('РЕГЕН'), price: 6, desc: _L('ПОЛСЕРДЦА РАЗ В 9 СЕК'), apply: function (P) { P.regen++; } },
    { id: 'swift', t: 1, name: _L('КЕДЫ'), price: 6, desc: _L('БЕГ БЫСТРЕЕ'), apply: function (P) { P.spd = Math.min(260, P.spd + 16); } },
    { id: 'vamp', t: 1, name: _L('КЛЫК'), price: 7, desc: _L('ШАНС ЛЕЧЕНИЯ ЗА УБИЙСТВО'), apply: function (P) { P.vamp++; } },
    { id: 'luck', t: 1, name: _L('УДАЧА'), price: 7, desc: _L('БОЛЬШЕ МОНЕТ С ВРАГОВ'), apply: function (P) { P.luck += 0.5; } },
    { id: 'lumber', t: 1, name: _L('ТОПОР ДРОВОСЕКА'), price: 6, desc: _L('ДЕРЕВЬЯ ЛОМАЮТСЯ С ОДНОГО ВЫСТРЕЛА'), unique: true, apply: function (P) { P.axe = 1; } },   // из первой части (n7.treeAxe)
    { id: 'grove', t: 1, name: _L('СЕМЕНА РОЩИ'), price: 5, desc: _L('ДЕРЕВЬЯ РАСТУТ ЧАЩЕ, ИХ БОЛЬШЕ'), apply: function (P) { P.grove++; if (G.treeT > 4) G.treeT = 4; } },   // из первой части (n7.treeFreq)
    { id: 'needle', t: 1, name: _L('ИГЛА'), price: 8, desc: _L('ПРОБИТИЕ +1'), apply: function (P) { P.pierce++; } },
    { id: 'rapid', t: 2, name: _L('СКОРОСТРЕЛ'), price: 12, desc: _L('СТРЕЛЬБА ЧАЩЕ'), apply: function (P) { P.fire = Math.max(0.08, P.fire * 0.88); } },
    { id: 'power', t: 2, name: _L('ЗАРЯД'), price: 13, desc: _L('УРОН +1, ПУЛИ КРУПНЕЕ'), apply: function (P) { P.dmg++; P.bsize = Math.min(9, P.bsize + 0.8); } },
    { id: 'heart', t: 2, name: _L('ЖИЗНЬ'), price: 11, desc: _L('СЕРДЦЕ +1 И ЛЕЧИТ'), apply: function (P) { P.maxHp += 2; P.hp = Math.min(P.maxHp, P.hp + 2); } },
    { id: 'crit', t: 2, name: _L('КРИТ-ЛИНЗА'), price: 12, desc: _L('ШАНС КРИТА x2'), apply: function (P) { P.crit++; } },
    { id: 'echo', t: 2, name: _L('ЭХО-ЗАРЯД'), price: 14, desc: _L('ПОВТОРНЫЙ УРОН ПОСЛЕ ПОПАДАНИЯ'), apply: function (P) { P.echo++; } },
    { id: 'shard', t: 2, name: _L('ОСКОЛКИ'), price: 13, desc: _L('ПУЛЯ У СТЕНЫ РАЗЛЕТАЕТСЯ'), apply: function (P) { P.shatter++; } },
    { id: 'freeze', t: 2, name: _L('ИНЕЙ'), price: 11, desc: _L('ПОПАДАНИЕ ЗАМЕДЛЯЕТ ВРАГА'), apply: function (P) { P.frost += 0.25; } },
    { id: 'spike', t: 2, name: _L('ШИПЫ АУРЫ'), price: 13, desc: _L('КОЛЬЦО РАНИТ ВРАГОВ РЯДОМ'), apply: function (P) { P.aura++; } },
    { id: 'ignite', t: 2, name: _L('ПОДЖОГ'), price: 11, desc: _L('ШАНС ПОДЖЕЧЬ ВРАГА'), apply: function (P) { P.ignite++; } },
    { id: 'toxic', t: 2, name: _L('ТОКСИН-СЛЕД'), price: 10, desc: _L('НА БЕГУ ОСТАВЛЯЕШЬ ЯДОВИТЫЙ ГАЗ'), apply: function (P) { P.toxic++; } },
    { id: 'orbit', t: 3, name: _L('ОРБИТА'), price: 18, desc: _L('ШАРЫ КРУЖАТ ЦИКЛАМИ, БЬЮТ ВРАГОВ'), apply: function (P) { P.orbit++; } },
    { id: 'drone', t: 3, name: _L('ДРОН'), price: 20, desc: _L('ДРОН СТРЕЛЯЕТ САМ'), apply: function (P) { P.drone++; } },
    { id: 'multi', t: 3, name: _L('ДВОЙНОЙ ЗАЛП'), price: 21, desc: _L('ШАНС ВТОРОЙ ПУЛИ'), apply: function (P) { P.multi++; } },
    { id: 'giantbane', t: 3, name: _L('ГРОЗА ГИГАНТОВ'), price: 16, desc: _L('+35% УРОНА ПО ТОЛСТЫМ И БОССАМ'), apply: function (P) { P.gbane++; } },
    { id: 'ricochet', t: 3, name: _L('ОТСКОК'), price: 18, desc: _L('ПУЛЯ ОТСКАКИВАЕТ К СОСЕДУ'), apply: function (P) { P.rico++; } },
    { id: 'boom', t: 3, name: _L('ВЗРЫВ ТРУПА'), price: 17, desc: _L('ШАНС ВЗРЫВА ПРИ УБИЙСТВЕ'), apply: function (P) { P.boom++; } },
    { id: 'mines', t: 3, name: _L('МИНЫ'), price: 17, desc: _L('НА ПОЛЕ ПОЯВЛЯЮТСЯ МИНЫ'), apply: function (P) { P.mines++; } },
    { id: 'turret', t: 4, name: _L('ТУРЕЛЬ'), price: 26, desc: _L('АВТО-ТУРЕЛЬ ПРЫГАЕТ ЗА ТОБОЙ'), apply: function (P) { P.turret++; } },
    { id: 'homing', t: 4, name: _L('ФИОЛЕТОВЫЙ ГЛАЗ'), price: 24, desc: _L('ПУЛИ СЛЕГКА НАВОДЯТСЯ'), unique: true, apply: function (P) { P.homing = 1; } },
    { id: 'spring', t: 4, name: _L('ПРУЖИНА'), price: 22, desc: _L('ДВОЙНОЙ ПРЫЖОК'), unique: true, apply: function (P) { P.dbl = 1; } },
    // с минусом: сильный плюс за ощутимую цену
    { id: 'greedy', t: 1, name: _L('ЖАДНОСТЬ'), price: 7, desc: _L('МАГНИТ И УДАЧА ++, УРОН -1'), minus: true, apply: function (P) { P.magnet += 2; P.luck += 0.6; P.dmg = Math.max(1, P.dmg - 1); } },
    { id: 'fragile', t: 1, name: _L('ЩИТ'), price: 6, desc: _L('ШАР ОРБИТЫ +1, НО -1 ЖИЗНЬ'), minus: true, apply: function (P) { P.orbit++; P.hp = Math.max(1, P.hp - 1); } },
    { id: 'giant', t: 1, name: _L('ГИГАНТ'), price: 7, desc: _L('СЕРДЦЕ +1, НО ТЫ КРУПНЕЕ'), minus: true, apply: function (P) { P.size = Math.min(1.5, P.size + 0.15); P.maxHp += 2; P.hp += 2; } },
    { id: 'dwarf', t: 1, name: _L('КАРЛИК'), price: 7, desc: _L('ТЫ МЕЛЬЧЕ, НО СЕРДЦЕ -1'), minus: true, apply: function (P) { P.size = Math.max(0.65, P.size - 0.12); P.maxHp = Math.max(2, P.maxHp - 2); P.hp = Math.min(P.hp, P.maxHp); } },
    { id: 'debt', t: 1, name: _L('ДОЛГ'), price: 3, desc: _L('+$22 СРАЗУ, НО ЦЕНЫ +10%'), minus: true, apply: function (P) { P.coins += 22; P.debt++; } },
    { id: 'berserk', t: 2, name: _L('БЕРСЕРК'), price: 11, desc: _L('УРОН +2, НО СЕРДЦЕ -1'), minus: true, apply: function (P) { P.dmg += 2; P.maxHp = Math.max(2, P.maxHp - 2); P.hp = Math.min(P.hp, P.maxHp); } },
    { id: 'glass', t: 2, name: _L('СТЕКЛО'), price: 10, desc: _L('СТРЕЛЬБА ++, БЕГ -'), minus: true, apply: function (P) { P.fire = Math.max(0.07, P.fire * 0.8); P.spd = Math.max(100, P.spd - 24); } },
    { id: 'thorns', t: 2, name: _L('ШИПЫ'), price: 10, desc: _L('ПРОБИТИЕ +2, ПУЛИ МЕЛЬЧЕ'), minus: true, apply: function (P) { P.pierce += 2; P.bsize = Math.max(2, P.bsize - 1.2); } },
    { id: 'lead', t: 2, name: _L('СВИНЕЦ'), price: 12, desc: _L('УРОН +2, ПУЛИ МЕДЛЕННЫЕ'), minus: true, apply: function (P) { P.dmg += 2; P.bspd = Math.max(0.5, P.bspd * 0.72); } },
    { id: 'feather', t: 2, name: _L('ПЕРО'), price: 11, desc: _L('ПУЛИ БЫСТРЕЕ И ДАЛЬШЕ, УРОН -15%'), minus: true, apply: function (P) { P.bspd = Math.min(1.8, P.bspd * 1.3); P.range = Math.min(460, P.range + 45); P.dmgMul *= 0.85; } },
    { id: 'shrinker', t: 2, name: _L('УМЕНЬШИТЕЛЬ'), price: 10, desc: _L('ТЫ МЕЛЬЧЕ, НО И ПУЛИ МЕЛЬЧЕ'), minus: true, apply: function (P) { P.size = Math.max(0.65, P.size - 0.15); P.bsize = Math.max(2, P.bsize - 1); } },
    { id: 'lens', t: 2, name: _L('ЛУПА'), price: 12, desc: _L('ПУЛИ НАМНОГО КРУПНЕЕ, ТЕМП -15%'), minus: true, apply: function (P) { P.bsize = Math.min(9, P.bsize + 2); P.fire = Math.min(0.6, P.fire * 1.15); } },
    { id: 'curse', t: 2, name: _L('ПРОКЛЯТАЯ МОНЕТА'), price: 9, desc: _L('МОНЕТ +50%, НО ВРАГИ БЫСТРЕЕ'), minus: true, apply: function (P) { P.luck += 1.5; P.curse++; } },
    { id: 'adrenal', t: 2, name: _L('АДРЕНАЛИН'), price: 10, desc: _L('БЕГ +30 И ПРЫЖОК ЧАЩЕ, СЕРДЦЕ -1'), minus: true, apply: function (P) { P.spd = Math.min(270, P.spd + 30); P.jumpCd = Math.max(0.35, P.jumpCd - 0.12); P.maxHp = Math.max(2, P.maxHp - 2); P.hp = Math.min(P.hp, P.maxHp); } },
    { id: 'sniper', t: 2, name: _L('ПРИЦЕЛ'), price: 12, desc: _L('ДАЛЬНОСТЬ +90, ТЕМП -15%'), minus: true, apply: function (P) { P.range = Math.min(480, P.range + 90); P.fire = Math.min(0.6, P.fire * 1.15); } },
    { id: 'shotgun', t: 3, name: _L('ДРОБОВИК'), price: 19, desc: _L('+2 ПУЛИ ВЕЕРОМ, ДАЛЬНОСТЬ -40%'), minus: true, apply: function (P) { P.spread += 2; P.range = Math.max(90, Math.round(P.range * 0.6)); } },
    { id: 'glasscannon', t: 4, name: _L('СТЕКЛЯННАЯ ПУШКА'), price: 25, desc: _L('УРОН x1.4, СЕРДЦЕ -1'), minus: true, unique: true, apply: function (P) { P.dmgMul *= 1.4; P.maxHp = Math.max(2, P.maxHp - 2); P.hp = Math.min(P.hp, P.maxHp); } }
  ];
  var TIER_COL = [null, '#9a9a9a', '#50e8ff', '#c890ff', '#ffd040'], TIER_NM = [null, 'I', 'II', 'III', 'IV'];
  // аксессуары (N7_ACCESSORIES первой части): в магазине НЕ продаются — падают с врагов и из сундуков, носится один; новый — взять (старый снимается) или оставить
  //   fx(P, s): s = +1 надеть, -1 снять
  var ACC = [
    { id: 'chrono', name: _L('ХРОНО-САПОГИ'), desc: _L('РАЗ В 7 С: УСКОРЕНИЕ НА 2 С'), fx: function (P, s) { P.chrono += s; } },
    { id: 'ember', name: _L('УГОЛЁК'), desc: _L('ПОДЖИГАЕТ; ПОДЖОГ СИЛЬНЕЕ И ДОЛЬШЕ'), fx: function (P, s) { P.ember += s; } },
    { id: 'luckpin', name: _L('БУЛАВКА УДАЧИ'), desc: _L('БОЛЬШЕ МОНЕТ'), fx: function (P, s) { P.luck += 0.6 * s; } },
    { id: 'magband', name: _L('МАГНИТ-ЛЕНТА'), desc: _L('МАГНИТ +2'), fx: function (P, s) { P.magnet += 2 * s; } },
    { id: 'thornring', name: _L('КОЛЬЦО ШИПОВ'), desc: _L('АУРА ШИПОВ +1'), fx: function (P, s) { P.aura += s; } },
    { id: 'softcore', name: _L('МЯГКОЕ ЯДРО'), desc: _L('РАЗ В 12 С +ПОЛСЕРДЦА, ЕСЛИ РАНЕН'), fx: function (P, s) { P.soft += s; } },
    { id: 'frostnail', name: _L('МОРОЗНЫЙ ГВОЗДЬ'), desc: _L('ЗАМЕДЛЕНИЕ ПРИ УДАРЕ'), fx: function (P, s) { P.frost += 0.3 * s; } },
    { id: 'bloodlens', name: _L('КРОВАВАЯ ЛИНЗА'), desc: _L('ВАМПИРИЗМ +2'), fx: function (P, s) { P.vamp += 2 * s; } },
    { id: 'powercell', name: _L('СИЛОВАЯ ЯЧЕЙКА'), desc: _L('УРОН +1'), fx: function (P, s) { P.dmg += s; } },
    { id: 'lifeseal', name: _L('ПЕЧАТЬ ЖИЗНИ'), desc: _L('СЕРДЦЕ +1'), fx: function (P, s) { P.maxHp += 2 * s; P.hp = s > 0 ? P.hp + 2 : Math.max(1, Math.min(P.hp, P.maxHp)); } },
    { id: 'cloak', name: _L('ТЕНЕВОЙ ПЛАЩ'), desc: _L('УКЛОН +10%'), fx: function (P, s) { P.dodge = Math.max(0, P.dodge + 0.1 * s); } },
    { id: 'ricopin', name: _L('РИКОШЕТ'), desc: _L('ПРОБИТИЕ +1'), fx: function (P, s) { P.pierce += s; } },
    { id: 'vulture', name: _L('СТЕРВЯТНИК'), desc: _L('С ВРАГОВ ПАДАЮТ СЕРДЦА'), fx: function (P, s) { P.vult += s; } },
    { id: 'second', name: _L('ВТОРОЕ ДЫХАНИЕ'), desc: _L('НА 1 СЕРДЦЕ: БЕГ И ТЕМП ++'), fx: function (P, s) { P.second += s; } },
    { id: 'focus', name: _L('ЛИНЗА ФОКУСА'), desc: _L('СТРЕЛЬБА ЧАЩЕ НА 10%'), fx: function (P, s) { P.fire = s > 0 ? P.fire * 0.9 : P.fire / 0.9; } },
    { id: 'bell', name: _L('КОЛОКОЛ ХРАНИТЕЛЯ'), desc: _L('РАЗ В 20 С ГАСИТ УДАР'), fx: function (P, s) { P.bell += s; } },
    { id: 'prism', name: _L('ОСКОЛОК ПРИЗМЫ'), desc: _L('РАДУЖНЫЙ СЛЕД ЖЖЁТ ВРАГОВ'), fx: function (P, s) { P.prism += s; } },
    { id: 'venom', name: _L('ЯДОВИТЫЙ КЛЫК'), desc: _L('ШАНС ОТРАВИТЬ ВРАГА'), fx: function (P, s) { P.venom += s; } },
    { id: 'stormchip', name: _L('ГРОЗОВОЙ ЧИП'), desc: _L('РАЗ В 3 С МОЛНИЯ ПО ВРАГАМ'), fx: function (P, s) { P.storm += s; } }
  ];
  function accOf(id) { for (var i = 0; i < ACC.length; i++) if (ACC[i].id === id) return ACC[i]; return null; }
  function itemOf(id) { for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i]; return accOf(id); }
  // синергии предметов (оба есть — бонус) и антисинергии (оба есть — штраф); показываются в магазине до покупки
  var SYN = [
    { a: 'ignite', b: 'boom', name: _L('ПОЖАРИЩЕ'), desc: _L('ВЗРЫВ ТРУПА ПОДЖИГАЕТ') },
    { a: 'needle', b: 'ricochet', name: _L('БИЛЬЯРД'), desc: _L('ОТСКОК +1') },
    { a: 'crit', b: 'echo', name: _L('РЕЗОНАНС'), desc: _L('КРИТ ДАЁТ ПОЛНОЕ ЭХО') },
    { a: 'drone', b: 'turret', name: _L('ЗВЕНО'), desc: _L('ДРОН И ТУРЕЛЬ ЧАЩЕ') },
    { a: 'mines', b: 'boom', name: _L('САПЁР'), desc: _L('МИНЫ ВДВОЕ МОЩНЕЕ') },
    { a: 'vamp', b: 'regen', name: _L('КРОВОТОК'), desc: _L('ВАМПИРИЗМ x2') },
    { a: 'toxic', b: 'venom', name: _L('ЧУМА'), desc: _L('ЯД x2') },
    { a: 'orbit', b: 'spike', name: _L('ЩИТ ШИПОВ'), desc: _L('ШАРЫ СИЛЬНЕЕ И ГАСЯТ ПУЛИ') },
    { a: 'multi', b: 'rapid', name: _L('ПУЛЕМЁТ'), desc: _L('ДВОЙНОЙ ЗАЛП ЧАЩЕ') },
    { a: 'freeze', b: 'shard', name: _L('ЛЁД'), desc: _L('ОСКОЛКИ ЗАМЕДЛЯЮТ') },
    { a: 'homing', b: 'ricochet', name: _L('УМНЫЕ ПУЛИ'), desc: _L('ОТСКОК ВСЕГДА НАХОДИТ ЦЕЛЬ') },
    { a: 'stormchip', b: 'crit', name: _L('ГРОЗА'), desc: _L('МОЛНИЯ КРИТУЕТ') },
    { a: 'freeze', b: 'ignite', name: _L('ПАР'), desc: _L('ЛЁД ГАСИТ ОГОНЬ: ПОДЖОГ ВДВОЕ РЕЖЕ'), anti: true },
    { a: 'giant', b: 'dwarf', name: _L('ПАРАДОКС'), desc: _L('РАЗМЕР ОБНУЛЁН, СЕРДЦЕ -1'), anti: true, once: function (P) { P.size = 1; P.maxHp = Math.max(2, P.maxHp - 2); P.hp = Math.min(P.hp, P.maxHp); } },
    { a: 'glass', b: 'swift', name: _L('ХРУПКИЙ БЕГ'), desc: _L('БЕГ -20'), anti: true, once: function (P) { P.spd = Math.max(100, P.spd - 20); } },
    { a: 'berserk', b: 'heart', name: _L('РАЗРЫВ СЕРДЦА'), desc: _L('СЕРДЦЕ -1'), anti: true, once: function (P) { P.maxHp = Math.max(2, P.maxHp - 2); P.hp = Math.min(P.hp, P.maxHp); } },
    { a: 'greedy', b: 'power', name: _L('ЖАДНЫЙ ЗАРЯД'), desc: _L('УРОН -1'), anti: true, once: function (P) { P.dmg = Math.max(1, P.dmg - 1); } },
    { a: 'homing', b: 'multi', name: _L('ПУТАНИЦА'), desc: _L('НАВЕДЕНИЕ СЛАБЕЕ'), anti: true },
    { a: 'shotgun', b: 'multi', name: _L('ШКВАЛ'), desc: _L('ДРОБЬ +1 ПУЛЯ'), once: function (P) { P.spread++; } },
    { a: 'sniper', b: 'crit', name: _L('СНАЙПЕР'), desc: _L('КРИТ +2'), once: function (P) { P.crit += 2; } },
    { a: 'lead', b: 'needle', name: _L('БРОНЕБОЙ'), desc: _L('ПРОБИТИЕ +1'), once: function (P) { P.pierce++; } },
    { a: 'curse', b: 'vamp', name: _L('КРОВАВЫЕ ДЕНЬГИ'), desc: _L('ВАМПИРИЗМ x2') },
    { a: 'shotgun', b: 'sniper', name: _L('КОСОЙ ПРИЦЕЛ'), desc: _L('ДРОБЬ РАЗЛЕТАЕТСЯ ШИРЕ, ДАЛЬНОСТЬ -40'), anti: true, once: function (P) { P.range = Math.max(90, P.range - 40); } },
    { a: 'lead', b: 'feather', name: _L('НЕВЕСОМОСТЬ'), desc: _L('СКОРОСТЬ ПУЛЬ ОБНУЛЕНА'), anti: true, once: function (P) { P.bspd = 1; } },
    { a: 'lens', b: 'shrinker', name: _L('ОПТИЧЕСКИЙ ОБМАН'), desc: _L('ПУЛИ -1'), anti: true, once: function (P) { P.bsize = Math.max(2, P.bsize - 1); } },
    { a: 'lens', b: 'thorns', name: _L('ТУПЫЕ ШИПЫ'), desc: _L('ПРОБИТИЕ -1'), anti: true, once: function (P) { P.pierce = Math.max(0, P.pierce - 1); } },
    { a: 'debt', b: 'greedy', name: _L('ПРОЦЕНТЫ'), desc: _L('ЦЕНЫ ЕЩЁ +10%'), anti: true, once: function (P) { P.debt++; } },
    { a: 'curse', b: 'luck', name: _L('ПРОКЛЯТЫЙ ФАРТ'), desc: _L('УДАЧА -0.5'), anti: true, once: function (P) { P.luck = Math.max(0, P.luck - 0.5); } },
    { a: 'adrenal', b: 'heart', name: _L('ТАХИКАРДИЯ'), desc: _L('СЕРДЦЕ -1'), anti: true, once: function (P) { P.maxHp = Math.max(2, P.maxHp - 2); P.hp = Math.min(P.hp, P.maxHp); } },
    { a: 'giant', b: 'shrinker', name: _L('НЕ ПО РАЗМЕРУ'), desc: _L('РАЗМЕР ОБНУЛЁН'), anti: true, once: function (P) { P.size = 1; } },
    { a: 'glasscannon', b: 'lifeseal', name: _L('ТРЕЩИНА'), desc: _L('ПЕЧАТЬ НЕ ЛЕЧИТ: СЕРДЦЕ -1'), anti: true, once: function (P) { P.maxHp = Math.max(2, P.maxHp - 2); P.hp = Math.min(P.hp, P.maxHp); } }
  ];
  // навыки (N7_SKILLS): базовые + синергии. Купил второй базовый из пары — навык скрещивается в синергию (уровень сохраняется); не из пары — заменяет старый с 1-го уровня
  var SKILLS = {
    dash:    { name: _L('РЫВОК'), price: 14, cd: 2.4, ic: '>>', desc: _L('SHIFT: РЫВОК В ПРИЦЕЛ, УРОН И ОТБРОС') },
    nova:    { name: _L('КОЛЬЦО'), price: 15, cd: 3.6, ic: 'O', desc: _L('SHIFT: ЗАЛП ПУЛЬ ПО КРУГУ') },
    quake:   { name: _L('ИМПУЛЬС'), price: 14, cd: 3.8, ic: '*', desc: _L('SHIFT: УДАРНАЯ ВОЛНА, СТИРАЕТ ПУЛИ') },
    lamp:    { name: _L('ФОНАРЬ'), price: 15, cd: 6.0, ic: 'L', desc: _L('SHIFT: ВСПЫШКА — ВРАГИ В ЛУЧЕ ЗАМИРАЮТ') },
    barrage: { name: _L('ЗАЛП'), price: 15, cd: 2.8, ic: 'W', desc: _L('SHIFT: ВЕЕР ПУЛЬ В ПРИЦЕЛ') },
    freeze:  { name: _L('МОРОЗ'), price: 16, cd: 4.5, ic: 'F', desc: _L('SHIFT: ЛЕДЯНОЕ ДЫХАНИЕ — ЗАМОРОЗКА') },
    meteor:  { name: _L('МЕТЕОР'), price: 17, cd: 4.2, ic: 'M', desc: _L('SHIFT: МЕТЕОРИТ В ТОЧКУ ПРИЦЕЛА') },
    chain:   { name: _L('ЦЕПЬ'), price: 16, cd: 3.0, ic: 'Z', desc: _L('SHIFT: МОЛНИЯ ПРЫГАЕТ ПО ВРАГАМ') },
    dashnova: { name: _L('РЫВОК-КОЛЬЦО'), syn: true, cd: 2.8, ic: '>O', desc: _L('РЫВОК, В КОНЦЕ — КОЛЬЦО ПУЛЬ') },
    impact:  { name: _L('УДАРНЫЙ РЫВОК'), syn: true, cd: 3.0, ic: '>*', desc: _L('РЫВОК, В КОНЦЕ — УДАРНАЯ ВОЛНА') },
    storm:   { name: _L('БУРЯ'), syn: true, cd: 3.8, ic: 'O*', desc: _L('ВОЛНА И КОЛЬЦО ПУЛЬ РАЗОМ') },
    spiral:  { name: _L('СПИРАЛЬ'), syn: true, cd: 3.4, ic: '@', desc: _L('ВРАЩАЮЩАЯСЯ СПИРАЛЬ ПУЛЬ') },
    thunder: { name: _L('ГРОМОВЕРЖЕЦ'), syn: true, cd: 4.2, ic: 'MZ', desc: _L('МЕТЕОР, ОТ НЕГО — ЦЕПЬ МОЛНИЙ') },
    coldlight: { name: _L('ХОЛОДНЫЙ СВЕТ'), syn: true, cd: 5.0, ic: 'LF', desc: _L('ЛУЧ ЗАМОРАЖИВАЕТ И РАНИТ') },
    blizzard: { name: _L('ПУРГА'), syn: true, cd: 3.4, ic: 'WF', desc: _L('ЛЕДЯНОЙ ВЕЕР: ПУЛИ ЗАМОРАЖИВАЮТ') }
  };
  var SKSYN = { 'dash|nova': 'dashnova', 'dash|quake': 'impact', 'nova|quake': 'storm', 'barrage|nova': 'spiral', 'chain|meteor': 'thunder', 'freeze|lamp': 'coldlight', 'barrage|freeze': 'blizzard' };
  function skSyn(a, b) { return SKSYN[[a, b].sort().join('|')] || null; }
  var SK_BASE = ['dash', 'nova', 'quake', 'lamp', 'barrage', 'freeze', 'meteor', 'chain'];

  // ---------------------------------------------------------------- уровни: своя комната, цель и состав (вместо таймера и рандома первой части)
  //   goal: kill (убить N) / survive (продержаться T сек) / mini / boss. pool — веса типов; intro — кто появляется впервые (табличка);
  //   obst — колонны [x, y, w, h] (держат и пули, и врагов); vents — паровые решётки [x, y] (бьют по таймеру, с телеграфом); dark — темнота с фонарём.
  var LV = [
    null,
    { name: _L('ПОДВАЛ'), goal: 'kill', n: 36, every: 0.86, cap: 14, pool: { grunt: 5, swift: 1.4 }, intro: ['grunt', 'swift'], obst: [], deco: 'boxes' },
    { name: _L('КЛАДОВКА'), goal: 'kill', n: 51, every: 0.76, cap: 16, pool: { grunt: 3, swift: 2, gunner: 1.5, pest: 1.1 }, intro: ['gunner', 'pest'],
      obst: [[170, 150, 52, 30], [420, 240, 52, 30]], deco: 'shelves' },
    { name: _L('КОТЕЛЬНАЯ'), goal: 'kill', n: 63, every: 0.71, cap: 20, pool: { grunt: 2, swift: 1.6, gunner: 1, tank: 1.2, orbiter: 1.2, sentinel: 0.9, rattle: 0.7 }, intro: ['tank', 'orbiter', 'sentinel', 'rattle'],
      obst: [[150, 108, 22, 30], [468, 108, 22, 30], [150, 268, 22, 30], [468, 268, 22, 30]], vents: [[320, 196]], deco: 'pipes' },
    { name: _L('ТРУБЫ'), goal: 'kill', n: 72, every: 0.66, cap: 21, pool: { grunt: 2, swift: 1.5, gunner: 1, tank: 0.8, splitter: 1.2, mirage: 1, clinger: 1.1, welder: 0.6 }, intro: ['splitter', 'mirage', 'clinger', 'welder'],
      obst: [[230, 120, 180, 14], [230, 274, 180, 14]], deco: 'pipes' },
    { name: _L('РИНГ'), goal: 'mini', every: 3, cap: 4, pool: { grunt: 2, swift: 1 }, intro: [], obst: [], deco: 'ring' },
    { name: _L('ЦЕХ'), goal: 'kill', n: 78, every: 0.62, cap: 22, elite: 0.12, pool: { grunt: 1.6, swift: 1.3, gunner: 1, tank: 0.8, orbiter: 0.8, seer: 1.2, mortar: 1, clinger: 0.7, slag: 0.7 }, intro: ['seer', 'mortar', 'slag'],
      obst: [[114, 196, 44, 30], [482, 196, 44, 30]], vents: [[230, 120], [410, 272], [230, 272], [410, 120]], deco: 'factory' },
    { name: _L('ТЕМНОТА'), goal: 'kill', n: 69, every: 0.65, cap: 21, elite: 0.14, dark: true, pool: { grunt: 1.6, swift: 1, razor: 1, brute: 0.8, golden: 0.35, seer: 0.8, mirage: 0.8, lurker: 0.9 }, intro: ['razor', 'brute', 'golden', 'lurker'],
      obst: [[294, 180, 52, 30]], deco: 'dark' },
    { name: _L('ЗЕРКАЛЬНЫЙ ЗАЛ'), goal: 'kill', n: 84, every: 0.58, cap: 24, elite: 0.17, pool: { grunt: 1.4, swift: 1, gunner: 0.9, splitter: 0.8, giant: 0.6, coil: 1, stalker: 1, mortar: 0.6, razor: 0.6 }, intro: ['giant', 'coil', 'stalker'],
      obst: [[100, 118, 14, 62], [526, 118, 14, 62], [100, 230, 14, 62], [526, 230, 14, 62]], deco: 'mirror' },
    { name: _L('ПОСЛЕДНИЙ ЗАЛ'), goal: 'survive', t: 90, every: 0.45, cap: 32, elite: 0.2, pool: { grunt: 1.5, swift: 1.2, gunner: 0.9, tank: 0.6, orbiter: 0.6, sentinel: 0.4, splitter: 0.7, mirage: 0.6, clinger: 0.6, seer: 0.7, mortar: 0.6, razor: 0.7, brute: 0.6, golden: 0.25, giant: 0.4, rattle: 0.4, welder: 0.4, slag: 0.4, coil: 0.4, stalker: 0.4 }, intro: [],
      obst: [[200, 146, 22, 30], [418, 146, 22, 30], [296, 250, 48, 30]], vents: [[320, 120]], deco: 'hall' },
    { name: _L('СМЕРТЕЛЬНАЯ АРЕНА'), goal: 'boss', every: 99, cap: 0, pool: {}, intro: [], obst: [], deco: 'arena' }
  ];
  function lvMul(n) { return 1 + (n - 1) * TUNE.hpA + Math.max(0, n - 4) * TUNE.hpB; }   // толщина врагов по уровню
  function lvSpd(n) { return 1 + (n - 1) * 0.06; }

  // ---------------------------------------------------------------- мини-боссы 5-го уровня: 4 архетипа × 6 вариантов (MINI первой части, параметры те же)
  var MINI = [];
  [['charger', _L('ГРОМИЛА БАДДИ'), [_L('ПЕРЕГРЕВ'), _L('ЛОЖНЫЙ ЗАРЯД'), _L('ШИПЫ'), _L('БОКОВОЙ УДАР'), _L('СЛЕД'), _L('ОТКАТ')]],
   ['mirror', _L('ДВОЙНИК'), [_L('ЭХО'), _L('РАЗЛОМ'), _L('ПРИЗМА'), _L('ДВОЙНОЕ ДНО'), _L('ОСКОЛКИ'), _L('ЛОЖНЫЙ ЦЕНТР')]],
   ['bulwark', _L('ЩИТОНОСЕЦ'), [_L('ИМПУЛЬС'), _L('ЯДРО'), _L('ОСКОЛКИ'), _L('РЕЖИМ ПУЛЬСА'), _L('СБОЙ'), _L('ПЕРЕГРУЗКА')]],
   ['pulse', _L('СИРЕНА'), [_L('ФАНФАРА'), _L('РЕЗОНАНС'), _L('ИМПУЛЬС'), _L('СХОД'), _L('СПЕКТР'), _L('СВЕРХЗАРЯД')]]].forEach(function (a) {
    a[2].forEach(function (vn, v) { MINI.push({ kind: a[0], v: v, name: a[1], sub: vn }); });
  });

  // ---------------------------------------------------------------- реплики («#x» — Бадди с эмоцией x, «@x» — Глеб, «!x» — Воук)
  var TXT = {
    intro: [_L('#yГлеб! Новая игра. Сам собрал. Ну, почти сам.'), _L('#nДесять уровней. Мои наёмнички, мои правила.'), _L('@aЕщё одна тренировка?'),
      _L('#hЭкзамен. Мышь — прицел, левая кнопка — огонь. Пробел — прыжок: пока летишь, тебя не достать.'), _L('#yМонеты — в магазин. Опыт — в улучшения, между уровнями. Поехали.')],
    lv: [null,
      [_L('#nПодвал. Разминка. Не стой на месте — стоячих едят.')],
      [_L('#nКладовка. Тут стрелки. И мелкий Клин: подпустишь — заклинит оружие.')],
      [_L('#aКотельная. Толстяки, кружала, и не буди Соню.'), _L('#hА Иглоход сперва замирает. Увидел — прыгай.')],
      [_L('#nТрубы. Слизь, миражи и те, кто делится, если их бить.'), _L('@nА бывает, что не делятся?'), _L('#yБывает. Ты, например.')],
      [_L('#kА теперь — мой лучший наёмничек. Один на один.')],
      [_L('#nЦех. Видишь цветную ауру — это элита. Её первой.'), _L('#aИ решётки на полу. Шипят — значит, сейчас ударит пар.')],
      [_L('#wСвет выбило. Это не я.'), _L('!nЭто я.'), _L('@sВоук?..'), _L('#aНе отвлекайся! Фонарь светит, куда целишься.')],
      [_L('#nЗеркальный зал. Катушка ходит, только когда ты на неё не смотришь.'), _L('@nКак те, на камерах.'), _L('#hВот. Ты уже умеешь.')],
      [_L('#aПоследний зал. Не перебить — продержаться.'), _L('!rПродержись, Глеб. Мне нужно, чтобы ты дошёл до конца.')],
      [_L('#kНу вот, Глеб. Ты и я.'), _L('#nПоддаваться не буду. Ни капли.'), _L('@aЯ и не прошу.'), _L('#hТогда держи!')]],
    miniWin: [_L('#wМой лучший... Ладно. Дальше будет хуже.')],
    clear: [_L('#yЧисто.'), _L('#hНеплохо.'), _L('#nДальше.'), _L('#yТак держать.')],
    death: [_L('#hВставай. С самого начала.'), _L('#nЕщё раз. Смотри, откуда летит.'), _L('#aПрыгай! Пока летишь, тебя не достать.'), _L('#nНе жадничай монетами под пулями.')],
    voke: [_L('#wГлеб... он лезет... через меня...'), _L('!xСПАСИБО, БАДДИ. ДАЛЬШЕ — Я.'), _L('!rОн учил тебя уворачиваться. Я смотрел, куда.'), _L('!xПОСМОТРИМ, ЧЕМУ ТЫ НАУЧИЛСЯ.')],
    death10: [_L('#nНу уж нет. Финал — ещё раз, с начала боя.'), _L('#hДо меня ты дошёл. Значит, дойдёшь и снова.')],
    vokeDeath: [_L('!rСнова. Я уже знаю, куда ты прыгнешь.')],
    win: [_L('!xКАК... ТЫ...'), _L('!rНичего. Я запомнил, как ты уворачиваешься.'), _L('#wГлеб... ты прошёл. Выключай. Быстро.')]
  };
  // ---- общее с «Бадди Комбат» (js/bhslash.js): шрифт 5x7, звук, пиксельные рамки, ЭЛТ-шейдер
  // ---------------------------------------------------------------- шрифт (5x7 из игры)
  var GL = {}, GA = {};
  function fontInit() { var f = window.__bhFont || {}, k; GL = {}; GA = {}; for (k in (f.F || {})) GL[k] = f.F[k]; for (k in (f.A || {})) GA[k] = f.A[k];
    var EX = { '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'], '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'], '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
      '♥': ['00000', '01010', '11111', '11111', '01110', '00100', '00000'], '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'], ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
      '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'], '—': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'], '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
      ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'], '«': ['00000', '00101', '01010', '10100', '01010', '00101', '00000'], '»': ['00000', '10100', '01010', '00101', '01010', '10100', '00000'], '½': ['10000', '10010', '10100', '01000', '10110', '00010', '00111'] };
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
  function pxArc(cx, cy, r, a0, a1, col, th) {   // дуга/кольцо пикселями (без сглаживания векторной обводки)
    bx.fillStyle = col; th = th || 1; var n = Math.max(12, Math.round(Math.abs(a1 - a0) * r * 1.2));
    for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n, x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r); bx.fillRect(x, y, th, th); } }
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

  // ---------------------------------------------------------------- звук: файл (bha*) или процедурный; частые звуки — с ограничением частоты
  var sndLast = {};
  function snd(key, fb, v, r, gap) {
    if (gap) { var now = A ? A.currentTime : performance.now() / 1000; if (sndLast[key] && now - sndLast[key] < gap) return; sndLast[key] = now; }
    if (opts && opts.snd && opts.snd(key, v, r)) return; if (fb) fb();
  }
  var S = {
    zap: function () { snd('bhaZap', function () { noise(0.12, 0.05, 4000); tone(2200, 0.08, 'sawtooth', 0.03, 400); }, 0.45, 0.9 + Math.random() * 0.2, 0.08); },
    meteor: function () { snd('bhaMeteor', function () { tone(900, 0.4, 'sawtooth', 0.04, 80); }, 0.55); },
    frost: function () { snd('bhaFrost', function () { noise(0.3, 0.05, 6000); tone(1400, 0.2, 'sine', 0.03, 2400); }, 0.55); },
    barrage: function () { snd('bhaBarrage', function () { for (var i = 0; i < 3; i++) tone(900 - i * 120, 0.05, 'square', 0.03, 400, A && A.currentTime + i * 0.03); }, 0.5); },
    mine: function () { snd('bhaMine', function () { tone(1200, 0.04, 'square', 0.02); }, 0.3, 1, 0.2); },
    turret: function () { snd('bhaTurret', function () { tone(1500, 0.03, 'square', 0.015, 900); }, 0.22, 0.9 + Math.random() * 0.2, 0.09); },
    synergy: function () { snd('bhaSynergy', function () { [523, 784, 1046, 1568].forEach(function (f, i) { tone(f, 0.12, 'triangle', 0.04, 0, A && A.currentTime + i * 0.06); }); }, 0.6); },
    anti: function () { snd('bhaAnti', function () { tone(300, 0.25, 'sawtooth', 0.05, 90); }, 0.6); },
    dodge: function () { snd('bhaDodge', function () { noise(0.08, 0.03, 5000); }, 0.4, 1.1, 0.1); },
    horde: function () { snd('bhaHorde', function () { tone(80, 0.6, 'sawtooth', 0.06, 160); }, 0.6); },
    shoot: function () { snd('bhaShoot', function () { tone(980, 0.05, 'square', 0.022, 520); }, 0.32, 0.92 + Math.random() * 0.16, 0.055); },
    hit: function () { snd('bhaHit', function () { noise(0.04, 0.03, 2600); }, 0.35, 0.9 + Math.random() * 0.2, 0.04); },
    kill: function () { snd('bhaKill', function () { tone(320, 0.09, 'square', 0.035, 90); noise(0.08, 0.035, 900); }, 0.45, 0.85 + Math.random() * 0.3, 0.05); },
    hurt: function () { snd('bhaHurt', function () { tone(200, 0.22, 'sawtooth', 0.06, 60); noise(0.18, 0.05, 500); }, 0.7); },
    jump: function () { snd('bhaJump', function () { tone(300, 0.12, 'triangle', 0.04, 700); }, 0.45); },
    land: function () { snd('bhaLand', function () { noise(0.06, 0.03, 300); }, 0.4); },
    coin: function () { snd('bhaCoin', function () { tone(1320, 0.05, 'square', 0.02); tone(1760, 0.07, 'square', 0.02, 0, A && A.currentTime + 0.04); }, 0.35, 0.95 + Math.random() * 0.1, 0.035); },
    xp: function () { snd('bhaXp', function () { tone(1800 + Math.random() * 400, 0.03, 'sine', 0.018); }, 0.25, 1, 0.03); },
    upd: function () { snd('bhaUpd', function () { [660, 880, 1320].forEach(function (f, i) { tone(f, 0.12, 'triangle', 0.04, 0, A && A.currentTime + i * 0.07); }); }, 0.6); },
    pick: function () { snd('bhaPick', function () { tone(880, 0.06, 'square', 0.035); tone(1320, 0.1, 'square', 0.03, 0, A && A.currentTime + 0.05); }, 0.55); },
    buy: function () { snd('bhaBuy', function () { tone(1046, 0.06, 'square', 0.03); tone(1568, 0.12, 'square', 0.03, 0, A && A.currentTime + 0.06); }, 0.55); },
    deny: function () { snd('bhaDeny', function () { tone(140, 0.14, 'square', 0.04); }, 0.5); },
    reroll: function () { snd('bhaReroll', function () { for (var i = 0; i < 4; i++) tone(500 + i * 120, 0.04, 'square', 0.02, 0, A && A.currentTime + i * 0.035); }, 0.5); },
    move: function () { snd('bhaMenu', function () { tone(660, 0.025, 'square', 0.02); }, 0.35, 1, 0.05); },
    portal: function () { snd('bhaPortal', function () { tone(120, 0.3, 'sine', 0.03, 260); }, 0.3, 0.9 + Math.random() * 0.2, 0.12); },
    eshot: function () { snd('bhaEShot', function () { tone(340, 0.05, 'square', 0.02, 200); }, 0.25, 0.9 + Math.random() * 0.2, 0.07); },
    jam: function () { snd('bhaJam', function () { tone(1400, 0.07, 'square', 0.035); tone(90, 0.12, 'square', 0.03); }, 0.55); },
    slime: function () { snd('bhaSlime', function () { tone(160, 0.14, 'sine', 0.06, 70); noise(0.1, 0.03, 600); }, 0.55); },
    dash: function () { snd('bhaDash', function () { noise(0.16, 0.05, 1800); tone(180, 0.12, 'sawtooth', 0.04, 600); }, 0.55); },
    nova: function () { snd('bhaNova', function () { tone(520, 0.12, 'square', 0.04, 1040); }, 0.55); },
    quake: function () { snd('bhaQuake', function () { tone(70, 0.4, 'sawtooth', 0.07, 40); noise(0.35, 0.06, 200); }, 0.7); },
    lamp: function () { snd('bhaLamp', function () { tone(2400, 0.04, 'square', 0.03); noise(0.25, 0.04, 5000); }, 0.6); },
    intro: function () { snd('bhaIntro', function () { tone(220, 0.1, 'square', 0.04); tone(330, 0.16, 'square', 0.04, 0, A && A.currentTime + 0.1); }, 0.55); },
    clear: function () { snd('bhaClear', function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.16, 'square', 0.035, 0, A && A.currentTime + i * 0.09); }); }, 0.65); },
    death: function () { snd('bhaDeath', function () { tone(400, 0.7, 'sawtooth', 0.06, 50); noise(0.5, 0.05, 400); }, 0.75); },
    mini: function () { snd('bhaMini', function () { tone(90, 0.5, 'sawtooth', 0.06, 180); }, 0.75); },
    boss: function () { snd('bhaBoss', function () { tone(60, 0.9, 'sawtooth', 0.07, 120); noise(0.6, 0.05, 300); }, 0.8); },
    bossHurt: function () { snd('bhaBuddyHurt', function () { tone(260, 0.06, 'square', 0.03, 180); }, 0.4, 0.9 + Math.random() * 0.2, 0.09); },
    laugh: function () { snd('bhaBuddyLaugh', function () { for (var i = 0; i < 5; i++) tone(300 - i * 20, 0.07, 'square', 0.035, 0, A && A.currentTime + i * 0.09); }, 0.7); },
    voke: function () { snd('bhaVoke', function () { tone(55, 1.2, 'sawtooth', 0.08, 30); noise(1.0, 0.07, 900); }, 0.85); },
    laser: function () { snd('bhaLaser', function () { tone(1800, 0.35, 'sawtooth', 0.03, 300); }, 0.5, 1, 0.1); },
    knife: function () { snd('bhaKnife', function () { noise(0.08, 0.03, 3000); tone(1600, 0.05, 'triangle', 0.02, 900); }, 0.4, 0.9 + Math.random() * 0.2, 0.08); },
    bdash: function () { snd('bhaBossDash', function () { noise(0.3, 0.06, 900); tone(90, 0.3, 'sawtooth', 0.05, 50); }, 0.6, 1, 0.3); },
    summon: function () { snd('bhaSummon', function () { tone(80, 0.8, 'sawtooth', 0.05, 200); }, 0.65, 1, 0.5); },
    vrage: function () { snd('bhaVokeRage', function () { tone(50, 1.0, 'sawtooth', 0.08, 25); noise(0.8, 0.07, 1200); }, 0.75, 1, 1.5); },
    heal: function () { snd('bhaHeal', function () { tone(880, 0.08, 'triangle', 0.035); tone(1320, 0.12, 'triangle', 0.03, 0, A && A.currentTime + 0.07); }, 0.55); },
    sbreak: function () { snd('bhaShieldBreak', function () { noise(0.2, 0.05, 4000); tone(1200, 0.2, 'square', 0.03, 300); }, 0.55, 1, 0.1); },
    guard: function () { snd('bhaGuard', function () { tone(180, 0.2, 'square', 0.04, 140); }, 0.5, 1, 0.3); },
    blipW: function (w) { snd(w === 'g' ? 'bhaBlipG' : w === 'v' ? 'bhaBlipV' : 'bhaBlipB', function () { S.blip(); }, 0.3, 0.95 + Math.random() * 0.1); },
    pause: function () { snd('bhaPause', function () { tone(660, 0.06, 'square', 0.025); tone(440, 0.08, 'square', 0.025, 0, A && A.currentTime + 0.07); }, 0.45); },
    warn: function () { snd('bhaWarn', function () { tone(880, 0.05, 'square', 0.025); }, 0.35, 1, 0.12); },
    vent: function () { snd('bhaVent', function () { noise(0.5, 0.05, 3500); }, 0.5, 0.9 + Math.random() * 0.2, 0.2); },
    split: function () { snd('bhaSplit', function () { tone(420, 0.08, 'triangle', 0.04, 210); }, 0.45, 1, 0.06); },
    boom: function () { snd('bhaExplode', function () { noise(0.3, 0.07, 400); tone(80, 0.3, 'sawtooth', 0.05, 40); }, 0.65, 0.9 + Math.random() * 0.2, 0.08); },
    fever: function () { snd('bhaFever', function () { [440, 660, 880, 1320].forEach(function (f, i) { tone(f, 0.1, 'sawtooth', 0.03, 0, A && A.currentTime + i * 0.05); }); }, 0.6); },
    elite: function () { snd('bhaElite', function () { tone(700, 0.2, 'sine', 0.03, 1400); }, 0.45, 1, 0.3); },
    blip: function () { snd('bhaBlip', function () { tone(520 + Math.random() * 60, 0.025, 'square', 0.015); }, 0.25, 1, 0.05); },
    crtOn: function () { snd('bhaCrtOn', function () { noise(0.25, 0.04, 6000); tone(60, 0.25, 'sine', 0.05, 15000); }, 0.6); },
    crtOff: function () { snd('bhaCrtOff', function () { tone(9000, 0.3, 'sine', 0.03, 60); }, 0.6); },
    win: function () { snd('bhaWin', function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.25, 'square', 0.035, 0, A && A.currentTime + i * 0.12); }); }, 0.75); },
    ghost: function () { snd('bhaGhost', function () { tone(700, 0.3, 'sine', 0.03, 300); }, 0.5, 0.9 + Math.random() * 0.2, 0.2); },
    possess: function () { snd('bhaPossess', function () { tone(320, 0.25, 'sine', 0.04, 160); tone(640, 0.2, 'triangle', 0.02, 0, A && A.currentTime + 0.05); }, 0.55, 1, 0.2); },
    bag: function () { snd('bhaMoneybag', function () { tone(120, 0.2, 'sawtooth', 0.04); tone(240, 0.15, 'square', 0.03); }, 0.6); },
    bagDig: function () { snd('bhaBagDig', function () { noise(0.4, 0.05, 260); tone(90, 0.3, 'triangle', 0.03, 60); }, 0.5); },   // мешок роет землю (файла нет — шорох из кода)
    bagDodge: function () { snd('bhaBagDodge', function () { tone(980, 0.05, 'triangle', 0.03); }, 0.4, 1, 0.12); },
    heart: function () { snd('bhaHeart', function () { tone(58, 0.09, 'sine', 0.09); tone(46, 0.14, 'sine', 0.05); }, 0.55, 1, 0.3); },
    trans: function () { snd('bhaTrans', function () { noise(0.35, 0.04, 1800); tone(220, 0.25, 'square', 0.025); }, 0.45, 1, 0.3); },
    transIn: function () { snd('bhaTransIn', function () { noise(0.18, 0.03, 2600); tone(520, 0.12, 'triangle', 0.025); }, 0.35, 1, 0.2); },
    chop: function () { snd('bhaTreeChop', function () { noise(0.12, 0.06, 900); tone(140, 0.12, 'square', 0.05); }, 0.5, 0.95 + Math.random() * 0.1, 0.1); },
    sprout: function () { snd('bhaTreeSprout', function () { tone(420, 0.08, 'triangle', 0.03); tone(630, 0.1, 'triangle', 0.025); }, 0.35, 1, 0.2); },
    tree: function () { snd('bhaTreeHit', function () { tone(200, 0.06, 'triangle', 0.04); noise(0.05, 0.03, 500); }, 0.4, 0.9 + Math.random() * 0.2, 0.07); },
    accGet: function () { snd('bhaAccGet', function () { [660, 990, 1320].forEach(function (f, i) { tone(f, 0.1, 'triangle', 0.035, 0, A && A.currentTime + i * 0.06); }); }, 0.6); },
    hop: function () { snd('bhaTurretHop', function () { tone(260, 0.08, 'square', 0.025, 520); }, 0.3, 1, 0.2); },
    chest: function () { snd('bhaChest', function () { tone(392, 0.1, 'square', 0.035); tone(784, 0.2, 'square', 0.035, 0, A && A.currentTime + 0.1); }, 0.6); }
  };
  var musMode = '';
  function music(m) { if (m === musMode) return; musMode = m; if (opts && opts.music) try { var ok = opts.music(m || 'stop'); if (!ok && m === 'menu') opts.music('p1'); else if (!ok && m === 'over') opts.music('pause'); else if (!ok && m === 'win') opts.music('menu'); else if (!ok && m === 'calm') { musMode = ''; } } catch (e) {} }   // menu / over — свои эмбиенты (bhaMenuAmb / bhaOverAmb); пока файлов нет — фаза 1 / тишина
  // спокойная версия трека (тот же такт) — пока открыт диалог, улучшения, магазин или аксессуар; в бою — обратно фаза
  function seenNew(ty) {   // карточка «новый враг» — один раз за всё время, запоминается в сохранении
  var k = /^ghost/.test(ty) ? 'ghost' : ty, m = G.save.seenE || (G.save.seenE = {}); if (k === 'ghost' && G.save.ghostSeen) m.ghost = 1;
  if (m[k]) return false; m[k] = 1; writeSave(); return true; }
function calmWanted() { return !!(G.dlg || G.mode === 'upgrade' || G.mode === 'shop' || G.mode === 'acc'); }
  // единственное место, где выбирается музыка уровня: спокойная — сразу, бой — только если окон нет 0.4 с подряд
  // (магазин -> диалог, старт уровня -> реплика, появление Воука -> реплика больше не «пропёрживают» боевой трек на миг)
  function musicTick(dt) { if (!G.lv || G.paused || G.mode === 'title' || G.mode === 'boot' || G.mode === 'end' || !/^(p[1-4]|calm|menu|)$/.test(musMode)) return;
    var want = calmWanted() ? 'calm' : lvMusic(G.lv); if (want === musMode) { musHold = 0; return; }
    if (want === 'calm') { musHold = 0; music('calm'); return; }
    musHold += dt || 0; if (/^p[1-4]$/.test(musMode) || musHold > 0.4) { musHold = 0; music(want); } }
  var musHold = 0;
  function lvMusic(n) { return n >= 10 ? (G.boss && G.boss.boss === 'voke' ? 'p4' : 'p3') : n >= 5 ? 'p2' : 'p1'; }

  // ---------------------------------------------------------------- спрайты с листа «Бадди Комбат»: масштаб, отражение и окраска кэшируются (в bhslash холст под окраску пересоздавался каждый кадр)
  function artOk() { return !!(ART && artImg && artImg.complete && artImg.naturalWidth); }
  function art2Ok() { return !!(ART2 && art2Img && art2Img.complete && art2Img.naturalWidth); }
  function has2(name) { return !!(ART2 && ART2[name] && art2Ok()); }
  var sprC = {}, sprN = 0;
  function sprite(name, k, flip, col) {   // -> {c, ax, ay} (точка привязки — ноги) или null
    if (!(k > 0)) return null;   // NaN/0 — не рисуем (иначе холст 0×0 роняет кадр)
    k = Math.round(k * 16) / 16 || 0.0625;   // масштаб ступеньками 1/16: плавные «пульсы» и сжатие пуль не плодят новый холст каждый кадр
    var key = name + '|' + k + '|' + (flip ? 1 : 0) + '|' + (col || ''); var o = sprC[key]; if (o !== undefined) return o;
    if (++sprN > 2500) { sprC = {}; sprN = 0; }   // потолок кэша
    var img = art2Img, r = has2(name) ? ART2[name] : null; if (r) k = k / (r[6] || 1); else { img = artImg; r = ART && ART[name]; if (!r || !artOk()) return null; }   // свой кадр уже в игровом размере: k делится на масштаб, под который рисует код
    var w = Math.max(1, Math.round(r[2] * k)), h = Math.max(1, Math.round(r[3] * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'); x.imageSmoothingEnabled = img === artImg && k < 0.95; x.save(); if (flip) { x.translate(w, 0); x.scale(-1, 1); } x.drawImage(img, r[0], r[1], r[2], r[3], 0, 0, w, h); x.restore();
    var solid = col && col.charAt(0) === '!'; if (solid) col = col.slice(1);   // '!цвет' — залить силуэт сплошным цветом (как белая вспышка)
    if (col) { x.globalCompositeOperation = col === '#ffffff' || solid ? 'source-atop' : 'multiply'; x.fillStyle = col; x.fillRect(0, 0, w, h);
      if (col !== '#ffffff' && !solid) { x.globalCompositeOperation = 'destination-in'; x.save(); if (flip) { x.translate(w, 0); x.scale(-1, 1); } x.drawImage(img, r[0], r[1], r[2], r[3], 0, 0, w, h); x.restore(); } x.globalCompositeOperation = 'source-over'; }
    var ax = (r[4] != null ? r[4] : r[2] / 2) * k, ay = (r[5] != null ? r[5] : r[3]) * k; if (flip) ax = w - ax;
    return (sprC[key] = { c: c, ax: ax, ay: ay, w: w, h: h, nm: name, k: k, fl: flip ? 1 : 0, at: img === art2Img });
  }
  function drawSpr(name, x, y, k, flip, col) { var s = sprite(name, k, flip, col); if (!s) return null; bx.drawImage(s.c, Math.round(x - s.ax), Math.round(y - s.ay)); return s; }

  // силуэты врагов, нарисованные кодом: чёрное тело, белая обводка 1 px, цветные глаза; кэш на тип (+ белый вариант под вспышку попадания)
  var shpC = {};
  function shape(type, white) {
    var key = type + (white ? '|w' : ''); if (shpC[key]) return shpC[key];
    var D = EN[type], r = D.r, s = Math.ceil(r * 2 + 8), c = document.createElement('canvas'); c.width = s; c.height = s;
    var x = c.getContext('2d'), m = s / 2, fill = white ? '#ffffff' : '#000000', line = '#ffffff', eye = white ? '#ffffff' : D.eye;
    function path(fn) { x.beginPath(); fn(); x.fillStyle = fill; x.fill(); x.lineWidth = 1.2; x.strokeStyle = line; x.stroke(); }
    function circ(cx, cy, rr) { x.arc(cx, cy, rr, 0, Math.PI * 2); }
    function eyes(dy, gap, sz) { x.fillStyle = eye; x.fillRect(Math.round(m - gap - sz / 2), Math.round(m + dy), sz, sz); x.fillRect(Math.round(m + gap - sz / 2), Math.round(m + dy), sz, sz); }
    var sh = D.shape;
    if (sh === 'gunner') { path(function () { x.rect(m - r * 0.8, m - r * 0.9, r * 1.6, r * 1.8); }); x.fillStyle = line; x.fillRect(m + r * 0.5, m - 1, r * 0.9, 2); eyes(-r * 0.4, r * 0.35, 2); }
    else if (sh === 'pest') { path(function () { x.moveTo(m, m - r); x.lineTo(m + r, m + r * 0.7); x.lineTo(m - r, m + r * 0.7); x.closePath(); }); eyes(0, r * 0.3, 2); }
    else if (sh === 'tank') { path(function () { x.rect(m - r, m - r * 0.75, r * 2, r * 1.5); }); x.strokeStyle = line; x.strokeRect(m - r * 0.55, m - r * 0.35, r * 1.1, r * 0.7); eyes(-r * 0.2, r * 0.3, 3); }
    else if (sh === 'orb') { path(function () { circ(m, m, r); }); x.strokeStyle = line; x.beginPath(); circ(m, m, r * 0.55); x.stroke(); eyes(-1, r * 0.25, 2); }
    else if (sh === 'sentinel') { path(function () { x.moveTo(m, m - r); x.lineTo(m + r, m); x.lineTo(m, m + r); x.lineTo(m - r, m); x.closePath(); }); eyes(-1, r * 0.3, 3); }
    else if (sh === 'splitter') { path(function () { circ(m - r * 0.35, m, r * 0.7); }); path(function () { circ(m + r * 0.35, m, r * 0.7); }); eyes(-1, r * 0.4, 2); }
    else if (sh === 'mirage') { x.globalAlpha = 0.85; path(function () { x.moveTo(m - r, m + r); x.quadraticCurveTo(m - r, m - r * 1.2, m, m - r); x.quadraticCurveTo(m + r, m - r * 1.2, m + r, m + r); x.lineTo(m + r * 0.4, m + r * 0.6); x.lineTo(m, m + r); x.lineTo(m - r * 0.4, m + r * 0.6); x.closePath(); }); x.globalAlpha = 1; eyes(-r * 0.3, r * 0.3, 2); }
    else if (sh === 'slime') { path(function () { x.moveTo(m - r, m + r * 0.7); x.quadraticCurveTo(m - r, m - r, m, m - r); x.quadraticCurveTo(m + r, m - r, m + r, m + r * 0.7); x.closePath(); }); eyes(-r * 0.1, r * 0.35, 2); }
    else if (sh === 'eye') { path(function () { circ(m, m, r); }); x.fillStyle = eye; x.beginPath(); circ(m, m, r * 0.45); x.fill(); x.fillStyle = '#000'; x.fillRect(m - 1, m - 1, 2, 2); }
    else if (sh === 'mortar') { path(function () { x.rect(m - r, m - r * 0.4, r * 2, r * 1.3); }); path(function () { x.rect(m - r * 0.35, m - r, r * 0.7, r * 0.7); }); eyes(r * 0.1, r * 0.45, 2); }
    else if (sh === 'razor') { path(function () { for (var i = 0; i < 8; i++) { var a = i / 8 * Math.PI * 2, rr = i % 2 ? r * 0.45 : r; x[i ? 'lineTo' : 'moveTo'](m + Math.cos(a) * rr, m + Math.sin(a) * rr); } x.closePath(); }); }
    else if (sh === 'brute') { path(function () { x.moveTo(m - r, m + r * 0.8); x.lineTo(m - r * 0.8, m - r * 0.6); x.lineTo(m - r * 0.3, m - r); x.lineTo(m + r * 0.3, m - r); x.lineTo(m + r * 0.8, m - r * 0.6); x.lineTo(m + r, m + r * 0.8); x.closePath(); }); eyes(-r * 0.4, r * 0.3, 3); x.fillStyle = line; x.fillRect(m - r * 0.4, m + r * 0.2, r * 0.8, 1); }
    else if (sh === 'golden') { path(function () { circ(m, m, r); }); x.fillStyle = white ? '#fff' : '#ffd040'; x.fillRect(m - 1, m - r * 0.55, 2, r * 1.1); x.fillRect(m - r * 0.4, m - r * 0.3, r * 0.8, 2); }
    else if (sh === 'giant') { path(function () { x.rect(m - r, m - r, r * 2, r * 2); }); x.strokeStyle = line; x.strokeRect(m - r + 4, m - r + 4, r * 2 - 8, r * 2 - 8); eyes(-r * 0.35, r * 0.4, 4); x.fillStyle = line; x.fillRect(m - r * 0.5, m + r * 0.3, r, 2); }
    else if (sh === 'rattle') { path(function () { x.ellipse(m, m, r, r * 0.7, 0, 0, Math.PI * 2); }); x.strokeStyle = line; for (var i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(m + i * r * 0.35, m - r * 0.7); x.lineTo(m + i * r * 0.45, m - r * 1.05); x.stroke(); } eyes(-1, r * 0.35, 2); }
    else if (sh === 'welder') { path(function () { x.rect(m - r * 0.9, m - r * 0.9, r * 1.8, r * 1.8); }); x.fillStyle = eye; x.fillRect(m - r * 0.6, m - r * 0.25, r * 1.2, 3); }
    else if (sh === 'slag') { path(function () { circ(m, m, r); }); x.strokeStyle = white ? '#fff' : '#ff6a30'; x.beginPath(); x.moveTo(m - r * 0.6, m - r * 0.3); x.lineTo(m, m + r * 0.1); x.lineTo(m + r * 0.5, m - r * 0.4); x.moveTo(m, m + r * 0.1); x.lineTo(m + r * 0.1, m + r * 0.7); x.stroke(); }
    else if (sh === 'lurker') { path(function () { x.moveTo(m, m - r); x.lineTo(m + r * 0.8, m + r); x.lineTo(m - r * 0.8, m + r); x.closePath(); }); eyes(-r * 0.1, r * 0.25, 2); }
    else if (sh === 'coil') { path(function () { circ(m, m, r); }); x.strokeStyle = line; for (var j = 0; j < 3; j++) { x.beginPath(); x.arc(m, m, r * (0.3 + j * 0.2), j, j + 4); x.stroke(); } eyes(-r * 0.35, r * 0.35, 2); }
    else if (sh === 'stalker') { path(function () { for (var q = 0; q < 6; q++) { var a2 = q / 6 * Math.PI * 2 - Math.PI / 2; x[q ? 'lineTo' : 'moveTo'](m + Math.cos(a2) * r, m + Math.sin(a2) * r); } x.closePath(); }); x.strokeStyle = line; x.strokeRect(m - r * 0.35, m - r * 0.35, r * 0.7, r * 0.7); eyes(-r * 0.05, r * 0.15, 2); }
    else if (sh === 'ghost') { x.globalAlpha = 0.8; path(function () { x.moveTo(m - r, m + r); x.lineTo(m - r, m - r * 0.1); x.quadraticCurveTo(m - r, m - r * 1.1, m, m - r * 1.1); x.quadraticCurveTo(m + r, m - r * 1.1, m + r, m - r * 0.1); x.lineTo(m + r, m + r); x.lineTo(m + r * 0.5, m + r * 0.55); x.lineTo(m, m + r); x.lineTo(m - r * 0.5, m + r * 0.55); x.closePath(); }); x.globalAlpha = 1; eyes(-r * 0.3, r * 0.35, 2); }
    else if (sh === 'bag') { path(function () { circ(m + r * 0.25, m + r * 0.1, r * 0.75); }); path(function () { x.rect(m - r * 0.9, m - r * 0.5, r * 0.8, r * 1.3); }); x.fillStyle = white ? '#fff' : '#ffd040'; x.fillRect(m + r * 0.15, m - r * 0.35, 2, r * 0.9); x.fillRect(m - r * 0.05, m - r * 0.05, r * 0.6, 2); x.fillStyle = eye; x.fillRect(m - r * 0.7, m - r * 0.3, 2, 2); x.fillRect(m - r * 0.35, m - r * 0.3, 2, 2); }
    else if (sh === 'decoy') { x.globalAlpha = 0.7; path(function () { circ(m, m, r); }); x.globalAlpha = 1; eyes(-2, r * 0.3, 2); }
    else { path(function () { circ(m, m, r); }); eyes(-1, r * 0.35, 2); }
    return (shpC[key] = c);
  }

  // ---------------------------------------------------------------- игрок, сохранение сборки
  function newPlayer() {
    return { x: W / 2, y: (AY0 + AY1) / 2, hp: 6, maxHp: 6, dmg: 1, fire: 0.42, range: 150, pierce: 0, spd: 150, bsize: 3.5, jumpCd: 0.75, jumpDur: 0.42, magnet: 0,
      vamp: 0, regen: 0, orbit: 0, crit: 0, drone: 0, echo: 0, multi: 0, shatter: 0, dbl: 0, skill: '', skLv: 0, items: {}, syn: {},
      dmgMul: 1, dodge: 0, luck: 0, frost: 0, aura: 0, gbane: 0, rico: 0, boom: 0, ignite: 0, toxic: 0, mines: 0, turret: 0, homing: 0, size: 1,
      chrono: 0, ember: 0, soft: 0, vult: 0, axe: 0, grove: 0, second: 0, bell: 0, prism: 0, venom: 0, storm: 0, buys: 0, bspd: 1, spread: 0, acc: '', debt: 0, curse: 0, rerUn: 0, rerSn: 0, runKills: 0,
      coins: 0, xp: 0, xpNeed: 10, plv: 1, upd: 0 };
  }
  var STAT_KEYS = ['hp', 'maxHp', 'dmg', 'fire', 'range', 'pierce', 'spd', 'bsize', 'jumpCd', 'jumpDur', 'magnet', 'vamp', 'regen', 'orbit', 'crit', 'drone', 'echo', 'multi', 'shatter', 'dbl', 'skill', 'skLv', 'coins', 'xp', 'xpNeed', 'plv', 'upd',
    'dmgMul', 'dodge', 'luck', 'frost', 'aura', 'gbane', 'rico', 'boom', 'ignite', 'toxic', 'mines', 'turret', 'homing', 'size', 'chrono', 'ember', 'soft', 'vult', 'axe', 'grove', 'second', 'bell', 'prism', 'venom', 'storm', 'buys', 'bspd', 'spread', 'acc', 'debt', 'curse', 'rerUn', 'rerSn', 'runKills'];
  function snapP(P) { var o = {}; STAT_KEYS.forEach(function (k) { o[k] = P[k]; }); o.items = JSON.parse(JSON.stringify(P.items || {})); o.syn = JSON.parse(JSON.stringify(P.syn || {})); return o; }
  function restoreP(o) { var P = newPlayer(); STAT_KEYS.forEach(function (k) { if (o[k] !== undefined) P[k] = o[k]; }); P.items = JSON.parse(JSON.stringify(o.items || {})); P.syn = JSON.parse(JSON.stringify(o.syn || {})); return P; }
  function resetRuntime(P) {   // то, что не переживает начало уровня
    P.x = W / 2; P.y = (AY0 + AY1) / 2 + 30; P.inv = 1.2; P.jT = 0; P.jc = 0; P.jy = 0; P.jvx = 0; P.jvy = 0; P.dbUsed = false; P.face = 1; P.walk = 0; P.moving = false;
    P.slowT = 0; P.jamT = 0; P.shootCd = 0.25; P.skCd = 0; P.feverT = 0; P.streak = 0; P.streakT = 0; P.regenT = 0; P.droneA = 0; P.droneCd = 0.6; P.dashT = 0; P.dashVx = 0; P.dashVy = 0;
    P.orbA = 0; P.hurtT = 0; P.lampT = 0; P.sq = 1; P.orbs = []; P.bookOn = null; P.auraT = 0; P.toxT = 0; P.mineT = 0; P.stormT = 1.5; P.chronoT = 0; P.softT = 0; P.bellT = 0; P.frostT = 0; P.spiralT = 0; P.dashEnd = ''; P.tmpDmgT = 0; P.tmpFireT = 0;
  }
  function loadSave() { try { var s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s && typeof s === 'object') { delete s.lv; delete s.snap; delete s.bag; return s; } return {}; } catch (e) { return {}; } }   // старые поля «продолжить» выкидываем
  function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.save)); } catch (e) {} }

  // ---------------------------------------------------------------- уровень: старт, перезапуск, чекпоинты
  function newRun(bank) { var mbl = [2, 3, 4, 6, 7, 8, 9]; G.mbag = { lv: mbl[(Math.random() * mbl.length) | 0], t: rnd(14, 40), done: false }; G.P = newPlayer(); G.P.coins = bank || 0; G.bag = null; G.bank = 0; G.save.bank = 0; startLevel(1); if (bank) msg(_L('ЗАПАС С ПРОШЛОГО ЗАБЕГА: $') + bank, 2.4); }
  function startLevel(n, keepSnap) {
    var L = LV[n]; G.lv = n; G.L = L;
    if (!keepSnap) G.snap = snapP(G.P);   // снимок — только для повтора уровня внутри забега; в сохранение забег не пишется (один забег — с нуля)
    G.P = restoreP(G.snap); resetRuntime(G.P);
    G.en = []; G.sh = []; G.eb = []; G.drops = []; G.fx = []; G.nums = []; G.portals = []; G.lasers = []; G.marks = []; G.pools = []; G.mines = []; G.tur = null; G.hordeT = 16; G.chests = []; G.trees = []; G.treeT = rnd(12, 22); G.ghostT = rnd(9, 15); G.accCd = 6; G.chestCd = 4; G.ghostIntro = false;
    G.kills = 0; G.spawned = 0; G.goalT = 0; G.spawnT = 1.4; G.playT = 0; G.boss = null; G.clearT = 0; G.introQ = (L.intro || []).slice(); G.introT = 3.2; G.table = null;
    G.vents = (L.vents || []).map(function (v, i) { return { x: v[0], y: v[1], st: 'idle', t: 2.5 + i * 1.3, hit: false }; });
    G.bg = null; G.uid = 1; G.shake = 0; G.flash = 0; G.glitch = 0; G.msg = ''; G.msgT = 0; G.darkFlash = 0;
    trans('diag'); G.mode = 'lvIntro'; G.mt = 0; G.deadVis = false;
    if (!/^(p[1-4]|calm)$/.test(musMode)) music('');   // музыку уровня включит musicTick (с задержкой — без вспышки боя перед репликой)
  }
  function restartLevel() {
    if (G.lv < 10) { newRun(G.bank || 0); return; }   // смерть до финала — забег с первого уровня, как в жанре; финал — с начала боя с Бадди
    if (false && G.vokeSnap) { G.P = restoreP(G.vokeSnap); resetRuntime(G.P); G.en = []; G.sh = []; G.eb = []; G.drops = []; G.fx = []; G.nums = []; G.portals = []; G.lasers = []; G.marks = []; G.pools = [];
      G.P.hp = G.P.maxHp; spawnVoke(true); G.mode = 'play'; G.mt = 0; return; }
    startLevel(G.lv, true); G.mode = 'play'; G.mt = 0;
    if (G.L.goal === 'mini') spawnMini(); else if (G.L.goal === 'boss') spawnBuddy();
  }
  function beginPlay() {
    G.mode = 'play'; G.mt = 0;
    if (G.L.goal === 'mini') spawnMini(); else if (G.L.goal === 'boss') spawnBuddy();
  }

  // ---------------------------------------------------------------- геометрия поля: колонны, стены
  function inObst(x, y, pad) { var O = G.L.obst; for (var i = 0; i < O.length; i++) { var o = O[i]; if (x > o[0] - pad && x < o[0] + o[2] + pad && y > o[1] - pad && y < o[1] + o[3] + pad) return o; } return null; }
  function sepTick(E, dt) {   // мягкое расталкивание: враги не стоят друг в друге (иначе куча силуэтов выглядит как кривые тени)
    var k = Math.min(1, dt * 20), n = Math.min(E.length, 120);
    for (var i = 0; i < n; i++) { var a = E[i]; if (a.dead || a.boss || a.sp > 0 || /^ghost/.test(a.type) || a.kbT > 0) continue;
      for (var j = i + 1; j < n; j++) { var b = E[j]; if (b.dead || b.boss || b.sp > 0 || /^ghost/.test(b.type) || b.kbT > 0) continue;
        var dx = b.x - a.x, dy = b.y - a.y, R = (Math.max(a.r, (a.sw || 0) * 0.42) + Math.max(b.r, (b.sw || 0) * 0.42)) * 0.85;   /* по ширине спрайта, а не только хитбокса */ if (dx > R || dx < -R || dy > R || dy < -R) continue;
        var d = Math.sqrt(dx * dx + dy * dy); if (d >= R) continue; if (d < 0.01) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d = Math.sqrt(dx * dx + dy * dy); }
        var m = (R - d) * 0.5 * k / d; a.x -= dx * m; a.y -= dy * m; b.x += dx * m; b.y += dy * m; } } }
  function pushOut(e, r) {   // круг r против колонн и стен
    var O = G.L.obst;
    for (var i = 0; i < O.length; i++) { var o = O[i], cx = clamp(e.x, o[0], o[0] + o[2]), cy = clamp(e.y, o[1], o[1] + o[3]), dx = e.x - cx, dy = e.y - cy, d2 = dx * dx + dy * dy;
      if (d2 < r * r) { if (d2 > 0.0001) { var d = Math.sqrt(d2); e.x = cx + dx / d * r; e.y = cy + dy / d * r; }
        else { var l = e.x - o[0], rr = o[0] + o[2] - e.x, t = e.y - o[1], b = o[1] + o[3] - e.y, mn = Math.min(l, rr, t, b); if (mn === l) e.x = o[0] - r; else if (mn === rr) e.x = o[0] + o[2] + r; else if (mn === t) e.y = o[1] - r; else e.y = o[1] + o[3] + r; } } }
    e.x = clamp(e.x, AX0 + r, AX1 - r); e.y = clamp(e.y, AY0 + r, AY1 - r);
  }
  function freeSpot(minD) {   // точка портала: у края или в глубине, не в колонне и не ближе minD к Глебу
    var P = G.P;
    for (var tries = 0; tries < 40; tries++) {
      var x, y, s = (Math.random() * 5) | 0;
      if (s === 0) { x = rnd(AX0 + 24, AX1 - 24); y = AY0 + 22; } else if (s === 1) { x = rnd(AX0 + 24, AX1 - 24); y = AY1 - 22; }
      else if (s === 2) { x = AX0 + 22; y = rnd(AY0 + 24, AY1 - 24); } else if (s === 3) { x = AX1 - 22; y = rnd(AY0 + 24, AY1 - 24); }
      else { x = rnd(AX0 + 60, AX1 - 60); y = rnd(AY0 + 50, AY1 - 50); }
      if (inObst(x, y, 18)) continue; if (dist(x, y, P.x, P.y) < (minD || 130)) continue; return { x: x, y: y };
    }
    return { x: P.x < W / 2 ? AX1 - 30 : AX0 + 30, y: P.y < (AY0 + AY1) / 2 ? AY1 - 30 : AY0 + 30 };
  }

  // ---------------------------------------------------------------- враги
  function makeEnemy(type, x, y, opt) {
    var D = EN[type], n = G.lv || 1, mul = type === 'minion' || type === 'decoy' ? 1 + (n - 1) * 0.1 : lvMul(n);
    var e = { id: G.uid++, type: type, x: x, y: y, hp: Math.max(1, Math.round(D.hp * mul)), r: D.r, spd: D.spd * lvSpd(n) * rnd(0.92, 1.08) * (1 + 0.08 * ((G.P && G.P.curse) || 0)), t: 0, wob: Math.random() * 10,
      fl: 0, sp: 0.45, shotT: rnd(0.4, 1.4), sT: rnd(1.2, 2.6), frz: 0, kbx: 0, kby: 0, kbT: 0, face: 1, count: true, elite: '' };
    var sn = 'e_' + (type === 'minion' ? 'grunt' : type) + '0';
    if (has2(sn) && !(opt && opt.r)) { var a2 = ART2[sn], sw = a2[2] / (a2[6] || 1), sh = a2[3] / (a2[6] || 1); e.r = Math.max(D.r, Math.round(Math.min(sw, sh * 0.85) * 0.4)); e.sh = sh; e.sw = sw; }   // хитбокс по размеру спрайта: титанов видно — по ним и попадаешь
    if (type === 'ghostY' || type === 'ghostR' || type === 'moneybag') e.count = false;
    if (opt) for (var k in opt) e[k] = opt[k];
    if (e.sh && !e.boss) e.hy = Math.max(0, e.sh / 2 - e.r * 1.05);
    e.max = e.hp; return e;
  }
  function addEnemy(e) { G.en.push(e); return e; }
  function fitBoss(e, sn) { if (!has2(sn)) return; var a2 = ART2[sn], sw = a2[2] / (a2[6] || 1), sh = a2[3] / (a2[6] || 1); e.r = Math.round(Math.min(sw, sh) * 0.42); e.sw = sw; e.sh = sh; e.hy = Math.max(0, sh / 2 - e.r - 4); }
  function makeElite(e) {   // элита (makeElite первой части): лишь немного сильнее, но с аурой и своим приёмом; только после 5-го уровня
    if (e.type === 'ghostY' || e.type === 'ghostR' || e.type === 'moneybag' || e.type === 'golden') return;
    var r = Math.random(), k = r < 0.26 ? 'medic' : r < 0.48 ? 'aegis' : r < 0.7 ? 'fireburst' : r < 0.9 ? 'overclock' : 'executioner';
    e.elite = k; e.hp = e.max = Math.ceil(e.max * (k === 'executioner' ? 0.85 : 1.25)); if (k === 'aegis') { e.shield = Math.ceil(e.max * 0.4); e.shieldMax = e.shield; } e.healT = 3; e.ocT = 0; e.coinB = 3; S.elite();
  }
  function spawnPortal(type, elite, at) { var p = at || freeSpot(130); G.portals.push({ x: p.x, y: p.y, t: 0.9, type: type, elite: !!elite }); S.portal(); }
  function director(dt) {
    var L = G.L; if (L.goal === 'boss') return;
    G.spawnT -= dt; G.introT -= dt;
    var alive = 0; for (var i = 0; i < G.en.length; i++) if (G.en[i].count) alive++;
    alive += G.portals.length;
    if (G.introQ.length && G.introT <= 0 && !G.table && (L.goal !== 'mini' || !G.boss || G.boss.dead)) {   // новый враг: табличка и гарантированное появление
      var ty = G.introQ.shift(); if (seenNew(ty)) { G.table = { type: ty, t: 2.6 }; S.intro(); } spawnPortal(ty, false); G.spawned++; G.introT = 5.5; return;
    }
    if (G.lv >= 2 && L.goal !== 'mini') { G.hordeT -= dt; if (G.hordeT <= 0) { G.hordeT = rnd(17, 23) - G.lv * 0.6; var side = (Math.random() * 4) | 0, cnt = 3 + G.lv;   // орда (как волны Brotato): пачка с одной стороны
        for (var h = 0; h < cnt; h++) { var hx = side === 0 ? AX0 + 24 : side === 1 ? AX1 - 24 : rnd(AX0 + 30, AX1 - 30), hy2 = side === 2 ? AY0 + 22 : side === 3 ? AY1 - 22 : rnd(AY0 + 30, AY1 - 30); if (inObst(hx, hy2, 14)) continue; spawnPortal(pickW(L.pool), L.elite && Math.random() < L.elite * 0.5, { x: hx, y: hy2 }); G.spawned++; } msg(_L('ОРДА!'), 1.1); S.horde(); } }
    var need = L.goal === 'kill' ? L.n - G.kills : 999; if (L.goal === 'kill' && G.spawned >= L.n + 4) return;
    if (G.spawnT > 0 || alive >= L.cap || need <= alive) return;
    var ramp = L.goal === 'survive' ? 1 - Math.min(0.35, G.goalT / L.t * 0.35) : 1;
    G.spawnT = L.every * ramp * rnd(0.8, 1.2);
    var burst = Math.random() < Math.min(0.45, 0.1 + G.lv * 0.035) ? 2 : 1;
    for (var b = 0; b < burst; b++) { var t2 = pickW(L.pool); spawnPortal(t2, L.elite && Math.random() < L.elite && t2 !== 'golden'); G.spawned++; }
  }
  function bossPortal(e, col) { G.portals.push({ x: e.x, y: e.y + e.r, t: e.sp, t0: e.sp, vis: 1, sc: 2.4, col: col }); S.portal(); }   // боссы тоже выходят из портала, как все
  function portalsTick(dt) {
    for (var i = G.portals.length - 1; i >= 0; i--) { var p = G.portals[i]; p.t -= dt;
      if (p.vis) { if (p.t <= 0) { ring(p.x, p.y - 20, 46, p.col || '#ffffff', 0.45); burst(p.x, p.y - 20, 16, p.col || '#ffffff'); G.shake = Math.max(G.shake, 0.25); rm(G.portals, i); } continue; }   // портал босса: только картинка, босс уже стоит в нём
      if (p.t <= 0) { var e = addEnemy(makeEnemy(p.type, p.x, p.y)); if (p.elite) makeElite(e); if (p.type === 'sentinel') e.awake = false; rm(G.portals, i); } }
  }

  // урон по врагу (крит, щит эгиды, эхо), смерть, добыча
  function hitEnemy(e, d, fromX, fromY, noEcho) {
    if (e.dead || e.sp > 0.2) return false;
    if (e.guard > 0 || e.dgI > 0) return false;
    if (e.type === 'moneybag' && !e.dig && (e.mbCd || 0) <= 0 && Math.random() < 0.35) { bagDodge(e, fromX != null ? fromX : G.P.x, fromY != null ? fromY : G.P.y); return false; }
    var P0 = G.P, crit = P0.crit && Math.random() < Math.min(0.45, 0.07 * P0.crit); if (crit) d *= 2;
    if (P0.gbane && (e.r > 14 || e.boss)) d *= 1 + 0.35 * P0.gbane;
    if (e.shield > 0) { var a = Math.min(e.shield, d); e.shield -= a; d -= a; if (e.shield <= 0) S.sbreak(); }
    e.hp -= d; e.fl = 0.09; addNum(e.x, e.y - e.r, d, crit);
    if (!noEcho && G.P.echo && d > 0) { e.echoT = 0.35; e.echoD = crit && P0.syn[_L('РЕЗОНАНС')] ? d : Math.max(0.5, d * 0.35 * G.P.echo); }
    if (fromX != null && !e.boss) { var a2 = angTo(fromX, fromY, e.x, e.y), kb = e.r > 14 ? 30 : 70; e.kbx = Math.cos(a2) * kb; e.kby = Math.sin(a2) * kb; e.kbT = 0.08; }
    if (e.boss) S.bossHurt(); else S.hit();
    if (e.hp <= 0) killEnemy(e); return true;
  }
  function killEnemy(e) {
    if (e.dead) return; e.dead = true; var D = EN[e.type], P = G.P;
    burst(e.x, e.y, e.r > 14 ? 16 : 9, e.elite ? ELITE[e.elite].col : '#ffffff'); anim('fx_burst', 3, e.x, e.y, 0.24, Math.max(0.6, e.r / 11)); S.kill(); G.shake = Math.max(G.shake, e.r > 14 ? 0.12 : 0.05);
    if (e.count) { G.kills++; P.runKills++; P.streak++; P.streakT = 2.4; if (P.streak >= 15 && P.feverT <= 0 && !(P.feverCd > 0)) { P.feverT = 5.5; P.feverCd = 10; msg(_L('ЯРОСТЬ!'), 1.2); S.fever(); } }   // комбо первой части: серия убийств без паузы > 2.4 с; 15 подряд — ярость
    var coins = G.lv === 10 ? 0 : (D.coin || 0) + (e.coinB || 0); if (coins && P.luck) coins += Math.floor(P.luck) + (Math.random() < P.luck % 1 ? 1 : 0); for (var i = 0; i < coins; i++) drop('c', e.x, e.y, 1);
    if (P.boom && !e.boss && Math.random() < Math.min(0.6, 0.15 * P.boom)) explode(e.x, e.y, 42, 2 + P.dmg * P.dmgMul, P.syn[_L('ПОЖАРИЩЕ')]);
    var xp = Math.round(D.xp * (1 + (G.lv - 1) * 0.12) * (1 + Math.min(0.4, P.streak * 0.025)) * (P.feverT > 0 ? 1.15 : 1)); if (xp > 0) drop('x', e.x, e.y, xp);   // комбо до +40% опыта, ярость +15%
    if (G.lv >= 2 && G.lv < 10 && !e.boss && e.type !== 'decoy' && e.type !== 'minion') {
      if (G.chestCd <= 0 && Math.random() < (e.r > 14 || e.elite ? 0.03 : 0.007) + Math.min(0.012, P.streak * 0.0008)) { G.chests.push({ x: clamp(e.x, AX0 + 16, AX1 - 16), y: clamp(e.y, AY0 + 16, AY1 - 16), t: 0 }); G.chestCd = 8; }
      if (G.accCd <= 0 && Math.random() < 0.022 * (1 + P.luck * 0.15)) { var ids = ACC.filter(function (q) { return q.id !== P.acc; }); drop('a', e.x, e.y, ids[(Math.random() * ids.length) | 0].id); G.accCd = 14; } }
    if (e.ghost) { var gh = addEnemy(makeEnemy(e.ghost === 'Y' ? 'ghostY' : 'ghostR', e.x, e.y - 6)); gh.sp = 0; gh.fleeT = 1.2; S.ghost(); }   // призрак вылетает из убитого носителя и ищет нового
    if (e.type === 'moneybag') { var mc = 14 + G.lv * 2 + ((Math.random() * 9) | 0); for (var mi = 0; mi < mc; mi++) drop('c', e.x, e.y, 1); msg(_L('МЕШОК ВЫПОТРОШЕН! +$') + mc, 1.8); G.shake = Math.max(G.shake, 0.2); }
    if (P.vult && P.hp < P.maxHp && Math.random() < 0.03 * P.vult) drop('h', e.x, e.y, 1);   // сердца с врагов — только со «Стервятником»; без него лечат деревья, клык и магазин
    var vm = (P.syn[_L('КРОВОТОК')] ? 2 : 1) * (P.syn[_L('КРОВАВЫЕ ДЕНЬГИ')] ? 2 : 1);
    if (P.vamp && P.hp < P.maxHp && Math.random() < Math.min(0.3, 0.04 * P.vamp * vm)) { P.hp = Math.min(P.maxHp, P.hp + 1); addNum(P.x, P.y - 20, '+', false, '#65ff9a'); }
    if (e.type === 'splitter' && !e.small) { S.split(); for (var s = -1; s <= 1; s += 2) { var c = addEnemy(makeEnemy('splitter', e.x + s * 6, e.y, { small: true, r: 8, count: false })); c.hp = c.max = Math.max(1, Math.ceil(e.max * 0.35)); c.sp = 0; c.kbx = s * 120; c.kbT = 0.15; } }
    if (e.type === 'giant') { S.split(); for (var g = 0; g < 3; g++) { var a = g / 3 * Math.PI * 2, m = addEnemy(makeEnemy('grunt', e.x + Math.cos(a) * 10, e.y + Math.sin(a) * 10, { count: false })); m.sp = 0; m.kbx = Math.cos(a) * 140; m.kby = Math.sin(a) * 140; m.kbT = 0.15; } }
    if (e.elite === 'fireburst' || e.type === 'slag') anim('fx_boom', 4, e.x, e.y, 0.4, 1.3);
    if (e.elite === 'fireburst') { S.boom(); radial(e.x, e.y, 8, 120, 0, false); }
    if (G.lv >= TUNE.deathShot && !e.boss && e.count && Math.random() < TUNE.deathP) radial(e.x, e.y, 4, 80, 0, false, Math.random());   // поздние уровни: труп плюётся
    if (e.boss) bossDown(e);
  }
  function drop(k, x, y, v) { var a = Math.random() * Math.PI * 2, s = rnd(30, 110); G.drops.push({ k: k, x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, v: v }); }
  function addNum(x, y, v, crit, col) { if (G.nums.length > 40) G.nums.shift(); G.nums.push({ x: x + rnd(-5, 5), y: y, v: typeof v === 'number' ? (Math.round(v * 10) / 10) + '' : v, t: crit ? 0.6 : 0.42, crit: !!crit, col: col || (crit ? '#ffd040' : '#ffffff') }); }
  function burst(x, y, n, col) { for (var i = 0; i < n; i++) { var a = Math.random() * Math.PI * 2, s = rnd(40, 160); if (G.fx.length < 260) G.fx.push({ k: 'pt', x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: rnd(0.2, 0.45), col: col }); } }
  function anim(nm, n, x, y, dur, k) { if (has2(nm + '0') && G.fx.length < 260) G.fx.push({ k: 'anim', nm: nm, n: n, x: x, y: y, t: dur, max: dur, s: k || 1 }); }
  function ring(x, y, r, col, t) { if (G.fx.length < 300) G.fx.push({ k: 'ring', x: x, y: y, r: r, t: t || 0.35, max: t || 0.35, col: col || '#ffffff' }); }
  function msg(s, t) { G.msg = s; G.msgT = G.msgT0 = t || 1.2; }

  // вражеские пули: col 0 белая, 1 красная (Воук), 2 золото; knife — летит ножом (поворот по скорости)
  // ---------------------------------------------------------------- рост врагов по уровням (ручки баланса — в TUNE)
  var TUNE = { miniT: 1.1, ebDmgLv: 10, contact2Lv: 9, hpA: 0.4, hpB: 0.52, xpA: 8, xpQ: 0.35, clearHeal: 0, bossT: 1.7, contactLv: 5, ebSpd: 0.035, lunge: 3, gunFan: 4, gunFan3: 8, seerFan: 6, mortarSplit: 7, deathShot: 9, deathP: 0.22 };   // подобрано прогонами бота: ~50% побед за забег
  function ebMul() { return G.lv >= 10 ? 1.12 : 1 + TUNE.ebSpd * ((G.lv || 1) - 1); }
  function ebullet(x, y, vx, vy, r, col, o) { if (G.eb.length > 520) return null; var em = ebMul(), b = { x: x, y: y, vx: vx * em, vy: vy * em, r: r || 4, col: col || 0, life: 6, home: 0, acc: 0, delay: 0, knife: false, grow: 0 }; if (o) for (var k in o) b[k] = o[k]; G.eb.push(b); return b; }
  function radial(x, y, n, spd, col, home, off, r) { for (var i = 0; i < n; i++) { var a = (off || 0) + i / n * Math.PI * 2; ebullet(x, y, Math.cos(a) * spd, Math.sin(a) * spd, r || 4, col, home ? { home: 1.6, life: 3.2 } : null); } }
  function aimed(x, y, n, spread, spd, col, o, tx, ty) { var base = angTo(x, y, tx != null ? tx : G.P.x, ty != null ? ty : G.P.y); for (var i = 0; i < n; i++) { var a = base + (i - (n - 1) / 2) * spread; ebullet(x, y, Math.cos(a) * spd, Math.sin(a) * spd, 4, col, o); } S.eshot(); }

  function enemiesTick(dt) {
    var P = G.P, E = G.en, i, j;
    sepTick(E, dt);
    for (i = E.length - 1; i >= 0; i--) {
      var e = E[i]; if (e.dead) { rm(E, i); continue; }
      e.t += dt; if (e.fl > 0) e.fl -= dt; if (e.sp > 0) { e.sp -= dt; continue; }
      if (e.echoT > 0) { e.echoT -= dt; if (e.echoT <= 0) { hitEnemy(e, e.echoD, null, null, true); ring(e.x, e.y, e.r + 4, '#50e8ff', 0.2); if (e.dead) continue; } }
      if (e.elite) eliteTick(e, dt);
      dotTick(e, dt); if (e.dead) continue;
      if (e.boss) { bossTick(e, dt); continue; }
      if (e.frz > 0) { e.frz -= dt; continue; }
      if (e.kbT > 0) { e.kbT -= dt; e.x += e.kbx * dt; e.y += e.kby * dt; pushOut(e, e.r); continue; }
      if (e.dig) { if (e.dgI > 0) e.dgI -= dt; bagDigTick(e, dt); continue; }   // мешок в земле: не бегает и не толкается
      if (e.dg) { if (e.dgI > 0) e.dgI -= dt; if (e.dgCd > 0) e.dgCd -= dt; dodgeStep(e, dt); continue; }   // уклон одержимого жёлтым — рывок, без шагов ИИ
      var dx = P.x - e.x, dy = P.y - e.y, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len, sp = e.spd * (e.elite === 'overclock' && e.hp < e.max * 0.7 ? 1.35 : 1) * (e.slowT > 0 ? 0.55 : 1) * (e.ghost === 'Y' ? 1.45 : 1), mx = 0, my = 0;
      if (e.dgI > 0) e.dgI -= dt; if (e.dgCd > 0) e.dgCd -= dt; if (e.mbCd > 0) e.mbCd -= dt;
      if (e.ghost) possessTick(e, dt);
      e.face = dx < 0 ? -1 : 1;
      switch (e.type) {
        case 'orbiter': e.ang = (e.ang == null ? angTo(P.x, P.y, e.x, e.y) : e.ang) + dt * 1.9; var orr = 90 + Math.sin(G.playT * 1.5 + e.wob) * 20, tx = P.x + Math.cos(e.ang) * orr, ty = P.y + Math.sin(e.ang) * orr, ol = dist(e.x, e.y, tx, ty) || 1; mx = (tx - e.x) / ol * sp; my = (ty - e.y) / ol * sp; break;
        case 'gunner':
          if (len > 140) { mx = ux * sp; my = uy * sp; } else if (len < 90) { mx = -ux * sp * 0.65; my = -uy * sp * 0.65; } else { e.ang = (e.ang || 0) + dt * 1.4; mx = Math.cos(e.ang) * sp * 0.35; my = Math.sin(e.ang) * sp * 0.35; }
          e.shotT -= dt; if (e.shotT <= 0 && len < 320) { e.shotT = rnd(0.9, 1.2) / (1 + G.lv * 0.05); var ga = Math.atan2(dy, dx) + rnd(-0.06, 0.06), gn = G.lv >= TUNE.gunFan3 ? 3 : G.lv >= TUNE.gunFan ? 2 : 1; for (var gi = 0; gi < gn; gi++) { var gq = ga + (gi - (gn - 1) / 2) * 0.2; ebullet(e.x + Math.cos(gq) * 10, e.y + Math.sin(gq) * 10, Math.cos(gq) * 190, Math.sin(gq) * 190, 3.5, 0); } S.eshot(); } break;
        case 'seer':
          if (len < 140) { mx = -ux * sp * 0.7; my = -uy * sp * 0.7; } else if (len > 200) { mx = ux * sp * 0.5; my = uy * sp * 0.5; }
          e.shotT -= dt; if (e.shotT <= 0) { e.shotT = rnd(1.5, 2) / (1 + G.lv * 0.05); var sa0 = Math.atan2(uy, ux), sn = G.lv >= TUNE.seerFan ? 3 : 1; for (var si = 0; si < sn; si++) { var sq = sa0 + (si - (sn - 1) / 2) * 0.25; ebullet(e.x, e.y, Math.cos(sq) * 165, Math.sin(sq) * 165, 4.5, 0); } S.eshot(); } break;
        case 'mortar':
          mx = ux * sp * 0.4; my = uy * sp * 0.4; e.shotT -= dt; if (e.shotT <= 0) { e.shotT = rnd(2, 2.6); ebullet(e.x, e.y, ux * 95, uy * 95, 8, 0, G.lv >= TUNE.mortarSplit ? { life: 1.6, split: 5 } : { life: 4 }); S.eshot(); } break;
        case 'mirage':
          e.sT -= dt; if (e.sT <= 0 && len > 110) { var ba = Math.random() * Math.PI * 2, bd = rnd(60, 100); ring(e.x, e.y, 14, '#c890ff', 0.3); e.x = P.x + Math.cos(ba) * bd; e.y = P.y + Math.sin(ba) * bd; pushOut(e, e.r); e.sp = 0.35; e.sT = rnd(1.7, 3); ring(e.x, e.y, 16, '#c890ff', 0.3); }
          else { mx = ux * sp * 0.55; my = uy * sp * 0.55; } break;
        case 'sentinel':
          if (!e.awake) { if (len < 130 || e.hp < e.max) { e.awake = true; ring(e.x, e.y, 26, '#ff3040', 0.35); S.warn(); } } else { mx = ux * sp; my = uy * sp; } break;
        case 'pest': e.zz = (e.zz || e.wob) + dt * 5; var wv = Math.sin(e.zz) * 28; mx = ux * Math.min(sp, 52) - uy * wv; my = uy * Math.min(sp, 52) + ux * wv; break;
        case 'clinger': if (e.slideT > 0) { e.slideT -= dt; mx = e.svx; my = e.svy; e.svx *= Math.pow(0.1, dt); e.svy *= Math.pow(0.1, dt); if (Math.random() < 0.5) G.pools.push({ x: e.x, y: e.y + 3, t: 1.2, r: rnd(4, 8), k: 'slime' }); }
          else { var wc = Math.sin(G.playT * 2 + e.wob) * 0.45, ac = Math.atan2(dy, dx) + wc; mx = Math.cos(ac) * sp; my = Math.sin(ac) * sp; } break;
        case 'golden': if (len < 150) { mx = -ux * sp; my = -uy * sp; } else { e.ang = (e.ang || e.wob) + dt; mx = Math.cos(e.ang) * sp * 0.4; my = Math.sin(e.ang) * sp * 0.4; } e.life = (e.life || 0) + dt; if (e.life > 14) { e.dead = true; e.count = false; burst(e.x, e.y, 6, '#ffd040'); } break;
        case 'rattle':
          if (e.chT > 0) { e.chT -= dt; if (e.chT <= 0) { e.rushT = 0.42; e.ra = Math.atan2(dy, dx); } }
          else if (e.rushT > 0) { e.rushT -= dt; mx = Math.cos(e.ra) * 250; my = Math.sin(e.ra) * 250; }
          else { e.sT -= dt; mx = ux * sp; my = uy * sp; if (e.sT <= 0 && len < 240) { e.sT = 3.4; e.chT = 0.55; S.warn(); } } break;
        case 'welder':
          if (e.anT > 0) { e.anT -= dt; if (e.anT <= 0) aimed(e.x, e.y, 3, 0.22, 220, 0); }
          else { mx = ux * sp; my = uy * sp; e.sT -= dt; if (e.sT <= 0) { e.sT = 2.9; e.anT = 0.55; } } break;
        case 'slag':
          mx = ux * sp; my = uy * sp; if (e.blT > 0) { e.blT -= dt; mx *= 0.2; my *= 0.2; if (e.blT <= 0) { S.boom(); burst(e.x, e.y, 12, '#ff6a30'); G.pools.push({ x: e.x, y: e.y, t: 1.2, r: 30, k: 'slag', hit: false });
              if (dist(P.x, P.y, e.x, e.y) < 30 + 8 && !(P.jT > 0)) hurt(1); } }
          else { e.sT -= dt; if (e.sT <= 0 && len < 200) { e.sT = 4.4; e.blT = 0.7; S.warn(); } } break;
        case 'lurker':
          e.sT -= dt; if (e.sT <= 0) { e.sT = 4.8; e.lkT = 0.9; } if (e.lkT > 0) e.lkT -= dt; mx = ux * sp * (e.lkT > 0.3 ? 1.35 : 1); my = uy * sp * (e.lkT > 0.3 ? 1.35 : 1); break;
        case 'coil':
          var ax2 = mouse.x - P.x, ay2 = mouse.y - P.y, al = Math.sqrt(ax2 * ax2 + ay2 * ay2) || 1, watched = len < 280 && ((-dx) * ax2 + (-dy) * ay2) / (len * al) > 0.45;
          e.watched = watched; if (watched) { e.cT = 0; break; }
          e.sT -= dt; if (e.sT <= 0) { e.sT = rnd(0.9, 1.4); e.cT = 0.4; e.ca = Math.atan2(dy, dx); } if (e.cT > 0) { e.cT -= dt; mx = Math.cos(e.ca) * 180; my = Math.sin(e.ca) * 180; } break;
        case 'stalker':
          mx = ux * sp; my = uy * sp; e.sT -= dt; if (e.sT <= 0) { e.sT = 3.8; var sa = Math.random() * Math.PI * 2, sd = rnd(110, 190); ring(e.x, e.y, 14, '#c890ff', 0.3); e.x = P.x + Math.cos(sa) * sd; e.y = P.y + Math.sin(sa) * sd; pushOut(e, e.r); e.sp = 0.25; e.echoJ = Math.random() < 0.4 ? 0.5 : 0; }
          if (e.echoJ > 0) { e.echoJ -= dt; if (e.echoJ <= 0) { var sa2 = Math.random() * Math.PI * 2; e.x = P.x + Math.cos(sa2) * 120; e.y = P.y + Math.sin(sa2) * 120; pushOut(e, e.r); e.sp = 0.25; } } break;
        case 'decoy': mx = ux * sp; my = uy * sp; break;
        case 'ghostY': case 'ghostR': var gm = ghostMove(e, dt, dx, dy, len, sp); mx = gm[0]; my = gm[1]; break;
        case 'moneybag': var bm = bagMove(e, dt, dx, dy, len, sp); mx = bm[0]; my = bm[1]; break;
        default: mx = ux * sp; my = uy * sp;
          if (G.lv >= TUNE.lunge && (e.type === 'grunt' || e.type === 'swift' || e.type === 'brute' || e.type === 'tank')) {   // с 3-го уровня мелочь делает выпад (короткий замах — видно)
            if (e.luT > 0) { e.luT -= dt; mx = e.lux; my = e.luy; } else if (e.lwT > 0) { e.lwT -= dt; mx *= 0.15; my *= 0.15; if (e.lwT <= 0) { e.luT = 0.28; e.lux = ux * sp * 3.2; e.luy = uy * sp * 3.2; } }
            else { e.luCd = (e.luCd == null ? rnd(1, 4) : e.luCd) - dt; if (e.luCd <= 0 && len < 130) { e.luCd = rnd(3, 5) - G.lv * 0.15; e.lwT = 0.35; } } }
      }
      if (P.lampT > 0 && e.frz <= 0) { /* фонарь глушит — см. useSkill */ }
      e.x += mx * dt; e.y += my * dt;
      // расталкиваемся, чтобы толпа не слипалась в одну точку
      if (e.type === 'ghostY' || e.type === 'ghostR') { e.x = clamp(e.x, AX0 + 6, AX1 - 6); e.y = clamp(e.y, AY0 + 6, AY1 - 6); if (e.dead) continue; } else
      for (j = 0; j < E.length; j++) { var o = E[j]; if (o === e || o.boss || o.sp > 0) continue; var ddx = e.x - o.x, ddy = e.y - o.y, rr = e.r + o.r - 2, d2 = ddx * ddx + ddy * ddy; if (d2 < rr * rr && d2 > 0.01) { var dd = Math.sqrt(d2), pu = (rr - dd) * 0.5; e.x += ddx / dd * pu; e.y += ddy / dd * pu; } }
      if (e.dead) continue; if (e.type !== 'ghostY' && e.type !== 'ghostR') pushOut(e, e.r);
      // касание
      var hitR = e.r + 7 * (P.size || 1);   // размер Глеба — это и его хитбокс
      if (len < hitR + 2) {
        if (e.type === 'pest') { if (!(P.jT > 0) && (e.jamCd || 0) <= 0) { e.jamCd = 0.6; P.jamT = 1.4; msg(_L('ОРУЖИЕ ЗАКЛИНИЛО!'), 0.9); S.jam(); e.kbx = -ux * 160; e.kby = -uy * 160; e.kbT = 0.18; } }
        else if (e.type === 'clinger') { if (!(P.jT > 0) && !(e.slideT > 0) && (e.popCd || 0) <= 0) { e.popCd = 2.6; P.slowT = 4; msg(_L('СЛИЗЬ! ЗАМЕДЛЕНИЕ'), 1); S.slime(); e.slideT = 0.55; e.svx = -ux * 320; e.svy = -uy * 320; burst(P.x, P.y, 10, '#9cff60'); } }
        else if (e.type === 'ghostY' || e.type === 'ghostR' || e.type === 'moneybag') { }
        else if (e.type !== 'golden' && e.type !== 'sentinel' || e.awake) hurt((e.type === 'brute' || e.type === 'giant' ? 2 : 1) + (e.elite === 'executioner' ? 1 : 0) + (G.lv >= TUNE.contactLv ? 1 : 0) + (G.lv >= TUNE.contact2Lv ? 1 : 0), e.x, e.y);
      }
      if (e.jamCd > 0) e.jamCd -= dt; if (e.popCd > 0) e.popCd -= dt;
    }
  }
  // горение, яд, замедление (предметы ПОДЖОГ / ЯДОВИТЫЙ КЛЫК / ИНЕЙ)
  function dotTick(e, dt) {
    if (e.slowT > 0) e.slowT -= dt; if (e.toxCd > 0) e.toxCd -= dt; if (e.orbCd > 0) e.orbCd -= dt; if (e.auraCd > 0) e.auraCd -= dt;
    if (e.burnT > 0) { e.burnT -= dt; e.burnK = (e.burnK || 0) - dt; if (e.burnK <= 0) { e.burnK = 0.5; dotHit(e, e.burnD, '#ff8a30'); } }
    if (e.poisT > 0) { e.poisT -= dt; e.poisK = (e.poisK || 0) - dt; if (e.poisK <= 0) { e.poisK = 0.6; dotHit(e, e.poisD, '#9cff60'); } }
  }
  function dotHit(e, d, col) { if (e.dead || e.sp > 0.2 || e.guard > 0) return; e.hp -= d; addNum(e.x, e.y - e.r, d, false, col); if (e.hp <= 0) killEnemy(e); }
  function onHit(e, ice) {   // эффекты попадания пулей
    var P = G.P;
    if ((P.frost || ice) && Math.random() < (ice ? 1 : Math.min(0.8, P.frost))) e.slowT = e.boss ? 0.6 : 1.6;
    if (ice && !e.boss) e.frz = Math.max(e.frz || 0, 0.7);
    var ig = Math.max(P.ignite, P.ember ? 1 : 0); if (ig && Math.random() < Math.min(0.6, 0.15 * ig) * (P.syn[_L('ПАР')] ? 0.5 : 1)) burn(e);
    if (P.venom && Math.random() < 0.15) { e.poisT = 4; e.poisD = Math.max(0.5, P.dmg * 0.3 * (P.syn[_L('ЧУМА')] ? 2 : 1)); }
  }
  function burn(e) { var P = G.P; e.burnT = P.ember ? 3.5 : 2.5; e.burnD = Math.max(0.5, P.dmg * (P.ember ? 0.5 : 0.35)); }
  function explode(x, y, R, d, fire) { S.boom(); anim('fx_boom', 4, x, y, 0.35, R / 32); ring(x, y, R, '#ffb040', 0.3);
    for (var i = 0; i < G.en.length; i++) { var e = G.en[i]; if (!e.dead && dist(e.x, e.y, x, y) < R + e.r) { hitEnemy(e, d, x, y, true); if (fire && !e.dead) burn(e); } } }
  function chainZap(x, y, n, d) { var hit = [], cx = x, cy = y, crit = G.P.syn[_L('ГРОЗА')];
    for (var k = 0; k < n; k++) { var best = null, bd = 150 * 150; for (var i = 0; i < G.en.length; i++) { var e = G.en[i]; if (e.dead || e.sp > 0.2 || hit.indexOf(e) >= 0) continue; var dd = (e.x - cx) * (e.x - cx) + (e.y - cy) * (e.y - cy); if (dd < bd) { bd = dd; best = e; } }
      if (!best) break; hit.push(best); G.fx.push({ k: 'zap', x: cx, y: cy, x2: best.x, y2: best.y - (best.hy || 0), t: 0.16, max: 0.16 }); hitEnemy(best, crit && Math.random() < 0.3 ? d * 2 : d, cx, cy, true); cx = best.x; cy = best.y; }
    if (hit.length) S.zap(); }
  // ---------------------------------------------------------------- события первой части: призраки-вселенцы, мешок денег, деревья, сундуки
  function ghostOk(o) { return !o.dead && !o.boss && !o.ghost && o.count && o.sp <= 0.2 && o.type !== 'decoy' && o.type !== 'minion' && o.type !== 'golden'; }
  function ghostMove(e, dt, dx, dy, len, sp) {   // сам не бьёт: ищет жертву и вселяется; от Глеба шарахается
    var P = G.P, ux = dx / len, uy = dy / len;
    if (e.fleeT > 0) { e.fleeT -= dt; return [-ux * sp * 1.4, -uy * sp * 1.4]; }
    if (len < 110) return [-ux * sp * 1.2 + Math.sin(e.t * 5 + e.wob) * 30, -uy * sp * 1.2 + Math.cos(e.t * 5 + e.wob) * 30];
    var best = null, bd = 1e9; for (var i = 0; i < G.en.length; i++) { var o = G.en[i]; if (o === e || !ghostOk(o)) continue; var d = dist(o.x, o.y, e.x, e.y); if (d < bd) { bd = d; best = o; } }
    if (!best) { e.ang = (e.ang || e.wob) + dt; return [Math.cos(e.ang) * sp * 0.5, Math.sin(e.ang) * sp * 0.5]; }
    e.dive = bd < 70;   // перед вселением — рывок
    if (bd < best.r + 8) {   // вселение
      best.ghost = e.type === 'ghostY' ? 'Y' : 'R'; best.orbA = Math.random() * Math.PI * 2; best.dgCd = 0.6;
      ring(best.x, best.y, best.r + 10, e.type === 'ghostY' ? '#ffe14d' : '#ff4d4d', 0.4); burst(best.x, best.y, 10, e.type === 'ghostY' ? '#ffe14d' : '#ff4d4d'); S.possess(); e.dead = true; return [0, 0]; }
    var bx2 = (best.x - e.x) / bd, by2 = (best.y - e.y) / bd; return [bx2 * sp, by2 * sp];
  }
  function dodgeStep(e, dt) {   // рывок уклона: быстрый старт, мягкий тормоз; по пути — шлейф копий и жёлтые искры; препятствия толкают, как при ходьбе
    var D = e.dg; D.t += dt; var p = Math.min(1, D.t / D.dur), k = 1 - Math.pow(1 - p, 3);
    e.x = D.x0 + (D.x1 - D.x0) * k; e.y = D.y0 + (D.y1 - D.y0) * k; pushOut(e, e.r); if (Math.abs(D.x1 - D.x0) > 2) e.face = D.x1 > D.x0 ? 1 : -1;
    D.tr -= dt; if (D.tr <= 0 && p < 0.9) { D.tr = 0.035; G.fx.length < 260 && G.fx.push({ k: 'ghostE', x: e.x, y: e.y, t: 0.22, max: 0.22, e: e, col: '#ffe14d' }); }
    if (Math.random() < 0.6) G.fx.length < 260 && G.fx.push({ k: 'pt', x: e.x + rnd(-e.r, e.r) * 0.5, y: e.y - (e.hy || 0) + rnd(-e.r, e.r) * 0.5, vx: -(D.x1 - D.x0) * 0.8, vy: -(D.y1 - D.y0) * 0.8, t: 0.18, col: '#ffe14d' });
    if (p >= 1) { e.dg = null; for (var q = 0; q < 3; q++) G.fx.length < 260 && G.fx.push({ k: 'pt', x: e.x + rnd(-e.r, e.r) * 0.6, y: e.y + e.r * 0.9, vx: (D.x1 - D.x0) * rnd(0.3, 0.7), vy: rnd(-20, -5), t: 0.25, col: '#9a9a9a' }); }   // тормозит, пыль вперёд
  }
  function possessTick(e, dt) {   // одержимый: жёлтый — рывок вбок от твоих пуль; красный — две сферы гасят пули и бьют Глеба
    var P = G.P;
    if (e.ghost === 'Y' && !(e.dgCd > 0)) {
      for (var i = 0; i < G.sh.length; i++) { var b = G.sh[i], dx = e.x - b.x, dy = e.y - b.y, d = Math.sqrt(dx * dx + dy * dy); if (d > 120 || d < 3) continue; var bs = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1; if ((b.vx * dx + b.vy * dy) / (bs * d) < 0.5) continue;
        var side = Math.random() < 0.5 ? 1 : -1, px = -b.vy / bs * side, py = b.vx / bs * side, dd = rnd(50, 75);
        var tx = clamp(e.x + px * dd, AX0 + e.r, AX1 - e.r), ty = clamp(e.y + py * dd, AY0 + e.r, AY1 - e.r);
        if (Math.hypot(tx - e.x, ty - e.y) < 24) { tx = clamp(e.x - px * dd, AX0 + e.r, AX1 - e.r); ty = clamp(e.y - py * dd, AY0 + e.r, AY1 - e.r); }   // у стены — в другую сторону
        e.dg = { t: 0, dur: 0.2, x0: e.x, y0: e.y, x1: tx, y1: ty, tr: 0, lean: tx >= e.x ? 1 : -1 };   // не телепорт: быстрый рывок вбок (см. dodgeStep)
        for (var q = 0; q < 4; q++) G.fx.length < 260 && G.fx.push({ k: 'pt', x: e.x + rnd(-e.r, e.r) * 0.6, y: e.y + e.r * 0.9, vx: -(tx - e.x) * rnd(0.6, 1.2), vy: rnd(-25, -5), t: 0.3, col: '#9a9a9a' });   // пыль из-под ног — оттолкнулся
        e.dgI = 0.26; e.dgCd = rnd(0.8, 1.1); S.bagDodge(); break; } }
    if (e.ghost === 'R') { e.orbA = (e.orbA || 0) + dt * 2.6; var oR = e.r + 16;
      for (var k = 0; k < 2; k++) { var a = e.orbA + k * Math.PI, ox2 = e.x + Math.cos(a) * oR, oy2 = e.y - (e.hy || 0) + Math.sin(a) * oR * 0.8;
        for (var j = G.sh.length - 1; j >= 0; j--) { var s2 = G.sh[j], qx = s2.x - ox2, qy = s2.y - oy2; if (qx * qx + qy * qy < (8 + s2.r) * (8 + s2.r)) { burst(s2.x, s2.y, 3, '#ff4d4d'); if (s2.pierce > 0) s2.pierce--; else rm(G.sh, j); } }
        if (dist(P.x, P.y - 10, ox2, oy2) < 8 + 6 * (P.size || 1) && !(P.jT > 0)) hurt(1, ox2, oy2); } }
  }
  function bagDodge(e, fx, fy) {   // «матрица»: рывок прочь от угрозы, миг неуязвимости
    if (e.dig) return;   // в земле не прыгает
    var a = Math.atan2(e.y - fy, e.x - fx) + rnd(-0.6, 0.6), dd = rnd(70, 105), ox = e.x, oy = e.y, tx = e.x + Math.cos(a) * dd, ty = e.y + Math.sin(a) * dd;
    if (tx < AX0 + 20 || tx > AX1 - 20 || ty < AY0 + 20 || ty > AY1 - 20) { a += Math.PI / 2; tx = e.x + Math.cos(a) * dd; ty = e.y + Math.sin(a) * dd; }
    e.x = clamp(tx, AX0 + 14, AX1 - 14); e.y = clamp(ty, AY0 + 14, AY1 - 14); pushOut(e, e.r); e.dgI = 0.6; e.mbCd = 1.2;
    G.fx.push({ k: 'ghostE', x: ox, y: oy, t: 0.25, max: 0.25, e: e }); burst(ox, oy, 6, '#ffd040'); S.bagDodge();
  }
  // мешок вылезает из-под земли / зарывается обратно: стоит на месте, из ямки летят земля и монеты. Рисунок — drawDigging (d_ui)
  var DIG = { in: 1.0, out: 1.1 };
  function bagDigStart(e, k) { e.dig = { k: k, t: 0, dur: DIG[k], pt: 0 }; if (k === 'in') e.dgI = DIG.in; S.bagDig(); G.shake = Math.max(G.shake, 0.08); }
  function bagDigK(D) { var p = D.t / D.dur, u = clamp((p - 0.15) / 0.6, 0, 1), e2 = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; return D.k === 'in' ? e2 : 1 - e2; }   // сколько мешка над землёй, 0..1
  function bagHoleK(D) { var p = D.t / D.dur; return p < 0.15 ? p / 0.15 : p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.18) : 1; }   // ямка раскрывается, потом затягивается
  function bagDigTick(e, dt) {
    var D = e.dig; D.t += dt; D.pt -= dt; var p = D.t / D.dur, fy = e.y + e.r * 1.05;
    if (D.pt <= 0 && p > 0.08 && p < 0.82) { D.pt = 0.035;   // земля и монеты из ямки, вверх и в стороны
      for (var q = 0; q < 2; q++) G.fx.length < 260 && G.fx.push({ k: 'pt', x: e.x + rnd(-e.r, e.r), y: fy - 1, vx: rnd(-60, 60), vy: rnd(-90, -30), t: rnd(0.25, 0.45), col: Math.random() < 0.7 ? (Math.random() < 0.5 ? '#7a5a34' : '#a07a48') : '#ffd040' }); }
    e.x += (Math.random() - 0.5) * 0.6 * (p < 0.82 ? 1 : 0);   // дрожит, пока лезет
    if (p >= 1) { e.dig = null; if (D.k === 'out') { e.dead = true; msg(_L('УБЕЖАЛ С ДЕНЬГАМИ'), 1.6); } else { e.dgI = 0; burst(e.x, fy - 6, 8, '#ffd040'); } }
  }
  function bagMove(e, dt, dx, dy, len, sp) {   // бегает от Глеба, выбирает свободное направление (не в стену, не к тебе); через ~26 с удирает
    e.life = (e.life || 0) + dt;
    if (e.life > 26) { if (!e.esc) { e.esc = true; msg(_L('МЕШОК ЗАРЫВАЕТСЯ!'), 1.4); bagDigStart(e, 'out'); } return [0, 0]; }   // удирает под землю прямо на месте (раньше бежал к стене и пропадал)
    if (len > 190 && !e.fl2) { e.ang = (e.ang == null ? e.wob : e.ang) + dt * 0.8; return [Math.cos(e.ang) * sp * 0.35, Math.sin(e.ang) * sp * 0.35]; }
    e.fl2 = len < 260; var best = 0, bs = -1e9;
    for (var k = 0; k < 16; k++) { var a = k / 16 * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a), tx = e.x + cx * 60, ty = e.y + cy * 60, sc = -(cx * dx + cy * dy) / len * 2;
      sc -= (tx < AX0 + 30 || tx > AX1 - 30 ? 3 : 0) + (ty < AY0 + 30 || ty > AY1 - 30 ? 3 : 0) + (inObst(tx, ty, 10) ? 2 : 0); if (sc > bs) { bs = sc; best = a; } }
    return [Math.cos(best) * sp, Math.sin(best) * sp];
  }
  function eventsTick(dt) {
    var P = G.P, L = G.L; if (G.chestCd > 0) G.chestCd -= dt; if (G.accCd > 0) G.accCd -= dt;
    var normal = L.goal === 'kill' || L.goal === 'survive';
    if (normal && G.lv >= 4) { G.ghostT -= dt; if (G.ghostT <= 0) { G.ghostT = rnd(10, 18) - G.lv * 0.4; var ng = 0; for (var i = 0; i < G.en.length; i++) { var o = G.en[i]; if (o.type === 'ghostY' || o.type === 'ghostR' || o.ghost) ng++; }
        if (ng < 3) { var ty = Math.random() < 0.5 ? 'ghostY' : 'ghostR'; if (!G.table && seenNew(ty)) { G.table = { type: ty, t: 2.6 }; S.intro(); } spawnPortal(ty, false); } } }
    if (normal && G.mbag && !G.mbag.done && G.mbag.lv === G.lv && G.playT > G.mbag.t) { G.mbag.done = true; var p = freeSpot(170); var mbE = addEnemy(makeEnemy('moneybag', p.x, p.y)); mbE.hp = mbE.max = Math.max(5, Math.round(4 + G.lv * 1.6)); mbE.sp = 0; bagDigStart(mbE, 'in'); msg(_L('КТО-ТО МЕЛЬКНУЛ С МЕШКОМ ДЕНЕГ...'), 2.2); S.bag(); if (!G.save.bagSeen && !G.table) { G.save.bagSeen = 1; G.table = { type: 'moneybag', t: 2.6 }; } }
    if (normal && (G.lv >= 2 || P.grove)) { G.treeT -= dt; if (G.treeT <= 0) { G.treeT = rnd(20, 32) / (1 + 0.6 * P.grove); if (G.trees.length < 2 + Math.min(2, P.grove)) {   /* «Семена рощи»: чаще и больше деревьев */ var tp = freeSpot(110); if (tp.x > AX0 + 30 && tp.x < AX1 - 30 && tp.y > AY0 + 34 && tp.y < AY1 - 20 && !inObst(tp.x, tp.y, 22)) { G.trees.push({ x: tp.x, y: tp.y, hp: 3 + Math.round(G.lv * 1.3), fl: 0, sh: 0, t: 0 }); S.sprout(); } else G.treeT = 1; } } }   /* место не подошло — пробуем снова через секунду, а не через полминуты */
    for (var t = G.trees.length - 1; t >= 0; t--) { var tr = G.trees[t]; tr.t += dt; if (tr.fl > 0) tr.fl -= dt; if (tr.sh > 0) tr.sh -= dt; }
    for (var c = G.chests.length - 1; c >= 0; c--) { var C = G.chests[c]; C.t += dt; if (C.t > 0.4 && dist(P.x, P.y, C.x, C.y) < 18) { openChest(C); rm(G.chests, c); } }
  }
  function hurtTree(tr, d) { if (G.P.axe) { d = Math.max(d, tr.hp); S.chop(); }   /* «Топор дровосека»: с одного выстрела */
    tr.hp -= d; tr.fl = 0.1; tr.sh = 0.15; S.tree(); burst(tr.x, tr.y - 16, 3, '#65ff9a'); if (tr.hp <= 0) { treeLoot(tr); return true; } return false; }
  function treeLoot(tr) { var i = G.trees.indexOf(tr); if (i >= 0) rm(G.trees, i); burst(tr.x, tr.y - 12, 14, '#65ff9a'); burst(tr.x, tr.y - 12, 6, '#8a5a2a');
    if (Math.random() < 0.6) drop('h', tr.x, tr.y - 6, Math.random() < 0.18 ? 1 : 0.5); else { var n = 3 + (Math.random() < 0.5 ? 1 : 0); for (var k = 0; k < n; k++) drop('c', tr.x, tr.y - 6, 1); } }
  function openChest(C) {   // сундук первой части: монеты / сердце / опыт / временный урон / скорострел; редко — аксессуар
    var P = G.P, r = Math.random(), t; S.chest(); G.shake = Math.max(G.shake, 0.15); ring(C.x, C.y, 30, '#ffd040', 0.4); burst(C.x, C.y, 14, '#ffd040'); anim('fx_burst', 3, C.x, C.y, 0.24, 1);
    if (r < 0.06) { var ids = ACC.filter(function (q) { return q.id !== P.acc; }); drop('a', C.x, C.y, ids[(Math.random() * ids.length) | 0].id); t = _L('СУНДУК: АКСЕССУАР'); }
    else if (r < 0.4) { var n = 5 + ((Math.random() * 4) | 0); for (var k = 0; k < n; k++) drop('c', C.x, C.y, 1); t = _L('СУНДУК: МОНЕТЫ ×') + n; }
    else if (r < 0.56) { P.hp = Math.min(P.maxHp, P.hp + 1); S.heal(); t = _L('СУНДУК: +ПОЛСЕРДЦА'); }
    else if (r < 0.72) { var xp = 6 + ((Math.random() * 5) | 0); drop('x', C.x, C.y, xp); t = _L('СУНДУК: +') + xp + _L(' ОПЫТА'); }
    else if (r < 0.87) { P.tmpDmgT = 12; t = _L('СУНДУК: УРОН +1 НА 12 С'); }
    else { P.tmpFireT = 12; t = _L('СУНДУК: СКОРОСТРЕЛ НА 12 С'); }
    msg(t, 1.6);
  }
  function eliteTick(e, dt) {
    if (e.elite === 'medic') { e.healT -= dt; if (e.healT <= 0) { e.healT = 4.6; e.links = []; for (var i = 0; i < G.en.length && e.links.length < 3; i++) { var o = G.en[i]; if (o !== e && !o.boss && o.hp < o.max && dist(o.x, o.y, e.x, e.y) < 145) { o.hp = Math.min(o.max, o.hp + Math.max(1, o.max * 0.08)); e.links.push(o); } } e.linkT = 0.9; } if (e.linkT > 0) e.linkT -= dt; }
  }

  // ---------------------------------------------------------------- Глеб
  function hurt(n, fx, fy) {
    var P = G.P; if (G.god || P.inv > 0 || P.jT > 0 || P.dashT > 0 || G.mode !== 'play') return;
    if (P.dodge && Math.random() < P.dodge) { P.inv = 0.35; addNum(P.x, P.y - 30, _L('УКЛОН'), false, '#50e8ff'); S.dodge(); return; }
    if (P.bell && P.bellT <= 0) { P.bellT = 20; P.inv = 0.8; ring(P.x, P.y - 10, 30, '#ffd040', 0.4); addNum(P.x, P.y - 30, _L('ДЗЫНЬ'), false, '#ffd040'); S.guard(); return; }
    P.hp -= n; P.inv = 1.0; P.hurtT = 0.3; G.shake = Math.max(G.shake, 0.25); G.flash = 0.18; S.hurt(); burst(P.x, P.y - 8, 10, '#ff3040');
    P.streak = 0;
    if (P.hp <= 0) { P.hp = 0; die(); }
  }
  function die() {
    G.mode = 'dead'; G.mt = 0; G.deadVis = true; G.deaths++; S.death(); music('over');   /* deadVis: экран поражения держится и во время реплики Бадди */
    G.save.deaths = (G.save.deaths || 0) + 1; G.bank = 0; G.save.bank = 0; writeSave();   /* монеты после смерти не переносятся — забег всегда с нуля */
  }
  function playerTick(dt) {
    var P = G.P;
    if (P.inv > 0) P.inv -= dt; if (P.hurtT > 0) P.hurtT -= dt; if (P.jamT > 0) P.jamT -= dt; if (P.slowT > 0) P.slowT -= dt; if (P.feverT > 0) P.feverT -= dt; if (P.lampT > 0) P.lampT -= dt;
    if (P.streakT > 0) { P.streakT -= dt; if (P.streakT <= 0) P.streak = 0; }
    if (P.skCd > 0) P.skCd -= dt; if (P.jc > 0) P.jc -= dt; if (P.feverCd > 0) P.feverCd -= dt; if (P.tmpDmgT > 0) P.tmpDmgT -= dt; if (P.tmpFireT > 0) P.tmpFireT -= dt; if (P.bellT > 0) P.bellT -= dt; if (P.frostT > 0) P.frostT -= dt;
    if (P.soft && P.hp < P.maxHp) { P.softT += dt; if (P.softT >= 12) { P.softT = 0; P.hp++; addNum(P.x, P.y - 24, '+', false, '#65ff9a'); } }
    if (P.chrono) P.chronoT = (P.chronoT + dt) % 7;
    var low = P.second && P.hp <= 2;
    if (P.regen && P.hp < P.maxHp) { P.regenT += dt; if (P.regenT >= 9 / P.regen) { P.regenT = 0; P.hp = Math.min(P.maxHp, P.hp + 1); addNum(P.x, P.y - 24, '+', false, '#65ff9a'); } }
    var ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), iy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0), il = Math.sqrt(ix * ix + iy * iy);
    if (il > 0) { ix /= il; iy /= il; }
    var sp = P.spd * (P.slowT > 0 ? 0.6 : 1) * (low ? 1.3 : 1) * (P.chrono && P.chronoT > 5 ? 1.4 : 1);
    if (P.dashT > 0 && P.dashT - dt <= 0 && P.dashEnd) { var de = P.dashEnd; P.dashEnd = ''; if (de === 'nova') skNova(P.skLv); else skQuake(P.skLv); }
    if (P.spiralT > 0) { P.spiralT -= dt; P.spK = (P.spK || 0) - dt; if (P.spK <= 0) { P.spK = 0.04; P.spA = (P.spA || 0) + 0.42; for (var sa = 0; sa < 2; sa++) fire(P.x, P.y - 10, P.spA + sa * Math.PI, Math.max(1, Math.ceil(P.dmg * (0.6 + P.skLv * 0.12)))); } }
    if (P.dashT > 0) { P.dashT -= dt; P.x += P.dashVx * dt; P.y += P.dashVy * dt; dashHits(); if (Math.random() < 0.7) G.fx.push({ k: 'ghost', x: P.x, y: P.y, t: 0.22, face: P.face }); }
    else { P.x += ix * sp * dt; P.y += iy * sp * dt; }
    if (P.jT > 0) { P.jT -= dt; P.x += P.jvx * dt; P.y += P.jvy * dt; var dec = Math.max(0, 1 - dt * 3.2); P.jvx *= dec; P.jvy *= dec;
      var pj = 1 - Math.max(0, P.jT) / P.jDur; P.jy = Math.sin(Math.min(1, pj) * Math.PI) * (34 + (P.dbUsed ? 14 : 0)); P.sq = pj < 0.12 ? 1.15 : pj < 0.6 ? 0.85 : 1;
      if (P.jT <= 0) { P.jT = 0; P.jy = 0; P.sq = 1.25; S.land(); for (var d = 0; d < 6; d++) G.fx.push({ k: 'pt', x: P.x + rnd(-6, 6), y: P.y, vx: rnd(-50, 50), vy: rnd(-20, 5), t: 0.3, col: '#8a8a8a' }); } }
    else if (P.sq !== 1) P.sq += (1 - P.sq) * Math.min(1, dt * 12);
    if (pressed.jump) {
      if (P.jT <= 0 && P.jc <= 0) { P.jT = P.jDur = P.jumpDur; P.jc = P.jumpCd; P.dbUsed = false; P.jvx = ix * 90; P.jvy = iy * 90; S.jump(); }
      else if (P.jT > 0 && P.dbl && !P.dbUsed) { P.dbUsed = true; P.jT += 0.28; P.jDur += 0.28; P.jvx = ix * 170; P.jvy = iy * 170; S.jump(); ring(P.x, P.y, 12, '#50e8ff', 0.25); }
    }
    pushOut(P, 8 * (P.size || 1));
    P.moving = il > 0; if (P.moving) P.walk += dt * (sp / 150) * 9; var aimDx = mouse.x - P.x; if (Math.abs(aimDx) > 2) P.face = aimDx < 0 ? -1 : 1;
    // стрельба: держать ЛКМ
    if (P.shootCd > 0) P.shootCd -= dt;
    if (mouse.down && P.shootCd <= 0 && P.jamT <= 0 && P.dashT <= 0) {
      P.shootCd = P.fire * (P.feverT > 0 ? 0.6 : 1) * (low ? 0.8 : 1) * (P.tmpFireT > 0 ? 0.6 : 1); var a = Math.atan2(mouse.y - (P.y - 12), mouse.x - P.x);
      fire(P.x + Math.cos(a) * 10, P.y - 12 + Math.sin(a) * 10, a);
      if (P.spread) { var fan = P.syn[_L('КОСОЙ ПРИЦЕЛ')] ? 0.3 : 0.17; for (var sg = 1; sg <= P.spread; sg++) { var so = Math.ceil(sg / 2) * fan * (sg % 2 ? 1 : -1); fire(P.x + Math.cos(a + so) * 10, P.y - 12 + Math.sin(a + so) * 10, a + so); } }   // ДРОБОВИК: веер if (P.multi && Math.random() < Math.min(P.syn['ПУЛЕМЁТ'] ? 0.85 : 0.6, (P.syn['ПУЛЕМЁТ'] ? 0.3 : 0.2) * P.multi)) fire(P.x, P.y - 12, a + rnd(-0.14, 0.14));
      S.shoot();
    }
    if (pressed.skill && P.skill && P.skCd <= 0) useSkill();
    // дрон, орбита, аура, след, мины, турель, гроза
    var link = P.syn[_L('ЗВЕНО')] ? 0.7 : 1;
    if (P.drone) { P.droneA += dt * 2; P.droneCd -= dt; if (P.droneCd <= 0) { var tgt = nearest(P.x, P.y, 230); if (tgt) { var dxp = P.x + Math.cos(P.droneA) * 22, dyp = P.y - 18 + Math.sin(P.droneA) * 10; fire(dxp, dyp, angTo(dxp, dyp, tgt.x, tgt.y - (tgt.hy || 0)), Math.max(1, P.dmg * 0.5), 2.5); } P.droneCd = Math.max(0.3, 0.95 - P.drone * 0.15) * link; } }
    if (P.orbit) { var no = Math.min(6, P.orbit), oR = 28 + no * 2; P.orbA += dt * 3.1;   // ОРБИТЫ-КНИГИ первой части (как Библия в Vampire Survivors): крутятся, бьют и отбрасывают, потом пропадают на перезарядку
      if (P.bookOn == null) { P.bookOn = true; P.bookT = 2.2 + no * 0.2; } P.bookT -= dt;
      if (P.bookT <= 0) { P.bookOn = !P.bookOn; P.bookT = P.bookOn ? 2.2 + no * 0.2 : Math.max(3.2, 4 - no * 0.1); if (P.bookOn) S.nova(); }
      if (P.bookOn) for (var k = 0; k < no; k++) { var oa = P.orbA + k / no * Math.PI * 2, ox = P.x + Math.cos(oa) * oR, oy = P.y - 10 + Math.sin(oa) * oR * 0.92;
        for (var oe = 0; oe < G.en.length; oe++) { var en = G.en[oe]; if (en.dead || en.sp > 0.2 || en.orbCd > 0) continue; if (dist(en.x, en.y - (en.hy || 0), ox, oy) < en.r + 12) { en.orbCd = 0.6;
            if (!en.boss) { var kd = angTo(P.x, P.y, en.x, en.y), kb = en.r > 15 || en.elite ? 6 : 18; en.x += Math.cos(kd) * kb; en.y += Math.sin(kd) * kb; }
            hitEnemy(en, Math.max(1, Math.round(P.dmg * P.dmgMul * (P.syn[_L('ЩИТ ШИПОВ')] ? 0.6 : 0.35) * 10) / 10), null, null, true); } }
        if (P.syn[_L('ЩИТ ШИПОВ')]) for (var q = G.eb.length - 1; q >= 0; q--) { var b = G.eb[q]; if (b.delay > 0) continue; var ddx = b.x - ox, ddy = b.y - oy; if (ddx * ddx + ddy * ddy < (b.r + 3) * (b.r + 3)) { burst(b.x, b.y, 3, '#50e8ff'); rm(G.eb, q); } } } }
    if (P.aura) { P.auraT -= dt; if (P.auraT <= 0) { P.auraT = 0.6; var AR = 30 + P.aura * 6; for (var ai = 0; ai < G.en.length; ai++) { var ae = G.en[ai]; if (!ae.dead && dist(ae.x, ae.y, P.x, P.y) < AR + ae.r) hitEnemy(ae, 0.5 * P.aura + 0.25 * P.dmg, null, null, true); } } }
    if ((P.toxic || P.prism) && P.moving) { P.toxT -= dt; if (P.toxT <= 0) { P.toxT = 0.28; if (P.toxic) G.pools.push({ x: P.x, y: P.y, t: 1.4 + P.toxic * 0.4, r: 8 + P.toxic * 2, k: 'toxic', d: 0.4 * P.toxic * (P.syn[_L('ЧУМА')] ? 2 : 1) }); if (P.prism) G.pools.push({ x: P.x + rnd(-3, 3), y: P.y, t: 1.1, r: 7, k: 'prism', d: 0.3 + P.dmg * 0.15 }); } }
    if (P.mines) { P.mineT -= dt; if (P.mineT <= 0) { P.mineT = Math.max(2.5, 6 - P.mines); if (G.mines.length < 1 + P.mines) { var ma = Math.random() * Math.PI * 2, md = rnd(50, 150), mx2 = clamp(P.x + Math.cos(ma) * md, AX0 + 10, AX1 - 10), my2 = clamp(P.y + Math.sin(ma) * md, AY0 + 10, AY1 - 10); if (!inObst(mx2, my2, 6)) { G.mines.push({ x: mx2, y: my2, t: 0 }); S.mine(); } } } }
    for (var mi = G.mines.length - 1; mi >= 0; mi--) { var M = G.mines[mi]; M.t += dt; if (M.t < 0.6) continue; var trig = false; for (var me = 0; me < G.en.length; me++) { var mn = G.en[me]; if (!mn.dead && mn.sp <= 0.2 && dist(mn.x, mn.y, M.x, M.y) < mn.r + 10) { trig = true; break; } }
      if (trig) { var sap = P.syn[_L('САПЁР')] ? 2 : 1; explode(M.x, M.y, 46 * (sap > 1 ? 1.3 : 1), (4 + P.dmg * 1.5) * sap, false); rm(G.mines, mi); } }
    if (P.turret) { var T = G.tur || (G.tur = { x: P.x + 30, y: P.y, cd: 1, mv: 5, hop: 0, jy: 0, sq: 1, rec: 0 });   // турель не ползёт, а резко перепрыгивает к Глебу (дуга, приземление с пылью и приседом)
      if (T.rec > 0) T.rec -= dt; if (T.sq !== 1) T.sq += (1 - T.sq) * Math.min(1, dt * 10);
      if (T.hop > 0) { T.hop -= dt; var hk = 1 - Math.max(0, T.hop) / 0.3, he = hk * hk * (3 - 2 * hk); T.x = T.hx0 + (T.hx1 - T.hx0) * he; T.y = T.hy0 + (T.hy1 - T.hy0) * he; T.jy = Math.sin(hk * Math.PI) * 18; T.sq = hk < 0.15 ? 0.75 : 1.12;
        if (T.hop <= 0) { T.hop = 0; T.jy = 0; T.sq = 0.7; T.land = 0.14; burst(T.x, T.y, 6, '#8a8a8a'); S.land(); } }
      if (T.land > 0) T.land -= dt;
      else { T.mv -= dt; if (T.mv <= 0 || dist(T.x, T.y, P.x, P.y) > 130) { T.mv = rnd(4.5, 6.5); var ta2 = Math.random() * Math.PI * 2, nx = clamp(P.x + Math.cos(ta2) * 44, AX0 + 12, AX1 - 12), ny = clamp(P.y + Math.sin(ta2) * 32, AY0 + 14, AY1 - 8); if (!inObst(nx, ny, 8)) { T.hop = 0.3; T.hx0 = T.x; T.hy0 = T.y; T.hx1 = nx; T.hy1 = ny; T.sq = 0.75; S.hop(); } }
        T.cd -= dt; if (T.cd <= 0) { var tt = nearest(T.x, T.y, 240); T.cd = Math.max(0.25, 0.85 - P.turret * 0.15) * link; if (tt) { T.a = angTo(T.x, T.y - 8, tt.x, tt.y - (tt.hy || 0)); fire(T.x + Math.cos(T.a) * 8, T.y - 8 + Math.sin(T.a) * 8, T.a, Math.max(1, P.dmg * 0.6), 2.5); T.rec = 0.08; S.turret(); } } } }
    if (P.storm) { P.stormT -= dt; if (P.stormT <= 0) { P.stormT = 3; chainZap(P.x, P.y - 12, 3, 1 + P.dmg * 0.6); } }
  }
  function nearest(x, y, maxD) { var best = null, bd = maxD * maxD; for (var i = 0; i < G.en.length; i++) { var e = G.en[i]; if (e.dead || e.sp > 0.2) continue; var dx = e.x - x, dy = e.y - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = e; } } return best; }
  function fire(x, y, a, dmg, r, o) { var P = G.P, s = 340 * (P.bspd || 1); if (G.sh.length > 180) return null; var b = { x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: r || P.bsize, r0: r || P.bsize, dmg: ((dmg || P.dmg) + (P.tmpDmgT > 0 ? 1 : 0)) * P.dmgMul, pierce: P.pierce, trav: 0, max: G.lv === 10 ? Math.max(P.range, 260) : P.range, hit: null, shard: false, rico: 0 }; if (o) for (var k in o) b[k] = o[k]; G.sh.push(b); return b; }   // в финале бьёт через пол-арены: к Бадди не надо лезть вплотную
  function dashHits() { var P = G.P; for (var i = 0; i < G.en.length; i++) { var e = G.en[i]; if (e.dead || e.dashId === P.dashId) continue; if (dist(e.x, e.y, P.x, P.y) < e.r + 22) { e.dashId = P.dashId; hitEnemy(e, 3 + P.dmg + P.skLv, P.x, P.y); if (!e.boss) { var a = angTo(P.x, P.y, e.x, e.y); e.kbx = Math.cos(a) * 260; e.kby = Math.sin(a) * 260; e.kbT = 0.2; } } } }
  function useSkill() {
    var P = G.P, K = SKILLS[P.skill], lv = P.skLv || 1, a = Math.atan2(mouse.y - P.y, mouse.x - P.x), id = P.skill; P.skCd = K.cd / (1 + 0.15 * (lv - 1));
    for (var mb = 0; mb < G.en.length; mb++) { var me = G.en[mb]; if (me.type === 'moneybag' && !me.dead && !(me.mbCd > 0)) bagDodge(me, P.x, P.y); }   // мешок чует навык и уходит «матрицей»
    if (id === 'dash') skDash(a, lv, ''); else if (id === 'dashnova') skDash(a, lv, 'nova'); else if (id === 'impact') skDash(a, lv, 'quake');
    else if (id === 'nova') skNova(lv); else if (id === 'quake') skQuake(lv); else if (id === 'storm') { skQuake(lv); skNova(lv); }
    else if (id === 'lamp') skLamp(a, lv, false); else if (id === 'coldlight') skLamp(a, lv, true);
    else if (id === 'barrage') skBarrage(a, lv, false); else if (id === 'blizzard') skBarrage(a, lv, true);
    else if (id === 'spiral') { P.spiralT = 0.6 + lv * 0.15; P.spA = a; S.nova(); }
    else if (id === 'freeze') skFreeze(a, lv);
    else if (id === 'meteor') skMeteor(lv, false); else if (id === 'thunder') skMeteor(lv, true);
    else if (id === 'chain') { chainZap(P.x, P.y - 12, 4 + lv, 2 + lv + P.dmg * 0.6); }
  }
  function skDash(a, lv, end) { var P = G.P, dd = 110 + lv * 30; P.dashT = 0.17; P.dashVx = Math.cos(a) * dd / 0.17; P.dashVy = Math.sin(a) * dd / 0.17; P.inv = Math.max(P.inv, 0.5); P.dashId = (P.dashId || 0) + 1; P.dashEnd = end; S.dash(); ring(P.x, P.y, 18, '#50e8ff', 0.25); }
  function skNova(lv) { var P = G.P, n = 10 + lv * 3; for (var i = 0; i < n; i++) fire(P.x, P.y - 10, i / n * Math.PI * 2, Math.max(1, Math.ceil(P.dmg * (0.7 + lv * 0.15)))); S.nova(); ring(P.x, P.y - 10, 30, '#50e8ff', 0.3); }
  function skQuake(lv) { var P = G.P, R = 90 + lv * 18, dmg = 3 + lv + P.dmg * 0.6; S.quake(); G.shake = 0.3; ring(P.x, P.y, R, '#ffffff', 0.4); ring(P.x, P.y, R * 0.6, '#50e8ff', 0.3);
    for (var j = 0; j < G.en.length; j++) { var e = G.en[j]; if (!e.dead && dist(e.x, e.y, P.x, P.y) < R + e.r) { hitEnemy(e, dmg, P.x, P.y); if (!e.boss) { var ka = angTo(P.x, P.y, e.x, e.y); e.kbx = Math.cos(ka) * 300; e.kby = Math.sin(ka) * 300; e.kbT = 0.18; } } }
    for (var q = G.eb.length - 1; q >= 0; q--) { var b = G.eb[q]; if (dist(b.x, b.y, P.x, P.y) < R) { ebBreak(b); rm(G.eb, q); } } }
  function inCone(x, y, a, cone, L) { var P = G.P, ea = angTo(P.x, P.y, x, y), df = Math.abs(((ea - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI); return df < cone && dist(P.x, P.y, x, y) < L; }
  function skLamp(a, lv, cold) { var P = G.P; S.lamp(); P.lampT = 0.35; P.lampCold = cold; G.darkFlash = 3; var cone = 0.62, L2 = 240;
    for (var m = 0; m < G.en.length; m++) { var e2 = G.en[m]; if (inCone(e2.x, e2.y, a, cone, L2)) { e2.frz = e2.boss ? 0.7 : 2 + lv * 0.6; e2.fl = 0.12; if (cold) { hitEnemy(e2, 3 + lv * 1.5 + P.dmg, P.x, P.y, true); e2.slowT = 3; } } }
    for (var q2 = G.eb.length - 1; q2 >= 0; q2--) { var b2 = G.eb[q2]; if (inCone(b2.x, b2.y, a, cone, L2)) { ebBreak(b2); rm(G.eb, q2); } }
    P.lampA = a; }
  function skBarrage(a, lv, ice) { var P = G.P, n = 5 + lv * 2, sp = 0.85; for (var i = 0; i < n; i++) fire(P.x, P.y - 10, a + (i - (n - 1) / 2) * sp / (n - 1), Math.max(1, Math.ceil(P.dmg * (0.8 + lv * 0.15))), null, ice ? { ice: true } : null); S.barrage(); }
  function skFreeze(a, lv) { var P = G.P, L = 150 + lv * 20; P.frostT = 0.4; P.frostA = a; S.frost();
    for (var i = 0; i < G.en.length; i++) { var e = G.en[i]; if (!e.dead && inCone(e.x, e.y, a, 0.5, L)) { e.frz = e.boss ? 0.5 : 1.6 + lv * 0.4; e.slowT = 3; hitEnemy(e, 1 + lv + P.dmg * 0.4, P.x, P.y, true); } } }
  function skMeteor(lv, chain) { var P = G.P, tx = clamp(mouse.x, AX0 + 10, AX1 - 10), ty = clamp(mouse.y, AY0 + 10, AY1 - 10), R = 50 + lv * 8; S.meteor();
    G.marks.push({ cx: tx, cy: ty, r: R, t: 0.55, max: 0.55, fire: function () { G.shake = Math.max(G.shake, 0.25); explode(tx, ty, R, 5 + lv * 2 + P.dmg * 1.5, false); if (chain) chainZap(tx, ty, 4 + lv, 2 + lv + P.dmg * 0.6); } }); }
  function shotsTick(dt) {
    var P = G.P, Sh = G.sh;
    for (var i = Sh.length - 1; i >= 0; i--) {
      var b = Sh[i], st = Math.sqrt(b.vx * b.vx + b.vy * b.vy) * dt;
      if (P.homing && !b.shard) { var ht = nearest(b.x, b.y, 140); if (ht) { var ca = Math.atan2(b.vy, b.vx), df = ((angTo(b.x, b.y, ht.x, ht.y - (ht.hy || 0)) - ca + Math.PI * 3) % (Math.PI * 2)) - Math.PI, sp0 = st / dt, na = ca + clamp(df, -dt * (P.syn[_L('ПУТАНИЦА')] ? 1 : 2.4), dt * (P.syn[_L('ПУТАНИЦА')] ? 1 : 2.4)); b.vx = Math.cos(na) * sp0; b.vy = Math.sin(na) * sp0; } }
      b.x += b.vx * dt; b.y += b.vy * dt; b.trav += st; b.r = b.r0 * (1 - 0.6 * Math.min(1, b.trav / b.max));   // дальность видна: пуля к концу пути съёживается и гаснет
      if (b.trav >= b.max) { shBreak(b); rm(Sh, i); continue; }
      if (b.x < AX0 || b.x > AX1 || b.y < AY0 || b.y > AY1 || inObst(b.x, b.y, 0)) { if (P.shatter && !b.shard) shatter(b); shBreak(b); rm(Sh, i); continue; }
      var gone = false;
      for (var tq = 0; tq < G.trees.length; tq++) { var tr = G.trees[tq]; if (Math.abs(b.x - tr.x) < 9 + b.r && b.y > tr.y - 30 && b.y < tr.y + 2) { if (!b.shard) hurtTree(tr, b.dmg); gone = true; break; } }
      if (gone) { shBreak(b); rm(Sh, i); continue; }
      for (var j = 0; j < G.en.length; j++) { var e = G.en[j]; if (e.dead || e.sp > 0.2) continue; var dx = e.x - b.x, dy = (e.y - (e.hy || 0)) - b.y, rr = e.r + b.r;
        if (dx * dx + dy * dy < rr * rr) { if (b.hit && b.hit.indexOf(e.id) >= 0) continue;
          if (e.guard > 0) { burst(b.x, b.y, 3, '#63b8ff'); gone = true; break; }
          hitEnemy(e, b.dmg, b.x - b.vx * 0.05, b.y - b.vy * 0.05); onHit(e, b.ice || (b.shard && P.syn[_L('ЛЁД')])); (b.hit || (b.hit = [])).push(e.id);
          var maxR = P.rico + (P.syn[_L('БИЛЬЯРД')] ? 1 : 0);
          if (maxR > b.rico) { var nt = null, nd = (P.syn[_L('УМНЫЕ ПУЛИ')] ? 260 : 150); nd *= nd; for (var q2 = 0; q2 < G.en.length; q2++) { var o2 = G.en[q2]; if (o2.dead || o2 === e || b.hit.indexOf(o2.id) >= 0) continue; var d2 = (o2.x - b.x) * (o2.x - b.x) + (o2.y - b.y) * (o2.y - b.y); if (d2 < nd) { nd = d2; nt = o2; } }
            if (nt) { b.rico++; var ra = angTo(b.x, b.y, nt.x, nt.y - (nt.hy || 0)), rs = Math.sqrt(b.vx * b.vx + b.vy * b.vy); b.vx = Math.cos(ra) * rs; b.vy = Math.sin(ra) * rs; b.trav = Math.min(b.trav, b.max * 0.5); break; } }
          if (b.pierce > 0) { b.pierce--; } else { gone = true; break; } } }
      if (gone) { shBreak(b); rm(Sh, i); }
    }
  }
  function shatter(b) { var n = 3 + G.P.shatter; for (var i = 0; i < n; i++) { var a = Math.random() * Math.PI * 2; G.sh.push({ x: clamp(b.x, AX0 + 2, AX1 - 2), y: clamp(b.y, AY0 + 2, AY1 - 2), vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, r: Math.max(2, b.r * 0.6), r0: Math.max(2, b.r * 0.6), rico: 0, dmg: Math.max(0.5, b.dmg * 0.45), pierce: 0, trav: 0, max: 80, hit: null, shard: true }); } }
  function ebTick(dt) {
    var P = G.P, E = G.eb, pr = (G.lv === 10 ? 4 : 6) * (P.size || 1), py = P.y - 10;   // на боссе хитбокс меньше — честный буллет-хелл (белая точка на груди)
    for (var i = E.length - 1; i >= 0; i--) {
      var b = E[i];
      if (b.delay > 0) { b.delay -= dt; continue; }
      if (b.home) { var ta = angTo(b.x, b.y, P.x, py), ca = Math.atan2(b.vy, b.vx), df = ((ta - ca + Math.PI * 3) % (Math.PI * 2)) - Math.PI, s = Math.sqrt(b.vx * b.vx + b.vy * b.vy), na = ca + clamp(df, -b.home * dt, b.home * dt); b.vx = Math.cos(na) * s; b.vy = Math.sin(na) * s; }
      if (b.acc) { var s2 = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, ns = Math.max(20, s2 + b.acc * dt); b.vx *= ns / s2; b.vy *= ns / s2; }
      if (b.grow) b.r = Math.min(b.grow, b.r + dt * 6);
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 && b.split) { for (var sp2 = 0; sp2 < b.split; sp2++) { var sa = sp2 / b.split * Math.PI * 2; ebullet(b.x, b.y, Math.cos(sa) * 110 / ebMul(), Math.sin(sa) * 110 / ebMul(), 3.5, 0); } }
      if (b.life <= 0 || b.x < AX0 - 20 || b.x > AX1 + 20 || b.y < AY0 - 20 || b.y > AY1 + 20 || (!b.ghost && inObst(b.x, b.y, 0))) { if (!b.split || b.life > 0) ebBreak(b); rm(E, i); continue; }
      var dx = b.x - P.x, dy = b.y - py, rr = b.r + pr;
      if (dx * dx + dy * dy < rr * rr && !(P.jT > 0) && P.inv <= 0 && P.dashT <= 0) { hurt(G.lv >= TUNE.ebDmgLv ? 2 : 1); ebBreak(b); rm(E, i); }   // поздние уровни: пуля — целое сердце
    }
    // лазеры Воука: телеграф -> луч
    for (var l = G.lasers.length - 1; l >= 0; l--) { var L = G.lasers[l]; L.t -= dt; if (L.spin) L.a += L.spin * dt;
      if (L.t <= 0 && !L.fired) { L.fired = true; L.on = L.dur || 0.45; S.laser(); G.shake = Math.max(G.shake, 0.12); }
      if (L.fired && L.tele) { rm(G.lasers, l); continue; }
      if (L.fired) { L.on -= dt; if (L.on <= 0) { rm(G.lasers, l); continue; }
        var cx = Math.cos(L.a), cy = Math.sin(L.a), px = P.x - L.x, ppy = py - L.y, along = px * cx + ppy * cy, perp = Math.abs(px * cy - ppy * cx);
        if (along > 0 && perp < (L.w || 7) + 3 * (P.size || 1) && !(P.jT > 0)) hurt(1); } }
    for (var m = G.marks.length - 1; m >= 0; m--) { var M = G.marks[m]; M.t -= dt; if (M.t <= 0) { if (M.fire) M.fire(M); rm(G.marks, m); } }
  }
  function dropsTick(dt) {
    var P = G.P, D = G.drops, mr = 38 + P.magnet * 32 + (G.mode === 'clear' ? 900 : 0);
    for (var i = D.length - 1; i >= 0; i--) {
      var d = D[i]; d.t += dt; d.vx *= Math.pow(0.04, dt); d.vy *= Math.pow(0.04, dt);
      var dx = P.x - d.x, dy = (P.y - 8) - d.y, l = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d.k === 'a') { d.x += d.vx * dt; d.y += d.vy * dt; if (l < 16 && d.t > 0.4 && G.mode === 'play') { offerAcc(d.v); rm(D, i); } else if (d.t > 18 && G.mode === 'play') rm(D, i); continue; }   // аксессуар магнитом не тянется: подойди
      if (l < mr && d.t > 0.25) { var pull = 260 + (mr - l) * 3; d.vx += dx / l * pull * dt * 4; d.vy += dy / l * pull * dt * 4; var sp = Math.sqrt(d.vx * d.vx + d.vy * d.vy); if (sp > 420) { d.vx *= 420 / sp; d.vy *= 420 / sp; } }
      d.x += d.vx * dt; d.y += d.vy * dt; d.x = clamp(d.x, AX0 + 3, AX1 - 3); d.y = clamp(d.y, AY0 + 3, AY1 - 3);
      if (l < 13 && d.t > 0.2) {
        if (d.k === 'c') { P.coins += d.v; S.coin(); } else if (d.k === 'x') { gainXp(d.v); S.xp(); } else if (d.k === 'h') { var hv = d.v >= 1 ? 2 : 1; P.hp = Math.min(P.maxHp, P.hp + hv); S.heal(); addNum(P.x, P.y - 24, hv > 1 ? '+1' : '+½', false, '#65ff9a'); }
        rm(D, i); continue; }
      if (d.t > 14 && G.mode === 'play') rm(D, i);
    }
  }
  function gainXp(v) { var P = G.P; P.xp += v; while (P.xp >= P.xpNeed) { P.xp -= P.xpNeed; P.plv++; P.upd++; P.xpNeed = Math.round(10 + P.plv * TUNE.xpA + P.plv * P.plv * TUNE.xpQ); msg(_L('+ УЛУЧШЕНИЕ'), 1.1); S.upd(); ring(P.x, P.y - 10, 40, '#50e8ff', 0.4); } }
  function hazardsTick(dt) {
    var P = G.P;
    G.vents.forEach(function (v) { v.t -= dt;
      if (v.st === 'idle' && v.t <= 0) { v.st = 'hiss'; v.t = 1.0; S.warn(); }
      else if (v.st === 'hiss' && v.t <= 0) { v.st = 'blast'; v.t = 0.65; v.hit = false; S.vent(); for (var i = 0; i < G.en.length; i++) { var e = G.en[i]; if (!e.boss && !e.dead && dist(e.x, e.y, v.x, v.y) < 34 + e.r) hitEnemy(e, 3, v.x, v.y, true); } }
      else if (v.st === 'blast') { if (!v.hit && dist(P.x, P.y, v.x, v.y) < 34 && !(P.jT > 0)) { v.hit = true; hurt(1); }
        if (v.t <= 0) { v.st = 'idle'; v.t = rnd(3.5, 5); } } });
    for (var i = G.pools.length - 1; i >= 0; i--) { var p = G.pools[i]; p.t -= dt; if (p.t <= 0) { rm(G.pools, i); continue; } if (p.k === 'slime' && dist(P.x, P.y, p.x, p.y) < p.r + 4 && !(P.jT > 0)) P.slowT = Math.max(P.slowT, 0.4);
      if (p.d) for (var j = 0; j < G.en.length; j++) { var e = G.en[j]; if (!e.dead && !(e.toxCd > 0) && dist(e.x, e.y, p.x, p.y) < p.r + e.r) { e.toxCd = 0.5; dotHit(e, p.d, p.k === 'prism' ? '#ff70c8' : '#9cff60'); } } }
  }

  // ---------------------------------------------------------------- мини-босс (tickBoss первой части, те же откаты и залпы)
  function bossHp(base, T) { T *= TUNE.bossT; var P = G.P, dps = P.dmg / Math.max(0.08, P.fire) * (1 + Math.min(0.55, P.multi * 0.22)) * (1 + P.crit * 0.05); return Math.round(Math.max(base, dps * T * 1.35)); }   // не тает за пару секунд у собранной сборки
  function spawnMini() {
    if (!G.bag || !G.bag.length) G.bag = shuffle(MINI.slice());
    var M = G.bag.pop();
    var p = { x: W / 2, y: AY0 + 60 }, hp = bossHp(260 + G.P.plv * 18, 32 * TUNE.miniT / TUNE.bossT);
    var e = addEnemy(makeEnemy('brute', p.x, p.y, { boss: 'mini', kind: M.kind, v: M.v, bname: M.name, bsub: M.sub, r: 20, spd: 70, sT: 1.6, hy: 0, count: false }));
    fitBoss(e, 'mb_' + M.kind + '0'); e.hp = e.max = hp; e.sp = 1.2; bossPortal(e, MINI_COL[M.kind]); G.boss = e; G.bossIntro = 2.4; S.mini(); msg(_L('МИНИ-БОСС'), 1.6);
  }
  function bossTick(e, dt) {
    if (e.boss === 'buddy' || e.boss === 'voke') { bigBossTick(e, dt); return; }
    var P = G.P, v = e.v, dx = P.x - e.x, dy = P.y - e.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
    e.sT -= dt; if (e.guard > 0) e.guard -= dt; e.face = dx < 0 ? -1 : 1;
    if (e.frz > 0) { e.frz -= dt; return; }
    if (e.kind === 'charger') {
      var cd = [2.75, 3.15, 2.95, 3.0, 3.2, 3.35][v], rush = [0.68, 0.58, 0.64, 0.62, 0.60, 0.55][v];
      if (e.sT <= 0 && !(e.chT > 0) && !(e.rushT > 0)) { e.sT = cd; e.chT = v === 1 ? 0.62 : 0.42; e.ra = Math.atan2(dy, dx); radial(e.x, e.y, v === 2 ? 7 : 5, 200 + v * 7, 0, false, G.playT); if (v === 3) aimed(e.x, e.y, 2, 0.22, 205, 0); S.warn(); }
      if (e.chT > 0) { e.chT -= dt; if (v === 1 && e.chT < 0.2) e.ra = Math.atan2(dy, dx); if (e.chT <= 0) { e.rushT = rush; S.dash(); } }
      else if (e.rushT > 0) { e.rushT -= dt; e.x += Math.cos(e.ra) * 240 * dt; e.y += Math.sin(e.ra) * 240 * dt; if (v === 4 && Math.random() < 0.5) G.pools.push({ x: e.x, y: e.y, t: 2.2, r: 9, k: 'slime' }); if (v === 5 && e.rushT <= 0.08 && !e.second) { e.second = 1; e.chT = 0.22; e.ra = Math.atan2(dy, dx); } if (!(e.rushT > 0)) e.second = 0; }
      else { e.x += dx / len * e.spd * 0.6 * dt; e.y += dy / len * e.spd * 0.6 * dt; }
    } else if (e.kind === 'mirror') {
      var cdm = [3.9, 4.2, 3.5, 4.4, 3.7, 4.6][v];
      if (e.sT <= 0) { e.sT = cdm; var cnt = v === 1 ? 3 : v === 2 ? 2 : 1 + (v % 2), decoys = 0; for (var q = 0; q < G.en.length; q++) if (G.en[q].type === 'decoy') decoys++;
        for (var j = 0; j < cnt && decoys + j < 4; j++) { var dc = addEnemy(makeEnemy('decoy', clamp(e.x + rnd(-55, 55), AX0 + 20, AX1 - 20), clamp(e.y + rnd(-55, 55), AY0 + 20, AY1 - 20), { count: false })); dc.hp = dc.max = 8 + v; }
        if (v === 2) radial(e.x, e.y, 3, 190, 0); if (v === 4) { var a = Math.random() * Math.PI * 2; ring(e.x, e.y, 16, '#c890ff', 0.3); e.x = clamp(P.x + Math.cos(a) * 150, AX0 + 30, AX1 - 30); e.y = clamp(P.y + Math.sin(a) * 120, AY0 + 30, AY1 - 30); radial(e.x, e.y, 9, 170, 0, false, G.playT); }
        if (v === 5) { e.x = W / 2; e.y = (AY0 + AY1) / 2; ring(e.x, e.y, 40, '#ffffff', 0.4); radial(e.x, e.y, 12, 160, 0); } }
      e.x += dx / len * e.spd * 0.45 * dt; e.y += dy / len * e.spd * 0.45 * dt;
      e.shotT -= dt; if (e.shotT <= 0) { e.shotT = 1.6; aimed(e.x, e.y, v === 1 ? 4 : 1, 0.18, 210, 0); }
    } else if (e.kind === 'bulwark') {
      var cdb = [3.15, 3.65, 3.2, 3.0, 3.8, 4.0][v], gd = [0.9, 1.25, 0.8, 0.7, 1.0, 1.35][v];
      if (e.sT <= 0) { e.sT = cdb; e.guard = gd; S.guard(); radial(e.x, e.y, v === 2 ? 10 : 7, 165 + v * 6, 0, false, G.playT); if (v === 3) e.pulse2 = 0.5; if (v === 5) aimed(e.x, e.y, 2, 0.24, 190, 0); S.warn(); }
      if (e.pulse2 > 0) { e.pulse2 -= dt; if (e.pulse2 <= 0) radial(e.x, e.y, 7, 150, 0, false, G.playT + 0.3); }
      if (!(e.guard > 0)) { e.x += dx / len * e.spd * 0.55 * dt; e.y += dy / len * e.spd * 0.55 * dt; }
    } else {   // pulse
      var cdp = [2.35, 2.75, 2.2, 2.9, 2.5, 3.0][v];
      if (e.sT <= 0) { e.sT = cdp; radial(e.x, e.y, 9 + v, 185 + v * 5, 0, false, G.playT * 0.7); if (v === 1) e.pulse2 = 0.35; if (v === 2 || v === 4) aimed(e.x, e.y, 3, 0.14, 220, 0); else if (v === 5) aimed(e.x, e.y, 4, 0.1, 250, 0);
        if (v === 3) for (var c2 = 0; c2 < 10; c2++) { var ca2 = c2 / 10 * Math.PI * 2, rx = P.x + Math.cos(ca2) * 170, ry = P.y + Math.sin(ca2) * 170; ebullet(rx, ry, -Math.cos(ca2) * 95, -Math.sin(ca2) * 95, 4, 0, { life: 2.4, delay: 0.45 }); } }
      if (e.pulse2 > 0) { e.pulse2 -= dt; if (e.pulse2 <= 0) radial(e.x, e.y, 9, 170, 0, false, 0.3); }
      e.ang = (e.ang || 0) + dt * 0.8; var tx = W / 2 + Math.cos(e.ang) * 150, ty = (AY0 + AY1) / 2 + Math.sin(e.ang * 1.3) * 80; e.x += (tx - e.x) * Math.min(1, dt * 1.2); e.y += (ty - e.y) * Math.min(1, dt * 1.2);
    }
    pushOut(e, e.r);
    if (len < e.r + 8) hurt(1, e.x, e.y);
    if (G.playT % 4 < dt && Math.random() < 0.8) { var t = pickW(G.L.pool); if (G.en.length < 7) spawnPortal(t, false); }   // немного мелочи, чтобы бой не был голым 1×1
  }
  function bossDown(e) {
    G.shake = 0.5; G.flash = 0.3; burst(e.x, e.y, 40, '#ffffff'); burst(e.x, e.y, 24, '#ffd040');
    if (e.boss === 'mini') { for (var i = 0; i < 12; i++) drop('c', e.x, e.y, 1); drop('x', e.x, e.y, 10); drop('h', e.x, e.y, 1); }   // после финальных боссов магазина нет — монеты не сыплем
    for (var j = G.en.length - 1; j >= 0; j--) if (G.en[j] !== e && !G.en[j].dead) { G.en[j].dead = true; burst(G.en[j].x, G.en[j].y, 6, '#ffffff'); }
    G.eb.length = 0; G.lasers.length = 0; G.marks.length = 0;
    if (e.boss === 'mini') { G.P.upd++; msg(_L('МИНИ-БОСС ПОВЕРЖЕН'), 1.8); S.clear(); }
    else if (e.boss === 'buddy') { G.mode = 'voke'; G.mt = 0; e.dead = false; G.voke = { t: 0, bx: e.x, by: e.y }; music(''); S.voke(); G.en.length = 0; }
    else if (e.boss === 'voke') { G.mode = 'winAnim'; G.mt = 0; G.vx = e.x; G.vy = e.y; music(''); S.win(); G.en.length = 0; }
  }

  // ---------------------------------------------------------------- 10-й уровень: Бадди (буллет-хелл), потом Воук
  var BUDDY_PATS = ['fan', 'spiral', 'ring', 'dash', 'rain', 'summon'], VOKE_PATS = ['predict', 'laser', 'chains', 'homing', 'mirror'];
  function spawnBuddy() {
    var e = addEnemy(makeEnemy('brute', W / 2, AY0 + 70, { boss: 'buddy', bname: _L('БАДИХОРРОР'), r: 22, hy: 4, count: false, st: 'move', pt: 0, pat: '', last: '', tx: W / 2, ty: AY0 + 70, guard: 0 }));
    e.hp = e.max = bossHp(1300, 48); e.sp = 1.4; bossPortal(e, '#ffffff'); G.boss = e; G.bossIntro = 2.6; S.boss(); S.laugh(); G.vokeSnap = null; G.vokeSaid = false; G.winSaid = false;
  }
  function spawnVoke(retry) {
    var e = addEnemy(makeEnemy('brute', W / 2, AY0 + 80, { boss: 'voke', bname: _L('ВОУК'), r: 20, hy: 4, count: false, st: 'move', pt: 0, pat: '', last: '', tx: W / 2, ty: AY0 + 80, guard: 0 }));
    e.hp = e.max = bossHp(1500, 52); e.sp = retry ? 0.9 : 1.3; bossPortal(e, '#ff3040'); G.boss = e; G.bossIntro = retry ? 1.2 : 0;   /* p4 включит musicTick: lvMusic(10) с Воуком = p4 */
    if (!retry) { G.vokeSnap = snapP(G.P); G.vokeSnap.hp = G.P.maxHp; }
  }
  function bigBossTick(e, dt) {
    var P = G.P, vk = e.boss === 'voke', hr = e.hp / e.max, rage = hr < 0.5, fast = rage ? 1.3 : 1;
    if (e.frz > 0) { e.frz -= dt; return; }
    e.face = P.x < e.x ? -1 : 1; e.pt += dt; if (e.animT > 0) e.animT -= dt;
    if (e.st === 'move') {   // переход к новой точке между приёмами
      var dx = e.tx - e.x, dy = e.ty - e.y, l = Math.sqrt(dx * dx + dy * dy); var spd = vk ? 260 : 170;
      if (l > 4) { e.x += dx / l * Math.min(l, spd * dt); e.y += dy / l * Math.min(l, spd * dt); }
      if (l <= 4 || e.pt > 1.4) { var list = vk ? VOKE_PATS.concat(hr < 0.4 ? ['curtain', 'curtain'] : []) : BUDDY_PATS.concat(rage ? ['spiral2'] : []), p;
        do { p = list[(Math.random() * list.length) | 0]; } while (p === e.last && list.length > 1);
        e.pat = p; e.last = p; e.st = 'pat'; e.pt = 0; e.k = 0; e.c = 0; }
    } else {
      var done = (vk ? vokePat : buddyPat)(e, dt * fast, rage);
      if (done) { e.st = 'move'; e.pt = 0; var a = Math.random() * Math.PI * 2; e.tx = clamp(W / 2 + Math.cos(a) * rnd(60, 200), AX0 + 50, AX1 - 50); e.ty = clamp(AY0 + 60 + Math.random() * (vk ? 200 : 110), AY0 + 40, AY1 - 50); if (vk && Math.random() < 0.4) G.glitch = 0.3; }
    }
    if (dist(P.x, P.y, e.x, e.y) < e.r + 8) hurt(1, e.x, e.y);
  }
  function buddyPat(e, dt, rage) {
    var P = G.P, ex = e.x, ey = e.y + 4;
    switch (e.pat) {
      case 'fan':   // три веера ножей в Глеба
        e.k -= dt; if (e.k <= 0 && e.c < (rage ? 4 : 3)) { e.k = 0.42; e.c++; aimed(ex, ey, 7, 0.17, 200 + e.c * 18, 0, { knife: true }); e.anim = 'b_knife'; e.animT = 0.25; S.knife(); }
        return e.c >= (rage ? 4 : 3) && e.k <= -0.4;
      case 'spiral': case 'spiral2':   // вращающаяся спираль из 3–4 рукавов
        e.k -= dt; if (e.k <= 0) { e.k = 0.075; e.c += 0.23; var arms = e.pat === 'spiral2' ? 4 : 3; for (var i = 0; i < arms; i++) { var a = e.c + i / arms * Math.PI * 2; ebullet(ex, ey, Math.cos(a) * 140, Math.sin(a) * 140, 3.5, 0); if (e.pat === 'spiral2') ebullet(ex, ey, Math.cos(-a) * 110, Math.sin(-a) * 110, 3.5, 2); } e.anim = 'b_cast'; e.animT = 0.2; }
        return e.pt > 2.8;
      case 'ring':   // кольца с разрывом напротив Глеба (разрыв всегда есть — честно)
        e.k -= dt; if (e.k <= 0 && e.c < 4) { e.k = 0.6; e.c++; var gap = angTo(ex, ey, P.x, P.y) + (e.c % 2 ? 0.5 : -0.5), n = 26; for (var j = 0; j < n; j++) { var b = j / n * Math.PI * 2, df = Math.abs(((b - gap + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (df < 0.32) continue; ebullet(ex, ey, Math.cos(b) * 125, Math.sin(b) * 125, 4, 0); } e.anim = 'b_roar'; e.animT = 0.3; S.eshot(); }
        return e.c >= 4 && e.k <= -0.6;
      case 'dash':   // телеграф линии -> рывок через поле, позади повисают ножи и разлетаются в стороны
        if (e.c === 0) { e.c = 1; e.da = angTo(ex, e.y, P.x, P.y); e.k = 0.65; G.lasers.push({ x: e.x, y: e.y, a: e.da, t: 0.65, dur: 0.01, w: 2, tele: true, ghost: true }); S.warn(); e.anim = 'b_crouch'; e.animT = 0.65; }
        else if (e.c === 1) { e.k -= dt; if (e.k <= 0) { e.c = 2; e.k = 0; e.dd = 0; S.bdash(); } }
        else if (e.c === 2) { var st = 460 * dt; e.x += Math.cos(e.da) * st; e.y += Math.sin(e.da) * st; e.dd += st; e.anim = 'b_dash'; e.animT = 0.1;
          e.k -= st; if (e.k <= 0) { e.k = 22; var pa = e.da + Math.PI / 2; ebullet(e.x, e.y + 4, Math.cos(pa) * 110, Math.sin(pa) * 110, 3.5, 0, { delay: 0.45, knife: true }); ebullet(e.x, e.y + 4, -Math.cos(pa) * 110, -Math.sin(pa) * 110, 3.5, 0, { delay: 0.45, knife: true }); }
          if (e.x < AX0 + 30 || e.x > AX1 - 30 || e.y < AY0 + 30 || e.y > AY1 - 30 || e.dd > 520) { e.x = clamp(e.x, AX0 + 30, AX1 - 30); e.y = clamp(e.y, AY0 + 30, AY1 - 30); e.c = 3; e.k = 0.5; G.shake = 0.2; radial(e.x, e.y, 10, 120, 0, false, Math.random()); } }
        else { e.k -= dt; if (e.k <= 0) { if ((e.dashes = (e.dashes || 0) + 1) < (rage ? 3 : 2)) { e.c = 0; return false; } e.dashes = 0; return true; } }
        return false;
      case 'rain':   // столбы тени: подсветка колонок, потом дождь ножей сверху, два безопасных коридора
        if (e.c === 0) { e.c = 1; var cols = 12, cw = (AX1 - AX0) / cols, safe1 = (Math.random() * cols) | 0, safe2 = (safe1 + 3 + ((Math.random() * (cols - 6)) | 0)) % cols; e.anim = 'b_summon'; e.animT = 1.2; S.summon();
          for (var c = 0; c < cols; c++) if (c !== safe1 && c !== safe2 && c !== (safe1 + 1) % cols) (function (cx) { G.marks.push({ x: cx, w: cw, t: 0.9, col: true, fire: function () { for (var r = 0; r < 3; r++) ebullet(cx + cw / 2 + rnd(-cw / 3, cw / 3), AY0 + 2 - r * 40, 0, 170, 4, 0, { knife: true, ghost: true, life: 3 }); } }); })(AX0 + c * cw); S.warn(); }
        return e.pt > 2.4;
      case 'summon':   // наёмнички с трибун + медленные прицельные
        if (e.c === 0) { e.c = 1; e.anim = 'b_summon'; e.animT = 0.8; S.laugh(); for (var m = 0; m < (rage ? 5 : 4); m++) { var p = freeSpot(110); G.portals.push({ x: p.x, y: p.y, t: 0.7, type: 'minion', elite: false }); } }
        e.k -= dt; if (e.k <= 0) { e.k = 0.8; aimed(ex, ey, 3, 0.25, 150, 0); }
        return e.pt > 3.2;
    }
    return true;
  }
  function vokePat(e, dt, rage) {
    var P = G.P, ex = e.x, ey = e.y + 4;
    switch (e.pat) {
      case 'predict':   // стреляет туда, где Глеб будет (упреждение по скорости) — «знает, куда увернёшься»
        e.k -= dt; if (e.k <= 0 && e.c < (rage ? 6 : 4)) { e.k = 0.38; e.c++; var vx = (P.x - (e.lpx || P.x)) / Math.max(dt, 0.001), vy = (P.y - (e.lpy || P.y)) / Math.max(dt, 0.001); vx = clamp(vx, -260, 260); vy = clamp(vy, -260, 260);
          var tt = dist(ex, ey, P.x, P.y) / 260, px = P.x + vx * tt * 0.9, py = P.y + vy * tt * 0.9; aimed(ex, ey, 3, 0.09, 260, 1, null, px, py); e.anim = 'v_punch'; e.animT = 0.2; }
        e.lpx = P.x; e.lpy = P.y; return e.c >= (rage ? 6 : 4) && e.k <= -0.3;
      case 'laser':   // три луча с телеграфом; в ярости — вращаются
        if (e.c === 0) { e.c = 1; var base = angTo(ex, ey, P.x, P.y), n = rage ? 5 : 3; for (var i = 0; i < n; i++) G.lasers.push({ x: ex, y: ey, a: base + (i - (n - 1) / 2) * 0.55, t: 0.85, dur: 0.5, w: 6, spin: rage ? (i % 2 ? 0.35 : -0.35) : 0 }); S.warn(); e.anim = 'v_aura'; e.animT = 1.3; }
        return e.pt > 1.6;
      case 'chains':   // стена из цепей идёт по полю с разрывом
        e.k -= dt; if (e.k <= 0 && e.c < (rage ? 4 : 3)) { e.k = 0.9; e.c++; var horiz = e.c % 2 === 1, gapP = rnd(0.2, 0.8), gw = 50;
          if (horiz) { var gx = AX0 + (AX1 - AX0) * gapP; for (var x = AX0 + 8; x < AX1; x += 14) if (Math.abs(x - gx) > gw / 2) ebullet(x, AY0 + 4, 0, 105, 4.5, 1, { ghost: true, life: 4 }); }
          else { var gy = AY0 + (AY1 - AY0) * gapP, fromL = Math.random() < 0.5; for (var y = AY0 + 8; y < AY1; y += 14) if (Math.abs(y - gy) > gw / 2) ebullet(fromL ? AX0 + 4 : AX1 - 4, y, fromL ? 120 : -120, 0, 4.5, 1, { ghost: true, life: 6 }); }
          S.eshot(); e.anim = 'v_slam'; e.animT = 0.3; }
        return e.c >= (rage ? 4 : 3) && e.k <= -0.5;
      case 'homing':   // медленные красные сферы с самонаведением
        if (e.c === 0) { e.c = 1; for (var h = 0; h < (rage ? 8 : 6); h++) { var ha = h / (rage ? 8 : 6) * Math.PI * 2; ebullet(ex + Math.cos(ha) * 20, ey + Math.sin(ha) * 20, Math.cos(ha) * 70, Math.sin(ha) * 70, 5, 1, { home: 1.5, life: 3.6, grow: 6 }); } e.anim = 'v_summon'; e.animT = 0.6; S.eshot(); }
        return e.pt > 2.2;
      case 'mirror':   // встаёт зеркально Глебу и бьёт крестом
        e.k -= dt; if (e.k <= 0 && e.c < 3) { e.k = 0.75; e.c++; ring(e.x, e.y, 18, '#ff3040', 0.3); e.x = clamp(W - P.x, AX0 + 30, AX1 - 30); e.y = clamp(AY0 + AY1 - P.y, AY0 + 30, AY1 - 30); ring(e.x, e.y, 22, '#ff3040', 0.3); G.glitch = 0.15;
          for (var q = 0; q < 4; q++) { var qa = q * Math.PI / 2 + (e.c % 2 ? Math.PI / 4 : 0); for (var s = 0; s < 3; s++) ebullet(e.x, e.y, Math.cos(qa) * (140 + s * 30), Math.sin(qa) * (140 + s * 30), 4, 1); } e.anim = 'v_rdash'; e.animT = 0.3; S.eshot(); }
        return e.c >= 3 && e.k <= -0.4;
      case 'curtain':   // занавес сверху: дыра гуляет синусом — держись в ней
        if (e.pt < dt * 1.5) S.vrage(); e.k -= dt; if (e.k <= 0) { e.k = 0.16; e.c += 0.16; var hole = W / 2 + Math.sin(e.c * 1.15) * 190, hw = 42; for (var cx = AX0 + 6; cx < AX1; cx += 16) if (Math.abs(cx - hole) > hw) ebullet(cx, AY0 + 2, 0, 150, 3.5, 1, { ghost: true, life: 3 }); }
        e.anim = 'v_rage'; e.animT = 0.2; return e.pt > 4.2;
    }
    return true;
  }

  // ---------------------------------------------------------------- перерыв: улучшения и магазин
  function offerCards() {
    var P = G.P, pool = UPG.filter(function (u) { return !u.minus && u.ok(P); }), mp = UPG.filter(function (u) { return u.minus && u.ok(P); }); G.cards = shuffle(pool).slice(0, 3); G.cardIn = 0;
    if (mp.length && Math.random() < 0.4) G.cards[(Math.random() * G.cards.length) | 0] = mp[(Math.random() * mp.length) | 0];   // иногда — карта с минусом (сильнее, но с ценой)
  }
  function openUpgrade() { G.mode = 'upgrade'; G.mt = 0; G.upFrom = null; offerCards(); }
  // повышение уровня посреди боя (как в вампир-лайках): игра встаёт на паузу, выбор сразу; после — неуязвимость 0.8 с и толчок, чтобы не получить урон в первый же кадр
  function levelUpMenu() { trans('iris'); G.mode = 'upgrade'; G.mt = 0; G.upFrom = 'play'; offerCards(); }
  function levelUpDone() { var P = G.P; trans('iris', 0.34); G.mode = 'play'; G.mt = 0; G.upFrom = null; P.inv = Math.max(P.inv, 0.8); ring(P.x, P.y - 8, 70, '#50e8ff', 0.35);
    for (var i = 0; i < G.en.length; i++) { var e = G.en[i]; if (e.dead || e.boss) continue; var dx = e.x - P.x, dy = e.y - P.y, d = Math.hypot(dx, dy) || 1; if (d < 80) { e.x += dx / d * (80 - d); e.y += dy / d * (80 - d); } }
    for (var j = G.eb.length - 1; j >= 0; j--) { var b = G.eb[j]; if (Math.hypot(b.x - P.x, b.y - P.y) < 60) { ebBreak(b); rm(G.eb, j); } } }
  function pickCard(i) { var c = G.cards[i]; if (!c) return; c.apply(G.P); G.P.upd--; S.pick(); G.picked = { name: c.name, t: 0.8 }; if (G.P.upd > 0) { offerCards(); G.mt = 0; } else if (G.upFrom === 'play') levelUpDone(); else openShop(); }
  function rerU() { return 2 + G.lv + 2 * (G.P.rerUn || 0); } function rerS() { return 1 + G.lv + 2 * (G.P.rerSn || 0); }   // цена замены растёт с каждой заменой за забег и с уровнем — не сбрасывается
  function rerollCards() { var P = G.P, cost = rerU(); if (P.coins < cost) { S.deny(); msg(_L('НУЖНО $') + cost, 0.9); return; } P.coins -= cost; P.rerUn = (P.rerUn || 0) + 1; S.reroll(); offerCards(); }
  function openShop() { trans('iris'); G.mode = 'shop'; G.mt = 0; rollShop(); }
  function infl() { return (1 + 0.12 * (G.lv - 1)) * (1 + 0.04 * (G.P.buys || 0)) * (1 + 0.1 * (G.P.debt || 0)); }   // цены растут с уровнем и каждой покупкой
  function synOf(id) { var P = G.P, out = []; SYN.forEach(function (q) { if (P.syn[q.name]) return; var o = q.a === id ? q.b : q.b === id ? q.a : null; if (o && P.items[o]) out.push(q); }); return out; }
  function shopPrice(s) { var P = G.P;
    if (s.item) { var st = P.items[s.item.id] || 0; return Math.max(1, Math.round(s.item.price * (1 + 0.4 * st + 0.05 * st * st) * infl() * (synOf(s.item.id).some(function (q) { return !q.anti; }) ? 1.15 : 1))); }
    var k = s.sk; if (k.up) return Math.round(((SKILLS[P.skill].price || 22) + 7 * P.skLv) * infl()); if (k.craft) return Math.round(26 * infl()); return Math.round(SKILLS[k.skill].price * infl()); }
  function rollShop() {
    var P = G.P, pool = ITEMS.filter(function (it) { return !(it.unique && P.items[it.id]); }), pick = [], lv = G.lv;
    var TW = [0, 1, 0.75, lv >= 3 ? 0.12 + 0.06 * lv : 0.04, lv >= 4 ? 0.02 + 0.025 * lv : 0];   // редкие чаще к концу забега (как в Brotato)
    var wt = pool.map(function (it) { var w = TW[it.t || 1]; SYN.forEach(function (q) { var o = q.a === it.id ? q.b : q.b === it.id ? q.a : null; if (o && P.items[o] && !P.syn[q.name]) w *= q.anti ? 2 : 1.8; }); return w; });   // партнёр по связке (и конфликту) у тебя есть — предмет попадается чаще
    for (var n = 0; n < 4 && pool.length; n++) { var tot = 0, k; for (k = 0; k < wt.length; k++) tot += wt[k]; var r = Math.random() * tot; for (k = 0; k < wt.length - 1; k++) { r -= wt[k]; if (r <= 0) break; } pick.push(pool[k]); pool.splice(k, 1); wt.splice(k, 1); }
    G.shop = pick.map(function (it) { return { item: it, sold: false }; });
    var others = SK_BASE.filter(function (id) { return id !== P.skill; }), o1 = others[(Math.random() * others.length) | 0];
    if (!P.skill) { var o2 = others.filter(function (x) { return x !== o1; }); G.shop.push({ sk: { skill: o1 } }, { sk: { skill: o2[(Math.random() * o2.length) | 0] } }); }
    else { if (P.skLv < 3) G.shop.push({ sk: { skill: P.skill, up: true } }); var cr = SKILLS[P.skill].syn ? null : skSyn(P.skill, o1); G.shop.push({ sk: { skill: o1, craft: cr } }); }
    G.shopFx = 0.25;
  }
  function buy(i) {
    var P = G.P, s = G.shop[i]; if (!s || s.sold) return; var price = shopPrice(s);
    if (P.coins < price) { S.deny(); msg(_L('НЕ ХВАТАЕТ МОНЕТ'), 0.9); return; }
    P.coins -= price; s.sold = true; S.buy(); P.buys = (P.buys || 0) + 1;
    if (s.item) { var syn = synOf(s.item.id); s.item.apply(P); P.items[s.item.id] = (P.items[s.item.id] || 0) + 1;
      syn.forEach(function (q) { P.syn[q.name] = 1; if (q.once) q.once(P); msg((q.anti ? _L('КОНФЛИКТ: ') : _L('СИНЕРГИЯ: ')) + q.name, 1.6); if (q.anti) S.anti(); else S.synergy(); }); }
    else { var k = s.sk; if (k.up) P.skLv++; else if (k.craft) { P.skill = k.craft; msg(_L('СИНЕРГИЯ: ') + SKILLS[k.craft].name, 1.6); S.synergy(); } else { P.skill = k.skill; P.skLv = 1; }
      G.shop.forEach(function (o) { if (o.sk) o.sold = true; }); }
  }
  function rerollShop() { var P = G.P, cost = rerS(); if (P.coins < cost) { S.deny(); msg(_L('НУЖНО $') + cost, 0.9); return; } P.coins -= cost; P.rerSn = (P.rerSn || 0) + 1; S.reroll(); rollShop(); }
  // аксессуары: подобрал — пауза и выбор (один слот, как в первой части)
  function offerAcc(id) { if (!accOf(id)) return; trans('iris'); G.mode = 'acc'; G.mt = 0; G.accOffer = id; S.pick(); }
  function setAcc(P, id) {
    if (P.acc) { var o = accOf(P.acc); if (o) o.fx(P, -1); delete P.items[P.acc]; SYN.forEach(function (q) { if ((q.a === P.acc || q.b === P.acc) && !q.once) delete P.syn[q.name]; }); }
    P.acc = id || ''; if (!id) return; var syn = synOf(id); accOf(id).fx(P, 1); P.items[id] = 1;
    syn.forEach(function (q) { P.syn[q.name] = 1; if (q.once) q.once(P); msg((q.anti ? _L('КОНФЛИКТ: ') : _L('СИНЕРГИЯ: ')) + q.name, 1.6); if (q.anti) S.anti(); else S.synergy(); });
  }
  function accDone(take) { var P = G.P; if (take) { setAcc(P, G.accOffer); S.accGet(); msg(_L('АКСЕССУАР: ') + accOf(G.accOffer).name, 1.5); } else { S.move(); }
    G.accOffer = null; trans('iris', 0.34); G.mode = 'play'; G.mt = 0; P.inv = Math.max(P.inv, 0.8); for (var j = G.eb.length - 1; j >= 0; j--) { var b = G.eb[j]; if (Math.hypot(b.x - P.x, b.y - P.y) < 60) { ebBreak(b); rm(G.eb, j); } } }
  function nextLevel() { if (G.lv >= 10) return; startLevel(G.lv + 1); say(TXT.lv[G.lv], function () { G.mode = 'lvIntro'; G.mt = 0.0001; }); }

  // ---------------------------------------------------------------- диалог (как в «Бадди Комбат»: портреты с листа, побуквенно)
  var POR = { g: { n: [0, 3], a: [1, 4], s: [2, 6], w: [5, 24], m: [7, 25] }, b: { n: [8, 11], y: [12, 27], a: [14, 29], w: [10, 26], k: [15, 30], h: [13, 28] }, v: { n: [16, 18], r: [21, 18], x: [23, 18] } };
  function say(lines, cb) {
    if (!lines || !lines.length) { if (cb) cb(); return; }
    G.dlg = { lines: lines.map(function (l) { return /^[#@!]/.test(l) ? l.slice(2) : l; }), who: lines.map(function (l) { var c = l.charAt(0); return c === '@' ? 'g' : c === '!' ? 'v' : 'b'; }),
      emo: lines.map(function (l) { return /^[#@!]/.test(l) ? l.charAt(1) : 'n'; }), i: 0, n: 0, cb: cb || null, blip: 0 };
  }
  function dlgUpdate(dt) {
    var D = G.dlg, s = D.lines[D.i] || '';
    if (D.n < s.length) { D.n = Math.min(s.length, D.n + dt * 44); D.blip -= dt; if (D.blip <= 0) { D.blip = 0.06; S.blipW(D.who[D.i]); } }
    if (pressed.confirm || mouse.cl || pressed.jump) { if (D.n < s.length) D.n = s.length; else { D.i++; D.n = 0; if (D.i >= D.lines.length) { G.dlg = null; if (D.cb) D.cb(); } } }
  }

  // ---------------------------------------------------------------- обновление
  function update(dt) {
    G.t += dt; if (G.crt) { G.crt.t += dt; if (G.crt.mode === 'on' && G.crt.t > 0.5) G.crt = null; else if (G.crt && G.crt.mode === 'off' && G.crt.t > 0.55) { finish(); return; } }
    if (G.escHeld) { G.escT += dt; if (G.escT >= ESC_HOLD) { G.escHeld = false; G.escT = 0; exit(); return; } }
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt); if (G.flash > 0) G.flash -= dt; if (G.glitch > 0) G.glitch -= dt; if (G.msgT > 0) G.msgT -= dt; if (G.darkFlash > 0) G.darkFlash -= dt;
    if (G.trn) G.trn.t += dt; heartTick(dt);
    if (G.picked) { G.picked.t -= dt; if (G.picked.t <= 0) G.picked = null; }
    if (G.paused) { if (mouse.cl || pressed.confirm) { G.paused = false; music(G.lv ? (calmWanted() ? 'calm' : lvMusic(G.lv)) : 'menu'); } return; }
    musicTick(dt);
    if (G.mode === 'boot') { G.mt += dt; if (G.mt > 1.7 || mouse.cl || pressed.confirm) { trans('diag'); G.mode = 'title'; G.mt = 0; G.sel = 0; music('menu'); } return; }
    if (G.mode === 'title') { G.mt += dt; titleUpdate(); return; }
    if (G.dlg) { dlgUpdate(dt); return; }
    G.mt += dt;
    switch (G.mode) {
      case 'lvIntro': if (G.mt > 1.9) beginPlay(); fxTick(dt); break;
      case 'play': playTick(dt); break;
      case 'clear': fxTick(dt); dropsTick(dt); playerTick(dt); shotsTick(dt);
        if (G.mt > 1.7 && !G.drops.filter(function (d) { return d.k !== 'a'; }).length || G.mt > 3.5) { creditDrops(); G.P.upd++; G.P.hp = Math.min(G.P.maxHp, G.P.hp + TUNE.clearHeal);
          var ln = G.lv === 5 ? TXT.miniWin : [TXT.clear[(Math.random() * TXT.clear.length) | 0]]; say(ln, openUpgrade); G.mode = 'wait'; }
        break;
      case 'dead': fxTick(dt); if (G.mt > 1.5) { G.mode = 'wait'; var vk = G.lv === 10 && G.boss && G.boss.boss === 'voke'; say(vk ? TXT.vokeDeath : G.lv === 10 ? [TXT.death10[(Math.random() * TXT.death10.length) | 0]] : [TXT.death[(Math.random() * TXT.death.length) | 0]], function () { restartLevel(); if (G.lv === 1) say(TXT.lv[1]); }   /* музыку выберет musicTick — без вспышки боя перед репликой */); } break;
      case 'voke': fxTick(dt); G.glitch = Math.max(G.glitch, G.mt > 0.6 ? 0.05 : 0); if (G.mt > 1.8 && !G.vokeSaid) { G.vokeSaid = true; say(TXT.voke, function () { spawnVoke(false); G.mode = 'play'; G.mt = 0; }); } break;
      case 'winAnim': fxTick(dt); if (G.mt > 1.2) music('win'); if (G.mt > 2.2 && !G.winSaid) { G.winSaid = true; G.save.won = true; writeSave(); say(TXT.win, function () { trans('diag', 0.9); G.mode = 'end'; G.mt = 0; G.result = { won: true, level: 10 }; }); } break;   /* эмбиент победы играет и на финальном экране */
      case 'end': if (G.mt > 1 && (mouse.cl || pressed.confirm)) exit(); break;
      case 'upgrade': if (G.mt < 0.35) break; menuClick(); if (pressed.n1) pickCard(0); else if (pressed.n2) pickCard(1); else if (pressed.n3) pickCard(2); break;
      case 'acc': if (G.mt < 0.3) break; menuClick(); if (pressed.n1) accDone(true); else if (pressed.n2 || pressed.confirm) accDone(false); break;
      case 'shop': menuClick(); if (pressed.n1) buy(0); else if (pressed.n2) buy(1); else if (pressed.n3) buy(2); else if (pressed.n4) buy(3); else if (pressed.n5) buy(4); else if (pressed.n6) buy(5); else if (pressed.reroll) rerollShop(); else if (pressed.confirm) nextLevel(); break;
    }
  }
  function playTick(dt) {
    var L = G.L; G.playT += dt; if (G.bossIntro > 0) G.bossIntro -= dt; if (G.table) { G.table.t -= dt; if (G.table.t <= 0) G.table = null; }
    playerTick(dt); if (G.mode !== 'play') return;
    director(dt); portalsTick(dt); eventsTick(dt); enemiesTick(dt); if (G.mode !== 'play') return; shotsTick(dt); ebTick(dt); if (G.mode !== 'play') return; dropsTick(dt); hazardsTick(dt); fxTick(dt);
    if (L.goal === 'survive') G.goalT += dt;
    var cleared = L.goal === 'kill' ? G.kills >= L.n : L.goal === 'survive' ? G.goalT >= L.t : L.goal === 'mini' ? (G.boss && G.boss.dead) : false;
    if (cleared && G.mode === 'play') {
      G.mode = 'clear'; G.mt = 0; S.clear(); msg(_L('УРОВЕНЬ ПРОЙДЕН'), 1.6);
      for (var i = 0; i < G.en.length; i++) if (!G.en[i].dead) { G.en[i].dead = true; burst(G.en[i].x, G.en[i].y, 6, '#ffffff'); drop('c', G.en[i].x, G.en[i].y, 1); }
      G.portals.length = 0; G.eb.length = 0; G.lasers.length = 0; G.marks.length = 0; G.sh.length = 0;   // уровень пройден: пули гаснут сразу, сундуки и деревья отдают добычу, всё летит к Глебу
      while (G.chests.length) openChest(G.chests.pop()); while (G.trees.length) treeLoot(G.trees[0]);
      G.save.best = Math.max(G.save.best || 0, G.lv); writeSave();
    }
    else if (G.mode === 'play' && G.P.upd > 0 && !G.dlg && !(G.bossIntro > 0) && !G.levelUpGate) levelUpMenu();   // новый уровень Глеба — выбор сразу
  }
  function creditDrops() {   // что не долетело до перерыва — зачисляется, на экране под диалогом ничего не висит
    var P = G.P; for (var i = 0; i < G.drops.length; i++) { var d = G.drops[i]; if (d.k === 'c') P.coins += d.v; else if (d.k === 'x') gainXp(d.v); else if (d.k === 'h') P.hp = Math.min(P.maxHp, P.hp + (d.v >= 1 ? 2 : 1)); else if (d.k === 'a' && !P.acc && accOf(d.v)) { setAcc(P, d.v); S.accGet(); msg(_L('АКСЕССУАР: ') + accOf(d.v).name, 1.5); } }   /* не подобранный аксессуар при пустом слоте — надевается сам, а не пропадает */
    G.drops.length = 0; G.sh.length = 0; G.eb.length = 0; G.pools.length = 0; G.mines.length = 0; G.nums.length = 0; for (var j = G.fx.length - 1; j >= 0; j--) if (G.fx[j].k !== 'pt') rm(G.fx, j);
  }
  function fxTick(dt) {
    for (var i = G.fx.length - 1; i >= 0; i--) { var f = G.fx[i]; f.t -= dt; if (f.t <= 0) { rm(G.fx, i); continue; } if (f.k === 'pt') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= Math.pow(0.05, dt); f.vy *= Math.pow(0.05, dt); } else if (f.k === 'brk') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= Math.pow(0.08, dt); f.vy = f.vy * Math.pow(0.08, dt) + 260 * dt; f.a += f.va * dt; } }
    for (var j = G.nums.length - 1; j >= 0; j--) { var n = G.nums[j]; n.t -= dt; n.y -= dt * 30; if (n.t <= 0) G.nums.splice(j, 1); }
  }
  function titleUpdate() {
    var items = titleItems(); if (pressed.up) { G.sel = (G.sel + items.length - 1) % items.length; S.move(); } if (pressed.down) { G.sel = (G.sel + 1) % items.length; S.move(); }
    for (var i = 0; i < items.length; i++) { var y = 236 + i * 26; if (mouse.y > y - 4 && mouse.y < y + 18 && Math.abs(mouse.x - W / 2) < 140) { if (G.sel !== i && G.mouseMoved) { G.sel = i; S.move(); } if (mouse.cl) { titleGo(items[i].id); return; } } }
    if (pressed.confirm) titleGo(items[G.sel].id);
  }
  function titleItems() { var a = []; a.push({ id: 'new', t: _L('НОВАЯ ИГРА') }); a.push({ id: 'quit', t: _L('ВЫКЛЮЧИТЬ') }); return a; }
  function titleGo(id) {
    S.pick();
    if (id === 'quit') { exit(); return; }
    G.deaths = 0; newRun(0); say(TXT.intro.concat(TXT.lv[1]));
  }
  function menuClick() { if (!mouse.cl) return; for (var i = 0; i < G.btns.length; i++) { var b = G.btns[i]; if (mouse.x >= b[0] && mouse.x <= b[0] + b[2] && mouse.y >= b[1] && mouse.y <= b[1] + b[3]) { b[4](); return; } } }

  // ---------------------------------------------------------------- отрисовка
  // переходы: снимок последнего кадра рассыпается пиксельными блоками поверх нового экрана (логика ничего не ждёт)
  //  diag — блоки уходят по диагонали с лёгким падением (смена уровня, начало, финал); iris — кругом от центра (магазин, улучшения, аксессуар)
  var trC = null, trX = null, trR = null;
  function trans(kind, dur) { if (!bc) return; if (!trC) { trC = document.createElement('canvas'); trC.width = W; trC.height = H; trX = trC.getContext('2d'); trR = []; for (var q = 0; q < 2000; q++) trR.push(Math.random()); }
    trX.clearRect(0, 0, W, H); trX.drawImage(bc, 0, 0); G.trn = { t: 0, max: dur || (kind === 'iris' ? 0.42 : 0.62), k: kind || 'diag' }; if (kind === 'iris') S.transIn(); else S.trans(); }
  function drawTrans() { var T = G.trn; if (!T) return; var p = T.t / T.max; if (p >= 1) { G.trn = null; return; }
    var B = 16, nx = Math.ceil(W / B), ny = Math.ceil(H / B), cx = W / 2, cy = H / 2, rmax = Math.hypot(cx, cy), id = 0;
    for (var gy = 0; gy < ny; gy++) for (var gx = 0; gx < nx; gx++, id++) { var x = gx * B, y = gy * B, th;
      if (T.k === 'iris') th = Math.hypot(x + B / 2 - cx, y + B / 2 - cy) / rmax * 0.75 + trR[id % 2000] * 0.15; else th = (gx + gy) / (nx + ny) * 0.75 + trR[id % 2000] * 0.2;
      var q = Math.max(0, Math.min(1, (p - th) / 0.25)); if (q >= 1) continue;
      var s = Math.round(B * (1 - q)); if (s <= 0) continue; var dy = T.k === 'diag' ? Math.round(q * q * 18) : 0, o = (B - s) / 2;
      bx.drawImage(trC, x, y, B, B, Math.round(x + o), Math.round(y + o + dy), s, s); } }
  // мало здоровья (одно сердце): сердцебиение в такт трека (167 BPM — общие часы фаз, pcMusicA('beat')) и лёгкая красная виньетка по краям арены
  var HB_PER = 60 / 167, vigC = null;
  function lowHp() { var P = G.P; return !!(P && G.mode === 'play' && !G.paused && P.hp > 0 && P.hp <= 2); }
  function hbBeat() { var b = -1; try { b = opts && opts.music ? opts.music('beat') : -1; } catch (e) {} return b != null && b >= 0 ? b : (G.hbClock || 0); }
  function heartTick(dt) { if (!lowHp()) { G.hbN = null; G.hbA = Math.max(0, (G.hbA || 0) - dt * 2); return; }
    G.hbClock = (G.hbClock || 0) + dt; G.hbA = Math.min(1, (G.hbA || 0) + dt * 2);   /* плавно появляется и уходит */
    var n = Math.floor(hbBeat() / HB_PER); if (n !== G.hbN) { if (G.hbN != null && n % 2 === 0) S.heart(); G.hbN = n; } }   /* удар «тук-тук» — на каждую вторую долю */
  function hbPulse() { var ph = (hbBeat() % (2 * HB_PER)) / HB_PER; function env(x) { return x >= 0 ? Math.exp(-x * 7) : 0; } return Math.min(1, env(ph) + 0.6 * env(ph - 0.42)); }
  function drawVignette() { if (!(G.hbA > 0)) return;
    if (has2('vig0')) { var pu = hbPulse(), sm0 = bx.imageSmoothingEnabled; bx.imageSmoothingEnabled = false; bx.globalAlpha = G.hbA * 0.55; drawSpr('vig0', 0, TOP, 2); if (has2('vig1') && pu > 0.02) { bx.globalAlpha = G.hbA * pu; drawSpr('vig1', 0, TOP, 2); } bx.globalAlpha = 1; bx.imageSmoothingEnabled = sm0; return; }   /* нарисованная виньетка (prompts/27_vignette.md): фон + вспышка на удар */
    if (!vigC) { var vw = Math.ceil(W / 4), vh = Math.ceil(H / 4); vigC = document.createElement('canvas'); vigC.width = vw; vigC.height = vh; var v = vigC.getContext('2d'), id = v.createImageData(vw, vh);
      for (var y = 0; y < vh; y++) for (var x = 0; x < vw; x++) { var dx = (x + 0.5) / vw * 2 - 1, dy = (y + 0.5) / vh * 2 - 1, d = Math.max(Math.abs(dx), Math.abs(dy)) * 0.55 + Math.hypot(dx, dy) * 0.45, a = Math.max(0, Math.min(1, (d - 0.62) / 0.42));
        a = Math.round(a * a * 4) / 4; var o = (y * vw + x) * 4; id.data[o] = 255; id.data[o + 1] = 24; id.data[o + 2] = 48; id.data[o + 3] = Math.round(a * 255); }   /* 4 ступени — пиксельный край, а не мыльный градиент */
      v.putImageData(id, 0, 0); }
    var sm = bx.imageSmoothingEnabled; bx.imageSmoothingEnabled = false; bx.globalAlpha = G.hbA * (0.14 + 0.3 * hbPulse()); bx.drawImage(vigC, 0, TOP, W, H - TOP); bx.globalAlpha = 1; bx.imageSmoothingEnabled = sm; }
  function render() {
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over'; bx.imageSmoothingEnabled = false;
    bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H); G.btns = [];
    if (G.mode === 'boot') drawBoot(); else if (G.mode === 'title') drawTitle();
    else {
      var sx = 0, sy = 0; if (G.shake > 0) { sx = Math.round(rnd(-1, 1) * G.shake * 18); sy = Math.round(rnd(-1, 1) * G.shake * 18); }
      var PF = window.__bhaProf, q0 = PF ? performance.now() : 0; bx.setTransform(1, 0, 0, 1, sx, sy); drawWorld(); bx.setTransform(1, 0, 0, 1, 0, 0); drawVignette(); var q1 = PF ? performance.now() : 0;
      drawHud(); drawOverlay(); if (PF) { PF.w += q1 - q0; PF.h += performance.now() - q1; }
      if (G.flash > 0) { bx.globalAlpha = Math.min(0.5, G.flash * 2.5); bx.fillStyle = G.P && G.P.hurtT > 0 ? '#ff3040' : '#ffffff'; bx.fillRect(0, 0, W, H); bx.globalAlpha = 1; }
    }
    if (G.dlg) drawDlg();
    if (G.paused) { bx.globalAlpha = 0.7; bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H); bx.globalAlpha = 1; pxFrame(170, 130, 300, 96); txtC(_L('ПАУЗА'), W / 2, 146, '#ffffff', 3); txtC(_L('ЛКМ / ENTER — ДАЛЬШЕ'), W / 2, 184, '#9a9a9a', 1); txtC(_L('ДЕРЖИ ESC — ВЫКЛЮЧИТЬ'), W / 2, 200, '#9a9a9a', 1); }
    drawTrans();
    var PF2 = window.__bhaProf, q2 = PF2 ? performance.now() : 0; drawCursor(); output(); if (PF2) PF2.o += performance.now() - q2;
  }
  function drawBoot() { var t = G.mt; txt('BADDY-OS 3.0', 30, 40, '#9a9a9a', 1); if (t > 0.3) txt(_L('ЗАГРУЗКА АРЕНЫ...'), 30, 56, '#9a9a9a', 1); if (t > 0.7) txt(_L('НАЁМНИЧКОВ: 24  ·  УРОВНЕЙ: 10'), 30, 72, '#9a9a9a', 1); if (t > 1.1) txt(_L('ГЛЕБ ОБНАРУЖЕН.'), 30, 88, '#ff3040', 1); if (Math.floor(t * 3) % 2) bx.fillRect(30, 104, 6, 8); }
  var MBG = null;   /* кадры фона меню: tools/menu_bg/build_menu_bg.py (214x120 — крупный пиксель, рисуем без сглаживания) */
  function menuBg(t) { var D = window.__bhMenuBg; if (!D || !D.arena || !D.arena.length) return false;
    if (!MBG) MBG = D.arena.map(function (u) { var im = new Image(); im.src = u; return im; });
    var ms = (D._ms && D._ms.arena) || 220, im = MBG[Math.floor(t * 1000 / ms) % MBG.length]; if (!im.complete || !im.naturalWidth) return false;
    var sm = bx.imageSmoothingEnabled; bx.imageSmoothingEnabled = false; bx.drawImage(im, 0, 0, W, H); bx.imageSmoothingEnabled = sm; return true; }
  function drawTitle() {
    var t = G.mt; if (!menuBg(t)) drawBgGrid(0.5);   /* анимированный фон арены (js/bhmenu_bg.js: arena), без персонажей поверх */
    bx.globalAlpha = 0.5; bx.fillStyle = '#000'; bx.fillRect(0, 176, W, 120); bx.globalAlpha = 1;   /* под текстом — затемнение, чтобы читалось */
    if (!drawSpr('logo', W / 2 + (Math.random() < 0.03 ? rnd(-2, 2) : 0), 4, 1)) { txtC(_L('БАДДИ:'), W / 2, 60, '#ffffff', 3, true); txtC(_L('СМЕРТЕЛЬНАЯ АРЕНА'), W / 2, 92, Math.random() < 0.03 ? '#ffffff' : '#ff3040', 3, true); }
    txtC(_L('10 УРОВНЕЙ  ·  МИНИ-БОСС  ·  БАДДИ'), W / 2, 182, '#9a9a9a', 1);
    var items = titleItems(); for (var k = 0; k < items.length; k++) { var y = 240 + k * 26, on = G.sel === k; if (on) pxArrow(W / 2 - tw(items[k].t) / 2 - 10, y + 7, 1, '#ffd040'); txtC(items[k].t, W / 2, y, on ? '#ffd040' : '#ffffff', 2); }
    txtC(_L('WASD — БЕГ  ·  МЫШЬ — ПРИЦЕЛ  ·  ЛКМ — ОГОНЬ  ·  ПРОБЕЛ — ПРЫЖОК  ·  SHIFT — НАВЫК'), W / 2, 196, '#9a9a9a', 1);
    if (G.save.won) txtC(_L('ПРОЙДЕНО'), W / 2, 210, '#ffd040', 1);
  }
  var bgC = {};
  function drawBgGrid(a) { bx.fillStyle = '#0c0c0c'; for (var x = 0; x < W; x += 20) for (var y = 0; y < H; y += 20) if (((x + y) / 20) % 2 === 0) bx.fillRect(x, y, 1, 1); }
  function buildBg(n) {   // фон уровня: пол, рамка, декор комнаты, колонны — рисуется один раз
    if (bgC[n]) return bgC[n]; var L = LV[n], c = document.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H); var bi = BGI[n], art = bi && bi.complete && bi.naturalWidth;
    if (art) { x.imageSmoothingEnabled = false; x.drawImage(bi, AX0, AY0, AX1 - AX0, AY1 - AY0); if (L.dark) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(AX0, AY0, AX1 - AX0, AY1 - AY0); } }
    else {
    x.fillStyle = L.dark ? '#070707' : '#101010'; for (var gx = AX0; gx < AX1; gx += 16) for (var gy = AY0; gy < AY1; gy += 16) if (((gx + gy) >> 4) % 2 === 0) x.fillRect(gx, gy, 16, 16);
    x.fillStyle = '#1c1c1c'; for (var px = AX0; px < AX1; px += 32) x.fillRect(px, AY0, 1, AY1 - AY0); for (var py = AY0; py < AY1; py += 32) x.fillRect(AX0, py, AX1 - AX0, 1);
    var dc = L.deco; x.strokeStyle = '#2a2a2a'; x.lineWidth = 1;
    if (dc === 'pipes' || dc === 'factory') { for (var i = 0; i < 4; i++) { x.fillStyle = '#1a1a1a'; x.fillRect(AX0 + 4, AY0 + 20 + i * 80, AX1 - AX0 - 8, 4); x.fillStyle = '#262626'; x.fillRect(AX0 + 4, AY0 + 20 + i * 80, AX1 - AX0 - 8, 1); } }
    if (dc === 'boxes' || dc === 'shelves') { for (var b = 0; b < 10; b++) { var bxp = b % 2 ? AX0 + 4 : AX1 - 22, byp = AY0 + 10 + b * 30; x.strokeRect(bxp + 0.5, byp + 0.5, 16, 16); x.beginPath(); x.moveTo(bxp, byp); x.lineTo(bxp + 16, byp + 16); x.stroke(); } }
    if (dc === 'ring' || dc === 'arena') { x.strokeStyle = '#3a3a3a'; x.beginPath(); x.arc(W / 2, (AY0 + AY1) / 2, 120, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.arc(W / 2, (AY0 + AY1) / 2, 60, 0, Math.PI * 2); x.stroke(); if (dc === 'arena') { x.strokeStyle = '#3a1016'; x.beginPath(); x.arc(W / 2, (AY0 + AY1) / 2, 150, 0, Math.PI * 2); x.stroke(); } }
    if (dc === 'mirror') { x.fillStyle = '#161620'; for (var m = 0; m < 12; m++) x.fillRect(AX0 + 10 + m * 51, AY0 + 2, 30, 6); for (var m2 = 0; m2 < 12; m2++) x.fillRect(AX0 + 10 + m2 * 51, AY1 - 8, 30, 6); }
    if (dc === 'hall') { x.fillStyle = '#1a0a0c'; x.fillRect(W / 2 - 1, AY0, 2, AY1 - AY0); x.fillRect(AX0, (AY0 + AY1) / 2, AX1 - AX0, 2); }
    }
    // рамка поля: белая двойная
    x.fillStyle = '#ffffff'; x.fillRect(AX0 - 3, AY0 - 3, AX1 - AX0 + 6, 2); x.fillRect(AX0 - 3, AY1 + 1, AX1 - AX0 + 6, 2); x.fillRect(AX0 - 3, AY0 - 3, 2, AY1 - AY0 + 6); x.fillRect(AX1 + 1, AY0 - 3, 2, AY1 - AY0 + 6);
    x.fillStyle = '#4a4a4a'; x.fillRect(AX0 - 6, AY0 - 6, AX1 - AX0 + 12, 1); x.fillRect(AX0 - 6, AY1 + 5, AX1 - AX0 + 12, 1); x.fillRect(AX0 - 6, AY0 - 6, 1, AY1 - AY0 + 12); x.fillRect(AX1 + 5, AY0 - 6, 1, AY1 - AY0 + 12);
    (L.vents || []).forEach(function (v) { x.fillStyle = '#000'; x.fillRect(v[0] - 16, v[1] - 10, 32, 20); x.fillStyle = '#3a3a3a'; for (var k = 0; k < 6; k++) x.fillRect(v[0] - 14 + k * 5, v[1] - 8, 2, 16); x.strokeStyle = '#5a5a5a'; x.strokeRect(v[0] - 16.5, v[1] - 10.5, 33, 21); });
    if (bi && !art) return c;   // фон ещё грузится — не кэшируем
    return (bgC[n] = c);
  }
  function rawSpr(nm, x, y, w, h) { var r = ART2[nm]; bx.drawImage(art2Img, r[0], r[1], r[2], r[3], Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function drawObst() {   // колонны без растяжения: у трубы/колонны середина спрайта повторяется, торцы родные; ящики и столбы — кучкой в родном размере
    var O = G.L.obst; for (var i = 0; i < O.length; i++) { var o = O[i];
      bx.globalAlpha = 0.5; bx.fillStyle = '#000'; bx.fillRect(o[0] + 3, o[1] + 4, o[2], o[3]); bx.globalAlpha = 1;
      if (has2('pr_pillar')) {
        if (o[2] > o[3] * 2) { slice9('pr_pipe', o[0], Math.round(o[1] + (o[3] - ART2.pr_pipe[3]) / 2), o[2]); continue; }   // труба: длина — повтор ровного участка
        if (o[3] > o[2] * 2) { slice9('pr_column', Math.round(o[0] + (o[2] - ART2.pr_column[2]) / 2), o[1], o[3]); continue; }   // колонна: ствол с тремя полосками повторяется
        var nm = (i + G.lv) % 2 ? 'pr_crate' : 'pr_pillar', cols = Math.max(1, Math.round(o[2] / ART2[nm][2]));   // ящики/столбы — рядком в родную ширину, высота набирается ровной полосой
        for (var cx2 = 0; cx2 < cols; cx2++) { var nm2 = cols > 1 && cx2 % 2 ? (nm === 'pr_crate' ? 'pr_pillar' : 'pr_crate') : nm, w2 = ART2[nm2][2]; slice9(nm2, Math.round(o[0] + (cols > 1 ? cx2 * (o[2] - w2) / (cols - 1) : (o[2] - w2) / 2)), o[1], o[3]); }
        continue; }
      bx.fillStyle = '#2c2c2c'; bx.fillRect(o[0], o[1] + 6, o[2], o[3] - 6); bx.fillStyle = '#000'; bx.fillRect(o[0], o[1], o[2], 6); bx.fillStyle = '#ffffff'; bx.fillRect(o[0], o[1], o[2], 1); bx.fillRect(o[0], o[1], 1, o[3]); bx.fillRect(o[0] + o[2] - 1, o[1], 1, o[3]); bx.fillRect(o[0], o[1] + o[3] - 1, o[2], 1); bx.fillStyle = '#6a6a6a'; bx.fillRect(o[0] + 1, o[1] + 6, o[2] - 2, 1); }
  }
  // где у спрайта ровная полоса, которая повторяется без шва (найдено по пикселям): [ось, начало, конец)
  var LOOP = { pr_column: [1, 13, 20], pr_pipe: [0, 13, 21], pr_pillar: [1, 16, 18], pr_crate: [1, 19, 23] };
  function slice9(nm, x, y, len) { var r = ART2[nm], L = LOOP[nm], I = art2Img, q, n; if (!L) { bx.drawImage(I, r[0], r[1], r[2], r[3], x, y, r[2], r[3]); return; }
    var full = L[0] ? r[3] : r[2], a = L[1], b = L[2], m = b - a, tail = full - b; len = Math.max(len, a + tail);
    if (L[0]) { bx.drawImage(I, r[0], r[1], r[2], a, x, y, r[2], a); for (q = a; q < len - tail; q += m) { n = Math.min(m, len - tail - q); bx.drawImage(I, r[0], r[1] + a, r[2], n, x, y + q, r[2], n); } bx.drawImage(I, r[0], r[1] + b, r[2], tail, x, y + len - tail, r[2], tail); }
    else { bx.drawImage(I, r[0], r[1], a, r[3], x, y, a, r[3]); for (q = a; q < len - tail; q += m) { n = Math.min(m, len - tail - q); bx.drawImage(I, r[0] + a, r[1], n, r[3], x + q, y, n, r[3]); } bx.drawImage(I, r[0] + b, r[1], tail, r[3], x + len - tail, y, tail, r[3]); } }
  // пиксельные заготовки кодом (пока нет листа props2): дерево и сундук — чёрное тело, белая обводка 1 px, цвет только акцентом
  var pxC = {};
  function pxArt(key, w, h, inside, accent) { if (pxC[key]) return pxC[key]; var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'), m = [], i, j;
    for (j = 0; j < h; j++) { m[j] = []; for (i = 0; i < w; i++) m[j][i] = inside(i, j); }
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) { if (!m[j][i]) continue; var edge = !(m[j - 1] && m[j - 1][i]) || !(m[j + 1] && m[j + 1][i]) || !m[j][i - 1] || !m[j][i + 1]; x.fillStyle = edge ? '#ffffff' : accent(i, j) || '#000000'; x.fillRect(i, j, 1, 1); }
    return (pxC[key] = c); }
  function treeImg(fl) { return pxArt('tree' + (fl ? 'w' : ''), 26, 34, function (i, j) { function cir(cx, cy, r) { return (i - cx) * (i - cx) + (j - cy) * (j - cy) <= r * r; } return cir(13, 10, 9) || cir(7, 15, 6.5) || cir(19, 15, 6.5) || (i >= 11 && i <= 15 && j >= 18 && j <= 32) || (j >= 31 && j <= 33 && i >= 8 && i <= 18); },
    function (i, j) { if (fl) return '#ffffff'; if (j < 22 && ((i * 7 + j * 13) % 11 === 0)) return '#65ff9a'; if (j >= 22 && j < 31 && i === 13 && j % 3 === 0) return '#8a5a2a'; return null; }); }
  function chestImg() { return pxArt('chest', 18, 14, function (i, j) { return i >= 1 && i <= 16 && j >= 1 && j <= 13 && !(j === 1 && (i === 1 || i === 16)); },
    function (i, j) { if (j === 5) return '#ffd040'; if ((i === 8 || i === 9) && j >= 5 && j <= 8) return '#ffd040'; return null; }); }
  function drawTree(tr) { if (tr.t < 0.5 && has2('pr_sprout0')) { shadow(tr.x, tr.y - 2, 12); drawSpr('pr_sprout' + (tr.t < 0.25 ? 0 : 1), tr.x, tr.y, 1); return; }   /* «росток»: дерево вырастает за полсекунды */
    var sk = tr.sh > 0 ? Math.round(Math.sin(G.t * 60) * 1.5) : 0; shadow(tr.x, tr.y - 2, 22); if (has2('pr_tree0')) { drawSpr(tr.sh > 0 ? 'pr_tree1' : 'pr_tree0', tr.x + sk, tr.y, 1, false, tr.fl > 0 ? '#ffffff' : null); return; } bx.drawImage(treeImg(tr.fl > 0), Math.round(tr.x - 13 + sk), Math.round(tr.y - 33)); }
  function drawChest(C) { var bob = Math.round(Math.sin(C.t * 4) * 1), img = has2('pr_chest') ? null : chestImg(); shadow(C.x, C.y - 1, 18); if (img) bx.drawImage(img, Math.round(C.x - 9), Math.round(C.y - 14 + bob)); else drawSpr('pr_chest', C.x, C.y + bob, 1);
    if (Math.floor(G.t * 3) % 2) { bx.fillStyle = '#ffd040'; bx.fillRect(Math.round(C.x + 7), Math.round(C.y - 17 + bob), 1, 1); } }
  // спрайтовые замены векторных колец/линий (лист fx3): пока листа нет — старая отрисовка кодом
  function ringSpr(nm, x, y, r, col, al) { if (!has2(nm)) return false; var R = ART2[nm]; if (al != null) bx.globalAlpha = al; drawSpr(nm, x, y, Math.max(0.25, 2 * r / R[2]), false, col || null); if (al != null) bx.globalAlpha = 1; return true; }
  function tileSpr(nm, x1, y1, x2, y2, k, col, al) {   // лента из повторов спрайта вдоль линии — без растяжения
    if (!has2(nm)) return false; var s0 = sprite(nm, k || 1, false, col || null); if (!s0) return false; var L = Math.hypot(x2 - x1, y2 - y1), st = Math.max(2, s0.w - 1);
    bx.save(); bx.translate(Math.round(x1), Math.round(y1)); bx.rotate(Math.atan2(y2 - y1, x2 - x1)); if (al != null) bx.globalAlpha = al;
    for (var q = 0; q < L; q += st) { var n = Math.min(s0.w, L - q); bx.drawImage(s0.c, 0, 0, n, s0.h, Math.round(q), Math.round(-s0.ay), n, s0.h); }
    bx.restore(); return true; }
  function drawEliteAura(e, fy) {   // элита: пульсирующее цветное пятно под ногами, кольцо и искры вверх — видно издалека
    var col = ELITE[e.elite].col, pr = Math.round(e.r * 1.5 + Math.sin(G.t * 5 + e.wob) * 2), k;
    if (has2('fx_elite0')) { bx.globalAlpha = 0.85; drawSpr('fx_elite' + (Math.floor(G.t * 5 + e.wob) % 2), e.x, fy, Math.max(0.4, e.r * 3.2 / ART2.fx_elite0[2]), false, '!' + col); bx.globalAlpha = 1; if (Math.random() < 0.25) G.fx.length < 260 && G.fx.push({ k: 'pt', x: e.x + rnd(-e.r, e.r), y: fy - rnd(0, 4), vx: 0, vy: -rnd(20, 45), t: 0.5, col: col }); return; }
    bx.globalAlpha = 0.45; bx.fillStyle = col; for (var dq = -pr; dq <= pr; dq += 2) for (var dw = -pr; dw <= pr; dw += 2) if (dq * dq + dw * dw * 4 < pr * pr && ((dq + dw + Math.floor(G.t * 6) * 2) >> 1) % 2 === 0) bx.fillRect(Math.round(e.x + dq), Math.round(fy + dw * 0.5), 2, 2);
    bx.globalAlpha = 1; pxArc(e.x, e.y - (e.hy || 0), e.r + 5 + Math.sin(G.t * 6) * 1.5, 0, Math.PI * 2, col, 1);
    if (Math.random() < 0.25) G.fx.length < 260 && G.fx.push({ k: 'pt', x: e.x + rnd(-e.r, e.r), y: fy - rnd(0, 4), vx: 0, vy: -rnd(20, 45), t: 0.5, col: col });
    if (e.elite === 'executioner' && Math.floor(G.t * 4) % 2) { var hx = Math.round(e.x), hy = Math.round(e.y - (e.hy || 0) * 2 - e.r - 12); bx.fillStyle = col; for (k = -2; k <= 2; k++) { bx.fillRect(hx + k, hy + k, 1, 1); bx.fillRect(hx + k, hy - k, 1, 1); } }
  }
  var drawList = [];
  // свет от Глеба: пол вокруг него виден, к углам темнеет (ступеньками, как остальная картинка)
  var lampC = null;
  function lampPool(P) {
    if (!P) return; if (!lampC) { lampC = document.createElement('canvas'); lampC.width = lampC.height = 300; var q = lampC.getContext('2d'); for (var r = 150; r > 0; r -= 15) { q.fillStyle = 'rgba(150,170,200,0.022)'; q.beginPath(); q.arc(150, 150, r, 0, 7); q.fill(); } }
    var f = 1 + 0.02 * Math.sin(G.t * 7) + 0.012 * Math.sin(G.t * 23), w = Math.round(300 * f), h = Math.round(w * 0.8); bx.globalCompositeOperation = 'lighter'; bx.drawImage(lampC, Math.round(P.x - w / 2), Math.round(P.y - h / 2), w, h); bx.globalCompositeOperation = 'source-over';
  }
  function drawWorld() {
    var P = G.P, L = G.L, i;
    bx.drawImage(buildBg(G.lv), 0, 0); lampPool(P);
    for (i = 0; i < G.pools.length; i++) { var pl = G.pools[i]; if ((pl.k === 'toxic' || pl.k === 'prism') && has2('fx_pool')) { bx.globalAlpha = Math.min(0.75, pl.t * 0.6); drawSpr('fx_pool', pl.x, pl.y, Math.max(0.2, 2 * pl.r * Math.min(1, pl.t) / ART2.fx_pool[2]), (i % 2) === 1, pl.k === 'toxic' ? '#7ad040' : ['#ff3040', '#ffd040', '#65ff9a', '#50e8ff', '#c890ff'][(i + Math.floor(G.t * 8)) % 5]); bx.globalAlpha = 1; continue; }
      if (pl.k === 'toxic' || pl.k === 'prism') { bx.globalAlpha = Math.min(0.55, pl.t * 0.5); bx.fillStyle = pl.k === 'toxic' ? '#5aa02a' : ['#ff3040', '#ffd040', '#65ff9a', '#50e8ff', '#c890ff'][(i + Math.floor(G.t * 8)) % 5]; var pr2 = Math.round(pl.r * Math.min(1, pl.t)); for (var dq = -pr2; dq <= pr2; dq += 2) for (var dw = -pr2; dw <= pr2; dw += 2) if (dq * dq + dw * dw * 2 < pr2 * pr2 && ((dq + dw) >> 1) % 2 === 0) bx.fillRect(Math.round(pl.x + dq), Math.round(pl.y + dw * 0.6), 2, 2); bx.globalAlpha = 1; continue; } if (has2('pr_slime')) { bx.globalAlpha = Math.min(1, pl.t); rawSpr(pl.k === 'slag' ? 'pr_slag' : 'pr_slime', pl.x - pl.r, pl.y - pl.r * 0.65, pl.r * 2, pl.r * 1.3); bx.globalAlpha = 1; continue; } bx.globalAlpha = Math.min(1, pl.t); bx.fillStyle = pl.k === 'slag' ? '#5a1e08' : '#1f4a14'; bx.beginPath(); bx.ellipse(pl.x, pl.y, pl.r, pl.r * 0.6, 0, 0, Math.PI * 2); bx.fill(); bx.globalAlpha = 1; }
    G.vents.forEach(function (v) { if (has2('pr_vent')) rawSpr(v.st === 'hiss' && Math.floor(G.t * 12) % 2 ? 'pr_ventHot' : 'pr_vent', v.x - 19, v.y - 13, 38, 26);   /* решётка пара — спрайт; красная — вот-вот ударит */
      if (v.st === 'hiss') { if (Math.floor(G.t * 12) % 2 && !has2('pr_ventHot')) { bx.strokeStyle = '#ff3040'; bx.strokeRect(v.x - 18.5, v.y - 12.5, 37, 25); } if (has2('fx_hiss0')) drawSpr('fx_hiss' + (Math.floor(G.t * 8) % 2), v.x, v.y + 2, 1); else for (var k = 0; k < 3; k++) { bx.fillStyle = '#9a9a9a'; bx.fillRect(v.x + rnd(-12, 12), v.y - rnd(0, 14), 2, 2); } }
      if (v.st === 'blast' && has2('fx_steam0')) { drawSpr('fx_steam' + Math.min(2, Math.floor((1 - v.t / 0.65) * 3)), v.x, v.y - 14, 1); }
      else if (v.st === 'blast') { bx.globalAlpha = 0.75; bx.fillStyle = '#d8d8d8'; for (var q = 0; q < 14; q++) { var a = Math.random() * Math.PI * 2, r = Math.random() * 34; bx.fillRect(v.x + Math.cos(a) * r - 3, v.y + Math.sin(a) * r * 0.7 - 3 - (1 - v.t / 0.65) * 10, 6, 6); } bx.globalAlpha = 1; pxArc(v.x, v.y, 34, 0, Math.PI * 2, '#ffffff', 1); } });
    for (i = 0; i < G.mines.length; i++) { var mn = G.mines[i], blink = Math.floor(G.t * 4 + i) % 2; if (drawSpr('fx_mine' + blink, mn.x, mn.y, 1)) continue; bx.fillStyle = '#000'; bx.fillRect(Math.round(mn.x) - 4, Math.round(mn.y) - 3, 8, 6); bx.fillStyle = '#9a9a9a'; bx.fillRect(Math.round(mn.x) - 3, Math.round(mn.y) - 2, 6, 4); bx.fillStyle = blink ? '#ff3040' : '#5a1010'; bx.fillRect(Math.round(mn.x) - 1, Math.round(mn.y) - 1, 2, 2); }
    if (G.tur) { var T = G.tur, tfl = Math.cos(T.a || 0) < 0, rx = T.rec > 0 ? -Math.cos(T.a || 0) * 2 : 0, ry = T.rec > 0 ? -Math.sin(T.a || 0) * 2 : 0, ts = sprite('fx_tur' + (T.rec > 0 ? 1 : 0), 1, tfl); shadow(T.x, T.y - 1, T.jy > 4 ? 10 : 14);
      var tjf = T.hop > 0 ? (T.hop > 0.24 ? 0 : T.hop > 0.08 ? 1 : 2) : T.land > 0 ? 2 : -1;   /* прыжок: присед с выхлопом → полёт → приземление */
      if (tjf >= 0 && has2('fx_tj0')) { drawSpr('fx_tj' + tjf, T.x, T.y + 1 - T.jy, 1, T.hx1 < T.hx0); } else
      if (ts) { var tw2 = ts.w * (2 - (T.sq || 1)), th2 = ts.h * (T.sq || 1); bx.drawImage(ts.c, Math.round(T.x + rx - ts.ax * (2 - (T.sq || 1))), Math.round(T.y - 8 - T.jy + ry - ts.ay * (T.sq || 1) + ts.ay - ts.ay), Math.round(tw2), Math.round(th2)); }
      else if (!drawSpr('pr_drone', T.x + rx, T.y - 6 - T.jy + ry, 1, tfl, '#ffd040')) { bx.fillStyle = '#000'; bx.fillRect(Math.round(T.x) - 6, Math.round(T.y - T.jy) - 10, 12, 10); bx.fillStyle = '#ffd040'; bx.fillRect(Math.round(T.x) - 4, Math.round(T.y - T.jy) - 8, 8, 6); } }
    for (i = 0; i < G.marks.length; i++) { var M = G.marks[i]; if (M.cx != null) { var mk = 1 - M.t / M.max; if (!ringSpr('fx_mark' + (Math.floor(G.t * 14) % 2), M.cx, M.cy, M.r)) pxArc(M.cx, M.cy, M.r, 0, Math.PI * 2, Math.floor(G.t * 14) % 2 ? '#ff6a30' : '#ffd040', 1); if (!ringSpr('fx_ring', M.cx, M.cy, Math.max(3, M.r * mk))) pxArc(M.cx, M.cy, M.r * mk, 0, Math.PI * 2, '#ffffff', 1); var my3 = M.cy - (1 - mk) * 160; if (!drawSpr('fx_meteor', M.cx, my3, 1) && !drawSpr('fx_boom0', M.cx, my3, 0.5)) { bx.fillStyle = '#ff6a30'; bx.fillRect(Math.round(M.cx) - 4, Math.round(my3) - 4, 8, 8); } continue; } if (Math.floor(G.t * 14) % 2) { bx.globalAlpha = 0.18; bx.fillStyle = '#ff3040'; bx.fillRect(M.x + 1, AY0, M.w - 2, AY1 - AY0); bx.globalAlpha = 1; } bx.fillStyle = '#ff3040'; bx.fillRect(M.x + 1, AY0, M.w - 2, 2); }
    drawObst();
    for (i = 0; i < G.portals.length; i++) { var p = G.portals[i], k2 = 1 - p.t / (p.t0 || 0.9); if (has2('fx_portal0')) { drawSpr('fx_portal' + (Math.floor(G.t * 10 + i) % 6), p.x, p.y, (0.4 + 0.6 * Math.min(1, k2 * 1.6)) * (p.sc || 1), false, p.col && p.col !== '#ffffff' ? p.col : p.elite ? '#ffd040' : null); if (p.vis && Math.random() < 0.5) G.fx.length < 260 && G.fx.push({ k: 'pt', x: p.x + rnd(-30, 30), y: p.y - rnd(0, 6), vx: 0, vy: -rnd(30, 70), t: 0.5, col: p.col || '#ffffff' }); continue; } pxArc(p.x, p.y, 4 + k2 * 10, 0, Math.PI * 2, p.elite ? '#ffd040' : '#ff3040', 1); pxArc(p.x, p.y, 14 - k2 * 6, G.t * 4, G.t * 4 + 4, '#ffffff', 1); }
    for (i = 0; i < G.drops.length; i++) { var d = G.drops[i]; if (d.t > 11 && Math.floor(d.t * 8) % 2) continue;
      if (d.k === 'c') { if (!drawSpr('ui_coin', d.x, has2('ui_coin') ? d.y : d.y + 6, 0.75)) { bx.fillStyle = '#ffd040'; bx.fillRect(d.x - 2, d.y - 2, 4, 4); } }
      else if (d.k === 'x' && has2('pr_xp0')) drawSpr((d.v > 5 ? 'pr_xpB' : 'pr_xp') + (Math.floor(G.t * 5 + i) % 2), d.x, d.y, 1);
      else if (d.k === 'x') { var sz = d.v > 5 ? 3 : 2; bx.fillStyle = '#50e8ff'; bx.fillRect(d.x - sz, d.y, sz * 2 + 1, 1); bx.fillRect(d.x, d.y - sz, 1, sz * 2 + 1); }
      else { if (!drawSpr('ui_heart', d.x, has2('ui_heart') ? d.y : d.y + 7, 0.75)) { bx.fillStyle = '#ff3040'; bx.fillRect(d.x - 3, d.y - 3, 6, 6); } } }
    for (i = 0; i < G.chests.length; i++) drawChest(G.chests[i]);
    for (i = 0; i < G.drops.length; i++) { var ad = G.drops[i]; if (ad.k !== 'a' || (ad.t > 14 && Math.floor(ad.t * 8) % 2)) continue; var ab = Math.round(Math.sin(G.t * 4 + i) * 2); if (!ringSpr('fx_ring', ad.x, ad.y, 9 + Math.sin(G.t * 6) * 1.5, '!#c890ff')) pxArc(ad.x, ad.y, 9 + Math.sin(G.t * 6) * 1.5, 0, Math.PI * 2, '#c890ff', 1);
      if (!drawSpr('ic_i_' + ad.v, ad.x, ad.y - 2 + ab, 0.55)) { bx.fillStyle = '#c890ff'; bx.fillRect(Math.round(ad.x) - 3, Math.round(ad.y) - 3 + ab, 6, 6); } if (Math.random() < 0.1) G.fx.length < 260 && G.fx.push({ k: 'pt', x: ad.x + rnd(-6, 6), y: ad.y, vx: 0, vy: -30, t: 0.4, col: '#c890ff' }); }
    // существа и деревья по глубине
    drawList.length = 0; for (i = 0; i < G.en.length; i++) if (!G.en[i].dead) drawList.push(G.en[i]); for (i = 0; i < G.trees.length; i++) drawList.push(G.trees[i]); drawList.push(P); drawList.sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < drawList.length; i++) { var o = drawList[i]; if (o === P) drawPlayer(); else if (o.type) { if (o.dig) drawDigging(o); else if (o.dg) drawDodging(o); else drawEnemy(o); } else drawTree(o); }
    var purp = P.homing ? '#c890ff' : null;   /* ФИОЛЕТОВЫЙ ГЛАЗ красит пули — видно, что они наводятся */
    for (i = 0; i < G.sh.length; i++) { var s = G.sh[i]; if (has2('fx_pb0')) { bx.save(); bx.translate(Math.round(s.x), Math.round(s.y)); bx.rotate(Math.atan2(s.vy, s.vx)); drawSpr('fx_pb' + (Math.floor(G.t * 16) % 2), 0, 0, Math.max(0.7, s.r / 4), false, purp && !s.shard ? '!' + purp : null); bx.restore(); continue; } bx.fillStyle = purp && !s.shard ? purp : '#50e8ff'; var r = Math.max(1.5, s.r * 0.75) | 0; bx.fillRect(Math.round(s.x - r), Math.round(s.y - r), r * 2, r * 2); bx.globalAlpha = 0.45; bx.fillRect(Math.round(s.x - s.vx * 0.02 - r / 2), Math.round(s.y - s.vy * 0.02 - r / 2), r, r); bx.globalAlpha = 1; }
    drawEB();
    for (i = 0; i < G.lasers.length; i++) { var Lz = G.lasers[i], len = 800, ex = Lz.x + Math.cos(Lz.a) * len, ey = Lz.y + Math.sin(Lz.a) * len;
      if (!Lz.fired) { if (Math.floor(G.t * 16) % 2 || Lz.tele) { var tcol = Lz.tele ? '#ffffff' : '#ff3040'; if (has2('fx_tele0')) { var te = beamEnd(Lz.x, Lz.y, Lz.a); tileSpr('fx_tele' + (Math.floor(G.t * 12) % 2), Lz.x, Lz.y, te[0], te[1], 1, '!' + tcol, 0.75); } else pxBeam(Lz.x, Lz.y, Lz.a, 1, tcol, 0.6, 4); } }   /* телеграф — пунктир (спрайт fx4, нет — пикселями кодом) */
      else if (!Lz.tele && has2('fx_laser')) { var lw2 = (Lz.w || 6) * 2 * (0.85 + Math.random() * 0.25), lt = 760, lc = Math.cos(Lz.a), ls = Math.sin(Lz.a); if (lc > 0.001) lt = Math.min(lt, (AX1 + 4 - Lz.x) / lc); if (lc < -0.001) lt = Math.min(lt, (AX0 - 4 - Lz.x) / lc); if (ls > 0.001) lt = Math.min(lt, (AY1 + 4 - Lz.y) / ls); if (ls < -0.001) lt = Math.min(lt, (AY0 - 4 - Lz.y) / ls);
        tileSpr('fx_laser', Lz.x, Lz.y, Lz.x + lc * lt, Lz.y + ls * lt, Math.max(0.5, lw2 / ART2.fx_laser[3])); if (!drawSpr('fx_flare', Lz.x, Lz.y, 1)) drawSpr('fx_flash', Lz.x, Lz.y + 20, 0.6, false, '#ff3040'); }   /* лазер — лентой спрайта до края арены */
      else if (!Lz.tele) { var lw = Math.round((Lz.w || 6) * 2 * (0.8 + Math.random() * 0.3)); pxBeam(Lz.x, Lz.y, Lz.a, lw + 4, '#3a0008', 0.8, 0); pxBeam(Lz.x, Lz.y, Lz.a, lw, '#ff3040', 1, 0); pxBeam(Lz.x, Lz.y, Lz.a, Math.max(2, lw >> 2), '#ffffff', 1, 0); drawSpr('fx_flash', Lz.x, Lz.y + 20, 0.6, false, '#ff3040'); } }
    for (i = 0; i < G.fx.length; i++) { var f = G.fx[i];
      if (f.k === 'pt' && has2('fx_pt0')) { if (f.t0 == null) f.t0 = f.t; var pl = f.t / (f.t0 || 1); drawSpr((f.col === '#ffd040' || f.col === '#ffffff') && pl > 0.5 ? 'fx_spark' : pl > 0.6 ? 'fx_pt0' : pl > 0.3 ? 'fx_pt1' : 'fx_pt2', f.x + 1, f.y + 1, 1, false, '!' + f.col); }   /* частица: целая -> распадается -> точка; яркие (монеты, искры) сначала крестиком */
      else if (f.k === 'pt') { bx.fillStyle = f.col; bx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2); }
      else if (f.k === 'anim') { drawSpr(f.nm + Math.min(f.n - 1, Math.floor((1 - f.t / f.max) * f.n)), f.x, f.y, f.s); }
      else if (f.k === 'zap' && has2('fx_zap0')) { var zf = 'fx_zap' + (Math.floor(G.t * 30) % 2), zx = f.x, zy = f.y, zn2 = Math.max(2, Math.round(dist(f.x, f.y, f.x2, f.y2) / 18)); for (var zj = 1; zj <= zn2; zj++) { var zt2 = zj / zn2, nx2 = f.x + (f.x2 - f.x) * zt2 + (zj < zn2 ? rnd(-5, 5) : 0), ny2 = f.y + (f.y2 - f.y) * zt2 + (zj < zn2 ? rnd(-5, 5) : 0); tileSpr(zf, zx, zy, nx2, ny2, 1); zx = nx2; zy = ny2; } }   /* молния — лентой спрайта по ломаной */
      else if (f.k === 'zap') { bx.fillStyle = Math.floor(G.t * 30) % 2 ? '#ffffff' : '#9fe8ff'; var zl = dist(f.x, f.y, f.x2, f.y2), zn = Math.max(2, Math.round(zl / 8)), px = f.x, py = f.y; for (var zi = 1; zi <= zn; zi++) { var zt = zi / zn, qx = f.x + (f.x2 - f.x) * zt + (zi < zn ? rnd(-5, 5) : 0), qy = f.y + (f.y2 - f.y) * zt + (zi < zn ? rnd(-5, 5) : 0), st = Math.max(1, Math.round(dist(px, py, qx, qy) / 2)); for (var zs = 0; zs < st; zs++) bx.fillRect(Math.round(px + (qx - px) * zs / st), Math.round(py + (qy - py) * zs / st), 2, 2); px = qx; py = qy; } }
      else if (f.k === 'brk') { var bk = f.t / f.max; bx.globalAlpha = Math.min(1, bk * 1.6); bx.save(); bx.translate(Math.round(f.x), Math.round(f.y)); bx.rotate(Math.round(f.a / (Math.PI / 4)) * (Math.PI / 4)); var bs = bk > 0.5 ? 1 : 0.5 + bk; bx.drawImage(f.c, f.sx, f.sy, f.sw, f.sh, -f.sw * bs / 2, -f.sh * bs / 2, Math.max(1, Math.round(f.sw * bs)), Math.max(1, Math.round(f.sh * bs))); bx.restore(); bx.globalAlpha = 1; }   /* кусочек пули: повороты шагом 45° — пиксели не плывут */
      else if (f.k === 'ring') { var wk = 1 - f.t / f.max, wr = f.r * (1.2 - f.t / f.max * 0.6); if (!(has2('fx_wave0') && ringSpr('fx_wave' + Math.min(3, Math.floor(wk * 4)), f.x, f.y, wr, f.col && f.col !== '#ffffff' ? '!' + f.col : null))) pxArc(f.x, f.y, wr, 0, Math.PI * 2, f.col, 1); }
      else if (f.k === 'ghost') { bx.globalAlpha = f.t * 2.5; drawGleb(f.x, f.y, 0, f.face, '#50e8ff'); bx.globalAlpha = 1; }
      else if (f.k === 'ghostE' && f.col && f.e && f.e._dc && f.e._dc.c) { bx.globalAlpha = f.t / f.max * 0.55; bx.drawImage(dgTint(f.e._dc, f.col), Math.round(f.x - f.e._dox), Math.round(f.y - f.e._doy)); bx.globalAlpha = 1; }   /* шлейф уклона — жёлтые копии */
      else if (f.k === 'ghostE') { bx.globalAlpha = f.t / f.max * 0.6; if (f.e && f.e._dc) bx.drawImage(f.e._dc.c || f.e._dc, Math.round(f.x - f.e._dox), Math.round(f.y - f.e._doy)); else pxArc(f.x, f.y, 8, 0, Math.PI * 2, '#ffd040', 1); bx.globalAlpha = 1; } }
    if (L.dark) drawDark();
    for (i = 0; i < G.nums.length; i++) { var n = G.nums[i]; txtO(n.v, n.x - tw(n.v, 1) / 2, n.y, n.col, 1); }
    if (P.lampT > 0) drawLampCone(P.lampA, P.lampT / 0.35, P.lampCold ? '#9fe8ff' : '#ffffff');
    if (P.frostT > 0) { drawLampCone(P.frostA, P.frostT / 0.4, '#9fe8ff', 150 + P.skLv * 20, 0.5); for (var fq = 0; fq < 6; fq++) { var fa = P.frostA + rnd(-0.5, 0.5), fr = rnd(20, 150); G.fx.length < 260 && G.fx.push({ k: 'pt', x: P.x + Math.cos(fa) * fr, y: P.y - 12 + Math.sin(fa) * fr, vx: Math.cos(fa) * 30, vy: Math.sin(fa) * 30, t: 0.3, col: '#ffffff' }); } }
  }
  function beamEnd(x, y, a) { var c = Math.cos(a), s = Math.sin(a), t = 760; if (c > 0.001) t = Math.min(t, (AX1 + 4 - x) / c); if (c < -0.001) t = Math.min(t, (AX0 - 4 - x) / c); if (s > 0.001) t = Math.min(t, (AY1 + 4 - y) / s); if (s < -0.001) t = Math.min(t, (AY0 - 4 - y) / s); return [x + c * t, y + s * t]; }   // луч до края арены
  // уклон: корпус наклоняется в сторону рывка и выпрямляется к концу (шагами по 1/16 π — пиксели не «плывут»)
  // мешок из-под земли: ямка (чёрный овал с земляной кромкой), спрайт обрезан по линии пола и сдвинут вниз на непоказанную часть
  function drawDigging(e) { var D = e.dig, k = bagDigK(D), hk = bagHoleK(D), fy = Math.round(e.y + e.r * 1.05), hw = Math.round((e.r * 1.6 + 4) * hk), sh = e._dc && e._dc.h ? e._dc.h : e.r * 3;
    if (has2('fx_dig0')) { var dp = D.t / D.dur; drawSpr('fx_dig' + (dp < 0.06 ? 0 : dp < 0.15 ? 1 : dp < 0.84 ? 2 : dp < 0.94 ? 3 : 0), e.x, fy, 1); }   /* ямка из листа fx5: трещина -> раскрылась -> комья -> затягивается */
    else if (hw > 1) { for (var j = -2; j <= 2; j++) { var w2 = Math.round(hw * Math.sqrt(1 - (j * j) / 9)); bx.fillStyle = '#000'; bx.fillRect(Math.round(e.x) - w2, fy + j, w2 * 2, 1);
        bx.fillStyle = Math.abs(j) === 2 ? '#7a5a34' : '#3a2a18'; bx.fillRect(Math.round(e.x) - w2 - 1, fy + j, 1, 1); bx.fillRect(Math.round(e.x) + w2, fy + j, 1, 1); }
      bx.fillStyle = '#a07a48'; for (var q = -hw; q <= hw; q += 4) bx.fillRect(Math.round(e.x) + q, fy - 3 + ((q / 4) & 1), 2, 1); }   // комья земли по краю
    if (k <= 0.01) return;
    bx.save(); bx.beginPath(); bx.rect(0, 0, W, fy + 1); bx.clip(); bx.translate(0, Math.round((1 - k) * (sh + 2))); drawEnemy(e); bx.restore();
  }
  function uiFrame(x, y, w, h, col, small) {   // рамка интерфейса из листа fx5: угол 11×11 + растянутые срезы края, 4 четверти зеркалом; (x,y,w,h) — внешняя граница
    var sf = small ? 'S' : '', n = small ? 9 : 11; if (!has2('ui_fc' + sf) || w < 2 * n || h < 2 * n) return false; var c = '!' + col, fc = sprite('ui_fc' + sf, 1, false, c), fh = sprite('ui_fh' + sf, 1, false, c), fv = sprite('ui_fv' + sf, 1, false, c); if (!fc || !fh || !fv) return false;
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); var hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    for (var q = 0; q < 4; q++) { var sx = q & 1 ? -1 : 1, sy = q & 2 ? -1 : 1; bx.save(); bx.translate(sx > 0 ? x : x + w, sy > 0 ? y : y + h); bx.scale(sx, sy);
      bx.drawImage(fc.c, 0, 0); bx.drawImage(fh.c, n, 0, hw - n, fh.h); bx.drawImage(fv.c, 0, n, fv.w, hh - n); bx.restore(); }
    return true; }
  function drawDodging(e) { var D = e.dg, p = Math.min(1, D.t / D.dur), a = Math.round(D.lean * 0.38 * Math.sin(Math.PI * Math.min(1, p * 1.15)) / (Math.PI / 16)) * (Math.PI / 16), fy = Math.round(e.y + e.r);
    if (!a) { drawEnemy(e); return; } bx.save(); bx.translate(Math.round(e.x), fy); bx.rotate(a); bx.translate(-Math.round(e.x), -fy); drawEnemy(e); bx.restore(); }
  var dgTC = {};   // окрашенные копии кадра для шлейфа (кэш по холсту кадра)
  function dgTint(s, col) { var c = s.c, key = (s.nm || 'x') + '|' + s.k + '|' + s.fl + '|' + col; if (dgTC[key]) return dgTC[key]; if (Object.keys(dgTC).length > 200) dgTC = {};
    var o = document.createElement('canvas'); o.width = c.width; o.height = c.height; var x = o.getContext('2d'); x.drawImage(c, 0, 0);
    try { var id = x.getImageData(0, 0, o.width, o.height), d = id.data, cr = parseInt(col.slice(1, 3), 16), cg = parseInt(col.slice(3, 5), 16), cb = parseInt(col.slice(5, 7), 16);   // только светлые пиксели (обводка) — жёлтым контуром; чёрное нутро прозрачное
      for (var q = 0; q < d.length; q += 4) { if (d[q + 3] > 100 && d[q] + d[q + 1] + d[q + 2] > 240) { d[q] = cr; d[q + 1] = cg; d[q + 2] = cb; d[q + 3] = 255; } else d[q + 3] = 0; } x.putImageData(id, 0, 0); }
    catch (er) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = col; x.fillRect(0, 0, o.width, o.height); }
    return (dgTC[key] = o); }
  function pxBeam(x, y, a, w, col, al, dash) {   // луч «пикселем»: квадраты вдоль линии без сглаживания (stroke мылит)
    var c = Math.cos(a), s = Math.sin(a), st = Math.max(1, Math.min(3, w >> 1) || 1), hw = w / 2; bx.globalAlpha = al; bx.fillStyle = col;
    for (var t = 0; t < 760; t += st) { if (dash && Math.floor(t / dash) % 2) continue; var px = x + c * t, py = y + s * t; if (px < AX0 - 4 || px > AX1 + 4 || py < AY0 - 4 || py > AY1 + 4) break; bx.fillRect(Math.round(px - hw), Math.round(py - hw), Math.max(1, Math.round(w)), Math.max(1, Math.round(w))); }
    bx.globalAlpha = 1; }
  var knifeC = null;
  function knifeImg() { if (knifeC) return knifeC; knifeC = document.createElement('canvas'); knifeC.width = 17; knifeC.height = 7; var x = knifeC.getContext('2d');   // нож пикселем: клинок вправо, рукоять слева
    var rows = ['.....KKKKKKKKK...', '..KKKWWWWWWWWWK..', 'KKRRKWWWWWWWWWWKK', 'KRRRKGGGGGGGWWWWK', 'KKRRKWWWWWWWWWKK.', '..KKKKKKKKKKKK...', '.................'], C = { K: '#000000', W: '#ffffff', G: '#9a9a9a', R: '#ff3040' };
    rows.forEach(function (r, j) { for (var i = 0; i < r.length; i++) if (C[r[i]]) { x.fillStyle = C[r[i]]; x.fillRect(i, j, 1, 1); } }); return knifeC; }
  // распад пули: кадр пули режется на кусочки 2×2 (крупные — 3×3), они разлетаются, крутятся и гаснут — пуля не исчезает рывком
  function breakSpr(nm, x, y, k, col, ang, vx, vy) { if (!has2(nm) || G.fx.length > 230) return false; var s0 = sprite(nm, k, false, col || null); if (!s0) return false;
    var n = s0.w > 14 || s0.h > 14 ? 3 : 2, pw = Math.ceil(s0.w / n), ph = Math.ceil(s0.h / n), ca = Math.cos(ang || 0), sa = Math.sin(ang || 0);
    for (var gy = 0; gy < n; gy++) for (var gx = 0; gx < n; gx++) { var lx = gx * pw + pw / 2 - s0.ax, ly = gy * ph + ph / 2 - s0.ay, wx = x + lx * ca - ly * sa, wy = y + lx * sa + ly * ca, d = Math.hypot(lx, ly) || 1;
      G.fx.push({ k: 'brk', c: s0.c, sx: gx * pw, sy: gy * ph, sw: Math.min(pw, s0.w - gx * pw), sh: Math.min(ph, s0.h - gy * ph), x: wx, y: wy, vx: (vx || 0) * 0.15 + (wx - x) / d * rnd(40, 90) + rnd(-15, 15), vy: (vy || 0) * 0.15 + (wy - y) / d * rnd(40, 90) + rnd(-15, 15) - 20, a: ang || 0, va: rnd(-14, 14), t: 0.32, max: 0.32 }); }
    return true; }
  function shBreak(s) { var purp = G.P.homing ? '#c890ff' : null; if (!breakSpr('fx_pb0', s.x, s.y, Math.max(0.7, s.r / 4), purp && !s.shard ? '!' + purp : null, Math.atan2(s.vy, s.vx), s.vx, s.vy)) burst(s.x, s.y, 2, '#50e8ff'); }
  function ebBreak(b) { var ok = b.knife ? breakSpr('fx_knife2', b.x, b.y, 1, null, Math.atan2(b.vy, b.vx), b.vx, b.vy) : b.home ? breakSpr('fx_orb0', b.x, b.y, Math.max(0.6, b.r / 5), null, 0, b.vx, b.vy) : breakSpr('fx_eb0', b.x, b.y, Math.max(0.55, b.r / 5), b.col === 2 ? '#ffd040' : null, 0, b.vx, b.vy); if (!ok) burst(b.x, b.y, 2, b.col === 2 ? '#ffd040' : '#ff3040'); }
  function drawEB() {
    var E = G.eb; for (var i = 0; i < E.length; i++) { var b = E[i]; if (b.delay > 0 && Math.floor(G.t * 20) % 2) continue;
      var col = b.col === 1 ? '#ff3040' : b.col === 2 ? '#ffd040' : '#ffffff', r = b.r;
      if (b.knife && has2('fx_knife2')) { bx.save(); bx.translate(Math.round(b.x), Math.round(b.y)); bx.rotate(Math.round(Math.atan2(b.vy, b.vx) / (Math.PI / 8)) * (Math.PI / 8)); drawSpr('fx_knife2', 0, 0, 1); bx.restore(); continue; }
      if (b.knife) { var ka = Math.round(Math.atan2(b.vy, b.vx) / (Math.PI / 8)) * (Math.PI / 8); bx.save(); bx.translate(Math.round(b.x), Math.round(b.y)); bx.rotate(ka); bx.drawImage(knifeImg(), -9, -3); bx.restore(); continue; }   /* поворот шагами по 22.5° — пиксели не плывут */
      if (!b.knife && !b.home && has2('fx_eb0')) { drawSpr('fx_eb' + (Math.floor(G.t * 10 + i) % 2), b.x, b.y, Math.max(0.55, r / 5), false, b.col === 2 ? '#ffd040' : null); continue; }   /* вражеская пуля — спрайт из листа эффектов (жёлтые — окраска) */
      if (b.home && has2('fx_orb0')) { drawSpr('fx_orb' + (Math.floor(G.t * 8 + i) % 2), b.x, b.y, Math.max(0.6, r / 5)); continue; }
      if (b.knife) { var a = Math.atan2(b.vy, b.vx), c = Math.cos(a), s = Math.sin(a); bx.fillStyle = '#000'; bx.fillRect(Math.round(b.x - 3), Math.round(b.y - 3), 6, 6); bx.fillStyle = col; for (var k = -4; k <= 4; k++) bx.fillRect(Math.round(b.x + c * k), Math.round(b.y + s * k), 2, 2); bx.fillStyle = '#ff3040'; bx.fillRect(Math.round(b.x + c * 4), Math.round(b.y + s * 4), 2, 2); continue; }
      bx.fillStyle = b.col === 0 ? '#ff3040' : '#000'; bx.fillRect(Math.round(b.x - r - 1), Math.round(b.y - r - 1), Math.round(r * 2 + 2), Math.round(r * 2 + 2)); bx.fillStyle = col; bx.fillRect(Math.round(b.x - r + 1), Math.round(b.y - r + 1), Math.max(1, Math.round(r * 2 - 2)), Math.max(1, Math.round(r * 2 - 2))); }
  }
  var darkC = null, darkX = null;
  function drawDark() {   // 7-й уровень: темнота, видно только вокруг Глеба и в луче фонаря (по прицелу); глаза врагов светятся
    var P = G.P; if (!darkC) { darkC = document.createElement('canvas'); darkC.width = W / 2; darkC.height = H / 2; darkX = darkC.getContext('2d'); darkX.setTransform(0.5, 0, 0, 0.5, 0, 0); }   /* темнота в половинном разрешении — градиенты мягкие, а пикселей вчетверо меньше */
    if (G.mode === 'play' || P.darkA == null) P.darkA = Math.atan2(mouse.y - P.y, mouse.x - P.x);   /* в магазине и улучшениях луч не бегает за мышью */
    var x = darkX, a = P.darkA, lit = G.darkFlash > 0 ? 0.55 : 0.95;
    x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(0,0,0,' + lit + ')'; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'destination-out';
    if (has2('fx_halo') && has2('fx_dcone')) {   /* свет пиксельным дизером (лист fx4) вместо мыльных градиентов */
      var sh = sprite('fx_halo', 128 / ART2.fx_halo[2]), sc2 = sprite('fx_dcone', 240 / ART2.fx_dcone[2]);
      if (sh && sc2) { x.drawImage(sh.c, Math.round(P.x - sh.ax), Math.round(P.y - 10 - sh.ay)); x.save(); x.translate(P.x, P.y - 10); x.rotate(a); x.drawImage(sc2.c, -sc2.ax, -sc2.ay); x.restore();
        x.globalCompositeOperation = 'source-over'; bx.imageSmoothingEnabled = false; bx.drawImage(darkC, 0, 0, W, H); darkEyes(); return; } }
    var g = x.createRadialGradient(P.x, P.y - 10, 10, P.x, P.y - 10, 64); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(P.x, P.y - 10, 64, 0, Math.PI * 2); x.fill();
    var g2 = x.createRadialGradient(P.x, P.y - 10, 20, P.x, P.y - 10, 240); g2.addColorStop(0, 'rgba(0,0,0,0.95)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g2; x.beginPath(); x.moveTo(P.x, P.y - 10); x.arc(P.x, P.y - 10, 240, a - 0.42, a + 0.42); x.closePath(); x.fill();
    x.globalCompositeOperation = 'source-over'; bx.imageSmoothingEnabled = true; bx.drawImage(darkC, 0, 0, W, H); bx.imageSmoothingEnabled = false; darkEyes();
  }
  function darkEyes() {
    for (var i = 0; i < G.en.length; i++) { var e = G.en[i]; if (e.dead || e.type === 'lurker' && e.lkT > 0.3 || e.sp > 0 || e.dig && bagDigK(e.dig) < 0.6) continue; var em = e._dc && eyeMask(e._dc);
      if (em) { bx.drawImage(em, Math.round(e.x - e._dox), Math.round(e.y - e._doy)); continue; } if (e.type === 'razor') continue; bx.fillStyle = EN[e.type].eye; bx.fillRect(Math.round(e.x - 3), Math.round(e.y - (e.hy || 0) * 2 - e.r * 0.4), 2, 2); bx.fillRect(Math.round(e.x + 2), Math.round(e.y - (e.hy || 0) * 2 - e.r * 0.4), 2, 2); }
    for (var j = 0; j < G.eb.length; j++) { var b = G.eb[j]; bx.fillStyle = '#ff3040'; bx.fillRect(Math.round(b.x - 1), Math.round(b.y - 1), 2, 2); }
  }
  // белые глаза (цветных пикселей в кадре нет): где они — размечено вручную по кадру 0 [ширина, высота, [x0,y0,x1,y1]…, чёрные?]; светим пиксели внутри, цветом глаз врага
  var EYE_AT = { clinger: [46, 34, [[12, 10, 26, 19]]], giant: [61, 66, [[34, 19, 46, 26]], 1], grunt: [21, 28, [[9, 8, 17, 12]]], mirage: [24, 28, [[12, 6, 21, 12]]], orbiter: [31, 28, [[15, 5, 20, 10]]],
    pest: [20, 22, [[6, 8, 11, 11]]], sentinel: [28, 43, [[10, 21, 21, 24]]], splitter: [51, 40, [[8, 13, 46, 21]]], stalker: [33, 34, [[14, 12, 22, 19]]], tank: [42, 46, [[16, 12, 25, 16]]] };
  function eyeWhite(c, r, at) { var m = /^ew?_([a-z]+?)d?\d+$/.exec(c.nm || ''), T = m && EYE_AT[m[1]], col = m && EN[m[1]] && EN[m[1]].eye; if (!T || !col) return null;
    var o = document.createElement('canvas'), w = c.w, h = c.h; o.width = w; o.height = h; var ox = o.getContext('2d'), n = 0, R = T[2]; ox.fillStyle = col;
    var A = function (i, j) { if (i < 0 || j < 0 || i >= w || j >= h) return 0; var p = at(i, j); return p.d[p.k + 3]; };
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) { var sx = Math.floor((c.fl ? w - 1 - i : i) / c.k) * T[0] / r[2], sy = Math.floor(j / c.k) * T[1] / r[3], inR = false;
      for (var q = 0; q < R.length; q++) if (sx >= R[q][0] - 1 && sx <= R[q][2] + 1 && sy >= R[q][1] - 1 && sy <= R[q][3] + 1) { inR = true; break; } if (!inR) continue;
      var p = at(i, j), D = p.d, k = p.k; if (D[k + 3] <= 100) continue; var lit = T[3] ? Math.max(D[k], D[k + 1], D[k + 2]) < 60 : Math.min(D[k], D[k + 1], D[k + 2]) > 200; if (!lit) continue;
      var st = Math.max(1, Math.round(c.k)); if (A(i - st, j) <= 100 || A(i + st, j) <= 100 || A(i, j - st) <= 100 || A(i, j + st) <= 100) continue;   // край силуэта — это обводка, не глаз
      ox.fillRect(i, j, 1, 1); n++; }
    return n ? o : null; }
  // глаза в темноте: только цветные пиксели кадра. Атлас читаем в память ОДИН раз — никаких getImageData с видеокарты на каждый новый кадр (это давало рывки до 200 мс)
  var atlasD = null, eyeC = {};
  function eyePix(get, w, h) { var o = document.createElement('canvas'); o.width = w; o.height = h; var ox = o.getContext('2d'), od = ox.createImageData(w, h), n = 0;
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) { var p = get(i, j); if (p < 0) continue; var D = p.d, k = p.k, r = D[k], g = D[k + 1], b = D[k + 2], a = D[k + 3], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (a > 100 && mx > 110 && mx - mn > 70) { var q = (j * w + i) * 4; od.data[q] = r; od.data[q + 1] = g; od.data[q + 2] = b; od.data[q + 3] = 255; n++; } }
    if (!n) return null; ox.putImageData(od, 0, 0); return o; }
  function eyeMask(c) {
    if (c.at) { var key = c.nm + '|' + c.k + '|' + c.fl; if (eyeC[key] !== undefined) return eyeC[key];
      if (!atlasD) { if (!art2Img || !art2Img.complete) return null; var tc = document.createElement('canvas'); tc.width = art2Img.width; tc.height = art2Img.height; var tx = tc.getContext('2d', { willReadFrequently: true }); tx.drawImage(art2Img, 0, 0); try { atlasD = { d: tx.getImageData(0, 0, tc.width, tc.height).data, w: tc.width }; } catch (er) { atlasD = { d: null }; } }
      if (!atlasD.d) return (eyeC[key] = null); var r = ART2[c.nm], cell = { d: atlasD.d, k: 0 };
      var at = function (i, j) { var sx = Math.min(r[2] - 1, Math.floor((c.fl ? c.w - 1 - i : i) / c.k)), sy = Math.min(r[3] - 1, Math.floor(j / c.k)); cell.k = ((r[1] + sy) * atlasD.w + r[0] + sx) * 4; return cell; };
      return (eyeC[key] = eyePix(at, c.w, c.h) || eyeWhite(c, r, at)); }
    if (c._eye !== undefined) return c._eye; var d; try { d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; } catch (er) { return (c._eye = null); }   // фигуры из кода: по одной на тип, читается один раз
    var cl = { d: d, k: 0 }, w = c.width; return (c._eye = eyePix(function (i, j) { cl.k = (j * w + i) * 4; return cl; }, c.width, c.height)); }
  function drawLampCone(a, k, col, L, cone) { var P = G.P; L = L || 240;
    if (has2('fx_cone')) { bx.save(); bx.translate(Math.round(P.x), Math.round(P.y - 12)); bx.rotate(a); bx.globalAlpha = 0.6 * k; drawSpr('fx_cone', 0, 0, L / ART2.fx_cone[2], false, col && col !== '#ffffff' ? col : null); bx.restore(); bx.globalAlpha = 1; return; }   /* луч фонаря/мороза — спрайт */ bx.globalAlpha = 0.35 * k; bx.fillStyle = col || '#ffffff'; L = L || 240; cone = cone || 0.62; bx.beginPath(); bx.moveTo(P.x, P.y - 12); bx.arc(P.x, P.y - 12, L, a - cone, a + cone); bx.closePath(); bx.fill(); bx.globalAlpha = 1; }
  function shadow(x, y, w) { bx.fillStyle = '#000'; bx.globalAlpha = 0.85; bx.fillRect(Math.round(x - w / 2) + 2, Math.round(y) - 1, Math.round(w) - 4, 1); bx.fillRect(Math.round(x - w / 2), Math.round(y), Math.round(w), 2); bx.fillRect(Math.round(x - w / 2) + 2, Math.round(y) + 2, Math.round(w) - 4, 1); bx.globalAlpha = 1; }
  function shapeAt(type, x, y, white) { var c = shape(type, white); bx.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2)); }
  function drawEnemy(e) {
    var D = EN[e.type], bob = Math.sin(e.t * 9 + e.wob) * 1.2, a = 1;
    if (e.sp > 0) { a = 1 - e.sp / 0.45; if (a <= 0) return; bx.globalAlpha = Math.max(0, Math.min(1, a)); }
    if (e.type === 'lurker' && e.lkT > 0.3) bx.globalAlpha = 0.12; if (e.type === 'mirage' || e.type === 'decoy') bx.globalAlpha *= 0.85;
    if (e.boss) { drawBoss(e); bx.globalAlpha = 1; return; }
    var fy = e.y + e.r * 1.05, walkF = e.fl <= 0 && has2('ew_' + (e.type === 'minion' ? 'grunt' : e.type) + '0'); if (walkF) bob = 0;   /* у кадров ходьбы ноги на земле — без подпрыгивания */
    if (e.type === 'ghostY' || e.type === 'ghostR') { bob = Math.sin(e.t * 4 + e.wob) * 3 - 6; shadow(e.x, fy - 2, e.r * 1.2); } var shW = (e.type === 'ghostY' || e.type === 'ghostR') ? 0 : Math.max(e.r * 1.6, (e.sw || 0) * 0.7);   /* тень под ступнями, а не ниже — враг не «висит» */
    if (e.ghost) { var gc = e.ghost === 'Y' ? '#ffe14d' : '#ff4d4d'; if (!ringSpr('fx_ring', e.x, e.y - (e.hy || 0), e.r + 6 + Math.sin(G.t * 8) * 1.5, '!' + gc)) pxArc(e.x, e.y - (e.hy || 0), e.r + 6 + Math.sin(G.t * 8) * 1.5, 0, Math.PI * 2, gc, 1); }
    if (e.elite) { drawEliteAura(e, fy); if (e.shield > 0 && !ringSpr('fx_shield', e.x, e.y - (e.hy || 0), e.r + 8, null, 0.4 + 0.5 * e.shield / e.shieldMax)) pxArc(e.x, e.y, e.r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.shield / e.shieldMax, '#63b8ff', 2);
      if (e.links && e.linkT > 0 && has2('fx_heal')) e.links.forEach(function (o) { tileSpr('fx_heal', e.x, e.y - (e.hy || 0), o.x, o.y - (o.hy || 0), 1, null, 0.8); }); else if (e.links && e.linkT > 0) { bx.strokeStyle = '#65ff9a'; bx.globalAlpha = 0.6; e.links.forEach(function (o) { bx.beginPath(); bx.moveTo(e.x, e.y); bx.lineTo(o.x, o.y); bx.stroke(); }); bx.globalAlpha = 1; } }
    var white = e.fl > 0, sq = e.type === 'clinger' && e.slideT > 0 ? 0.7 : 1;
    var eb = e.type === 'minion' ? 'grunt' : e.type, enm = 'e_' + eb + (e.fl > 0 ? 2 : Math.floor(e.t * (e.type === 'swift' || e.type === 'razor' ? 10 : 6) + e.wob) % 2);
    if (e.fl <= 0 && has2('ew_' + eb + '0')) enm = 'ew_' + eb + (Math.floor(e.t * (e.type === 'moneybag' ? 12 : 8) + e.wob) % 4);
    if ((e.type === 'ghostY' || e.type === 'ghostR') && e.fl <= 0 && (e.fleeT > 0 || e.dive) && has2('e_' + eb + 'd0')) enm = 'e_' + eb + 'd' + (Math.floor(e.t * 14) % 3);   /* резкий рывок: влёт в тело / вылет из убитого */   /* догенерённая ходьба: 4 кадра */
    if (shW) { var fb = fy; if (has2(enm) && e.type !== 'razor') { var s0 = sprite(enm, sq, e.face < 0, null); if (s0) fb = Math.round(fy + bob) - s0.ay + s0.h - 1; } shadow(e.x, fb - 2, shW); }   /* тень — ровно под нижним краем самого кадра, а не под линией ряда листа */
    if (e.type === 'razor' && has2(enm)) { var rs = sprite(enm, sq, e.face < 0, white ? '#ffffff' : null), rcy = Math.round(e.y + e.r * 1.05 + bob - rs.h / 2); bx.save(); bx.translate(Math.round(e.x), rcy); bx.rotate(Math.floor(e.t * 14) % 8 * Math.PI / 4 * (e.face < 0 ? -1 : 1)); bx.drawImage(rs.c, -Math.round(rs.w / 2), -Math.round(rs.h / 2)); bx.restore(); }   /* бритва крутится на ходу, шагом 45° — пиксели не плывут */
    else if (has2(enm)) { var ds = drawSpr(enm, e.x, e.y + e.r * 1.05 + bob, sq, e.face < 0, white ? '#ffffff' : e.type === 'minion' ? '#ffd040' : null); if (ds && !white) { e._dc = ds; e._dox = e.x - Math.round(e.x - ds.ax); e._doy = e.y - Math.round(e.y + e.r * 1.05 + bob - ds.ay); } }
    else if (D.art) { var nm = D.art + (Math.floor(e.t * (e.type === 'swift' || e.type === 'minion' ? 12 : 8) + e.wob) % 3), col = white ? '#ffffff' : (e.type === 'swift' ? '#50e8ff' : e.type === 'minion' ? '#ffd040' : null);
      if (!drawSpr(nm, e.x, e.y + e.r * 0.8 + bob, D.k, e.face < 0, col)) shapeAt(e.type, e.x, e.y + bob, white); }
    else if (sq !== 1) { var c = shape(e.type, white); bx.drawImage(c, Math.round(e.x - c.width / 2), Math.round(e.y - c.height * sq / 2), c.width, Math.round(c.height * sq)); }
    else { shapeAt(e.type, e.x, e.y + bob, white); if (!white) { var shc = shape(e.type, false); e._dc = shc; e._dox = Math.round(shc.width / 2); e._doy = Math.round(shc.height / 2 - bob); } }
    if (e.ghost) { var gs = shape(e.ghost === 'Y' ? 'ghostY' : 'ghostR', false), gy = Math.round(e.y - (e.hy || 0) * 2 - e.r - 14 + Math.sin(G.t * 5 + e.wob) * 2); bx.globalAlpha = 0.9; var gn = 'e_ghost' + e.ghost + (Math.floor(G.t * 4) % 2); if (has2(gn)) drawSpr(gn, e.x, gy + 14, 0.85, e.face < 0); else bx.drawImage(gs, Math.round(e.x - gs.width * 0.35), gy - 4, Math.round(gs.width * 0.7), Math.round(gs.height * 0.7)); bx.globalAlpha = 1;
      if (e.ghost === 'R') for (var ok = 0; ok < 2; ok++) { var oa = (e.orbA || 0) + ok * Math.PI, ox = Math.round(e.x + Math.cos(oa) * (e.r + 16)), oy = Math.round(e.y - (e.hy || 0) + Math.sin(oa) * (e.r + 16) * 0.8); if (drawSpr('fx_gorb' + (Math.floor(G.t * 8 + ok) % 2), ox, oy, 1)) continue; bx.fillStyle = '#ffffff'; bx.fillRect(ox - 4, oy - 4, 8, 8); bx.fillStyle = '#ff4d4d'; bx.fillRect(ox - 3, oy - 3, 6, 6); bx.fillStyle = '#000'; bx.fillRect(ox - 1, oy - 1, 2, 2); } }
    if (e.type === 'moneybag' && Math.random() < 0.2) G.fx.length < 260 && G.fx.push({ k: 'pt', x: e.x + rnd(-4, 4), y: e.y, vx: rnd(-20, 20), vy: -20, t: 0.4, col: '#ffd040' });
    if (e.type === 'sentinel' && !e.awake) txtO('Z', e.x + 8, e.y - e.r - 8 - Math.round(Math.sin(G.t * 3) * 2), '#9a9a9a', 1);
    if (e.lwT > 0 && Math.floor(G.t * 20) % 2) { bx.fillStyle = '#ff3040'; bx.fillRect(Math.round(e.x) - 1, Math.round(e.y - (e.hy || 0) * 2 - e.r - 9), 2, 5); bx.fillRect(Math.round(e.x) - 1, Math.round(e.y - (e.hy || 0) * 2 - e.r - 3), 2, 2); }   /* замах выпада */
    if ((e.type === 'rattle' && e.chT > 0) || (e.type === 'welder' && e.anT > 0)) { if (Math.floor(G.t * 16) % 2) { if (has2('pr_warn')) drawSpr('pr_warn', e.x, e.y - e.r - 10, 1); else txtO('!', e.x - 2, e.y - e.r - 12, '#ff3040', 1); } }
    if (e.type === 'slag' && e.blT > 0 && !ringSpr('fx_charge' + Math.min(3, Math.floor((1 - e.blT / 0.7) * 4)), e.x, e.y, 30)) pxArc(e.x, e.y, 30, 0, Math.PI * 2 * (1 - e.blT / 0.7), '#ff6a30', 1);   /* заряд взрыва Шлака: кольцо набирается (fx4) */
    if (e.type === 'coil' && e.watched && !ringSpr('fx_ring', e.x, e.y, e.r + 3, '!#ffd040')) pxArc(e.x, e.y, e.r + 3, 0, Math.PI * 2, '#ffd040', 1);
    if (e.frz > 0 && ringSpr('fx_ice', e.x, e.y - (e.hy || 0), e.r + 4)) {} else if (!(e.frz > 0) && e.slowT > 0 && ringSpr('fx_slowR', e.x, e.y - (e.hy || 0), e.r + 4, null, 0.8)) {} else if (e.frz > 0) pxArc(e.x, e.y - (e.hy || 0), e.r + 2, 0, Math.PI * 2, '#ffffff', 1); else if (e.slowT > 0) pxArc(e.x, e.y - (e.hy || 0), e.r + 2, G.t * 3, G.t * 3 + 2, '#63b8ff', 1);
    if (e.burnT > 0 && Math.random() < 0.4) G.fx.length < 260 && G.fx.push({ k: 'pt', x: e.x + rnd(-e.r, e.r), y: e.y - (e.hy || 0) + rnd(-e.r, 0), vx: 0, vy: -40, t: 0.3, col: Math.random() < 0.5 ? '#ff8a30' : '#ffd040' });
    if (e.poisT > 0 && Math.random() < 0.3) G.fx.length < 260 && G.fx.push({ k: 'pt', x: e.x + rnd(-e.r, e.r), y: e.y - (e.hy || 0), vx: 0, vy: -20, t: 0.4, col: '#9cff60' });
    if (e.hp < e.max && e.max > 3 && !e.boss) { var w = e.r * 2; bx.fillStyle = '#000'; bx.fillRect(Math.round(e.x - w / 2) - 1, Math.round(e.y - (e.hy || 0) * 2 - e.r - 7), w + 2, 4); bx.fillStyle = '#ff3040'; bx.fillRect(Math.round(e.x - w / 2), Math.round(e.y - (e.hy || 0) * 2 - e.r - 6), Math.round(w * Math.max(0, e.hp / e.max)), 2); }
    bx.globalAlpha = 1;
  }
  var MINI_COL = { charger: '#ffbd4a', mirror: '#c890ff', bulwark: '#63b8ff', pulse: '#ff70c8' };
  function drawBoss(e) {
    var white = e.fl > 0;
    if (e.boss === 'mini') { shadow(e.x, e.y + e.r + 2, Math.max(e.r * 2.2, (e.sw || 0) * 0.75)); var col = white ? '#ffffff' : MINI_COL[e.kind];
      if (e.sT > (e.sTp || 0)) e.sTk = 0.3; e.sTp = e.sT; e.sTk = (e.sTk || 0) - 1 / 60; var mf = e.chT > 0 || e.sT < 0.35 ? 1 : e.rushT > 0 || e.guard > 0 || e.sTk > 0 ? 2 : 0, mn = 'mb_' + e.kind + mf; if (!mf && has2('mbw_' + e.kind + '0')) mn = 'mbw_' + e.kind + (Math.floor(e.t * 7) % 4);
      if (has2(mn)) drawSpr(mn, e.x, e.y + e.r + 4 + (mf ? 0 : Math.sin(e.t * 4) * 1.5), 1, e.face < 0, white ? '#ffffff' : null);
      else if (!drawSpr('m_idle' + (Math.floor(e.t * 4) % 2), e.x, e.y + e.r + 2, 1.35, e.face < 0, col)) shapeAt('brute', e.x, e.y, white);
      if (e.guard > 0 && !ringSpr('fx_shield', e.x, e.y - (e.hy || 0), e.r + 12, null, 0.6 + Math.sin(G.t * 12) * 0.2)) { pxArc(e.x, e.y, e.r + 8, 0, Math.PI * 2, '#63b8ff', 2); pxArc(e.x, e.y, e.r + 11, G.t * 5, G.t * 5 + 2, '#ffffff', 1); }
      if (e.chT > 0 && Math.floor(G.t * 16) % 2) { if (has2('pr_warn')) drawSpr('pr_warn', e.x, e.y - e.r - 14, 1); else txtO('!', e.x - 2, e.y - e.r - 18, '#ff3040', 2); } return; }
    var vk = e.boss === 'voke', moving = e.st === 'move', nm, k = vk ? 0.5 : 0.48;
    if (e.animT > 0) nm = e.anim; else nm = vk ? (moving ? 'v_walk' + (1 + Math.floor(e.t * 8) % 3) : 'v_idle' + (1 + Math.floor(e.t * 5) % 3)) : (moving ? 'b_walk' + (1 + Math.floor(e.t * 10) % 6) : 'b_idle');
    if (e.pat === 'dash' && e.c === 2) for (var g = 1; g <= 3; g++) { bx.globalAlpha = 0.25 / g; drawSpr(nm, e.x - Math.cos(e.da) * g * 14, e.y + 30 - Math.sin(e.da) * g * 14, k, e.face < 0, '#50e8ff'); bx.globalAlpha = 1; }
    shadow(e.x, e.y + 28, 50);
    var gx = vk && Math.random() < 0.08 ? rnd(-4, 4) : 0;
    if (!drawSpr(nm, e.x + gx, e.y + 30, k, e.face < 0, white ? '#ffffff' : null)) shapeAt('brute', e.x, e.y, white);
    if (e.frz > 0 && !ringSpr('fx_ice', e.x, e.y, e.r + 8)) pxArc(e.x, e.y, e.r + 6, 0, Math.PI * 2, '#ffffff', 1);
  }
  function drawGleb(x, y, jy, face, col) {
    var P = G.P, st, nm;
    if (G.mode === 'dead' && P.hp <= 0) nm = G.mt < 0.4 ? 'g_hurt' : 'g_dead';
    else if (P.dashT > 0) nm = 'g_dash'; else if (P.jT > 0) nm = 'g_jump'; else if (P.hurtT > 0) nm = 'g_hurt'; else if (P.moving) nm = 'g_run' + (Math.floor(P.walk) % 4); else nm = 'g_idle' + (Math.floor(G.t * 6) % 4);
    var s = sprite(nm, Math.round(0.42 * (P.size || 1) * 100) / 100, face < 0, col || null);
    if (s) { var sq = P.sq || 1, w = s.w * (2 - sq), h = s.h * sq; bx.drawImage(s.c, Math.round(x - s.ax * (2 - sq)), Math.round(y - jy - s.ay * sq), Math.round(w), Math.round(h)); }
    else { bx.fillStyle = col || '#000'; bx.fillRect(Math.round(x - 6), Math.round(y - jy - 26), 12, 26); bx.strokeStyle = '#fff'; bx.strokeRect(Math.round(x - 6) + 0.5, Math.round(y - jy - 26) + 0.5, 12, 26); }
  }
  function drawPlayer() {
    var P = G.P;
    if ((G.mode === 'dead' || G.deadVis) && has2('gl_die0')) { shadow(P.x, P.y - 2, 18); drawSpr('gl_die' + (G.mode === 'dead' ? Math.min(3, Math.floor(G.mt / 0.35)) : 3), P.x, P.y, 1, P.face < 0); return; }   /* поражение — кадры падения */ shadow(P.x, P.y - 2, (P.jT > 0 ? 12 : 18) * (P.size || 1));
    if (P.aura) { var AR = 30 + P.aura * 6; bx.globalAlpha = 0.5 + Math.sin(G.t * 6) * 0.15; if (!ringSpr('fx_ring', P.x, P.y - 4, AR, '!#65ff9a')) pxArc(P.x, P.y - 4, AR, G.t * 2, G.t * 2 + Math.PI * 2, '#65ff9a', 1); bx.globalAlpha = 1; }
    if (P.orbit && P.bookOn && !(P.bookT < 0.6 && Math.floor(P.bookT * 12) % 2 === 0)) { var no = Math.min(6, P.orbit), oR = 28 + no * 2; for (var k = 0; k < no; k++) { var oa = P.orbA + k / no * Math.PI * 2, ox = P.x + Math.cos(oa) * oR, oy = P.y - 10 + Math.sin(oa) * oR * 0.92;   /* мигают перед исчезновением */
      if (!drawSpr('fx_book' + (Math.floor(G.t * 8 + k) % 2), ox, oy, 1) && !drawSpr(has2('pr_orb') ? 'pr_orb' : 'fx_orb0', ox, oy, 0.9, false, has2('pr_orb') ? null : '#50e8ff')) { bx.fillStyle = '#50e8ff'; bx.fillRect(Math.round(ox) - 2, Math.round(oy) - 2, 4, 4); } } }
    if (P.inv > 0 && Math.floor(G.t * 20) % 2 && G.mode === 'play') { } else drawGleb(P.x, P.y, P.jy, P.face, P.feverT > 0 && Math.floor(G.t * 10) % 2 ? '#ffd040' : null);
    if (P.drone) { var dx = P.x + Math.cos(P.droneA) * 22, dy = P.y - 18 + Math.sin(P.droneA) * 10 + Math.sin(G.t * 9) * 1.5; if (!drawSpr('pr_drone', dx, dy, 0.8, Math.cos(P.droneA) < 0)) { bx.fillStyle = '#000'; bx.fillRect(Math.round(dx) - 3, Math.round(dy) - 2, 6, 4); bx.fillStyle = '#50e8ff'; bx.fillRect(Math.round(dx) - 1, Math.round(dy) - 1, 2, 2); } }
    if (G.lv === 10 && G.mode === 'play') { bx.fillStyle = '#ffffff'; bx.fillRect(Math.round(P.x) - 2, Math.round(P.y - 10 - P.jy) - 2, 4, 4); bx.fillStyle = '#ff3040'; bx.fillRect(Math.round(P.x) - 1, Math.round(P.y - 10 - P.jy) - 1, 2, 2); }   // честный хитбокс
    if (P.jamT > 0 && Math.floor(G.t * 8) % 2) txtO(_L('ЗАКЛИНИЛО'), P.x - tw(_L('ЗАКЛИНИЛО'), 1) / 2, P.y - 44, '#ff3040', 1);
  }
  function hearts(x, y) {
    var P = G.P, n = Math.ceil(P.maxHp / 2);
    for (var i = 0; i < n; i++) { var v = P.hp - i * 2, hx = x + i * 15;
      if (has2('ui_heart')) drawSpr(v >= 2 ? 'ui_heart' : v === 1 ? 'ui_heartH' : 'ui_heartE', hx + 7, y + 8, 0.8);   // свой атлас: привязка по центру, сердце целиком в полосе HUD
      else if (artOk() && ART.ui_heart) { drawSpr('ui_heartE', hx + 7, y + 13, 0.8); if (v >= 2) drawSpr('ui_heart', hx + 7, y + 13, 0.8); else if (v === 1) { bx.save(); bx.beginPath(); bx.rect(hx, y, 7, 16); bx.clip(); drawSpr('ui_heart', hx + 7, y + 13, 0.8); bx.restore(); } }
      else { bx.fillStyle = v >= 2 ? '#ff3040' : v === 1 ? '#7a1020' : '#303030'; bx.fillRect(hx + 2, y + 3, 10, 9); } }
  }
  function drawHud() {
    var P = G.P, L = G.L; if (!P || !L) return;
    bx.fillStyle = '#000'; bx.fillRect(0, 0, W, TOP); bx.fillStyle = '#ffffff'; bx.fillRect(0, TOP - 2, W, 1);
    hearts(8, 6);
    var gx = 8 + Math.ceil(P.maxHp / 2) * 15 + 10;
    txt(_L('УР ') + G.lv + '/10', gx, 5, '#ffffff', 1); txt(L.name, gx, 15, '#9a9a9a', 1);
    var goal = '', k = 0;
    if (L.goal === 'kill') { goal = _L('УБЕЙ ') + Math.min(G.kills, L.n) + '/' + L.n; k = G.kills / L.n; } else if (L.goal === 'survive') { var rem = Math.max(0, Math.ceil(L.t - G.goalT)); goal = _L('ПРОДЕРЖИСЬ ') + rem + (BHL.en ? ' S' : ' С'); k = G.goalT / L.t; } else if (L.goal === 'mini') { goal = _L('МИНИ-БОСС'); k = G.boss ? 1 - Math.max(0, G.boss.hp) / G.boss.max : 0; } else { goal = G.boss && G.boss.boss === 'voke' ? _L('ВОУК') : _L('БАДИХОРРОР'); k = G.boss ? 1 - Math.max(0, G.boss.hp) / G.boss.max : 0; }
    var bxp = Math.max(250, gx + tw(L.name, 1) + 14), bw = 150; if (L.goal === 'boss' || L.goal === 'mini') goal = '';   /* босс: полоса и имя — одни, над ареной, без дубля в шапке */ else txt(goal, bxp, 5, '#ffffff', 1);
    if (goal) { bx.fillStyle = '#303030'; bx.fillRect(bxp, 16, bw, 5); bx.fillStyle = '#ffffff'; bx.fillRect(bxp, 16, Math.round(bw * clamp(k, 0, 1)), 5); }
    // правая группа шапки: справа налево по ширинам (навык, аксессуар, монеты/улучшения), всё в полосе y 2..24 — ниже полоса опыта
    var rx = W - 4, ty = 2, th = 22;
    if (P.skill) { var K = SKILLS[P.skill], sw = 112, sx = rx - sw, scol = P.skCd > 0 ? '#5a5a5a' : '#50e8ff'; bx.fillStyle = '#000'; bx.fillRect(sx + 2, ty + 2, sw - 4, th - 4);
      if (!uiFrame(sx, ty, sw, th, scol, true)) { bx.strokeStyle = scol; bx.strokeRect(sx + 0.5, ty + 0.5, sw - 1, th - 1); }
      txt(K.name + (P.skLv > 1 ? ' ' + P.skLv : ''), sx + 11, ty + 6, scol, 1); var cdk = P.skCd > 0 ? 1 - P.skCd / (K.cd / (1 + 0.15 * (P.skLv - 1))) : 1; bx.fillStyle = '#303030'; bx.fillRect(sx + 11, ty + 15, sw - 22, 2); bx.fillStyle = '#50e8ff'; bx.fillRect(sx + 11, ty + 15, Math.round((sw - 22) * clamp(cdk, 0, 1)), 2); rx = sx - 6; }
    if (P.acc) { var asz = th, ax2 = rx - asz; bx.fillStyle = '#0c0c0c'; bx.fillRect(ax2 + 2, ty + 2, asz - 4, asz - 4); if (!uiFrame(ax2, ty, asz, asz, '#c890ff', true)) { bx.strokeStyle = '#c890ff'; bx.strokeRect(ax2 + 0.5, ty + 0.5, asz - 1, asz - 1); }
      if (!drawSpr('ic_i_' + P.acc, ax2 + asz / 2, ty + asz / 2, 0.375)) txtC(accOf(P.acc).name.charAt(0), ax2 + asz / 2, ty + 7, '#c890ff', 1); rx = ax2 - 8; }
    var ct = '' + P.coins, cwd = tw(ct, 1), cy = P.upd > 0 ? 4 : 9;   // монеты; при улучшениях — две строки
    txt(ct, rx - cwd, cy, '#ffd040', 1); if (!drawSpr('ui_coin', rx - cwd - 8, has2('ui_coin') ? cy + 3 : cy + 9, 0.9)) { bx.fillStyle = '#ffd040'; bx.fillRect(rx - cwd - 12, cy - 1, 8, 8); }
    if (P.upd > 0) { var ut = _L('УЛУЧШ +') + P.upd; txt(ut, rx - tw(ut, 1), 15, '#50e8ff', 1); }
    bx.fillStyle = '#1a3a44'; bx.fillRect(0, TOP - 4, W, 2); bx.fillStyle = '#50e8ff'; bx.fillRect(0, TOP - 4, Math.round(W * P.xp / P.xpNeed), 2);
    if (G.boss && !G.boss.dead && (G.mode === 'play' || G.mode === 'dead')) { var B = G.boss, bw2 = 360, bxx = (W - bw2) / 2, by = TOP + 6, nm = B.bname + (B.bsub ? ' · ' + B.bsub : '');
      bx.fillStyle = '#000'; bx.fillRect(bxx - 2, by - 2, bw2 + 4, 9); bx.fillStyle = '#3a0a10'; bx.fillRect(bxx, by, bw2, 5); bx.fillStyle = B.boss === 'voke' ? '#ff3040' : B.boss === 'buddy' ? '#ffffff' : MINI_COL[B.kind]; bx.fillRect(bxx, by, Math.round(bw2 * Math.max(0, B.hp) / B.max), 5); txtO(nm, W / 2 - tw(nm, 1) / 2, by + 9, '#ffffff', 1); }
    if (P.feverT > 0) txtO(_L('ЯРОСТЬ'), W - 60, TOP + 6, '#ffd040', 1); else if (P.streak >= 5 && G.mode === 'play') txtO(_L('КОМБО x') + P.streak, W - 14 - tw(_L('КОМБО x') + P.streak, 1), TOP + 6, P.streak >= 10 ? '#ffd040' : '#ffffff', 1);
    if (P.tmpDmgT > 0 || P.tmpFireT > 0) txtO((P.tmpDmgT > 0 ? _L('УРОН+1 ') : '') + (P.tmpFireT > 0 ? _L('ТЕМП+') : ''), 14, TOP + 6, '#ffd040', 1);
  }
  // всплывающая строка (ОРДА!, УРОВЕНЬ ПРОЙДЕН, СУНДУК…): мелкая плашка сверху под шапкой, а не крупный текст посреди нижней части поля
  function toastCol(m) {
    if (/^(ОРУЖИЕ|СЛИЗЬ|МЕШОК УБЕГАЕТ|УБЕЖАЛ|НУЖНО|НЕ ХВАТАЕТ|КОНФЛИКТ|ОРДА|МИНИ-БОСС$|WEAPON|SLIME|THE MONEYBAG IS|IT RAN|NEED|NOT ENOUGH|CONFLICT|HORDE|MINI-BOSS$)/.test(m)) return '#ff6a42';
    if (/^(СУНДУК|МЕШОК|ЯРОСТЬ|АКСЕССУАР|СИНЕРГИЯ|ЗАПАС|КТО-ТО|CHEST|MONEYBAG|RAGE|ACCESSORY|SYNERGY|LEFT OVER|SOMEONE)/.test(m)) return '#ffd040';
    if (/УЛУЧШ|ПРОЙДЕН|ПОВЕРЖЕН|UPGR|COMPLETE|DEFEATED/.test(m)) return '#50e8ff';
    return '#ffffff';
  }
  function drawToast() {
    var m = G.msg, col = toastCol(m), a = Math.min(1, G.msgT * 4), age = Math.max(0, (G.msgT0 || 1.2) - G.msgT), slide = Math.round(Math.max(0, 1 - age * 8) * -6);
    var bossBar = G.boss && !G.boss.dead && (G.mode === 'play' || G.mode === 'dead'), y = (bossBar ? TOP + 24 : TOP + 5) + slide, w = tw(m, 1) + 12, x = Math.round((W - w) / 2);
    bx.globalAlpha = a * 0.72; bx.fillStyle = '#000'; bx.fillRect(x, y, w, 12); bx.globalAlpha = a; bx.fillStyle = col; bx.fillRect(x, y, w, 1); bx.fillRect(x, y + 11, w, 1);
    txt(m, x + 6, y + 3, col, 1); bx.globalAlpha = 1;
  }
  function drawOverlay() {
    var L = G.L;
    if (G.msgT > 0 && G.msg && G.mode !== 'upgrade' && G.mode !== 'shop' && G.mode !== 'acc') drawToast();
    if (G.mode === 'lvIntro') { var t = G.mt, k = Math.min(1, t * 4); bx.globalAlpha = 0.6; bx.fillStyle = '#000'; bx.fillRect(0, 56, W, 90); bx.globalAlpha = 1; bx.fillStyle = '#ffffff'; bx.fillRect(W / 2 - 200 * k, 56, 400 * k, 1); bx.fillRect(W / 2 - 200 * k, 145, 400 * k, 1);
      txtC(_L('УРОВЕНЬ ') + G.lv, W / 2, 68, G.lv === 10 ? '#ff3040' : '#ffffff', 3, true); txtC(L.name, W / 2, 102, '#c8c8c8', 2); var gl = L.goal === 'kill' ? _L('УБЕЙ ') + L.n : L.goal === 'survive' ? _L('ПРОДЕРЖИСЬ ') + L.t + _L(' СЕКУНД') : L.goal === 'mini' ? _L('ПОБЕДИ МИНИ-БОССА') : _L('ПОБЕДИ БАДИХОРРОРА'); txtC(gl, W / 2, 127, '#ffd040', 1); }
    if (G.table && G.mode === 'play') { var D = EN[G.table.type], tx = W - 214, ty = TOP + 10, a2 = Math.min(1, G.table.t * 3); bx.globalAlpha = a2; pxFrame(tx, ty, 204, 60); shapeOrArt(G.table.type, tx + 22, ty + 30); txt(_L('НОВЫЙ ВРАГ'), tx + 44, ty + 8, '#ff3040', 1); txt(D.name, tx + 44, ty + 19, '#ffffff', 1); wrap(D.desc || '', 26).slice(0, 2).forEach(function (l, i) { txt(l.toUpperCase(), tx + 44, ty + 31 + i * 10, '#9a9a9a', 1); }); bx.globalAlpha = 1; }
    if (G.bossIntro > 0 && G.boss && G.mode === 'play') { var B = G.boss, al = Math.min(1, G.bossIntro * 2); bx.globalAlpha = al; txtC(B.bname, W / 2, 150, B.boss === 'buddy' ? '#ffffff' : B.boss === 'voke' ? '#ff3040' : MINI_COL[B.kind], 3, true); if (B.bsub) txtC(B.bsub, W / 2, 184, '#ffd040', 2, true); bx.globalAlpha = 1; }
    if (G.mode === 'voke') drawVokeCut();
    if (G.mode === 'winAnim') { var w = G.mt; drawSpr(w < 1.2 ? 'v_stagger' : w < 2 ? 'v_crumble1' : 'v_crumble2', G.vx + (w < 1.2 ? rnd(-3, 3) : 0), G.vy + 30, 0.5, false); if (w < 1.2 && Math.random() < 0.4) burst(G.vx + rnd(-20, 20), G.vy + rnd(-20, 20), 3, '#ff3040'); }
    if (G.mode === 'upgrade') drawUpgrade(); if (G.mode === 'shop') drawShop(); if (G.mode === 'acc') drawAcc(); if (G.mode === 'end') drawEnd();
    if (G.mode === 'dead' || G.deadVis) { var dk = G.mode === 'dead' ? Math.min(1, G.mt / 1.2) : 1; bx.globalAlpha = dk * 0.6; bx.fillStyle = '#300008'; bx.fillRect(0, TOP, W, H - TOP); bx.globalAlpha = 1; if (G.mode !== 'dead' || G.mt > 0.5) txtC(_L('ГЛЕБ ПОВЕРЖЕН'), W / 2, 160, '#ff3040', 3, true); }
    if (G.glitch > 0 && fx2) { for (var q = 0; q < 5; q++) { var yy = (Math.random() * H) | 0, hh = 2 + ((Math.random() * 10) | 0), off = ((Math.random() - 0.5) * 22) | 0; bx.drawImage(bc, 0, yy, W, hh, off, yy, W, hh); } }
  }
  function shapeOrArt(type, x, y) {   // в карточке «новый враг» — настоящий спрайт врага, вписанный в окошко 36×36
    var eb = type === 'minion' ? 'grunt' : type, nm = has2('ew_' + eb + '0') ? 'ew_' + eb + '0' : 'e_' + eb + '0';
    if (has2(nm)) { var r = ART2[nm], k = Math.min(1.6, 34 / Math.max(r[2], r[3])); drawSpr(nm, x, y + r[3] * k / 2, k, false, type === 'minion' ? '#ffd040' : null); return; }
    shapeAt(type, x, y, false); }
  function drawVokeCut() {
    var t = G.mt, V = G.voke, x = V.bx, y = V.by + 30;
    if (t < 1.8) { drawSpr(t < 0.8 ? 'b_hit' : 'b_stagger', x + (t > 0.6 ? rnd(-3, 3) : 0), y, 0.48, false, Math.floor(t * 12) % 4 === 0 ? '#ff3040' : null); if (Math.random() < 0.3) burst(x + rnd(-15, 15), y - rnd(10, 60), 2, '#ff3040'); }
    else drawSpr('v_rage', x + rnd(-1, 1), y, 0.5, false);
  }
  function card(x, y, w, h, hot, red) { pxFrame(x, y, w, h, red); if (hot) { bx.fillStyle = '#50e8ff'; bx.fillRect(x + 3, y, w - 6, 2); bx.fillRect(x + 3, y + h - 2, w - 6, 2); bx.fillRect(x, y + 3, 2, h - 6); bx.fillRect(x + w - 2, y + 3, 2, h - 6); } }
  function over(x, y, w, h) { return mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h; }
  function btn(x, y, w, h, label, fn, col) { var hot = over(x, y, w, h); card(x, y, w, h, hot); txtC(label, x + w / 2, y + h / 2 - 4, col || (hot ? '#50e8ff' : '#ffffff'), 1); G.btns.push([x, y, w, h, fn]); }
  function statLine(y) { var P = G.P, s = _L('УРОН ') + (Math.round(P.dmg * P.dmgMul * 10) / 10) + _L(' · ТЕМП ') + (1 / P.fire).toFixed(1) + _L('/С · ДАЛЬН ') + P.range + _L(' · ПРОБ ') + P.pierce + _L(' · БЕГ ') + P.spd + _L(' · КРИТ ') + Math.round(Math.min(45, 7 * P.crit)) + _L('% · УКЛОН ') + Math.round(P.dodge * 100) + '%'; txtC(s, W / 2, y, '#9a9a9a', 1); }
  function dim() { bx.globalAlpha = 0.82; bx.fillStyle = '#000'; bx.fillRect(0, TOP, W, H - TOP); bx.globalAlpha = 1; }
  function drawUpgrade() {
    var P = G.P; dim(); txtC(_L('УЛУЧШЕНИЯ'), W / 2, TOP + 16, '#ffffff', 2, true); txtC(_L('ОСТАЛОСЬ ВЫБРАТЬ: ') + P.upd + _L('   (1 / 2 / 3 ИЛИ ЛКМ)'), W / 2, TOP + 40, '#50e8ff', 1);
    for (var i = 0; i < G.cards.length; i++) { (function (i) { var c = G.cards[i], w = 170, h = 150, x = 45 + i * 190, y = TOP + 60, hot = over(x, y, w, h); card(x, y, w, h, hot);
      var cc = c.minus ? '#ffb040' : '#ffffff'; if (c.minus) { bx.fillStyle = '#ffb040'; bx.fillRect(x + 3, y + 3, w - 6, 2); txtC(_L('С МИНУСОМ'), x + w / 2, y + 8, '#ffb040', 1); }
      if (!drawSpr('ic_u_' + (has2('ic_u_' + c.id) ? c.id : ICU[c.id] || c.id), x + w / 2, y + 46, hot ? 1.75 : 1.6)) txtC(c.ic, x + w / 2, y + 22, hot ? '#50e8ff' : cc, 5); wrap(c.name, 13).forEach(function (l, j) { var sc = tw(l, 2) <= w - 12 ? 2 : 1; txtC(l, x + w / 2, y + (c.minus ? 78 : 86) + j * 18 + (sc === 1 ? 4 : 0), cc, sc); });
      if (c.desc) wrap(c.desc, 26).slice(0, 2).forEach(function (l, j) { txtC(l, x + w / 2, y + 108 + j * 10, '#9a9a9a', 1); }); txtC('' + (i + 1), x + w / 2, y + h - 18, '#5a5a5a', 1);
      G.btns.push([x, y, w, h, function () { pickCard(i); }]); })(i); }
    btn(W / 2 - 70, TOP + 222, 140, 24, _L('ЗАМЕНА  $') + rerU(), rerollCards, P.coins >= rerU() ? null : '#5a5a5a');
    statLine(H - 30); txt('$' + P.coins, 14, H - 30, '#ffd040', 1);
    if (G.msgT > 0 && G.msg) txtC(G.msg, W / 2, TOP + 252, '#ff6a42', 1);
    if (G.picked) { bx.globalAlpha = Math.min(1, G.picked.t * 2); txtC('+ ' + G.picked.name, W / 2, TOP + 44 + 170, '#50e8ff', 1); bx.globalAlpha = 1; }
  }
  function drawShop() {
    var P = G.P; dim(); txtC(_L('МАГАЗИН'), W / 2, TOP + 6, '#ffffff', 2, true); if (!drawSpr('ui_coin', W / 2 + 84, TOP + 13, 0.9)) {} txt('' + P.coins, W / 2 + 94, TOP + 9, '#ffd040', 2);
    if (G.shopFx > 0) G.shopFx -= 1 / 60;
    for (var i = 0; i < G.shop.length; i++) { (function (i) { var s = G.shop[i], w = 196, h = 84, x = 14 + (i % 3) * 206, y = TOP + 30 + Math.floor(i / 3) * 90, hot = over(x, y, w, h) && !s.sold, price = shopPrice(s), can = P.coins >= price, name, desc, col = '#ffffff', tag = null, tagC = '#50e8ff';
      var hint = null, hintC = '#5a5a5a';
      if (s.item) { name = s.item.name; desc = s.item.desc; if (s.item.minus) { col = '#ffb040'; tag = _L('С МИНУСОМ'); tagC = '#ffb040'; } var sy = synOf(s.item.id)[0];
        if (sy) { tag = (sy.anti ? _L('КОНФЛИКТ: ') : _L('СИНЕРГИЯ: ')) + sy.name; tagC = sy.anti ? '#ff6a42' : '#65ff9a'; hint = sy.desc; hintC = tagC; }
        else { var hs = SYN.filter(function (q) { return (q.a === s.item.id || q.b === s.item.id) && !P.syn[q.name]; })[0]; if (hs) { var po = itemOf(hs.a === s.item.id ? hs.b : hs.a); hint = (hs.anti ? '- ' : '+ ') + (po ? po.name : ''); hintC = hs.anti ? '#d0603a' : '#4ec070'; } } }   /* с чем связка и с чем конфликт — видно заранее */
      else { var k = s.sk, K = SKILLS[k.craft || k.skill]; col = '#50e8ff'; if (k.up) { name = K.name + ' ' + (P.skLv + 1); desc = _L('ЧАЩЕ И СИЛЬНЕЕ'); tag = _L('УЛУЧШИТЬ НАВЫК'); } else if (k.craft) { name = K.name; desc = SKILLS[k.skill].name + ' + ' + SKILLS[P.skill].name + ': ' + K.desc; tag = _L('СИНЕРГИЯ НАВЫКОВ'); tagC = '#65ff9a'; } else { name = K.name; desc = K.desc.replace('SHIFT: ', ''); tag = P.skill ? _L('ЗАМЕНИТ ') + SKILLS[P.skill].name : _L('НАВЫК (SHIFT)'); tagC = P.skill ? '#ff6a42' : '#50e8ff'; } }
      card(x, y, w, h, hot, false); if (s.sold) { txtC(_L('КУПЛЕНО'), x + w / 2, y + h / 2 - 6, '#5a5a5a', 2); return; }
      if (s.item) { var tc = TIER_COL[s.item.t || 1]; bx.fillStyle = tc; bx.fillRect(x + 3, y + 3, w - 6, 2); txt(TIER_NM[s.item.t || 1], x + 10, y + 7, tc, 1); }   /* редкость: полоса и номер */
      if (G.shopFx > 0) { bx.globalAlpha = Math.min(1, G.shopFx * 4); bx.strokeStyle = '#ffffff'; bx.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7); bx.globalAlpha = 1; }   /* новая выкладка: короткая белая кромка, без заливки */
      var icn = s.item ? icI(s.item.id) : 'ic_s_' + (s.sk.craft || s.sk.skill); bx.fillStyle = '#0c0c0c'; bx.fillRect(x + 8, y + 18, 36, 36); if (!uiFrame(x + 4, y + 14, 44, 44, col)) { bx.strokeStyle = col; bx.strokeRect(x + 8.5, y + 18.5, 35, 35); }
      if (!(has2(icn) && drawSpr(icn, x + 26, y + 36, 1))) txtC(s.item ? s.item.name.charAt(0) : K.ic, x + 26, y + 30, col, 2);
      var sc = tw(name, 2) <= w - 60 ? 2 : 1; txt(name, x + 52, y + (sc === 2 ? 8 : 11), col, sc);
      if (tag && tw(tag, 1) > w - 58 && sy) tag = (sy.anti ? '- ' : '+ ') + sy.name;   /* длинное имя связки не вылезает за карточку */
      if (tag) txt(tw(tag, 1) > w - 58 ? wrap(tag, Math.floor((w - 58) / 6))[0] : tag, x + 52, y + 26, tagC, 1);
      wrap(desc, 23).slice(0, hint ? 2 : 3).forEach(function (l, j) { txt(l, x + 52, y + 38 + j * 10, '#9a9a9a', 1); }); if (hint) txt(wrap(hint, 16)[0], x + 52, y + 58, hintC, 1);
      var have = s.item && P.items[s.item.id]; if (have) txt(_L('ЕСТЬ ') + have, x + 9, y + 57, '#5a5a5a', 1);
      txt('$' + price, x + w - 10 - tw('$' + price, 2), y + h - 22, can ? '#ffd040' : '#7a1020', 2); txt('' + (i + 1), x + 9, y + h - 16, '#5a5a5a', 1);
      G.btns.push([x, y, w, h, function () { buy(i); }]); })(i); }
    btn(150, TOP + 214, 150, 22, _L('ЗАМЕНА  $') + rerS(), rerollShop, P.coins >= rerS() ? null : '#5a5a5a');
    btn(340, TOP + 214, 150, 22, _L('ДАЛЬШЕ ▶'), nextLevel, '#ffd040');
    var syn = Object.keys(P.syn || {}), it = Object.keys(P.items).map(function (k) { var o = itemOf(k); return (o ? o.name : k) + (P.items[k] > 1 ? ' x' + P.items[k] : ''); }).join(' · ');   /* связки и предметы — переносом по ширине экрана, не больше 2 строк каждое */
    function wrapL(a, n) { var out = [], cur = ''; a.forEach(function (t) { var nx = cur ? cur + ' · ' + t : t; if (nx.length > n && cur) { out.push(cur); cur = t; } else cur = nx; }); if (cur) out.push(cur); return out; }   /* перенос только между названиями */
    var bl = []; if (syn.length) wrapL([_L('СВЯЗКИ:')].concat(syn), 98).slice(0, 2).forEach(function (l) { bl.push([l.replace(_L('СВЯЗКИ: · '), _L('СВЯЗКИ: ')), '#65ff9a']); }); if (it) wrapL(it.split(' · '), 98).slice(0, 2).forEach(function (l) { bl.push([l, '#5a5a5a']); });
    bl.forEach(function (q, j) { txtC(q[0], W / 2, H - 34 - bl.length * 10 + j * 10, q[1], 1); });
    if (G.msgT > 0 && G.msg) txtC(G.msg, W / 2, TOP + 242, G.msg.indexOf(_L('КОНФЛИКТ')) === 0 || G.msg.indexOf(_L('НУЖНО')) === 0 || G.msg.indexOf(_L('НЕ ХВАТАЕТ')) === 0 ? '#ff6a42' : '#65ff9a', 1);
    statLine(H - 26);
  }
  // у новых карт/предметов своего листа иконок ещё нет — берём иконку родственного (пока не пришёл icons3)
  var ICU = { tiny: 'rate', bigshot: 'size', grow: 'heart', shrinkme: 'dodge', heavy: 'dmg', scope: 'range', rush: 'speed' };
  var ICI = { lumber: 'spike', grove: 'regen', debt: 'greedy', lead: 'power', feather: 'needle', shrinker: 'dwarf', lens: 'prism', curse: 'luckpin', adrenal: 'spring', sniper: 'focus', shotgun: 'multi' };
  function icI(id) { return 'ic_i_' + (has2('ic_i_' + id) ? id : ICI[id] || id); }
  function drawAcc() {   // аксессуар: взять (старый снимается) или оставить
    var P = G.P, A = accOf(G.accOffer), cur = P.acc && accOf(P.acc); if (!A) return; dim(); var x = 170, y = TOP + 50, w = 300, h = 170; pxFrame(x, y, w, h); bx.fillStyle = '#c890ff'; bx.fillRect(x + 3, y + 3, w - 6, 2);
    txtC(_L('АКСЕССУАР'), W / 2, y + 12, '#c890ff', 1); bx.fillStyle = '#0c0c0c'; bx.fillRect(W / 2 - 22, y + 28, 44, 44); if (!uiFrame(W / 2 - 26, y + 24, 52, 52, '#c890ff')) { bx.strokeStyle = '#c890ff'; bx.strokeRect(W / 2 - 21.5, y + 28.5, 43, 43); }
    if (!drawSpr('ic_i_' + A.id, W / 2, y + 50, 1.2)) txtC(A.name.charAt(0), W / 2, y + 42, '#c890ff', 3);
    txtC(A.name, W / 2, y + 80, '#ffffff', 2); txtC(A.desc, W / 2, y + 100, '#9a9a9a', 1);
    txtC(cur ? _L('СЕЙЧАС: ') + cur.name + _L(' — СНИМЕТСЯ') : _L('СЛОТ ПУСТ'), W / 2, y + 114, cur ? '#ff6a42' : '#5a5a5a', 1);
    btn(x + 20, y + h - 36, 120, 24, _L('1  ВЗЯТЬ'), function () { accDone(true); }, '#c890ff'); btn(x + w - 140, y + h - 36, 120, 24, _L('2  ОСТАВИТЬ'), function () { accDone(false); });
  }
  function drawEnd() {   // финал: чёрный фон, луч прожектора, крупный Глеб празднует, салюты по бокам, дождь конфетти
    bx.fillStyle = '#000'; bx.fillRect(0, TOP, W, H - TOP); var t = G.mt, CC = ['#ffd040', '#50e8ff', '#ff3040', '#65ff9a', '#c890ff', '#ffffff'];
    if (has2('fx_cone')) { bx.save(); bx.translate(W / 2, TOP + 4); bx.rotate(Math.PI / 2); bx.globalAlpha = 0.22; drawSpr('fx_cone', 0, 0, (H - TOP - 30) / ART2.fx_cone[2], false, '#ffd040'); bx.restore(); bx.globalAlpha = 1; }
    G.fw = G.fw || []; G.fwT = (G.fwT || 0) - 1 / 60;
    if (G.fwT <= 0 && has2('fx_conf0')) { G.fwT = rnd(0.35, 0.8); var left = Math.random() < 0.5; G.fw.push({ x: left ? rnd(50, 190) : rnd(W - 190, W - 50), y: rnd(TOP + 40, 210), t: 0, k: rnd(1, 1.6) }); S.pop && S.pop(); }
    G.fw = G.fw.filter(function (c) { c.t += 1 / 60; if (c.t < 0.72) drawSpr('fx_conf' + Math.min(3, Math.floor(c.t / 0.18)), c.x, c.y, c.k); return c.t < 0.72; });
    G.cf = G.cf || []; if (G.cf.length < 90 && Math.random() < 0.7) G.cf.push({ x: rnd(0, W), y: TOP - 4, vy: rnd(30, 70), ph: rnd(0, 6), c: CC[(Math.random() * CC.length) | 0] });
    G.cf = G.cf.filter(function (c) { c.y += c.vy / 60; c.ph += 0.12; bx.fillStyle = c.c; bx.fillRect(Math.round(c.x + Math.sin(c.ph) * 4), Math.round(c.y), Math.sin(c.ph * 1.7) > 0 ? 3 : 1, 2); return c.y < H; });
    var gy = H - 46; bx.globalAlpha = 0.5; bx.fillStyle = '#ffd040'; for (var q = -46; q <= 46; q += 2) bx.fillRect(W / 2 + q, gy + 1 + ((q >> 1) & 1), 2, 1); bx.globalAlpha = 1;
    if (has2('gl_winH0')) drawSpr('gl_winH' + (Math.floor(G.t * 7) % 4), W / 2, gy, 1); else if (has2('gl_win0')) drawSpr('gl_win' + (Math.floor(G.t * 7) % 4), W / 2, gy, 2);
    var k = Math.min(1, t * 2); bx.globalAlpha = k; txtC(_L('ПОБЕДА'), W / 2, TOP + 14 - Math.round((1 - k) * 20), '#ffd040', 4, true); bx.globalAlpha = 1;
    if (t > 0.6) txtC(_L('ВСЕ 10 УРОВНЕЙ. БАДДИ И ВОУК.'), W / 2, TOP + 54, '#ffffff', 2);
    if (t > 1) txtC(_L('ПАДЕНИЙ: ') + G.deaths, W / 2, TOP + 76, '#9a9a9a', 1);
    if (t > 1.5 && Math.floor(G.t * 2) % 2) txtC(_L('ЛКМ — ВЫКЛЮЧИТЬ'), W / 2, H - 24, '#9a9a9a', 1);
  }
  var DEMO = { g: { n: 0, a: 1, m: 2, w: 3, s: 4 }, b: { n: 0, y: 1, a: 2, h: 3, k: 4, w: 5 }, v: { n: 0, r: 1, x: 2 } };   // буква эмоции в реплике -> столбец листа dlg_*
  function frame9(nm, x, y, w, h) {   // рамка из спрайта: углы как есть, края — повтором середины, внутри — растянутая середина
    var r = ART2[nm], sw = r[2], sh = r[3], c = Math.floor(Math.min(sw, sh) * 0.3), mw = sw - 2 * c, mh = sh - 2 * c, I = art2Img, i, n;
    bx.drawImage(I, r[0] + c, r[1] + c, mw, mh, x + c, y + c, w - 2 * c, h - 2 * c);
    for (i = x + c; i < x + w - c; i += mw) { n = Math.min(mw, x + w - c - i); bx.drawImage(I, r[0] + c, r[1], n, c, i, y, n, c); bx.drawImage(I, r[0] + c, r[1] + sh - c, n, c, i, y + h - c, n, c); }
    for (i = y + c; i < y + h - c; i += mh) { n = Math.min(mh, y + h - c - i); bx.drawImage(I, r[0], r[1] + c, c, n, x, i, c, n); bx.drawImage(I, r[0] + sw - c, r[1] + c, c, n, x + w - c, i, c, n); }
    bx.drawImage(I, r[0], r[1], c, c, x, y, c, c); bx.drawImage(I, r[0] + sw - c, r[1], c, c, x + w - c, y, c, c); bx.drawImage(I, r[0], r[1] + sh - c, c, c, x, y + h - c, c, c); bx.drawImage(I, r[0] + sw - c, r[1] + sh - c, c, c, x + w - c, y + h - c, c, c);
  }
  function drawDlg() {
    var D = G.dlg, x = 20, y = H - 118, w = 600, h = 104, who = D.who[D.i], emo = D.emo[D.i], vk = who === 'v', gl2 = who === 'g';
    var own = has2('df_' + who) && has2('dp_' + who + '00');   // свои окно и портреты (листы dlg_gleb / dlg_buddy / dlg_voke)
    if (own) {   // окно: рамка персонажа, слева — портрет в своей нише с подсветкой, сверху — табличка с именем
      var AC = gl2 ? '#50e8ff' : vk ? '#ff3040' : '#ffd040', BGc = gl2 ? '#06141a' : vk ? '#2a2a2e' : '#161004';   /* у Воука тело чёрно-красное — ниша серая, иначе силуэт тонет */
      var oy = y + 8, oh = h - 8, tk = D.n < (D.lines[D.i] || '').length, col = (DEMO[who] || DEMO.b)[emo] || 0, mo = tk && Math.floor(G.t * 8) % 2 ? 1 : 0;
      bx.globalAlpha = 0.55; bx.fillStyle = '#000'; bx.fillRect(x + 4, oy + 5, w, oh); bx.globalAlpha = 1;   // тень под окном
      frame9('df_' + who, x, oy, w, oh);
      var FR = has2('df_port') && ART2.df_port, fpi = (window.__bhaArt && window.__bhaArt.fpi) || [12, 20];
      var fxp = x + 8, fyp = FR ? oy + oh - FR[3] + 6 : 0;   // рамка ниши: низ чуть ниже окна, уши торчат над кромкой
      var px = FR ? fxp + Math.round(fpi[0]) : x + 12, py = FR ? fyp + Math.round(fpi[1]) : oy + 10, pw = FR ? 80 : 84, ph = FR ? FR[3] - Math.round(fpi[1]) - Math.round(fpi[0]) : oh - 20;
      bx.fillStyle = BGc; bx.fillRect(px, py, pw, ph);
      bx.globalAlpha = vk ? 0.1 : 0.18; bx.fillStyle = AC; for (var gl = 0; gl < 6; gl++) bx.fillRect(px + gl * 2, py + ph - 10 - gl * 6, pw - gl * 4, 6); bx.globalAlpha = 1;   // мягкое свечение снизу
      bx.globalAlpha = 0.12; bx.fillStyle = '#000'; for (var sl = py; sl < py + ph; sl += 2) bx.fillRect(px, sl, pw, 1); bx.globalAlpha = 1;   // строки как на мониторе
      if (vk && Math.random() < 0.06) col = (Math.random() * 3) | 0;
      bx.save(); bx.beginPath(); bx.rect(px, py, pw, ph); bx.clip();
      drawSpr('dp_' + who + col + mo, px + pw / 2 + (vk && Math.random() < 0.1 ? rnd(-3, 3) : 0), py + ph + 2 + (tk ? 0 : Math.round(Math.sin(G.t * 2) * 1)), 1); bx.restore();
      if (FR) drawSpr('df_port', fxp, fyp, 1, false, AC);   // общая белая рамка, перекрашенная в цвет героя
      else { bx.fillStyle = AC; bx.fillRect(px - 1, py - 1, pw + 2, 1); bx.fillRect(px - 1, py + ph, pw + 2, 1); bx.fillRect(px - 1, py, 1, ph); bx.fillRect(px + pw, py, 1, ph); }
      var nm = gl2 ? _L('ГЛЕБ') : vk ? _L('ВОУК') : _L('БАДИХОРРОР'), nx = x + 124;
      if (has2('df_name')) {   // табличка: концы как есть, середина растянута под длину имени
        var NR = ART2.df_name, nh = NR[3], ce = Math.round(nh * 0.8), nw = Math.max(2 * ce + 10, tw(nm, 2) + 2 * ce - 6), ny = y - 8, tc = sprite('df_name', 1, false, AC).c;
        bx.drawImage(tc, 0, 0, ce, nh, nx, ny, ce, nh); bx.drawImage(tc, ce, 0, NR[2] - 2 * ce, nh, nx + ce, ny, nw - 2 * ce, nh); bx.drawImage(tc, NR[2] - ce, 0, ce, nh, nx + nw - ce, ny, ce, nh);
        txt(nm, nx + (nw - tw(nm, 2)) / 2, ny + Math.round((nh - 14) / 2), AC, 2);
      } else { var nw2 = tw(nm, 2) + 16, ny2 = y - 7; bx.fillStyle = '#000'; bx.fillRect(nx, ny2, nw2, 21); bx.fillStyle = AC; bx.fillRect(nx, ny2, nw2, 1); bx.fillRect(nx, ny2 + 20, nw2, 1); bx.fillRect(nx, ny2 + 1, 1, 19); bx.fillRect(nx + nw2 - 1, ny2 + 1, 1, 19); txt(nm, nx + 8, ny2 + 4, AC, 2); }
      if (gl2 && has2('df_gear') && !FR) drawSpr('df_gear', x + 2, oy - ART2.df_gear[3] + Math.floor(ART2.df_g[3] * 0.3), 1);
      if (who === 'b' && has2('df_born')) { drawSpr('df_born', x + w - 8, oy + 4, 1); }
      var s2 = (D.lines[D.i] || '').slice(0, Math.floor(D.n)), tx2 = x + 124;
      wrap(s2, 36).forEach(function (l, i) { txt(l, tx2 + 1, oy + 24 + i * 20 + 1, '#000', 2); txt(l, tx2, oy + 24 + i * 20, vk ? '#ff6070' : '#ffffff', 2); });
      if (!tk) { var by = oy + oh - 20 + Math.round(Math.abs(Math.sin(G.t * 4)) * -3); bx.fillStyle = AC; for (var tr2 = 0; tr2 < 5; tr2++) bx.fillRect(x + w - 32 + tr2, by + tr2, 10 - tr2 * 2, 1); }   // «дальше» — подпрыгивающая стрелка
      return;
    }
    pxFrame(x, y, w, h, vk);
    var talking = D.n < (D.lines[D.i] || '').length, set = (POR[who] || POR.b)[emo] || (POR[who] || POR.b).n, fi = talking && Math.floor(G.t * 8) % 2 ? set[1] : set[0];
    if (vk && Math.random() < 0.08) fi = [17, 19, 20, 22][(Math.random() * 4) | 0];
    var pr = artOk() && ART['pr' + fi], ix = x + 14, iy = y + 12;
    if (pr) { bx.fillStyle = vk ? '#ff3040' : '#ffffff'; bx.fillRect(ix - 2, iy - 2, 76, 2); bx.fillRect(ix - 2, iy + 80, 76, 2); bx.fillRect(ix - 2, iy, 2, 80); bx.fillRect(ix + 72, iy, 2, 80); bx.drawImage(artImg, pr[0], pr[1], pr[2], pr[3], ix + (vk && Math.random() < 0.1 ? rnd(-3, 3) : 0), iy, 72, 80); }
    var s = (D.lines[D.i] || '').slice(0, Math.floor(D.n)), tx = x + 104;
    txt(gl2 ? _L('ГЛЕБ') : vk ? _L('ВОУК') : _L('БАДИХОРРОР'), tx, y + 14, gl2 ? '#50e8ff' : vk ? '#ff3040' : '#ffd040', 2);
    wrap(s, 38).forEach(function (l, i) { txt(l, tx, y + 40 + i * 19, vk ? '#ff3040' : '#ffffff', 2); });
    if (!talking && Math.floor(G.t * 2) % 2) { bx.fillStyle = vk ? '#ff3040' : '#ffffff'; for (var tr = 0; tr < 4; tr++) bx.fillRect(x + w - 30 + tr, y + h - 22 + tr, 8 - tr * 2, 1); }
  }
  function drawCursor() {
    var x = Math.round(mouse.x), y = Math.round(mouse.y);
    if (G.mode === 'play' && !G.paused && !G.dlg) { bx.fillStyle = '#000'; bx.fillRect(x - 6, y - 1, 13, 3); bx.fillRect(x - 1, y - 6, 3, 13); bx.fillStyle = G.P && G.P.jamT > 0 ? '#ff3040' : '#50e8ff'; bx.fillRect(x - 5, y, 4, 1); bx.fillRect(x + 2, y, 4, 1); bx.fillRect(x, y - 5, 1, 4); bx.fillRect(x, y + 2, 1, 4); }
    else { bx.fillStyle = '#000'; for (var i = 0; i < 9; i++) bx.fillRect(x - 1, y + i - 1, Math.max(2, 7 - i) + 2, 1); bx.fillStyle = '#ffffff'; for (var j = 0; j < 7; j++) bx.fillRect(x, y + j, Math.max(1, 6 - j), 1); }
  }
  function compose() {
    var o = fx2; o.imageSmoothingEnabled = false; o.globalAlpha = 1; o.fillStyle = '#000'; o.fillRect(0, 0, W, H);
    var sx = 1, sy = 1, fl = 0;
    if (G.crt) { var t = G.crt.t; if (G.crt.mode === 'on') { sx = t < 0.18 ? Math.max(0.02, t / 0.18) : 1; sy = t < 0.18 ? 0.006 : Math.min(1, (t - 0.18) / 0.22); fl = t < 0.45 ? (1 - t / 0.45) * 0.35 : 0; } else { sy = t < 0.2 ? Math.max(0.006, 1 - t / 0.2) : 0.006; sx = t < 0.2 ? 1 : Math.max(0, 1 - (t - 0.2) / 0.3); } }
    var dw = Math.round(W * sx), dh = Math.round(H * sy), dx = (W - dw) >> 1, dy = (H - dh) >> 1;
    if (sy < 0.02) { if (sx > 0.01) { o.fillStyle = '#fff'; o.fillRect(dx, (H >> 1) - 1, dw, 2); } } else o.drawImage(bc, dx, dy, dw, dh);
    if (fl > 0 && sy >= 0.02) { o.globalAlpha = Math.round(fl * 8) / 10; o.fillStyle = '#fff'; o.fillRect(dx, dy, dw, dh); o.globalAlpha = 1; }
  }
  function output() { escHoldDraw(); compose(); if (gl) { gl.bindTexture(gl.TEXTURE_2D, glTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fc); gl.uniform1f(glU.time, (performance.now() * 0.001) % 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); } else cpuOut(); }

  // ---------------------------------------------------------------- ввод (перехватываем всё, пока игра на экране)
  var escSwallow = false;
  function onKey(e) {
    if (!G.on) { if (escSwallow && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (e.type === 'keyup') escSwallow = false; } return; }
    e.preventDefault(); e.stopImmediatePropagation();
    var down = e.type === 'keydown', c = e.code;
    if (c === 'Escape') { if (down && !e.repeat) { G.escHeld = true; G.escT = 0; } else if (!down) { if (G.escHeld && G.escT < 0.35 && (G.mode === 'play' || G.paused)) { G.paused = !G.paused; S.pause(); music(G.paused ? 'calm' : lvMusic(G.lv)); } G.escHeld = false; G.escT = 0; } return; }
    if (down && !e.repeat) {
      if (c === 'Enter' || c === 'NumpadEnter') pressed.confirm = true;
      if (c === 'Space') pressed.jump = true; if (c === 'ShiftLeft' || c === 'ShiftRight' || c === 'KeyE') pressed.skill = true;
      if (c === 'ArrowUp' || c === 'KeyW') pressed.up = true; if (c === 'ArrowDown' || c === 'KeyS') pressed.down = true;
      if (c === 'Digit1' || c === 'Numpad1') pressed.n1 = true; if (c === 'Digit2' || c === 'Numpad2') pressed.n2 = true; if (c === 'Digit3' || c === 'Numpad3') pressed.n3 = true; if (c === 'Digit4' || c === 'Numpad4') pressed.n4 = true; if (c === 'Digit5' || c === 'Numpad5') pressed.n5 = true; if (c === 'Digit6' || c === 'Numpad6') pressed.n6 = true; if (c === 'KeyR') pressed.reroll = true;
      if (c === 'KeyP' && G.mode === 'play') { G.paused = !G.paused; S.pause(); music(G.paused ? 'calm' : lvMusic(G.lv)); }
    }
    keys[c] = down;
  }
  function mapMouse(e) { if (!cv || e.clientX == null) return; var r = cv.getBoundingClientRect(), s = Math.min(r.width / W, r.height / H) || 1, ox = r.left + (r.width - W * s) / 2, oy = r.top + (r.height - H * s) / 2; mouse.x = clamp((e.clientX - ox) / s, 0, W - 1); mouse.y = clamp((e.clientY - oy) / s, 0, H - 1); }
  function onMouse(e) {
    if (!G.on) return; e.preventDefault(); e.stopImmediatePropagation(); mapMouse(e);
    if (e.type === 'pointermove' || e.type === 'mousemove') { G.mouseMoved = true; return; }
    // кнопка — по pointer-событиям: preventDefault на pointerdown отменяет у Chrome mousedown/mouseup (из-за этого ЛКМ раньше не работала вовсе)
    if ((e.type === 'pointerdown' || e.type === 'mousedown') && e.button === 0) { if (!mouse.down) mouse.cl = true; mouse.down = true; if (e.type === 'pointerdown' && cv && cv.setPointerCapture && e.pointerId != null) try { cv.setPointerCapture(e.pointerId); } catch (er) {} }
    if ((e.type === 'pointerup' || e.type === 'mouseup') && e.button === 0) mouse.down = false;
  }
  function onBlur() { keys = Object.create(null); mouse.down = false; if (G.on && G.mode === 'play' && !G.paused) { G.paused = true; music('calm'); } }   // свернул окно — пауза; в паузе играет спокойная версия трека (такт тот же)
  var hooked = false;
  function hook() { if (hooked) return; hooked = true; window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onKey, true);
    ['pointerdown', 'pointerup', 'pointermove', 'mousemove', 'mousedown', 'mouseup', 'click', 'contextmenu', 'wheel', 'dblclick', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, onMouse, { capture: true, passive: false }); });
    window.addEventListener('blur', onBlur); document.addEventListener('visibilitychange', function () { if (document.hidden) onBlur(); }); }

  // ---------------------------------------------------------------- цикл, вход / выход
  function frame(now) {
    if (!G.on) return; raf = requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - lastT) / 1000 || 0); lastT = now;
    var n = Math.max(1, Math.min(6, Math.ceil(dt / STEP - 0.001))), sd = dt / n;
    var PF = window.__bhaProf, t0 = PF ? performance.now() : 0;   // замер для тестов (выключен, пока нет window.__bhaProf)
    if (dt > 0) for (var i = 0; i < n; i++) { update(sd); if (!G.on) return; if (i === 0) { pressed = Object.create(null); mouse.cl = false; } }
    var t1 = PF ? performance.now() : 0; render();
    if (PF) { var t2 = performance.now(); PF.n++; PF.u += t1 - t0; PF.r += t2 - t1; PF.mx = Math.max(PF.mx, t2 - t0); if (t2 - t0 > 30) PF.slow++; PF.spr = Object.keys(sprC).length; PF.en = G.en ? G.en.length : 0; PF.eb = G.eb ? G.eb.length : 0; PF.fx = G.fx.length; }
  }
  function start(o) {
    if (G.on) return; opts = o || {};
    fontInit(); audioInit(); hook();
    if (!cv) {
      cv = document.createElement('canvas'); cv.id = 'bharenaCv'; cv.width = W; cv.height = H;
      cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9500;background:#000;object-fit:contain;image-rendering:pixelated;image-rendering:crisp-edges;cursor:none;display:none';
      document.body.appendChild(cv); if (!glInit(cv)) octx = cv.getContext('2d');
      bc = document.createElement('canvas'); bc.width = W; bc.height = H; bx = bc.getContext('2d');
      fc = document.createElement('canvas'); fc.width = W; fc.height = H; fx2 = fc.getContext('2d', { willReadFrequently: !gl });
    }
    if (!art2Img && window.__bhaArt) { ART2 = window.__bhaArt.map; art2Img = new Image(); art2Img.onload = function () { sprC = {}; }; art2Img.src = window.__bhaArt.src;
      Object.keys(window.__bhaArt.bg || {}).forEach(function (k) { var im = new Image(); im.onload = function () { delete bgC[k]; }; im.src = window.__bhaArt.bg[k]; BGI[k] = im; }); }
    if (!artImg && window.__bhsArt) { ART = window.__bhsArt.map; artImg = new Image(); artImg.onload = function () { sprC = {}; }; artImg.src = window.__bhsArt.src; }
    keys = Object.create(null); pressed = Object.create(null); mouse.down = false; mouse.cl = false;
    G = { on: true, t: 0, mode: 'boot', mt: 0, crt: { mode: 'on', t: 0 }, save: loadSave(), sel: 0, btns: [], deaths: 0, shake: 0, flash: 0, glitch: 0, msg: '', msgT: 0, escT: 0, escHeld: false, paused: false, result: null, fx: [], nums: [] };
    cv.style.display = 'block'; S.crtOn(); musMode = '';
    lastT = performance.now(); raf = requestAnimationFrame(frame);
  }
  function exit() { if (!G.on || (G.crt && G.crt.mode === 'off')) return; music(''); S.crtOff(); G.crt = { mode: 'off', t: 0 }; escSwallow = true; G.paused = false; }
  function finish() {
    G.on = false; cancelAnimationFrame(raf); if (cv) cv.style.display = 'none'; keys = Object.create(null); mouse.down = false;
    var res = G.result || (G.lv ? { lost: G.deaths > 0, quit: true, level: G.lv } : { quit: true }); res.deaths = G.deaths || 0; if (G.lv) res.level = res.level || G.lv;
    if (ownCtx && A) { try { A.close(); } catch (e) {} A = null; }
    var cb = opts && opts.onExit; opts = null; if (cb) setTimeout(function () { cb(res); }, 0);
  }
  window.BHArena = { start: start, active: function () { return !!G.on; }, stats: function () { var s = loadSave(); return { won: !!s.won, best: s.best || 0, lv: s.lv || 0 }; }, reset: function () { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} } };
  __dv.bhaGod = function () { if (!G.on) return 'игра не идёт'; G.god = !G.god; return G.god ? 'бессмертие вкл' : 'бессмертие выкл'; };
  __dv.bhaMoney = function (n) { if (!G.on || !G.P) return 'не в забеге'; G.P.coins += n || 100; return 'монет: ' + G.P.coins; };
  __dv.bhaLevel = function (n) { if (!G.on) return 'игра не идёт'; n = clamp(n | 0, 1, 10); if (!G.P) G.P = newPlayer(); G.dlg = null; G.bag = G.bag || null; startLevel(n); return 'уровень ' + n; };
  __dv.bhaWin = function () { if (!G.on || G.mode !== 'play') return 'не в бою'; if (G.boss && !G.boss.dead) { G.boss.hp = 0; killEnemy(G.boss); return 'босс повержен'; } if (G.L.goal === 'kill') G.kills = G.L.n; else G.goalT = G.L.t; return 'уровень пройден'; };
  __dv.bhaState = function () { if (!G.on) return 'выкл'; var P = G.P; return { mode: G.mode, lv: G.lv, kills: G.kills, en: G.en ? G.en.length : 0, eb: G.eb ? G.eb.length : 0, sh: G.sh ? G.sh.length : 0, hp: P && P.hp, coins: P && P.coins, upd: P && P.upd, boss: G.boss && { who: G.boss.boss, hp: Math.round(G.boss.hp), max: G.boss.max, pat: G.boss.pat }, music: musMode, dlg: !!G.dlg, paused: G.paused }; };
  __dv.__bhaSim = function (steps, bot) { for (var i = 0; i < steps; i++) { if (!G.on) return; if (bot) bot(G); update(STEP); pressed = Object.create(null); mouse.cl = false; } };   // тест: быстрый прогон без отрисовки
  __dv.__bhaNewRun = function (bank) { G.deaths = 0; G.dlg = null; newRun(bank || 0); G.dlg = null; };
  window.__bhaTune = TUNE; __dv.__bhaPrice = function (s) { return shopPrice(s); };
  window.__bhaTest = { get G() { return G; }, bc: function () { return bc; }, mouse: mouse, keys: function () { return keys; }, press: function (k) { pressed[k] = true; }, fn: { nextLevel: nextLevel, hurtTree: hurtTree, die: die, spawnBuddy: spawnBuddy, spawnVoke: spawnVoke, itemOf: itemOf, makeEnemy: makeEnemy, addEnemy: addEnemy, makeElite: makeElite, offerAcc: offerAcc, openShop: openShop, levelUpMenu: levelUpMenu, drop: drop, rollShop: rollShop }, click: function (x, y) { mouse.x = x; mouse.y = y; mouse.cl = true; } };
})();
