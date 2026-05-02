import dotenv from 'dotenv';
dotenv.config();

export const config = {
  claude: {
    apiKey: process.env.CLAUDE_API_KEY,
    model: process.env.CLAUDE_MODEL || 'claude-haiku-4-5',
  },
  whatsapp: {
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN,
    appSecret: process.env.WHATSAPP_APP_SECRET, // Pour vérifier signature webhook
    testNumber: process.env.WHATSAPP_TEST_NUMBER,
    templateName: process.env.WHATSAPP_TEMPLATE_NAME || 'kumba_welcome',
  },
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN,
    chatId: process.env.TELEGRAM_CHAT_ID,
  },
  yvon: {
    phoneNumber: process.env.YVON_WHATSAPP_NUMBER,
  },
  meta: {
    datasetId: process.env.META_DATASET_ID,
    capiAccessToken: process.env.META_CAPI_ACCESS_TOKEN,
    testEventCode: process.env.META_TEST_EVENT_CODE,
  },
  product: {
    name: process.env.PRODUCT_NAME || 'Poudre de Baobab Bio',
    price500g: parseInt(process.env.PRODUCT_PRICE_500G) || 12000,
    currency: process.env.PRODUCT_CURRENCY || 'FCFA',
    formats: process.env.PRODUCT_FORMATS || '500g',
    deliveryZone: process.env.DELIVERY_ZONE || 'Abidjan',
  },
  app: {
    env: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT) || 3000,
    corsOrigin: process.env.CORS_ORIGIN, // URL du dashboard Vercel
  },
  database: {
    url: process.env.DATABASE_URL,
  },
};

// Validation des variables critiques
function validateConfig() {
  const required = {
    'CLAUDE_API_KEY': config.claude.apiKey,
    'WHATSAPP_PHONE_NUMBER_ID': config.whatsapp.phoneNumberId,
    'WHATSAPP_ACCESS_TOKEN': config.whatsapp.accessToken,
    'TELEGRAM_BOT_TOKEN': config.telegram.botToken,
    'TELEGRAM_CHAT_ID': config.telegram.chatId,
  };

  const missing = [];
  for (const [key, value] of Object.entries(required)) {
    if (!value) {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    throw new Error(`❌ Variables d'environnement manquantes: ${missing.join(', ')}\nVérifiez votre fichier .env`);
  }

  console.log('✅ Configuration validée');
}

// Valider au chargement du module
validateConfig();
