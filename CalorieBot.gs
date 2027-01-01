/**
 * УЧЁТ КАЛОРИЙ - личный Telegram-бот: калории, БЖУ, вес
 * Работает на Google Таблице, Apps Script и Gemini. Сервер не нужен.
 *
 * ЧТО УМЕЕТ
 * - Записывает еду по фото (до 10 сразу), голосу, короткому видео и тексту.
 * - Считает норму калорий и БЖУ по анкете и уточняет её по реальному весу.
 * - Избранное, рецепты, повтор вчерашнего, вес и талия, напоминания.
 * - Подсказывает, что съесть, разбирает последние дни и отвечает на
 *   вопросы о питании с учётом вашего дневника.
 * - Хранит всё в вашей таблице, с итогами и графиками.
 *
 * УСТАНОВКА (лучше с компьютера)
 * 1. Telegram: @BotFather -> /newbot -> скопируйте токен.
 * 2. aistudio.google.com -> Get API key -> создайте ключ.
 *    Оплату не подключайте, тогда всё останется бесплатным.
 * 3. Создайте НОВУЮ Google Таблицу -> Расширения -> Apps Script.
 *    Удалите пример, вставьте этот файл целиком, сохраните.
 * 4. Проверьте TIME_ZONE и COUNTRY сразу под этим описанием.
 *    REPO_URL - ссылка на код: её видно в /about и посторонним.
 * 5. Настройки проекта (шестерёнка) -> Свойства скрипта, добавьте:
 *      BOT_TOKEN   - токен из шага 1
 *      GEMINI_KEY  - ключ из шага 2
 * 6. Начать развертывание -> Новое развертывание -> Веб-приложение.
 *    Запуск от имени: я. Доступ: все (иначе Telegram не достучится).
 * 7. Скопируйте адрес, который заканчивается на /exec, и добавьте
 *    третьим свойством: WEB_APP_URL
 * 8. В редакторе выберите функцию setup -> Выполнить -> дайте доступ.
 *    Предупреждение о непроверенном приложении ожидаемо: это ваш скрипт.
 * 9. В журнале появится ссылка. Откройте её сами и нажмите «Старт».
 *    Кто откроет её первым, тот и станет владельцем бота.
 *
 * КАК ПОЛЬЗОВАТЬСЯ
 * Пришлите фото или напишите «плов 300 г и чай с сахаром».
 * Бот покажет, что распознал, и спросит, когда записать.
 * Поправить: «там было 250 г». Спросить: «почему мне не хватает белка?»
 * Все команды: /help
 *
 * ЛИСТЫ ТАБЛИЦЫ
 * Обзор     - сегодня, средние, вес, графики. Считается сам.
 * Дневник   - вся еда. Можно править руками, но не сортируйте строки.
 * Итоги     - по дням. Недели - средние по неделям. Считаются сами.
 * Избранное - ваши продукты. Дописывайте руками.
 * Рецепты   - состав блюд из /recipe. Тоже можно править руками.
 * Вес       - вес и талия. Тоже можно править руками.
 * Листы не переименовывайте: бот ищет их по названию.
 *
 * ОБНОВЛЕНИЕ
 * Замените код -> Управление развертываниями -> карандаш -> Новая версия
 * -> запустите setup -> отправьте боту /start. Записи сохранятся.
 * Если опубликован старый код, setup сам об этом скажет.
 *
 * ЕСЛИ БОТ МОЛЧИТ
 * Запустите функцию checkBot и посмотрите журнал. Частые причины:
 * после правки кода не выпущена «Новая версия», доступ не «все»,
 * в WEB_APP_URL адрес не на /exec. Лимит ИИ: команда /limits
 *
 * БЕЗОПАСНОСТЬ
 * - Бот работает только для владельца. Посторонний получит короткую
 *   справку со ссылкой на код. Каждому человеку нужны свои таблица,
 *   бот и ключи: один бот на двоих не рассчитан.
 * - Делитесь только этим текстом. Не вписывайте ключи в код и не давайте
 *   другим права редактора таблицы: редактор увидит ваши ключи.
 * - Токен утёк: @BotFather -> /revoke, новый в BOT_TOKEN, снова setup.
 *
 * ВАЖНО ЗНАТЬ
 * - Еда, фото и голос уходят в Gemini. На бесплатном тарифе Google
 *   может использовать их для улучшения своих продуктов.
 * - Калории по фото - грубая оценка. Вес в подписи сильно помогает.
 * - Это не медицинский совет. При беременности, диабете, болезнях почек,
 *   расстройстве пищевого поведения и до 18 лет норму определяет врач.
 */

// ===== Настройки: проверьте под себя =====
const TIME_ZONE = 'Asia/Tashkent'; // например: Europe/Moscow, Asia/Almaty
const COUNTRY = 'Узбекистан'; // чтобы ИИ лучше узнавал местные блюда и продукты

const REPO_URL = 'https://github.com/graf4444/telegram-calorie-bot'; // ссылка для /about и для посторонних, например https://github.com/имя/telegram-calorie-bot

const VERSION = '01-01-B'; // setup сверяет её с опубликованной

// Модели пробуются по порядку: если у первой кончился лимит, берётся следующая.
const MODELS = ['gemini-flash-latest', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

// Google обрывает скрипт через 6 минут, и сам запрос по умолчанию ждёт столько же.
// Поэтому ждём меньше: иначе бот не успеет спросить запасную модель и сообщить о сбое.
const AI_WAIT = 40; // секунд на один запрос к ИИ
const AI_WAIT_FILE = 90; // то же, если есть фото, голос или видео
const RUN_LIMIT = 270; // после стольких секунд работы новых запросов к ИИ не ждём
const TG_WAIT = 30; // секунд на запрос к Telegram

const MAX_FILE_BYTES = 13 * 1024 * 1024; // запрос к Gemini с файлом ограничен 20 МБ
const LOG_SHEET = 'Дневник';
const DAYS_SHEET = 'Итоги';
const LOG_HEAD = ['Дата', 'Время', 'Блюдо', 'Вес, г', 'Ккал', 'Белки, г', 'Жиры, г', 'Углеводы, г', 'Источник', 'ID записи', 'Приём пищи', 'Состав (не трогать)'];
const DAYS_HEAD = ['Дата', 'Ккал', 'Норма', 'Остаток', 'Белки, г', 'Жиры, г', 'Углеводы, г', 'Норма белка, г', 'День'];

const FAV_SHEET = 'Избранное';
const RECIPE_SHEET = 'Рецепты';
const WEIGHT_SHEET = 'Вес';
const CHART_SHEET = 'Графики'; // скрытый: данные для графиков на «Обзоре»
const VIEW_SHEET = 'Обзор';
const WEEKS_SHEET = 'Недели';
const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const CHART_DAYS = 30;
const MEALS = ['Завтрак', 'Обед', 'Ужин', 'Перекус'];
const ICONS = { 'Завтрак': '🌅', 'Обед': '☀️', 'Ужин': '🌙', 'Перекус': '🍎' };
const HEADS = {
  'Рецепты': ['Рецепт', 'Продукт', 'Вес, г', 'Ккал', 'Белки, г', 'Жиры, г', 'Углеводы, г', 'Вес готового, г', 'ID'],
  'Избранное': ['Название', 'Порция, г', 'Ккал', 'Белки, г', 'Жиры, г', 'Углеводы, г', 'ID (не трогать)'],
  'Вес': ['Дата', 'Вес, кг', 'Талия, см'],
  'Недели': ['Неделя', 'Дней с записями', 'Ккал в среднем', 'Норма', 'Белки, г', 'Норма белка, г', 'Вес, кг', 'Изменение веса, кг', 'Талия, см'],
};

// Кнопки под полем ввода.
const MENU = { 'Как вчера': 'repeat', 'Сегодня': 'today', 'Избранное': 'fav', 'Что съесть': 'idea', 'Неделя': 'week', 'Вес': 'weight' };
const OLD_MENU = { 'Повторить': 'repeat' }; // прежние названия: старые кнопки висят в чате до /start

const HELP = [
  b_('КАК ЗАПИСАТЬ ЕДУ'),
  'Пришлите фото (до 10 сразу), голосовое, видео или текст: «плов 300 г и чай с сахаром».',
  'Сначала покажу, что распознал: можно поправить, выбрать время, добавить в избранное или не записывать.',
  'Напишете «съел» или время («на завтрак», «в 8:30») - запишу сразу.',
  'Лицевую сторону и этикетку шлите одним сообщением или сразу друг за другом. Вспомнили об этикетке позже - ответьте ею на запись.',
  'Вес в подписи сильно повышает точность. Можно задним числом: «позавчера на ужин лагман», «25.12 на обед плов».',
  '',
  b_('КАК ИСПРАВИТЬ'),
  'Кнопка «Изменить»: в блюде из нескольких продуктов можно поправить вес одного. Или просто напишите:',
  '«там было 250 г» или «йогурт в 21:56 я ел в 10 утра». Понимаю записи за последнюю неделю, более старые - через /edit.',
  '',
  b_('КАК СПРОСИТЬ'),
  'Просто задайте вопрос: «на чём я перебираю калории?»',
  '',
  b_('🍽 ЕДА'),
  '/fav - избранное и частое',
  '/repeat - повторить вчерашнее',
  '/recipe - рецепты: сохранить, посмотреть состав, изменить',
  '/edit - продукты за любой день: КБЖУ на 100 г, записать ещё раз, изменить или удалить',
  '/drafts - что ещё не записано',
  '',
  b_('📊 ИТОГИ'),
  '/today - день по приёмам пищи, стрелками - прошлые дни',
  '/week - последние 7 дней и сравнение с предыдущими',
  '',
  b_('💡 СОВЕТЫ ИИ'),
  '/idea - что съесть (можно: /idea без мяса)',
  '/review - разбор последних дней',
  '',
  b_('⚖️ ТЕЛО И НОРМА'),
  '/weight - вес и талия',
  '/norm - норма, цель, сверка с весом, анкета',
  '',
  b_('⚙️ НАСТРОЙКИ'),
  '/remind - итоги дня и недели: включить, выбрать время, выключить',
  '',
  b_('РЕДКИЕ КОМАНДЫ'),
  '/undo - удалить последнюю запись',
  '/ask - вопрос, если бот принял его за еду',
  '',
  'Версия ' + VERSION,
].join('\n');

/* ===== Установка: запустить один раз ===== */

function setup() {
  const url = need_('WEB_APP_URL');
  need_('GEMINI_KEY');
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) {
    throw new Error('WEB_APP_URL должен начинаться с https://script.google.com/ и заканчиваться на /exec');
  }
  checkLive_(url);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Откройте Apps Script из самой таблицы: Расширения -> Apps Script');
  setProp_('SHEET_ID', ss.getId());
  ensureSheet_(ss, LOG_SHEET, LOG_HEAD, 2);
  ensureSheet_(ss, DAYS_SHEET, DAYS_HEAD, 1);
  Object.keys(HEADS).forEach(function (n) { ensureSheet_(ss, n, HEADS[n], 1); });

  try {
    decorate_(ss);
  } catch (err) {
    logErr_(err); // без оформления бот работает как обычно
  }

  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'hourly') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('hourly').timeBased().everyHours(1).create();

  if (!prop_('HOOK_SECRET')) setProp_('HOOK_SECRET', randomCode_());
  if (!prop_('START_CODE')) setProp_('START_CODE', randomCode_());

  const me = tg_('getMe', {});
  if (!me) throw new Error('Telegram не принял BOT_TOKEN. Проверьте токен.');
  const hook = tg_('setWebhook', {
    url: url + '?k=' + prop_('HOOK_SECRET'),
    allowed_updates: ['message', 'callback_query'],
    max_connections: 10, // фото одного альбома должны приходить параллельно
    drop_pending_updates: !prop_('OWNER'), // при обновлении бота сообщения не теряются
  });
  if (!hook) throw new Error('Не удалось подключить бота. Проверьте WEB_APP_URL.');
  // Telegram не умеет делить меню на разделы, поэтому группы отмечены значками и порядком.
  tg_('setMyCommands', { commands: [
    { command: 'fav', description: '🍽 Избранное и частое' },
    { command: 'repeat', description: '🍽 Повторить вчерашнее' },
    { command: 'recipe', description: '🍽 Рецепты: состав и правка' },
    { command: 'edit', description: '🍽 Продукты за день: КБЖУ, правка' },
    { command: 'drafts', description: '🍽 Ещё не записано' },
    { command: 'today', description: '📊 Сегодня и прошлые дни' },
    { command: 'week', description: '📊 Последние 7 дней' },
    { command: 'idea', description: '💡 Что съесть' },
    { command: 'review', description: '💡 Разбор последних дней' },
    { command: 'weight', description: '⚖️ Вес и талия' },
    { command: 'norm', description: '⚖️ Норма и цель' },
    { command: 'remind', description: '⚙️ Итоги дня: время' },
    { command: 'help', description: '⚙️ Помощь и настройки' },
  ] });
  console.log('Готово! Откройте эту ссылку и нажмите «Старт»:\nhttps://t.me/' + me.username + '?start=' + prop_('START_CODE'));
}

/** Открывает опубликованный адрес и сверяет код с тем, что в редакторе. */
function checkLive_(url) {
  let text = '';
  for (let i = 0; i < 3; i++) { // свежая публикация доходит не мгновенно
    if (i) Utilities.sleep(3000);
    try {
      text = UrlFetchApp.fetch(url, { muteHttpExceptions: true }).getContentText();
    } catch (err) {
      logErr_(err);
    }
    if (text.indexOf('version ' + VERSION) >= 0) {
      console.log('Опубликован свежий код, версия ' + VERSION);
      return;
    }
  }
  const live = (text.match(/version (\d\d-\d\d-[A-Z])/) || [])[1];
  throw new Error('ПО АДРЕСУ ИЗ WEB_APP_URL РАБОТАЕТ НЕ ЭТОТ КОД' + (live ? ' (там версия ' + live + ', здесь ' + VERSION + ')' : '') + '. ' +
    'Откройте «Начать развертывание» -> «Управление развертываниями» -> карандаш -> Версия: «Новая версия» -> «Развернуть». ' +
    'Доступ должен быть «Все». Потом скопируйте оттуда URL веб-приложения в свойство WEB_APP_URL и снова запустите setup.');
}

/** Если бот молчит: запустите и посмотрите журнал выполнения. */
function checkBot() {
  RUN = newRun_();
  checkLive_(need_('WEB_APP_URL'));
  const i = tg_('getWebhookInfo', {}) || {};
  console.log('Бот подключён: ' + (i.url ? 'да' : 'нет') +
    '\nВ очереди: ' + (i.pending_update_count || 0) +
    '\nПоследняя ошибка: ' + (i.last_error_message || 'нет'));
  const r = askGemini_([{ text: 'съел одно яблоко' }], []);
  console.log('Gemini: ' + (r ? 'работает' : 'не отвечает, см. сообщения выше'));
  finish_();
}

/* ===== Память на один запуск: чтобы не читать одно и то же по много раз ===== */

let RUN = newRun_();

function newRun_() {
  return { start: Date.now(), ai: 0, book: null, props: null, rows: null, favs: null, recipes: null, dirty: false, used: [], model: '', chat: null, status: null };
}

/** Всё, что не нужно для ответа, делается уже после него. */
function finish_() {
  try {
    if (RUN.used.length) {
      locked_(function () {
        const u = usage_();
        RUN.used.forEach(function (m) { u.used[m] = (u.used[m] || 0) + 1; });
        setJson_('USAGE', u);
      });
    }
    if (RUN.dirty) {
      locked_(function () {
        rebuildDays_(book_());
        setProp_('VIEW_DAY', day_(new Date(), 0));
      });
    }
    console.log('Всего ' + sec_(Date.now() - RUN.start) + ' с, из них ИИ ' + sec_(RUN.ai) + ' с');
  } catch (err) {
    logErr_(err); // сводка догонит при следующей записи
  }
  RUN = newRun_();
}

function sec_(ms) { return (ms / 1000).toFixed(1); }

/* ===== Приём сообщений ===== */

function doGet() {
  return ContentService.createTextOutput('version ' + VERSION);
}

function doPost(e) {
  // HtmlService, а не ContentService: тот отвечает перенаправлением, и Telegram шлёт всё повторно.
  const ok = HtmlService.createHtmlOutput('ok');
  let chatId = null;
  RUN = newRun_();
  try {
    if (!prop_('HOOK_SECRET') || !e || !e.parameter || e.parameter.k !== prop_('HOOK_SECRET')) return ok;
    const upd = JSON.parse(e.postData.contents);
    const cb = upd.callback_query;
    const msg = cb ? cb.message : upd.message;
    if (!msg || !msg.chat || msg.chat.type !== 'private') return ok;
    const text = String((upd.message && upd.message.text) || '').trim();
    const id = String(msg.chat.id);

    if (!prop_('OWNER') && text === '/start ' + prop_('START_CODE')) setProp_('OWNER', id);
    if (!prop_('OWNER')) { // иначе после сброса настроек бот просто молчал бы
      if (!cb) say_(id, 'Бот ещё не привязан к владельцу. Запустите setup в Apps Script и откройте ссылку из журнала.');
      return ok;
    }
    if (prop_('OWNER') !== id) { // чужому - только справка, не чаще раза в 6 часов; ИИ и таблица не участвуют
      if (!cb && !seen_('guest' + id)) tg_('sendMessage', { chat_id: id, text: guestText_(), disable_web_page_preview: true });
      return ok;
    }
    chatId = id;
    if (seen_('u' + upd.update_id)) return ok;

    if (cb) onButton_(chatId, cb);
    else onMessage_(chatId, upd.message, text);
  } catch (err) {
    logErr_(err);
    if (chatId) say_(chatId, 'Что-то сломалось, сообщение могло не записаться. Проверьте /today и попробуйте ещё раз.');
  }
  if (chatId) finish_();
  return ok;
}

function guestText_() {
  return b_('Это личный бот') + '\nОн работает только для владельца, но вы можете бесплатно сделать себе такой же. Бот считает калории и БЖУ по фото, голосу и тексту.' +
    (REPO_URL ? '\n\nКод и инструкция: ' + REPO_URL : '');
}

function onMessage_(chatId, msg, text) {
  const cmd = MENU[text] || OLD_MENU[text] || (text.match(/^\/([a-z]+)/i) || [])[1];
  const cache = CacheService.getScriptCache();
  const editing = JSON.parse(cache.get('edit') || 'null');
  if (editing) {
    cache.remove('edit');
    drop_(chatId, editing.ask); // вопрос больше не ждёт ответа
  }
  const askWeight = cache.get('askWeight');
  if (askWeight) cache.remove('askWeight');
  if (cmd) return onCommand_(chatId, cmd.toLowerCase(), text.split(/\s+/)[1], msg, text);
  if (askWeight && /^\d{2,3}([.,]\d+)?\s*(кг|см)?\.?$/i.test(text)) return onCommand_(chatId, askWeight, text, msg, '/' + askWeight + ' ' + text);

  if (editing && text && saveEdit_(chatId, editing, text)) return;

  const state = getJson_('STATE');
  if (state) return onAnswer_(chatId, state, text);

  if (msg.media_group_id) {
    if (!seen_('g' + msg.media_group_id)) tg_('sendChatAction', { chat_id: chatId, action: 'typing' });
    const album = collectAlbum_(msg, 'album' + msg.media_group_id, function () { Utilities.sleep(3000); });
    if (!album) return;
    waitPhoto_(cache.get('photo'));
    return onPhoto_(chatId, msg, text, album);
  }
  if (!isPhoto_(msg)) return onFood_(chatId, msg, text);

  // Предыдущее фото ещё разбирается: ждём его, чтобы этикетка попала к тому же продукту.
  const busy = locked_(function () { // под блокировкой: два фото, пришедшие разом, не должны оба счесть себя первыми
    const b = cache.get('photo');
    if (!b) cache.put('photo', String(msg.message_id), 180);
    return b;
  });
  if (!busy) return onPhoto_(chatId, msg, text);
  tg_('sendChatAction', { chat_id: chatId, action: 'typing' });
  const more = collectAlbum_(msg, 'after' + busy, function () { waitPhoto_(busy); });
  if (more) onPhoto_(chatId, msg, text, more.length > 1 ? more : null);
}

/** Ждёт, пока разберётся фото busy. */
function waitPhoto_(busy) {
  const cache = CacheService.getScriptCache();
  for (let i = 0; busy && i < 80 && cache.get('photo') === busy; i++) Utilities.sleep(1500);
}

/**
 * Альбом приходит отдельными сообщениями. Каждое кладёт своё фото в общий список и ждёт;
 * разбирает всё вместе то, после которого новых фото не появилось.
 */
function collectAlbum_(msg, key, wait) {
  const cache = CacheService.getScriptCache();
  const media = pickMedia_(msg);
  if (!media) return null;
  locked_(function () {
    const list = JSON.parse(cache.get(key) || '[]');
    list.push({ n: msg.message_id, media: media, caption: String(msg.caption || '').trim() });
    cache.put(key, JSON.stringify(list), 600);
  });
  wait();
  const list = JSON.parse(cache.get(key) || '[]');
  if (!list.length || list[list.length - 1].n !== msg.message_id) return null;
  return list.sort(function (a, b) { return a.n - b.n; });
}

function isPhoto_(msg) {
  const m = pickMedia_(msg);
  return !!m && m.source !== 'голос' && m.source !== 'аудио';
}

/** Отмечает, что фото в работе, чтобы следующее дождалось результата. */
function onPhoto_(chatId, msg, text, album) {
  const cache = CacheService.getScriptCache();
  const me = String(msg.message_id);
  cache.put('photo', me, 180);
  try {
    onFood_(chatId, msg, text, album);
  } finally {
    if (cache.get('photo') === me) cache.remove('photo');
  }
}

function onCommand_(chatId, cmd, arg, msg, text) {
  if (cmd === 'start') {
    if (getJson_('PROFILE')) return say_(chatId, HELP, null, true);
    say_(chatId, 'Привет! Я бот «Учёт калорий». Сначала несколько вопросов, чтобы предложить норму.');
    return startProfile_(chatId);
  }
  if (cmd === 'profile') return startProfile_(chatId);
  if (cmd === 'fav') return showFavs_(chatId);
  if (cmd === 'waist') {
    if (!arg) {
      CacheService.getScriptCache().put('askWeight', 'waist', 900);
      CacheService.getScriptCache().remove('edit');
      const v = dayValues_(WEIGHT_SHEET, 3);
      return say_(chatId, (Object.keys(v).length ? changeText_('Последняя талия', v, 'см') + '\n\n' : '') + 'Напишите талию в см, например: 85. Меряйте утром, на уровне пупка, не втягивая живот.', [[open_('⚖️ Записать вес', 'weight')]]);
    }
    const cm = num_(arg);
    if (!(cm >= 40 && cm <= 200)) return say_(chatId, 'Напишите талию в сантиметрах, например: /waist 85. Меряйте утром, на уровне пупка, не втягивая живот.');
    putDay_(WEIGHT_SHEET, day_(new Date(), 0), cm, 3);
    return say_(chatId, changeText_('Талия записана', dayValues_(WEIGHT_SHEET, 3), 'см'));
  }
  if (cmd === 'tips') return showTips_(chatId);
  if (cmd === 'about') { // единственное место, где владелец видит ссылку на код
    return say_(chatId, b_('Учёт калорий') + ' · версия ' + VERSION + '\nЛичный бот на Google Таблице, Apps Script и Gemini. Код открыт.' +
      (REPO_URL ? '\n\nКод и инструкция: ' + REPO_URL + '\nМожно поделиться ссылкой или поставить проекту ⭐' : ''), [[open_('← Помощь', 'help')]]);
  }
  if (cmd === 'goal') {
    const p = getJson_('PROFILE') || {};
    if (noAdvice_(p)) return say_(chatId, 'С вашими ответами в анкете цель и норму лучше выбирать с врачом.');
    if (!p.activity) return say_(chatId, 'Сначала пройдите анкету: /profile');
    return say_(chatId, 'Какая цель?', STEPS.goal.buttons.map(function (b) {
      return [{ text: (b[1] === p.goal ? '✓ ' : '') + b[0], callback_data: 'g:' + b[1] }];
    }).concat(NORM_BACK));
  }
  if (cmd === 'repeat') return showRepeat_(chatId);
  if (cmd === 'ask') {
    const q = text.replace(/^\S+\s*/, '');
    return q ? onChat_(chatId, q, []) : say_(chatId, 'Напишите вопрос сразу после команды или просто отправьте его со знаком вопроса, например: «чем заменить сладкое вечером?»');
  }
  if (cmd === 'review') return onReview_(chatId);
  if (cmd === 'check') return onCheck_(chatId);
  if (cmd === 'limits') return say_(chatId, limitsText_(), [[open_('← Помощь', 'help')]]);
  if (cmd === 'idea') return onIdea_(chatId, text.charAt(0) === '/' ? text.replace(/^\S+\s*/, '') : '');
  if (cmd === 'remind') return onRemind_(chatId, arg);
  if (cmd === 'recipe') {
    const body = text.replace(/^\S+\s*/, '');
    if (!body) {
      const list = favs_().filter(function (x) { return recipe_(x.id); }).slice(0, 40);
      return say_(chatId, (list.length ? b_('Ваши рецепты') + '\nНажмите, чтобы посмотреть или изменить состав.\n\n' : '') +
        'Новый рецепт: напишите продукты и вес готового блюда, например:\n' +
        '/recipe плов: рис 1 кг, говядина 800 г, морковь 1 кг, лук 300 г, масло 200 мл, готового вышло 3,5 кг\n\n' +
        'Можно и голосом: «сохрани рецепт...».', list.map(function (x) { return [{ text: '📖 ' + cut_(x.name, 40), callback_data: 'rv:' + x.id }]; }));
    }
    return onFood_(chatId, msg, 'Сохрани рецепт: ' + body);
  }
  if (cmd === 'today') return showDay_(chatId, day_(new Date(), 0));
  if (cmd === 'edit') return showEdit_(chatId, 0);
  if (cmd === 'drafts') return showDrafts_(chatId);
  if (cmd === 'week') return say_(chatId, weekText_());
  if (cmd === 'undo') {
    const d = drafts_().filter(function (x) { return !x.faved && Date.now() - x.at < 3600000; }).pop();
    if (d) {
      delProp_('D_' + d.id);
      dropCards_(chatId, d.id);
      return say_(chatId, 'Убрал черновик: ' + names_(d) + '. Чтобы удалить последнюю запись из дневника, нажмите /undo ещё раз.');
    }
    const last = findMeal_(null);
    if (!last) return say_(chatId, 'Записей пока нет.');
    deleteMeal_(last.id);
    dropCards_(chatId, last.id);
    return say_(chatId, 'Удалил: ' + names_(last) + '\n' + dayLine_(last.date), [[undoKey_(last)]]);
  }
  if (cmd === 'norm') return onNorm_(chatId, arg);
  if (cmd === 'weight') {
    const p = getJson_('PROFILE');
    const w = num_(arg);
    if (!p || !p.sex) return say_(chatId, 'Сначала пройдите анкету: /profile');
    if (!arg || MENU[text]) {
      CacheService.getScriptCache().put('askWeight', 'weight', 900);
      CacheService.getScriptCache().remove('edit');
      const known = Object.keys(dayValues_(WEIGHT_SHEET)).length;
      return say_(chatId, (known ? weightText_().replace('Вес записан', 'Последний вес') + '\n\n' : '') + 'Напишите новый вес в кг, например: 80,5', [[open_('📏 Записать талию', 'waist')]]);
    }
    if (!(w >= 35 && w <= 300)) return say_(chatId, 'Напишите вес в кг, например: /weight 80');
    const was = dayValues_(WEIGHT_SHEET);
    const lastDay = Object.keys(was).filter(function (d) { return d < day_(new Date(), 0); }).sort().pop();
    if (lastDay && dayNo_(day_(new Date(), 0)) - dayNo_(lastDay) <= 30 && Math.abs(w / was[lastDay] - 1) > 0.08) {
      say_(chatId, '⚠️ Сильно отличается от прошлого: ' + kg_(was[lastDay]) + '. Записал, но если это опечатка, отправьте верный вес ещё раз.');
    }
    p.weight = w;
    if (p.manual || noAdvice_(p)) { // норму задал сам человек или врач: вес её не меняет
      putDay_(WEIGHT_SHEET, day_(new Date(), 0), w);
      saveProfile_(p);
      return say_(chatId, weightText_() + (p.target ? '\nНорму не менял, она ' + normSource_(p) + ': ' + fmt_(p.target) + ' ккал.' : ''));
    }
    finishProfile_(chatId, p, true);
    return say_(chatId, weightText_());
  }
  say_(chatId, HELP.replace('Версия ', 'Итоги дня: ' + remindShort_() + '\nВерсия '), [[open_('Как пользоваться', 'tips')], [open_('🔔 Итоги дня', 'remind')], [open_('Лимиты ИИ', 'limits'), open_('О боте', 'about')]]);
}

