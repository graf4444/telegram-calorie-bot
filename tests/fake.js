'use strict';
// Поддельные Google, Telegram и Gemini: бот работает целиком, но в памяти и без сети.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CODE = fs.readFileSync(path.join(__dirname, '..', 'CalorieBot.gs'), 'utf8');
const CHAT = 1;

class Sheet {
  constructor(name) { this.name = name; this.rows = []; this.max = 1000; }
  getLastRow() {
    for (let i = this.rows.length; i > 0; i--) if (this.rows[i - 1].some((v) => v !== '' && v !== undefined)) return i;
    return 0;
  }
  getMaxRows() { return this.max; }
  getMaxColumns() { return 26; }
  insertRowsAfter(_, n) { this.max += n; }
  deleteRow(n) { this.rows.splice(n - 1, 1); this.max--; }
  setFrozenRows() {}
  getRange(row, col, n = 1, m = 1) {
    const sheet = this;
    const range = {
      getValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => (sheet.rows[row - 1 + i] || [])[col - 1 + j] ?? '')),
      setValues(values) {
        if (values.length !== n || values.some((r) => r.length !== m)) throw new Error('Размер данных не совпал с диапазоном');
        values.forEach((r, i) => {
          const at = row - 1 + i;
          while (sheet.rows.length <= at) sheet.rows.push([]);
          r.forEach((v, j) => { sheet.rows[at][col - 1 + j] = v; });
        });
        return range;
      },
      clearContent() { return range.setValues(Array.from({ length: n }, () => Array(m).fill(''))); },
      setNumberFormat: () => range,
      setFontWeight: () => range,
    };
    return range;
  }
}

