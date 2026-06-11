/**
 * Service de génération de PDFs avec Claude API
 * Génère des ebooks HTML stylisés pour Mon Bao
 */

import Anthropic from '@anthropic-ai/sdk';
import { getPdfIdeaByKey } from '../config/pdfIdeas.js';

const client = new Anthropic();

/**
 * Prompt système pour la génération d'ebooks
 */
const EBOOK_SYSTEM_PROMPT = `Tu es un expert en création d'ebooks professionnels pour Mon Bao, une marque de produits naturels à base de baobab en Côte d'Ivoire.

CONTEXTE PRODUIT:
- Mon Bao est une association d'ingrédients 100% naturels dont l'ingrédient principal est la poudre de baobab
- Prix: 22 000 FCFA (promo), 30 000 FCFA (normal), 18 000 FCFA (fidélité)
- Pack de 3 sachets
- Livraison gratuite à Abidjan
- Accompagnement: conseillère Kumba 24h/24 + guides PDF hebdomadaires

BIENFAITS DU BAOBAB:
- Vitamine C (6x plus qu'une orange) → énergie, immunité
- Calcium → os, articulations, douleurs
- Magnésium → stress, sommeil, muscles
- Fibres prébiotiques → digestion, ventre plat
- Fer → fatigue, force

TON ET STYLE:
- Professionnel mais chaleureux
- Accessible, pas de jargon médical complexe
- Exemples concrets et pratiques
- Signé par "Kumba, Conseillère en produits naturels"

FORMAT DE SORTIE:
Tu génères UNIQUEMENT du HTML complet et stylisé, prêt à être converti en PDF.
- Utilise la palette: Vert #2E7D32, Or #D4A017, Crème #FFF8E7
- Police: Poppins (Google Fonts)
- Style professionnel type Canva
- 8-12 pages A4
- Inclus: couverture, table des matières, chapitres, conclusion

IMPORTANT:
- Ne génère QUE le HTML, pas d'explication
- Le HTML doit être complet et auto-suffisant
- Inclus tout le CSS inline ou dans une balise <style>
- Structure avec des divs class="page" pour chaque page`;

/**
 * Générer le contenu HTML d'un ebook
 * @param {string} ideaKey - Clé de l'idée de PDF
 * @returns {Promise<{success: boolean, html?: string, error?: string}>}
 */