function normSource_(p) {
  return p.byData ? 'уточнена по вашему весу' : p.manual ? 'задана вручную' : 'рассчитана по анкете';
}

/** Кнопка, которая открывает команду. */
function open_(text, cmd) { return { text: text, callback_data: 'c:' + cmd }; }

const NORM_BACK = [[{ text: '← Норма', callback_data: 'c:norm' }]];

function onNorm_(chatId, arg) {
  const p = getJson_('PROFILE') || {};
  if (/^(auto|авто)/i.test(arg || '')) {
    if (!p.sex) return say_(chatId, 'Сначала пройдите анкету: /profile');
    p.manual = false;
    p.byData = false;
    return finishProfile_(chatId, p, true, true);
  }
  if (!arg) {
    return say_(chatId, (p.target
      ? 'Сейчас норма ' + fmt_(p.target) + ' ккал в день, ' + normSource_(p) + '.'
      : 'Норма не задана.') +
      '\nЧтобы поставить свою, напишите /norm и число.' + (p.manual && p.sex ? '\nВернуть расчётную: /norm auto' : ''),
      [[open_('🎯 Сменить цель', 'goal'), open_('⚖️ Сверить с весом', 'check')], [open_('📋 Пройти анкету заново', 'profile')]]);
  }
  const n = num_(arg);
  if (!(n >= 1200 && n <= 6000)) return say_(chatId, 'После /norm нужно число от 1200 до 6000. Норму ниже должен назначать врач.');
  p.target = Math.round(n);
  p.macros = p.weight && p.height && !noAdvice_(p) ? macros_(p, p.target) : null;
  p.manual = true;
  p.byData = false;
  saveProfile_(p);
  say_(chatId, 'Норма: ' + fmt_(p.target) + ' ккал в день, задана вручную.' + (p.sex ? ' Вернуть расчётную: /norm auto' : ''));
}

/* ===== Анкета ===== */

const STEPS = {
  sex: { q: 'Ваш пол?', next: 'age', buttons: [['Мужской', 'm'], ['Женский', 'f']] },
  age: { q: 'Сколько вам полных лет?', next: 'height', min: 10, max: 100 },
  height: { q: 'Рост в сантиметрах?', next: 'weight', min: 120, max: 230 },
  weight: { q: 'Вес в килограммах?', next: 'activity', min: 35, max: 300 },
  activity: { q: 'Сколько вы двигаетесь?', next: 'goal', buttons: [
    ['Сижу почти весь день', '1.2'], ['Прогулки или 1-3 тренировки в неделю', '1.375'],
    ['3-5 тренировок в неделю', '1.55'], ['Тяжёлая работа или спорт почти каждый день', '1.725']] },
  goal: { q: 'Какая цель?', next: 'health', buttons: [
    ['Похудеть', 'lose'], ['Похудеть и набрать мышцы', 'recomp'], ['Держать вес', 'keep'], ['Набрать массу', 'gain']] },
  health: { q: 'Есть ли что-то из этого: беременность или кормление грудью, диабет, болезни почек, расстройство пищевого поведения (сейчас или раньше)?',
    next: null, buttons: [['Нет', 'no'], ['Да', 'yes']] },
};

function startProfile_(chatId) {
  setJson_('STATE', { step: 'sex', data: {} });
  ask_(chatId, 'sex');
}

function ask_(chatId, step) {
  const s = STEPS[step];
  const rows = (s.buttons || []).map(function (b) { return [{ text: b[0], callback_data: 'p:' + step + ':' + b[1] }]; });
  if (getJson_('PROFILE')) rows.push([{ text: '✖️ Отмена, оставить как есть', callback_data: 'px' }]);
  say_(chatId, s.q, rows.length ? rows : null);
}

function onAnswer_(chatId, state, text) {
  if (/^отмена[.!]?$/i.test(text) && getJson_('PROFILE')) {
    delProp_('STATE');
    return say_(chatId, 'Отменил, анкета и норма прежние.');
  }
  const s = STEPS[state.step];
  if (s.buttons) {
    say_(chatId, 'Сначала закончим анкету, нажмите кнопку.');
    return ask_(chatId, state.step);
  }
  const n = num_(text);
  if (!(n >= s.min && n <= s.max)) return say_(chatId, s.q + ' Напишите число от ' + s.min + ' до ' + s.max + '.');
  advance_(chatId, state, state.step === 'age' ? Math.floor(n) : n);
}

function advance_(chatId, state, value) {
  state.data[state.step] = value;
  const next = STEPS[state.step].next;
  if (!next || (state.step === 'age' && value < 18)) return finishProfile_(chatId, state.data);
  state.step = next;
  setJson_('STATE', state);
  ask_(chatId, next);
}

function finishProfile_(chatId, p, short, keepWeight) {
  if (p.weight && !keepWeight) putDay_(WEIGHT_SHEET, day_(new Date(), 0), p.weight);
  delProp_('STATE');
  p.target = null;
  p.macros = null;

  if (p.age < 18) {
    saveProfile_(p);
    return say_(chatId, 'До 18 лет организм растёт, и формулы для взрослых не подходят, поэтому норму я не предлагаю. Её лучше обсудить с родителями и врачом. Записывать еду можно и без нормы.', null, true);
  }
  if (p.health === 'yes') {
    saveProfile_(p);
    return say_(chatId, 'В такой ситуации формула может навредить, поэтому норму я не предлагаю. Обсудите с врачом и сам подсчёт, и цифру. Если врач назвал цифру, отправьте /norm и это число.', null, true);
  }

  const r = calcNorm_(p);
  p.target = r.target;
  p.macros = r.macros;
  saveProfile_(p);
  if (short) return say_(chatId, normText_(r));
  say_(chatId, [
    'Ваш ориентир: ' + fmt_(r.target) + ' ккал в день',
    'Белки ' + r.macros.p + ' г, жиры ' + r.macros.f + ' г, углеводы ' + r.macros.c + ' г',
    '',
    'Для удержания веса: около ' + fmt_(r.keep) + ' ккал.',
    r.note,
    'Это оценка по формуле Миффлина - Сан Жеора, а не назначение врача. Через 2-3 недели сверьтесь с весом. Если хотите другую норму, отправьте /norm и своё число.',
    '',
    'Готово, можно начинать: пришлите фото еды или напишите «плов 300 г и чай с сахаром».',
    'Как пользоваться: /tips. Все команды: /help',
  ].filter(function (x) { return x !== null; }).join('\n'), null, true);
}

function setGoal_(chatId, goal) {
  const p = getJson_('PROFILE') || {};
  if (!p.activity || noAdvice_(p) || !STEPS.goal.buttons.some(function (b) { return b[1] === goal; })) return;
  p.goal = goal;
  if (p.byData && p.realKeep) { // расход уже уточнён по весу, его и берём
    const r = calcNorm_(p, p.realKeep);
    p.target = r.target;
    p.macros = r.macros;
    saveProfile_(p);
    return say_(chatId, normText_(r));
  }
  p.manual = false;
  finishProfile_(chatId, p, true, true);
}

function normText_(r) {
  return 'Новый ориентир: ' + fmt_(r.target) + ' ккал в день.\nБелки ' + r.macros.p + ' г, жиры ' + r.macros.f + ' г, углеводы ' + r.macros.c + ' г' +
    (r.note ? '\n' + r.note : '');
}

/** Белок, жиры и углеводы под заданные калории. */
function macros_(p, target) {
  // Белок считаем от веса, но не выше веса при ИМТ 25, чтобы не завышать.
  const base = Math.min(p.weight, 25 * Math.pow(p.height / 100, 2));
  const protein = Math.round((p.goal === 'recomp' ? 2 : 1.6) * base);
  const fat = Math.round(target * 0.3 / 9);
  return { p: protein, f: fat, c: Math.max(0, Math.round((target - protein * 4 - fat * 9) / 4)) };
}

/** realKeep - расход по реальным данным, если он известен. */
function calcNorm_(p, realKeep) {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161);
  const keep = realKeep || bmr * Number(p.activity);
  const m2 = Math.pow(p.height / 100, 2);
  const floor = p.sex === 'm' ? 1500 : 1200;
  let target = keep;
  let note = null;
  if (p.goal === 'lose' || p.goal === 'recomp') {
    if (p.weight / m2 < 18.5) {
      note = 'Ваш вес уже ниже обычного для такого роста, поэтому дефицит я не ставлю. О весе лучше поговорить с врачом.';
    } else {
      target = Math.max(keep * (p.goal === 'recomp' ? 0.9 : 0.85), floor);
      if (target > keep) target = keep;
      note = p.goal === 'recomp'
        ? 'Дефицит небольшой, до 10%, а белка больше. Мышцы растут только вместе с силовыми, 2-4 раза в неделю. Вес может почти стоять, поэтому следите ещё за талией и рабочими весами.'
        : 'Взял мягкий дефицит, не больше 15%: его легче выдержать.';
    }
  } else if (p.goal === 'gain') {
    target = keep * 1.1;
    note = 'Добавил 10% для плавного набора.';
  }
  target = Math.round(target / 10) * 10;
  return { target: target, keep: Math.round(keep / 10) * 10, note: note, macros: macros_(p, target) };
}

function saveProfile_(p) {
  setJson_('PROFILE', p);
  RUN.dirty = true;
}

/** День, когда пришла карточка с кнопкой. У совсем старых сообщений Telegram даты не сообщает. */
function cardDay_(cb) {
  return day_(cb.message.date ? new Date(cb.message.date * 1000) : new Date(), 0);
}

/** Черновик открыли в другой день: закрепляем за ним его день, чтобы «Обед, 13:00» не попал на сегодня. */
function pinDay_(id, day) {
  if (day >= day_(new Date(), 0)) return;
  locked_(function () {
    const d = draft_(id);
    if (d && !d.day) setJson_('D_' + id, Object.assign(d, { day: day }));
  });
}

/** Черновика нет: либо уже записан - показываем запись, либо удалён. */
function already_(chatId, id, messageId) {
  const m = findMeal_(id);
  return m ? showMeal_(chatId, m, 'Уже записано:', messageId) : say_(chatId, 'Этого черновика уже нет. Пришлите еду ещё раз.');
}

function onButton_(chatId, cb) {
  tg_('answerCallbackQuery', { callback_query_id: cb.id });
  const a = String(cb.data || '').split(':');
  // Ответ на эти кнопки встаёт на место сообщения с кнопкой: say_ сам поправит его.
  if (['g', 'n', 'del', 'fa', 'fo', 'fx', 'fl', 'fb', 'bk', 'ad', 'ax', 'px', 's', 'q', 'd', 'dd', 'dp', 'dl', 'dv', 'mv', 'sp'].indexOf(a[0]) >= 0 ||
    /^c:/.test(cb.data)) RUN.status = cb.message.message_id;
  if (['s', 'q', 'dv', 'mv'].indexOf(a[0]) >= 0) pinDay_(a[1], cardDay_(cb));
  if (a[0] === 'p') {
    const state = getJson_('STATE');
    if (!state) {
      RUN.status = cb.message.message_id;
      return say_(chatId, 'Анкета уже пройдена. Пройти заново: /profile');
    }
    if (state.step !== a[1]) return ask_(chatId, state.step); // старая кнопка: показываем текущий вопрос
    const picked = STEPS[a[1]].buttons.filter(function (b) { return b[1] === a[2]; })[0];
    if (picked) tg_('editMessageText', { chat_id: chatId, message_id: cb.message.message_id, text: STEPS[a[1]].q + '\n✓ ' + picked[0] });
    return advance_(chatId, state, a[2]);
  }
  if (a[0] === 'px') {
    if (!getJson_('PROFILE')) return;
    const open = getJson_('STATE');
    delProp_('STATE');
    return say_(chatId, open ? 'Отменил, анкета и норма прежние.' : 'Анкета уже закрыта.', NORM_BACK);
  }
  if (a[0] === 'xe') { // передумали вводить: вопрос убираем
    const cache = CacheService.getScriptCache();
    const e = JSON.parse(cache.get('edit') || 'null');
    if (e && e.ask === cb.message.message_id) cache.remove('edit');
    return drop_(chatId, cb.message.message_id);
  }
  if (a[0] === 'un') return restoreMeal_(chatId, cb);
  if (a[0] === 's') { // порция: половина, полторы, две
    const k = Number(a[2]);
    if ([0.5, 1.5, 2].indexOf(k) < 0) return;
    const m = changeMeal_(a[1], function (meal) {
      meal.items = meal.items.map(function (i) { return times_(i, k); });
    });
    return m ? showMeal_(chatId, m, 'Записано:', cb.message.message_id) : say_(chatId, 'Этой записи уже нет.');
  }
  if (a[0] === 'q') { // ответ на уточняющий вопрос
    const q = JSON.parse(CacheService.getScriptCache().get('q' + a[1]) || 'null');
    const opt = q && q.options[Number(a[2])];
    if (!opt) RUN.status = null; // карточка ещё нужна
    if (!opt) return say_(chatId, 'Этот вопрос устарел. Поправьте словами, например: «там было 250 г».');
    const m = changeMeal_(a[1], function (meal) {
      const was = meal.items[opt.index];
      if (was) meal.items[opt.index] = keepExact_([Object.assign({}, opt.item, { name: was.name })], [was])[0];
    });
    return m ? showMeal_(chatId, m, 'Уточнил (' + opt.label + '):', cb.message.message_id) : say_(chatId, 'Этой записи уже нет.');
  }
  if (a[0] === 'd') { // d:<когда>:<черновик>
    // «Обед, 13:00» на вчерашней карточке - это вчерашний обед.
    const when = a[1] === 'now' || a[1] === 'snack' ? null : { date: cardDay_(cb), time: a[1].slice(0, 2) + ':' + a[1].slice(2), day: true };
    if (logDraft_(chatId, a[2], when, cb.message.message_id, a[1] === 'snack' ? 'Перекус' : '')) return;
    return already_(chatId, a[2], cb.message.message_id);
  }
  if (a[0] === 'dd') { // выбор дня для черновика
    const d = draft_(a[1]);
    if (!d) return already_(chatId, a[1], cb.message.message_id);
    const keys = [];
    for (let n = 0; n < 8; n++) {
      if (n % 2 === 0) keys.push([]);
      const date = day_(new Date(), -n);
      keys[keys.length - 1].push({ text: n === 0 ? 'Сегодня' : n === 1 ? 'Вчера' : weekday_(date) + ' ' + short_(date), callback_data: 'dp:' + date.replace(/-/g, '') + ':' + d.id });
    }
    keys.push([{ text: '← Назад', callback_data: 'dv:' + d.id }]);
    return card_(chatId, d.id, b_(names_(d)) + '\n\nНа какой день записать? Более ранний напишите сами: 15.12 13:00', keys, cb.message.message_id, true);
  }
  if (a[0] === 'dp' || a[0] === 'dl') { // dp - день выбран, dl - день и время
    const date = a[1].slice(0, 4) + '-' + a[1].slice(4, 6) + '-' + a[1].slice(6);
    if (a[0] === 'dl') {
      if (logDraft_(chatId, a[3], { date: date, time: a[2].slice(0, 2) + ':' + a[2].slice(2), day: true }, cb.message.message_id)) return;
      return already_(chatId, a[3], cb.message.message_id);
    }
    const d = draft_(a[2]);
    if (!d) return already_(chatId, a[2], cb.message.message_id);
    d.day = date === day_(new Date(), 0) && cardDay_(cb) === date ? '' : date;
    saveDraft_(d);
    return draftCard_(chatId, d, '', '', null, cb.message.message_id);
  }
  if (a[0] === 'ad') { // добавить еду на выбранный день
    CacheService.getScriptCache().put('addDay', a[1], 900);
    return say_(chatId, 'Пришлите еду за ' + b_(weekday_(a[1]) + ' ' + short_(a[1])) + ': фото, голос или текст.',
      [[open_('⭐ Из избранного', 'fav'), { text: '← Назад', callback_data: 'ax:' + a[1] }]]);
  }
  if (a[0] === 'ax') { // передумали: следующая еда снова запишется на сегодня
    CacheService.getScriptCache().remove('addDay');
    return showDay_(chatId, a[1], cb.message.message_id);
  }
  if (a[0] === 'sp') { // вернуть прошлый продукт, а новый вынести в свой черновик
    const cache = CacheService.getScriptCache();
    const before = JSON.parse(cache.get('split' + a[1]) || 'null');
    if (!before || !before.old) RUN.status = null;
    if (!before || !before.old) return say_(chatId, 'Уже разделено или прошло слишком много времени.');
    cache.remove('split' + a[1]);
    let fresh = null;
    const m = changeMeal_(a[1], function (meal) {
      fresh = meal.items.filter(function (x) { return before.names.indexOf(x.name) >= 0; }); // только то, что было на новом фото
      if (!fresh.length) fresh = meal.items; // успели переименовать
      meal.items = before.old;
    });
    if (!m) return say_(chatId, 'Этой записи уже нет.');
    showMeal_(chatId, m, 'Вернул:', cb.message.message_id);
    const d = { id: 'b' + randomCode_().slice(0, 10), draft: true, at: Date.now(), source: 'фото', items: fresh };
    saveDraft_(d);
    return draftCard_(chatId, d, 'Отдельный продукт');
  }
  if (a[0] === 'dx') {
    if (!draft_(a[1]) && findMeal_(a[1])) return showMeal_(chatId, findMeal_(a[1]), 'Уже записано:', cb.message.message_id);
    if (seen_(cb.data, 10)) return; // двойное нажатие стёрло бы цифры
    const d = draft_(a[1]);
    delProp_('D_' + a[1]);
    dropCards_(chatId, a[1], cb.message.message_id);
    return tg_('editMessageText', { chat_id: chatId, message_id: cb.message.message_id, text: d ? skipped_(d) : 'Хорошо, не записываю.',
      reply_markup: { inline_keyboard: d && d.back === 'drafts' ? draftsKey_() : [] } });
  }
  if (a[0] === 'dv' || a[0] === 'mv') { // назад к карточке
    const m = getMeal_(a[1]);
    return m ? showMeal_(chatId, m, 'Записано:', cb.message.message_id) : say_(chatId, 'Этой записи уже нет.');
  }
  if (a[0] === 'do') { // из /drafts - на месте списка, из итогов дня - новым сообщением
    const old = draft_(a[1]);
    if (!old) return say_(chatId, 'Этого черновика уже нет: записан или удалён. Обновить список: /drafts');
    pinDay_(a[1], day_(new Date(old.at), 0));
    const d = Object.assign(draft_(a[1]), { back: a[2] ? 'drafts' : '' });
    saveDraft_(d);
    return draftCard_(chatId, d, '', '', null, a[2] ? cb.message.message_id : null);
  }
  if (a[0] === 'df') { // правим само избранное, а начатую запись убираем
    const d = draft_(a[1]);
    const fav = d && getMeal_('F' + d.favId);
    if (!fav) return say_(chatId, 'Этого продукта уже нет в избранном.');
    closeDraft_(chatId, d, cb.message.message_id);
    return itemCard_(chatId, fav, 0, '', cb.message.message_id);
  }
  if (/^r[vlacg]$/.test(a[0])) return onRecipe_(chatId, a[0].charAt(1), a[1], a[2], cb.message.message_id);
  if (a[0] === 'el') return editMeal_(chatId, a[1], cb.message.message_id);
  if (a[0] === 'rp' && seen_(cb.data + cb.message.message_id, 10)) return; // двойное нажатие
  if (a[0] === 'rp') return repeatDay_(chatId, 1, MEALS[Number(a[1])] || null, cb.message.message_id);
  if (a[0] === 'day') return showDay_(chatId, a[1], cb.message.message_id);
  if (a[0] === 'e') { // сколько дней назад или сама дата: она верна и на старом сообщении
    const ago = /-/.test(a[1]) ? dayNo_(day_(new Date(), 0)) - dayNo_(a[1]) : Number(a[1]) || 0;
    return showEdit_(chatId, Math.max(0, ago), a[2] ? cb.message.message_id : null);
  }
  if (a[0] === 'ep') return askPart_(chatId, a);
  if (a[0] === 'pd') return dropPart_(chatId, cb.message.message_id);
  if (/^e[iwtkdnr]$/.test(a[0])) return onEditItem_(chatId, a[0].charAt(1), a.slice(1).join(':'), cb.message.message_id);
  if (a[0] === 'h') return showTips_(chatId, a[1], cb.message.message_id);
  if (a[0] === 'c' && ['goal', 'check', 'profile', 'tips', 'about', 'limits', 'waist', 'remind', 'fav', 'recipe', 'norm', 'help', 'weight', 'drafts'].indexOf(a[1]) >= 0) {
    return onCommand_(chatId, a[1], '', cb.message, '/' + a[1]);
  }
  if (a[0] === 'rm') return onRemind_(chatId, a[1], cb.message.message_id);
  if (a[0] === 'g') return setGoal_(chatId, a[1]);
  if (a[0] === 'n') return applyCheck_(chatId);
  if (a[0] === 'f') {
    const fav = favs_().filter(function (x) { return x.id === a[1]; })[0];
    return fav ? newDraft_(chatId, fav, 'избранное', cb.message.message_id) : say_(chatId, 'Этого продукта уже нет в избранном.');
  }
  if (a[0] === 'r') {
    const old = findMeal_(a[1]);
    const item = old && old.items[Number(a[2])];
    return item ? newDraft_(chatId, item, 'повтор', cb.message.message_id) : say_(chatId, 'Этой записи уже нет.');
  }
  if (a[0] === 'fav' || a[0] === 'fa' || a[0] === 'fo') return addFavs_(chatId, a[1], a[0], cb.message);
  if (a[0] === 'fx' || a[0] === 'fl') return showFavs_(chatId, Number(a[1]) || 0); // fx - кнопка из старых сообщений
  if (a[0] === 'fb') { // с карточки продукта назад к списку: сообщение больше не его карточка
    dropCards_(chatId, 'F' + a[1], cb.message.message_id);
    return showFavs_(chatId, favPage_(a[1]));
  }
  if (a[0] === 'bk') { // с карточки записи назад к списку: ничего не записываем
    const d = draft_(a[1]);
    if (!d && findMeal_(a[1])) return already_(chatId, a[1], cb.message.message_id);
    if (d) closeDraft_(chatId, d, cb.message.message_id);
    if (d && d.from) {
      RUN.status = null; // карточка продукта сама встанет на это место
      return onEditItem_(chatId, 'i', d.from, cb.message.message_id);
    }
    return showFavs_(chatId, d ? favPage_(d.favId) : 0);
  }
  if (a[0] === 'fr') return restoreFav_(chatId, a[1], cb.message.message_id);
  if (a[0] === 'del') {
    const meal = findMeal_(a[1]);
    if (!meal) return say_(chatId, 'Эта запись уже удалена.');
    deleteMeal_(meal.id);
    dropCards_(chatId, meal.id, cb.message.message_id);
    return say_(chatId, 'Удалил: ' + names_(meal) + '\n' + dayLine_(meal.date), [[undoKey_(meal)]]);
  }
  say_(chatId, 'Эта кнопка из старой версии бота. Откройте нужное заново: /help');
}

/* ===== Избранное, вес, напоминания ===== */

function sheet_(name) {
  const ss = book_();
  return ss.getSheetByName(name) || ensureSheet_(ss, name, HEADS[name], 1);
}

function favs_() {
  if (!RUN.favs) RUN.favs = readFavs_();
  return RUN.favs;
}

/** Строки можно добавлять в таблице руками: ID допишется сам. */
function readFavs_() {
  const sh = sheet_(FAV_SHEET);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 7).getValues().map(function (r, i) {
    let id = String(r[6] || '');
    if (!id && r[0]) {
      id = randomCode_().slice(0, 10);
      sh.getRange(i + 2, 7, 1, 1).setValues([[id]]);
    }
    const x = { row: i + 2, name: String(r[0]).trim(), grams: num_(r[1]) || 0, kcal: num_(r[2]) || 0,
      p: num_(r[3]) || 0, f: num_(r[4]) || 0, c: num_(r[5]) || 0, id: id };
    return Object.assign(x, { per: per100_(x) });
  }).filter(function (x) { return x.name; });
}

function saveFav_(x) {
  const name = cleanName_(x.name) || 'Блюдо';
  RUN.favs = null; // пока отвечал ИИ, строки в таблице могли переставить
  RUN.recipes = null;
  const find = function (n) { return favs_().filter(function (v) { return favKey_(v.name) === favKey_(n); })[0]; };
  const same = find(name);
  // Рецепт обычной записью не затираем: то же блюдо уже есть, а похожее сохраняем рядом.
  if (same && !x.recipe && recipe_(same.id)) {
    const per = function (v) { return v.grams ? v.kcal / v.grams : 0; };
    if (Math.abs(per(x) - per(same)) <= per(same) * 0.05) return same.name;
    let n = 2;
    while (find(name + ' (' + n + ')')) n++;
    return saveFav_(Object.assign({}, x, { name: name + ' (' + n + ')' }));
  }
  const sh = sheet_(FAV_SHEET);
  const row = same ? same.row : sh.getLastRow() + 1;
  if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 1);
  sh.getRange(row, 1, 1, 7).setValues([[name, x.grams, x.kcal, x.p, x.f, x.c, same ? same.id : randomCode_().slice(0, 10)]]);
  RUN.favs = null;
  return name;
}

/** Один список на всё: нажатие открывает продукт, а записать или изменить - уже на его карточке. */
function showFavs_(chatId, page) {
  const favs = favs_();
  const size = FAV_PAGE;
  const from = Math.max(0, Math.min(page || 0, Math.ceil(favs.length / size) - 1)) * size;
  const btn = function (x, data, icon) {
    return [{ text: (icon || '') + cut_(x.name, 38) + ' · ' + x.grams + ' г', callback_data: data }];
  };
  const keys = favs.slice(from, from + size).map(function (x) { return btn(x, 'f:' + x.id); });
  const often = from ? [] : frequent_(favs);
  often.forEach(function (x) { keys.push(btn(x, 'r:' + x.id + ':' + x.index, '🔁 ')); });
  if (!keys.length) {
    return say_(chatId, 'Пока пусто. Нажмите «В избранное» под любой записью или впишите свои продукты в таблицу, на лист «Избранное».');
  }
  const nav = [];
  if (from) nav.push({ text: '← Назад', callback_data: 'fl:' + (from / size - 1) });
  if (from + size < favs.length) nav.push({ text: 'Ещё ' + (favs.length - from - size) + ' →', callback_data: 'fl:' + (from / size + 1) });
  if (nav.length) keys.push(nav);
  say_(chatId, b_('Избранное') + '\nНажмите на продукт, чтобы увидеть КБЖУ, записать или изменить.' +
    (favs.length ? '\nБыстрее текстом: «' + favSample_(favs[0].name) + ' 250»' : '') + (often.length ? '\n🔁 - вы часто это едите, но в избранном этого нет.' : ''), keys);
}

const FAV_PAGE = 20;

/** Страница, на которой стоит продукт: возвращаемся туда, откуда его открыли. */
function favPage_(id) {
  return Math.max(0, Math.floor(favs_().map(function (x) { return x.id; }).indexOf(id) / FAV_PAGE));
}

/** Продукт только посмотрели: черновик убираем, а выбранный для еды день помним. */
function closeDraft_(chatId, d, messageId) {
  const cache = CacheService.getScriptCache();
  delProp_('D_' + d.id);
  dropCards_(chatId, d.id, messageId);
  if (cache.get('when') === d.id) cache.remove('when');
  if (d.day) cache.put('addDay', d.day, 900);
}

