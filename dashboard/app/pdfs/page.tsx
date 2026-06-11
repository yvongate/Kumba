'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

interface PdfIdea {
  key: string
  weekNumber: number
  title: string
  description: string
  generated: boolean
  generatedStatus: 'draft' | 'validated' | 'rejected' | null
}

interface GeneratedPdf {
  id: number
  ideaKey: string
  title: string
  description: string
  weekNumber: number
  status: string
  createdAt: string
}

interface CalendarPdf {
  id: number
  ideaKey: string
  title: string
  weekNumber: number
  validatedAt: string
}

interface GenerationResult {
  key: string
  id?: number
  title: string
  success: boolean
  error?: string
}

export default function PdfsPage() {
  // États
  const [ideas, setIdeas] = useState<PdfIdea[]>([])
  const [drafts, setDrafts] = useState<GeneratedPdf[]>([])
  const [calendar, setCalendar] = useState<CalendarPdf[]>([])
  const [loading, setLoading] = useState(true)

  // Afficher/masquer la liste d'idées
  const [showIdeas, setShowIdeas] = useState(false)
  const [loadingIdeas, setLoadingIdeas] = useState(false)

  // Sélection et génération
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [generating, setGenerating] = useState(false)
  const [generationProgress, setGenerationProgress] = useState<{
    current: number
    total: number
    currentTitle: string
  } | null>(null)
  const [generationResults, setGenerationResults] = useState<GenerationResult[]>([])

  // Prévisualisation
  const [previewId, setPreviewId] = useState<number | null>(null)
  const [previewTitle, setPreviewTitle] = useState('')

  // Actions
  const [actionLoading, setActionLoading] = useState<{ [key: number]: string }>({})

  // Charger drafts et calendar au démarrage
  useEffect(() => {
    fetchDraftsAndCalendar()
  }, [])

  async function fetchDraftsAndCalendar() {
    setLoading(true)
    try {
      const [draftsRes, calendarRes] = await Promise.all([
        fetch('/api/pdfs/generated'),
        fetch('/api/pdfs/calendar')
      ])

      const [draftsData, calendarData] = await Promise.all([
        draftsRes.json(),
        calendarRes.json()
      ])

      setDrafts(draftsData.drafts || [])
      setCalendar(calendarData.calendar || [])
    } catch (error) {
      console.error('Erreur chargement:', error)
    } finally {
      setLoading(false)
    }
  }

  // Charger les idées quand on clique sur le bouton
  async function handleShowIdeas() {
    if (showIdeas) {
      setShowIdeas(false)
      return
    }

    setLoadingIdeas(true)
    try {
      const res = await fetch('/api/pdfs/ideas')
      const data = await res.json()
      setIdeas(data.ideas || [])
      setShowIdeas(true)
    } catch (error) {
      console.error('Erreur chargement idées:', error)
      alert('Erreur lors du chargement des idées')
    } finally {
      setLoadingIdeas(false)
    }
  }

  // Régénérer de nouvelles idées
  async function handleRegenerateIdeas() {
    setLoadingIdeas(true)
    try {
      const res = await fetch('/api/pdfs/ideas/regenerate', { method: 'POST' })
      const data = await res.json()
      setIdeas(data.ideas || [])
    } catch (error) {
      console.error('Erreur régénération:', error)
      alert('Erreur lors de la régénération des idées')
    } finally {
      setLoadingIdeas(false)
    }
  }

  // Toggle sélection
  function toggleSelection(key: string) {
    setSelectedKeys(prev =>
      prev.includes(key)
        ? prev.filter(k => k !== key)
        : [...prev, key]
    )
  }

  // Générer les PDFs sélectionnés
  async function handleGenerate() {
    if (selectedKeys.length === 0) return

    setGenerating(true)
    setGenerationResults([])
    setGenerationProgress({ current: 0, total: selectedKeys.length, currentTitle: '' })

    try {
      const results: GenerationResult[] = []

      for (let i = 0; i < selectedKeys.length; i++) {
        const key = selectedKeys[i]
        const idea = ideas.find(id => id.key === key)

        setGenerationProgress({
          current: i + 1,
          total: selectedKeys.length,
          currentTitle: idea?.title || key
        })

        const res = await fetch('/api/pdfs/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ keys: [key] })
        })

        const data = await res.json()

        if (data.results && data.results[0]) {
          results.push(data.results[0])
        }
      }

      setGenerationResults(results)
      setSelectedKeys([])
      setShowIdeas(false)
      await fetchDraftsAndCalendar()
    } catch (error) {
      console.error('Erreur génération:', error)
      alert('Erreur lors de la génération')
    } finally {
      setGenerating(false)
      setGenerationProgress(null)
    }
  }

  // Valider un PDF
  async function handleValidate(id: number) {
    setActionLoading({ ...actionLoading, [id]: 'validating' })

    try {
      const res = await fetch(`/api/pdfs/generated/${id}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      })

      if (!res.ok) throw new Error('Erreur validation')

      await fetchDraftsAndCalendar()
      setPreviewId(null)
    } catch (error) {
      console.error('Erreur validation:', error)
      alert('Erreur lors de la validation')
    } finally {
      setActionLoading({ ...actionLoading, [id]: '' })
    }
  }

  // Rejeter un PDF
  async function handleReject(id: number) {
    if (!confirm('Rejeter ce PDF ? Il sera supprimé.')) return

    setActionLoading({ ...actionLoading, [id]: 'rejecting' })

    try {
      const res = await fetch(`/api/pdfs/generated/${id}/reject`, {
        method: 'POST'
      })

      if (!res.ok) throw new Error('Erreur rejet')

      await fetch(`/api/pdfs/generated/${id}`, { method: 'DELETE' })
      await fetchDraftsAndCalendar()
      setPreviewId(null)
    } catch (error) {
      console.error('Erreur rejet:', error)
      alert('Erreur lors du rejet')
    } finally {
      setActionLoading({ ...actionLoading, [id]: '' })
    }
  }

  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }

  // Idées disponibles (non générées ou rejetées)
  const availableIdeas = ideas.filter(
    idea => !idea.generated || idea.generatedStatus === 'rejected'
  )

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-gray-500">Chargement...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Guides PDF</h1>
            <p className="text-sm text-gray-500">Générer et gérer les PDFs avec l'IA</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/"
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 text-sm"
            >
              Conversations
            </Link>
            <Link
              href="/commandes"
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 text-sm"
            >
              Commandes
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">

        {/* Section 1: Bouton Générer */}
        <div className="bg-white rounded-lg shadow-sm p-6">

          {/* Bouton principal */}
          {!generating && generationResults.length === 0 && (
            <div className="text-center">
              <button
                onClick={handleShowIdeas}
                disabled={loadingIdeas}
                className="px-8 py-4 bg-green-600 text-white rounded-xl hover:bg-green-700 disabled:opacity-50 text-lg font-semibold shadow-lg hover:shadow-xl transition-all"
              >
                {loadingIdeas ? (
                  'Chargement...'
                ) : showIdeas ? (
                  '✕ Fermer'
                ) : (
                  '🤖 Générer des PDFs'
                )}
              </button>
            </div>
          )}

          {/* Liste des idées (apparaît quand on clique) */}
          {showIdeas && !generating && (
            <div className="mt-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-gray-800">Choisissez les PDFs à générer :</h3>
                <button
                  onClick={handleRegenerateIdeas}
                  disabled={loadingIdeas}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm"
                >
                  {loadingIdeas ? '...' : '🔄 Régénérer les idées'}
                </button>
              </div>

              {availableIdeas.length === 0 ? (
                <p className="text-gray-500 text-center py-4">
                  Tous les PDFs ont été générés ! 🎉
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto">
                    {availableIdeas.map(idea => (
                      <label
                        key={idea.key}
                        className={`p-3 border rounded-lg cursor-pointer transition-all ${
                          selectedKeys.includes(idea.key)
                            ? 'border-green-500 bg-green-50'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={selectedKeys.includes(idea.key)}
                            onChange={() => toggleSelection(idea.key)}
                            className="mt-1 h-4 w-4 text-green-600 rounded"
                          />
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 bg-green-100 text-green-800 font-bold rounded-full text-xs">
                                {idea.weekNumber}
                              </span>
                              <span className="font-medium text-gray-900 text-sm">
                                {idea.title}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500 mt-1">{idea.description}</p>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="flex items-center justify-between border-t pt-4 mt-4">
                    <p className="text-sm text-gray-500">
                      {selectedKeys.length} PDF(s) sélectionné(s)
                    </p>
                    <button
                      onClick={handleGenerate}
                      disabled={selectedKeys.length === 0}
                      className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                    >
                      Générer {selectedKeys.length > 0 && `(${selectedKeys.length})`}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Progression de génération */}
          {generating && (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mx-auto mb-4"></div>
              <p className="text-lg font-medium text-gray-700">
                Génération en cours... {generationProgress?.current}/{generationProgress?.total}
              </p>
              <p className="text-sm text-gray-500 mt-2">
                {generationProgress?.currentTitle}
              </p>
              <p className="text-xs text-gray-400 mt-4">
                Cela peut prendre quelques minutes par PDF
              </p>
            </div>
          )}

          {/* Résultats de génération */}
          {generationResults.length > 0 && (
            <div className="space-y-3">
              <p className="font-medium text-gray-700">Résultats de la génération :</p>
              {generationResults.map((result, i) => (
                <div
                  key={i}
                  className={`p-3 rounded-lg flex items-center justify-between ${
                    result.success ? 'bg-green-50' : 'bg-red-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span>{result.success ? '✅' : '❌'}</span>
                    <span className="font-medium">{result.title}</span>
                  </div>
                  {!result.success && (
                    <span className="text-sm text-red-600">{result.error}</span>
                  )}
                </div>
              ))}
              <button
                onClick={() => setGenerationResults([])}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 text-sm"
              >
                Fermer
              </button>
            </div>
          )}
        </div>

        {/* Section 2: PDFs en attente de validation */}
        {drafts.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm p-4">
            <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <span className="text-2xl">📄</span>
              En attente de validation ({drafts.length})
            </h2>

            <div className="space-y-3">
              {drafts.map(pdf => (
                <div
                  key={pdf.id}
                  className="p-4 border border-yellow-200 bg-yellow-50 rounded-lg"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center w-6 h-6 bg-yellow-200 text-yellow-800 font-bold rounded-full text-xs">
                          {pdf.weekNumber}
                        </span>
                        <span className="font-medium text-gray-900">{pdf.title}</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        Généré le {formatDate(pdf.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => {
                          setPreviewId(pdf.id)
                          setPreviewTitle(pdf.title)
                        }}
                        className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 text-sm font-medium"
                      >
                        👁️ Voir
                      </button>
                      <button
                        onClick={() => handleValidate(pdf.id)}
                        disabled={actionLoading[pdf.id] === 'validating'}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 text-sm font-medium"
                      >
                        {actionLoading[pdf.id] === 'validating' ? '...' : '✅ Valider'}
                      </button>
                      <button
                        onClick={() => handleReject(pdf.id)}
                        disabled={actionLoading[pdf.id] === 'rejecting'}
                        className="px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 disabled:opacity-50 text-sm font-medium"
                      >
                        {actionLoading[pdf.id] === 'rejecting' ? '...' : '❌ Rejeter'}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Section 3: Calendrier des PDFs validés */}
        <div className="bg-white rounded-lg shadow-sm p-4">
          <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
            <span className="text-2xl">📅</span>
            Calendrier des PDFs ({calendar.length}/20)
          </h2>

          {calendar.length === 0 ? (
            <p className="text-gray-500 text-center py-6">
              Aucun PDF validé. Générez et validez des PDFs pour les ajouter au calendrier.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Semaine
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Titre
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase hidden sm:table-cell">
                      Validé le
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {calendar.map(pdf => (
                    <tr key={pdf.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center justify-center w-8 h-8 bg-green-100 text-green-800 font-bold rounded-full">
                          {pdf.weekNumber}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-gray-900">{pdf.title}</span>
                      </td>
                      <td className="px-4 py-3 hidden sm:table-cell">
                        <span className="text-sm text-gray-500">
                          {formatDate(pdf.validatedAt)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm text-blue-800">
              <strong>Envoi automatique :</strong> Les PDFs validés sont envoyés à 8h
              (heure Abidjan). Chaque client reçoit 1 PDF par semaine selon son
              ancienneté.
            </p>
          </div>
        </div>
      </main>

      {/* Modal de prévisualisation */}
      {previewId && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg w-full max-w-5xl h-[90vh] flex flex-col">
            <div className="p-4 border-b flex items-center justify-between">
              <h3 className="font-semibold text-gray-800">{previewTitle}</h3>
              <button
                onClick={() => setPreviewId(null)}
                className="text-gray-500 hover:text-gray-700 text-2xl"
              >
                ×
              </button>
            </div>

            <div className="flex-1 overflow-hidden">
              <iframe
                src={`/api/pdfs/generated/${previewId}/preview`}
                className="w-full h-full border-0"
                title="Prévisualisation PDF"
              />
            </div>

            <div className="p-4 border-t flex justify-end gap-3">
              <button
                onClick={() => setPreviewId(null)}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
              >
                Fermer
              </button>
              <button
                onClick={() => handleReject(previewId)}
                className="px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200"
              >
                ❌ Rejeter
              </button>
              <button
                onClick={() => handleValidate(previewId)}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                ✅ Valider
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
