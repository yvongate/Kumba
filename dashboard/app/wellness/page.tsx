'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

interface WellnessClient {
  phone: string
  name: string | null
  week: number
  lastCheck: string | null
}

interface WellnessStats {
  totalPending: number
  byWeek: { [key: number]: number }
  clients: WellnessClient[]
}

export default function WellnessPage() {
  const [stats, setStats] = useState<WellnessStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [sendingClient, setSendingClient] = useState<string | null>(null)

  useEffect(() => {
    fetchStats()
  }, [])

  async function fetchStats() {
    try {
      const res = await fetch('/api/wellness', { cache: 'no-store' })
      const data = await res.json()
      setStats(data)
    } catch (error) {
      console.error('Erreur chargement stats:', error)
    } finally {
      setLoading(false)
    }
  }

  async function sendAllWellnessChecks() {
    if (!confirm(`Envoyer les wellness checks a ${stats?.totalPending || 0} clients ?`)) {
      return
    }

    setSending(true)
    try {
      const res = await fetch('/api/wellness', {
        method: 'POST',
        cache: 'no-store',
      })

      const data = await res.json()
      alert(`Wellness checks envoyes: ${data.sent} reussis, ${data.failed} echecs`)
      await fetchStats()
    } catch (error) {
      console.error('Erreur envoi wellness:', error)
      alert('Erreur lors de l\'envoi')
    } finally {
      setSending(false)
    }
  }

  async function sendSingleWellnessCheck(phone: string) {
    if (!confirm(`Envoyer un wellness check a ...${phone} ?`)) {
      return
    }

    setSendingClient(phone)
    try {
      const res = await fetch('/api/wellness/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
        cache: 'no-store',
      })

      if (!res.ok) {
        throw new Error('Erreur envoi')
      }

      const data = await res.json()
      alert(`Message envoye (semaine ${data.week})`)
      await fetchStats()
    } catch (error) {
      console.error('Erreur envoi wellness:', error)
      alert('Erreur lors de l\'envoi')
    } finally {
      setSendingClient(null)
    }
  }

  function getWeekLabel(week: number): string {
    if (week === 1) return 'Semaine 1 - Energie'
    if (week === 2) return 'Semaine 2 - Digestion'
    if (week === 3) return 'Semaine 3 - Sommeil'
    if (week === 4) return 'Semaine 4 - Peau/Cheveux'
    return 'Apres 30 jours - Bilan'
  }

  function getWeekColor(week: number): string {
    const colors: { [key: number]: string } = {
      1: 'bg-green-100 text-green-800',
      2: 'bg-blue-100 text-blue-800',
      3: 'bg-purple-100 text-purple-800',
      4: 'bg-pink-100 text-pink-800',
      5: 'bg-orange-100 text-orange-800',
    }
    return colors[week] || 'bg-gray-100 text-gray-800'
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
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h1 className="text-2xl font-bold text-green-600">Wellness Checks</h1>
              <p className="text-sm text-gray-500">
                Suivi bien-etre hebdomadaire des clients livres
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {stats && stats.totalPending > 0 && (
                <button
                  onClick={sendAllWellnessChecks}
                  disabled={sending}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400"
                >
                  {sending ? 'Envoi...' : `Envoyer tout (${stats.totalPending})`}
                </button>
              )}
              <Link
                href="/clients-livres"
                className="px-4 py-2 bg-emerald-100 text-emerald-700 rounded-lg hover:bg-emerald-200"
              >
                Clients livres
              </Link>
              <Link
                href="/"
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
              >
                Conversations
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Stats par semaine */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
          {[1, 2, 3, 4, 5].map((week) => (
            <div key={week} className="bg-white p-4 rounded-lg shadow">
              <div className="text-2xl font-bold text-green-600">
                {stats?.byWeek[week] || 0}
              </div>
              <div className="text-xs text-gray-500">
                {week < 5 ? `Semaine ${week}` : 'Apres 30j'}
              </div>
            </div>
          ))}
        </div>

        {/* Info automatisation */}
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
          <div className="flex items-start gap-3">
            <span className="text-2xl">💚</span>
            <div>
              <h3 className="font-semibold text-green-800">Envoi automatique</h3>
              <p className="text-sm text-green-700">
                Les wellness checks sont envoyes automatiquement tous les jours a 10h00
                aux clients livres depuis plus d'une semaine et qui n'ont pas recu de
                message de suivi depuis 7 jours.
              </p>
            </div>
          </div>
        </div>

        {/* Liste des clients en attente */}
        <div className="bg-white rounded-lg shadow">
          <div className="p-4 border-b">
            <h2 className="font-semibold text-gray-800">
              Clients en attente de wellness check ({stats?.totalPending || 0})
            </h2>
          </div>

          {!stats || stats.clients.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              Aucun client en attente de wellness check
            </div>
          ) : (
            <div className="divide-y">
              {stats.clients.map((client, index) => (
                <div
                  key={index}
                  className="p-4 flex items-center justify-between hover:bg-gray-50"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center text-white font-bold">
                      {client.phone.slice(-2)}
                    </div>
                    <div>
                      <div className="font-medium text-gray-900">
                        {client.name || `...${client.phone}`}
                      </div>
                      <div className="text-sm text-gray-500">
                        ...{client.phone}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${getWeekColor(client.week)}`}>
                      {getWeekLabel(client.week)}
                    </span>

                    <button
                      onClick={() => sendSingleWellnessCheck(client.phone)}
                      disabled={sendingClient === client.phone}
                      className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700 disabled:bg-gray-400"
                    >
                      {sendingClient === client.phone ? '...' : 'Envoyer'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Explication des semaines */}
        <div className="mt-6 bg-white rounded-lg shadow p-4">
          <h3 className="font-semibold text-gray-800 mb-3">Focus par semaine</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            <div className="flex items-start gap-2">
              <span className={`px-2 py-1 rounded ${getWeekColor(1)}`}>S1</span>
              <span className="text-gray-600">Energie, premiers ressentis, adaptation</span>
            </div>
            <div className="flex items-start gap-2">
              <span className={`px-2 py-1 rounded ${getWeekColor(2)}`}>S2</span>
              <span className="text-gray-600">Digestion, confort intestinal, regularite</span>
            </div>
            <div className="flex items-start gap-2">
              <span className={`px-2 py-1 rounded ${getWeekColor(3)}`}>S3</span>
              <span className="text-gray-600">Sommeil, stress, bien-etre general</span>
            </div>
            <div className="flex items-start gap-2">
              <span className={`px-2 py-1 rounded ${getWeekColor(4)}`}>S4</span>
              <span className="text-gray-600">Peau, cheveux, ongles, vitalite</span>
            </div>
            <div className="flex items-start gap-2">
              <span className={`px-2 py-1 rounded ${getWeekColor(5)}`}>30j+</span>
              <span className="text-gray-600">Bilan global, fidelisation, renouvellement</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