/** Название для примера: кавычки бот всё равно не учитывает. */
function favSample_(name) { return cut_(cleanName_(name).replace(/[«»“”„"]/g, ''), 40); }

/** Такой же продукт уже в избранном: 'same' - с теми же цифрами, 'old' - с другими. */
function inFavs_(x) {
  const fav = favs_().filter(function (v) { return favKey_(v.name) === favKey_(x.name); })[0];
  if (!fav) return '';
  const a = per100_(x);
  const b = fav.per;
  const near = function (m, n, gap) { return Math.abs(m - n) <= Math.max(gap, n * 0.05); };
  if (a && b ? near(a.kcal, b.kcal, 2) && near(a.p, b.p, 0.5) && near(a.f, b.f, 0.5) && near(a.c, b.c, 0.5) : x.kcal === fav.kcal) return 'same';
  return recipe_(fav.id) ? '' : 'old'; // рецепт не обновляем: похожее блюдо сохранится рядом
}

function favButton_(id, items) {
  const state = items.length === 1 ? inFavs_(items[0]) : '';
  return state === 'same' ? null : { text: state ? '⭐ Обновить в избранном' : '⭐ В избранное', callback_data: 'fav:' + id };
}

/** «Вернуть» после случайного удаления, вместе с составом рецепта. */
function restoreFav_(chatId, id, messageId) {
  const cache = CacheService.getScriptCache();
  const old = JSON.parse(cache.get('favgone' + id) || 'null');
  if (!old) return say_(chatId, 'Вернуть уже нельзя: прошло слишком много времени. Добавьте продукт заново.');
  locked_(function () {
    RUN.favs = null;
    RUN.recipes = null;
    if (favs_().some(function (x) { return x.id === id; })) return;
    const sh = sheet_(FAV_SHEET);
    const row = sh.getLastRow() + 1;
    if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 1);
    const x = old.item;
    sh.getRange(row, 1, 1, 7).setValues([[x.name, x.grams, x.kcal, x.p, x.f, x.c, id]]);
    RUN.favs = null;
    if (old.recipe) writeRecipe_(Object.assign(old.recipe, { rows: [] }));
  });
  cache.remove('favgone' + id);
  return itemCard_(chatId, getMeal_('F' + id), 0, 'Вернул:', messageId);
}

/** До 5 блюд, которые за 30 дней записаны хотя бы 3 раза и ещё не в избранном. */
function frequent_(favs) {
  const skip = {};
  favs.forEach(function (x) { skip[favKey_(x.name)] = 1; });
  const from = day_(new Date(), -30);
  const seen = {};
  const index = {};
  rows_(book_()).forEach(function (r) {
    if (!r.id) return;
    index[r.id] = index[r.id] === undefined ? 0 : index[r.id] + 1;
    const k = key_(r.name);
    if (r.date < from || skip[favKey_(r.name)]) return;
    const n = seen[k] ? seen[k].count : 0;
    seen[k] = { name: r.name, grams: r.grams, kcal: r.kcal, id: r.id, index: index[r.id], count: n + 1 };
  });
  return Object.keys(seen).map(function (k) { return seen[k]; })
    .filter(function (x) { return x.count >= 3; })
    .sort(function (a, b) { return b.count - a.count; }).slice(0, 5);
}

/**
 * Обычная порция: середина всех порций за 60 дней, если продукт записан хотя бы 3 раза.
 * Берём, только когда порции похожи: если едите то 100 г, то 400 г, подсказывать нечего.
 * Избранного здесь нет: его порцию ИИ видит отдельно.
 */
function usual_(favs) {
  const skip = {};
  favs.forEach(function (x) { skip[favKey_(x.name)] = 1; });
  const from = day_(new Date(), -60);
  const seen = {};
  rows_(book_()).forEach(function (r) {
    const k = favKey_(r.name);
    if (!k || !r.grams || r.date < from || skip[k]) return;
    seen[k] = seen[k] || { grams: [] };
    seen[k].name = cleanName_(r.name);
    seen[k].grams.push(r.grams);
  });
  return Object.keys(seen).map(function (k) {
    const g = seen[k].grams.sort(function (a, b) { return a - b; });
    const mid = g[Math.floor((g.length - 1) / 2)];
    const near = g.filter(function (n) { return Math.abs(n - mid) <= mid * 0.25; }).length;
    return { name: seen[k].name, grams: mid, times: g.length, steady: near >= g.length * 0.6 };
  }).filter(function (x) { return x.times >= 3 && x.steady; })
    .sort(function (a, b) { return b.times - a.times; }).slice(0, 30)
    .map(function (x) { return { name: x.name, grams: x.grams }; });
}

/** «Плов» или «Плов 250»: если это избранное, записываем сразу, без Gemini. */
function matchFav_(text) {
  const m = text.match(/^(.+?)[\s,]+(\d{1,4})\s*(г|гр|грамм|граммов)?\.?$/i);
  const find = function (name) { return favs_().filter(function (x) { return favKey_(x.name) === favKey_(name); })[0]; };
  const grams = m && (m[3] || Number(m[2]) >= 10) ? Number(m[2]) : 0;
  const fav = (grams && find(m[1])) || find(text);
  if (!fav) return null;
  return grams && fav.grams ? Object.assign(scale_(fav, grams), { id: fav.id }) : fav;
}

function scale_(x, grams) {
  return times_(x, grams / x.grams);
}

/** Калории и БЖУ храним с десятыми, иначе при пересчёте порции ошибка растёт. */
function times_(x, k) {
  const y = { name: x.name, grams: Math.round(x.grams * k), kcal: r1_(x.kcal * k), p: r1_(x.p * k), f: r1_(x.f * k), c: r1_(x.c * k) };
  if (x.per) y.per = x.per; // на 100 г и вес упаковки от порции не зависят
  if (x.pack) y.pack = x.pack;
  if (x.parts) y.parts = x.parts.map(function (v) { return times_(v, k); });
  return y;
}

/** КБЖУ на 100 г, чтобы показать рядом с порцией. */
function per100_(x) {
  if (x.per || !x.grams) return x.per;
  const y = scale_(x, 100);
  return { kcal: y.kcal, p: y.p, f: y.f, c: y.c };
}

function r1_(n) { return Math.round(n * 10 + 1e-6) / 10; }

/* Черновик: распознанная еда, которую вы ещё не подтвердили. Хранится в свойствах скрипта двое суток. */

function draft_(id) { return getJson_('D_' + id); }

function drafts_() {
  if (!RUN.props) RUN.props = props_().getProperties();
  return Object.keys(RUN.props).filter(function (k) { return k.indexOf('D_') === 0; }).map(getJson_)
    .sort(function (a, b) { return a.at - b.at; });
}

function saveDraft_(d) {
  drafts_().forEach(function (x) { if (Date.now() - x.at > 2 * 86400000) delProp_('D_' + x.id); });
  setJson_('D_' + d.id, d);
}

/** Когда создан черновик: «14:05» или «вс 27.12 14:05». */
function draftTime_(d) {
  const at = new Date(d.at);
  const date = day_(at, 0);
  return (date === day_(new Date(), 0) ? '' : weekday_(date) + ' ' + short_(date) + ' ') + Utilities.formatDate(at, TIME_ZONE, 'HH:mm');
}

function waiting_() { return drafts_().filter(function (d) { return d.source !== 'избранное' && !d.list; }); }

/** Кнопка назад к /drafts, если там ещё что-то осталось. */
function draftsKey_() {
  const n = waiting_().length;
  return n ? [[open_('← Ещё не записано: ' + n, 'drafts')]] : [];
}

function showDrafts_(chatId) {
  const list = waiting_().reverse(); // открыли продукт из избранного - это ещё не забытая еда
  const back = [{ text: '← К итогам дня', callback_data: 'day:' + day_(new Date(), 0) }];
  if (!list.length) return say_(chatId, 'Черновиков нет: всё записано или удалено.', [back]);
  const top = list.slice(0, 30);
  say_(chatId, b_('Ещё не записано: ' + list.length) + (list.length > top.length ? '\nПоказываю последние ' + top.length + '.' : '') +
    '\nВ калории за день это не входит. Нажмите, чтобы выбрать время или не записывать.',
    top.map(function (d) { return draftKey_(d, true); }).concat([back]));
}

/** inList - из /drafts карточка открывается на месте списка, а из итогов дня - отдельно: итоги ещё нужны. */
function draftKey_(d, inList) {
  return [{ text: draftTime_(d) + ' · ' + cut_(names_(d), 28) + ' · ' + fmt_(total_(d.items).kcal) + ' ккал', callback_data: 'do:' + d.id + (inList ? ':1' : '') }];
}

/** День, выбранный кнопкой «Добавить на этот день». Действует на одно следующее сообщение. */
function takeDay_() {
  const cache = CacheService.getScriptCache();
  const d = cache.get('addDay') || '';
  if (d) cache.remove('addDay');
  return d;
}

/** from - ключ продукта из дневника, с карточки которого пришли: туда ведёт «Назад». */
function newDraft_(chatId, x, source, messageId, from) {
  const d = { list: !!messageId, from: from || '', day: takeDay_(), favId: source === 'избранное' ? x.id : '', id: 'b' + randomCode_().slice(0, 10), draft: true, at: Date.now(), source: source,
    items: [{ name: cleanName_(x.name) || x.name, grams: x.grams, kcal: x.kcal, p: x.p, f: x.f, c: x.c, per: per100_(x), parts: x.parts }] };
  saveDraft_(d);
  if (messageId) { // открыли кнопкой: карточка встаёт на место списка или продукта
    dropCards_(chatId, 'F' + x.id, messageId);
    dropCards_(chatId, 'R' + x.id, messageId);
  }
  draftCard_(chatId, d, '', '', null, messageId);
}

/** Отказались записывать: цифры оставляем, ради них продукт могли и сфотографировать. */
function skipped_(d) { return [b_('Не записал в дневник')].concat(itemLines_(d.items)).join('\n'); }

function itemLines_(items) {
  const list = function (short) { return items.map(function (x) { return itemText_(x, '', short); }).join('\n\n'); };
  const long = list().length > 3000; // предел сообщения в Telegram - 4096 знаков
  const lines = [quote_(list(long))];
  if (long) lines.push('Состав не поместился, он есть в «Изменить».');
  const sum = total_(items);
  if (items.length > 1) lines.push('Всего: ' + b_(fmt_(sum.kcal) + ' ккал') + ' · ' + bju_(sum));
  return lines;
}

function portionKeys_(id) {
  return [['×½', 0.5], ['×1,5', 1.5], ['×2', 2]].map(function (x) { return { text: x[0], callback_data: 's:' + id + ':' + x[1] }; });
}

function splitKey_(id, title, rows) {
  if (title === 'Уточнил прошлый продукт') rows.push([{ text: '↩️ Это другой продукт', callback_data: 'sp:' + id }]);
}

/** Добавляет к карточке уточняющий вопрос или убирает старый. */
function askMore_(id, question, lines, rows) {
  const cache = CacheService.getScriptCache();
  if (!question) return cache.remove('q' + id);
  cache.put('q' + id, JSON.stringify(question), 21600);
  lines.push('', 'Уточните, если знаете: ' + question.text);
  question.options.forEach(function (o, i) { rows.push([{ text: o.label, callback_data: 'q:' + id + ':' + i }]); });
}

function draftCard_(chatId, d, title, comment, question, messageId, hint) {
  const now = Utilities.formatDate(new Date(), TIME_ZONE, 'HH:mm');
  const lines = [b_(title || (d.source === 'избранное' ? '⭐ Из избранного' : d.source === 'повтор' ? 'Ещё раз' : 'Проверьте, что распознал'))].concat(itemLines_(d.items));
  if (comment) lines.push('', comment);
  const at = function (text, when) { return { text: text, callback_data: 'd:' + when + ':' + d.id }; };
  const rows = [];
  if (d.day) {
    const slot = function (t) { return { text: t, callback_data: 'dl:' + d.day.replace(/-/g, '') + ':' + MEAL_TIMES[t].replace(':', '') + ':' + d.id }; };
    rows.push([slot('Завтрак'), slot('Обед')], [slot('Ужин'), slot('Перекус')]);
  } else {
    rows.push([at('✅ Сейчас (' + mealByTime_(now).toLowerCase() + ')', 'now')]);
    if (mealByTime_(now) !== 'Перекус') rows[0].push(at('Сейчас, перекус', 'snack'));
    const past = [['Завтрак', '08:00'], ['Обед', '13:00'], ['Ужин', '19:00']].filter(function (x) { return x[1] < now; });
    if (past.length) rows.push(past.map(function (x) { return at(x[0] + ', ' + x[1], x[1].replace(':', '')); }));
  }
  const one = d.items.length === 1;
  const day = { text: '📅 Другой день', callback_data: 'dd:' + d.id };
  const skip = d.list ? { text: d.from ? '← К продукту' : '← К избранному', callback_data: 'bk:' + d.id } : { text: '✖️ Не записывать', callback_data: 'dx:' + d.id };
  if (one) rows.push([{ text: '⚖️ Другой вес', callback_data: 'ew:' + d.id + ':0:' + mark_(d.items[0].name) }, day]);
  else rows.push(portionKeys_(d.id), [day]);
  if (d.favId) {
    rows.push([{ text: '✏️ Изменить продукт', callback_data: 'df:' + d.id }, skip]);
  } else {
    const star = favButton_(d.id, d.items);
    const edit = { text: '✏️ Изменить', callback_data: 'el:' + d.id };
    if (star) rows.push([edit, star], [skip]);
    else rows.push([edit, skip]);
  }
  if (d.back === 'drafts') rows.push([open_('← К списку', 'drafts')]);
  splitKey_(d.id, title, rows);
  askMore_(d.id, question, lines, rows);
  if (hint) lines.push('', hint);
  lines.push('', b_('Ещё не записано. ' + (d.day ? 'Запишу на ' + weekday_(d.day) + ' ' + short_(d.day) + ', когда ели?' : 'Когда ели?')), 'Кнопкой или текстом: ' + (d.day ? '13:30' : '8:30, вчера 20:15, 25.12 обед') + (one ? '\nДругой вес: просто напишите 250 г' : ''));
  CacheService.getScriptCache().put('when', d.id, 21600);
  CacheService.getScriptCache().remove('askWeight'); // теперь число - это еда, а не вес тела
  const text = lines.join('\n');
  card_(chatId, d.id, text, rows, messageId);
}

/** Переносит черновик в дневник. Повторное нажатие второй записи не создаст. when: null - сейчас. */
function logDraft_(chatId, id, when, messageId, type) {
  const now = new Date();
  const entry = locked_(function () {
    const d = draft_(id);
    if (!d) return null;
    const e = { id: d.id, source: d.source, items: d.items, type: type || '', back: d.back,
      date: when && (when.day || !d.day) ? when.date : d.day || day_(now, 0), time: when ? when.time : Utilities.formatDate(now, TIME_ZONE, 'HH:mm') };
    const old = rows_(book_()).filter(function (x) { return x.id === id; }); // уже записан - заменяем, а не добавляем второй раз
    addRows_(e);
    const sh = book_().getSheetByName(LOG_SHEET);
    old.reverse().forEach(function (x) { deleteRow_(sh, x.row); });
    delProp_('D_' + id);
    return e;
  });
  if (!entry) return false;
  CacheService.getScriptCache().remove('when');
  sayMeal_(chatId, entry, 'Записал:', '', null, messageId);
  return true;
}

/** Запись дневника, черновик или избранное («F» + ID) в одном виде, чтобы правились одинаково. */
function getMeal_(id) {
  if (id.charAt(0) === 'F') {
    const x = favs_().filter(function (v) { return 'F' + v.id === id; })[0];
    return x ? { id: id, fav: true, row: x.row, items: [{ name: x.name, grams: x.grams, kcal: x.kcal, p: x.p, f: x.f, c: x.c, per: x.per }] } : null;
  }
  if (id.charAt(0) === 'R') return recipe_(id.slice(1));
  return draft_(id) || findMeal_(id);
}

function showMeal_(chatId, meal, title, messageId) {
  if (meal.draft) return draftCard_(chatId, meal, title === 'Записано:' ? '' : title, '', null, messageId);
  sayMeal_(chatId, meal, title, '', null, messageId);
}

/** mode: fav - спросить, если продуктов несколько; fa - каждый отдельно; fo - одним набором. */
function addFavs_(chatId, id, mode, message) {
  const m = getMeal_(id);
  if (!m) return say_(chatId, 'Этой записи уже нет.');
  if (mode === 'fav' && m.items.length > 1) {
    return say_(chatId, 'Как добавить в избранное?', [
      [{ text: 'Каждый продукт отдельно', callback_data: 'fa:' + id }], [{ text: 'Одним набором', callback_data: 'fo:' + id }], CANCEL[0]]);
  }
  let list = m.items;
  if (mode === 'fo') {
    const sum = function (k) { return r1_(m.items.reduce(function (n, i) { return n + i[k]; }, 0)); };
    list = [{ name: names_(m), grams: sum('grams'), kcal: sum('kcal'), p: sum('p'), f: sum('f'), c: sum('c') }];
  }
  if (m.draft) saveDraft_(Object.assign(m, { faved: true }));
  // Добавили - кнопка на карточке больше не нужна.
  const board = mode === 'fav' && message && message.reply_markup && message.reply_markup.inline_keyboard;
  if (board) {
    tg_('editMessageReplyMarkup', { chat_id: chatId, message_id: message.message_id, reply_markup: { inline_keyboard: board.map(function (row) {
      return row.filter(function (k) { return k.callback_data !== 'fav:' + id; });
    }).filter(function (row) { return row.length; }) } });
  }
  sayFavs_(chatId, list, m.draft ? 'В дневник пока не записано.' : '', true);
}

function sayFavs_(chatId, list, note, keepPortion) {
  const names = list.map(function (x) {
    const old = keepPortion && inFavs_(x) === 'old' && favs_().filter(function (v) { return favKey_(v.name) === favKey_(x.name); })[0];
    return saveFav_(old && old.grams && x.grams ? scale_(x, old.grams) : x); // цифры обновляем, а привычную порцию оставляем
  });
  const saved = names.map(function (n) { return favs_().filter(function (v) { return favKey_(v.name) === favKey_(n); })[0]; }).filter(Boolean);
  const shown = saved.map(function (x) { return itemText_(x); });
  say_(chatId, b_('⭐ В избранном') + '\n' + quote_(shown.join('\n\n')) + (note ? '\n' + note : '') +
    '\nЗаписать: /fav или пришлите название и вес, например «' + favSample_(names[0]) + ' 150».',
  [[saved.length === 1 ? { text: '✏️ Изменить продукт', callback_data: 'ei:F' + saved[0].id + ':0:' + mark_(saved[0].name) } : open_('⭐ Открыть избранное', 'fav')]]);
}

const MEAL_TIMES = { 'Завтрак': '08:00', 'Обед': '13:00', 'Перекус': '16:00', 'Ужин': '19:00' };

/** «8:30», «в 9», «позавчера 20:15», «25.12 обед», «сейчас». Если это не время, возвращает undefined. */
function parseWhen_(text) {
  if (/^сейчас[.!]?$/i.test(text)) return null;
  const m = text.match(/^(?:(позавчера|вчера|сегодня|\d{1,2}\.\d{1,2}(?:\.\d{4})?)[\s,]+)?(?:(?:на\s+|в\s+)?(завтрак|обед|ужин|перекус)|(?:в\s+)?(\d{1,2})(?:[:.\s-](\d{2}))?)$/i);
  if (!m || Number(m[3] || 0) > 23 || Number(m[4] || 0) > 59) return undefined;
  const time = m[2] ? MEAL_TIMES[mealName_(m[2])] : ('0' + m[3]).slice(-2) + ':' + (m[4] || '00');
  const now = new Date();
  const today = day_(now, 0);
  const word = (m[1] || '').toLowerCase();
  const ago = { 'сегодня': 0, 'вчера': 1, 'позавчера': 2 }[word];
  if (ago !== undefined) return { date: day_(now, -ago), time: time, day: true };
  if (word) {
    let date = cell_(word, 'yyyy-MM-dd');
    if (date > today && word.split('.').length === 2) date = (Number(date.slice(0, 4)) - 1) + date.slice(4); // «30.12» в январе - прошлый год
    if (word.split('.').length === 2 && date < shiftDate_(today, -180)) return undefined; // скорее опечатка, чем прошлый год
    return date && date <= today ? { date: date, time: time, day: true } : undefined;
  }
  // Время ещё не наступило - значит, речь о вчерашнем дне.
  return { date: day_(now, time > Utilities.formatDate(now, TIME_ZONE, 'HH:mm') ? -1 : 0), time: time, day: false };
}

function weightText_() {
  const v = dayValues_(WEIGHT_SHEET);
  return changeText_('Вес записан', v, 'кг') + (Object.keys(v).length > 1 ? '\nКолебания на 1-2 кг за несколько дней - обычно вода.' : '');
}

function changeText_(title, v, unit) {
  const days = Object.keys(v).sort();
  const last = days[days.length - 1];
  const show = function (n) { return String(n).replace('.', ',') + ' ' + unit; };
  if (days.length < 2) return title + ': ' + show(v[last]) + '.';
  const diff = Math.round((v[last] - v[days[0]]) * 10) / 10;
  return title + ': ' + show(v[last]) + '. С ' + days[0].split('-').reverse().join('.') + ': ' +
    (diff > 0 ? '+' : diff < 0 ? '-' : '') + show(Math.abs(diff)) + '.';
}

function onRemind_(chatId, arg, messageId) {
  const off = /^(off|выкл)/i.test(arg || '');
  const h = Math.floor(num_(arg));
  if (off) {
    delProp_('REMIND');
  } else if (arg) {
    if (!(h >= 0 && h <= 23)) return say_(chatId, 'Напишите час от 0 до 23, например: /remind 21. Выключить: /remind off');
    if (!prop_('REMIND')) { // только что включили: за вчера уже не пишем
      const due = remindDay_(h);
      if (due && due < day_(new Date(), 0)) setJson_('REMIND_DONE', { day: due, step: 3 });
    }
    setProp_('REMIND', String(h));
    delProp_('EMPTY_DAYS'); // человек вернулся к настройке: снова пишем
  }
  const cur = prop_('REMIND');
  const lines = [b_('Итоги дня: ' + remindShort_())];
  if (cur) lines.push('Каждый день: калории, БЖУ и что осталось незаписанным', 'По воскресеньям: ещё итоги недели и разбор от ИИ', Number(prop_('EMPTY_DAYS')) >= 3 ? 'Сейчас пауза: давно нет записей. Продолжу, когда что-нибудь запишете' : 'Следующие: ' + remindNext_(Number(cur)));
  lines.push('', cur ? 'Другой час: напишите, например, /remind 19' : 'Выберите время или напишите, например, /remind 19');
  const keys = [['20', '21', '22', '23'].map(function (x) { return { text: x + ':00' + (x === cur ? ' ✓' : ''), callback_data: 'rm:' + x }; })];
  if (cur) keys.push([{ text: 'Выключить', callback_data: 'rm:off' }]);
  keys.push([open_('← Помощь', 'help')]);
  if (!messageId) return say_(chatId, lines.join('\n'), keys);
  return tg_('editMessageText', { chat_id: chatId, message_id: messageId, text: lines.join('\n'), reply_markup: { inline_keyboard: keys } });
}

function remindShort_() {
  const h = prop_('REMIND');
  return h ? 'после ' + h + ':00' : 'выключены';
}

function remindNext_(h) {
  const due = remindDay_(h);
  if (due && !remindDone_(due)) return 'в течение часа';
  const later = h > Number(Utilities.formatDate(new Date(), TIME_ZONE, 'HH'));
  return (later ? 'сегодня' : 'завтра') + ' между ' + h + ':00 и ' + (h + 1) % 24 + ':00';
}

/** За какой день пора прислать итоги. Пусто - ещё рано. */
function remindDay_(h) {
  const now = new Date();
  const hour = Number(Utilities.formatDate(now, TIME_ZONE, 'HH'));
  if (h < 4) return hour >= h && hour < h + 3 ? day_(now, -1) : ''; // ночью подводим итоги вчерашнего дня
  if (hour >= h) return day_(now, 0);
  return hour === 0 ? day_(now, -1) : ''; // вечером не вышло: последняя попытка сразу после полуночи
}

function remindDone_(day) {
  const d = getJson_('REMIND_DONE') || {};
  return d.day > day || (d.day === day && d.step >= 3);
}

/** Запускается по расписанию каждый час, его создаёт setup. */
function hourly() {
  RUN = newRun_();
  try {
    remind_();
  } catch (err) {
    logErr_(err); // через час попробуем ещё раз
  }
  if (prop_('OWNER') && prop_('VIEW_DAY') !== day_(new Date(), 0)) RUN.dirty = true; // новый день: обновить «Обзор»
  finish_();
}

/** Каждый шаг отмечается только после отправки: если что-то сломалось, следующий запуск продолжит с него. */
function remind_() {
  const owner = prop_('OWNER');
  const hour = prop_('REMIND');
  if (!owner || !hour) return;
  const day = remindDay_(Number(hour));
  if (!day || remindDone_(day)) return;
  if (seen_('remind' + day, 1200)) return; // два запуска сразу
  const was = getJson_('REMIND_DONE') || {};
  let step = was.day === day ? was.step : 0;
  const sunday = new Date(day + 'T00:00:00Z').getUTCDay() === 0;
  const done = function (n) { step = n; setJson_('REMIND_DONE', { day: day, step: n }); };
  if (step < 1) {
    const logged = function (d) { return rows_(book_()).some(function (r) { return r.date === d; }); };
    const from = shiftDate_(day, -2);
    const drafts = drafts_().filter(function (d) {
      const date = day_(new Date(d.at), 0);
      return !d.faved && d.source !== 'избранное' && !d.list && date >= from && date <= day;
    });
    let waiting = drafts.filter(function (d) { return day_(new Date(d.at), 0) === day; });
    let low = lowText_(day);
    if (low && drafts.length) { // калорий мало, возможно, только из-за черновиков: сначала показываем их
      waiting = drafts;
      low = '';
    }
    // Дневник заброшен: после третьего пустого дня замолкаем до новой записи.
    const active = logged(day) || waiting.length > 0;
    const empty = active || logged(shiftDate_(day, -1)) ? 0 : Number(prop_('EMPTY_DAYS')) || 0;
    if (!active && empty >= 3) return done(3);
    const text = [active || empty < 2 ? dayReport_(day, !!low) : b_('Третий день без записей') + '\nБольше не напоминаю, пока что-нибудь не запишете. Выключить совсем: /remind off',
      low, sunday ? weekLine_() : '', waiting.length ? 'Ещё не записано. Если съели, нажмите и выберите время:' : ''].filter(String).join('\n\n');
    if (!say_(owner, text, waiting.length ? waiting.slice(-10).map(function (d) { return draftKey_(d); }) : null)) return;
    if (low) setProp_('LOW_DAY', day);
    setProp_('EMPTY_DAYS', String(active ? 0 : empty + 1));
    done(1);
  }
  if (!sunday) return done(3);
  done(3); // до разбора: ИИ ненадёжен, а повторять его каждый час не нужно
  onReview_(owner, true);
}

/** Три дня подряд меньше 70% нормы. Пишем не чаще раза в неделю, без оценок: возможно, еду просто не записали. */
function lowText_(day) {
  const p = getJson_('PROFILE') || {};
  const last = prop_('LOW_DAY');
  if (!p.target || (last && dayNo_(day) - dayNo_(last) < 7)) return '';
  const all = rows_(book_());
  const days = [0, 1, 2].map(function (n) {
    const d = shiftDate_(day, -n);
    return all.filter(function (r) { return r.date === d; });
  });
  const types = function (list) { return MEALS.filter(function (t) { return list.some(function (r) { return r.type === t; }); }); };
  // Один приём пищи за день - скорее всего, день не дописан.
  if (!days.every(function (list) { return types(list).length >= 2 && total_(list).kcal < p.target * 0.7; })) return '';
  const dinner = days.map(function (list) { return types(list).indexOf('Ужин') >= 0; });
  if (day === day_(new Date(), 0) && !dinner[0] && (dinner[1] || dinner[2])) return ''; // сегодня ещё не ужинали
  return 'Третий день подряд в записях заметно меньше нормы. Если что-то не записали, можно дописать.\n' +
    'Если правда едите мало, постарайтесь поесть ближе к норме, навёрстывать не нужно.';
}

/** Последние 7 дней рядом с предыдущими 7. Меньше 3 дней с записями - сравнивать нечего. */
function weekDiff_() {
  const today = day_(new Date(), 0);
  const mid = shiftDate_(today, -7);
  const start = shiftDate_(today, -14);
  const avg = function (from, to) {
    const list = rows_(book_()).filter(function (r) { return r.date >= from && r.date < to; });
    const n = Object.keys(list.reduce(function (o, r) { o[r.date] = 1; return o; }, {})).length;
    const s = total_(list);
    return n < 3 ? null : { n: n, kcal: s.kcal / n, p: s.p / n };
  };
  const now = avg(mid, today);
  const was = avg(start, mid);
  const lines = [];
  const line = function (name, k, unit, same) {
    const diff = Math.round(now[k]) - Math.round(was[k]);
    lines.push(name + ': ' + (Math.abs(diff) < same ? 'почти столько же' : 'на ' + fmt_(Math.abs(diff)) + unit + (diff > 0 ? ' больше' : ' меньше')) + ' (было ' + fmt_(was[k]) + ')');
  };
  if (now && was) {
    line('Калории', 'kcal', '', 50);
    line('Белки', 'p', ' г', 5);
    if (now.n < 7 || was.n < 7) lines.push('Записано дней: ' + now.n + ', до этого ' + was.n);
  }
  // Вес скачет на 1-2 кг из-за воды, поэтому сравниваем средние, а не отдельные взвешивания.
  const v = dayValues_(WEIGHT_SHEET);
  const mean = function (from, to) { return mean_(Object.keys(v).filter(function (d) { return d > from && d <= to; }).map(function (d) { return v[d]; }), 1); };
  const kg = mean(mid, today);
  const old = mean(start, mid);
  if (kg !== '' && old !== '') {
    const diff = r1_(Math.abs(kg - old));
    lines.push('Вес в среднем: ' + kg_(kg) + (diff ? ', ' + (kg > old ? '+' : '-') + kg_(diff) : ', без изменений'));
  }
  return lines.length ? b_('К предыдущим 7 дням') + '\n' + lines.join('\n') : '';
}

/** Коротко о неделе для воскресных итогов. Дни те же, что в /week: последние 7 без сегодняшнего. */
function weekLine_() {
  const today = day_(new Date(), 0);
  const list = rows_(book_()).filter(function (r) { return r.date >= shiftDate_(today, -7) && r.date < today; });
  const n = Object.keys(list.reduce(function (o, r) { o[r.date] = 1; return o; }, {})).length;
  if (!n) return '';
  const s = total_(list);
  const p = getJson_('PROFILE') || {};
  const c = checkNorm_();
  const diff = weekDiff_();
  return b_('Неделя:') + ' в среднем ' + fmt_(s.kcal / n) + ' ккал' + (p.target ? ' при норме ' + fmt_(p.target) : '') +
    '\nБелки ' + Math.round(s.p / n) + ' г' + (p.macros ? ' при норме ' + p.macros.p + ' г' : '') + ' · записано дней: ' + n + ' из 7' +
    (diff ? '\n' + diff : '') +
    '\nПо дням: /week' +
    // Предлагаем, только если норма заметно изменится: иначе это повторялось бы каждую неделю.
    (c.keep && Math.abs(c.norm.target - (p.target || 0)) >= 100 ? '\nПо вашему весу норму стоит уточнить: /check' : '');
}

/** short - не спрашивать о пропущенных приёмах пищи: об этом скажет другая строка. */
function dayReport_(day, short) {
  const past = day < day_(new Date(), 0);
  const all = rows_(book_());
  const list = all.filter(function (r) { return r.date === day; });
  const title = b_('Итоги дня, ' + weekday_(day) + ' ' + short_(day));
  const word = past ? 'вчера ' : '';
  if (!list.length) return title + '\nЗаписей нет. Можно одной фразой: «' + word + 'на обед лагман, вечером чай с самсой».';
  const s = total_(list);
  const p = getJson_('PROFILE') || {};
  const m = p.macros;
  const of = function (name, k) { return name + ' ' + s[k] + (m ? '/' + m[k] : ''); };
  const has = function (rows, type) { return rows.some(function (r) { return r.type === type; }); };
  const lines = [title, b_(fmt_(s.kcal)) + (p.target ? ' из ' + fmt_(p.target) : '') + ' ккал', [of('Б', 'p'), of('Ж', 'f'), of('У', 'c')].join(' · ')];
  // Спрашиваем только о приёмах пищи, которые человек обычно записывает: кто не завтракает, того не дёргаем.
  const before = {};
  all.forEach(function (r) { if (r.date < day && r.date >= shiftDate_(day, -14)) (before[r.date] = before[r.date] || []).push(r); });
  const days = Object.keys(before);
  const now = Utilities.formatDate(new Date(), TIME_ZONE, 'HH:mm');
  const missed = ['Завтрак', 'Обед', 'Ужин'].filter(function (t) {
    if (has(list, t) || (!past && MEAL_TIMES[t] > now)) return false;
    return days.length < 3 ? t !== 'Завтрак' : days.filter(function (d) { return has(before[d], t); }).length * 2 >= days.length;
  });
  // Только при заметном превышении: каждый день фразу перестали бы замечать, а недоедание поощрять нельзя.
  if (p.target && s.kcal >= p.target * 1.1 && !noAdvice_(p)) {
    const week = days.filter(function (d) { return d >= shiftDate_(day, -7); });
    const avg = week.reduce(function (n, d) { return n + total_(before[d]).kcal; }, 0) / week.length;
    const sunday = new Date(day + 'T00:00:00Z').getUTCDay() === 0; // в воскресенье среднее и так ниже
    if (week.length < 3 || avg < p.target * 1.1) {
      lines.push('Один день мало что меняет, важнее среднее за неделю' + (week.length < 3 || sunday ? '.' : ': сейчас ' + fmt_(avg) + ' ккал.'));
    } else if (!sunday) { // успокаивать тут было бы неправдой: просто показываем цифру
      lines.push('В среднем за неделю ' + fmt_(avg) + ' ккал при норме ' + fmt_(p.target) + '.');
    }
  }
  if (missed.length && !short) {
    lines.push('Нет в записях: ' + missed.join(', ').toLowerCase() + '. Если забыли, напишите, например: «' + word + 'на ' + missed[missed.length - 1].toLowerCase() + ' плов 300 г»');
  }
  return lines.join('\n');
}

/** col: 2 - вес, 3 - талия. Пустые ячейки пропускаются. */
function dayValues_(name, col, ss) {
  const sh = ss ? ss.getSheetByName(name) : sheet_(name);
  const last = sh ? sh.getLastRow() : 0;
  const c = col || 2;
  const out = {};
  if (last > 1) {
    sh.getRange(2, 1, last - 1, c).getValues().forEach(function (r) {
      const d = cell_(r[0], 'yyyy-MM-dd');
      const n = num_(r[c - 1]);
      if (d && n >= 0) out[d] = n;
    });
  }
  return out;
}

function putDay_(name, date, value, col) {
  const sh = sheet_(name);
  const last = sh.getLastRow();
  let row = last + 1;
  if (last > 1) {
    sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r, i) {
      if (cell_(r[0], 'yyyy-MM-dd') === date) row = i + 2;
    });
  }
  if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 1);
  sh.getRange(row, 1, 1, 1).setNumberFormat('@').setValues([[date]]);
  sh.getRange(row, col || 2, 1, 1).setValues([[value]]);
  RUN.dirty = true;
}

