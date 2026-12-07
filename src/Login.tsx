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

export const pendingClinicInviteKey = 'openvet-pending-clinic-invite'
export const pendingRegistrationRouteKey = 'openvet-pending-registration-route'
export type AccountPath = 'client' | 'clinic' | 'join' | 'store'
type RegistrationRoute = AccountPath

type LoginProps = { onDemo: (clinic: string) => void; initialClinic: string }
type Mode = 'login' | 'register'

const friendlyError = (error: unknown) => {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : ''
  const errors: Record<string, string> = {
    'auth/invalid-email': 'Revisa el formato del correo electrónico.',
    'auth/invalid-credential': 'El correo o la contraseña no son correctos.',
    'auth/invalid-password': 'La contraseña no cumple los requisitos de la cuenta.',
    'auth/invalid-login-credentials': 'El correo o la contraseña no son correctos.',
    'auth/user-not-found': 'No encontramos una cuenta con ese correo. Puedes crearla si es tu primera vez.',
    'auth/user-disabled': 'Esta cuenta está desactivada. Contacta al administrador de tu clínica.',
    'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Inicia sesión.',
    'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
    'auth/operation-not-allowed': 'Ese método de acceso aún no está habilitado en Firebase.',
    'auth/popup-closed-by-user': 'Se cerró la ventana de Google antes de completar el acceso.',
    'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes e inténtalo de nuevo.',
    'auth/cancelled-popup-request': 'Ya hay una ventana de Google abierta. Complétala o ciérrala para volver a intentar.',
    'auth/too-many-requests': 'Hubo varios intentos. Espera un momento e inténtalo de nuevo.',
    'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase Authentication.',
    'auth/network-request-failed': 'No se pudo conectar con Firebase. Revisa tu conexión e inténtalo de nuevo.',
    'auth/account-exists-with-different-credential': 'Ya existe una cuenta con ese correo. Prueba el método con el que te registraste.',
  }
  return errors[code] ?? 'No se pudo completar el acceso. Inténtalo de nuevo o contacta al administrador de tu clínica.'
}
const stageRegistration = (route: RegistrationRoute, code: string) => {
  try {
    sessionStorage.setItem(pendingRegistrationRouteKey, route)
    const normalized = code.trim().toUpperCase()
    if (route === 'join' && normalized) sessionStorage.setItem(pendingClinicInviteKey, normalized)
    else sessionStorage.removeItem(pendingClinicInviteKey)
  } catch {
    // Authentication should still work if browser storage is unavailable.
  }
}

const clearStagedInvite = () => {
  try {
    sessionStorage.removeItem(pendingClinicInviteKey)
    sessionStorage.removeItem(pendingRegistrationRouteKey)
  } catch { /* Nothing else depends on browser storage. */ }
}

