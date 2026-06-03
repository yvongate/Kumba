import Anthropic from '@anthropic-ai/sdk';
import { config } from './config.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Initialiser le client Claude avec timeout
const anthropic = new Anthropic({
  apiKey: config.claude.apiKey,
  timeout: 60000, // 60 secondes timeout
});

// Charger la config produits
const productsConfigPath = join(__dirname, 'config', 'products.json');
const productsConfig = JSON.parse(readFileSync(productsConfigPath, 'utf-8'));

// Charger le prompt système et injecter les prix
const systemPromptPath = join(__dirname, 'prompts', 'system-prompt.md');
let SYSTEM_PROMPT = readFileSync(systemPromptPath, 'utf-8');

// Injecter les valeurs de prix dans le prompt
const mainProduct = productsConfig.products[0];
const promo = productsConfig.promotion || {};
const accomp = productsConfig.accompaniment || {};
SYSTEM_PROMPT = SYSTEM_PROMPT
  .replace(/\{\{PRODUCT_NAME\}\}/g, mainProduct.name)
  .replace(/\{\{PRICE\}\}/g, mainProduct.price.toLocaleString('fr-FR'))
  .replace(/\{\{ORIGINAL_PRICE\}\}/g, (mainProduct.originalPrice || mainProduct.price).toLocaleString('fr-FR'))
  .replace(/\{\{RECURRING_PRICE\}\}/g, (mainProduct.recurringPrice || mainProduct.price).toLocaleString('fr-FR'))
  .replace(/\{\{QUANTITY\}\}/g, mainProduct.quantity || 1)
  .replace(/\{\{DELIVERY_ZONE\}\}/g, productsConfig.delivery.zone)
  .replace(/\{\{DELIVERY_COST\}\}/g, productsConfig.delivery.costText)
  .replace(/\{\{PAYMENT_METHOD\}\}/g, productsConfig.delivery.payment)
  .replace(/\{\{CURRENCY\}\}/g, productsConfig.currency)
  .replace(/\{\{PROMO_ACTIVE\}\}/g, promo.active ? 'oui' : 'non')
  .replace(/\{\{PROMO_ENDS_IN\}\}/g, promo.endsIn || '')
  .replace(/\{\{PROMO_MESSAGE\}\}/g, promo.message || '')
  .replace(/\{\{ADVISOR_SUPPORT\}\}/g, accomp.advisor || '')
  .replace(/\{\{PDF_GUIDES\}\}/g, accomp.guides || '');

/**
 * Envoyer un message à Claude et obtenir une réponse
 * @param {string} userMessage - Message de l'utilisateur
 * @param {Array} conversationHistory - Historique de la conversation (optionnel)
 * @returns {Promise<{response: string, usage: object}>}
 */
export async function sendMessageToClaude(userMessage, conversationHistory = []) {
  try {
    // Construire l'historique des messages
    const messages = [
      ...conversationHistory,
      {
        role: 'user',
        content: userMessage,
      },
    ];

    // Appeler l'API Claude
    const message = await anthropic.messages.create({
      model: config.claude.model,
      max_tokens: 2048, // Permettre des réponses assez longues pour le storytelling
      system: SYSTEM_PROMPT,
      messages: messages,
    });

    // Extraire la réponse textuelle
    const responseText = message.content[0].text;

    return {
      response: responseText,
      usage: {
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
      },
    };
  } catch (error) {
    console.error('❌ Erreur lors de l\'appel à Claude:', error.message);
    throw error;
  }
}

/**
 * Formater l'historique de conversation pour Claude
 * @param {Array} messages - Liste de messages {role: 'user'|'assistant', content: string}
 * @returns {Array}
 */
export function formatConversationHistory(messages) {
  return messages.map((msg) => ({
    role: msg.role,
    content: msg.content,
  }));
}

/**
 * Envoyer un message a Claude avec un prompt systeme personnalise
 * Utilise pour les relances avec un prompt different
 * @param {string} userMessage - Message/instruction
 * @param {string} customSystemPrompt - Prompt systeme personnalise
 * @param {Array} conversationHistory - Historique optionnel
 * @returns {Promise<{response: string, usage: object}>}
 */
export async function sendMessageWithCustomPrompt(userMessage, customSystemPrompt, conversationHistory = []) {
  try {
    const messages = [
      ...conversationHistory,
      {
        role: 'user',
        content: userMessage,
      },
    ];

    const message = await anthropic.messages.create({
      model: config.claude.model,
      max_tokens: 500, // Messages de relance courts
      system: customSystemPrompt,
      messages: messages,
    });

    const responseText = message.content[0].text;

    return {
      response: responseText,
      usage: {
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
      },
    };
  } catch (error) {
    console.error('❌ Erreur lors de l\'appel à Claude:', error.message);
    throw error;
  }
}
