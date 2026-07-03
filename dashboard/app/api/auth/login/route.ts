import { NextRequest, NextResponse } from 'next/server'
import { SignJWT } from 'jose'
import crypto from 'crypto'

// SÉCURITÉ : aucun identifiant ni secret par défaut. Si une variable manque,
// la connexion est impossible (500 explicite) au lieu de tourner en mode forgeable.
const ADMIN_EMAIL = process.env.DASHBOARD_EMAIL
const ADMIN_PASSWORD = process.env.DASHBOARD_PASSWORD
const JWT_SECRET = process.env.JWT_SECRET
  ? new TextEncoder().encode(process.env.JWT_SECRET)
  : null

// Comparaison constant-time (évite le canal auxiliaire de timing du !==)
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a))
  const bufB = Buffer.from(String(b))
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

// Rate-limit simple en mémoire : 5 tentatives / 15 min par IP
// (par instance serverless — imparfait mais freine le brute-force)
const attempts = new Map<string, { count: number; resetAt: number }>()
const MAX_ATTEMPTS = 5
const WINDOW_MS = 15 * 60 * 1000

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const entry = attempts.get(ip)
  if (!entry || now > entry.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return false
  }
  entry.count++
  return entry.count > MAX_ATTEMPTS
}

export async function POST(request: NextRequest) {
  try {
    if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !JWT_SECRET) {
      console.error('Configuration manquante : DASHBOARD_EMAIL / DASHBOARD_PASSWORD / JWT_SECRET requis')
      return NextResponse.json(
        { error: 'Configuration serveur incomplète' },
        { status: 500 }
      )
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (isRateLimited(ip)) {
      return NextResponse.json(
        { error: 'Trop de tentatives, réessayez dans quelques minutes' },
        { status: 429 }
      )
    }

    const body = await request.json()
    const { email, password } = body

    // Validation basique
    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email et mot de passe requis' },
        { status: 400 }
      )
    }

    // Vérifier les identifiants (constant-time, sans court-circuit)
    const emailOk = safeEqual(email, ADMIN_EMAIL)
    const passwordOk = safeEqual(password, ADMIN_PASSWORD)
    if (!emailOk || !passwordOk) {
      return NextResponse.json(
        { error: 'Email ou mot de passe incorrect' },
        { status: 401 }
      )
    }

    // Créer le JWT token
    const token = await new SignJWT({ email, role: 'admin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('7d') // Token valide 7 jours
      .sign(JWT_SECRET)

    // Créer la réponse
    const response = NextResponse.json(
      { success: true, message: 'Connexion réussie' },
      { status: 200 }
    )

    // Définir le cookie httpOnly (SÉCURISÉ - pas dans localStorage)
    response.cookies.set('auth-token', token, {
      httpOnly: true, // ⚠️ Impossible d'accéder via JavaScript
      secure: process.env.NODE_ENV === 'production', // HTTPS uniquement en production
      sameSite: 'lax', // Protection CSRF
      maxAge: 60 * 60 * 24 * 7, // 7 jours
      path: '/',
    })

    return response
  } catch (error) {
    console.error('Erreur login:', error)
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    )
  }
}