/* ===== Еда ===== */

function onFood_(chatId, msg, text, album) {
  const cache = CacheService.getScriptCache();
  const about = text && repliedKey_(msg);
  if (about && about[0] === 'rl') return rewriteRecipe_(chatId, { act: 'a', key: 'R' + about[1] }, text);
  const waiting = cache.get('when');
  if (waiting) { // ждём время для черновика
    cache.remove('when');
    const when = text ? parseWhen_(text) : undefined;
    if (when !== undefined && logDraft_(chatId, waiting, when)) return;
    const d = draft_(waiting); // «250 г» в ответ на черновик - это вес
    if (d && d.items.length === 1 && /^\d{1,4}\s*(г|гр|грамм|граммов)?\.?$/i.test(text)) {
      return saveEdit_(chatId, { act: 'w', key: d.id + ':0:' + mark_(d.items[0].name) }, text);
    }
  }
  if (text && !msg.reply_to_message) {
    const again = text.toLowerCase().match(/^(?:вс[её] |то же,? |повтори,? )?(?:что и |как )?(вчера|позавчера)(?: (?:на |в )?(завтрак|обед|ужин|перекус))?[.!]?$/);
    if (again && !/^(вчера|позавчера)/i.test(text)) return repeatDay_(chatId, again[1] === 'вчера' ? 1 : 2, mealName_(again[2]));
    const timed = text.match(/^(.+?)[\s,]+((?:(?:позавчера|вчера|сегодня|\d{1,2}\.\d{1,2})\s+)?(?:в\s+)?\d{1,2}:\d{2}|сейчас)$/i);
    const when = timed ? parseWhen_(timed[2]) : null;
    const fav = when === undefined ? null : matchFav_(timed ? timed[1] : text);
    if (fav && !timed) return newDraft_(chatId, fav, 'избранное');
    if (fav) {
      const d = { id: 'b' + randomCode_().slice(0, 10), draft: true, at: Date.now(), source: 'избранное', items: [scale_(fav, fav.grams || 1)] };
      if (!fav.grams) d.items = [{ name: fav.name, grams: 0, kcal: fav.kcal, p: fav.p, f: fav.f, c: fav.c }];
      saveDraft_(d);
      return logDraft_(chatId, d.id, when);
    }
  }
  // Явный вопрос или ответ на реплику из разговора сразу идёт в обсуждение.
  if (text && !repliedMealId_(msg) && (/\?\s*$/.test(text) || isChatReply_(msg))) return onChat_(chatId, text, []);
  const parts = [];
  let source = 'текст';
  const single = pickMedia_(msg);
  const files = album ? album.map(function (x) { return x.media; }) : single ? [single] : [];
  if (files.length) {
    source = files.length > 1 ? files[0].source + ' x' + files.length : files[0].source;
    const tooBig = files.length > 1 ? 'Файлы вместе слишком большие. Пришлите их меньшими частями.' : 'Файл слишком большой. Пришлите видео покороче или просто фото.';
    status_(chatId, 'Получил ' + countFiles_(files) + ', отправил в ИИ. Разбирает...');
    let bytes = files.reduce(function (n, x) { return n + x.size; }, 0);
    if (bytes > MAX_FILE_BYTES) return say_(chatId, tooBig);
    const blobs = download_(files.map(function (x) { return x.id; }));
    if (!blobs) return say_(chatId, 'Не смог скачать файл из Telegram. Ничего не записал, попробуйте ещё раз.');
    bytes = blobs.reduce(function (n, x) { return n + x.length; }, 0);
    if (bytes > MAX_FILE_BYTES) return say_(chatId, tooBig);
    blobs.forEach(function (blob, i) {
      parts.push({ inlineData: { mimeType: files[i].mime, data: Utilities.base64Encode(blob) } });
    });
  } else if (text) {
    status_(chatId, 'ИИ разбирает...');
  } else {
    return say_(chatId, HELP);
  }
  const words = album ? album.map(function (x) { return x.caption; }).filter(String).join('\n') : text || String(msg.caption || '').trim();
  if (files.length > 1) parts.push({ text: 'Файлов в альбоме: ' + files.length + '. Разбери каждый.' });
  if (words) parts.push({ text: words.slice(0, 2000) });

  // Ответ на конкретную запись бота правит её, иначе правится последняя.
  const replied = repliedMealId_(msg);
  // Фото без подписи - всегда новая еда, а не правка прошлой записи.
  const isNew = !replied && !words && files.length && !/голос|аудио/.test(source);
  // Фото вскоре после другого фото: возможно, это этикетка того же продукта.
  const prevId = !replied && isPhoto_(msg) ? cache.get('lastPhoto') : '';
  const again = album && msg.media_group_id ? 'a' + msg.media_group_id : ''; // этот же альбом, если его фото опоздало
  let prev = prevId && prevId !== again ? getMeal_(prevId) : null;
  const known = prev ? [prev] : isNew ? [] : replied ? [getMeal_(replied)].filter(Boolean) : recentMeals_();
  const r = askGemini_(parts, known, !!replied, !!prev);
  if (!r) return say_(chatId, failText_());
  // К фото верим только словам человека: сам ИИ иногда решает, что это «обед» или «съел».
  if (files.length && files.every(function (x) { return /^image/.test(x.mime); }) && !saysEaten_(words)) {
    Object.assign(r, { ate: false, time: '', meal: 'auto', days_ago: 0, move_date: '' });
  }
  const pointed = known[Math.round(num_(r.target)) - 1];
  // Не понял, какую правят, - значит последнюю. Но удалять наугад нельзя.
  let meal = pointed || (r.action === 'delete' && known.length > 1 ? null : known[known.length - 1]) || null;
  // Пока ИИ думал, запись могли подтвердить, исправить или удалить кнопкой: берём её нынешнюю.
  RUN.rows = null;
  RUN.props = null;
  if (prev) prev = getMeal_(prev.id);
  if (meal && (r.action === 'edit' || r.action === 'delete')) {
    meal = getMeal_(meal.id);
    if (!meal && prevId && !prev) r.action = 'add'; // прошлое фото убрали - это уже отдельная еда
    else if (!meal) return say_(chatId, 'Этой записи уже нет: её удалили, пока я разбирал сообщение.');
  }

  if (r.action === 'delete' && !meal) return say_(chatId, 'Не понял, какую запись удалить. Назовите её вместе со временем, например: «удали йогурт в 21:56».');
  if (r.action === 'delete' && meal.draft) {
    delProp_('D_' + meal.id);
    dropCards_(chatId, meal.id);
    return say_(chatId, skipped_(meal));
  }
  if (r.action === 'delete') {
    deleteMeal_(meal.id);
    dropCards_(chatId, meal.id);
    return say_(chatId, 'Удалил: ' + names_(meal) + '\n' + dayLine_(meal.date), [[undoKey_(meal)]]);
  }
  if (r.action === 'chat') {
    return onChat_(chatId, words || String(r.comment || '').trim(), parts.filter(function (x) { return x.inlineData; }));
  }
  // ИИ решил, что это тот же продукт, но в названиях нет ничего общего: не затираем прошлый.
  if (prev && r.action === 'edit' && !sameFood_(prev.items, cleanItems_(r.items))) r.action = 'add';
  // ИИ назвал новым то, что уже лежит рядом: второе фото того же блюда или «съел плов» сразу после фото плова.
  let twin = r.action !== 'add' || cache.get('addDay') ? null : prev && !words ? (coversAll_(prev.items, r.items) ? prev : null)
    : !isPhoto_(msg) ? known.filter(function (m) { return m.draft && m.source !== 'избранное' && draft_(m.id) && coversAll_(m.items, r.items); }).pop() : null;
  // Съели только часть того, что на фото: её записываем, а остальное ждёт в черновике.
  let part = null;
  if (twin && !prev && r.ate === true && cleanItems_(r.items).length < twin.items.length) {
    part = twin;
    twin = null;
  }
  if (twin) {
    r.action = 'edit';
    meal = twin;
  }
  const joined = !!prev && r.action === 'edit';
  if (r.action === 'recipe') {
    const list = cleanItems_(r.items, 20).filter(function (x) { return x.grams || x.kcal; });
    if (!list.length || !total_(list).kcal) return say_(chatId, 'Не смог посчитать рецепт. Перечислите продукты с весом и вес готового блюда.');
    const rec = saveRecipe_(cleanName_(r.recipe_name) || list[0].name, list, Math.round(num_(r.cooked_grams)) || 0);
    return showRecipe_(chatId, rec, (rec.replaced ? 'Рецепт с таким названием уже был, состав заменил.' : 'Рецепт сохранён.') + (r.comment ? ' ' + String(r.comment).slice(0, 300) : '') +
      '\nВ дневник пока не записал. Когда поедите, пришлите: «' + rec.name + ' 350».');
  }
  const labels = (Array.isArray(r.items) ? r.items : []).some(function (x) { return x.per100 && num_(x.per100.kcal) > 0; });
  const seen = r.action === 'edit' && meal && !labels ? keepExact_(cleanItems_(r.items), meal.items) : cleanItems_(r.items);
  const items = !twin ? seen : twin.items.map(function (x) { // чего на втором фото нет, то остаётся
    return seen.filter(function (y) { return favKey_(y.name) === favKey_(x.name); })[0] || x;
  });
  if (r.action === 'none' || !items.length) {
    return say_(chatId, String(r.comment || 'Не нашёл здесь еды. Напишите словами, что съели.').slice(0, 1000));
  }

  if (r.action === 'favorite') return sayFavs_(chatId, items, 'В дневник не записывал.');

  const when = new Date(msg.date * 1000);
  const edit = r.action === 'edit' && meal;
  const daysAgo = Math.min(31, Math.max(0, Math.round(num_(r.days_ago) || 0)));
  const said = /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time || '') ? r.time : '';
  // День: названный словами важнее выбранного кнопкой.
  const pickedDay = edit ? '' : takeDay_() || (part && part.day) || '';
  const fresh = !edit || (meal.draft && !meal.day); // ещё не записано, и день не выбран
  const newDate = moveDate_(r.move_date) || (!edit && !daysAgo ? pickedDay : '');
  const entry = {
    // Время в ID нужно на случай смены бота: у нового номера сообщений начинаются заново.
    id: edit ? meal.id : album && msg.media_group_id ? 'a' + msg.media_group_id : 'm' + msg.message_id + 't' + msg.date.toString(36),
    date: newDate || (edit && !meal.draft ? meal.date : day_(when, -daysAgo)),
    time: said || (edit && !meal.draft ? meal.time : Utilities.formatDate(when, TIME_ZONE, 'HH:mm')),
    source: edit ? meal.source : source,
    type: mealName_(r.meal) || (edit && !said ? meal.type : ''),
    items: items,
  };
  // Названное время ещё не наступило: «ужин» чуть раньше обычного - это сейчас, а утром - вчерашний.
  const sent = Utilities.formatDate(when, TIME_ZONE, 'HH:mm');
  if (fresh && said > sent && !daysAgo && !newDate) {
    const min = function (t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); };
    if (min(said) - min(sent) <= 180) {
      entry.type = entry.type || mealByTime_(said);
      entry.time = sent;
    } else {
      entry.date = day_(when, -1);
    }
  }
  // Опоздавшее фото альбома: альбом разобран заново целиком, старая версия заменяется.
  const save = [entry];
  const before = !edit && album ? findMeal_(entry.id) : null; // первую версию уже записали: время и день выбраны
  if (before) Object.assign(entry, { date: before.date, time: before.time, type: before.type });
  if (joined) cache.put('split' + meal.id, JSON.stringify({ old: prev.items, names: seen.map(function (x) { return x.name; }) }), 21600); // чтобы можно было разделить обратно
  const question = cleanQuestion_(r, seen); // номера блюд у ИИ свои, переводим в номера записи
  if (question) question.options.forEach(function (o) { o.index = items.indexOf(seen[o.index]); });
  const notes = warnings_(items, [basisText_(files, r.basis), r.comment].filter(Boolean).join('\n'));
  // Время не названо и не сказано, что съедено: показываем черновик, а решает человек.
  if (isPhoto_(msg)) cache.put('lastPhoto', entry.id, 180);
  const sure = r.ate === true || said || mealName_(r.meal) || daysAgo > 0 || moveDate_(r.move_date);
  if (edit ? meal.draft : !sure && !before) {
    const d = { id: entry.id, draft: true, at: Date.now(), source: entry.source, items: items, day: edit ? meal.day || '' : pickedDay };
    saveDraft_(d);
    if (!(edit && sure)) {
      return draftCard_(chatId, d, joined ? 'Уточнил прошлый продукт' : edit ? 'Исправил:' : '', notes, question, null, edit ? '' : hint_(entry, !words));
    }
    return logDraft_(chatId, d.id, { date: entry.date, day: !!(newDate || daysAgo) || fresh, time: entry.time }, null, entry.type);
  }
  // Перенести просят только часть блюд: остальные остаются на своём времени.
  if (edit && (entry.date !== meal.date || entry.time !== meal.time || (entry.type && entry.type !== meal.type))) {
    const nums = (Array.isArray(r.move_items) ? r.move_items : []).map(function (x) { return Math.round(num_(x)) - 1; });
    const moved = items.filter(function (x, i) { return nums.indexOf(i) >= 0; });
    if (moved.length && moved.length < items.length) {
      save.push({ id: meal.id, date: meal.date, time: meal.time, source: meal.source, type: meal.type,
        items: items.filter(function (x, i) { return nums.indexOf(i) < 0; }) });
      entry.id = 'b' + randomCode_().slice(0, 10);
      entry.items = moved;
    }
  }
  // Сначала пишем новое, потом убираем старое: при сбое запись не пропадёт.
  locked_(function () {
    const old = edit || album ? rows_(book_()).filter(function (x) { return x.id === (edit ? meal.id : entry.id); }) : [];
    save.reverse().forEach(addRows_);
    const sh = book_().getSheetByName(LOG_SHEET);
    old.reverse().forEach(function (x) { deleteRow_(sh, x.row); });
    if (draft_(entry.id)) delProp_('D_' + entry.id); // записано - черновик больше не нужен
    RUN.rows = null;
  });

  if (edit && entry.id !== meal.id) dropCards_(chatId, meal.id); // перенесли часть блюд: прежняя карточка устарела
  sayMeal_(chatId, entry, joined ? 'Уточнил прошлый продукт' : edit ? 'Исправил:' : before ? 'Дополнил:' : 'Записал:', notes, entry.items === items ? question : null, null, edit ? '' : hint_(entry, !words));
  if (part) {
    const eaten = items.map(function (x) { return favKey_(x.name); });
    const rest = changeMeal_(part.id, function (m) { m.items = m.items.filter(function (x) { return eaten.indexOf(favKey_(x.name)) < 0; }); });
    if (rest && rest.items.length) draftCard_(chatId, rest, 'Осталось с того же фото');
  }
}

/** Человек сам сказал, что съел, попросил записать или назвал время. «Лук не ел» не считается. */
function saysEaten_(words) {
  const t = ' ' + String(words || '').toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9.:]+/g, ' ') + ' ';
  const rest = t.replace(/ не (?:до|съ|по)?(?:ел|ела|ели|ем|кушал|кушала|кушаю)[ .:]/g, ' ').replace(/ не (?:до|вы|по)?пил[аи]?[ .:]/g, ' ');
  return / (?:(?:съ|по|до)?(?:ел|ела|ели)|ем|(?:вы|по|до)?пил[аи]?|пью|(?:с|по)?куша(?:л|ла|ли|ю)|(?:по)?(?:завтракал|обедал|ужинал)[аи]?|перекусил[аи]?|запиши|записать|запишите|добавь|внеси)[ .:]/.test(rest) ||
    / (?:завтрак|обед|ужин|перекус|утром|днем|вечером|ночью|сегодня|вчера|позавчера|сейчас|понедельник|вторник|сред[ау]|четверг|пятниц[ау]|суббот[ау]|воскресенье)[а-я]?[ .:]/.test(rest) ||
    / \d{1,2} (?:час(?:а|ов)?|утра|дня|вечера|ночи)[ .]/.test(rest) || / в \d{1,2}[ .]+$/.test(rest) ||
    / \d{1,2}:\d{2}[ .]/.test(rest) || / \d{1,2}\.(?:0[1-9]|1[0-2])[ .]/.test(rest);
}

/** Все названия из ответа ИИ уже есть среди этих блюд. */
function coversAll_(items, fresh) {
  const names = items.map(function (x) { return favKey_(x.name); });
  const list = cleanItems_(fresh);
  const keys = list.map(function (x) { return favKey_(x.name); });
  // Два одинаковых чая - это не один и тот же чай.
  return keys.length > 0 && keys.every(function (k, i) { return names.indexOf(k) >= 0 && keys.indexOf(k) === i; });
}

/** «3 фото», «2 фото и 1 видео», «голосовое». */
function countFiles_(files) {
  const n = {};
  files.forEach(function (x) { n[x.source] = (n[x.source] || 0) + 1; });
  return Object.keys(n).map(function (k) { return k === 'голос' ? 'голосовое' : n[k] + ' ' + k; }).join(' и ');
}

/** Сколько снимков разобрано и откуда взяты цифры. */
function basisText_(files, basis) {
  if (!files.some(function (x) { return x.source !== 'голос' && x.source !== 'аудио'; })) return '';
  const from = { label: 'КБЖУ с этикетки', mixed: 'часть КБЖУ с этикетки, остальное - оценка на глаз', estimate: 'этикетку не увидел, оценка на глаз' }[basis];
  return 'Разобрал ' + countFiles_(files) + (from ? ': ' + from : '');
}

/** Комментарий ИИ плюс то, что стоит перепроверить. */
function warnings_(items, comment) {
  const lines = comment ? [String(comment).slice(0, 400)] : [];
  const odd = items.filter(function (i) {
    if (i.grams && i.kcal / i.grams > 9.5) return true; // калорийнее чистого жира не бывает
    if (i.kcal < 50 || /(^|[^а-яё])(пив|вин(о|а|ом)(?![а-яё])|водк|коньяк|виски|шампан|коктейл|ликёр|алког)/i.test(i.name)) return false;
    const k = (4 * i.p + 9 * i.f + 4 * i.c) / i.kcal;
    return k < 0.7 || k > 1.35;
  });
  if (odd.length) lines.push('⚠️ Проверьте: калории и БЖУ не сходятся (' + names_({ items: odd }).slice(0, 150) + ').');
  if (/lite/.test(RUN.model)) lines.push('⚠️ Ответила запасная модель, она ошибается чаще.');
  return lines.join('\n');
}

/** Варианты ответа Gemini считает сразу, поэтому нажатие не тратит лимит. */
function cleanQuestion_(r, items) {
  const options = (Array.isArray(r.options) ? r.options : []).slice(0, 4).map(function (o) {
    const index = items.length === 1 ? 0 : Math.round(num_(o.item));
    const item = cleanItems_([o])[0];
    return { label: String(o.label || '').slice(0, 30), index: index, item: item };
  }).filter(function (o) { return o.label && items[o.index] && o.item.kcal > 0; });
  return r.question && options.length > 1 ? { text: String(r.question).slice(0, 200), options: options } : null;
}

/** messageId - поправить старое сообщение вместо отправки нового. */
function sayMeal_(chatId, entry, title, comment, question, messageId, hint) {
  const items = entry.items;
  // Приём пищи и время берём из самой записи: так видно, что сохранилось на деле.
  const today = day_(new Date(), 0);
  const day = entry.date === today ? '' : entry.date === shiftDate_(today, -1) ? ', вчера' : ', ' + short_(entry.date);
  const type = entry.type || mealByTime_(entry.time);
  const lines = [b_(title.replace(/:$/, '')) + ' · ' + ICONS[type] + ' ' + type + day + ', ' + entry.time];
  itemLines_(items).forEach(function (x) { lines.push(x); });
  if (comment) lines.push('', comment);
  lines.push('', dayLine_(entry.date));
  // «Удалить» должна быть первой: по ней бот узнаёт запись, на которую вы отвечаете.
  const keys = [{ text: 'Удалить', callback_data: 'del:' + entry.id }, { text: '✏️ Изменить', callback_data: 'el:' + entry.id }];
  // Один продукт - вводим вес, несколько - меняем порцию целиком.
  const rows = [keys, items.length > 1 ? portionKeys_(entry.id) : [{ text: '⚖️ Другой вес', callback_data: 'ew:' + entry.id + ':0:' + mark_(items[0].name) }]];
  const star = entry.source === 'избранное' ? null : favButton_(entry.id, items);
  if (star) rows.push([star]);
  if (entry.back === 'drafts') draftsKey_().forEach(function (row) { rows.push(row); });
  splitKey_(entry.id, title, rows);
  askMore_(entry.id, question, lines, rows);
  if (hint) lines.push('', hint);
  return card_(chatId, entry.id, lines.join('\n'), rows, messageId);
}

/** Записи за последнюю неделю плюс самая последняя. Последняя добавленная - в конце. */
function recentMeals_() {
  const from = day_(new Date(), -7);
  const ids = [];
  const all = rows_(book_()).filter(function (x) { return x.id; });
  const last = all.length ? all[all.length - 1].id : '';
  all.forEach(function (x) {
    if ((x.date >= from || x.id === last) && ids.indexOf(x.id) < 0) ids.push(x.id);
  });
  // Свежие неподтверждённые черновики - в конце: правят обычно их.
  return ids.sort(function (a, b) { return a === last ? 1 : b === last ? -1 : 0; }).slice(-45).map(findMeal_).concat(drafts_().filter(function (d) { return !d.faved && Date.now() - d.at < 3600000; }).slice(-5));
}

