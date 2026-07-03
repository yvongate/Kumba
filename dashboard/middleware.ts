import { NextRequest, NextResponse } from 'next/server'
import { jwtVerify } from 'jose'

// SÉCURITÉ : aucun secret de repli codé en dur. Si JWT_SECRET manque,
// on refuse tout (fail-secure) au lieu de tourner avec une clé publique forgeable.
const JWT_SECRET = process.env.JWT_SECRET
  ? new TextEncoder().encode(process.env.JWT_SECRET)
  : null

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Permettre l'accès à la page de login et aux API d'auth sans authentification
  if (pathname.startsWith('/login') || pathname.startsWith('/api/auth/login')) {
    return NextResponse.next()
  }

  const isApi = pathname.startsWith('/api/')

  // Refus d'accès : 401 JSON pour les API (un fetch qui suit une redirection
  // recevrait du HTML → parse silencieusement cassé), redirection pour les pages
  const deny = () => {
    if (isApi) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
    }
    const response = NextResponse.redirect(new URL('/login', request.url))
    response.cookies.delete('auth-token')
    return response
  }

  if (!JWT_SECRET) {
    console.error('JWT_SECRET non défini : accès refusé (configurer la variable d\'environnement)')
    return deny()
  }

  // Vérifier le token d'authentification
  const token = request.cookies.get('auth-token')

  if (!token) {
    return deny()
  }

  try {
    // Vérifier la validité du token
    await jwtVerify(token.value, JWT_SECRET)
    return NextResponse.next()
  } catch (error) {
    // Token invalide ou expiré
    return deny()
  }
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
}
