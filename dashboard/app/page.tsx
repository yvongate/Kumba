'use client'

import { useState, useEffect, useRef, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'

// Session expirée (le middleware renvoie 401 pour les API) → retour au login
function redirectIfUnauthorized(res: Response): boolean {
  if (res.status === 401) {
    window.location.href = '/login'
    return true
  }
  return false
}

interface Message {
  id: number
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  isManual?: boolean
}

interface ConversationSummary {
  customerPhone: string
  lastMessage: string
  lastMessageAt: string
  messageCount: number
  hasOrder: boolean
}

// Composant qui gère les search params
function PhoneParamReader({ onPhoneDetected }: { onPhoneDetected: (phone: string) => void }) {
  const searchParams = useSearchParams()

  useEffect(() => {
    const phoneParam = searchParams.get('phone')
    if (phoneParam) {
      onPhoneDetected(phoneParam)
    }
  }, [searchParams, onPhoneDetected])

  return null
}

function DashboardContent() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)
  const [manualMessage, setManualMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [showSidebar, setShowSidebar] = useState(true)
  const [aiEnabled, setAiEnabled] = useState(true)
  const [togglingAi, setTogglingAi] = useState(false)
  // Filtre liste : toutes les conversations, ou seulement celles sans commande
  const [convFilter, setConvFilter] = useState<'all' | 'no-order'>('all')

  // Réf du téléphone sélectionné : ignorer les réponses fetch arrivées après
  // un changement de conversation (sinon les messages de l'ancienne s'affichent)
  const selectedPhoneRef = useRef<string | null>(null)
  useEffect(() => {
    selectedPhoneRef.current = selectedPhone
  }, [selectedPhone])

  // Charger la liste des conversations
  useEffect(() => {
    fetchConversations()
    // Polling toutes les 20 secondes (liste des conversations)
    const interval = setInterval(fetchConversations, 20000)
    return () => clearInterval(interval)
  }, [])

  // Charger les messages et le statut IA quand on selectionne une conversation
  useEffect(() => {
    if (selectedPhone) {
      fetchMessages(selectedPhone)
      fetchAiStatus(selectedPhone)
      // Polling pour les nouveaux messages (conversation ouverte)
      const interval = setInterval(() => fetchMessages(selectedPhone), 6000)
      return () => clearInterval(interval)
    }
  }, [selectedPhone])

  async function fetchConversations() {
    try {
      const res = await fetch('/api/conversations', { cache: 'no-store' })
      if (redirectIfUnauthorized(res)) return
      const data = await res.json()
      // Garde : une 500 renvoie {error} → sans ce filtre, .map() plante la page
      setConversations(Array.isArray(data) ? data : [])
      setLoading(false)
    } catch (error) {
      console.error('Erreur chargement conversations:', error)
      setLoading(false)
    }
  }

  async function fetchMessages(phone: string) {
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(phone)}`, { cache: 'no-store' })
      if (redirectIfUnauthorized(res)) return
      const data = await res.json()
      // Réponse périmée (l'utilisateur a changé de conversation entre-temps)
      if (selectedPhoneRef.current !== phone) return
      setMessages(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error('Erreur chargement messages:', error)
    }
  }

  async function fetchAiStatus(phone: string) {
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(phone)}/ai-toggle`, { cache: 'no-store' })
      if (redirectIfUnauthorized(res)) return
      const data = await res.json()
      // Sur erreur serveur, data.aiEnabled est undefined → défaut: activé
      setAiEnabled(res.ok && typeof data.aiEnabled === 'boolean' ? data.aiEnabled : true)
    } catch (error) {
      console.error('Erreur chargement statut IA:', error)
      setAiEnabled(true) // Défaut: activé
    }
  }

  async function toggleAi() {
    if (!selectedPhone || togglingAi) return

    setTogglingAi(true)
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(selectedPhone)}/ai-toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aiEnabled: !aiEnabled }),
        cache: 'no-store',
      })

      if (res.ok) {
        const data = await res.json()
        setAiEnabled(data.aiEnabled)
      }
    } catch (error) {
      console.error('Erreur toggle IA:', error)
    } finally {
      setTogglingAi(false)
    }
  }

  function formatPhone(phone: string): string {
    // Formater le numero pour affichage
    if (phone.startsWith('+225')) {
      return phone.replace('+225', '+225 ')
    }
    return phone
  }

  function formatTime(dateStr: string): string {
    const date = new Date(dateStr)
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  }

  function formatDate(dateStr: string): string {
    const date = new Date(dateStr)
    const today = new Date()
    if (date.toDateString() === today.toDateString()) {
      return 'Aujourd\'hui'
    }
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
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

  async function sendManualMessage() {
    if (!selectedPhone || !manualMessage.trim()) return

    setSending(true)
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(selectedPhone)}/send-manual`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: manualMessage.trim() }),
      })

      if (!res.ok) {
        // Message précis du backend (ex: fenêtre 24h fermée) plutôt qu'une
        // alerte générique. On NE vide PAS le champ : le texte est récupérable.
        const data = await res.json().catch(() => ({}))
        alert(data.error || 'Erreur lors de l\'envoi du message')
        return
      }

      // Recharger les messages pour voir le nouveau message
      await fetchMessages(selectedPhone)

      // Vider le champ
      setManualMessage('')

    } catch (error) {
      console.error('Erreur envoi message:', error)
      alert('Erreur lors de l\'envoi du message')
    } finally {
      setSending(false)
    }
  }

  // Sur mobile, cacher la sidebar quand une conversation est sélectionnée
  const handleSelectPhone = (phone: string) => {
    setSelectedPhone(phone)
    // Sur mobile, cacher la sidebar
    if (window.innerWidth < 768) {
      setShowSidebar(false)
    }
  }

  const handleBackToList = () => {
    setShowSidebar(true)
    setSelectedPhone(null)
  }

  // Conversations « non abouties » = personne n'a passé de commande
  const noOrderCount = conversations.filter((c) => !c.hasOrder).length
  const visibleConversations =
    convFilter === 'no-order' ? conversations.filter((c) => !c.hasOrder) : conversations

  return (
    <div className="flex h-screen">
      {/* Sidebar - Liste des conversations */}
      <div className={`${showSidebar ? 'flex' : 'hidden'} md:flex w-full md:w-1/3 md:max-w-md bg-white border-r border-gray-200 flex-col`}>
        {/* Header */}
        <div className="p-3 md:p-4 bg-gray-50 border-b">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h1 className="text-lg md:text-xl font-bold text-green-600">Kumba Dashboard</h1>
              <p className="text-xs md:text-sm text-gray-500">{conversations.length} conversation(s)</p>
            </div>
            <div className="flex flex-wrap gap-1 md:gap-2">
              <a
                href="/vue-ensemble"
                className="px-2 md:px-3 py-1 bg-gray-800 text-white text-xs md:text-sm rounded hover:bg-gray-900"
              >
                📊 Stats
              </a>
              <a
                href="/commandes"
                className="px-2 md:px-3 py-1 bg-green-600 text-white text-xs md:text-sm rounded hover:bg-green-700"
              >
                Commandes
              </a>
              <a
                href="/clients-livres"
                className="px-2 md:px-3 py-1 bg-emerald-600 text-white text-xs md:text-sm rounded hover:bg-emerald-700"
              >
                Livrés
              </a>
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

        {/* Filtres liste */}
        <div className="flex gap-1 px-3 py-2 border-b bg-white">
          <button
            onClick={() => setConvFilter('all')}
            className={`px-3 py-1 text-xs md:text-sm rounded-full transition-colors ${
              convFilter === 'all' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Toutes ({conversations.length})
          </button>
          <button
            onClick={() => setConvFilter('no-order')}
            className={`px-3 py-1 text-xs md:text-sm rounded-full transition-colors ${
              convFilter === 'no-order' ? 'bg-amber-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Sans commande ({noOrderCount})
          </button>
        </div>

        {/* Liste des conversations */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-4 text-center text-gray-500">Chargement...</div>
          ) : visibleConversations.length === 0 ? (
            <div className="p-4 text-center text-gray-500">
              {convFilter === 'no-order' ? 'Toutes les conversations ont abouti 🎉' : 'Aucune conversation'}
            </div>
          ) : (
            visibleConversations.map((conv) => (
              <div
                key={conv.customerPhone}
                onClick={() => handleSelectPhone(conv.customerPhone)}
                className={`p-3 md:p-4 border-b cursor-pointer hover:bg-gray-50 ${
                  selectedPhone === conv.customerPhone ? 'bg-green-50' : ''
                }`}
              >
                <div className="flex justify-between items-start">
                  <div className="font-medium text-gray-900">
                    {formatPhone(conv.customerPhone)}
                  </div>
                  <div className="text-xs text-gray-400">
                    {formatDate(conv.lastMessageAt)}
                  </div>
                </div>
                <div className="text-sm text-gray-500 truncate mt-1">
                  {conv.lastMessage}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-gray-400">{conv.messageCount} messages</span>
                  {conv.hasOrder ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-green-100 text-green-700">✅ Commande</span>
                  ) : (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">Sans commande</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Zone principale - Messages */}
      <div className={`${!showSidebar || selectedPhone ? 'flex' : 'hidden'} md:flex flex-1 flex-col bg-gray-100`}>
        {selectedPhone ? (
          <>
            {/* Header conversation */}
            <div className="p-3 md:p-4 bg-white border-b flex items-center justify-between">
              <div className="flex items-center">
                {/* Bouton retour sur mobile */}
                <button
                  onClick={handleBackToList}
                  className="md:hidden mr-2 p-1 text-gray-600 hover:text-gray-900"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <div className="w-8 h-8 md:w-10 md:h-10 bg-green-500 rounded-full flex items-center justify-center text-white font-bold mr-2 md:mr-3 text-sm md:text-base">
                  {selectedPhone.slice(-2)}
                </div>
                <div>
                  <div className="font-medium text-sm md:text-base">{formatPhone(selectedPhone)}</div>
                  <div className="text-xs md:text-sm text-gray-500">WhatsApp</div>
                </div>
              </div>

              <div className="flex items-center gap-1 md:gap-2">
                {/* Raccourci : ouvrir la fiche relance de ce client (Clients Livrés) */}
                <a
                  href={`/clients-livres?phone=${encodeURIComponent(selectedPhone)}`}
                  title="Ouvrir la fiche client pour relancer"
                  className="flex items-center gap-1 px-2 md:px-3 py-1 md:py-1.5 rounded-full text-xs md:text-sm font-medium bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                >
                  <span className="text-base">📋</span>
                  <span className="hidden sm:inline">Relancer</span>
                </a>

                {/* Toggle IA */}
                <button
                  onClick={toggleAi}
                  disabled={togglingAi}
                  className={`flex items-center gap-1 md:gap-2 px-2 md:px-3 py-1 md:py-1.5 rounded-full text-xs md:text-sm font-medium transition-colors ${
                    aiEnabled
                      ? 'bg-green-100 text-green-700 hover:bg-green-200'
                      : 'bg-orange-100 text-orange-700 hover:bg-orange-200'
                  } disabled:opacity-50`}
                >
                  <span className="text-base">{aiEnabled ? '🤖' : '👤'}</span>
                  <span className="hidden sm:inline">{aiEnabled ? 'IA ON' : 'IA OFF'}</span>
                  <span className="sm:hidden">{aiEnabled ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>

            {/* Messages */}
            <div
              className="flex-1 overflow-y-auto p-4"
              style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23e5ddd5\' fill-opacity=\'0.4\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")' }}
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`message-bubble shadow-sm ${
                    msg.role === 'user' ? 'message-user' : 'message-assistant'
                  }`}
                >
                  <div className="text-sm whitespace-pre-wrap">{msg.content}</div>
                  <div className="flex items-center justify-between mt-1">
                    <div className="text-xs text-gray-400">
                      {formatTime(msg.createdAt)}
                    </div>
                    {msg.isManual && (
                      <div className="text-xs bg-orange-100 text-orange-600 px-2 py-0.5 rounded">
                        Manuel
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Formulaire envoi message manuel */}
            <div className="p-2 md:p-4 bg-white border-t">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualMessage}
                  onChange={(e) => setManualMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && !sending && sendManualMessage()}
                  placeholder="Intervenir..."
                  disabled={sending}
                  className="flex-1 px-3 md:px-4 py-2 text-sm md:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none disabled:bg-gray-100"
                />
                <button
                  onClick={sendManualMessage}
                  disabled={sending || !manualMessage.trim()}
                  className="px-3 md:px-6 py-2 bg-green-600 text-white text-sm md:text-base rounded-lg hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed font-medium"
                >
                  {sending ? '...' : 'Envoyer'}
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-1 md:mt-2 hidden md:block">
                Le client verra ce message comme venant de Kumba
              </p>
            </div>
          </>
        ) : (
          <div className="hidden md:flex flex-1 items-center justify-center text-gray-400">
            <div className="text-center">
              <div className="text-6xl mb-4">💬</div>
              <div>Selectionne une conversation</div>
            </div>
          </div>
        )}
      </div>
      {/* Lire le paramètre phone de l'URL */}
      <Suspense fallback={null}>
        <PhoneParamReader onPhoneDetected={setSelectedPhone} />
      </Suspense>
    </div>
  )
}

// Export principal avec Suspense
export default function Dashboard() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-500">Chargement...</div>
      </div>
    }>
      <DashboardContent />
    </Suspense>
  )
}
