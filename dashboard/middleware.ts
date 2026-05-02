import { NextRequest, NextResponse } from 'next/server'
import { jwtVerify } from 'jose'

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'kumba-dashboard-secret-key-change-in-production-2025'
)

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Permettre l'accès à la page de login et aux API d'auth sans authentification
  if (pathname.startsWith('/login') || pathname.startsWith('/api/auth/login')) {
    return NextResponse.next()
  }

  // Vérifier le token d'authentification
  const token = request.cookies.get('auth-token')

  if (!token) {
    // Pas de token -> redirection vers login
    return NextResponse.redirect(new URL('/login', request.url))
  }

  try {
    // Vérifier la validité du token
    await jwtVerify(token.value, JWT_SECRET)
    // Token valide -> autoriser l'accès
    return NextResponse.next()
  } catch (error) {
    // Token invalide ou expiré -> redirection vers login
    const response = NextResponse.redirect(new URL('/login', request.url))
    // Supprimer le cookie invalide
    response.cookies.delete('auth-token')
    return response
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