/** Дата переноса: не в будущем и не старше месяца, иначе пусто. */
function moveDate_(v) {
  const d = String(v || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= day_(new Date(), 0) && d >= day_(new Date(), -31) ? d : '';
}

function pickMedia_(m) {
  const f = function (o, mime, source) { return { id: o.file_id, size: o.file_size || 0, mime: mime, source: source }; };
  if (m.photo && m.photo.length) return f(m.photo[m.photo.length - 1], 'image/jpeg', 'фото');
  if (m.voice) return f(m.voice, 'audio/ogg', 'голос');
  if (m.audio) return f(m.audio, m.audio.mime_type || 'audio/mpeg', 'аудио');
  if (m.video) return f(m.video, m.video.mime_type || 'video/mp4', 'видео');
  if (m.video_note) return f(m.video_note, 'video/mp4', 'видео');
  if (m.document && /^(image|audio|video)\//.test(m.document.mime_type || '')) return f(m.document, m.document.mime_type, 'файл');
  return null;
}

/** Первая кнопка сообщения, на которое ответили: по ней видно, о чём речь. */
function repliedKey_(msg) {
  const k = msg.reply_to_message && msg.reply_to_message.reply_markup && msg.reply_to_message.reply_markup.inline_keyboard;
  return String((k && k[0] && k[0][0] && k[0][0].callback_data) || '').split(':');
}

function repliedMealId_(msg) {
  const d = repliedKey_(msg);
  return d[0] === 'del' || (d[0] === 'en' && !/^[FR]/.test(d[1])) ? d[1] : d[0] === 'd' ? d[2] : d[0] === 'dl' ? d[3] : null;
}

/* Состав блюда: x.parts - продукты с весом и КБЖУ. Итог блюда всегда равен их сумме. */

function sumParts_(x) {
  const sum = function (k) { return r1_(x.parts.reduce(function (n, v) { return n + v[k]; }, 0)); };
  Object.assign(x, { grams: Math.round(sum('grams')), kcal: sum('kcal'), p: sum('p'), f: sum('f'), c: sum('c') });
  if (x.per) {
    delete x.per;
    x.per = per100_(x);
  }
  if (x.parts.length < 2) delete x.parts;
  return x;
}

/** Продуктов больше max: самые некалорийные складываем в одну видимую строку, ничего не теряя. */
function mergeSmall_(parts, max) {
  if (parts.length <= max) return parts;
  const small = parts.slice().sort(function (a, b) { return a.kcal - b.kcal; }).slice(0, parts.length - max + 1);
  const rest = parts.filter(function (v) { return small.indexOf(v) >= 0; });
  const sum = function (k) { return r1_(rest.reduce(function (n, v) { return n + v[k]; }, 0)); };
  return parts.filter(function (v) { return small.indexOf(v) < 0; }).concat([{
    name: cut_('Остальное: ' + rest.map(function (v) { return v.name.toLowerCase(); }).join(', '), 80),
    grams: sum('grams'), kcal: sum('kcal'), p: sum('p'), f: sum('f'), c: sum('c') }]);
}

/** Состав от ИИ подгоняем под общий вес и калории блюда. Сильно не сходится - не показываем. */
function addParts_(x, list) {
  const parts = mergeSmall_(cleanItems_(list, 1).filter(function (v) { return v.grams || v.kcal; }).map(function (v) {
    return Object.assign(v, { name: cut_(v.name, 40), grams: v.grams || 1 }); // «масло, 0 г» с калориями тоже считается
  }), 10);
  const kcal = parts.reduce(function (n, v) { return n + v.kcal; }, 0);
  const ok = function (k) { return k > 0.75 && k < 1.34; };
  const kg = x.grams / rawGrams_(parts);
  const kk = x.kcal / kcal;
  if (parts.length < 2 || !ok(kg) || !ok(kk)) return x;
  x.parts = parts.map(function (v) {
    return { name: v.name, grams: Math.max(1, Math.round(v.grams * kg)), kcal: r1_(v.kcal * kk), p: r1_(v.p * kk), f: r1_(v.f * kk), c: r1_(v.c * kk) };
  });
  const big = x.parts.reduce(function (a, b) { return b.grams > a.grams ? b : a; });
  big.grams += x.grams - rawGrams_(x.parts); // хвост от округления, чтобы вес блюда не сдвинулся
  return sumParts_(x);
}

/** В таблице состав лежит одной ячейкой. */
function partsText_(x) {
  return x.parts ? JSON.stringify(x.parts.map(function (v) { return [v.name, v.grams, v.kcal, v.p, v.f, v.c]; })) : '';
}

/** Вес или калории блюда поправили в таблице руками - прежний состав уже неверен. */
function readParts_(cell, x) {
  if (!cell || String(cell).charAt(0) !== '[') return undefined;
  try {
    const parts = JSON.parse(cell).map(function (v) { return { name: String(v[0]), grams: num_(v[1]) || 0, kcal: num_(v[2]) || 0, p: num_(v[3]) || 0, f: num_(v[4]) || 0, c: num_(v[5]) || 0 }; });
    const near = function (a, b) { return Math.abs(a - b) <= Math.max(6, b * 0.03); };
    const kcal = parts.reduce(function (n, v) { return n + v.kcal; }, 0);
    return parts.length > 1 && near(rawGrams_(parts), x.grams) && near(kcal, x.kcal) ? parts : undefined;
  } catch (err) {
    return undefined;
  }
}

function partIndex_(x, j, mark) {
  const parts = (x && x.parts) || [];
  if (parts[j] && mark_(parts[j].name) === mark) return j;
  return parts.findIndex(function (v) { return mark_(v.name) === mark; });
}

/** Нажали на продукт в составе блюда: спрашиваем верный вес. */
function askPart_(chatId, a) {
  const key = a.slice(1, 4).join(':');
  const meal = getMeal_(a[1]);
  const x = meal && meal.items[itemIndex_(meal, key)];
  const v = x && x.parts && x.parts[Number(a[4])];
  if (!v) return say_(chatId, 'Состав уже изменился. Откройте запись заново: /edit');
  const asked = say_(chatId, v.name + ': сейчас ' + v.grams + ' г, ' + fmt_(v.kcal) + ' ккал. Напишите верный вес в граммах. Остальное в блюде не изменится.',
    [[{ text: '🗑 Убрать из блюда', callback_data: 'pd' }, CANCEL[0][0]]]);
  const cache = CacheService.getScriptCache();
  cache.put('edit', JSON.stringify({ act: 'p', key: key, part: Number(a[4]), mark: mark_(v.name), ask: (asked || {}).message_id }), 900);
  cache.remove('askWeight');
}

/** «Убрать из блюда» под вопросом о весе. */
function dropPart_(chatId, messageId) {
  const cache = CacheService.getScriptCache();
  const e = JSON.parse(cache.get('edit') || 'null');
  drop_(chatId, messageId);
  if (!e || e.act !== 'p' || e.ask !== messageId) return say_(chatId, 'Этот вопрос устарел. Откройте запись заново: /edit');
  cache.remove('edit');
  return changePart_(chatId, e, null);
}

/** grams пустой - продукт убираем. */
function changePart_(chatId, e, grams) {
  let i = -1;
  let j = -1;
  const meal = changeMeal_(e.key.split(':')[0], function (m) {
    i = itemIndex_(m, e.key);
    const x = m.items[i];
    j = partIndex_(x, e.part, e.mark);
    if (j < 0) return;
    if (grams) x.parts[j] = scale_(x.parts[j], grams);
    else x.parts.splice(j, 1);
    sumParts_(x);
  });
  if (!meal || j < 0) say_(chatId, 'Состав уже изменился. Откройте запись заново: /edit');
  else if (meal.draft) draftCard_(chatId, meal, 'Исправил:');
  else itemCard_(chatId, meal, i, 'Исправил:');
  return true;
}

function cleanItems_(items, k) {
  const n = function (v, max) { return Math.min(max * (k || 1), Math.max(0, r1_(num_(v) || 0))); };
  return (Array.isArray(items) ? items : []).slice(0, k ? 40 : 20).map(function (i) {
    const name = cleanName_(i.name) || 'Блюдо';
    const grams = Math.round(n(i.grams, 5000));
    const label = i.per100;
    const pack = k ? 0 : Math.round(n(i.pack_grams, 5000));
    if (!k && grams && label && num_(label.kcal) > 0) { // цифры с этикетки: умножает код, а не ИИ
      const per = { kcal: n(label.kcal, 950), p: n(label.protein, 100), f: n(label.fat, 100), c: n(label.carbs, 100) };
      return scale_(Object.assign({ name: name, grams: 100, per: per, pack: pack }, per), grams);
    }
    const x = { name: name, grams: grams, kcal: n(i.kcal, 10000), p: n(i.protein, 1000), f: n(i.fat, 1000), c: n(i.carbs, 2000) };
    if (pack && grams) Object.assign(x, { pack: pack, per: per100_(x) });
    // Черновик хранится в свойствах скрипта, места там мало: у длинных списков состав не держим.
    return !k && grams && Array.isArray(i.parts) && items.length <= 5 ? addParts_(x, i.parts) : x;
  });
}

/** Убирает вес в конце: «Творог 400 г» мешает потом писать «творог 250». */
function cleanName_(v) {
  return String(v || '').replace(/^[\s=+\-@]+/, '').replace(/[\s,(]*(?:упаковка\s*)?\d+(?:[.,]\d+)?\s*(?:г|гр|грамм|мл|кг|л)\.?\)?\s*$/i, '').slice(0, 100).trim();
}

/** Название для сравнения: без кавычек, веса и регистра. */
function favKey_(v) { return key_(cleanName_(String(v).replace(/[«»“”„"']/g, ''))); }

/** Есть ли в названиях хотя бы одно общее слово (сравниваем первые 4 буквы). */
function sameFood_(a, b) {
  const words = function (list) {
    return favKey_(list.map(function (x) { return x.name; }).join(' ')).split(/[^a-zа-я]+/).filter(function (w) { return w.length > 3; }).map(function (w) { return w.slice(0, 4); });
  };
  const known = words(a);
  return words(b).some(function (w) { return known.indexOf(w) >= 0; });
}

/** Если в правке сменился только вес, считаем от прежних цифр точно, без ИИ. */
function keepExact_(items, old) {
  return items.map(function (x) {
    const was = old.filter(function (o) { return key_(o.name) === key_(x.name) && o.grams && o.kcal; })[0];
    if (!was || !x.grams) return x;
    if (x.parts && was.parts) return sumParts_(Object.assign(x, { parts: keepExact_(x.parts, was.parts) })); // сравниваем по продуктам
    if (x.parts && !was.parts) return x; // попросили расписать состав старой записи
    const exact = scale_(was, x.grams);
    const near = function (a, b) { return Math.abs(a - b) <= Math.max(1.5, b * 0.05); };
    return near(x.kcal, exact.kcal) && near(x.p, exact.p) && near(x.f, exact.f) && near(x.c, exact.c) ? exact : x;
  });
}

/* ===== Как пользоваться ===== */

const TIPS = {
  start: ['С чего начать', [
    'Первую неделю просто записывайте всё, что едите, и ничего не меняйте. Так вы увидите свою обычную картину.',
    '',
    'Присылайте еду сразу: фото, голос или текст. Вечером по памяти легко забыть перекусы.',
    '',
    'Пропустили день - не страшно. Продолжайте со следующего приёма пищи, важнее среднее за неделю.',
  ]],
  exact: ['Точность', [
    'Главная ошибка по фото - вес и масло. Подпишите: «курица 200 г, жарил на ложке масла».',
    '',
    'Столовая ложка масла - около 120 ккал, на фото её не видно.',
    '',
    'Взвешивайте калорийное: крупы, мясо, орехи, сыр, сладкое. Огурцы и зелень можно на глаз.',
    '',
    'У продуктов в упаковке снимайте лицевую сторону и таблицу КБЖУ и шлите оба фото одним сообщением или сразу друг за другом. Напитки с сахаром и молоком тоже считаются.',
  ]],
  fast: ['Быстрее', [
    'Всё, что едите часто, добавьте в избранное кнопкой под записью. Потом хватит «творог 150» или /fav.',
    '',
    'Едите то же, что вчера? Кнопка «Как вчера». А если ели раньше: «Сегодня», стрелкой на нужный день, «Продукты», продукт, «Записать ещё раз».',
    '',
    'Готовите сразу много? Один раз посчитайте через /recipe, потом пишите только вес порции. Состав можно посмотреть и поменять там же.',
    '',
    'Другая порция? Кнопка «Другой вес» или просто «250 г» в ответ на черновик.',
  ]],
  goal: ['Похудеть и мышцы', [
    'Смотрите на две цифры: калории и белок. Жиры и углеводы - примерно.',
    '',
    'Белок в 100 г: куриная грудка около 30 г, говядина 26, рыба 20, творог 17, греческий йогурт 7-10. В одном яйце около 6 г.',
    '',
    'Белок проще набрать, если он есть в каждом приёме пищи.',
    '',
    'Мышцы растут от силовых 2-4 раза в неделю с постепенным ростом нагрузки. Одного белка мало. Сон 7-9 часов тоже важен.',
  ]],
  body: ['Вес и талия', [
    'Взвешивайтесь 2-3 раза в неделю утром, до еды. Скачки на 1-2 кг за несколько дней - обычно вода.',
    '',
    'Талию меряйте раз в 1-2 недели на уровне пупка: /waist 85. Если вес стоит, а талия уменьшается, всё идёт хорошо.',
    '',
    'Недели через 3-4 запустите /check: бот сверит норму с вашим реальным весом.',
  ]],
  sheet: ['Таблица', [
    'Начните с листа «Обзор»: сегодня, средние, вес и графики. «Недели» показывают, куда всё движется.',
    '',
    'Руками можно править «Дневник», «Избранное» и «Вес». Остальное бот считает сам.',
    '',
    'В «Избранное» удобно вписать свои продукты с упаковки. Строки «Дневника» не сортируйте.',
  ]],
};

function showTips_(chatId, topic, messageId) {
  const careful = noAdvice_(getJson_('PROFILE') || {});
  const keys = Object.keys(TIPS).filter(function (k) { return !careful || (k !== 'goal' && k !== 'body'); });
  const tip = keys.indexOf(topic) >= 0 ? TIPS[topic] : null;
  const rows = [];
  keys.forEach(function (k, i) {
    if (i % 2 === 0) rows.push([]);
    rows[rows.length - 1].push({ text: (k === topic ? '• ' : '') + TIPS[k][0], callback_data: 'h:' + k });
  });
  rows.push([open_('← Помощь', 'help')]);
  const text = tip ? b_(tip[0]) + '\n\n' + tip[1].join('\n') : 'Как пользоваться ботом. Выберите тему:';
  if (!messageId) return say_(chatId, text, rows);
  tg_('editMessageText', { chat_id: chatId, message_id: messageId, text: text, reply_markup: { inline_keyboard: rows } });
}

/** Подсказка к месту: каждая один раз и не чаще одной в день. */
function hint_(entry, noWords) {
  const t = getJson_('HINTS') || { seen: {} };
  const today = day_(new Date(), 0);
  if (t.day === today) return '';
  const all = rows_(book_());
  const count = function (k) {
    const u = {};
    all.forEach(function (x) { u[x[k]] = 1; });
    return Object.keys(u).length;
  };
  const careful = noAdvice_(getJson_('PROFILE') || {});
  const found = [
    ['edit', true, 'если ошибся, просто напишите, что не так: «там было 250 г» или «я ел это в 10 утра».'],
    ['weight', noWords && /фото/.test(entry.source), 'подпишите к фото вес, хотя бы примерно, и оценка станет намного точнее.'],
    ['fav', count('id') >= 6 && !favs_().length, 'то, что едите часто, добавьте кнопкой «В избранное». Потом хватит написать «творог 150».'],
    ['ask', count('date') >= 4, 'меня можно спрашивать о вашем питании, например: «на чём я перебираю калории?»'],
    ['body', !careful && count('date') >= 7 && Object.keys(dayValues_(WEIGHT_SHEET)).length < 3, 'взвешивайтесь 2-3 раза в неделю (кнопка «Вес»), и через месяц /check уточнит норму под вас.'],
  ].filter(function (x) { return x[1] && !t.seen[x[0]]; })[0];
  if (!found) return '';
  t.seen[found[0]] = 1;
  t.day = today;
  setJson_('HINTS', t);
  return '💡 Подсказка: ' + found[2];
}

/* ===== Правка одного продукта кнопками, без ИИ ===== */

function bju_(x) {
  const t = function (n) { return String(n).replace('.', ','); };
  return 'Б ' + t(x.p) + ' · Ж ' + t(x.f) + ' · У ' + t(x.c);
}

/** Продукт в три короткие строки. */
function itemText_(x, time, short) {
  const line = function (y) { return fmt_(y.kcal) + ' ккал · ' + bju_(y); };
  const whole = x.pack && x.pack === x.grams;
  return b_(x.name) + '\n' + (time ? time + ' · ' : '') + fmt_(x.grams) + ' г' + (whole ? ' (вся упаковка)' : '') + ' · ' + fmt_(x.kcal) + ' ккал\n' + bju_(x) +
    (x.per && x.grams !== 100 ? '\nНа 100 г: ' + line(x.per) : '') +
    (x.pack && !whole && x.grams ? '\nВся упаковка, ' + fmt_(x.pack) + ' г: ' + line(scale_(x.per ? Object.assign({ grams: 100 }, x.per) : x, x.pack)) : '') +
    (x.parts && !short ? '\n' + x.parts.map(function (v) { return '• ' + v.name + ': ' + fmt_(v.grams) + ' г, ' + fmt_(v.kcal) + ' ккал'; }).join('\n') : '');
}

/** Метка названия: чтобы старая кнопка не изменила другой продукт. */
function mark_(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 1679616;
  return h.toString(36);
}

/** Ключ продукта: «ID записи:номер:метка». */
function itemIndex_(meal, key) {
  const k = key.split(':');
  const same = function (i) { return meal && meal.items[i] && mark_(meal.items[i].name) === k[2]; };
  if (same(Number(k[1]))) return Number(k[1]);
  if (meal && meal.fav) return 0; // продукт в избранном один, старая кнопка после смены имени тоже верна
  return meal ? meal.items.findIndex(function (x, i) { return same(i); }) : -1;
}

/** ago - сколько дней назад. */
function showEdit_(chatId, ago, messageId) {
  const date = day_(new Date(), -ago);
  const index = {};
  const list = [];
  rows_(book_()).forEach(function (x) {
    if (!x.id) return;
    index[x.id] = index[x.id] === undefined ? 0 : index[x.id] + 1;
    if (x.date === date) list.push({ time: x.time, name: x.name, grams: x.grams, key: x.id + ':' + index[x.id] + ':' + mark_(x.name) });
  });
  list.sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; });
  const keys = list.slice(-40).map(function (x) {
    return [{ text: x.time + ' ' + x.name.slice(0, 35) + ', ' + x.grams + ' г', callback_data: 'ei:' + x.key }];
  });
  const go = function (n) { return { text: (n > ago ? '← ' : '') + weekday_(day_(new Date(), -n)) + ' ' + short_(day_(new Date(), -n)) + (n < ago ? ' →' : ''), callback_data: 'e:' + n + ':1' }; };
  keys.push(ago ? [go(ago + 1), go(ago - 1)] : [go(1)]);
  if (ago) keys.push([{ text: '➕ Добавить на этот день', callback_data: 'ad:' + date }]);
  keys.push([{ text: '← К итогам дня', callback_data: 'day:' + date }]);
  const name = ago === 0 ? 'Сегодня' : ago === 1 ? 'Вчера' : weekday_(date);
  const text = b_(name + ', ' + short_(date)) + '\n' + (list.length ? 'Нажмите на продукт, чтобы посмотреть КБЖУ на 100 г или исправить его.' : 'Записей нет.');
  if (messageId) return tg_('editMessageText', { chat_id: chatId, message_id: messageId, text: text, reply_markup: { inline_keyboard: keys } });
  say_(chatId, text, keys);
}

/** Один продукт - сразу карточка, несколько - выбор. */
function editMeal_(chatId, id, messageId) {
  const m = getMeal_(id);
  if (!m) return say_(chatId, 'Этой записи уже нет.');
  if (m.items.length === 1) return itemCard_(chatId, m, 0, '', messageId);
  const keys = m.items.map(function (x, i) {
    return [{ text: x.name.slice(0, 40) + ', ' + x.grams + ' г', callback_data: 'ei:' + id + ':' + i + ':' + mark_(x.name) }];
  }).concat([[{ text: '← Назад', callback_data: 'mv:' + id }]]);
  return card_(chatId, id, b_('Что изменить?') + (m.draft ? ' · Ещё не записано' : ''), keys, messageId, true);
}

function itemCard_(chatId, meal, i, title, messageId) {
  const x = meal.items[i];
  const key = meal.id + ':' + i + ':' + mark_(x.name);
  const b = function (text, act) { return { text: text, callback_data: 'e' + act + ':' + key }; };
  const today = day_(new Date(), 0);
  const logged = !meal.draft && !meal.fav && !meal.recipe;
  const day = !logged || meal.date === today ? '' : meal.date === shiftDate_(today, -1) ? ', вчера' : ', ' + short_(meal.date);
  const place = meal.recipe ? '📖 ' + meal.name : meal.fav ? '⭐ Избранное' : meal.draft ? 'Ещё не записано' : (meal.type || mealByTime_(meal.time)) + day + ', ' + meal.time;
  // У рецепта КБЖУ считается из состава, поэтому руками правим не цифры, а продукты.
  const composed = meal.fav && recipe_(meal.id.slice(1));
  const keys = [[b('Название', 'n'), b(meal.fav ? 'Порция' : x.parts ? 'Общий вес' : 'Вес', 'w')], [b(meal.fav ? 'Убрать из избранного' : meal.recipe ? 'Убрать из рецепта' : 'Удалить', 'd')]];
  keys[0].push(composed ? { text: '📖 Состав', callback_data: 'rv:' + meal.id.slice(1) } : b('КБЖУ', 'k'));
  (x.parts || []).slice().reverse().forEach(function (v, n) { // продукты - первыми: обычно правят один из них
    keys.unshift([{ text: cut_(v.name, 34) + ' · ' + v.grams + ' г', callback_data: 'ep:' + key + ':' + (x.parts.length - 1 - n) }]);
  });
  if (meal.recipe) keys.push([{ text: '← К рецепту', callback_data: 'rv:' + meal.id.slice(1) }]);
  if (logged) keys[keys.length - 1].unshift(b('Время', 't'));
  if (meal.fav) keys.push([{ text: '▶️ Записать в дневник', callback_data: 'f:' + meal.id.slice(1) + ':1' }, { text: '← К избранному', callback_data: 'fb:' + meal.id.slice(1) }]);
  if (meal.draft) keys.push([{ text: '← Назад', callback_data: 'dv:' + meal.id }]);
  if (logged) keys.push([b('🔁 Записать ещё раз', 'r')]);
  if (logged) keys.push([{ text: '← К записи', callback_data: 'mv:' + meal.id }, { text: '← Весь день', callback_data: 'e:' + meal.date + ':1' }]);
  // В дневнике хранится только порция, поэтому КБЖУ на 100 г считаем здесь.
  const text = (title ? b_(title.replace(/:$/, '')) + ' · ' + place : b_(place)) + '\n' + quote_(itemText_(Object.assign({}, x, { per: per100_(x) }))) + (title && logged ? '\n' + dayLine_(meal.date) : '');
  return card_(chatId, meal.id, text, keys, messageId, !!messageId);
}

function onEditItem_(chatId, act, key, messageId) {
  const meal = getMeal_(key.split(':')[0]);
  const i = itemIndex_(meal, key);
  if (i < 0) return say_(chatId, 'Эта запись уже изменилась. Откройте список заново: /edit');
  if (act === 'i') return itemCard_(chatId, meal, i, '', messageId);
  const x = meal.items[i];
  if (act === 'r') { // съели то же самое: цифры из дневника, без ИИ
    dropCards_(chatId, meal.id, messageId);
    return newDraft_(chatId, x, 'повтор', messageId, key);
  }
  if (act === 'd' && meal.recipe) {
    if (meal.items.length < 2) return say_(chatId, 'Это последний продукт. Чтобы удалить рецепт целиком, уберите его из избранного: /fav');
    const m = changeMeal_(meal.id, function (y) {
      const n = itemIndex_(y, key);
      if (n >= 0) y.items.splice(n, 1);
    });
    return showRecipe_(chatId, m, 'Убрал: ' + x.name + '.', messageId);
  }
  if (act === 'd') {
    if (meal.fav) CacheService.getScriptCache().put('favgone' + meal.id.slice(1), JSON.stringify({ item: x, recipe: recipe_(meal.id.slice(1)) }), 21600);
    changeMeal_(meal.id, function (m) {
      const n = itemIndex_(m, key);
      if (n >= 0) m.items.splice(n, 1); // при двойном нажатии блюда уже нет, а splice(-1) убрал бы чужое
    });
    const rest = getMeal_(meal.id);
    const back = [];
    if (meal.date && !meal.draft && !meal.fav) back.push(undoKey_(meal, [x]));
    if (rest) back.push({ text: '← К записи', callback_data: 'mv:' + meal.id });
    if (meal.date) back.push({ text: '← Весь день', callback_data: 'e:' + meal.date + ':1' });
    if (meal.fav) back.push({ text: '↩️ Вернуть', callback_data: 'fr:' + meal.id.slice(1) }, { text: '← К избранному', callback_data: 'fb:' + meal.id.slice(1) });
    dropCards_(chatId, meal.id, messageId);
    return tg_('editMessageText', { chat_id: chatId, message_id: messageId, text: (meal.fav ? 'Убрал из избранного: ' + x.name + '\nЗаписи в дневнике остались.' : 'Удалил: ' + x.name) + (meal.date ? '\n\n' + dayLine_(meal.date) : ''), reply_markup: { inline_keyboard: back.length ? [back] : [] } });
  }
  const asked = say_(chatId, act === 'n' ? 'Сейчас: ' + x.name + '. Напишите новое название или «отмена».' : act === 'w' ? x.name + ': сейчас ' + x.grams + ' г. Напишите ' + (meal.fav ? 'обычную порцию' : meal.recipe ? 'новый вес' : 'верный вес') + ' в граммах, КБЖУ пересчитаю сам.' + (meal.favId ? ' Избранное не изменится.' : '')
    : act === 't' ? x.name + ': сейчас ' + meal.time + '. Напишите верное время, например 8:30. День не изменится. Чтобы сменить и день: «вчера 20:15» или «25.12 13:00».'
      : x.name + ', ' + x.grams + ' г. Напишите 4 числа за весь этот вес: ккал, белки, жиры, углеводы. Например: 212 32 9 3', CANCEL);
  CacheService.getScriptCache().put('edit', JSON.stringify({ act: act, key: key, ask: (asked || {}).message_id }), 900);
  CacheService.getScriptCache().remove('askWeight'); // теперь число - это еда, а не вес тела
}

/** Ответ не подошёл: объясняет почему и продолжает ждать. */
const CANCEL = [[{ text: '✖️ Отмена', callback_data: 'xe' }]];

function askAgain_(chatId, e, text) {
  const asked = say_(chatId, text, CANCEL);
  CacheService.getScriptCache().put('edit', JSON.stringify(Object.assign({}, e, { ask: (asked || {}).message_id })), 900);
  return true;
}

/** Возвращает true, если ответ подошёл. Иначе сообщение обрабатывается как обычно. */
function saveEdit_(chatId, e, text) {
  if (/^отмена[.!]?$/i.test(text)) {
    say_(chatId, 'Хорошо, оставил как было.');
    return true;
  }
  if (e.act === 'a') return rewriteRecipe_(chatId, e, text);
  if (e.act === 'c') return saveCooked_(chatId, e, text);
  if (e.act === 'p') {
    const g = /^\d{1,4}\s*(г|гр|грамм|граммов)?\.?$/i.test(text) ? num_(text) : NaN;
    if (g === 0) return askAgain_(chatId, e, 'Вес должен быть больше нуля. Чтобы убрать продукт, откройте его ещё раз и нажмите «Убрать из блюда».');
    return g ? changePart_(chatId, e, g) : false;
  }
  let fn = null;
  if (e.act === 'n') {
    const name = cleanName_(text);
    const id = e.key.split(':')[0];
    if (id.charAt(0) === 'F' && favs_().some(function (x) { return 'F' + x.id !== id && favKey_(x.name) === favKey_(name); })) {
      return askAgain_(chatId, e, 'В избранном уже есть «' + name + '». Напишите другое название или «отмена».');
    }
    if (!name) return askAgain_(chatId, e, 'Нужно название, а не только вес. Напишите его ещё раз или «отмена».');
    if (name) fn = function (m, i) { m.items[i].name = name; };
  } else if (e.act === 'w') {
    const g = /^\d{1,4}\s*(г|гр|грамм|граммов)?\.?$/i.test(text) ? num_(text) : NaN;
    if (g === 0) return askAgain_(chatId, e, 'Вес должен быть больше нуля. Напишите его в граммах или «отмена».');
    if (g) fn = function (m, i) {
      const x = m.items[i];
      m.items[i] = x.grams ? scale_(x, g) : Object.assign(x, { grams: g });
    };
  } else if (e.act === 'k') {
    const n = text.match(/\d+(?:[.,]\d+)?/g) || [];
    if (n.length === 4 && !/[^\d\s.,;:\/а-яё-]/i.test(text)) fn = function (m, i) {
      const v = n.map(function (t) { return r1_(num_(t)); });
      const x = Object.assign(m.items[i], { kcal: v[0], p: v[1], f: v[2], c: v[3] });
      delete x.parts; // цифры заданы на всё блюдо, прежний состав с ними не сходится
      if (x.per) {
        delete x.per;
        x.per = per100_(x);
      }
    };
  } else {
    const parsed = parseWhen_(text);
    const now = new Date();
    const when = parsed === null ? { date: day_(now, 0), time: Utilities.formatDate(now, TIME_ZONE, 'HH:mm') } : parsed;
    if (when) fn = function (m, i) { // остальные блюда записи остаются на своём времени
      const x = m.items.splice(i, 1)[0];
      // Назвали только время - день остаётся прежним.
      const date = when.day || parsed === null ? when.date : m.date;
      return { id: 'b' + randomCode_().slice(0, 10), date: date, time: when.time, source: m.source, type: '', items: [x] };
    };
  }
  if (!fn) return false;
  let i = -1;
  let moved = null;
  const meal = changeMeal_(e.key.split(':')[0], function (m) {
    i = itemIndex_(m, e.key);
    if (i >= 0) moved = fn(m, i) || null;
    return moved;
  });
  if (!meal || i < 0) say_(chatId, 'Эта запись уже изменилась. Откройте список заново: /edit');
  else if (meal.recipe) showRecipe_(chatId, meal, 'Исправил: ' + meal.items[i].name + '.');
  else if (meal.draft) draftCard_(chatId, meal, 'Исправил:');
  else {
    if (moved) dropCards_(chatId, meal.id); // у перенесённого блюда своя карточка, а прежняя показывает старое время
    itemCard_(chatId, moved || meal, moved ? 0 : i, 'Исправил:');
  }
  return true;
}

/* ===== Рецепты: состав лежит на листе «Рецепты», готовое блюдо - в избранном под тем же ID ===== */

function recipes_() {
  if (RUN.recipes) return RUN.recipes;
  const sh = book_().getSheetByName(RECIPE_SHEET);
  const last = sh ? sh.getLastRow() : 0;
  const out = {};
  if (last > 1) {
    sh.getRange(2, 1, last - 1, 9).getValues().forEach(function (r, i) {
      if (!r[1]) return;
      // Строку, дописанную руками без ID, узнаём по названию рецепта.
      const own = String(r[8] || '') || (favs_().filter(function (f) { return favKey_(f.name) === favKey_(r[0]); })[0] || {}).id;
      const fav = favs_().filter(function (f) { return f.id === own; })[0];
      if (!fav) return;
      const x = out[own] = out[own] || { id: 'R' + own, recipe: true, name: fav.name, cooked: 0, items: [], rows: [] };
      x.cooked = x.cooked || Math.round(num_(r[7])) || 0;
      x.rows.push(i + 2);
      x.items.push({ name: String(r[1]).trim(), grams: num_(r[2]) || 0, kcal: num_(r[3]) || 0, p: num_(r[4]) || 0, f: num_(r[5]) || 0, c: num_(r[6]) || 0 });
    });
  }
  Object.keys(out).forEach(function (k) { out[k].cooked = out[k].cooked || rawGrams_(out[k].items) || 1; });
  return RUN.recipes = out;
}

function recipe_(favId) { return recipes_()[favId] || null; }

function rawGrams_(items) { return Math.round(items.reduce(function (n, x) { return n + x.grams; }, 0)); }

/** Всё готовое блюдо одной строкой. */
function dish_(rec) {
  const sum = function (k) { return r1_(rec.items.reduce(function (n, x) { return n + x[k]; }, 0)); };
  return { name: rec.name, grams: rec.cooked, kcal: sum('kcal'), p: sum('p'), f: sum('f'), c: sum('c') };
}

/** Записывает состав и пересчитывает порцию в избранном. Вызывать под блокировкой. */
function writeRecipe_(rec) {
  const sh = sheet_(RECIPE_SHEET);
  const start = sh.getLastRow() + 1;
  const missing = start + rec.items.length - 1 - sh.getMaxRows();
  if (missing > 0) sh.insertRowsAfter(sh.getMaxRows(), missing);
  sh.getRange(start, 1, rec.items.length, 9).setValues(rec.items.map(function (x) {
    return [rec.name, x.name, x.grams, x.kcal, x.p, x.f, x.c, rec.cooked, rec.id.slice(1)];
  }));
  (rec.rows || []).slice().reverse().forEach(function (row) { deleteRow_(sh, row); });
  RUN.recipes = null;
  syncFav_(rec);
}

function syncFav_(rec) {
  const fav = favs_().filter(function (f) { return 'R' + f.id === rec.id; })[0];
  if (!fav) return;
  const x = scale_(dish_(rec), fav.grams || 300);
  sheet_(FAV_SHEET).getRange(fav.row, 2, 1, 5).setValues([[x.grams, x.kcal, x.p, x.f, x.c]]);
  RUN.favs = null;
}

/** Рецепт с тем же названием заменяется. */
function saveRecipe_(name, items, cooked) {
  return locked_(function () {
    RUN.favs = null;
    RUN.recipes = null;
    const rec = { recipe: true, name: name, items: items, cooked: cooked || rawGrams_(items) || 1 };
    rec.name = saveFav_(Object.assign(scale_(dish_(rec), 300), { recipe: true }));
    const id = favs_().filter(function (f) { return favKey_(f.name) === favKey_(rec.name); })[0].id;
    const old = recipe_(id);
    rec.id = 'R' + id;
    rec.rows = old ? old.rows : [];
    rec.replaced = !!old;
    writeRecipe_(rec);
    return rec;
  });
}

function dropRecipe_(favId) {
  const sh = book_().getSheetByName(RECIPE_SHEET);
  const last = sh ? sh.getLastRow() : 0;
  if (last < 2) return;
  const ids = sh.getRange(2, 9, last - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === favId) deleteRow_(sh, i + 2);
  RUN.recipes = null;
}

/** Правит состав. Готового становится больше или меньше на столько же; прежний вес можно вернуть кнопкой. */
function changeRecipe_(rec, fn) {
  const raw = rawGrams_(rec.items);
  const cooked = rec.cooked;
  fn(rec);
  if (!rec.items.length) return null;
  if (rec.cooked === cooked) {
    const next = cooked + rawGrams_(rec.items) - raw;
    rec.cooked = next > 0 ? next : rawGrams_(rec.items) || 1;
    if (rec.cooked !== cooked) rec.was = cooked;
  }
  writeRecipe_(rec);
  return rec;
}

function showRecipe_(chatId, rec, note, messageId) {
  const dish = dish_(rec);
  const per = scale_(dish, 100);
  const id = rec.id.slice(1);
  const lines = [b_('📖 ' + rec.name), 'Готового: ' + fmt_(dish.grams) + ' г · ' + fmt_(dish.kcal) + ' ккал', 'На 100 г: ' + b_(fmt_(per.kcal) + ' ккал') + ' · ' + bju_(per),
    quote_(rec.items.map(function (x) { return x.name + ' · ' + fmt_(x.grams) + ' г · ' + fmt_(x.kcal) + ' ккал'; }).join('\n'))];
  if (note) lines.push('', note);
  if (rec.was) lines.push((note ? '' : '\n') + 'Вес готового поменял так же: было ' + fmt_(rec.was) + ' г, стало ' + fmt_(rec.cooked) + ' г. Если взвесили, укажите точный.');
  // «Состав» должна быть первой: по ней бот узнаёт рецепт, на который вы отвечаете.
  const rows = [[{ text: '✏️ Состав', callback_data: 'rl:' + id }, { text: '⚖️ Вес готового', callback_data: 'rc:' + id }],
    [{ text: '➕ Добавить или поменять словами', callback_data: 'ra:' + id }], [{ text: '▶️ Записать в дневник', callback_data: 'f:' + id + ':1' }], [open_('← Все рецепты', 'recipe')]];
  if (rec.was) rows.unshift([{ text: '✏️ Состав', callback_data: 'rl:' + id }, { text: '↩️ Оставить ' + fmt_(rec.was) + ' г', callback_data: 'rg:' + id + ':' + rec.was }]);
  if (rec.was) rows[1].shift();
  return card_(chatId, rec.id, lines.join('\n'), rows, messageId);
}

function onRecipe_(chatId, act, id, value, messageId) {
  const rec = recipe_(id);
  if (!rec) return say_(chatId, 'Этого рецепта уже нет. Список: /recipe');
  if (act === 'v') return showRecipe_(chatId, rec, '', messageId);
  if (act === 'l') {
    return card_(chatId, rec.id, b_('📖 ' + rec.name) + '\nКакой продукт изменить или убрать?', rec.items.map(function (x, i) {
      return [{ text: cut_(x.name, 38) + ' · ' + fmt_(x.grams) + ' г', callback_data: 'ei:' + rec.id + ':' + i + ':' + mark_(x.name) }];
    }).concat([[{ text: '← К рецепту', callback_data: 'rv:' + id }]]), messageId, true);
  }
  if (act === 'g') {
    const m = changeMeal_(rec.id, function (x) { x.cooked = Math.max(1, Math.round(Number(value)) || x.cooked); });
    return m && showRecipe_(chatId, m, 'Вес готового: ' + fmt_(m.cooked) + ' г.', messageId);
  }
  const asked = say_(chatId, act === 'c'
    ? rec.name + ': сейчас готового ' + fmt_(rec.cooked) + ' г. Напишите, сколько вышло, например: 3500 г или 3,5 кг.'
    : rec.name + ': напишите, что поменять, например: «добавь нут 200 г», «без масла», «мяса было 1 кг, а морковь 800 г». Или «отмена».', CANCEL);
  const cache = CacheService.getScriptCache();
  cache.put('edit', JSON.stringify({ act: act, key: rec.id, ask: (asked || {}).message_id }), 900);
  cache.remove('askWeight');
}

function saveCooked_(chatId, e, text) {
  const m = text.match(/^(\d+(?:[.,]\d+)?)\s*(кг|г|гр|грамм|граммов|л|мл)?\.?$/i);
  const g = m ? Math.round(num_(m[1]) * (/^(кг|л)$/i.test(m[2] || '') ? 1000 : 1)) : 0;
  if (!m) return false;
  if (g < 10 || g > 100000) return askAgain_(chatId, e, 'Нужен вес готового блюда, например: 3500 г или 3,5 кг. Или «отмена».');
  const rec = changeMeal_(e.key, function (x) { x.cooked = g; });
  if (rec) showRecipe_(chatId, rec, 'Вес готового: ' + fmt_(g) + ' г.');
  else say_(chatId, 'Этого рецепта уже нет. Список: /recipe');
  return true;
}

/** «Добавь нут 200 г», «без масла»: ИИ возвращает весь состав, а что изменилось, проверяет и показывает код. */
function rewriteRecipe_(chatId, e, text) {
  const old = getMeal_(e.key);
  if (!old) {
    say_(chatId, 'Этого рецепта уже нет. Список: /recipe');
    return true;
  }
  status_(chatId, 'Меняю рецепт...');
  const r = callGemini_(RECIPE_PROMPT, [{ text: JSON.stringify({ name: old.name, cooked_grams: old.cooked,
    items: old.items.map(function (x) { return { name: x.name, grams: x.grams, kcal: x.kcal, protein: x.p, fat: x.f, carbs: x.c }; }), request: text.slice(0, 1000) }) }], RECIPE_SCHEMA);
  if (!r) {
    say_(chatId, failText_().replace('Ничего не записал', 'Рецепт не изменил'));
    return true;
  }
  const items = keepExact_(cleanItems_(r.items, 20).filter(function (x) { return x.grams || x.kcal; }), old.items);
  const cooked = Math.round(num_(r.cooked_grams)) || 0;
  const diff = recipeDiff_(old.items, items);
  if (!items.length || (!diff && (!cooked || cooked === old.cooked))) {
    say_(chatId, String(r.comment || 'Не понял, что поменять. Напишите, например: «добавь нут 200 г» или «без масла».').slice(0, 500) + '\nРецепт не изменил.');
    return true;
  }
  const rec = changeMeal_(e.key, function (x) {
    x.items = items;
    if (cooked) x.cooked = cooked;
  });
  if (rec) showRecipe_(chatId, rec, (diff || 'Вес готового: ' + fmt_(rec.cooked) + ' г.') + (r.comment ? '\n' + String(r.comment).slice(0, 300) : ''));
  else say_(chatId, 'Этого рецепта уже нет. Список: /recipe');
  return true;
}

function recipeDiff_(old, now) {
  const by = function (list) { return list.reduce(function (o, x) { o[key_(x.name)] = x; return o; }, {}); };
  const a = by(old);
  const b = by(now);
  const added = now.filter(function (x) { return !a[key_(x.name)]; }).map(function (x) { return x.name + ' ' + fmt_(x.grams) + ' г'; });
  const gone = old.filter(function (x) { return !b[key_(x.name)]; }).map(function (x) { return x.name; });
  const changed = now.filter(function (x) { const y = a[key_(x.name)]; return y && (y.grams !== x.grams || Math.round(y.kcal) !== Math.round(x.kcal)); })
    .map(function (x) { const y = a[key_(x.name)]; return x.name + (y.grams !== x.grams ? ' ' + fmt_(y.grams) + ' → ' + fmt_(x.grams) + ' г' : ' ' + fmt_(y.kcal) + ' → ' + fmt_(x.kcal) + ' ккал'); });
  return [['Добавил', added], ['Убрал', gone], ['Поменял', changed]].filter(function (x) { return x[1].length; })
    .map(function (x) { return x[0] + ': ' + x[1].join(', ') + '.'; }).join('\n');
}

const RECIPE_PROMPT = [
  'Измени рецепт блюда по просьбе request. Страна: ' + COUNTRY + '.',
  'В items верни ВЕСЬ состав после правки. Продукты, о которых не просили, верни без изменений: то же название, вес, цифры и порядок.',
  'grams - сырой вес продукта в блюде, kcal, protein, fat, carbs - за весь этот вес, с десятыми. При смене веса пересчитай пропорционально.',
  'Не добавляй продукты, о которых не просили. Если вес нового продукта не назван, возьми обычный для такого блюда и скажи об этом в comment.',
  'cooked_grams: новый вес готового блюда, только если человек его назвал, иначе 0.',
  'Если просьба непонятна или не о рецепте, верни items без изменений и коротко объясни в comment. Иначе comment пустой. Отвечай по-русски.',
  'Верни только JSON вида {"items":[{"name":"","grams":0,"kcal":0,"protein":0,"fat":0,"carbs":0}],"cooked_grams":0,"comment":""}',
].join('\n');

const RECIPE_SCHEMA = { type: 'object', properties: {
  items: { type: 'array', items: { type: 'object',
    properties: { name: { type: 'string' }, grams: { type: 'number' }, kcal: { type: 'number' }, protein: { type: 'number' }, fat: { type: 'number' }, carbs: { type: 'number' } },
    required: ['name', 'grams', 'kcal', 'protein', 'fat', 'carbs'] } },
  cooked_grams: { type: 'number' }, comment: { type: 'string' },
}, required: ['items', 'cooked_grams', 'comment'] };

/* ===== Повтор ===== */

function showRepeat_(chatId) {
  const y = day_(new Date(), -1);
  const list = rows_(book_()).filter(function (r) { return r.date === y; });
  if (!list.length) return say_(chatId, 'За вчера записей нет, повторять нечего.');
  const keys = [];
  MEALS.forEach(function (type, i) {
    const part = list.filter(function (r) { return r.type === type; });
    if (part.length) keys.push([{ text: (type + ': ' + names_({ items: part })).slice(0, 45) + ', ' + fmt_(total_(part).kcal) + ' ккал', callback_data: 'rp:' + i }]);
  });
  if (keys.length > 1) keys.push([{ text: 'Весь день, ' + fmt_(total_(list).kcal) + ' ккал', callback_data: 'rp:all' }]);
  say_(chatId, 'Что повторить со вчера?', keys);
}

function repeatDay_(chatId, ago, type, messageId) {
  const now = new Date();
  const from = day_(now, -ago);
  const list = rows_(book_()).filter(function (r) { return r.date === from && (!type || r.type === type); });
  if (!list.length) return say_(chatId, 'Не нашёл записей за ' + from.split('-').reverse().slice(0, 2).join('.') + (type ? ' (' + type.toLowerCase() + ')' : '') + '.');
  MEALS.forEach(function (t) {
    const part = list.filter(function (r) { return r.type === t; });
    if (!part.length) return;
    const entry = {
      id: 'b' + randomCode_().slice(0, 10), date: day_(now, 0), source: 'повтор', type: t,
      time: type ? Utilities.formatDate(now, TIME_ZONE, 'HH:mm') : part[0].time,
      items: part.map(function (r) { return { name: r.name, grams: r.grams, kcal: r.kcal, p: r.p, f: r.f, c: r.c, parts: r.parts }; }),
    };
    addMeal_(entry);
    sayMeal_(chatId, entry, 'Повторил:', '', null, messageId);
    messageId = null; // первый приём пищи встаёт на место списка, остальные ниже
  });
}

/* ===== Сверка нормы с весом ===== */

function noAdvice_(p) {
  return p.age < 18 || p.health === 'yes';
}

function dayNo_(d) { return Date.parse(d + 'T00:00:00Z') / 86400000; }

/** Расход = среднее съеденное минус изменение веса (1 кг примерно 7700 ккал). */
function checkNorm_() {
  const p = getJson_('PROFILE') || {};
  if (!p.sex || !p.activity || noAdvice_(p)) return { why: 'profile' };
  const from = day_(new Date(), -42);
  const w = dayValues_(WEIGHT_SHEET);
  const dates = Object.keys(w).filter(function (d) { return d >= from && w[d] > 0; }).sort();
  const span = dates.length ? dayNo_(dates[dates.length - 1]) - dayNo_(dates[0]) : 0;
  const kcal = {};
  rows_(book_()).forEach(function (r) {
    if (r.date >= dates[0] && r.date < dates[dates.length - 1]) kcal[r.date] = (kcal[r.date] || 0) + r.kcal;
  });
  // Почти пустой день, скорее всего, просто не дописан. С ним норма вышла бы заниженной.
  const enough = calcNorm_(p).keep * 0.5;
  const logged = Object.keys(kcal).filter(function (d) { return kcal[d] >= enough; });
  const res = { weighs: dates.length, span: span, logged: logged.length };
  if (dates.length < 6 || span < 21 || logged.length < span * 0.75) return Object.assign(res, { why: 'data' });

  // Наклон прямой по всем взвешиваниям: так случайные скачки влияют меньше.
  const xs = dates.map(dayNo_);
  const mx = xs.reduce(function (a, b) { return a + b; }, 0) / xs.length;
  const my = dates.reduce(function (a, d) { return a + w[d]; }, 0) / dates.length;
  let top = 0;
  let bottom = 0;
  dates.forEach(function (d, i) { top += (xs[i] - mx) * (w[d] - my); bottom += Math.pow(xs[i] - mx, 2); });
  const slope = top / bottom;
  const avg = logged.reduce(function (a, d) { return a + kcal[d]; }, 0) / logged.length;
  const keep = avg - slope * 7700;
  Object.assign(res, { avg: avg, week: slope * 7 });
  if (Math.abs(keep / calcNorm_(p).keep - 1) > 0.25) return Object.assign(res, { why: 'odd' });
  res.keep = Math.round(keep / 50) * 50;
  res.norm = calcNorm_(p, res.keep);
  return res;
}

function onCheck_(chatId) {
  const p = getJson_('PROFILE') || {};
  const c = checkNorm_();
  if (c.why === 'profile') return say_(chatId, noAdvice_(p) ? 'С вашими ответами в анкете норму лучше уточнять с врачом.' : 'Сначала пройдите анкету: /profile');
  if (c.why === 'data') {
    return say_(chatId, 'Пока мало данных. Нужно за последние 6 недель:\n' +
      '• взвешиваний: ' + c.weighs + ' из 6 (/weight)\n' +
      '• дней между первым и последним: ' + c.span + ' из 21\n' +
      '• записи еды хотя бы за 3 дня из 4 в этот период: есть ' + c.logged + ' дн. (почти пустые дни не считаю)\n\nВзвешивайтесь 2-3 раза в неделю утром, до еды.', NORM_BACK);
  }
  const facts = 'В среднем вы ели ' + fmt_(c.avg) + ' ккал, вес менялся на ' + (c.week > 0 ? '+' : '') + kg_(Math.round(c.week * 100) / 100) + ' в неделю.';
  if (c.why === 'odd') {
    return say_(chatId, facts + '\nЭто сильно расходится с формулой. Скорее всего, часть еды не записана или вес скачет из-за воды, поэтому норму менять не советую. Проверьте ещё раз через 2 недели.', NORM_BACK);
  }
  say_(chatId, facts + '\nЗначит, вес держится примерно на ' + fmt_(c.keep) + ' ккал.\n' +
    'Сейчас норма ' + (p.target ? fmt_(p.target) : 'не задана') + ', по этим данным подошла бы ' + fmt_(c.norm.target) + '.' +
    (c.norm.note ? '\n' + c.norm.note : '') + '\nЭто оценка с погрешностью в пару сотен ккал.',
    [[{ text: 'Поставить ' + fmt_(c.norm.target), callback_data: 'n' }]].concat(NORM_BACK));
}

function applyCheck_(chatId) {
  const c = checkNorm_();
  if (!c.norm) return say_(chatId, 'Данные изменились, запустите /check ещё раз.');
  const p = getJson_('PROFILE');
  p.target = c.norm.target;
  p.macros = c.norm.macros;
  p.manual = true;
  p.byData = true;
  p.realKeep = c.keep;
  saveProfile_(p);
  say_(chatId, 'Норма: ' + fmt_(p.target) + ' ккал в день. Сверяйте раз в месяц: /check. Вернуть расчётную: /norm auto');
}

/* ===== Разбор от ИИ ===== */

/** auto - воскресный разбор: если данных мало, молчим. */
function onReview_(chatId, auto) {
  const p = getJson_('PROFILE') || {};
  if (noAdvice_(p)) return auto ? null : say_(chatId, 'С вашими ответами в анкете питание лучше разбирать с врачом. Цифры есть в /week.');
  const data = diaryData_(p);
  if (data.days_logged < 3) return auto ? null : say_(chatId, 'Для разбора нужны записи хотя бы за 3 полных дня, пока есть ' + data.days_logged + '.');
  data.body = { weight_kg: trend_(dayValues_(WEIGHT_SHEET)), waist_cm: trend_(dayValues_(WEIGHT_SHEET, 3)) };
  if (!auto) status_(chatId, 'ИИ смотрит ваш дневник...');
  const r = callGemini_(REVIEW_PROMPT, [{ text: JSON.stringify(data) }], IDEA_SCHEMA);
  if (!r || !r.text) return say_(chatId, auto ? 'Разбор недели от ИИ сейчас не получился. Попробуйте позже: /review' : failText_());
  const text = String(r.text).slice(0, 2500);
  remember_('Сделай разбор моего питания', text);
  say_(chatId, 'Разбор за ' + data.days_logged + ' дн.\n\n' + text + '\n\nМожно обсудить: просто задайте вопрос.');
}

/** Изменение замеров за 6 недель. Меньше двух замеров - судить не о чем. */
function trend_(v) {
  const from = day_(new Date(), -42);
  const days = Object.keys(v).filter(function (d) { return d >= from; }).sort();
  if (days.length < 2) return { measurements: days.length };
  const a = days[0];
  const b = days[days.length - 1];
  return { measurements: days.length, first: v[a], first_date: a, last: v[b], last_date: b, days_between: dayNo_(b) - dayNo_(a), change: r1_(v[b] - v[a]) };
}

/** Сводка за 14 дней без сегодняшнего. Все числа считает код, ИИ только формулирует. */
function diaryData_(p) {
  const from = day_(new Date(), -14);
  const today = day_(new Date(), 0);
  const list = rows_(book_()).filter(function (r) { return r.date >= from && r.date < today; });
  const group = function (field) {
    const g = {};
    list.forEach(function (r) { (g[r[field]] = g[r[field]] || []).push(r); });
    return g;
  };
  const days = group('date');
  const n = Object.keys(days).length;
  if (!n) return { days_logged: 0 };
  const s = total_(list);
  const meals = group('type');
  const foods = group('name');
  const share = function (part) { return Math.round(total_(part).kcal / Math.max(1, s.kcal) * 100); };
  return {
    norm: p.target || null, goal: p.goal || null, protein_norm: p.macros ? p.macros.p : null,
    days_logged: n, avg_kcal: Math.round(s.kcal / n), avg_protein: Math.round(s.p / n), avg_fat: Math.round(s.f / n), avg_carbs: Math.round(s.c / n),
    by_day: Object.keys(days).sort().map(function (d) {
      const t = total_(days[d]);
      return { day: ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][new Date(d + 'T00:00:00Z').getUTCDay()] + ' ' + d.slice(8) + '.' + d.slice(5, 7), kcal: t.kcal, protein: t.p };
    }),
    meal_share_percent: Object.keys(meals).map(function (t) { return { meal: t, percent: share(meals[t]) }; }),
    top_foods: Object.keys(foods).map(function (f) { return { food: f, times: foods[f].length, percent: share(foods[f]) }; })
      .sort(function (a, b) { return b.percent - a.percent; }).slice(0, 8),
  };
}

const REVIEW_PROMPT = [
  'Это сводка дневника питания. Дай 2-3 наблюдения и ОДИН простой совет на следующую неделю.',
  'goal: lose - похудеть, recomp - похудеть и набрать мышцы (важнее всего белок и силовые), keep - держать вес, gain - набрать массу. Смотри не только на калории, но и на белок.',
  'body - вес и талия за последние 6 недель, change - разница между первым и последним замером. Если замеров хотя бы два и между ними 14 дней и больше, свяжи их с питанием и целью. Для recomp вес может стоять: если талия при этом уменьшается, это хороший знак. Разницу в весе 1-2 кг за несколько дней не считай результатом: обычно это вода. Если замеров мало, коротко предложи взвешиваться 2-3 раза в неделю и мерить талию раз в 1-2 недели.',
  'Используй только числа из данных, новых не придумывай. Если дней мало или картина ровная, так и скажи.',
  'Дни с очень малым числом калорий, скорее всего, просто не дописаны: отметь это, а не хвали.',
  'Тон спокойный, без оценок человека, стыда и похвалы за недоедание. Не советуй голодать, пропускать еду, БАДы и диеты, не ставь диагнозов.',
  'По-русски, коротко, без разметки, каждое наблюдение с новой строки.',
  'Верни только JSON вида {"text":""}',
].join('\n');

/* ===== Разговор ===== */

/** Последние реплики живут 6 часов после последнего сообщения. */
function history_() {
  return JSON.parse(CacheService.getScriptCache().get('chat') || '[]');
}

function remember_(q, a) {
  const list = history_().concat([{ q: q.slice(0, 1000), a: a.slice(0, 2500) }]).slice(-6);
  CacheService.getScriptCache().put('chat', JSON.stringify(list), 21600);
}

function isChatReply_(msg) {
  const t = (msg.reply_to_message && msg.reply_to_message.text) || '';
  return !!t && history_().some(function (x) { return t.indexOf(x.a.slice(0, 200)) >= 0; });
}

function onChat_(chatId, question, media) {
  if (!question) return say_(chatId, 'Не расслышал вопрос. Напишите его текстом.');
  status_(chatId, 'Думаю над ответом...');
  const p = getJson_('PROFILE') || {};
  const careful = !!noAdvice_(p);
  const today = day_(new Date(), 0);
  const eaten = rows_(book_()).filter(function (r) { return r.date === today; });
  const w = dayValues_(WEIGHT_SHEET);
  const data = {
    now: Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd HH:mm'), country: COUNTRY, careful: careful,
    today: { total: total_(eaten), foods: eaten.map(function (r) { return r.type + ': ' + r.name + ', ' + r.grams + ' г, ' + r.kcal + ' ккал'; }) },
  };
  if (!careful) {
    data.profile = { sex: p.sex, age: p.age, height: p.height, weight: p.weight, activity_factor: p.activity, goal: p.goal, norm_kcal: p.target, norm_macros: p.macros };
    data.last_14_days = diaryData_(p);
    const waist = dayValues_(WEIGHT_SHEET, 3);
    data.waist_cm = Object.keys(waist).sort().slice(-6).map(function (d) { return d + ': ' + waist[d]; });
    data.weights = Object.keys(w).sort().slice(-10).map(function (d) { return d + ': ' + w[d]; });
  }
  const before = [];
  history_().forEach(function (x) {
    before.push({ role: 'user', parts: [{ text: x.q }] }, { role: 'model', parts: [{ text: JSON.stringify({ text: x.a }) }] });
  });
  const r = callGemini_(CHAT_PROMPT + '\n\nДанные дневника:\n' + JSON.stringify(data) + '\n\nВозможности бота:\n' + plain_(HELP),
    media.concat([{ text: question.slice(0, 2000) }]), IDEA_SCHEMA, before);
  if (!r || !r.text) return say_(chatId, failText_());
  const text = String(r.text).slice(0, 3500);
  remember_(question, text);
  say_(chatId, text);
}

const CHAT_PROMPT = [
  'Ты «Учёт калорий», помощник по питанию в Telegram. Отвечай на вопросы человека по-русски, просто и по делу: обычно 2-6 предложений, без разметки.',
  'Опирайся на данные дневника, когда вопрос о самом человеке. Числа о нём бери только оттуда. Если данных мало, скажи об этом, не выдумывай. Калории записаны приблизительно.',
  'goal: lose - похудеть, recomp - похудеть и набрать мышцы, keep - держать вес, gain - набрать массу.',
  'Не соглашайся из вежливости: если идея неудачная, спокойно объясни почему и предложи лучше. В спорных вопросах скажи, что единого мнения нет.',
  'Ты не врач. Не ставь диагнозов, не подбирай лекарства, гормоны и дозы БАДов. При болезнях и тревожных симптомах советуй врача, при срочных - немедленно.',
  'Не предлагай голодание, меньше 1200 ккал в день, вызывание рвоты, слабительные и отработку еды спортом. Не стыди и не хвали за недоедание.',
  'Если человек пишет о срывах, рвоте, страхе еды или почти не ест, не давай цифр и советов по еде. Ответь с теплом и предложи поговорить с близким и с врачом или психотерапевтом.',
  'Если careful = true: никаких норм, дефицита, диет и планов похудения. Можно отвечать на общие вопросы о продуктах, остальное - к врачу.',
  'Ты не можешь ничего записать, изменить или удалить. Если просят, подскажи нужную команду или попроси прислать еду отдельным сообщением.',
  'На темы не о еде, теле, тренировках и этом боте отвечай одной фразой и возвращай к теме.',
  'Верни только JSON вида {"text":""}',
].join('\n');

/* ===== Что съесть и лимиты ИИ ===== */

function onIdea_(chatId, wish) {
  const p = getJson_('PROFILE') || {};
  if (noAdvice_(p)) return say_(chatId, 'С вашими ответами в анкете советы по питанию лучше брать у врача, поэтому здесь я не подсказываю.');
  if (!p.target) return say_(chatId, 'Для подсказки нужна норма. Пройдите анкету: /profile');
  const eaten = total_(rows_(book_()).filter(function (r) { return r.date === day_(new Date(), 0); }));
  const left = p.target - eaten.kcal;
  if (left < 150) return say_(chatId, dayLine_(day_(new Date(), 0)) + '\n\nЕсли голодны, поешьте спокойно' + (left < 0 ? '.' : ': важнее среднее за неделю, а не один день.'));
  status_(chatId, 'Подбираю варианты...');
  const m = p.macros;
  const data = { now: Utilities.formatDate(new Date(), TIME_ZONE, 'HH:mm'), kcal_left: left, wish: String(wish || '').slice(0, 300),
    left: m ? { protein: Math.max(0, m.p - eaten.p), fat: Math.max(0, m.f - eaten.f), carbs: Math.max(0, m.c - eaten.c) } : null,
    favorites: favs_().slice(0, 40).map(function (x) { return x.name; }) };
  const r = callGemini_(IDEA_PROMPT, [{ text: JSON.stringify(data) }], IDEA_SCHEMA);
  if (!r || !r.text) return say_(chatId, failText_());
  remember_('Что мне съесть? ' + String(wish || ''), String(r.text));
  say_(chatId, 'На сегодня осталось ' + fmt_(left) + ' ккал.\n\n' + String(r.text).slice(0, 2500) + '\n\nЭто идеи, в дневник ничего не записал.');
}

const IDEA_PROMPT = [
  'Предложи 3 простых варианта еды на ближайший приём пищи. Страна: ' + COUNTRY + '. Продукты - обычные, с рынка или из магазина.',
  'kcal_left - сколько калорий осталось на весь день. Учти время: если впереди ещё приёмы пищи, не трать на один всё.',
  'Обязательно учти wish. left - сколько осталось белков, жиров и углеводов: в первую очередь помоги добрать белок. Можно брать блюда из favorites.',
  'Не советуй голодать, пропускать еду, БАДы и диеты. Не оценивай человека.',
  'Ответ по-русски, без разметки: каждый вариант с новой строки в виде «1. Блюдо, граммы: ~ккал, белки».',
  'Верни только JSON вида {"text":""}',
].join('\n');

const IDEA_SCHEMA = { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] };

/** Счётчик за сутки Google: лимиты обнуляются в полночь по Калифорнии. */
function usage_() {
  const day = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
  const u = getJson_('USAGE') || {};
  return u.day === day ? u : { day: day, used: {}, out: {}, max: u.max || {} };
}

/** Google называет размер лимита только в ошибке, когда он кончился. Запоминаем его. */
function noteLimit_(model, body) {
  let list = [];
  try {
    JSON.parse(body).error.details.forEach(function (d) { list = list.concat(d.violations || []); });
  } catch (e) {
    return;
  }
  const daily = list.filter(function (v) { return /PerDay/i.test(v.quotaId || ''); })[0];
  if (!daily) return; // минутный лимит, скоро пройдёт
  locked_(function () {
    const u = usage_();
    u.out[model] = true;
    if (/Requests/i.test(daily.quotaId) && num_(daily.quotaValue) >= 0) u.max[model] = num_(daily.quotaValue);
    setJson_('USAGE', u);
  });
}

function resetTime_() {
  const now = new Date();
  const la = function (d) { return Utilities.formatDate(d, 'America/Los_Angeles', 'yyyy-MM-dd'); };
  const hour = 3600000;
  let t = Math.ceil(now.getTime() / hour) * hour;
  for (let i = 0; i < 26 && la(new Date(t)) === la(now); i++) t += hour;
  return Utilities.formatDate(new Date(t), TIME_ZONE, 'HH:mm');
}

function limitsText_() {
  const u = usage_();
  const lines = ['Запросы к ИИ с последнего обновления лимита:'];
  MODELS.forEach(function (m, i) {
    const max = u.max[m];
    lines.push((i + 1) + '. ' + m + ': ' + (u.used[m] || 0) + (max !== undefined ? ' из ~' + max : '') + (u.out[m] ? ', лимит кончился' : ''));
  });
  lines.push('', 'Обновится в ' + resetTime_() + '. Когда кончается одна модель, бот сам берёт следующую.');
  if (MODELS.some(function (m) { return u.max[m] === undefined; })) {
    lines.push('Размер лимита Google сообщает боту, только когда он исчерпан, поэтому пока виден лишь расход.');
  }
  lines.push('Точные лимиты: https://aistudio.google.com/rate-limit', '', 'Избранное, повтор, вес и итоги лимит не тратят.');
  return lines.join('\n');
}

function failText_() {
  const u = usage_();
  return MODELS.every(function (m) { return u.out[m]; })
    ? 'Бесплатный лимит ИИ на сегодня кончился, обновится в ' + resetTime_() + '. Ничего не записал. Избранное (/fav) работает и без ИИ.'
    : 'Gemini сейчас не отвечает. Ничего не записал, попробуйте через пару минут. Расход: /limits';
}

/* ===== Gemini ===== */

const PROMPT = [
  'Ты помощник дневника питания. Страна пользователя: ' + COUNTRY + '. Отвечай по-русски.',
  'По тексту, фото, аудио или видео определи съеденное и оцени вес готовой порции, ккал, белки, жиры, углеводы.',
  'Правила:',
  '- Указанный пользователем вес или калории важнее твоей оценки. Если видна этикетка, считай по ней.',
  '- per100: если видна этикетка с КБЖУ на 100 г или 100 мл, перепиши эти числа ТОЧНО как напечатано, с десятыми, ничего не умножая и не округляя: пересчёт сделает программа. Нет такой этикетки или цифры не читаются - все нули. ккал бери, а не кДж.',
  '- grams - съеденный вес. Если на упаковке КБЖУ только на порцию, per100 оставь нулями и посчитай сам. Если вес не назван, бери массу всей упаковки. pack_grams - масса нетто (или объём в мл) всей упаковки, если она напечатана и видна, даже когда съели меньше; иначе 0. БЖУ пиши с десятыми. Лицевая сторона и этикетка одного продукта - это одна строка.',
  '- Крупы, макароны, бобовые и мясо: сухой или сырой продукт и готовый отличаются по калориям в 1,3-3 раза (гречка сухая около 340 ккал на 100 г, варёная около 110). КБЖУ на упаковке обычно для сухого. Если человек сказал «варёная», «готовая» или на фото готовое блюдо, считай готовое и per100 с упаковки не заполняй. Если не ясно, вес сухого это или готового, в name уточни, что ты посчитал («Гречка варёная»), и ОБЯЗАТЕЛЬНО задай question с вариантами «готовая» и «сухая».',
  '- В name не пиши вес и количество: «Греческий йогурт Доброе», а не «...180 г».',
  '- Учитывай масло, соусы, сахар и напитки. Не занижай жирные блюда: плов, самса, лагман, манты.',
  '- Блюдо пиши одной строкой (плов целиком, а не рис и мясо отдельно). Разные блюда и напитки - отдельными строками.',
  '- parts: из чего состоит блюдо, если в нём несколько продуктов: 2-8 строк, у каждой вес в готовом виде и КБЖУ за этот вес. Например, курица, рис, лаваш, овощи; у плова - рис, мясо, морковь с луком, масло. Мелкие овощи объедини в одну строку, масло и соус указывай отдельно, бульон супа тоже. Сумма parts должна равняться grams и kcal блюда. Чего человек не ел, туда не пиши. У простого продукта, напитка и еды с этикеткой parts пустой.',
  '- При edit у блюда с parts верни parts полностью: меняй только то, о чём просят, остальные продукты оставь с теми же названиями и цифрами, а grams и kcal блюда пересчитай как сумму.',
  '- kcal должно примерно равняться 4*белки + 9*жиры + 4*углеводы (кроме алкоголя).',
  '- Не оценивай внешность, вес и пищевые привычки человека и не хвали за малое количество еды.',
  'Поле action:',
  '- add: новая еда.',
  '- edit: пользователь поправляет одну из записей ниже: состав, вес, время, дату или приём пищи. В items верни её ПОЛНОСТЬЮ в исправленном виде, вместе с неизменёнными блюдами и в том же порядке.',
  '- favorite: просит добавить продукт в избранное, а не записать как съеденное. Каждый продукт отдельной строкой в items.',
  '- delete: просит удалить запись целиком. Если убрать надо только одно блюдо из нескольких, это edit без него.',
  'target для edit и delete: number нужной записи. Ищи по названию, времени и дате из сообщения; если человек не уточнил, бери последнюю. Для остального 0.',
  'При переносе (ел в другое время или день) заполни time, meal и, только если меняется или назван день, move_date в виде ГГГГ-ММ-ДД. Если перенести надо не все блюда записи, перечисли их номера в items (с единицы) в move_items, иначе пустой список.',
  'Если просят исправить сразу несколько разных записей, исправь первую и скажи в comment прислать остальные по одной.',
  'В comment не сообщай, что ты что-то изменил: это покажет сам бот.',
  '- recipe: только если просит сохранить рецепт. В items верни КАЖДЫЙ продукт отдельной строкой: grams - сырой вес, КБЖУ - за весь этот вес, per100 нулями. Воду не пиши. recipe_name - короткое название блюда, cooked_grams - вес всего готового блюда. Если он не назван, оцени его с учётом воды и уварки и скажи об этом в comment. Для остальных action recipe_name пустой, cooked_grams 0.',
  '- chat: человек не сообщает о съеденном, а спрашивает, просит совета, рассуждает или продолжает разговор. В comment дословно запиши его реплику (для аудио - расшифровку), сам не отвечай.',
  '- none: еды нет и ничего не понятно. Кратко напиши об этом в comment.',
  'Если фото несколько: найди еду на КАЖДОМ и верни всё. Но одно и то же блюдо с разных ракурсов, до и после, или упаковку и её этикетку считай один раз.',
  'time: "HH:MM", если человек назвал время или приём пищи (утром, завтрак - 08:00, обед - 13:00, вечером, ужин - 19:00), иначе пустая строка.',
  'meal: завтрак, обед, ужин или перекус, если человек сам это назвал (утром = завтрак), иначе auto.',
  'question и options: заполняй, только если неизвестная порция или способ готовки меняет калории блюда больше чем на 20%. Один короткий вопрос о самом важном и 2-3 варианта: label (например «200 г» или «жарили на масле»), item - номер блюда в items с нуля, и полные grams, kcal, protein, fat, carbs этого блюда для варианта. Если вес назван или всё ясно, question пустой и options пустой.',
  'ate: true, только если человек прямо сказал, что съел или выпил это, или просит записать («съел», «выпил», «ел», «запиши»). Просто фото, название или вес без таких слов - false.',
  'draft: true у записи значит, что она ещё не подтверждена. Если человек подтверждает её («да, съел», «запиши»), это edit без изменений и ate: true.',
  'basis: откуда КБЖУ. label - прочитал с этикетки для всех блюд, mixed - только для части, estimate - оценил сам или этикетка не читается. Не пиши label, если цифры не видны.',
  'days_ago: 0 - сегодня, 1 - вчера и так далее. Если для новой еды названа дата («25.12», «в пятницу»), заполни move_date, а days_ago оставь 0.',
  'comment: одно короткое предложение, если главное допущение сильно влияет на оценку, иначе пустая строка.',
  'Ответ - только JSON вида {"action":"add","days_ago":0,"time":"","items":[{"name":"","grams":0,"kcal":0,"protein":0,"fat":0,"carbs":0,"pack_grams":0,"parts":[{"name":"","grams":0,"kcal":0,"protein":0,"fat":0,"carbs":0}],"per100":{"kcal":0,"protein":0,"fat":0,"carbs":0}}],"comment":"","basis":"estimate","ate":false,"meal":"auto","target":0,"move_date":"","move_items":[],"recipe_name":"","cooked_grams":0,"question":"","options":[{"label":"","item":0,"grams":0,"kcal":0,"protein":0,"fat":0,"carbs":0}]}',
].join('\n');

const SCHEMA = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ['add', 'edit', 'delete', 'favorite', 'recipe', 'chat', 'none'] },
    days_ago: { type: 'integer' },
    time: { type: 'string' },
    items: { type: 'array', items: {
      type: 'object',
      properties: { name: { type: 'string' }, grams: { type: 'number' }, kcal: { type: 'number' },
        protein: { type: 'number' }, fat: { type: 'number' }, carbs: { type: 'number' }, pack_grams: { type: 'number' },
        parts: { type: 'array', items: { type: 'object',
          properties: { name: { type: 'string' }, grams: { type: 'number' }, kcal: { type: 'number' }, protein: { type: 'number' }, fat: { type: 'number' }, carbs: { type: 'number' } },
          required: ['name', 'grams', 'kcal', 'protein', 'fat', 'carbs'] } },
        per100: { type: 'object',
          properties: { kcal: { type: 'number' }, protein: { type: 'number' }, fat: { type: 'number' }, carbs: { type: 'number' } },
          required: ['kcal', 'protein', 'fat', 'carbs'] } },
      required: ['name', 'grams', 'kcal', 'protein', 'fat', 'carbs', 'pack_grams', 'parts', 'per100'],
    } },
    comment: { type: 'string' },
    basis: { type: 'string', enum: ['label', 'mixed', 'estimate'] },
    ate: { type: 'boolean' },
    meal: { type: 'string', enum: ['завтрак', 'обед', 'ужин', 'перекус', 'auto'] },
    target: { type: 'integer' },
    move_date: { type: 'string' },
    move_items: { type: 'array', items: { type: 'integer' } },
    recipe_name: { type: 'string' },
    cooked_grams: { type: 'number' },
    question: { type: 'string' },
    options: { type: 'array', items: {
      type: 'object',
      properties: { label: { type: 'string' }, item: { type: 'integer' }, grams: { type: 'number' }, kcal: { type: 'number' },
        protein: { type: 'number' }, fat: { type: 'number' }, carbs: { type: 'number' } },
      required: ['label', 'item', 'grams', 'kcal', 'protein', 'fat', 'carbs'],
    } },
  },
  required: ['action', 'days_ago', 'time', 'items', 'comment', 'basis', 'ate', 'meal', 'target', 'move_date', 'move_items', 'recipe_name', 'cooked_grams', 'question', 'options'],
};

