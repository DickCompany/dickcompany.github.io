/* Достижения второй части: один список на игру и на сайт. Открытое хранится отдельно от сейва (bh2_ach_v1),
   поэтому «Новая игра» его не стирает. BH2ACH.sync() → { ids новых }, BH2ACH.state(), BH2ACH.info() — для сайта. */
(function () {
  'use strict';
  var KEY = 'bh2_ach_v1', ORD = ['prologue', 'night', 'escape', 'home', 'day2', 'night2', 'escape2', 'home2', 'day3', 'night3', 'escape3', 'home3', 'day4', 'night4', 'escape4', 'home4', 'day5', 'night5', 'escape5', 'boss5', 'fin5'];
  function J(k) { try { return JSON.parse(localStorage.getItem(k) || 'null') || {}; } catch (e) { return {}; } }
  function ctx() {
    var s = J('bh2_save'), i = ORD.indexOf(s.stage), c = 0, n, k, D; if (s.stage === 'done' || s.gameDone) i = 99;
    for (n in s.n6cn || {}) { D = s.n6cn[n] && s.n6cn[n].done; if (D) for (k in D) if (D[k]) c++; }
    var mg = s.mg || {}, m = ['fight', 'tetris', 'slash', 'rhythm', 'arena', 'doom'].filter(function (q) { return mg[q]; }).length + (s.n7dream ? 1 : 0), x = s.n7x || {}, op = 0; for (k in x.open || {}) if (x.open[k]) op++;
    return { s: s, i: i, cn: c, mg: mg, m: m, bb: x.bb | 0, op: op, past: function (q) { return i > ORD.indexOf(q); }, egg: !!J('bh2_egg').at };
  }
  /* n — раздел, k — портрет из атласа, h — скрывать условие, пока закрыто */
  var L = [
    ['n1', _L('Первая смена'), _L('Досидеть до шести в офисе датацентра.'), _L('МИНДЕР|0'), function (c) { return c.s.wins > 0 || c.past('night'); }],
    ['e1', _L('Не костюм'), _L('Уйти из офиса, когда он захлопнулся.'), _L('БАДИХОРРОР|0'), function (c) { return c.past('escape'); }],
    ['n2', _L('Сходка сорвана'), _L('Пережить ночь в старом крыле.'), _L('ГРИФ|0'), function (c) { return c.past('night2'); }],
    ['e2', _L('Грузовой лифт'), _L('Запустить лифт и найти, с чего всё началось.'), _L('ПРОТЕИН|0'), function (c) { return c.past('escape2'); }],
    ['n3', _L('Минус в ядре'), _L('Не замёрзнуть и не уснуть до шести.'), _L('РУШАНЧИК|0'), function (c) { return !!c.s.n3done || c.past('night3'); }],
    ['e3', _L('Карта на имя 47'), _L('Вынести из ядра карту доступа.'), _L('МОГЗ|0'), function (c) { return c.past('escape3'); }],
    ['n4', _L('Под давлением'), _L('Дожить до утра в паровом подвале.'), _L('НАТАЛЬЯ|0'), function (c) { return !!c.s.n4done || c.past('night4'); }],
    ['e4', _L('Шаг в шаг'), _L('Стравить пар и не остановиться.'), _L('ТЕАНИН|0'), function (c) { return !!c.s.n4escDone || c.past('escape4'); }],
    ['n5', _L('Дубль пятый'), _L('Отстоять ночь в павильоне.'), _L('РЕЖИССЁР|0'), function (c) { return !!c.s.n5done || c.past('night5'); }, 1],
    ['e5', _L('Три кнопки'), _L('Догнать тех, кто убегает.'), _L('СТОП-КАДР|0'), function (c) { return c.past('escape5'); }, 1],
    ['b5', _L('Главная роль'), _L('Разобрать гиганта на массовку.'), _L('ГИГАНТ|0'), function (c) { return c.past('boss5'); }, 1],
    ['fin', _L('Стоп. Снято'), _L('Досмотреть до титров.'), _L('ВОУК|0'), function (c) { return !!c.s.gameDone; }, 1],
    ['n6p', _L('Файл удалён'), _L('Прийти в себя там, куда падает стёртое.'), _L('СКЕЛЕТ|0'), function (c) { return !!c.s.n6pro || !!c.s.n6done; }, 1],
    ['n6', _L('Не верь голосу'), _L('Дойти до семи утра.'), _L('КОШМАРНЫЙ ГЛЕБ|0'), function (c) { return !!c.s.n6done; }, 1],
    ['n7o', _L('Сорок шестой'), _L('Открыть последнюю ночь.'), _L('НАЗАР|0'), function (c) { return !!c.s.n7open; }, 1],
    ['n7', _L('Седьмая ночь'), _L('Выйти из неё.'), _L('ТЕНЕВОЙ ВОУК|0'), function (c) { return !!c.s.n7done; }, 1],
    ['n7g', _L('Тихий двор'), _L('Увидеть хорошую концовку.'), _L('ИКСКОТЯ|0'), function (c) { return c.s.n7end === 'good' && !!c.s.n7done; }, 1],
    ['mf', _L('Лови кулаком'), _L('Выиграть «Бой с Бадихоррором».'), _L('БАДИХОРРОР|1'), function (c) { return !!c.mg.fight; }],
    ['mt', _L('Всё падает быстрее'), _L('Выиграть «Баддис».'), _L('ГУСЕНИЦЫ|0'), function (c) { return !!c.mg.tetris; }],
    ['ms', _L('Свети ему в лицо'), _L('Выиграть «Бадди Комбат».'), _L('КОШКИ|0'), function (c) { return !!c.mg.slash; }],
    ['mr', _L('Голос не отдал'), _L('Допеть все песни «Бадди Бита».'), _L('СОВА|0'), function (c) { return !!c.mg.rhythm; }],
    ['ma', _L('Экзамен сдан'), _L('Пройти арену целиком.'), _L('ДРОПСЕТ|0'), function (c) { return !!c.mg.arena; }],
    ['md', _L('Пока я ещё я'), _L('Дойти до дна «Бездны».'), _L('ТЕНЕВОЙ БАДДИ|0'), function (c) { return !!c.mg.doom; }, 1],
    ['mz', _L('Это был сон'), _L('Выиграть седьмую игру.'), _L('КОШКИ|2'), function (c) { return !!c.s.n7dream; }, 1],
    ['m7', _L('Полная дискета'), _L('Выиграть все семь мини-игр.'), _L('ОБЕСИТИ|0'), function (c) { return c.m >= 7; }],
    ['bon', 'Big Bon', _L('Накопить в казино 460 монет.'), _L('ЗОЛОТОЙ БАДИХОРРОР|0'), function (c) { return c.bb >= 460; }],
    ['key', _L('Повезло с замком'), _L('Выбить в казино хоть что-нибудь закрытое.'), 'BILL CIPHER|0', function (c) { return c.op > 0; }],
    ['c1', _L('Своя расстановка'), _L('Пройти один челлендж кастом найта.'), _L('СИКССЕВЕН|0'), function (c) { return c.cn >= 1; }],
    ['c10', _L('Сверхурочные'), _L('Пройти десять челленджей.'), _L('ТЕСТОСТЕРОН|0'), function (c) { return c.cn >= 10; }],
    ['c43', _L('Все на максимуме'), _L('Пройти все сорок три челленджа.'), _L('ЗОЛОТОЙ ВОУК|0'), function (c) { return c.cn >= 43; }],
    ['egg', _L('Помехи'), _L('Поймать запись, которой нет в игре.'), 'MIND2.EXE|0', function (c) { return c.egg; }, 1]
  ].map(function (a) { return { id: a[0], title: a[1], desc: a[2], k: a[3], test: a[4], hide: !!a[5] }; });
  function state() { return J(KEY); }
  function sync() { var c = ctx(), st = state(), nw = []; L.forEach(function (a) { if (!st[a.id]) try { if (a.test(c)) { st[a.id] = Date.now(); nw.push(a.id); } } catch (e) {} }); if (nw.length) try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} return nw; }
  /* сколько ночей позади: 0..7; и открыта ли ночь n на сайте (без спойлеров вперёд) */
  function info() { var c = ctx(), st = state(), k = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'], d = {}, n = 0, t = 0; k.forEach(function (q, i) { d[i + 1] = !!st[q]; if (st[q]) n = i + 1; }); L.forEach(function (a) { if (st[a.id]) t++; }); return { done: d, n: n, fin: !!st.fin, good: !!st.n7g, got: t, all: L.length, cn: c.cn, mg: c.m, played: !!c.s.stage && c.s.stage !== 'prologue' || !!c.s.played, stage: c.s.stage || '', seen: J('bh2_seen_v1') }; }
  window.BH2ACH = { list: L, sync: sync, state: state, info: info };
  if (window.BH2_IN_GAME) { sync(); setInterval(sync, 2500); addEventListener('pagehide', sync); }
})();
