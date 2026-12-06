export async function readApiJson<T>(response: Response): Promise<T> {
  const text = await response.text()
  let payload: unknown
  try {
    payload = JSON.parse(text)
  } catch {
    const vercelError = response.headers.get('x-vercel-error')
    const reason = vercelError ? ` (${vercelError})` : ''
    throw new Error(`La función del servidor respondió sin JSON (HTTP ${response.status}${reason}). Revisa Runtime Logs y las variables de Vercel.`)
  }
  if (!response.ok) {
    const message = payload && typeof payload === 'object' && 'error' in payload ? String(payload.error) : ''
    throw new Error(message || `La solicitud al servidor falló (HTTP ${response.status}).`)
  }
  return payload as T
}