function askGemini_(parts, meals, isReply, isNext) {
  let system = PROMPT;
  system += '\n\nСейчас ' + Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd HH:mm') + '.';
  if (meals && meals.length) {
    system += '\n\nЗаписи дневника: ' + JSON.stringify(meals.map(function (m, i) {
      return { number: i + 1, draft: !!m.draft, date: m.date, time: m.time, meal: m.type,
        items: m.items.map(function (x) { return { name: x.name, grams: x.grams, kcal: x.kcal, p: x.p, f: x.f, c: x.c, pack_grams: x.pack || 0,
          parts: x.parts && i >= meals.length - 6 ? x.parts.map(function (v) { return { name: v.name, grams: v.grams, kcal: v.kcal, protein: v.p, fat: v.f, carbs: v.c }; }) : undefined }; }) };
    })) + '\n' + (isReply ? 'Пользователь отвечает именно на эту запись, target = 1. Если он прислал этикетку или ещё одно фото того же продукта, это edit: уточни цифры, а не добавляй продукт второй раз.' : 'Последняя запись: number ' + meals.length + '.') + (isNext
        ? ' Это фото прислано сразу после неё. Если на нём этикетка, таблица КБЖУ, другая сторона упаковки или тот же продукт, это edit с target 1: уточни название, вес и КБЖУ (per100 с этикетки), второй раз продукт не добавляй. Если названия на фото не видно, оставь прежнее. Другой продукт, другой вкус, жирность или марка - это add. Сомневаешься - add.' : '');
  }
  const favs = favs_().slice(0, 60);
  if (favs.length) {
    system += '\n\nИзбранное пользователя. Если он называет продукт отсюда, бери эти данные и пересчитай на названный вес: ' +
      JSON.stringify(favs.map(function (x) { return { name: x.name, grams: x.grams, kcal: x.kcal, protein: x.p, fat: x.f, carbs: x.c }; }));
  }
  const usual = usual_(favs_());
  if (usual.length) {
    system += '\n\nОбычные порции пользователя по дневнику, в граммах: ' + JSON.stringify(usual) +
      '. Если новая еда - то же самое блюдо, а вес не назван и не виден на упаковке, бери обычную порцию, не задавай question о весе и коротко напиши об этом в comment. ' +
      'На фото порция явно больше или меньше - верь фото. Названный вес и избранное важнее. Для edit и recipe эти порции не используй.';
  }
  const talk = history_();
  if (talk.length) system += '\n\nНедавно вы разговаривали, твоя последняя реплика: ' + JSON.stringify(talk[talk.length - 1].a.slice(0, 500)) + '. Если сообщение её продолжает и не сообщает о съеденной еде, это chat.';
  return callGemini_(system, parts, SCHEMA);
}

