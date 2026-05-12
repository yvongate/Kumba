import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({
    hasEmail: !!process.env.DASHBOARD_EMAIL,
    hasPassword: !!process.env.DASHBOARD_PASSWORD,
    hasJWT: !!process.env.JWT_SECRET,
    emailStartsWith: process.env.DASHBOARD_EMAIL?.substring(0, 5) + '...',
    // NE PAS logger le mot de passe complet en prod
    env: process.env.NODE_ENV,
  })
}
