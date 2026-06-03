'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'

interface PdfFile {
  filename: string
  number: number
  title: string
  size: number
  uploadedAt: string
  url: string
}

export default function PdfsPage() {
  const [pdfs, setPdfs] = useState<PdfFile[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [deleting, setDeleting] = useState<{ [key: string]: boolean }>({})
  const [sending, setSending] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetchPdfs()
  }, [])

  async function fetchPdfs() {
    try {
      const res = await fetch('/api/pdfs', { cache: 'no-store' })
      const data = await res.json()
      setPdfs(data.pdfs || [])
      setLoading(false)
    } catch (error) {
      console.error('Erreur chargement PDFs:', error)
      setLoading(false)
    }
  }

  function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    // Valider le format du nom
    if (!/^\d+[_-]?.+\.pdf$/i.test(file.name)) {
      alert('Format de nom invalide.\n\nUtilisez: 01_titre.pdf, 02_titre.pdf, etc.\n\nExemple: 01_bienvenue.pdf')
      return
    }

    setUploading(true)

    try {
      const res = await fetch('/api/pdfs/upload', {
        method: 'POST',
        headers: {
          'x-filename': file.name,
        },
        body: file,
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Erreur upload')
      }

      await fetchPdfs()
      alert('PDF uploadé avec succès !')
    } catch (error) {
      console.error('Erreur upload:', error)
      alert(`Erreur: ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    } finally {
      setUploading(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  async function handleDelete(filename: string) {
    if (!confirm(`Supprimer "${filename}" ?`)) return

    setDeleting({ ...deleting, [filename]: true })

    try {
      const res = await fetch(`/api/pdfs/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Erreur suppression')
      }

      await fetchPdfs()
    } catch (error) {
      console.error('Erreur suppression:', error)
      alert(`Erreur: ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    } finally {
      setDeleting({ ...deleting, [filename]: false })
    }
  }

  async function handleSendNow() {
    if (!confirm('Envoyer maintenant les PDFs aux clients éligibles ?')) return

    setSending(true)

    try {
      const res = await fetch('/api/pdfs/send-now', {
        method: 'POST',
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Erreur envoi')
      }

      alert('Envoi des PDFs terminé !')
    } catch (error) {
      console.error('Erreur envoi:', error)
      alert(`Erreur: ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    } finally {
      setSending(false)
    }
  }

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
            <p className="text-sm text-gray-500">Gérer les PDFs envoyés chaque semaine aux clients</p>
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

      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Stats & Actions */}
        <div className="bg-white rounded-lg shadow-sm p-4 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-3xl font-bold text-green-600">{pdfs.length}</p>
              <p className="text-sm text-gray-500">PDF(s) disponible(s)</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 cursor-pointer text-sm">
                {uploading ? 'Upload...' : '+ Ajouter un PDF'}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  onChange={handleUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
              <button
                onClick={handleSendNow}
                disabled={sending || pdfs.length === 0}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm"
              >
                {sending ? 'Envoi...' : 'Envoyer maintenant'}
              </button>
            </div>
          </div>
        </div>

        {/* Info format */}
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
          <p className="text-sm text-yellow-800">
            <strong>Format des noms :</strong> Les PDFs doivent être nommés avec un numéro au début.
            <br />
            Exemples : <code className="bg-yellow-100 px-1 rounded">01_bienvenue.pdf</code>,
            <code className="bg-yellow-100 px-1 rounded ml-1">02_utilisation.pdf</code>,
            <code className="bg-yellow-100 px-1 rounded ml-1">03_recettes.pdf</code>
          </p>
        </div>

        {/* Liste des PDFs */}
        {pdfs.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm p-8 text-center">
            <p className="text-gray-500 mb-4">Aucun PDF pour le moment</p>
            <p className="text-sm text-gray-400">
              Ajoutez des PDFs pour les envoyer automatiquement aux clients chaque semaine
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm overflow-hidden">
            <table className="min-w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">#</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Titre</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase hidden sm:table-cell">Fichier</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase hidden md:table-cell">Taille</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase hidden md:table-cell">Ajouté le</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {pdfs.map((pdf) => (
                  <tr key={pdf.filename} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center justify-center w-8 h-8 bg-green-100 text-green-800 font-bold rounded-full text-sm">
                        {pdf.number}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-gray-900">{pdf.title}</span>
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      <span className="text-sm text-gray-500">{pdf.filename}</span>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <span className="text-sm text-gray-500">{formatSize(pdf.size)}</span>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <span className="text-sm text-gray-500">{formatDate(pdf.uploadedAt)}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <a
                          href={pdf.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                        >
                          Voir
                        </a>
                        <button
                          onClick={() => handleDelete(pdf.filename)}
                          disabled={deleting[pdf.filename]}
                          className="px-3 py-1 text-sm bg-red-100 text-red-700 rounded hover:bg-red-200 disabled:opacity-50"
                        >
                          {deleting[pdf.filename] ? '...' : 'Suppr'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Info envoi automatique */}
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <p className="text-sm text-blue-800">
            <strong>Envoi automatique :</strong> Les PDFs sont envoyés automatiquement à 8h (heure Abidjan) chaque jour.
            <br />
            Chaque client reçoit 1 PDF par semaine, dans l'ordre des numéros.
          </p>
        </div>
      </main>
    </div>
  )
}
