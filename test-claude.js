import { sendMessageToClaude } from './src/claudeClient.js';

console.log('🧪 TEST: Connexion Claude API + Prompt Kumba');
console.log('='.repeat(50));
console.log('');

// Message de test simulant un client fatigué
const testMessage = "Bonjour ! Je suis toujours fatigué depuis 3 mois, je n'arrive plus à travailler correctement. Le baobab peut vraiment m'aider ?";

console.log('📤 Message de test envoyé:');
console.log(`"${testMessage}"`);
console.log('');
console.log('⏳ Attente de la réponse de Kumba...');
console.log('');

try {
  const result = await sendMessageToClaude(testMessage);

  console.log('✅ RÉPONSE REÇUE:');
  console.log('-'.repeat(50));
  console.log(result.response);
  console.log('-'.repeat(50));
  console.log('');
  console.log('📊 Utilisation tokens:');
  console.log(`   Input: ${result.usage.inputTokens} tokens`);
  console.log(`   Output: ${result.usage.outputTokens} tokens`);
  console.log(`   Total: ${result.usage.inputTokens + result.usage.outputTokens} tokens`);
  console.log('');

  // Vérifications
  console.log('🔍 VÉRIFICATIONS:');
  const checks = {
    'Pas d\'emojis': !/[\u{1F300}-\u{1F9FF}]/u.test(result.response),
    'Utilise preuve sociale': /beaucoup de nos clients/i.test(result.response) || /Mamadou|Marie|Fatou|Kouassi|Aya/i.test(result.response),
    'Mentionne vitamine C': /vitamine C/i.test(result.response),
    'Lien avec baobab': /baobab/i.test(result.response),
  };

  for (const [check, passed] of Object.entries(checks)) {
    console.log(`   ${passed ? '✅' : '❌'} ${check}`);
  }

  console.log('');
  if (Object.values(checks).every(v => v)) {
    console.log('🎉 TOUS LES TESTS RÉUSSIS !');
    console.log('Kumba répond correctement selon le prompt système.');
  } else {
    console.log('⚠️  Certains tests ont échoué. Vérifiez le prompt système.');
  }
} catch (error) {
  console.error('❌ ERREUR lors du test:');
  console.error(error.message);
  console.error('');
  console.error('💡 Vérifiez:');
  console.error('   - Votre clé API Claude dans .env');
  console.error('   - Votre connexion internet');
  console.error('   - Que les dépendances npm sont installées');
  process.exit(1);
}
