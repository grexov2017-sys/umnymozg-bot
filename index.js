// Умный мозг — Telegram бот для Render (финальная версия)
const TelegramBot = require('node-telegram-bot-api');
const http = require('http');

// ==================== НАСТРОЙКИ ====================
const BOT_TOKEN = '9157474340:AAHIV42PA7nVLMvu-iXTkGAHi3mWCwZ0jmM';
const OWNER_CHAT = 1250013071;
const OZON_PHONE = '+79137962374';
const GREETING = 'Здравствуйте, я бот умного мозга. Чем могу помочь?';

// ========== HTTP-СЕРВЕР (чтобы Render считал сервис живым) ==========
const PORT = process.env.PORT || 10000;
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Bot is alive');
}).listen(PORT, '0.0.0.0', () => {
  console.log('🌐 HTTP-сервер слушает порт ' + PORT);
});

// ==================== ИНИЦИАЛИЗАЦИЯ БОТА ====================
const bot = new TelegramBot(BOT_TOKEN, { polling: false });

bot.on('error', (err) => console.error('Bot error:', err));
bot.on('polling_error', (err) => console.error('Polling error:', err));

bot.deleteWebHook()
  .then(() => {
    console.log('✅ Старый webhook удалён');
    return bot.startPolling();
  })
  .then(() => console.log('🤖 Бот Умный мозг запущен и работает!'))
  .catch((err) => console.error('Ошибка старта:', err));

// ==================== СОСТОЯНИЯ ====================
const userStates = {};
function setState(chatId, state) {
  userStates[chatId] = Object.assign({}, state, { timestamp: Date.now() });
}
function getState(chatId) {
  const state = userStates[chatId];
  if (!state) return null;
  if (Date.now() - state.timestamp > 300000) { delete userStates[chatId]; return null; }
  return state;
}
function clearState(chatId) { delete userStates[chatId]; }
function parseAmount(text) {
  const match = String(text).match(/\d+/);
  if (!match) return null;
  const amount = parseInt(match[0], 10);
  return (amount >= 1 && amount <= 1000000) ? amount : null;
}

// ==================== КЛАВИАТУРЫ ====================
function menuKeyboard() {
  return { reply_markup: { inline_keyboard: [
    [{ text: '💬 Решить мой вопрос', callback_data: 'act_help' },
     { text: '⭐ Оставить отзыв', callback_data: 'act_review' }],
    [{ text: '💝 Поддержать проект', callback_data: 'act_support' }]
  ]}};
}
function ratingKeyboard() {
  return { reply_markup: { inline_keyboard: [[
    { text: '★', callback_data: 'rate_1' },
    { text: '★★', callback_data: 'rate_2' },
    { text: '★★★', callback_data: 'rate_3' },
    { text: '★★★★', callback_data: 'rate_4' },
    { text: '★★★★★', callback_data: 'rate_5' }
  ]]}};
}
function paidKeyboard() {
  return { reply_markup: { inline_keyboard: [[
    { text: '✅ Перевёл', callback_data: 'paid_yes' },
    { text: '✖ Отмена', callback_data: 'paid_no' }
  ]]}};
}

