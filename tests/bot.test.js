'use strict';
// Запуск: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { createBot, answer } = require('./fake');

const NOW = '2026-12-31 14:00';
const COTTAGE = ['2026-12-28', '09:05', 'Творог', 180, 217.8, 30.6, 9, 5.4, 'm1', 'Завтрак'];

/** Бот, у которого после каждого теста проверяем, что он нигде не сломался. */
function check(name, fn) {
  test(name, () => {
    const bot = createBot(NOW);
    fn(bot);
    assert.deepEqual(bot.errors, []);
  });
}

const openCottage = (bot) => {
  bot.eat(COTTAGE);
  bot.write('Сегодня');
  ['ср 30.12', 'вт 29.12', 'пн 28.12'].forEach(bot.press);
  bot.press('Продукты');
  bot.press('Творог');
};

check('меню: новые названия и старая кнопка «Повторить»', (bot) => {
  bot.eat(['2026-12-30', '13:00', 'Плов', 300, 500, 15, 20, 60, 'm1', 'Обед']);
  ['Как вчера', 'Повторить'].forEach((t) => {
    bot.write(t);
    assert.match(bot.last().text, /Что повторить со вчера/);
  });
});

check('карточка продукта показывает КБЖУ на 100 г', (bot) => {
  openCottage(bot);
  assert.match(bot.last().text, /На 100 г: 121 ккал · Б 17 · Ж 5 · У 3/);
});

check('«Записать ещё раз» пишет те же цифры на сегодня без ИИ', (bot) => {
  openCottage(bot);
  bot.press('Записать ещё раз');
  assert.equal(bot.diary().length, 1, 'до подтверждения ничего не записано');
  bot.press('Сейчас (');
  const [old, fresh] = bot.diary();
  assert.equal(old.date, '2026-12-28');
  assert.deepEqual([fresh.date, fresh.time.slice(0, 2), fresh.name, fresh.grams, fresh.kcal, fresh.source], ['2026-12-31', '14', 'Творог', 180, 217.8, 'повтор']);
  assert.equal(bot.ai.systems.length, 0);
  assert.equal(bot.drafts().length, 0);
});

check('«Записать ещё раз»: назад к продукту, черновика не остаётся', (bot) => {
  openCottage(bot);
  const messages = bot.count();
  bot.press('Записать ещё раз');
  assert.ok(!bot.buttons().some((b) => /избранному/.test(b)));
  bot.press('К продукту');
  assert.match(bot.last().text, /Творог/);
  assert.ok(bot.buttons().some((b) => /Записать ещё раз/.test(b)));
  assert.equal(bot.count(), messages, 'всё происходит в одном сообщении');
  assert.equal(bot.drafts().length, 0);
  assert.equal(bot.diary().length, 1);
});

check('«Записать ещё раз» с другим весом пересчитывает КБЖУ', (bot) => {
  openCottage(bot);
  bot.press('Записать ещё раз');
  bot.write('90 г');
  bot.press('Сейчас (');
  const fresh = bot.diary()[1];
  assert.deepEqual([fresh.grams, fresh.kcal, fresh.p], [90, 108.9, 15.3]);
});

check('«Назад» из избранного по-прежнему ведёт в избранное', (bot) => {
  bot.favorite('Кефир', 200, 100, 6, 5, 8);
  bot.write('Избранное');
  bot.press('Кефир');
  bot.press('К избранному');
  assert.match(bot.last().text, /^Избранное/);
});

check('обычная порция: нужны 3 похожие записи, избранное не считается', (bot) => {
  const day = (n) => '2026-12-' + n;
  const add = (name, list) => list.forEach((g, i) => bot.eat([day(20 + i), '13:00', name, g, g * 2, 1, 1, 1, name + i, 'Обед']));
  add('Плов', [350, 340, 360, 900]);
  add('Лагман', [400, 400]);
  add('Орехи', [20, 60, 200]);
  add('Кефир', [200, 200, 200]);
  bot.eat(...[1, 2, 3].map((n) => ['2026-09-0' + n, '13:00', 'Манты', 300, 600, 1, 1, 1, 'old' + n, 'Обед']));
  bot.favorite('Кефир', 200, 100, 6, 5, 8);
  assert.deepEqual(bot.call('usual_', bot.call('favs_')), [{ name: 'Плов', grams: 350 }]);
  bot.ai.answer = answer([['Плов', 350, 700]]);
  bot.write('плов');
  assert.match(bot.ai.systems[0], /Обычные порции.*"name":"Плов","grams":350/);
});

