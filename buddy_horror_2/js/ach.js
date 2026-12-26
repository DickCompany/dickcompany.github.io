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
    ['n1', 'Первая смена', 'Досидеть до шести в офисе датацентра.', 'МИНДЕР|0', function (c) { return c.s.wins > 0 || c.past('night'); }],
    ['e1', 'Не костюм', 'Уйти из офиса, когда он захлопнулся.', 'БАДИХОРРОР|0', function (c) { return c.past('escape'); }],
    ['n2', 'Сходка сорвана', 'Пережить ночь в старом крыле.', 'ГРИФ|0', function (c) { return c.past('night2'); }],
    ['e2', 'Грузовой лифт', 'Запустить лифт и найти, с чего всё началось.', 'ПРОТЕИН|0', function (c) { return c.past('escape2'); }],
    ['n3', 'Минус в ядре', 'Не замёрзнуть и не уснуть до шести.', 'РУШАНЧИК|0', function (c) { return !!c.s.n3done || c.past('night3'); }],
    ['e3', 'Карта на имя 47', 'Вынести из ядра карту доступа.', 'МОГЗ|0', function (c) { return c.past('escape3'); }],
    ['n4', 'Под давлением', 'Дожить до утра в паровом подвале.', 'НАТАЛЬЯ|0', function (c) { return !!c.s.n4done || c.past('night4'); }],
    ['e4', 'Шаг в шаг', 'Стравить пар и не остановиться.', 'ТЕАНИН|0', function (c) { return !!c.s.n4escDone || c.past('escape4'); }],
    ['n5', 'Дубль пятый', 'Отстоять ночь в павильоне.', 'РЕЖИССЁР|0', function (c) { return !!c.s.n5done || c.past('night5'); }, 1],
    ['e5', 'Три кнопки', 'Догнать тех, кто убегает.', 'СТОП-КАДР|0', function (c) { return c.past('escape5'); }, 1],
    ['b5', 'Главная роль', 'Разобрать гиганта на массовку.', 'ГИГАНТ|0', function (c) { return c.past('boss5'); }, 1],
    ['fin', 'Стоп. Снято', 'Досмотреть до титров.', 'ВОУК|0', function (c) { return !!c.s.gameDone; }, 1],
    ['n6p', 'Файл удалён', 'Прийти в себя там, куда падает стёртое.', 'СКЕЛЕТ|0', function (c) { return !!c.s.n6pro || !!c.s.n6done; }, 1],
    ['n6', 'Не верь голосу', 'Дойти до семи утра.', 'КОШМАРНЫЙ ГЛЕБ|0', function (c) { return !!c.s.n6done; }, 1],
    ['n7o', 'Сорок шестой', 'Открыть последнюю ночь.', 'НАЗАР|0', function (c) { return !!c.s.n7open; }, 1],
    ['n7', 'Седьмая ночь', 'Выйти из неё.', 'ТЕНЕВОЙ ВОУК|0', function (c) { return !!c.s.n7done; }, 1],
    ['n7g', 'Тихий двор', 'Увидеть хорошую концовку.', 'ИКСКОТЯ|0', function (c) { return c.s.n7end === 'good' && !!c.s.n7done; }, 1],
    ['mf', 'Лови кулаком', 'Выиграть «Бой с Бадихоррором».', 'БАДИХОРРОР|1', function (c) { return !!c.mg.fight; }],
    ['mt', 'Всё падает быстрее', 'Выиграть «Баддис».', 'ГУСЕНИЦЫ|0', function (c) { return !!c.mg.tetris; }],
    ['ms', 'Свети ему в лицо', 'Выиграть «Бадди Комбат».', 'КОШКИ|0', function (c) { return !!c.mg.slash; }],
    ['mr', 'Голос не отдал', 'Допеть все песни «Бадди Бита».', 'СОВА|0', function (c) { return !!c.mg.rhythm; }],
    ['ma', 'Экзамен сдан', 'Пройти арену целиком.', 'ДРОПСЕТ|0', function (c) { return !!c.mg.arena; }],
    ['md', 'Пока я ещё я', 'Дойти до дна «Бездны».', 'ТЕНЕВОЙ БАДДИ|0', function (c) { return !!c.mg.doom; }, 1],
    ['mz', 'Это был сон', 'Выиграть седьмую игру.', 'КОШКИ|2', function (c) { return !!c.s.n7dream; }, 1],
    ['m7', 'Полная дискета', 'Выиграть все семь мини-игр.', 'ОБЕСИТИ|0', function (c) { return c.m >= 7; }],
    ['bon', 'Big Bon', 'Накопить в казино 460 монет.', 'ЗОЛОТОЙ БАДИХОРРОР|0', function (c) { return c.bb >= 460; }],
    ['key', 'Повезло с замком', 'Выбить в казино хоть что-нибудь закрытое.', 'BILL CIPHER|0', function (c) { return c.op > 0; }],
    ['c1', 'Своя расстановка', 'Пройти один челлендж кастом найта.', 'СИКССЕВЕН|0', function (c) { return c.cn >= 1; }],
    ['c10', 'Сверхурочные', 'Пройти десять челленджей.', 'ТЕСТОСТЕРОН|0', function (c) { return c.cn >= 10; }],
    ['c43', 'Все на максимуме', 'Пройти все сорок три челленджа.', 'ЗОЛОТОЙ ВОУК|0', function (c) { return c.cn >= 43; }],
    ['egg', 'Помехи', 'Поймать запись, которой нет в игре.', 'MIND2.EXE|0', function (c) { return c.egg; }, 1]
  ].map(function (a) { return { id: a[0], title: a[1], desc: a[2], k: a[3], test: a[4], hide: !!a[5] }; });
  function state() { return J(KEY); }
  function sync() { var c = ctx(), st = state(), nw = []; L.forEach(function (a) { if (!st[a.id]) try { if (a.test(c)) { st[a.id] = Date.now(); nw.push(a.id); } } catch (e) {} }); if (nw.length) try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} return nw; }
  /* сколько ночей позади: 0..7; и открыта ли ночь n на сайте (без спойлеров вперёд) */
  function info() { var c = ctx(), st = state(), k = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'], d = {}, n = 0, t = 0; k.forEach(function (q, i) { d[i + 1] = !!st[q]; if (st[q]) n = i + 1; }); L.forEach(function (a) { if (st[a.id]) t++; }); return { done: d, n: n, fin: !!st.fin, good: !!st.n7g, got: t, all: L.length, cn: c.cn, mg: c.m, played: !!c.s.stage && c.s.stage !== 'prologue' || !!c.s.played, stage: c.s.stage || '', seen: J('bh2_seen_v1') }; }
  window.BH2ACH = { list: L, sync: sync, state: state, info: info };
  if (window.BH2_IN_GAME) { sync(); setInterval(sync, 2500); addEventListener('pagehide', sync); }
})();
