'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

interface DeliveredClient {
  id: number
  phone: string
  customerName: string | null
  deliveryAddress: string | null
  orderValue: number
  orderQuantity: number
  deliveredAt: string
  isActive: boolean
  lastMessage: string
  lastMessageAt: string
  messageCount: number
}

interface Message {
  id: number
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  isManual?: boolean
}

const RELANCE_TYPES: { key: string; label: string; media?: 'pdf' | 'video' }[] = [
  { key: 'nouvelles', label: 'Prise de nouvelles' },
  { key: 'guide_pdf', label: 'Guide PDF', media: 'pdf' },
  { key: 'temoignage_video', label: 'Vidéo témoignage', media: 'video' },
  { key: 'rachat', label: 'Fin de cure / rachat' },
]

export default function ClientsLivresPage() {
  const [clients, setClients] = useState<DeliveredClient[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null)
  const [selectedName, setSelectedName] = useState<string>('')
  const [messages, setMessages] = useState<Message[]>([])
  const [loadingMessages, setLoadingMessages] = useState(false)

  // Message manuel
  const [manualMessage, setManualMessage] = useState('')
  const [sending, setSending] = useState(false)

  // Filtre actif / inactif
  const [filter, setFilter] = useState<'active' | 'inactive'>('active')
  const [togglingId, setTogglingId] = useState<number | null>(null)

  // Raccourci : ouvrir directement un client si on arrive avec ?phone= (depuis une conversation)
  const [pendingPhone, setPendingPhone] = useState<string | null>(null)

  // Relances
  const [relanceHistory, setRelanceHistory] = useState<Record<string, string | null>>({})
  const [relanceType, setRelanceType] = useState('nouvelles')
  const [relanceFile, setRelanceFile] = useState<File | null>(null)
  const [sendingRelance, setSendingRelance] = useState(false)

  useEffect(() => {
    fetchClients()
  }, [filter])

  // Lire ?phone= à l'arrivée (raccourci depuis une conversation)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('phone')
    if (p) setPendingPhone(p)
  }, [])

  // Une fois les clients chargés, ouvrir automatiquement celui du ?phone=
  useEffect(() => {
    if (!pendingPhone || clients.length === 0) return
    const match = clients.find((c) => c.phone === pendingPhone)
    if (match) {
      handleSelectClient(match)
      setPendingPhone(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPhone, clients])

  async function fetchClients() {
    try {
      const res = await fetch(`/api/clients-livres?status=${filter}`, { cache: 'no-store' })
      // Session expirée → retour au login
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      const data = await res.json()
      setClients(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error('Erreur chargement clients:', error)
    } finally {
      setLoading(false)
    }
  }

  async function toggleActive(client: DeliveredClient) {
    setTogglingId(client.id)
    try {
      const res = await fetch(`/api/clients-livres/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !client.isActive })
      })
      if (!res.ok) throw new Error('Erreur')
      // Le client change de statut → il sort de la liste filtrée
      await fetchClients()
      if (selectedPhone === client.phone) {
        setSelectedPhone(null)
        setMessages([])
      }
    } catch (error) {
      console.error('Erreur changement statut:', error)
      alert('Erreur lors du changement de statut')
    } finally {
      setTogglingId(null)
    }
  }

  async function fetchMessages(phone: string) {
    setLoadingMessages(true)
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(phone)}`, { cache: 'no-store' })
      const data = await res.json()
      setMessages(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error('Erreur chargement messages:', error)
    } finally {
      setLoadingMessages(false)
    }
  }

  function handleSelectClient(client: DeliveredClient) {
    setSelectedPhone(client.phone)
    setSelectedName(client.customerName || client.phone)
    setRelanceType('nouvelles')
    setRelanceFile(null)
    fetchMessages(client.phone)
    fetchRelanceHistory(client.phone)
  }

  async function fetchRelanceHistory(phone: string) {
    try {
      const res = await fetch(`/api/relance?phone=${encodeURIComponent(phone)}`, { cache: 'no-store' })
      const data = await res.json()
      setRelanceHistory(data && typeof data === 'object' && !data.error ? data : {})
    } catch {
      setRelanceHistory({})
    }
  }

  async function handleSendRelance() {
    if (!selectedPhone || sendingRelance) return
    const def = RELANCE_TYPES.find((r) => r.key === relanceType)
    if (def?.media && !relanceFile) {
      alert(`Choisis d'abord ${def.media === 'video' ? 'une vidéo' : 'un PDF'}`)
      return
    }
    setSendingRelance(true)
    try {
      let res: Response
      if (def?.media && relanceFile) {
        // Envoi avec fichier (upload vers WhatsApp via le backend)
        res = await fetch(
          `/api/relance/media?phone=${encodeURIComponent(selectedPhone)}&type=${encodeURIComponent(relanceType)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': relanceFile.type || 'application/octet-stream',
              'x-filename': relanceFile.name,
            },
            body: relanceFile,
          }
        )
      } else {
        // Relance texte
        res = await fetch('/api/relance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: selectedPhone, type: relanceType }),
        })
      }
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erreur')
      alert(data.active ? 'Relance envoyée (gratuit, client actif) ✅' : 'Relance envoyée via template ✅')
      setRelanceFile(null)
      await fetchRelanceHistory(selectedPhone)
      await fetchMessages(selectedPhone)
    } catch (error) {
      alert(`Erreur: ${error instanceof Error ? error.message : 'inconnue'}`)
    } finally {
      setSendingRelance(false)
    }
  }

  function formatAgo(dateStr: string | null): string {
    if (!dateStr) return 'jamais'
    const days = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000)
    if (days <= 0) return "aujourd'hui"
    if (days === 1) return 'hier'
    return `il y a ${days} j`
  }

  async function handleSendManual() {
    if (!selectedPhone || !manualMessage.trim() || sending) return

    setSending(true)
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(selectedPhone)}/send-manual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: manualMessage.trim()
        })
      })

      if (!res.ok) throw new Error('Erreur envoi')

      setManualMessage('')
      // Recharger les messages
      await fetchMessages(selectedPhone)
    } catch (error) {
      console.error('Erreur envoi:', error)
      alert('Erreur lors de l\'envoi')
    } finally {
      setSending(false)
    }
  }

  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  function formatPrice(value: number): string {
    return new Intl.NumberFormat('fr-FR').format(value) + ' FCFA'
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
            <h1 className="text-xl sm:text-2xl font-bold text-gray-800">
              Clients Livrés
            </h1>
            <p className="text-sm text-gray-500">
              {clients.length} client(s) {filter === 'active' ? 'actifs' : 'inactifs'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/"
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 text-sm"
            >
              Toutes les conversations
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
        <div className="flex flex-col lg:flex-row gap-6">

          {/* Liste des clients livrés */}
          <div className="lg:w-1/3">
            <div className="bg-white rounded-lg shadow-sm">
              <div className="p-4 border-b">
                <h2 className="font-semibold text-gray-800 mb-3">Clients livrés</h2>
                <div className="flex gap-2">
                  <button
                    onClick={() => setFilter('active')}
                    className={`px-3 py-1 rounded-full text-sm font-medium ${
                      filter === 'active'
                        ? 'bg-green-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    Actifs
                  </button>
                  <button
                    onClick={() => setFilter('inactive')}
                    className={`px-3 py-1 rounded-full text-sm font-medium ${
                      filter === 'inactive'
                        ? 'bg-gray-700 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    Inactifs
                  </button>
                </div>
              </div>

              {clients.length === 0 ? (
                <div className="p-6 text-center text-gray-500">
                  {filter === 'active'
                    ? 'Aucun client actif pour le moment'
                    : 'Aucun client inactif'}
                </div>
              ) : (
                <div className="divide-y max-h-[70vh] overflow-y-auto">
                  {clients.map((client) => (
                    <div
                      key={client.id}
                      onClick={() => handleSelectClient(client)}
                      className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${
                        selectedPhone === client.phone ? 'bg-green-50 border-l-4 border-green-500' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-gray-900">
                          {client.customerName || 'Client'}
                        </span>
                        {client.isActive ? (
                          <span className="text-xs text-green-600 bg-green-100 px-2 py-1 rounded-full">
                            Actif
                          </span>
                        ) : (
                          <span className="text-xs text-gray-500 bg-gray-200 px-2 py-1 rounded-full">
                            Inactif
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-500 truncate">
                        {client.phone}
                      </p>
                      <div className="flex items-center justify-between mt-2 text-xs text-gray-400">
                        <span>{formatPrice(client.orderValue)}</span>
                        <span>{client.messageCount} msg</span>
                      </div>
                      <p className="text-xs text-gray-400 mt-1">
                        Livré le {formatDate(client.deliveredAt)}
                      </p>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleActive(client)
                        }}
                        disabled={togglingId === client.id}
                        className={`mt-3 w-full px-3 py-1.5 text-xs font-medium rounded-lg disabled:opacity-50 ${
                          client.isActive
                            ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            : 'bg-green-600 text-white hover:bg-green-700'
                        }`}
                      >
                        {togglingId === client.id
                          ? '...'
                          : client.isActive
                            ? 'Marquer inactif'
                            : 'Réactiver'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Conversation */}
          <div className="lg:w-2/3">
            <div className="bg-white rounded-lg shadow-sm h-[80vh] flex flex-col">
              {/* Header conversation */}
              <div className="p-4 border-b">
                {selectedPhone ? (
                  <div>
                    <h2 className="font-semibold text-gray-800">{selectedName}</h2>
                    <p className="text-sm text-gray-500">{selectedPhone}</p>
                  </div>
                ) : (
                  <p className="text-gray-500">Sélectionnez un client pour voir sa conversation</p>
                )}
              </div>

              {/* Module Relance */}
              {selectedPhone && (
                <div className="p-3 border-b bg-gray-50">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Relances</span>
                  <div className="grid grid-cols-2 gap-1 my-2 text-xs">
                    {RELANCE_TYPES.map((t) => (
                      <div key={t.key} className="flex justify-between bg-white rounded px-2 py-1 border">
                        <span className="text-gray-600 truncate">{t.label}</span>
                        <span className={relanceHistory[t.key] ? 'text-gray-500 ml-2 shrink-0' : 'text-gray-300 ml-2 shrink-0'}>
                          {formatAgo(relanceHistory[t.key] || null)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={relanceType}
                      onChange={(e) => {
                        setRelanceType(e.target.value)
                        setRelanceFile(null)
                      }}
                      className="border rounded px-2 py-1.5 text-sm"
                    >
                      {RELANCE_TYPES.map((t) => (
                        <option key={t.key} value={t.key}>{t.label}</option>
                      ))}
                    </select>
                    {RELANCE_TYPES.find((t) => t.key === relanceType)?.media && (
                      <label className="flex-1 flex items-center gap-2 border rounded px-2 py-1.5 text-sm cursor-pointer bg-white hover:bg-gray-50">
                        <span className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded text-xs whitespace-nowrap">
                          Choisir un fichier
                        </span>
                        <span className="text-gray-500 truncate">
                          {relanceFile ? relanceFile.name : (RELANCE_TYPES.find((t) => t.key === relanceType)?.media === 'video' ? 'Aucune vidéo' : 'Aucun PDF')}
                        </span>
                        <input
                          type="file"
                          accept={RELANCE_TYPES.find((t) => t.key === relanceType)?.media === 'video' ? 'video/*' : 'application/pdf'}
                          onChange={(e) => setRelanceFile(e.target.files?.[0] || null)}
                          className="hidden"
                        />
                      </label>
                    )}
                    <button
                      onClick={handleSendRelance}
                      disabled={sendingRelance}
                      className="px-4 py-1.5 bg-purple-600 text-white text-sm rounded hover:bg-purple-700 disabled:bg-gray-400"
                    >
                      {sendingRelance ? '...' : 'Relancer'}
                    </button>
                  </div>
                </div>
              )}

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {loadingMessages ? (
                  <div className="text-center text-gray-500">Chargement...</div>
                ) : selectedPhone ? (
                  messages.length === 0 ? (
                    <div className="text-center text-gray-500">Aucun message</div>
                  ) : (
                    messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex ${msg.role === 'assistant' ? 'justify-start' : 'justify-end'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-lg p-3 ${
                            msg.role === 'assistant'
                              ? msg.isManual
                                ? 'bg-yellow-100 text-yellow-900'
                                : 'bg-gray-100 text-gray-800'
                              : 'bg-green-600 text-white'
                          }`}
                        >
                          <p className="whitespace-pre-wrap text-sm">{msg.content}</p>
                          <p className={`text-xs mt-1 ${
                            msg.role === 'assistant' ? 'text-gray-400' : 'text-green-200'
                          }`}>
                            {new Date(msg.createdAt).toLocaleTimeString('fr-FR', {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                            {msg.isManual && ' (manuel)'}
                          </p>
                        </div>
                      </div>
                    ))
                  )
                ) : (
                  <div className="flex items-center justify-center h-full text-gray-400">
                    Cliquez sur un client pour voir la conversation
                  </div>
                )}
              </div>

              {/* Input message manuel */}
              {selectedPhone && (
                <div className="p-4 border-t">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={manualMessage}
                      onChange={(e) => setManualMessage(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSendManual()}
                      placeholder="Envoyer un message manuel..."
                      className="flex-1 px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                    />
                    <button
                      onClick={handleSendManual}
                      disabled={!manualMessage.trim() || sending}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                    >
                      {sending ? '...' : 'Envoyer'}
                    </button>
                  </div>
                  <p className="text-xs text-gray-400 mt-2">
                    Message envoyé en tant que Kumba (intervention manuelle)
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
