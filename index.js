// Умный мозг — Telegram бот (Версия для Render)
const TelegramBot = require('node-telegram-bot-api');

// ==================== НАСТРОЙКИ ====================
const BOT_TOKEN = '9157474340:AAHIV42PA7nVLMvu-iXTkGAHi3mWCwZ0jmM';
const OWNER_CHAT = 1250013071;
const OZON_PHONE = '+79137962374';
const GREETING = 'Здравствуйте, я бот умного мозга. Чем могу помочь?';

// ==================== ИНИЦИАЛИЗАЦИЯ БОТА ====================
const bot = new TelegramBot(BOT_TOKEN, { polling: true });
   // Автоматически удаляем старый webhook (иначе polling не запустится)
   bot.deleteWebHook().then(() => console.log('✅ Webhook удалён, polling запущен'));

   // Защита от падений: логируем ошибки вместо аварийного завершения
   bot.on('error', (err) => console.error('Bot error:', err));
   bot.on('polling_error', (err) => console.error('Polling error:', err));

// Хранилище состояний пользователей
const userStates = {};

// ==================== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ====================
function setState(chatId, state) {
  userStates[chatId] = { ...state, timestamp: Date.now() };
}

function getState(chatId) {
  const state = userStates[chatId];
  if (!state) return null;
  // Если прошло больше 5 минут — сбрасываем состояние
  if (Date.now() - state.timestamp > 300000) {
    delete userStates[chatId];
    return null;
  }
  return state;
}

function clearState(chatId) {
  delete userStates[chatId];
}

function parseAmount(text) {
  const match = String(text).match(/\d+/);
  if (!match) return null;
  const amount = parseInt(match[0], 10);
  return (amount >= 1 && amount <= 1000000) ? amount : null;
}

// ==================== КЛАВИАТУРЫ ====================
function menuKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '💬 Решить мой вопрос', callback_data: 'act_help' },
          { text: '⭐ Оставить отзыв', callback_data: 'act_review' }
        ],
        [{ text: '💝 Поддержать проект', callback_data: 'act_support' }]
      ]
    }
  };
}

function ratingKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [[
        { text: '★', callback_data: 'rate_1' },
        { text: '★★', callback_data: 'rate_2' },
        { text: '★★★', callback_data: 'rate_3' },
        { text: '★★★★', callback_data: 'rate_4' },
        { text: '★★★★★', callback_data: 'rate_5' }
      ]]
    }
  };
}

function paidKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '✅ Перевёл', callback_data: 'paid_yes' },
          { text: '✖ Отмена', callback_data: 'paid_no' }
        ]
      ]
    }
  };
}

// ==================== ОБРАБОТКА ТЕКСТОВЫХ СООБЩЕНИЙ ====================
bot.on('text', async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text.trim();
  const low = text.toLowerCase();

  // Команды сброса
  if (low === '/start' || low === '/help') {
    clearState(chatId);
    await bot.sendMessage(chatId, `<b>${GREETING}</b>\n\nВыберите действие:`, {
      parse_mode: 'HTML',
      ...menuKeyboard()
    });
    return;
  }

  if (low === '/cancel') {
    clearState(chatId);
    await bot.sendMessage(chatId, 'Ок, отменил операцию.', menuKeyboard());
    return;
  }

  if (low === '/privacy') {
    await bot.sendMessage(chatId, 'Данные хранятся только на устройстве игрока.');
    return;
  }

  // Получаем текущее состояние
  const state = getState(chatId);

  // Если нет состояния — показываем меню
  if (!state) {
    await bot.sendMessage(chatId, `<b>${GREETING}</b>\n\nВыберите действие:`, {
      parse_mode: 'HTML',
      ...menuKeyboard()
    });
    return;
  }

  // Обработка состояний
  switch (state.mode) {
    case 'WAIT_AMOUNT':
      const amount = parseAmount(text);
      if (amount !== null) {
        setState(chatId, { mode: 'CONFIRM_PAYMENT', amount: amount });
        await sendSupportInfo(chatId, amount);
      } else {
        await bot.sendMessage(chatId, 'Введите сумму числом, например: <code>100</code>', {
          parse_mode: 'HTML'
        });
      }
      break;

    case 'CONFIRM_PAYMENT':
      const newAmt = parseAmount(text);
      if (newAmt !== null) {
        setState(chatId, { mode: 'CONFIRM_PAYMENT', amount: newAmt });
        await sendSupportInfo(chatId, newAmt);
      } else {
        await bot.sendMessage(chatId, 'Нажмите ✅ Перевёл или введите новую сумму.');
      }
      break;

    case 'REVIEW_TEXT':
      setState(chatId, { mode: 'REVIEW_RATE', text: text });
      await bot.sendMessage(chatId, 'Спасибо! Оцените игру звёздами:', ratingKeyboard());
      break;

    case 'HELP_QUESTION':
      clearState(chatId);
      await bot.sendMessage(OWNER_CHAT, `❓ Вопрос от игрока (chat ${chatId})\n\n${text}`);
      await bot.sendMessage(chatId, '✅ Передал разработчику.');
      break;

    default:
      clearState(chatId);
      await bot.sendMessage(chatId, `<b>${GREETING}</b>\n\nВыберите действие:`, {
        parse_mode: 'HTML',
        ...menuKeyboard()
      });
      break;
  }
});