export async function generatePdfContent(ideaKey) {
  const idea = getPdfIdeaByKey(ideaKey);

  if (!idea) {
    return { success: false, error: `Idée de PDF non trouvée: ${ideaKey}` };
  }

  const userPrompt = `Génère un ebook HTML complet pour:

TITRE: ${idea.title}
DESCRIPTION: ${idea.description}
NUMÉRO DE SEMAINE: ${idea.weekNumber}

CHAPITRES À INCLURE:
${idea.chapters.map((ch, i) => `${i + 1}. ${ch}`).join('\n')}

Génère le HTML complet avec:
1. Page de couverture professionnelle (logo MON BAO, titre, sous-titre)
2. Table des matières
3. Tous les chapitres développés en profondeur (minimum 1 page par chapitre)
4. Encadrés "💡 Point clé à retenir" à la fin de chaque chapitre
5. Conclusion avec appel à l'action
6. Page de clôture avec citation et signature de Kumba

Le contenu doit être 100% centré sur Mon Bao et le baobab, pas de conseils génériques.
Chaque chapitre doit faire référence au produit et à ses bienfaits.`;

  try {
    console.log(`🤖 Génération du PDF: ${idea.title}...`);

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 16000,
      messages: [
        {
          role: 'user',
          content: userPrompt
        }
      ],
      system: EBOOK_SYSTEM_PROMPT
    });

    const htmlContent = response.content[0].text;

    // Vérifier que c'est bien du HTML
    if (!htmlContent.includes('<html') && !htmlContent.includes('<!DOCTYPE')) {
      // Essayer d'extraire le HTML si Claude a ajouté du texte
      const htmlMatch = htmlContent.match(/<!DOCTYPE html>[\s\S]*<\/html>/i) ||
                        htmlContent.match(/<html[\s\S]*<\/html>/i);

      if (htmlMatch) {
        return { success: true, html: htmlMatch[0] };
      }

      return {
        success: false,
        error: 'Le contenu généré n\'est pas du HTML valide'
      };
    }

    console.log(`✅ PDF généré: ${idea.title} (${htmlContent.length} caractères)`);

    return { success: true, html: htmlContent };

  } catch (error) {
    console.error(`❌ Erreur génération PDF ${ideaKey}:`, error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Générer plusieurs PDFs séquentiellement
 * @param {string[]} ideaKeys - Liste des clés d'idées à générer
 * @param {function} onProgress - Callback appelé après chaque génération
 * @returns {Promise<{results: Array, completed: number, failed: number}>}
 */
export async function generateMultiplePdfs(ideaKeys, onProgress = null) {
  const results = [];
  let completed = 0;
  let failed = 0;

  for (const key of ideaKeys) {
    const idea = getPdfIdeaByKey(key);

    if (onProgress) {
      onProgress({
        current: results.length + 1,
        total: ideaKeys.length,
        currentKey: key,
        currentTitle: idea?.title || key,
        status: 'generating'
      });
    }

    const result = await generatePdfContent(key);

    results.push({
      key,
      title: idea?.title || key,
      weekNumber: idea?.weekNumber,
      ...result
    });

    if (result.success) {
      completed++;
    } else {
      failed++;
    }

    if (onProgress) {
      onProgress({
        current: results.length,
        total: ideaKeys.length,
        currentKey: key,
        currentTitle: idea?.title || key,
        status: result.success ? 'completed' : 'failed'
      });
    }

    // Petite pause entre les générations pour éviter le rate limiting
    if (results.length < ideaKeys.length) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  return { results, completed, failed };
}

/**
 * Générer de nouvelles idées de PDFs avec Claude
 * @returns {Promise<Array>} Liste de nouvelles idées
 */
export async function generateNewIdeas() {
  const prompt = `Tu es un expert en création de contenu pour Mon Bao, une marque de produits naturels à base de baobab en Côte d'Ivoire.

Génère 10 idées de guides PDF originales pour accompagner les clients qui ont acheté Mon Bao.

CONTEXTE:
- Mon Bao est une association d'ingrédients naturels à base de poudre de baobab
- Les clients reçoivent 1 PDF par semaine pendant leur cure
- Les PDFs doivent être 100% centrés sur Mon Bao et le baobab
- Objectif: fidéliser, éduquer, motiver les clients

CONTRAINTES:
- Chaque idée doit être directement liée au produit Mon Bao
- Pas de conseils génériques (sommeil, stress, etc.) sans lien avec le baobab
- Contenu pratique et actionnable

Réponds UNIQUEMENT avec un JSON valide, sans texte avant ou après:
[
  {
    "key": "identifiant-unique",
    "weekNumber": 1,
    "title": "Titre du PDF",
    "description": "Description courte (1 ligne)"
  },
  ...
]`;

  try {
    console.log('🤖 Génération de nouvelles idées de PDFs...');

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      messages: [
        {
          role: 'user',
          content: prompt
        }
      ]
    });

    const text = response.content[0].text.trim();

    // Extraire le JSON
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error('Réponse invalide de Claude');
    }

    const ideas = JSON.parse(jsonMatch[0]);

    // Ajouter les champs manquants
    const formattedIdeas = ideas.map((idea, index) => ({
      ...idea,
      weekNumber: idea.weekNumber || index + 1,
      generated: false,
      generatedStatus: null
    }));

    console.log(`✅ ${formattedIdeas.length} nouvelles idées générées`);

    return formattedIdeas;

  } catch (error) {
    console.error('❌ Erreur génération idées:', error.message);

    // Fallback: retourner les idées par défaut
    const { default: PDF_IDEAS } = await import('../config/pdfIdeas.js');
    return PDF_IDEAS.map(idea => ({
      ...idea,
      generated: false,
      generatedStatus: null
    }));
  }
}

export default { generatePdfContent, generateMultiplePdfs, generateNewIdeas };