check('без повторяющихся блюд ИИ об обычных порциях не слышит', (bot) => {
  bot.ai.answer = answer([['Плов', 350, 700]]);
  bot.write('плов');
  assert.doesNotMatch(bot.ai.systems[0], /Обычные порции/);
});

check('неделя: сравнение калорий, белков и веса', (bot) => {
  for (let n = 24; n <= 30; n++) bot.eat(['2026-12-' + n, '13:00', 'Еда', 500, 1900, 100, 50, 200, 'a' + n, 'Обед']);
  for (let n = 17; n <= 23; n++) bot.eat(['2026-12-' + n, '13:00', 'Еда', 500, 2100, 97, 50, 200, 'b' + n, 'Обед']);
  bot.eat(['2026-12-31', '09:00', 'Сегодня', 100, 5000, 1, 1, 1, 'c', 'Завтрак']);
  bot.weigh('2026-12-20', 81);
  bot.weigh('2026-12-29', 80.5);
  bot.weigh('2026-12-31', 80.3);
  bot.write('Неделя');
  const { text } = bot.last();
  assert.match(text, /Калории: на 200 меньше \(было 2 100\)/);
  assert.match(text, /Белки: почти столько же \(было 97\)/);
  assert.match(text, /Вес в среднем: 80,4 кг, -0,6 кг/);
  assert.doesNotMatch(text, /Записано дней/);
  assert.match(bot.call('weekLine_'), /Калории: на 200 меньше/);
});

check('неделя: мало дней или нет веса - не сравниваем', (bot) => {
  for (let n = 24; n <= 30; n++) bot.eat(['2026-12-' + n, '13:00', 'Еда', 500, 1900, 100, 50, 200, 'a' + n, 'Обед']);
  bot.eat(['2026-12-20', '13:00', 'Еда', 500, 300, 10, 5, 20, 'b', 'Обед']);
  bot.write('Неделя');
  assert.match(bot.last().text, /В среднем за день/);
  assert.doesNotMatch(bot.last().text, /К предыдущим/);
});

check('фото не записывается без спроса и видно на экране «Сегодня»', (bot) => {
  bot.ai.answer = answer([['Плов', 300, 500]], { ate: true, meal: 'обед', time: '13:00' });
  bot.photo();
  assert.equal(bot.diary().length, 0);
  assert.equal(bot.drafts().length, 1);
  bot.write('Сегодня');
  bot.press('Ещё не записано: 1');
  bot.press('К итогам дня');
  assert.match(bot.last().text, /Записей пока нет/);
});

check('фото с подписью «съел» записывается сразу', (bot) => {
  bot.ai.answer = answer([['Плов', 300, 500]], { ate: true });
  bot.photo('съел');
  assert.deepEqual(bot.diary().map((x) => x.name), ['Плов']);
});

check('второе фото того же блюда не создаёт дубль', (bot) => {
  bot.ai.answer = answer([['Плов', 300, 500]]);
  bot.photo();
  bot.photo();
  assert.equal(bot.drafts().length, 1);
});

check('съели часть того, что на фото: остальное ждёт в черновике', (bot) => {
  bot.ai.answer = answer([['Плов', 300, 500], ['Салат', 100, 50]]);
  bot.photo();
  bot.ai.answer = answer([['Плов', 300, 500]], { ate: true });
  bot.write('съел плов');
  assert.deepEqual(bot.diary().map((x) => x.name), ['Плов']);
  assert.deepEqual(bot.drafts().map((d) => d.items.map((x) => x.name)), [['Салат']]);
});

check('цифры с этикетки пересчитывает код, а не ИИ', (bot) => {
  bot.ai.answer = answer([['Йогурт', 180, 999, { kcal: 66, protein: 7.5, fat: 2, carbs: 4.5 }]], { ate: true });
  bot.write('съел йогурт');
  const [x] = bot.diary();
  assert.deepEqual([x.kcal, x.p], [118.8, 13.5]);
});

check('удаление и «Вернуть»', (bot) => {
  openCottage(bot);
  bot.press('Удалить');
  assert.equal(bot.diary().length, 0);
  bot.press('Вернуть');
  assert.deepEqual(bot.diary().map((x) => [x.date, x.name, x.grams]), [['2026-12-28', 'Творог', 180]]);
});

test('слова, по которым понятно, что еду съели', () => {
  const bot = createBot(NOW);
  ['съел', 'кушала плов', 'в 9 утра', 'на обед', 'плов 13:30'].forEach((t) => assert.equal(bot.call('saysEaten_', t), true, t));
  ['', 'плов 300 г', 'лук не ел', 'не кушал'].forEach((t) => assert.equal(bot.call('saysEaten_', t), false, t));
});