function callGemini_(system, parts, schema, before) {
  // Следующие варианты - запасные, если модель не примет предыдущий.
  const formats = [
    { responseFormat: { text: { mimeType: 'application/json', schema: schema } } },
    { responseMimeType: 'application/json' },
  ];
  const wait = parts.some(function (x) { return x.inlineData; }) ? AI_WAIT_FILE : AI_WAIT;
  for (let m = 0; m < MODELS.length; m++) {
    if (usage_().out[MODELS[m]]) continue; // на сегодня уже кончилась
    if (m && RUN.status) status_(RUN.chat, 'Основная модель недоступна, спрашиваю запасную...');
    // Рабочий вариант помним, чтобы не слать файл дважды.
    const memo = 'format' + MODELS[m];
    const cache = CacheService.getScriptCache();
    const first = Number(cache.get(memo)) || 0;
    let again = m === 0; // основную при перегрузке пробуем ещё раз: она точнее запасных
    for (let f = first; f < formats.length; f++) {
      let code = 0;
      const began = Date.now();
      const left = Math.floor(RUN_LIMIT - (began - RUN.start) / 1000);
      if (left < 10) return null; // осталось время только на то, чтобы сообщить о сбое
      try {
        const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODELS[m] + ':generateContent', {
          method: 'post',
          contentType: 'application/json',
          headers: { 'x-goog-api-key': need_('GEMINI_KEY') },
          payload: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: (before || []).concat([{ role: 'user', parts: parts }]),
            generationConfig: formats[f],
          }),
          muteHttpExceptions: true,
          timeoutSeconds: Math.min(wait, left),
        });
        code = res.getResponseCode();
        RUN.ai += Date.now() - began;
        if (code === 200) {
          RUN.used.push(MODELS[m]);
          RUN.model = MODELS[m];
          if (f !== first) cache.put(memo, String(f), 21600);
          const out = JSON.parse(res.getContentText()).candidates[0].content.parts
            .filter(function (x) { return x.text && !x.thought; })
            .map(function (x) { return x.text; }).join('');
          return JSON.parse(out.replace(/^\s*```(?:json)?|```\s*$/g, ''));
        }
        if (code === 429) noteLimit_(MODELS[m], res.getContentText());
        console.warn(MODELS[m] + ': ' + code + ' ' + res.getContentText().slice(0, 300));
      } catch (err) {
        if (!code) RUN.ai += Date.now() - began;
        console.warn(MODELS[m] + ': сбой через ' + sec_(Date.now() - began) + ' с');
        logErr_(err);
      }
      if (code >= 500 && again) {
        again = false;
        if (RUN.status) status_(RUN.chat, 'Gemini перегружен, пробую ещё раз...');
        Utilities.sleep(2000);
        f--;
        continue;
      }
      if (code !== 400) break; // лимит или сбой: сразу к следующей модели
    }
  }
  return null;
}

/* ===== Таблица ===== */

function book_() {
  if (!RUN.book) RUN.book = SpreadsheetApp.openById(need_('SHEET_ID'));
  return RUN.book;
}

function ensureSheet_(ss, name, head, textCols) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  if (sh.getMaxColumns() < head.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length - sh.getMaxColumns());
  const top = sh.getRange(1, 1, 1, head.length);
  const now = top.getValues()[0];
  if (now.some(function (x) { return x === ''; })) { // новые столбцы в старой таблице
    top.setValues([now.map(function (x, i) { return x === '' ? head[i] : x; })]).setFontWeight('bold');
  }
  // Дата и время хранятся текстом, чтобы таблица не меняла их формат.
  sh.getRange(1, 1, sh.getMaxRows(), textCols).setNumberFormat('@');
  return sh;
}

function rows_(ss) {
  if (!RUN.rows) RUN.rows = readRows_(ss);
  return RUN.rows;
}

function readRows_(ss) {
  const sh = ss.getSheetByName(LOG_SHEET);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, LOG_HEAD.length).getValues().map(function (r, i) {
    const x = {
      row: i + 2, date: cell_(r[0], 'yyyy-MM-dd'), time: cell_(r[1], 'HH:mm'),
      name: String(r[2]), grams: num_(r[3]) || 0, kcal: num_(r[4]) || 0,
      p: num_(r[5]) || 0, f: num_(r[6]) || 0, c: num_(r[7]) || 0,
      source: String(r[8]), id: String(r[9]),
      type: mealName_(r[10]) || mealByTime_(cell_(r[1], 'HH:mm')),
    };
    const parts = readParts_(r[11], x);
    return parts ? Object.assign(x, { parts: parts }) : x;
  });
}

/** Понимает и ручной ввод: «27.12.2026», «27.12», «9:05». Непонятную дату возвращает пустой. */
function cell_(v, format) {
  if (v instanceof Date) return Utilities.formatDate(v, TIME_ZONE, format);
  const t = String(v).trim();
  const two = function (x) { return ('0' + x).slice(-2); };
  if (format === 'HH:mm') {
    const h = t.match(/^(\d{1,2})[:.](\d{2})/);
    return h ? two(h[1]) + ':' + h[2] : t;
  }
  const m = t.match(/^(\d{1,2})[.\/](\d{1,2})(?:[.\/](\d{4}|\d{2}))?\.?$/);
  const d = m ? (m[3] ? ('20' + m[3]).slice(-4) : day_(new Date(), 0).slice(0, 4)) + '-' + two(m[2]) + '-' + two(m[1]) : t;
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z')) ? d : '';
}

function mealName_(v) {
  const k = key_(v || '');
  return MEALS.filter(function (m) { return key_(m) === k; })[0] || '';
}

function mealByTime_(time) {
  const h = parseInt(time, 10);
  if (h >= 5 && h < 11) return 'Завтрак';
  if (h >= 11 && h < 16) return 'Обед';
  if (h >= 18 && h < 23) return 'Ужин';
  return 'Перекус';
}

/**
 * Меняет запись под одной блокировкой, чтобы быстрые нажатия не терялись.
 * fn правит запись и может вернуть ещё одну, отделённую от неё. Сначала пишем новое, потом убираем старое.
 */
function changeMeal_(id, fn) {
  return locked_(function () {
    RUN.favs = null;
    RUN.recipes = null;
    const meal = getMeal_(id);
    if (!meal) return null;
    if (meal.recipe) return changeRecipe_(meal, fn);
    if (meal.draft || meal.fav) {
      fn(meal);
      const x = meal.items[0];
      if (meal.draft) x ? setJson_('D_' + id, meal) : delProp_('D_' + id);
      else if (x) sheet_(FAV_SHEET).getRange(meal.row, 1, 1, 6).setValues([[x.name, x.grams, x.kcal, x.p, x.f, x.c]]);
      else {
        deleteRow_(sheet_(FAV_SHEET), meal.row);
        dropRecipe_(meal.id.slice(1));
      }
      RUN.favs = null;
      return meal;
    }
    const old = rows_(book_()).filter(function (x) { return x.id === id; });
    const extra = fn(meal);
    if (meal.items.length) addRows_(meal);
    if (extra) addRows_(extra);
    const sh = book_().getSheetByName(LOG_SHEET);
    old.reverse().forEach(function (x) { deleteRow_(sh, x.row); });
    RUN.rows = null;
    RUN.dirty = true;
    return meal;
  });
}

/** Запись по id, а без id - последняя добавленная. */
function findMeal_(id) {
  const all = rows_(book_());
  if (!id) {
    const withId = all.filter(function (r) { return r.id; });
    if (!withId.length) return null;
    id = withId[withId.length - 1].id;
  }
  const mine = all.filter(function (r) { return r.id === id; });
  if (!mine.length) return null;
  return {
    id: id, date: mine[0].date, time: mine[0].time, source: mine[0].source, type: mine[0].type,
    items: mine.map(function (r) { return { name: r.name, grams: r.grams, kcal: r.kcal, p: r.p, f: r.f, c: r.c, parts: r.parts }; }),
  };
}

function addMeal_(e) { locked_(function () { addRows_(e); }); }

function addRows_(e) {
  const ss = book_();
  const sh = ss.getSheetByName(LOG_SHEET);
  const data = e.items.map(function (i) {
    return [e.date, e.time, i.name, i.grams, i.kcal, i.p, i.f, i.c, e.source, e.id, e.type || mealByTime_(e.time), partsText_(i)];
  });
  const start = sh.getLastRow() + 1;
  const missing = start + data.length - 1 - sh.getMaxRows();
  if (missing > 0) sh.insertRowsAfter(sh.getMaxRows(), missing);
  sh.getRange(start, 1, data.length, 2).setNumberFormat('@');
  sh.getRange(start, 1, data.length, LOG_HEAD.length).setValues(data);
  RUN.rows = null;
  RUN.dirty = true;
}

/** Кнопка «Вернуть» под сообщением об удалении. Помним 6 часов. */
function undoKey_(meal, items) {
  const code = randomCode_().slice(0, 10);
  CacheService.getScriptCache().put('gone' + code, JSON.stringify({ id: meal.id, date: meal.date, time: meal.time, source: meal.source, type: meal.type, items: items || meal.items }), 21600);
  return { text: '↩️ Вернуть', callback_data: 'un:' + code };
}

function restoreMeal_(chatId, cb) {
  if (seen_(cb.data, 10)) return; // двойное нажатие
  const cache = CacheService.getScriptCache();
  const key = 'gone' + cb.data.split(':')[1];
  const e = JSON.parse(cache.get(key) || 'null');
  if (!e) return say_(chatId, 'Вернуть уже нельзя: прошло слишком много времени. Запишите еду заново.');
  const rest = findMeal_(e.id);
  if (rest && (rest.date !== e.date || rest.time !== e.time)) e.id = 'b' + randomCode_().slice(0, 10); // остальное успели перенести
  addMeal_(e);
  cache.remove(key);
  return sayMeal_(chatId, findMeal_(e.id), 'Вернул:', '', null, cb.message.message_id);
}

function deleteMeal_(id) { locked_(function () { deleteRows_(id); }); }

function deleteRows_(id) {
  const ss = book_();
  const sh = ss.getSheetByName(LOG_SHEET);
  rows_(ss).filter(function (r) { return r.id === id; }).reverse().forEach(function (r) { deleteRow_(sh, r.row); });
  RUN.rows = null;
  RUN.dirty = true;
}

function deleteRow_(sh, row) {
  // Последнюю незакреплённую строку удалить нельзя, поэтому добавляем пустую.
  if (sh.getMaxRows() <= 2) sh.insertRowsAfter(sh.getMaxRows(), 1);
  sh.deleteRow(row);
}

/** Пересобирает «Итоги», «Недели», графики и «Обзор». Норма прошлых дней сохраняется. */
function rebuildDays_(ss) {
  const sh = ss.getSheetByName(DAYS_SHEET);
  const last = sh.getLastRow();
  const old = {};
  if (last > 1) {
    sh.getRange(2, 1, last - 1, DAYS_HEAD.length).getValues().forEach(function (r) { old[cell_(r[0], 'yyyy-MM-dd')] = { norm: r[2], protein: r[7] }; });
  }
  const today = day_(new Date(), 0);
  const p = getJson_('PROFILE') || {};
  const now = { norm: p.target || '', protein: p.macros ? p.macros.p : '' };
  const groups = {};
  rows_(ss).forEach(function (r) {
    if (r.date) (groups[r.date] = groups[r.date] || []).push(r);
  });
  const days = Object.keys(groups).sort().map(function (d) {
    const n = d !== today && old[d] ? old[d] : now;
    return Object.assign({ date: d, norm: n.norm, protein: n.protein }, total_(groups[d]));
  });
  writeTable_(ss, DAYS_SHEET, days.slice().reverse().map(function (x) { // новые дни сверху
    return [x.date, x.kcal, x.norm, x.norm === '' ? '' : x.norm - x.kcal, x.p, x.f, x.c, x.protein, weekday_(x.date)];
  }), DAYS_HEAD.length);

  const body = { weight: dayValues_(WEIGHT_SHEET, 2, ss), waist: dayValues_(WEIGHT_SHEET, 3, ss) };
  writeTable_(ss, WEEKS_SHEET, weekRows_(days, body, today), HEADS[WEEKS_SHEET].length);
  updateCharts_(ss, days, body);
  updateView_(ss, days, body, groups[today] || [], p, today);
}

