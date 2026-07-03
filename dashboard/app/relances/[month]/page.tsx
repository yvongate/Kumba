'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'

interface Client {
  id: number
  phone: string
  name: string
  address: string
  deliveryPhone: string
  orderValue: number
  orderQuantity: number
  city: string
  purchaseDate: string
  followUpSentAt: string | null
  isRelanced: boolean
}

interface MonthStats {
  totalClients: number
  relancedClients: number
  totalValue: number
  totalQuantity: number
}

interface MonthData {
  month: string
  stats: MonthStats
  clients: Client[]
}

export default function MonthClientsPage() {
  const params = useParams()
  const month = params.month as string

  const [data, setData] = useState<MonthData | null>(null)
  const [loading, setLoading] = useState(true)
  const [relancing, setRelancing] = useState<{ [key: number]: boolean }>({})
  const [bulkRelancing, setBulkRelancing] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  useEffect(() => {
    if (month) {
      fetchClients()
    }
  }, [month])

  async function fetchClients() {
    try {
      const res = await fetch(`/api/relances/${month}`, { cache: 'no-store' })
      // Session expirée → retour au login
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      const result = await res.json()
      // Garde de forme : un mois invalide (400) ou une 500 renvoient {error}
      // → data.clients/data.stats planteraient le rendu
      setData(res.ok && result?.clients && result?.stats ? result : null)
      setLoading(false)
    } catch (error) {
      console.error('Erreur chargement clients:', error)
      setLoading(false)
    }
  }

  async function handleRelance(client: Client) {
    if (!confirm(`Envoyer une relance a ${client.phone} ?`)) {
      return
    }

    // Mise à jour fonctionnelle : le spread de l'état capturé écraserait
    // le flag d'une autre ligne en cours d'envoi
    setRelancing(prev => ({ ...prev, [client.id]: true }))

    try {
      const res = await fetch('/api/relances/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: client.phone,
          conversionId: client.id,
        }),
        cache: 'no-store',
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Erreur')
      }

      await fetchClients()
      alert('Relance envoyee !')
    } catch (error) {
      console.error('Erreur relance:', error)
      alert(`Erreur: ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    } finally {
      setRelancing(prev => ({ ...prev, [client.id]: false }))
    }
  }

  async function handleBulkRelance() {
    if (!data) return

    const clientsToRelance = data.clients.filter(c => !c.isRelanced)

    if (clientsToRelance.length === 0) {
      alert('Tous les clients ont deja ete relances !')
      return
    }

    if (!confirm(`Envoyer une relance a ${clientsToRelance.length} clients ?`)) {
      return
    }

    setBulkRelancing(true)

    try {
      const res = await fetch('/api/relances/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clients: clientsToRelance.map(c => ({
            phone: c.phone,
            conversionId: c.id,
          })),
        }),
        cache: 'no-store',
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Erreur')
      }

      const result = await res.json()
      await fetchClients()
      alert(`Relances envoyees: ${result.success} reussies, ${result.failed} echouees`)
    } catch (error) {
      console.error('Erreur relances bulk:', error)
      alert(`Erreur: ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    } finally {
      setBulkRelancing(false)
    }
  }

  function downloadCSV() {
    if (!data) return

    const headers = ['Nom', 'Adresse', 'Telephone', 'Quantite', 'Montant', 'Date achat', 'Relance']
    const rows = data.clients.map(c => [
      c.name,
      c.address,
      c.deliveryPhone,
      c.orderQuantity.toString(),
      c.orderValue.toString(),
      new Date(c.purchaseDate).toLocaleDateString('fr-FR'),
      c.isRelanced ? 'Oui' : 'Non',
    ])

    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `clients-${month}.csv`
    document.body.appendChild(a)
    a.click()
    window.URL.revokeObjectURL(url)
    document.body.removeChild(a)
  }

  async function handleLogout() {
    setLoggingOut(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
      window.location.href = '/login'
    } catch (error) {
      console.error('Erreur deconnexion:', error)
      setLoggingOut(false)
    }
  }

  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }

  function formatPrice(value: number): string {
    return `${value.toLocaleString()} FCFA`
  }

  // Parser le mois pour affichage
  const monthNames = [
    'Janvier', 'Fevrier', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Aout', 'Septembre', 'Octobre', 'Novembre', 'Decembre'
  ]
  const [yearStr, monthStr] = month?.split('-') || ['', '']
  const monthName = monthNames[parseInt(monthStr) - 1] || ''

  const clientsToRelance = data?.clients.filter(c => !c.isRelanced).length || 0

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-3 md:px-4 py-3 md:py-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <Link href="/relances" className="text-purple-600 hover:text-purple-800 text-xs md:text-sm">
                &larr; Retour
              </Link>
              <h1 className="text-xl md:text-2xl font-bold text-purple-600 mt-1">
                {monthName} {yearStr}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 md:gap-4">
              {clientsToRelance > 0 && (
                <button
                  onClick={handleBulkRelance}
                  disabled={bulkRelancing}
                  className="px-2 md:px-4 py-1 md:py-2 bg-purple-600 text-white text-xs md:text-sm rounded hover:bg-purple-700 disabled:bg-gray-400"
                >
                  {bulkRelancing ? 'Envoi...' : `Tout (${clientsToRelance})`}
                </button>
              )}
              <button
                onClick={downloadCSV}
                className="px-2 md:px-4 py-1 md:py-2 bg-gray-600 text-white text-xs md:text-sm rounded hover:bg-gray-700"
              >
                CSV
              </button>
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
      {data && (
        <div className="max-w-7xl mx-auto px-3 md:px-4 py-4 md:py-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4 mb-4 md:mb-6">
            <div className="bg-white p-3 md:p-4 rounded-lg shadow">
              <div className="text-xl md:text-2xl font-bold text-green-600">{data.stats.totalClients}</div>
              <div className="text-xs md:text-sm text-gray-500">Clients</div>
            </div>
            <div className="bg-white p-3 md:p-4 rounded-lg shadow">
              <div className="text-xl md:text-2xl font-bold text-blue-600">{data.stats.relancedClients}</div>
              <div className="text-xs md:text-sm text-gray-500">Relancés</div>
            </div>
            <div className="bg-white p-3 md:p-4 rounded-lg shadow">
              <div className="text-xl md:text-2xl font-bold text-orange-600">{clientsToRelance}</div>
              <div className="text-xs md:text-sm text-gray-500">À faire</div>
            </div>
            <div className="bg-white p-3 md:p-4 rounded-lg shadow">
              <div className="text-lg md:text-2xl font-bold text-purple-600">{formatPrice(data.stats.totalValue)}</div>
              <div className="text-xs md:text-sm text-gray-500">Valeur</div>
            </div>
          </div>

          {/* Liste des clients */}
          <div className="bg-white rounded-lg shadow overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase">Nom</th>
                  <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase hidden lg:table-cell">Adresse</th>
                  <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase hidden md:table-cell">Tel</th>
                  <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase hidden sm:table-cell">Qte</th>
                  <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase">Montant</th>
                  <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase hidden md:table-cell">Date</th>
                  <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase">Statut</th>
                  <th className="px-2 md:px-6 py-2 md:py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-4 text-center text-gray-500">
                      Chargement...
                    </td>
                  </tr>
                ) : !data || data.clients.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-4 text-center text-gray-500">
                      Aucun client
                    </td>
                  </tr>
                ) : (
                  data.clients.map((client) => (
                    <tr key={client.id} className="hover:bg-gray-50">
                      <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap text-xs md:text-sm font-medium text-gray-900">
                        <div className="truncate max-w-[80px] md:max-w-none">{client.name}</div>
                      </td>
                      <td className="px-2 md:px-6 py-2 md:py-4 text-xs md:text-sm text-gray-500 hidden lg:table-cell">
                        <div className="truncate max-w-[150px]">{client.address}</div>
                      </td>
                      <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-500 hidden md:table-cell">
                        {client.deliveryPhone}
                      </td>
                      <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-500 hidden sm:table-cell">
                        {client.orderQuantity}
                      </td>
                      <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap text-xs md:text-sm font-medium text-gray-900">
                        {formatPrice(client.orderValue)}
                      </td>
                      <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-500 hidden md:table-cell">
                        {formatDate(client.purchaseDate)}
                      </td>
                      <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap">
                        {client.isRelanced ? (
                          <span className="px-1 md:px-2 py-0.5 md:py-1 text-xs bg-green-100 text-green-800 rounded-full">
                            OK
                          </span>
                        ) : (
                          <span className="px-1 md:px-2 py-0.5 md:py-1 text-xs bg-orange-100 text-orange-800 rounded-full">
                            À faire
                          </span>
                        )}
                      </td>
                      <td className="px-2 md:px-6 py-2 md:py-4 whitespace-nowrap">
                        <div className="flex flex-col md:flex-row gap-1 md:gap-2">
                          <Link
                            href={`/?phone=${encodeURIComponent(client.phone)}`}
                            className="px-2 md:px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 text-center"
                          >
                            Conv
                          </Link>
                          {!client.isRelanced && (
                            <button
                              onClick={() => handleRelance(client)}
                              disabled={relancing[client.id]}
                              className="px-2 md:px-3 py-1 text-xs bg-purple-600 text-white rounded hover:bg-purple-700 disabled:bg-gray-400"
                            >
                              {relancing[client.id] ? '...' : 'Relancer'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
