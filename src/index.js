import { config } from './config.js';

console.log('🌳 Agent Baobab WhatsApp - Kumba');
console.log('================================');
console.log(`Environnement: ${config.app.env}`);
console.log(`Port: ${config.app.port}`);
console.log(`Modèle Claude: ${config.claude.model}`);
console.log(`Zone de livraison: ${config.product.deliveryZone}`);
console.log('');
console.log('✅ Configuration chargée avec succès');
console.log('');
console.log('🚀 Prochaines étapes:');
console.log('1. Tester la connexion Claude API: npm test');
console.log('2. Développer le serveur webhook WhatsApp');
console.log('3. Intégrer la logique conversationnelle');
console.log('4. Tester le flux complet');
