'use client'

import { useState, useEffect, useCallback } from 'react'

interface Kpi {
  value: number
  prev?: number
  deltaPct?: number
}

interface StatsData {
  period: string
  kpis: {
    revenue: Kpi
    orders: Kpi
    delivered: Kpi
    conversations: Kpi
    conversionRate: Kpi
    avgBasket: Kpi
    activeClients: Kpi
  }
  monthGoal: { goal: number; revenue: number; reached: boolean; pct: number; month: string }
  funnel: { conversations: number; orders: number; delivered: number; cancelled?: number }
  series: Array<{ date: string; revenue: number; orders: number }>
  recent: Array<{ kind: 'delivered' | 'order'; name: string; value: number; at: string }>
}

const PERIODS = [
  { key: '7', label: '7 jours' },
  { key: '30', label: '30 jours' },
  { key: '90', label: '90 jours' },
  { key: 'all', label: 'Tout' },
]

const fmtMoney = (v: number) => v.toLocaleString('fr-FR') + ' F'
const fmtNum = (v: number) => v.toLocaleString('fr-FR')

function Delta({ deltaPct }: { deltaPct?: number }) {
  if (deltaPct === undefined) return null
  const up = deltaPct >= 0
  return (
    <span className={`text-xs font-medium ${up ? 'text-green-600' : 'text-red-500'}`}>
      {up ? '▲' : '▼'} {Math.abs(deltaPct)}%
    </span>
  )
}

function KpiCard({
  label,
  value,
  delta,
  accent = false,
}: {
  label: string
  value: string
  delta?: number
  accent?: boolean
}) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        accent ? 'bg-green-600 text-white border-green-600' : 'bg-white border-gray-200'
      }`}
    >
      <div className={`text-xs uppercase tracking-wide ${accent ? 'text-green-100' : 'text-gray-500'}`}>
        {label}
      </div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <div className="text-2xl font-bold">{value}</div>
        {!accent && <Delta deltaPct={delta} />}
      </div>
      {accent && delta !== undefined && (
        <div className="mt-1 text-xs text-green-100">
          {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}% vs période précédente
        </div>
      )}
    </div>
  )
}

function MonthGoal({ goal }: { goal: StatsData['monthGoal'] }) {
  const pct = Math.min(100, goal.pct)
  const reached = goal.reached
  const remaining = Math.max(0, goal.goal - goal.revenue)
  return (
    <div
      className={`rounded-xl border p-4 ${
        reached ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-gray-200'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div>
          <div className={`text-xs uppercase tracking-wide ${reached ? 'text-green-100' : 'text-gray-500'}`}>
            Objectif du mois — {goal.month}
          </div>
          <div className="mt-0.5 text-2xl font-bold">
            {fmtMoney(goal.revenue)}{' '}
            <span className={`text-sm font-normal ${reached ? 'text-green-100' : 'text-gray-400'}`}>
              / {fmtMoney(goal.goal)}
            </span>
          </div>
        </div>
        <div className="text-right shrink-0">
          {reached ? (
            <span className="inline-flex items-center gap-1 bg-white/20 px-2.5 py-1 rounded-full text-sm font-semibold">
              ✅ Atteint
            </span>
          ) : (
            <span className="text-2xl font-bold text-gray-800">{goal.pct}%</span>
          )}
        </div>
      </div>
      <div className={`h-3 rounded-full overflow-hidden ${reached ? 'bg-white/25' : 'bg-gray-100'}`}>
        <div
          className={`h-full rounded-full ${reached ? 'bg-white' : 'bg-green-600'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className={`mt-2 text-xs ${reached ? 'text-green-100' : 'text-gray-500'}`}>
        {reached
          ? '🎉 Objectif minimum du mois validé, bravo !'
          : `Encore ${fmtMoney(remaining)} pour valider l'objectif`}
      </div>
    </div>
  )
}

