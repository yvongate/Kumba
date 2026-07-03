import { jwtVerify } from 'jose'
import { cookies } from 'next/headers'

// SÉCURITÉ : aucun secret de repli codé en dur (fail-secure si JWT_SECRET manque)
const JWT_SECRET = process.env.JWT_SECRET
  ? new TextEncoder().encode(process.env.JWT_SECRET)
  : null

export async function verifyAuth(): Promise<boolean> {
  try {
    if (!JWT_SECRET) return false

    const cookieStore = await cookies()
    const token = cookieStore.get('auth-token')

    if (!token?.value) {
      return false
    }

    // Vérifier et décoder le JWT
    await jwtVerify(token.value, JWT_SECRET)
    return true
  } catch (error) {
    // Token invalide ou expiré
    return false
  }
}

export async function getAuthUser(): Promise<{ email: string; role: string } | null> {
  try {
    if (!JWT_SECRET) return null

    const cookieStore = await cookies()
    const token = cookieStore.get('auth-token')

    if (!token?.value) {
      return null
    }

    const { payload } = await jwtVerify(token.value, JWT_SECRET)
    return {
      email: payload.email as string,
      role: payload.role as string,
    }
  } catch (error) {
    return null
  }
}
