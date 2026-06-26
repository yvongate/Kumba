// Appels vers le backend Express (Render).
// Centralise l'URL et la clé de sécurité (x-api-key) pour ne pas les répéter.

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

/**
 * fetch() vers le backend avec la clé interne ajoutée automatiquement.
 * @param path chemin commençant par "/" (ex: "/api/relance")
 */
export function backendFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set('x-api-key', process.env.INTERNAL_API_KEY || '')
  return fetch(`${BACKEND_URL}${path}`, { ...init, headers })
}