/** Заменяет все строки под шапкой. */
function writeTable_(ss, name, data, width) {
  const sh = ss.getSheetByName(name);
  if (!sh) return;
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, width).clearContent();
  if (!data.length) return;
  const missing = data.length + 1 - sh.getMaxRows();
  if (missing > 0) sh.insertRowsAfter(sh.getMaxRows(), missing);
  sh.getRange(2, 1, data.length, 1).setNumberFormat('@');
  sh.getRange(2, 1, data.length, width).setValues(data);
}

function weekday_(d) { return WEEKDAYS[new Date(d + 'T00:00:00Z').getUTCDay()]; }

function shiftDate_(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }

function monday_(d) { return shiftDate_(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7)); }

/** Среднее по непустым числам, иначе пустая строка. */
function mean_(list, digits) {
  const v = list.filter(function (x) { return typeof x === 'number' && !isNaN(x); });
  if (!v.length) return '';
  const k = Math.pow(10, digits || 0);
  return Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length * k) / k;
}

/** Сегодняшний день в средние не входит: он ещё не закончен. */
function weekRows_(days, body, today) {
  const weeks = {};
  const get = function (d) {
    const m = monday_(d);
    return weeks[m] = weeks[m] || { days: [], weight: [], waist: [] };
  };
  days.forEach(function (x) { if (x.date < today) get(x.date).days.push(x); });
  Object.keys(body.weight).forEach(function (d) { get(d).weight.push(body.weight[d]); });
  Object.keys(body.waist).forEach(function (d) { get(d).waist.push(body.waist[d]); });
  let prev = '';
  return Object.keys(weeks).sort().map(function (m) {
    const w = weeks[m];
    const of = function (k) { return mean_(w.days.map(function (x) { return x[k]; })); };
    const weight = mean_(w.weight, 1);
    const diff = weight !== '' && prev !== '' ? Math.round((weight - prev) * 10) / 10 : '';
    if (weight !== '') prev = weight;
    const end = shiftDate_(m, 6);
    return [short_(m) + ' - ' + short_(end) + '.' + end.slice(0, 4), w.days.length, of('kcal'), of('norm'), of('p'), of('protein'), weight, diff, mean_(w.waist, 1)];
  }).reverse();
}

function short_(d) { return d.slice(8) + '.' + d.slice(5, 7); }

/** Данные для графиков: последние 30 дней, пропуски остаются пустыми. */
function updateCharts_(ss, days, body) {
  const sh = ss.getSheetByName(CHART_SHEET);
  if (!sh) return;
  const byDate = {};
  days.forEach(function (x) { byDate[x.date] = x; });
  const val = function (o, d) { return o[d] === undefined ? '' : o[d]; };
  const out = [];
  for (let i = CHART_DAYS - 1; i >= 0; i--) {
    const d = day_(new Date(), -i);
    const x = byDate[d] || { kcal: '', norm: '', p: '', protein: '' };
    out.push([short_(d), x.kcal, x.norm, val(body.weight, d), x.p, x.protein, val(body.waist, d)]);
  }
  writeTable_(ss, CHART_SHEET, out, CHART_HEAD.length);
}

/** Лист «Обзор»: всё главное на одном экране. */
function updateView_(ss, days, body, eaten, p, today) {
  const sh = ss.getSheetByName(VIEW_SHEET);
  if (!sh) return;
  const m = p.macros || {};
  const s = total_(eaten);
  const line = function (name, have, norm) {
    return [name, have, norm || '', norm ? norm - have : '', norm ? bar_(have / norm) : ''];
  };
  const past = function (n) {
    const from = shiftDate_(today, -n);
    return days.filter(function (x) { return x.date >= from && x.date < today; });
  };
  const week = past(7);
  const month = past(30);
  const avg = function (name, k, norm) {
    const f = function (list) { return mean_(list.map(function (x) { return x[k]; })); };
    return [name, f(week), f(month), norm || '', ''];
  };
  const measure = function (name, v) {
    const d = Object.keys(v).sort();
    if (!d.length) return [name, '', '', '', ''];
    const last = v[d[d.length - 1]];
    return [name, last, v[d[0]], Math.round((last - v[d[0]]) * 10) / 10, 'с ' + short_(d[0]) + '.' + d[0].slice(0, 4)];
  };
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const blank = ['', '', '', '', ''];
  sh.getRange(1, 1, VIEW_ROWS, 5).setValues([
    ['Учёт калорий', '', '', '', ''],
    [Number(today.slice(8)) + ' ' + months[Number(today.slice(5, 7)) - 1] + ', ' + weekday_(today) + '. Обновлено в ' + Utilities.formatDate(new Date(), TIME_ZONE, 'HH:mm'), '', '', '', ''],
    blank,
    ['Сегодня', 'Съедено', 'Норма', 'Осталось', 'Прогресс'],
    line('Калории', s.kcal, p.target),
    line('Белки, г', s.p, m.p),
    line('Жиры, г', s.f, m.f),
    line('Углеводы, г', s.c, m.c),
    blank,
    ['Приёмы пищи сегодня', 'Ккал', 'Белки, г', '', 'Доля дня'],
  ].concat(MEALS.map(function (t) {
    const x = total_(eaten.filter(function (r) { return r.type === t; }));
    return [t, x.kcal, x.p, '', x.kcal ? bar_(x.kcal / s.kcal) : ''];
  }), [
    blank,
    ['В среднем за день', '7 дней', '30 дней', 'Норма', ''],
    avg('Калории', 'kcal', p.target),
    avg('Белки, г', 'p', m.p),
    avg('Жиры, г', 'f', m.f),
    avg('Углеводы, г', 'c', m.c),
    ['Дней с записями', week.length, month.length, '', 'без сегодняшнего'],
    blank,
    ['Тело', 'Сейчас', 'В начале', 'Изменение', ''],
    measure('Вес, кг', body.weight),
    measure('Талия, см', body.waist),
  ]));
}

function bar_(share) {
  const n = Math.max(0, Math.min(10, Math.round(share * 10)));
  return '█'.repeat(n) + '░'.repeat(10 - n) + '  ' + Math.round(share * 100) + '%';
}

/* ===== Оформление ===== */

const VIEW_ROWS = 25;
const VIEW_HEADS = [4, 10, 16, 23]; // строки-заголовки на «Обзоре»
const CHART_HEAD = ['День', 'Ккал', 'Норма', 'Вес, кг', 'Белки, г', 'Норма белка, г', 'Талия, см'];
const STYLE = '2'; // чтобы повторный setup не затирал ваше оформление
const COLOR = { main: '#2f6b4f', soft: '#e4efe8', text: '#1f2933', muted: '#6b7280', over: '#b45309', bar: '#7fb79a' };

function decorate_(ss) {
  let view = ss.getSheetByName(VIEW_SHEET);
  const isNew = !view;
  if (isNew) view = ss.insertSheet(VIEW_SHEET);
  ensureSheet_(ss, CHART_SHEET, CHART_HEAD, 1);
  if (isNew || prop_('STYLE') !== STYLE) styleView_(ss, view);
  rebuildDays_(ss);
  makeCharts_(ss, view);
  if (prop_('PARTS_STYLE') !== '1') {
    const sh = ss.getSheetByName(LOG_SHEET);
    sh.getRange(1, 12, 1, 1).setBackground(COLOR.main).setFontColor('#ffffff');
    sh.hideColumns(12);
    setProp_('PARTS_STYLE', '1');
  }
  if (prop_('RECIPE_STYLE') !== '1') {
    const sh = sheet_(RECIPE_SHEET);
    [200, 220, 75, 75, 80, 80, 100, 130, 60].forEach(function (px, i) { sh.setColumnWidth(i + 1, px); });
    sh.getRange(1, 1, 1, 9).setBackground(COLOR.main).setFontColor('#ffffff').setFontWeight('bold').setWrap(true);
    sh.hideColumns(9);
    setProp_('RECIPE_STYLE', '1');
  }
  if (prop_('STYLE') === STYLE) return;

  const widths = {};
  widths[LOG_SHEET] = [95, 65, 260, 75, 75, 80, 80, 100, 95, 60, 120];
  widths[DAYS_SHEET] = [95, 75, 75, 85, 80, 80, 100, 120, 60];
  widths[WEEKS_SHEET] = [165, 130, 120, 75, 80, 120, 80, 150, 90];
  widths[FAV_SHEET] = [260, 90, 75, 80, 80, 100, 60];
  widths[WEIGHT_SHEET] = [95, 85, 90];
  Object.keys(widths).forEach(function (name) {
    const sh = ss.getSheetByName(name);
    const w = widths[name];
    w.forEach(function (px, i) { sh.setColumnWidth(i + 1, px); });
    sh.getRange(1, 1, sh.getMaxRows(), w.length).setFontColor(COLOR.text).setVerticalAlignment('middle');
    if (!sh.getBandings().length) sh.getRange(1, 1, sh.getMaxRows(), w.length).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
    sh.getRange(1, 1, 1, w.length).setBackground(COLOR.main).setFontColor('#ffffff').setFontWeight('bold').setWrap(true);
    sh.setTabColor(name === DAYS_SHEET || name === WEEKS_SHEET ? COLOR.bar : null);
  });

  const log = ss.getSheetByName(LOG_SHEET);
  log.hideColumns(10); // служебный ID
  log.getRange(2, 11, log.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(MEALS, true).setAllowInvalid(true).build());
  ss.getSheetByName(FAV_SHEET).hideColumns(7);

  const days = ss.getSheetByName(DAYS_SHEET);
  const rule = SpreadsheetApp.newConditionalFormatRule;
  days.setConditionalFormatRules([
    rule().whenNumberLessThan(0).setFontColor(COLOR.over).setRanges([days.getRange('D2:D')]).build(),
    // Без разделителей аргументов: в разных странах они разные.
    rule().whenFormulaSatisfied('=($H2>0)*($E2>=$H2)').setFontColor(COLOR.main).setBold(true).setRanges([days.getRange('E2:E')]).build(),
  ]);
  ss.getSheetByName(WEEKS_SHEET).getRange('G2:I').setNumberFormat('0.0');
  ss.getSheetByName(WEIGHT_SHEET).getRange('B2:C').setNumberFormat('0.0');

  // Эти листы считает скрипт: при ручной правке Google предупредит.
  [VIEW_SHEET, DAYS_SHEET, WEEKS_SHEET].forEach(function (name) {
    const sh = ss.getSheetByName(name);
    if (!sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) sh.protect().setDescription('Считается автоматически').setWarningOnly(true);
  });
  setProp_('STYLE', STYLE);
}

function styleView_(ss, sh) {
  sh.clear();
  [190, 95, 95, 95, 190, 30].forEach(function (px, i) { sh.setColumnWidth(i + 1, px); });
  sh.setHiddenGridlines(true);
  sh.setTabColor(COLOR.main);
  sh.getRange(1, 1, VIEW_ROWS + 1, 5).setFontColor(COLOR.text).setFontSize(11).setVerticalAlignment('middle');
  sh.getRange(1, 1, VIEW_ROWS + 1, 1).setNumberFormat('@');
  sh.getRange(1, 5, VIEW_ROWS + 1, 1).setNumberFormat('@').setFontColor(COLOR.main);
  sh.getRange(1, 2, VIEW_ROWS + 1, 3).setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange(24, 2, 2, 3).setNumberFormat('0.0');
  sh.getRange(1, 1, 1, 1).setFontSize(20).setFontWeight('bold').setFontColor(COLOR.main);
  sh.getRange(2, 1, 1, 1).setFontColor(COLOR.muted);
  VIEW_HEADS.forEach(function (row) {
    sh.getRange(row, 1, 1, 5).setBackground(COLOR.soft).setFontWeight('bold').setFontColor(COLOR.main);
  });
  sh.getRange(5, 1, 2, 4).setFontWeight('bold').setFontSize(13); // калории и белок - главное
  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(0).setFontColor(COLOR.over).setRanges([sh.getRange('D5:D5')]).build(),
  ]);
  ss.setActiveSheet(sh);
  ss.moveActiveSheet(1);
}

function makeCharts_(ss, view) {
  const data = ss.getSheetByName(CHART_SHEET);
  data.getCharts().forEach(function (c) { data.removeChart(c); }); // раньше графики были здесь
  data.hideSheet();
  const fresh = !view.getCharts().length;
  if (!fresh && prop_('CHARTS') === '2') return;
  const n = CHART_DAYS + 1;
  const add = function (title, row, type, col, width, series) {
    view.insertChart(view.newChart().setChartType(type).setNumHeaders(1).setPosition(row, 7, 0, 0)
      .addRange(data.getRange(1, 1, n, 1)).addRange(data.getRange(1, col, n, width))
      .setOption('title', title).setOption('width', 760).setOption('height', 300)
      .setOption('legend', { position: 'bottom' }).setOption('interpolateNulls', true).setOption('series', series).build());
  };
  const bars = { 0: { type: 'bars', color: COLOR.bar }, 1: { type: 'line', color: COLOR.over } };
  if (fresh) {
    add('Калории за 30 дней', 1, Charts.ChartType.COMBO, 2, 2, bars);
    add('Белок за 30 дней, г', 16, Charts.ChartType.COMBO, 5, 2, bars);
    add('Вес за 30 дней, кг', 31, Charts.ChartType.LINE, 4, 1, { 0: { color: COLOR.main, pointSize: 6 } });
  }
  add('Талия за 30 дней, см', 46, Charts.ChartType.LINE, 7, 1, { 0: { color: COLOR.over, pointSize: 6 } });
  setProp_('CHARTS', '2');
}

/** Срабатывает сам, когда вы правите «Дневник» или «Вес» руками. */
function onEdit(e) {
  if (e && e.range && e.range.getSheet().getName() === RECIPE_SHEET) { // состав поправили руками: пересчитываем порцию в избранном
    RUN = newRun_();
    RUN.book = e.source;
    Object.keys(recipes_()).forEach(function (id) { syncFav_(recipes_()[id]); });
  }
  if (e && e.range && [LOG_SHEET, WEIGHT_SHEET].indexOf(e.range.getSheet().getName()) >= 0) rebuildDays_(e.source);
}

/* ===== Тексты с итогами ===== */

function total_(items) {
  const s = { kcal: 0, p: 0, f: 0, c: 0 };
  items.forEach(function (i) { s.kcal += i.kcal; s.p += i.p; s.f += i.f; s.c += i.c; });
  Object.keys(s).forEach(function (k) { s[k] = Math.round(s[k]); });
  return s;
}

function dayLine_(date) {
  const s = total_(rows_(book_()).filter(function (r) { return r.date === date; }));
  const label = date === day_(new Date(), 0) ? 'За сегодня' : 'За ' + date.split('-').reverse().slice(0, 2).join('.');
  const p = getJson_('PROFILE') || {};
  if (!p.target) return label + ': ' + b_(fmt_(s.kcal) + ' ккал') + ' · ' + bju_(s);
  return label + ' съедено ' + fmt_(s.kcal) + ' из ' + fmt_(p.target) + ' ккал' + (p.macros ? ', белка ' + s.p + ' из ' + p.macros.p + ' г' : '') + '\n' + leftText_(s, p, date < day_(new Date(), 0));
}

/** Сколько осталось калорий и белка: это две главные цифры. past - день прошёл, «осталось» уже не скажешь. */
function leftText_(s, p, past) {
  const left = p.target - s.kcal;
  const need = p.macros ? p.macros.p - s.p : 0;
  const parts = [];
  if (left > 0) parts.push(b_(fmt_(left) + ' ккал'));
  if (need > 0) parts.push(b_(need + ' г белка'));
  return (left < 0 ? 'Выше ориентира на ' + b_(fmt_(-left) + ' ккал') + (noAdvice_(p) ? '' : ', важнее среднее за неделю') + (parts.length ? '\n' : '') : '') +
    (parts.length ? (past ? 'Меньше ориентира на ' : 'Осталось: ') + parts.join(' и ') : '') + (p.macros && need <= 0 ? (left === 0 ? '' : '\n') + 'Белок набран 👍' : '');
}

/** День со стрелками. messageId - перелистнуть на месте. */
function showDay_(chatId, date, messageId) {
  const today = day_(new Date(), 0);
  const all = rows_(book_());
  const go = function (d, text) { return { text: text || weekday_(d) + ' ' + short_(d), callback_data: 'day:' + d }; };
  const prev = shiftDate_(date, -1);
  const next = shiftDate_(date, 1);
  const nav = [];
  if (all.some(function (r) { return r.date && r.date < date; })) nav.push(go(prev, '← ' + weekday_(prev) + ' ' + short_(prev)));
  if (next < today) nav.push(go(next, weekday_(next) + ' ' + short_(next) + ' →'));
  if (date < today) nav.push(go(today, 'Сегодня →'));
  const keys = nav.length ? [nav] : [];
  const waiting = date === today ? waiting_().length : 0; // без них калории за день занижены
  if (waiting) keys.unshift([open_('⏳ Ещё не записано: ' + waiting, 'drafts')]);
  if (all.some(function (r) { return r.id && r.date === date; })) keys.push([{ text: '🔍 Продукты', callback_data: 'e:' + date + ':1' }]);
  if (date < today) keys.push([{ text: '➕ Добавить на этот день', callback_data: 'ad:' + date }]);
  const text = dayText_(date);
  if (!messageId) return say_(chatId, text, keys);
  return tg_('editMessageText', { chat_id: chatId, message_id: messageId, text: text, reply_markup: { inline_keyboard: keys } });
}

function dayText_(date) {
  const today = day_(new Date(), 0);
  const list = rows_(book_()).filter(function (r) { return r.date === date; });
  const name = weekday_(date) + ' ' + short_(date);
  const title = b_(date === today ? 'Сегодня, ' + name : date === shiftDate_(today, -1) ? 'Вчера, ' + name : name);
  if (!list.length) return title + '\n\n' + (date === today ? 'Записей пока нет.' : 'Записей нет.');
  const s = total_(list);
  const p = getJson_('PROFILE') || {};
  const m = p.macros;
  const of = function (name, k) { return name + ' ' + s[k] + (m ? '/' + m[k] : ''); };
  const lines = [title, ''];
  if (p.target) lines.push(bar_(s.kcal / p.target));
  lines.push(b_(fmt_(s.kcal)) + (p.target ? ' из ' + fmt_(p.target) : '') + ' ккал', [of('Б', 'p'), of('Ж', 'f'), of('У', 'c')].join(' · '));
  if (p.target) lines.push(leftText_(s, p, date < today));
  MEALS.forEach(function (type) {
    const part = list.filter(function (r) { return r.type === type; }).sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; });
    if (!part.length) return;
    // Время одно на всех - пишем его в заголовке, чтобы не повторять.
    const one = part.every(function (r) { return r.time === part[0].time; });
    lines.push('', ICONS[type] + ' ' + b_(type + (one ? ', ' + part[0].time : '') + ' · ' + fmt_(total_(part).kcal) + ' ккал'),
      quote_(part.map(function (r) { return itemText_(r, one ? '' : r.time, true); }).join('\n\n')));
  });
  return lines.join('\n');
}

/** Среднее - без сегодняшнего дня, как и на листе «Обзор»: он ещё не закончен. */
function weekText_() {
  const today = day_(new Date(), 0);
  const from = shiftDate_(today, -7);
  const list = rows_(book_()).filter(function (r) { return r.date >= from && r.date <= today; });
  const days = {};
  list.forEach(function (r) { (days[r.date] = days[r.date] || []).push(r); });
  if (!list.length) return 'За последние 7 дней записей нет.';
  const lines = Object.keys(days).sort().map(function (d) {
    const t = total_(days[d]);
    return b_(weekday_(d) + ' ' + short_(d) + ' · ' + fmt_(t.kcal) + ' ккал') + (d === today ? ' (пока)' : '') + '\n' + bju_(t);
  });
  const past = list.filter(function (r) { return r.date < today; });
  const n = Object.keys(days).filter(function (d) { return d < today; }).length;
  const top = b_('Последние 7 дней') + '\n' + quote_(lines.join('\n\n')) + '\n';
  if (!n) return top + 'Среднее появится завтра: сегодняшний день ещё не закончен.';
  const s = total_(past);
  const p = getJson_('PROFILE') || {};
  const diff = weekDiff_();
  return top + b_('В среднем за день') + ' (' + n + ' дн., без сегодняшнего)\n' + b_(fmt_(s.kcal / n) + ' ккал') + (p.target ? ' при норме ' + fmt_(p.target) : '') +
    '\nБелки ' + Math.round(s.p / n) + ' г' + (p.macros ? ' при норме ' + p.macros.p : '') + '\nЖиры ' + Math.round(s.f / n) + ' г, углеводы ' + Math.round(s.c / n) + ' г' + (diff ? '\n\n' + diff : '');
}

function names_(meal) {
  return meal.items.map(function (i) { return i.name; }).join(', ');
}

/* ===== Оформление сообщений ===== */

// Жирный текст и блоки помечаются служебными символами, а в HTML превращаются перед отправкой.
// Так названия продуктов с символами < и & ничего не ломают.
function b_(x) { return '\u0001' + x + '\u0002'; }
function quote_(x) { return '\u0003' + x + '\u0004'; }
function plain_(t) { return String(t).replace(/[\u0001-\u0004]/g, ''); }
function html_(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\u0001/g, '<b>').replace(/\u0002/g, '</b>').replace(/\u0003/g, '<blockquote>').replace(/\u0004/g, '</blockquote>');
}

/* ===== Мелочи ===== */

function tg_(method, body) {
  if (method === 'editMessageText') CacheService.getScriptCache().put('own' + body.message_id, '-', 21600); // card_ потом впишет владельца
  if (body.text && plain_(body.text) !== body.text) {
    const nice = tg_(method, Object.assign({}, body, { text: html_(body.text), parse_mode: 'HTML' }));
    return nice || tg_(method, Object.assign({}, body, { text: plain_(body.text) })); // лучше без оформления, чем никак
  }
  try {
    const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + need_('BOT_TOKEN') + '/' + method, {
      method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true, timeoutSeconds: TG_WAIT,
    });
    const r = JSON.parse(res.getContentText());
    if (r.ok) return r.result;
    if (/not modified/.test(r.description || '')) return true; // то же самое уже на экране
    console.warn('Telegram ' + method + ': ' + r.description);
  } catch (err) {
    logErr_(err);
  }
  return null;
}

/** Сразу показывает, что запрос принят. Потом это же сообщение превратится в ответ. */
function status_(chatId, text) {
  const body = { chat_id: chatId, text: '⏳ ' + text };
  RUN.chat = chatId;
  if (RUN.status) {
    tg_('editMessageText', Object.assign({ message_id: RUN.status }, body));
  } else {
    const m = tg_('sendMessage', body);
    RUN.status = (m && m.message_id) || null;
  }
}

function say_(chatId, text, keyboard, menu) {
  const body = { chat_id: chatId, text: text };
  if (keyboard) body.reply_markup = { inline_keyboard: keyboard };
  else if (menu) {
    body.reply_markup = { resize_keyboard: true, is_persistent: true,
      keyboard: [Object.keys(MENU).slice(0, 3), Object.keys(MENU).slice(3)].map(function (row) {
        return row.map(function (t) { return { text: t }; });
      }) };
  }
  if (RUN.status && !menu) { // ответ на месте «Разбираю...»
    const id = RUN.status;
    RUN.status = null;
    const done = tg_('editMessageText', Object.assign({ message_id: id }, body));
    if (done) return done;
  }
  return tg_('sendMessage', body);
}

/*
 * Когда новое сообщение, а когда правка старого:
 * - вы написали или прислали фото - ответ новым сообщением внизу;
 * - вы нажали кнопку - меняется то же сообщение;
 * - из списка (/fav, /drafts, /recipe, /repeat, помощь, норма) открываем на его месте, назад - кнопкой «←»;
 * - новое после кнопки - только если бот ждёт текст (тогда с кнопкой «Отмена») или это вечерние итоги;
 * - у каждой записи одна живая карточка: появилась новая - прежняя убирается.
 */

/** Показывает карточку записи и убирает её прежние копии. keep - копии не трогать (просто просмотр). */
function card_(chatId, id, text, rows, messageId, keep) {
  if (messageId) RUN.status = null; // место занято карточкой, следующий ответ пойдёт отдельно
  let res = messageId ? tg_('editMessageText', { chat_id: chatId, message_id: messageId, text: text, reply_markup: { inline_keyboard: rows } }) : null;
  const mine = res ? messageId : ((res = say_(chatId, text, rows)) || {}).message_id;
  if (!mine) return res;
  if (!keep) dropCards_(chatId, id, mine);
  const cache = CacheService.getScriptCache();
  const list = JSON.parse(cache.get('card' + id) || '[]').filter(function (n) { return n !== mine; }).concat([mine]);
  cache.put('card' + id, JSON.stringify(list.slice(-10)), 21600);
  cache.put('own' + mine, id, 21600);
  return res;
}

/** Убирает карточки записи, кроме except. Помним их 6 часов. */
function dropCards_(chatId, id, except) {
  const cache = CacheService.getScriptCache();
  const own = function (n) { const o = cache.get('own' + n); return !o || o === id; }; // сообщение могло стать списком или чужой карточкой
  const list = JSON.parse(cache.get('card' + id) || '[]');
  if (!list.length) return;
  list.forEach(function (n) { if (n !== except && own(n)) drop_(chatId, n); });
  cache.remove('card' + id);
}

/** Удаляет своё сообщение. Если уже нельзя, хотя бы снимает кнопки. */
function drop_(chatId, messageId) {
  if (!messageId) return;
  if (!tg_('deleteMessage', { chat_id: chatId, message_id: messageId })) tg_('editMessageReplyMarkup', { chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } });
}

/** Скачивает все файлы разом. Если не вышел хоть один, возвращает null. */
function download_(ids) {
  const api = 'https://api.telegram.org/';
  const bot = 'bot' + need_('BOT_TOKEN') + '/';
  const info = UrlFetchApp.fetchAll(ids.map(function (id) {
    return { url: api + bot + 'getFile?file_id=' + encodeURIComponent(id), muteHttpExceptions: true, timeoutSeconds: TG_WAIT };
  })).map(function (res) { return JSON.parse(res.getContentText()); });
  if (!info.every(function (x) { return x.ok && x.result.file_path; })) return null;
  const files = UrlFetchApp.fetchAll(info.map(function (x) {
    return { url: api + 'file/' + bot + x.result.file_path, muteHttpExceptions: true, timeoutSeconds: TG_WAIT * 2 };
  }));
  if (!files.every(function (x) { return x.getResponseCode() === 200; })) return null;
  return files.map(function (x) { return x.getContent(); });
}

/** Не вкладывать друг в друга: внутренний вызов снял бы блокировку внешнего. */
function locked_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  RUN.rows = null; // пока ждали очереди, другое сообщение могло что-то записать
  RUN.props = null;
  try {
    const result = fn();
    if (RUN.book) SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/** true, если такое уже было за последние seconds секунд (по умолчанию 6 часов). */
function seen_(key, seconds) {
  return locked_(function () {
    const cache = CacheService.getScriptCache();
    if (cache.get(key)) return true;
    cache.put(key, '1', seconds || 21600);
    return false;
  });
}

function logErr_(err) {
  const token = prop_('BOT_TOKEN');
  const s = String((err && err.stack) || err);
  console.error(token ? s.split(token).join('***') : s);
}

function props_() { return PropertiesService.getScriptProperties(); }
function prop_(k) {
  if (!RUN.props) RUN.props = props_().getProperties();
  return String(RUN.props[k] || '').trim();
}
function setProp_(k, v) {
  props_().setProperty(k, v);
  if (RUN.props) RUN.props[k] = v;
}
function delProp_(k) {
  props_().deleteProperty(k);
  if (RUN.props) delete RUN.props[k];
}
function need_(k) {
  const v = prop_(k);
  if (!v) throw new Error('Не заполнено свойство скрипта ' + k);
  return v;
}
function getJson_(k) { const v = prop_(k); return v ? JSON.parse(v) : null; }
function setJson_(k, v) { setProp_(k, JSON.stringify(v)); }
function randomCode_() { return Utilities.getUuid().replace(/-/g, ''); }
function day_(date, shift) { return Utilities.formatDate(new Date(date.getTime() + shift * 86400000), TIME_ZONE, 'yyyy-MM-dd'); }
function num_(v) {
  if (typeof v === 'number') return v;
  const m = String(v === undefined || v === null ? '' : v).replace(',', '.').match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
}
function key_(s) { return String(s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }
function cut_(t, n) { return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; }
function kg_(n) { return String(n).replace('.', ',') + ' кг'; }
function fmt_(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ' '); }