/**
 * Repository pour les PDFs générés par l'IA
 */

import prisma from './prismaClient.js';
import PDF_IDEAS from '../config/pdfIdeas.js';

/**
 * Obtenir toutes les idées de PDFs avec leur statut de génération
 */
export async function getAllIdeasWithStatus() {
  // Récupérer les PDFs déjà générés
  const generated = await prisma.generatedPdf.findMany({
    select: {
      ideaKey: true,
      status: true,
      weekNumber: true
    }
  });

  const generatedMap = new Map(generated.map(g => [g.ideaKey, g]));

  // Combiner avec la liste des idées
  return PDF_IDEAS.map(idea => ({
    ...idea,
    generated: generatedMap.has(idea.key),
    generatedStatus: generatedMap.get(idea.key)?.status || null,
    assignedWeek: generatedMap.get(idea.key)?.weekNumber || idea.weekNumber
  }));
}

/**
 * Sauvegarder un PDF généré
 */
export async function saveGeneratedPdf(ideaKey, title, description, htmlContent, weekNumber = null) {
  return prisma.generatedPdf.upsert({
    where: { ideaKey },
    create: {
      ideaKey,
      title,
      description,
      htmlContent,
      weekNumber,
      status: 'draft'
    },
    update: {
      title,
      description,
      htmlContent,
      weekNumber,
      status: 'draft',
      updatedAt: new Date()
    }
  });
}

/**
 * Obtenir tous les PDFs générés (drafts)
 */
export async function getDraftPdfs() {
  return prisma.generatedPdf.findMany({
    where: { status: 'draft' },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      ideaKey: true,
      title: true,
      description: true,
      weekNumber: true,
      status: true,
      createdAt: true
    }
  });
}

/**
 * Obtenir un PDF par son ID (avec contenu HTML)
 */
export async function getPdfById(id) {
  return prisma.generatedPdf.findUnique({
    where: { id: parseInt(id) }
  });
}

/**
 * Obtenir un PDF par sa clé
 */
export async function getPdfByKey(ideaKey) {
  return prisma.generatedPdf.findUnique({
    where: { ideaKey }
  });
}

/**
 * Valider un PDF (le marquer comme validé et l'ajouter au calendrier)
 */
export async function validatePdf(id, weekNumber = null) {
  const pdf = await prisma.generatedPdf.findUnique({
    where: { id: parseInt(id) }
  });

  if (!pdf) {
    throw new Error('PDF non trouvé');
  }

  // Si pas de weekNumber fourni, utiliser le prochain disponible
  if (!weekNumber) {
    const lastValidated = await prisma.generatedPdf.findFirst({
      where: { status: 'validated' },
      orderBy: { weekNumber: 'desc' }
    });
    weekNumber = (lastValidated?.weekNumber || 0) + 1;
  }

  return prisma.generatedPdf.update({
    where: { id: parseInt(id) },
    data: {
      status: 'validated',
      weekNumber,
      validatedAt: new Date()
    }
  });
}

/**
 * Rejeter un PDF
 */
export async function rejectPdf(id) {
  return prisma.generatedPdf.update({
    where: { id: parseInt(id) },
    data: {
      status: 'rejected'
    }
  });
}

/**
 * Supprimer un PDF
 */
export async function deletePdf(id) {
  return prisma.generatedPdf.delete({
    where: { id: parseInt(id) }
  });
}

/**
 * Obtenir le calendrier des PDFs validés
 */
export async function getValidatedPdfsCalendar() {
  return prisma.generatedPdf.findMany({
    where: { status: 'validated' },
    orderBy: { weekNumber: 'asc' },
    select: {
      id: true,
      ideaKey: true,
      title: true,
      weekNumber: true,
      validatedAt: true,
      pdfFilename: true,
      pdfUrl: true
    }
  });
}

/**
 * Compter les PDFs par statut
 */
export async function countPdfsByStatus() {
  const [drafts, validated, rejected] = await Promise.all([
    prisma.generatedPdf.count({ where: { status: 'draft' } }),
    prisma.generatedPdf.count({ where: { status: 'validated' } }),
    prisma.generatedPdf.count({ where: { status: 'rejected' } })
  ]);

  return { drafts, validated, rejected, total: drafts + validated + rejected };
}

export default {
  getAllIdeasWithStatus,
  saveGeneratedPdf,
  getDraftPdfs,
  getPdfById,
  getPdfByKey,
  validatePdf,
  rejectPdf,
  deletePdf,
  getValidatedPdfsCalendar,
  countPdfsByStatus
};