// ==================== ОБРАБОТКА ФОТО ====================
bot.on('photo', async (msg) => {
  const chatId = msg.chat.id;
  const state = getState(chatId);

  if (state && state.mode === 'HELP_QUESTION') {
    const photoId = msg.photo[msg.photo.length - 1].file_id;
    await bot.sendPhoto(OWNER_CHAT, photoId, {
      caption: `📷 Скриншот от игрока ${chatId}`
    });
    await bot.sendMessage(chatId, '📷 Получено, передал.');
    clearState(chatId);
  } else {
    await bot.sendMessage(chatId, 'Скриншот можно прислать после кнопки «Решить вопрос».');
  }
});

// ==================== ОБРАБОТКА КНОПОК ====================
bot.on('callback_query', async (callback) => {
  const chatId = callback.message.chat.id;
  const data = callback.data;
  const messageId = callback.message.message_id;

  // Защита от дублей
  await bot.answerCallbackQuery(callback.id);

  switch (data) {
    case 'act_help':
      setState(chatId, { mode: 'HELP_QUESTION' });
      await bot.sendMessage(chatId, 'Напишите ваш вопрос или опишите проблему:');
      break;

    case 'act_review':
      setState(chatId, { mode: 'REVIEW_TEXT' });
      await bot.sendMessage(chatId, 'Напишите отзыв об игре:');
      break;

    case 'act_support':
      setState(chatId, { mode: 'WAIT_AMOUNT' });
      await bot.sendMessage(chatId, '💝 Поддержать проект\nВведите сумму в рублях (например 100):');
      break;

    case 'rate_1':
    case 'rate_2':
    case 'rate_3':
    case 'rate_4':
    case 'rate_5':
      const stars = parseInt(data.split('_')[1], 10);
      const state = getState(chatId);
      clearState(chatId);
      await bot.sendMessage(OWNER_CHAT, `📝 Черновик отзыва (${stars}★):\n${state && state.text ? state.text : 'Без текста'}`);
      await bot.sendMessage(chatId, 'Спасибо! Передано разработчику.');
      break;

    case 'paid_yes':
      const st2 = getState(chatId);
      clearState(chatId);
      await bot.sendMessage(OWNER_CHAT, `💝 Игрок заявил перевод.\nChat: ${chatId}\nСумма: ${st2 ? st2.amount : 0} ₽`);
      await bot.sendMessage(chatId, 'Спасибо за поддержку! 🧠💐');
      break;

    case 'paid_no':
      clearState(chatId);
      await bot.sendMessage(chatId, 'Ок.', menuKeyboard());
      break;
  }
});

// ==================== ФУНКЦИЯ ОТПРАВКИ ИНСТРУКЦИИ ПО ОПЛАТЕ ====================
async function sendSupportInfo(chatId, amount) {
  const info = `💝 <b>Поддержать проект</b>\n\n` +
    `Сумма: <b>${amount} ₽</b>\n\n` +
    `Переведите через СБП на Ozon Банк:\n<code>${OZON_PHONE}</code>\n\n` +
    `Как перевести:\n` +
    `1. Откройте приложение банка.\n` +
    `2. Выберите перевод по номеру телефона.\n` +
    `3. Введите номер выше.\n` +
    `4. Сумма ${amount} ₽.\n\n` +
    `После перевода нажмите <b>✅ Перевёл</b>.`;

  await bot.sendMessage(chatId, info, {
    parse_mode: 'HTML',
    ...paidKeyboard()
  });
}

// ==================== ЗАПУСК ====================
console.log('🤖 Бот Умный мозг запущен и работает!');