/** now - время «сейчас» в часовом поясе бота, например '2026-12-31 14:00'. */
function createBot(now) {
  const props = { BOT_TOKEN: 't', GEMINI_KEY: 'g', SHEET_ID: 's', HOOK_SECRET: 'k', OWNER: String(CHAT),
    PROFILE: JSON.stringify({ target: 2000, macros: { p: 130, f: 60, c: 200 }, goal: 'keep' }) };
  const cache = new Map();
  const sheets = {};
  const messages = new Map(); // что сейчас видно в чате
  const errors = [];
  const ai = { systems: [], answer: null };
  let clock = 0;
  let nextId = 100;
  let updates = 0;

  class FakeDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(clock); }
    static now() { return clock; }
  }
  const json = (body) => ({ getContentText: () => JSON.stringify(body), getResponseCode: () => 200 });
  const telegram = (method, body) => {
    if (method === 'sendMessage') {
      messages.set(++nextId, body);
      return { ok: true, result: { message_id: nextId } };
    }
    if (method === 'editMessageText') {
      if (!messages.has(body.message_id)) return { ok: false, description: 'message to edit not found' };
      messages.set(body.message_id, body);
      return { ok: true, result: { message_id: body.message_id } };
    }
    if (method === 'deleteMessage') return { ok: messages.delete(body.message_id), result: true };
    return { ok: true, result: true };
  };
  const ss = {
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = new Sheet(n)),
  };
  const context = vm.createContext({
    Date: FakeDate,
    console: { log() {}, warn: (x) => errors.push(String(x)), error: (x) => errors.push(String(x)) },
    PropertiesService: { getScriptProperties: () => ({
      getProperties: () => ({ ...props }), getProperty: (k) => props[k] ?? null,
      setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; },
    }) },
    CacheService: { getScriptCache: () => ({
      get: (k) => { const v = cache.get(k); return v && v.until > clock ? v.value : null; },
      put: (k, v, seconds = 600) => { cache.set(k, { value: String(v), until: clock + seconds * 1000 }); },
      remove: (k) => { cache.delete(k); },
    }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: { openById: () => ss, flush() {} },
    HtmlService: { createHtmlOutput: (x) => x },
    Utilities: {
      sleep: (ms) => { clock += ms; },
      getUuid: () => require('crypto').randomUUID(),
      base64Encode: () => 'x',
      formatDate: (date, zone, format) => {
        const p = {};
        new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
          .formatToParts(date).forEach((x) => { p[x.type] = x.value; });
        return format.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute);
      },
    },
    UrlFetchApp: {
      fetch: (url, options) => {
        if (url.startsWith('https://api.telegram.org/')) return json(telegram(url.split('/').pop(), JSON.parse(options.payload)));
        throw new Error('Неожиданный запрос: ' + url);
      },
      fetchAll: (list) => list.map((x) => (/getFile/.test(x.url)
        ? json({ ok: true, result: { file_path: 'a.jpg' } })
        : { getResponseCode: () => 200, getContent: () => [1], getBlob: () => ({ getBytes: () => [1] }) })),
    },
  });
  vm.runInContext(CODE, context, { filename: 'CalorieBot.gs' });
  const run = (code) => vm.runInContext(code, context);
  // Оформление «Обзора» и графики тестами не проверяем.
  run('updateCharts_ = function () {}; updateView_ = function () {};');
  context.callGemini_ = (system) => { ai.systems.push(system); return ai.answer; };

  const zone = run('TIME_ZONE');
  const setNow = (text) => {
    const guess = Date.parse(text.replace(' ', 'T') + ':00Z');
    const shown = context.Utilities.formatDate(new Date(guess), zone, 'yyyy-MM-dd HH:mm');
    clock = guess - (Date.parse(shown.replace(' ', 'T') + ':00Z') - guess);
  };
  setNow(now);
  const heads = run('({ log: [LOG_SHEET, LOG_HEAD], days: [DAYS_SHEET, DAYS_HEAD], heads: HEADS })');
  [heads.log, heads.days, ...Object.entries(heads.heads)].forEach(([name, head]) => {
    sheets[name] = new Sheet(name);
    sheets[name].rows.push([...head]);
  });

  const send = (update) => {
    context.doPost({ parameter: { k: 'k' }, postData: { contents: JSON.stringify({ update_id: ++updates, ...update }) } });
    clock += 1000;
  };
  const chat = { id: CHAT, type: 'private' };
  const plain = (t) => String(t).replace(/<[^>]+>/g, '');
  const bot = {
    ai, props, errors, setNow,
    call: (name, ...args) => { run('RUN = newRun_()'); return JSON.parse(JSON.stringify(context[name](...args) ?? null)); },
    write: (text) => send({ message: { message_id: ++nextId, date: Math.floor(clock / 1000), chat, text } }),
    photo: (caption) => send({ message: { message_id: ++nextId, date: Math.floor(clock / 1000), chat, caption, photo: [{ file_id: 'p' + nextId, file_size: 10 }] } }),
    /** Строка дневника: [дата, время, название, г, ккал, б, ж, у, ID, приём пищи]. */
    eat: (...list) => list.forEach(([date, time, name, grams, kcal, p, f, c, id, type]) => sheets[heads.log[0]].rows.push([date, time, name, grams, kcal, p, f, c, 'текст', id, type, ''])),
    weigh: (date, kg) => sheets['Вес'].rows.push([date, kg, '']),
    favorite: (name, grams, kcal, p, f, c) => sheets['Избранное'].rows.push([name, grams, kcal, p, f, c, 'fav' + name.length]),
    diary: () => sheets[heads.log[0]].rows.slice(1).filter((r) => r[0]).map((r) => ({ date: r[0], time: r[1], name: r[2], grams: r[3], kcal: r[4], p: r[5], source: r[8], id: r[9], type: r[10] })),
    drafts: () => Object.keys(props).filter((k) => k.startsWith('D_')).map((k) => JSON.parse(props[k])),
    last: () => { const id = Math.max(...messages.keys()); return { id, text: plain(messages.get(id).text) }; },
    count: () => messages.size,
    buttons: () => ((messages.get(bot.last().id).reply_markup || {}).inline_keyboard || []).flat().map((b) => b.text),
    /** Нажать кнопку последнего сообщения, в названии которой есть text. */
    press: (text) => {
      const { id } = bot.last();
      const all = ((messages.get(id).reply_markup || {}).inline_keyboard || []).flat();
      const key = all.find((b) => b.text.includes(text));
      if (!key) throw new Error('Нет кнопки «' + text + '», есть: ' + all.map((b) => b.text).join(' | '));
      if (Buffer.byteLength(key.callback_data) > 64) throw new Error('Данные кнопки длиннее 64 байт: ' + key.callback_data);
      send({ callback_query: { id: 'c', data: key.callback_data, message: { message_id: id, date: Math.floor(clock / 1000), chat } } });
    },
  };
  return bot;
}

/** Ответ ИИ: food('Плов', 300, 500, { ate: true }). */
function answer(items, extra) {
  return { action: 'add', days_ago: 0, time: '', comment: '', basis: 'estimate', ate: false, meal: 'auto', target: 0, move_date: '', move_items: [],
    recipe_name: '', cooked_grams: 0, question: '', options: [],
    items: items.map(([name, grams, kcal, per100]) => ({ name, grams, kcal, protein: 10, fat: 10, carbs: 10, pack_grams: 0, parts: [], per100: per100 || { kcal: 0, protein: 0, fat: 0, carbs: 0 } })), ...extra };
}

module.exports = { createBot, answer };
