import { NextRequest, NextResponse } from 'next/server'
import { SignJWT } from 'jose'

// Identifiants de connexion (depuis variables d'environnement)
const ADMIN_EMAIL = process.env.DASHBOARD_EMAIL || 'admin@example.com'
const ADMIN_PASSWORD = process.env.DASHBOARD_PASSWORD || 'changeme'

// Secret pour signer le JWT
const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'kumba-dashboard-secret-key-change-in-production-2025'
)

// Validation au démarrage
if (!process.env.DASHBOARD_EMAIL || !process.env.DASHBOARD_PASSWORD) {
  console.warn('⚠️ DASHBOARD_EMAIL ou DASHBOARD_PASSWORD non définis - utilisation valeurs par défaut (INSECURE)')
}
if (!process.env.JWT_SECRET) {
  console.warn('⚠️ JWT_SECRET non défini - utilisation valeur par défaut (INSECURE)')
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { email, password } = body

    // Validation basique
    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email et mot de passe requis' },
        { status: 400 }
      )
    }

    // Vérifier les identifiants
    if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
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