export default function Login({ onDemo, initialClinic }: LoginProps) {
  const [mode, setMode] = useState<Mode>('login')
  const [busy, setBusy] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [registrationRoute, setRegistrationRoute] = useState<RegistrationRoute>('client')
  const [inviteCode, setInviteCode] = useState('')
  const demoClinic = initialClinic || 'Clínica Open Vet'

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')

    if (mode === 'register' && password !== confirmPassword) {
      setError('Las contraseñas no coinciden. Revísalas e inténtalo de nuevo.')
      return
    }
    if (mode === 'register' && registrationRoute === 'join' && !inviteCode.trim()) {
      setError('Escribe el código de invitación de tu clínica antes de continuar.')
      return
    }
    if (!firebaseAuth || !firebaseReady) {
      setError('El acceso con Firebase no está configurado. Puedes entrar al demo mientras se completa la configuración.')
      return
    }

    setBusy(true)
    if (mode === 'register') stageRegistration(registrationRoute, inviteCode)
    else clearStagedInvite()
    try {
      if (mode === 'register') {
        const result = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password)
        if (displayName.trim()) await updateProfile(result.user, { displayName: displayName.trim() })
      } else {
        await signInWithEmailAndPassword(firebaseAuth, email.trim(), password)
      }
    } catch (authError) {
      clearStagedInvite()
      setError(friendlyError(authError))
    } finally {
      setBusy(false)
    }
  }

  const signInGoogle = async () => {
    setError('')
    setMessage('')
    if (mode === 'register' && registrationRoute === 'join' && !inviteCode.trim()) {
      setError('Escribe el código de invitación de tu clínica antes de continuar.')
      return
    }
    if (!firebaseAuth || !firebaseReady) {
      setError('El acceso con Firebase no está configurado. Puedes entrar al demo mientras se completa la configuración.')
      return
    }

    setBusy(true)
    if (mode === 'register') stageRegistration(registrationRoute, inviteCode)
    else clearStagedInvite()
    try {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(firebaseAuth, provider)
    } catch (authError) {
      clearStagedInvite()
      setError(friendlyError(authError))
    } finally {
      setBusy(false)
    }
  }

  const resetPassword = async () => {
    setError('')
    setMessage('')
    if (!email.trim()) {
      setError('Escribe tu correo electrónico para enviarte el enlace de recuperación.')
      return
    }
    if (!firebaseAuth || !firebaseReady) {
      setError('La recuperación de contraseña estará disponible cuando Firebase esté configurado.')
      return
    }

    setResetBusy(true)
    try {
      await sendPasswordResetEmail(firebaseAuth, email.trim())
      setMessage('Si existe una cuenta con ese correo, recibirás un enlace para cambiar la contraseña.')
    } catch (authError) {
      setError(friendlyError(authError))
    } finally {
      setResetBusy(false)
    }
  }

  const switchMode = () => {
    setMode((current) => current === 'login' ? 'register' : 'login')
    setRegistrationRoute('client')
    setInviteCode('')
    clearStagedInvite()
    setPassword('')
    setConfirmPassword('')
    setError('')
    setMessage('')
  }

  return <main className="login-page">
    <section className="login-story" aria-label="Open Vet para clínicas veterinarias">
      <div className="login-brand"><span className="login-brand-mark" aria-hidden="true">🐾</span><span>Open Vet</span><i>GESTIÓN VETERINARIA</i></div>
      <div className="login-story-copy"><span className="login-kicker"><i /> TU CLÍNICA, MÁS CERCA</span><h1>Todo el cuidado<br />en un solo lugar.</h1><p>Agenda, historiales, vacunas y seguimiento para cada especie que llega a tu clínica.</p><div className="login-species" aria-label="Atención para distintas especies"><span>🐕</span><span>🐈</span><span>🐎</span><span>🦜</span><span>🐄</span><span>🐢</span><small>y muchos más</small></div></div>
      <div className="login-story-footer"><span>Diseñado para la atención veterinaria en Costa Rica.</span><span>Open Vet</span></div>
      <div className="login-orbit orbit-one" /><div className="login-orbit orbit-two" /><div className="login-orbit orbit-three" />
    </section>
    <section className="login-side" aria-labelledby="login-title"><div className="login-card">
      <div className="login-mobile-brand"><span aria-hidden="true">🐾</span><strong>Open Vet</strong></div>
      <span className="login-card-kicker">BIENVENIDO A OPEN VET</span>
      <h2 id="login-title">{mode === 'login' ? 'Inicia sesión' : 'Crea tu cuenta'}</h2>
      <p className="login-intro">{mode === 'login' ? 'Inicia sesión con Google/Gmail o con correo y contraseña. Open Vet abrirá el espacio asociado a tu cuenta.' : 'Elige qué tipo de cuenta vas a crear. Si ya tienes cuenta, inicia sesión y Open Vet reconocerá tu espacio.'}</p>

      {mode === 'register' && <div className="login-path-options register-path-options" role="radiogroup" aria-label="Tipo de cuenta nueva">
        <button className={`login-path-option${registrationRoute === 'client' ? ' login-path-option-active' : ''}`} type="button" role="radio" aria-checked={registrationRoute === 'client'} onClick={() => { setRegistrationRoute('client'); setInviteCode(''); setError('') }} disabled={busy || resetBusy}><strong>Cliente</strong><span>Crear una cuenta personal para tiendas, clínicas y pedidos.</span></button>
        <button className={`login-path-option${registrationRoute === 'clinic' ? ' login-path-option-active' : ''}`} type="button" role="radio" aria-checked={registrationRoute === 'clinic'} onClick={() => { setRegistrationRoute('clinic'); setInviteCode(''); setError('') }} disabled={busy || resetBusy}><strong>Clínica / administrador</strong><span>Crear un espacio de trabajo veterinario.</span></button>
        <button className={`login-path-option${registrationRoute === 'store' ? ' login-path-option-active' : ''}`} type="button" role="radio" aria-checked={registrationRoute === 'store'} onClick={() => { setRegistrationRoute('store'); setInviteCode(''); setError('') }} disabled={busy || resetBusy}><strong>Tienda / proveedor</strong><span>Crear el catálogo de El Colono u otra tienda.</span></button>
        <button className={`login-path-option${registrationRoute === 'join' ? ' login-path-option-active' : ''}`} type="button" role="radio" aria-checked={registrationRoute === 'join'} onClick={() => { setRegistrationRoute('join'); setError('') }} disabled={busy || resetBusy}><strong>Unirme con invitación</strong><span>Crear cuenta y abrir el espacio que te invitó.</span></button>
        {registrationRoute === 'join' && <label className="login-path-invite">Código de invitación<input name="inviteCode" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={35} placeholder="OV-…" value={inviteCode} onChange={(event) => setInviteCode(event.target.value.toUpperCase())} disabled={busy || resetBusy} required /></label>}
      </div>}

      <button className="google-button" type="button" onClick={() => { void signInGoogle() }} disabled={!firebaseReady || busy || resetBusy}>
        <span className="google-g" aria-hidden="true">G</span>{busy ? 'Conectando con Google…' : mode === 'login' ? 'Continuar con Google / Gmail' : 'Registrarse con Google / Gmail'}
      </button>
      <div className="login-separator"><span /> <small>o usa tu correo</small> <span /></div>

      <form className="login-form" onSubmit={(event) => { void submit(event) }}>
        {mode === 'register' && <label htmlFor="login-name">Nombre completo<input id="login-name" name="displayName" autoComplete="name" maxLength={80} placeholder="Tu nombre" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required disabled={busy || resetBusy} /></label>}
        <label htmlFor="login-email">Correo electrónico<input id="login-email" name="email" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" placeholder="nombre@gmail.com" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={busy || resetBusy} /></label>
        <label htmlFor="login-password">Contraseña
          <span className="password-field"><input id="login-password" name="password" type={passwordVisible ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="Mínimo 6 caracteres" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required disabled={busy || resetBusy} /><button className="password-toggle" type="button" onClick={() => setPasswordVisible((visible) => !visible)} aria-label={passwordVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={passwordVisible} disabled={busy || resetBusy}>{passwordVisible ? 'Ocultar' : 'Mostrar'}</button></span>
        </label>
        {mode === 'register' && <label htmlFor="login-confirm-password">Confirma tu contraseña<input id="login-confirm-password" name="confirmPassword" type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" placeholder="Escribe la contraseña otra vez" minLength={6} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required disabled={busy || resetBusy} /></label>}
        {mode === 'login' && <button className="forgot-link" type="button" onClick={() => { void resetPassword() }} disabled={busy || resetBusy}>{resetBusy ? 'Enviando enlace…' : '¿Olvidaste tu contraseña?'}</button>}
        {error && <div className="login-message login-error" role="alert">{error}</div>}
        {message && <div className="login-message login-success" role="status">{message}</div>}
        <button className="login-submit" type="submit" disabled={!firebaseReady || busy || resetBusy}>{busy ? 'Conectando…' : mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}<span aria-hidden="true">→</span></button>
      </form>

      <div className="login-switch">{mode === 'login' ? '¿Primera vez en Open Vet?' : '¿Ya tienes una cuenta?'} <button type="button" onClick={switchMode} disabled={busy || resetBusy}>{mode === 'login' ? 'Crea tu cuenta' : 'Inicia sesión'}</button></div>
      <div className="login-demo-divider"><span /> <small>¿Solo quieres conocer la app?</small> <span /></div>
      <button className="demo-login" type="button" onClick={() => { clearStagedInvite(); onDemo(demoClinic) }}>Entrar al modo de demostración</button>
      {!firebaseReady && <div className="firebase-hint"><span aria-hidden="true">ⓘ</span><p>El acceso con correo y Google aún no está configurado. El demo funciona sin iniciar sesión.</p></div>}
      <div className="login-terms">La ruta de clínica requiere autorización; los clientes no acceden a historiales ni operaciones clínicas.</div>
      <div className="login-terms">Las invitaciones se canjean al crear una cuenta. Open Vet reconoce automáticamente el espacio de las cuentas existentes.</div>
    </div><span className="login-support">¿Necesitas ayuda? <a href="mailto:soporte@vetai.app">Contacta soporte</a></span></section>
  </main>
}
