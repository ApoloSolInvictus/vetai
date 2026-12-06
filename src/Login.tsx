import { useState, type FormEvent } from 'react'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth'
import { firebaseAuth, firebaseReady } from './firebase'

type LoginProps = { onDemo: (clinic: string) => void; onSelectClinic: (clinic: string) => void; initialClinic: string }
type Mode = 'login' | 'register'

const friendlyError = (error: unknown) => {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : ''
  const errors: Record<string, string> = {
    'auth/invalid-email': 'Revisa el formato del correo electrónico.',
    'auth/invalid-credential': 'El correo o la contraseña no son correctos.',
    'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Inicia sesión.',
    'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
    'auth/popup-closed-by-user': 'Se cerró la ventana de Google antes de completar el acceso.',
    'auth/too-many-requests': 'Hubo varios intentos. Espera un momento e inténtalo de nuevo.',
    'auth/unauthorized-domain': 'Agrega este dominio a los dominios autorizados de Firebase.',
  }
  return errors[code] ?? 'No se pudo completar el acceso. Revisa Firebase e inténtalo de nuevo.'
}

export default function Login({ onDemo, onSelectClinic, initialClinic }: LoginProps) {
  const [mode, setMode] = useState<Mode>('login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [clinic, setClinic] = useState(initialClinic)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!clinic.trim()) {
      setError('Escribe el nombre o código de tu clínica.')
      return
    }
    onSelectClinic(clinic.trim())
    if (!firebaseAuth || !firebaseReady) {
      setError('Firebase aún no está configurado. Puedes entrar al demo o seguir la guía de configuración.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'register') {
        const result = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password)
        if (displayName.trim()) await updateProfile(result.user, { displayName: displayName.trim() })
      } else await signInWithEmailAndPassword(firebaseAuth, email.trim(), password)
    } catch (authError) {
      setError(friendlyError(authError))
    } finally {
      setBusy(false)
    }
  }

  const signInGoogle = async () => {
    setError('')
    setMessage('')
    if (!clinic.trim()) {
      setError('Escribe el nombre o código de tu clínica antes de continuar con Google.')
      return
    }
    onSelectClinic(clinic.trim())
    if (!firebaseAuth || !firebaseReady) {
      setError('Firebase aún no está configurado. Puedes entrar al demo o seguir la guía de configuración.')
      return
    }
    setBusy(true)
    try {
      await signInWithPopup(firebaseAuth, new GoogleAuthProvider())
    } catch (authError) {
      setError(friendlyError(authError))
    } finally {
      setBusy(false)
    }
  }

  const resetPassword = async () => {
    setError('')
    setMessage('')
    if (!email.trim()) {
      setError('Escribe tu correo para enviarte el enlace de recuperación.')
      return
    }
    if (!firebaseAuth || !firebaseReady) {
      setError('Configura Firebase para activar la recuperación de contraseña.')
      return
    }
    try {
      await sendPasswordResetEmail(firebaseAuth, email.trim())
      setMessage('Si la cuenta existe, recibirás un correo para cambiar la contraseña.')
    } catch (authError) {
      setError(friendlyError(authError))
    }
  }

  return <main className="login-page">
    <section className="login-story">
      <div className="login-brand"><span className="login-brand-mark">🐾</span><span>Open Vet</span><i>GESTIÓN VETERINARIA</i></div>
      <div className="login-story-copy"><span className="login-kicker"><i /> TU CLÍNICA, MÁS CERCA</span><h1>Todo el cuidado<br />en un solo lugar.</h1><p>Agenda, historiales, vacunas y seguimiento para cada especie que llega a tu clínica.</p><div className="login-species"><span>🐕</span><span>🐈</span><span>🐎</span><span>🦜</span><span>🐄</span><span>🐢</span><small>y muchos más</small></div></div>
      <div className="login-story-footer"><span>Diseñado para la atención veterinaria en Costa Rica.</span><span>Open Vet · MVP de prueba</span></div>
      <div className="login-orbit orbit-one" /><div className="login-orbit orbit-two" /><div className="login-orbit orbit-three" />
    </section>
    <section className="login-side"><div className="login-card">
      <span className="login-card-kicker">BIENVENIDO A OPEN VET</span>
      <h2>{mode === 'login' ? 'Inicia sesión' : 'Crea tu cuenta'}</h2>
      <p className="login-intro">{mode === 'login' ? 'Ingresa a tu espacio de trabajo veterinario.' : 'Registra una cuenta para empezar a organizar tu clínica.'}</p>
      <button className="google-button" type="button" onClick={signInGoogle} disabled={!firebaseReady || busy}><span className="google-g">G</span>{busy ? 'Conectando…' : mode === 'login' ? 'Continuar con Google' : 'Registrarse con Google'}</button>
      <div className="login-separator"><span /> <small>o continúa con tu correo</small> <span /></div>
      <form className="login-form" onSubmit={submit}>
        {mode === 'register' && <label>Nombre completo<input name="displayName" autoComplete="name" placeholder="Tu nombre" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></label>}
        <label>Clínica o código<input name="clinic" autoComplete="organization" placeholder="Ej. Clínica Open Vet o OPEN-SJ" value={clinic} onChange={(event) => setClinic(event.target.value)} required /></label>
        <label>Correo electrónico<input name="email" type="email" autoComplete="email" placeholder="nombre@clinica.com" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <label>Contraseña<input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="Mínimo 6 caracteres" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
        {mode === 'login' && <button className="forgot-link" type="button" onClick={resetPassword}>¿Olvidaste tu contraseña?</button>}
        {error && <div className="login-message login-error" role="alert">{error}</div>}
        {message && <div className="login-message login-success" role="status">{message}</div>}
        <button className="login-submit" type="submit" disabled={!firebaseReady || busy}>{busy ? 'Un momento…' : mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}<span>→</span></button>
      </form>
      <div className="login-switch">{mode === 'login' ? '¿Primera vez en Open Vet?' : '¿Ya tienes una cuenta?'} <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setMessage('') }}>{mode === 'login' ? 'Crea tu cuenta' : 'Inicia sesión'}</button></div>
      <button className="demo-login" type="button" onClick={() => onDemo(clinic.trim() || 'Clínica Open Vet')}>Entrar al modo de demostración</button>
      {!firebaseReady && <div className="firebase-hint"><span>ⓘ</span><p>El acceso con correo y Google se activa al configurar Firebase. El demo funciona sin claves.</p></div>}
      <div className="login-terms">Al continuar aceptas las políticas de uso de Open Vet.</div>
    </div><span className="login-support">¿Necesitas ayuda? <a href="mailto:soporte@vetai.app">Contacta soporte</a></span></section>
  </main>
}