// ==================== ТЕКСТ ====================
bot.on('text', async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text.trim();
  const low = text.toLowerCase();

  if (low === '/start' || low === '/help') {
    clearState(chatId);
    await bot.sendMessage(chatId, '<b>' + GREETING + '</b>\n\nВыберите действие:',
      Object.assign({ parse_mode: 'HTML' }, menuKeyboard()));
    return;
  }
  if (low === '/cancel') {
    clearState(chatId);
    await bot.sendMessage(chatId, 'Ок, операция отменена.', menuKeyboard());
    return;
  }
  if (low === '/privacy') {
    await bot.sendMessage(chatId, 'Данные хранятся только на устройстве игрока.');
    return;
  }

  const state = getState(chatId);

  if (!state) {
    await bot.sendMessage(chatId, '<b>' + GREETING + '</b>\n\nВыберите действие:',
      Object.assign({ parse_mode: 'HTML' }, menuKeyboard()));
    return;
  }

  if (state.mode === 'WAIT_AMOUNT') {
    const amount = parseAmount(text);
    if (amount !== null) {
      setState(chatId, { mode: 'CONFIRM_PAYMENT', amount: amount });
      await sendSupportInfo(chatId, amount);
    } else {
      await bot.sendMessage(chatId, 'Введите сумму числом, например: <code>100</code>', { parse_mode: 'HTML' });
    }
    return;
  }

  if (state.mode === 'CONFIRM_PAYMENT') {
    const newAmt = parseAmount(text);
    if (newAmt !== null) {
      setState(chatId, { mode: 'CONFIRM_PAYMENT', amount: newAmt });
      await sendSupportInfo(chatId, newAmt);
    } else {
      await bot.sendMessage(chatId, 'Нажмите ✅ Перевёл или введите новую сумму.');
    }
    return;
  }

  if (state.mode === 'REVIEW_TEXT') {
    setState(chatId, { mode: 'REVIEW_RATE', text: text });
    await bot.sendMessage(chatId, 'Спасибо! Оцените игру звёздами:', ratingKeyboard());
    return;
  }

  if (state.mode === 'HELP_QUESTION') {
    clearState(chatId);
    await bot.sendMessage(OWNER_CHAT, '❓ Вопрос от игрока (chat ' + chatId + ')\n\n' + text);
    await bot.sendMessage(chatId, '✅ Передал разработчику.');
    return;
  }

  clearState(chatId);
  await bot.sendMessage(chatId, '<b>' + GREETING + '</b>\n\nВыберите действие:',
    Object.assign({ parse_mode: 'HTML' }, menuKeyboard()));
});

// ==================== ФОТО ====================
bot.on('photo', async (msg) => {
  const chatId = msg.chat.id;
  const state = getState(chatId);
  if (state && state.mode === 'HELP_QUESTION') {
    const photoId = msg.photo[msg.photo.length - 1].file_id;
    await bot.sendPhoto(OWNER_CHAT, photoId, { caption: '📷 Скриншот от игрока ' + chatId });
    await bot.sendMessage(chatId, '📷 Получено, передал.');
    clearState(chatId);
  } else {
    await bot.sendMessage(chatId, 'Скриншот можно прислать после кнопки «Решить мой вопрос».');
  }
});

// ==================== КНОПКИ ====================
bot.on('callback_query', async (callback) => {
  const chatId = callback.message.chat.id;
  const data = callback.data;

  await bot.answerCallbackQuery(callback.id).catch(() => {});

  if (data === 'act_help') {
    setState(chatId, { mode: 'HELP_QUESTION' });
    await bot.sendMessage(chatId, 'Напишите ваш вопрос или опишите проблему:');
    return;
  }
  if (data === 'act_review') {
    setState(chatId, { mode: 'REVIEW_TEXT' });
    await bot.sendMessage(chatId, 'Напишите отзыв об игре:');
    return;
  }
  if (data === 'act_support') {
    setState(chatId, { mode: 'WAIT_AMOUNT' });
    await bot.sendMessage(chatId, '💝 Поддержать проект\nВведите сумму в рублях (например 100):');
    return;
  }
  if (data.indexOf('rate_') === 0) {
    const stars = parseInt(data.split('_')[1], 10);
    const state = getState(chatId);
    clearState(chatId);
    await bot.sendMessage(OWNER_CHAT, '📝 Черновик отзыва (' + stars + '★):\n' + (state && state.text ? state.text : 'Без текста'));
    await bot.sendMessage(chatId, 'Спасибо! Передано разработчику.');
    return;
  }
  if (data === 'paid_yes') {
    const st2 = getState(chatId);
    clearState(chatId);
    await bot.sendMessage(OWNER_CHAT, '💝 Игрок заявил перевод.\nChat: ' + chatId + '\nСумма: ' + (st2 ? st2.amount : 0) + ' ₽');
    await bot.sendMessage(chatId, 'Спасибо за поддержку! 🧠💐');
    return;
  }
  if (data === 'paid_no') {
    clearState(chatId);
    await bot.sendMessage(chatId, 'Ок.', menuKeyboard());
    return;
  }
});

// ==================== ОПЛАТА ====================
async function sendSupportInfo(chatId, amount) {
  const info = '💝 <b>Поддержать проект</b>\n\n' +
    'Сумма: <b>' + amount + ' ₽</b>\n\n' +
    'Переведите через СБП на Ozon Банк:\n<code>' + OZON_PHONE + '</code>\n\n' +
    'Как перевести:\n1. Откройте приложение банка.\n2. Перевод по номеру телефона.\n' +
    '3. Введите номер выше.\n4. Сумма ' + amount + ' ₽.\n\n' +
    'После
