'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

interface MonthData {
  key: string
  month: string
  year: number
  monthNum: number
  totalClients: number
  relancedClients: number
  daysSinceOldest: number
}

export default function RelancesPage() {
  const [months, setMonths] = useState<MonthData[]>([])
  const [loading, setLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)

  useEffect(() => {
    fetchMonths()
  }, [])

  async function fetchMonths() {
    try {
      const res = await fetch('/api/relances', { cache: 'no-store' })
      const data = await res.json()
      setMonths(data)
      setLoading(false)
    } catch (error) {
      console.error('Erreur chargement mois:', error)
      setLoading(false)
    }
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

  // Stats globales
  const totalClients = months.reduce((sum, m) => sum + m.totalClients, 0)
  const totalRelanced = months.reduce((sum, m) => sum + m.relancedClients, 0)

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-purple-600">Relances</h1>
            <p className="text-sm text-gray-500">Relancer les clients par mois</p>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/commandes" className="text-green-600 hover:text-green-800">
              Commandes
            </Link>
            <Link href="/" className="text-green-600 hover:text-green-800">
              Conversations
            </Link>
            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="px-3 py-1 bg-red-600 text-white text-sm rounded hover:bg-red-700 disabled:bg-gray-400"
            >
              {loggingOut ? 'Deconnexion...' : 'Deconnexion'}
            </button>
          </div>
        </div>
      </header>

      {/* Stats */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-purple-600">{months.length}</div>
            <div className="text-sm text-gray-500">Mois avec achats</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-green-600">{totalClients}</div>
            <div className="text-sm text-gray-500">Clients livres (total)</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-blue-600">{totalRelanced}</div>
            <div className="text-sm text-gray-500">Deja relances</div>
          </div>
        </div>

        {/* Liste des mois */}
        <div className="bg-white rounded-lg shadow">
          <div className="p-4 border-b">
            <h2 className="text-lg font-semibold text-gray-700">Clients par mois</h2>
            <p className="text-sm text-gray-500">Cliquez sur un mois pour voir les clients</p>
          </div>

          {loading ? (
            <div className="p-8 text-center text-gray-500">Chargement...</div>
          ) : months.length === 0 ? (
            <div className="p-8 text-center text-gray-500">Aucun achat enregistre</div>
          ) : (
            <div className="divide-y">
              {months.map((monthData) => (
                <Link
                  key={monthData.key}
                  href={`/relances/${monthData.key}`}
                  className="block p-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-lg font-medium text-gray-900">
                        {monthData.month} {monthData.year}
                      </div>
                      <div className="text-sm text-gray-500">
                        {monthData.daysSinceOldest} jours depuis le premier achat
                      </div>
                    </div>
                    <div className="flex items-center gap-6">
                      <div className="text-right">
                        <div className="text-xl font-bold text-green-600">
                          {monthData.totalClients}
                        </div>
                        <div className="text-xs text-gray-500">clients</div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-bold text-blue-600">
                          {monthData.relancedClients}
                        </div>
                        <div className="text-xs text-gray-500">relances</div>
                      </div>
                      <div className="text-right">
                        <div className={`text-xl font-bold ${
                          monthData.totalClients - monthData.relancedClients > 0
                            ? 'text-orange-600'
                            : 'text-gray-400'
                        }`}>
                          {monthData.totalClients - monthData.relancedClients}
                        </div>
                        <div className="text-xs text-gray-500">a relancer</div>
                      </div>
                      <div className="text-gray-400">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
