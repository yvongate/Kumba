'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'

interface Commande {
  id: number
  eventName: string
  customerPhone: string
  customerName: string
  city: string
  deliveryAddress: string
  deliveryZone: string | null
  deliveryFee: number | null
  orderValue: number
  orderQuantity: number
  currency: string
  deliveryStatus: string
  exportedAt: string | null
  sentToCapiAt: string | null
  createdAt: string
}

interface ConfirmingState {
  [key: number]: boolean
}

interface DeletingState {
  [key: number]: boolean
}

export default function CommandesPage() {
  const [commandes, setCommandes] = useState<Commande[]>([])
  const [stats, setStats] = useState({ totalCommandes: 0, totalPurchases: 0, totalRevenu: 0, commandesNonExportees: 0, commandesAnnulees: 0 })
  const [loading, setLoading] = useState(true)
  const [confirming, setConfirming] = useState<ConfirmingState>({})
  const [deleting, setDeleting] = useState<DeletingState>({})
  const [cancelling, setCancelling] = useState<{ [key: number]: boolean }>({})
  const [exporting, setExporting] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  // Filtre par jour (YYYY-MM-DD, '' = tout) + pagination
  const [selectedDate, setSelectedDate] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ page: 1, pageSize: 50, total: 0, totalPages: 1 })

  const fetchCommandes = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (selectedDate) params.set('date', selectedDate)
      params.set('page', String(page))
      const res = await fetch(`/api/commandes?${params.toString()}`, { cache: 'no-store' })
      // Session expirée → retour au login
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      const data = await res.json()
      setCommandes(Array.isArray(data.commandes) ? data.commandes : [])
      if (data.stats) setStats(data.stats)
      if (data.pagination) setPagination(data.pagination)
      setLoading(false)
    } catch (error) {
      console.error('Erreur chargement commandes:', error)
      setLoading(false)
    }
  }, [selectedDate, page])

  useEffect(() => {
    fetchCommandes()
    const interval = setInterval(fetchCommandes, 20000) // Refresh toutes les 20s
    return () => clearInterval(interval)
  }, [fetchCommandes])

  // Changer de jour → revenir à la page 1
  function handleDateChange(value: string) {
    setSelectedDate(value)
    setPage(1)
  }

  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  function formatPrice(value: number, currency: string): string {
    return `${value.toLocaleString()} ${currency}`
  }

  // Total (produit + livraison) + détail affiché sous le montant
  function deliveryInfo(cmd: Commande): { total: string; detail: string } {
    const fee = cmd.deliveryFee
    const zone = cmd.deliveryZone || ''
    if (fee === null || fee === undefined) {
      return {
        total: `${cmd.orderValue.toLocaleString()} + exp.`,
        detail: zone ? `${zone} · expédition client` : 'expédition à la charge du client',
      }
    }
    if (fee === 0) {
      return {
        total: `${cmd.orderValue.toLocaleString()} ${cmd.currency}`,
        detail: zone ? `livr. gratuite (${zone})` : 'livr. gratuite',
      }
    }
    return {
      total: `${(cmd.orderValue + fee).toLocaleString()} ${cmd.currency}`,
      detail: `${cmd.orderValue.toLocaleString()} + ${fee.toLocaleString()} livr.${zone ? ` (${zone})` : ''}`,
    }
  }

  async function confirmPurchase(commandeId: number) {
    if (!confirm('Confirmer que cette commande a ete livree et payee ?')) {
      return
    }

    setConfirming(prev => ({ ...prev, [commandeId]: true }))

    try {
      const res = await fetch(`/api/commandes/${commandeId}/confirm-purchase`, {
        method: 'POST',
        cache: 'no-store',
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Erreur')
      }

      // Recharger les commandes
      await fetchCommandes()
      alert('Purchase confirme avec succes !')
    } catch (error) {
      console.error('Erreur confirmation Purchase:', error)
      alert(`Erreur: ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    } finally {
      setConfirming(prev => ({ ...prev, [commandeId]: false }))
    }
  }

  async function cancelCommande(commandeId: number, restore = false) {
    const confirmMsg = restore
      ? 'Réactiver cette commande (retour en attente) ?'
      : 'Marquer cette commande comme REFUSÉE/ANNULÉE ? (le client n\'a pas pris livraison)'
    if (!confirm(confirmMsg)) return

    setCancelling(prev => ({ ...prev, [commandeId]: true }))

    try {
      const res = await fetch(`/api/commandes/${commandeId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restore }),
        cache: 'no-store',
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Erreur')
      }

      await fetchCommandes()
    } catch (error) {
      console.error('Erreur annulation:', error)
      alert(`Erreur: ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    } finally {
      setCancelling(prev => ({ ...prev, [commandeId]: false }))
    }
  }

  async function deleteCommande(commandeId: number) {
    if (!confirm('Etes-vous sur de vouloir supprimer cet evenement ?')) {
      return
    }

    setDeleting(prev => ({ ...prev, [commandeId]: true }))

    try {
      const res = await fetch(`/api/commandes/${commandeId}`, {
        method: 'DELETE',
        cache: 'no-store',
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Erreur')
      }

      // Recharger les commandes
      await fetchCommandes()
      alert('Evenement supprime avec succes !')
    } catch (error) {
      console.error('Erreur suppression:', error)
      alert(`Erreur: ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    } finally {
      setDeleting(prev => ({ ...prev, [commandeId]: false }))
    }
  }

  async function exportCSV(all = false) {
    if (all && !confirm('Re-télécharger TOUTES les commandes (même déjà exportées) ? À utiliser si tu veux un fichier complet.')) {
      return
    }

    setExporting(true)

    try {
      const url = all
        ? '/api/commandes/export-csv?all=true'
        : '/api/commandes/export-csv'
      // POST : l'export marque les lignes comme exportées (mutation, pas une lecture)
      const res = await fetch(url, { method: 'POST', cache: 'no-store' })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Erreur export')
      }

      // Telecharger le fichier CSV
      const blob = await res.blob()
      const dlUrl = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = dlUrl
      const prefix = all ? 'conversions-complet' : 'conversions-export'
      a.download = `${prefix}-${new Date().toISOString().split('T')[0]}.csv`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(dlUrl)
      document.body.removeChild(a)

      // Recharger les commandes pour mettre a jour les statuts
      await fetchCommandes()
      alert('Export CSV reussi ! Le fichier a ete telecharge.')
    } catch (error) {
      console.error('Erreur export CSV:', error)
      alert(`Erreur: ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    } finally {
      setExporting(false)
    }
  }

  async function handleLogout() {
    setLoggingOut(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
      window.location.href = '/login'
    } catch (error) {
      console.error('Erreur déconnexion:', error)
      setLoggingOut(false)
    }
  }

  // Stats calculées côté serveur (sur toute la base, pas seulement la liste affichée)
  const { totalCommandes, totalPurchases, totalRevenu, commandesNonExportees, commandesAnnulees } = stats

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-3 md:px-4 py-3 md:py-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 sm:gap-4">
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-green-600">Commandes</h1>
              <p className="text-xs md:text-sm text-gray-500">Suivi des commandes Kumba</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 md:gap-4">
              {commandesNonExportees > 0 && (
                <button
                  onClick={() => exportCSV(false)}
                  disabled={exporting}
                  className="px-2 md:px-4 py-1 md:py-2 bg-orange-500 text-white text-xs md:text-sm rounded hover:bg-orange-600 disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                  {exporting ? 'Export...' : `CSV (${commandesNonExportees})`}
                </button>
              )}
              <button
                onClick={() => exportCSV(true)}
                disabled={exporting}
                className="px-2 md:px-4 py-1 md:py-2 bg-gray-500 text-white text-xs md:text-sm rounded hover:bg-gray-600 disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {exporting ? '...' : 'Tout re-télécharger'}
              </button>
              <Link href="/" className="text-green-600 hover:text-green-800 text-sm">
                Conversations
              </Link>
              <button
                onClick={handleLogout}
                disabled={loggingOut}
                className="px-2 md:px-3 py-1 bg-red-600 text-white text-xs md:text-sm rounded hover:bg-red-700 disabled:bg-gray-400"
              >
                {loggingOut ? '...' : 'Déco'}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Stats */}
      <div className="max-w-7xl mx-auto px-3 md:px-4 py-4 md:py-6">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 md:gap-4 mb-4 md:mb-6">
          <div className="bg-white p-3 md:p-4 rounded-lg shadow">
            <div className="text-xl md:text-2xl font-bold text-blue-600">{totalCommandes}</div>
            <div className="text-xs md:text-sm text-gray-500">Commandes</div>
          </div>
          <div className="bg-white p-3 md:p-4 rounded-lg shadow">
            <div className="text-xl md:text-2xl font-bold text-green-600">{totalPurchases}</div>
            <div className="text-xs md:text-sm text-gray-500">Livrees</div>
          </div>
          <div className="bg-white p-3 md:p-4 rounded-lg shadow">
            <div className="text-xl md:text-2xl font-bold text-red-600">{commandesAnnulees}</div>
            <div className="text-xs md:text-sm text-gray-500">Refusées</div>
          </div>
          <div className="bg-white p-3 md:p-4 rounded-lg shadow">
            <div className="text-lg md:text-2xl font-bold text-purple-600">{formatPrice(totalRevenu, 'FCFA')}</div>
            <div className="text-xs md:text-sm text-gray-500">Revenu</div>
          </div>
          <div className="bg-white p-3 md:p-4 rounded-lg shadow">
            <div className="text-xl md:text-2xl font-bold text-orange-600">{commandesNonExportees}</div>
            <div className="text-xs md:text-sm text-gray-500">A exporter</div>
          </div>
        </div>

        {/* Filtre par jour */}
        <div className="bg-white rounded-lg shadow p-3 md:p-4 mb-3 md:mb-4 flex flex-wrap items-center gap-2 md:gap-3">
          <label className="text-xs md:text-sm font-medium text-gray-600">📅 Jour :</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => handleDateChange(e.target.value)}
            className="border border-gray-300 rounded px-2 py-1 text-xs md:text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
          {selectedDate && (
            <button
              onClick={() => handleDateChange('')}
              className="px-2 md:px-3 py-1 bg-gray-200 text-gray-700 text-xs md:text-sm rounded hover:bg-gray-300"
            >
              ✕ Tout afficher
            </button>
          )}
          <span className="text-xs md:text-sm text-gray-400 ml-auto">
            {selectedDate
              ? `${pagination.total} commande(s) ce jour`
              : `${pagination.total} commande(s) au total`}
          </span>
        </div>

        {/* Liste des commandes */}
        <div className="bg-white rounded-lg shadow overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase hidden sm:table-cell">Ville</th>
                <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase hidden md:table-cell">Qte</th>
                <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase">Montant</th>
                <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase hidden lg:table-cell">Statut</th>
                <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-4 text-center text-gray-500">
                    Chargement...
                  </td>
                </tr>
              ) : commandes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-4 text-center text-gray-500">
                    Aucune commande
                  </td>
                </tr>
              ) : (
                commandes.map((cmd) => (
                  <tr key={cmd.id} className="hover:bg-gray-50">
                    <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-500">
                      {formatDate(cmd.createdAt)}
                    </td>
                    <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap">
                      <span
                        className={`px-1 md:px-2 py-0.5 md:py-1 text-xs rounded-full ${
                          cmd.eventName === 'Purchase' || cmd.deliveryStatus === 'delivered'
                            ? 'bg-green-100 text-green-800'
                            : cmd.deliveryStatus === 'cancelled'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {cmd.eventName === 'Purchase' || cmd.deliveryStatus === 'delivered'
                          ? 'Livre'
                          : cmd.deliveryStatus === 'cancelled'
                            ? 'Annulée'
                            : 'Attente'}
                      </span>
                    </td>
                    <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-900">
                      <div className="font-medium truncate max-w-[80px] md:max-w-none">{cmd.customerName}</div>
                      <div className="text-xs text-gray-400 truncate max-w-[80px] md:max-w-none">{cmd.customerPhone}</div>
                    </td>
                    <td className="px-2 md:px-6 py-2 md:py-4 text-xs md:text-sm text-gray-500 hidden sm:table-cell">
                      <div className="truncate max-w-[100px] md:max-w-none">{cmd.city}</div>
                    </td>
                    <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-500 hidden md:table-cell">
                      {cmd.orderQuantity}
                    </td>
                    <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap text-xs md:text-sm font-medium text-gray-900">
                      <div>{deliveryInfo(cmd).total}</div>
                      <div className="text-[10px] text-gray-400 font-normal">{deliveryInfo(cmd).detail}</div>
                    </td>
                    <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap hidden lg:table-cell">
                      <div className="flex gap-1">
                        {cmd.exportedAt && (
                          <span className="px-1 md:px-2 py-0.5 md:py-1 text-xs bg-gray-100 text-gray-600 rounded">
                            CSV
                          </span>
                        )}
                        {cmd.sentToCapiAt && (
                          <span className="px-1 md:px-2 py-0.5 md:py-1 text-xs bg-green-100 text-green-600 rounded">
                            CAPI
                          </span>
                        )}
                        {!cmd.exportedAt && !cmd.sentToCapiAt && (
                          <span className="px-1 md:px-2 py-0.5 md:py-1 text-xs bg-orange-100 text-orange-600 rounded">
                            A exp.
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap">
                      <div className="flex flex-col md:flex-row gap-1 md:gap-2">
                        {cmd.eventName === 'InitiateCheckout' && cmd.deliveryStatus !== 'delivered' && cmd.deliveryStatus !== 'cancelled' && (
                          <>
                            <button
                              onClick={() => confirmPurchase(cmd.id)}
                              disabled={confirming[cmd.id]}
                              className="px-2 md:px-3 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                            >
                              {confirming[cmd.id] ? '...' : 'Livré'}
                            </button>
                            <button
                              onClick={() => cancelCommande(cmd.id)}
                              disabled={cancelling[cmd.id]}
                              className="px-2 md:px-3 py-1 text-xs bg-orange-600 text-white rounded hover:bg-orange-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                            >
                              {cancelling[cmd.id] ? '...' : 'Refusée'}
                            </button>
                          </>
                        )}
                        {cmd.eventName === 'InitiateCheckout' && cmd.deliveryStatus === 'delivered' && (
                          <span className="px-2 md:px-3 py-1 text-xs bg-gray-200 text-gray-600 rounded">
                            OK
                          </span>
                        )}
                        {cmd.eventName === 'InitiateCheckout' && cmd.deliveryStatus === 'cancelled' && (
                          <button
                            onClick={() => cancelCommande(cmd.id, true)}
                            disabled={cancelling[cmd.id]}
                            className="px-2 md:px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                          >
                            {cancelling[cmd.id] ? '...' : 'Réactiver'}
                          </button>
                        )}
                        <button
                          onClick={() => deleteCommande(cmd.id)}
                          disabled={deleting[cmd.id]}
                          className="px-2 md:px-3 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                        >
                          {deleting[cmd.id] ? '...' : 'Suppr'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 md:gap-4 mt-4">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 md:px-4 py-1.5 text-xs md:text-sm bg-white border border-gray-300 rounded shadow-sm hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ← Précédent
            </button>
            <span className="text-xs md:text-sm text-gray-600">
              Page {pagination.page} / {pagination.totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              disabled={page >= pagination.totalPages}
              className="px-3 md:px-4 py-1.5 text-xs md:text-sm bg-white border border-gray-300 rounded shadow-sm hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Suivant →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