function RevenueChart({ series }: { series: StatsData['series'] }) {
  const w = 720
  const h = 180
  const values = series.map((s) => s.revenue)
  const max = Math.max(1, ...values)
  const n = values.length
  const stepX = n > 1 ? w / (n - 1) : 0
  const pts = values.map((v, i) => [i * stepX, h - (v / max) * h] as const)
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${line} L${w},${h} L0,${h} Z`

  const fmtShortDate = (d: string) => {
    const date = new Date(d)
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
  }

  const hasData = max > 1
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-gray-800">Chiffre d&apos;affaires</h2>
        <span className="text-xs text-gray-400">max {fmtMoney(max)}</span>
      </div>
      {hasData ? (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44" preserveAspectRatio="none">
          <defs>
            <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16a34a" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#16a34a" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#rev)" />
          <path d={line} fill="none" stroke="#16a34a" strokeWidth="2" />
        </svg>
      ) : (
        <div className="h-44 flex items-center justify-center text-gray-400 text-sm">
          Pas encore de ventes livrées sur cette période
        </div>
      )}
      {series.length > 1 && (
        <div className="flex justify-between text-xs text-gray-400 mt-2">
          <span>{fmtShortDate(series[0].date)}</span>
          <span>{fmtShortDate(series[Math.floor(series.length / 2)].date)}</span>
          <span>{fmtShortDate(series[series.length - 1].date)}</span>
        </div>
      )}
    </div>
  )
}

function Funnel({ funnel }: { funnel: StatsData['funnel'] }) {
  const max = Math.max(1, funnel.conversations)
  const rows = [
    { label: 'Conversations', value: funnel.conversations, color: 'bg-blue-500' },
    { label: 'Commandes', value: funnel.orders, color: 'bg-amber-500' },
    { label: 'Livrées', value: funnel.delivered, color: 'bg-green-600' },
  ]
  const rate = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="font-semibold text-gray-800 mb-3">Funnel de conversion</h2>
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.label}>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-gray-600">{r.label}</span>
              <span className="font-semibold text-gray-800">{fmtNum(r.value)}</span>
            </div>
            <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full ${r.color} rounded-full`} style={{ width: `${(r.value / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 mt-4 text-xs text-gray-500">
        <span>Conv → Cmd : <b className="text-gray-700">{rate(funnel.orders, funnel.conversations)}%</b></span>
        <span>Cmd → Livré : <b className="text-gray-700">{rate(funnel.delivered, funnel.orders)}%</b></span>
        {(funnel.cancelled ?? 0) > 0 && (
          <span className="text-red-600">
            ⚠️ Refusées : <b>{funnel.cancelled}</b> ({rate(funnel.cancelled ?? 0, funnel.orders)}% de fuite COD)
          </span>
        )}
      </div>
    </div>
  )
}

function RecentActivity({ recent }: { recent: StatsData['recent'] }) {
  const fmtAgo = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 60) return `il y a ${mins} min`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `il y a ${hours}h`
    const days = Math.floor(hours / 24)
    return `il y a ${days}j`
  }
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="font-semibold text-gray-800 mb-3">Activité récente</h2>
      {recent.length === 0 ? (
        <div className="text-sm text-gray-400">Aucune activité</div>
      ) : (
        <ul className="divide-y divide-gray-100">
          {recent.map((e, i) => (
            <li key={i} className="py-2 flex items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span className="shrink-0">{e.kind === 'delivered' ? '✅' : '🛒'}</span>
                <span className="text-gray-700 truncate">
                  <b>{e.name}</b> — {e.kind === 'delivered' ? 'livrée' : 'a commandé'}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-gray-600 whitespace-nowrap">{fmtMoney(e.value)}</span>
                <span className="text-xs text-gray-400 whitespace-nowrap">{fmtAgo(e.at)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function VueEnsemble() {
  const [period, setPeriod] = useState('30')
  const [data, setData] = useState<StatsData | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch(`/api/stats?period=${period}`, { cache: 'no-store' })
      // Session expirée → retour au login
      if (res.status === 401) {
        window.location.href = '/login'
        return
      }
      const json = await res.json()
      // Garde de forme : une 500 renvoie {error} (truthy) → data.kpis.x planterait
      // le rendu et le fallback "Erreur de chargement" ne s'afficherait jamais
      setData(res.ok && json?.kpis ? json : null)
    } catch (e) {
      console.error('Erreur chargement stats:', e)
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    setLoading(true)
    fetchStats()
    const interval = setInterval(fetchStats, 30000)
    return () => clearInterval(interval)
  }, [fetchStats])

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    window.location.href = '/login'
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg md:text-xl font-bold text-green-600">Mon Bao — Vue d&apos;ensemble</h1>
            <p className="text-xs text-gray-500">Tableau de bord</p>
          </div>
          <div className="flex flex-wrap gap-1 md:gap-2">
            <a href="/" className="px-3 py-1 bg-gray-100 text-gray-700 text-sm rounded hover:bg-gray-200">Messages</a>
            <a href="/commandes" className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700">Commandes</a>
            <a href="/clients-livres" className="px-3 py-1 bg-emerald-600 text-white text-sm rounded hover:bg-emerald-700">Livrés</a>
            <button onClick={handleLogout} className="px-3 py-1 bg-red-600 text-white text-sm rounded hover:bg-red-700">Déco</button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-5 space-y-5">
        {/* Sélecteur de période */}
        <div className="flex gap-1 bg-white border border-gray-200 rounded-lg p-1 w-fit">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPeriod(p.key)}
              className={`px-3 py-1 text-sm rounded-md transition-colors ${
                period === p.key ? 'bg-green-600 text-white' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {loading && !data ? (
          <div className="text-center text-gray-500 py-20">Chargement…</div>
        ) : data ? (
          <>
            {/* KPIs principaux */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <KpiCard label="Chiffre d'affaires (livré)" value={fmtMoney(data.kpis.revenue.value)} delta={data.kpis.revenue.deltaPct} accent />
              <KpiCard label="Commandes reçues" value={fmtNum(data.kpis.orders.value)} delta={data.kpis.orders.deltaPct} />
              <KpiCard label="Taux de conversion" value={`${data.kpis.conversionRate.value}%`} delta={data.kpis.conversionRate.deltaPct} />
            </div>

            {/* Objectif mensuel */}
            {data.monthGoal && <MonthGoal goal={data.monthGoal} />}

            {/* KPIs secondaires */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <KpiCard label="Livrées" value={fmtNum(data.kpis.delivered.value)} delta={data.kpis.delivered.deltaPct} />
              <KpiCard label="Panier moyen" value={fmtMoney(data.kpis.avgBasket.value)} />
              <KpiCard label="Conversations" value={fmtNum(data.kpis.conversations.value)} delta={data.kpis.conversations.deltaPct} />
              <KpiCard label="Clients actifs" value={fmtNum(data.kpis.activeClients.value)} />
            </div>

            {/* Graphique CA */}
            <RevenueChart series={data.series} />

            {/* Funnel + activité */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <Funnel funnel={data.funnel} />
              <RecentActivity recent={data.recent} />
            </div>
          </>
        ) : (
          <div className="text-center text-gray-500 py-20">Erreur de chargement</div>
        )}
      </div>
    </div>
  )
}
