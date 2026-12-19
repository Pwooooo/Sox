import { useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Eye,
  EyeOff,
  Check,
  User,
  Mail,
  Lock,
  Calendar,
  ZoomOut,
  Wifi,
  Volume2,
  Folder,
  Terminal,
  Sparkles,
  MessageSquare,
  Settings,
} from 'lucide-react'
import { useAuth, validateUsername } from '@/lib/auth'
import { NovelianDeskScene } from '@/components/NovelianDeskScene'

interface AuthModalProps {
  mode?: 'both' | 'login-only'
  onClose?: () => void
}

function getPasswordStrength(pw: string): number {
  if (!pw) return 0
  let score = 0
  if (pw.length >= 8) score += 1
  if (pw.length >= 12) score += 1
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1
  return Math.min(4, Math.max(pw.length > 0 ? 1 : 0, score))
}

function isAtLeast13(birthday: string): boolean {
  if (!birthday) return false
  const dob = new Date(birthday)
  if (Number.isNaN(dob.getTime())) return false
  const today = new Date()
  let age = today.getFullYear() - dob.getFullYear()
  const m = today.getMonth() - dob.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age -= 1
  }
  return age >= 13
}

export function AuthModal({ mode = 'both', onClose }: AuthModalProps) {
  const { signIn, signUp, resendVerification, authUrlError, clearAuthUrlError } = useAuth()
  const [tab, setTab] = useState<'login' | 'register'>(mode === 'both' ? 'register' : 'login')
  const [birthday, setBirthday] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [agreedTerms, setAgreedTerms] = useState(false)
  const [keepLoggedIn, setKeepLoggedIn] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [monitorZoomed, setMonitorZoomed] = useState(false)
  const screenRef = useRef<HTMLDivElement>(null)

  const resendEmailTarget = email.trim() || (identifier.includes('@') ? identifier.trim() : '')
  const handleResend = async () => {
    if (resending || !resendEmailTarget) return
    setError(null)
    clearAuthUrlError()
    setResending(true)
    try {
      const res = await resendVerification(resendEmailTarget)
      if (res.error) setError(res.error)
      else setInfo(`Verification email resent to ${resendEmailTarget}! Check your inbox and spam folder.`)
    } finally {
      setResending(false)
    }
  }

  const activeTab = mode === 'login-only' ? 'login' : tab
  const strength = useMemo(() => getPasswordStrength(password), [password])

  const switchTab = (next: 'login' | 'register') => {
    setTab(next)
    setError(null)
    setInfo(null)
    clearAuthUrlError()
    setPassword('')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    clearAuthUrlError()

    if (activeTab === 'register') {
      if (!isAtLeast13(birthday)) {
        setError('You must be at least 13 years old to create an account.')
        return
      }
      const usernameErr = validateUsername(username)
      if (usernameErr) {
        setError(usernameErr)
        return
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.')
        return
      }
      if (!agreedTerms) {
        setError('Please agree to the Terms of Service and Guidelines to continue.')
        return
      }
    }

    setSubmitting(true)
    try {
      if (activeTab === 'login') {
        const res = await signIn(identifier, password)
        if (res.error) {
          setError(res.error)
        } else {
          onClose?.()
        }
      } else {
        const res = await signUp(username, email, password)
        if (res.error) {
          setError(res.error)
        } else if (res.needsVerification) {
          setInfo('Account created! Check your email to verify, then log in.')
        } else {
          onClose?.()
        }
      }
    } finally {
      setSubmitting(false)
    }
  }

  const strengthColors = [
    'bg-white/10',
    'bg-rose-500',
    'bg-amber-400',
    'bg-sky-400',
    'bg-emerald-400',
  ]

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && monitorZoomed) setMonitorZoomed(false)
      }}
      className="min-h-screen w-full bg-[#090b0f] text-white select-none flex items-center justify-center p-4 md:p-6 relative overflow-hidden isolate"
    >
      {/* Live 3D POV Novelian Desk & Player-Model Keyboard-Mashing Scene */}
      <NovelianDeskScene zoomed={monitorZoomed} screenRef={screenRef} />

      {/* Soft Room Vignette */}
      <div
        className="fixed inset-0 z-[1] pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at center, rgba(9,11,15,0.0) 40%, rgba(9,11,15,0.5) 100%)',
        }}
      />

      {/* Zoom-out pill when focused on the monitor */}
      {monitorZoomed && (
        <button
          type="button"
          onClick={() => setMonitorZoomed(false)}
          className="fixed top-4 right-4 z-30 h-8 px-3 rounded-[5px] bg-[#141414]/85 hover:bg-[#1c1c1c] text-xs font-medium text-white/80 hover:text-white flex items-center gap-1.5 cursor-pointer border-none backdrop-blur-sm transition-colors"
        >
          <ZoomOut className="size-3.5" />
          <span>Zoom out</span>
        </button>
      )}

      {/* HTML Screen Overlay — locked to the exact projected 3D PC monitor face (Nov OS) */}
      <div
        ref={screenRef}
        onClick={() => {
          if (!monitorZoomed) setMonitorZoomed(true)
        }}
        className={`fixed z-10 overflow-hidden rounded-[2px] bg-[#0b0e14] flex flex-col ${
          monitorZoomed ? 'cursor-default' : 'cursor-pointer'
        }`}
        style={{
          left: '25%',
          top: '12%',
          width: '50%',
          height: '55%',
          boxShadow: 'inset 0 0 28px rgba(0,0,0,0.65)',
        }}
      >
        {/* Nov OS Wallpaper */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 22% 18%, rgba(56,189,248,0.14), transparent 45%), radial-gradient(circle at 82% 78%, rgba(2,176,112,0.12), transparent 45%), linear-gradient(160deg, #11151d 0%, #090c11 100%)',
          }}
        />

        {/* Nov OS Top Menu Bar */}
        <div className="relative z-20 h-6 px-3 bg-black/55 backdrop-blur-md flex items-center justify-between text-[10px] font-medium text-white/80 shrink-0">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 font-bold text-white">
              <img src="/logo.png" alt="Nov OS" className="size-3.5 object-contain" />
              <span>Nov OS</span>
            </span>
            <span className="text-white/50 hidden sm:inline">File</span>
            <span className="text-white/50 hidden sm:inline">Account</span>
            <span className="text-white/50 hidden sm:inline">Help</span>
          </div>
          <div className="flex items-center gap-2 text-white/65 tabular-numbers">
            <Wifi className="size-3" />
            <Volume2 className="size-3" />
            <span>
              {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        </div>

        {/* Desktop Area */}
        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center p-2 sm:p-3 overflow-hidden">
          {/* Desktop Icons (left edge) */}
          <div className="hidden sm:flex flex-col gap-2.5 absolute left-3 top-3 text-[9px] text-white/70 pointer-events-none">
            <div className="flex flex-col items-center gap-0.5 w-11">
              <div className="size-7 rounded-[5px] bg-white/[0.06] flex items-center justify-center">
                <img src="/logo.png" alt="" className="size-4 object-contain" />
              </div>
              <span className="truncate">Novelo</span>
            </div>
            <div className="flex flex-col items-center gap-0.5 w-11">
              <div className="size-7 rounded-[5px] bg-white/[0.06] flex items-center justify-center">
                <Folder className="size-3.5 text-sky-300/80" />
              </div>
              <span className="truncate">Files</span>
            </div>
            <div className="flex flex-col items-center gap-0.5 w-11">
              <div className="size-7 rounded-[5px] bg-white/[0.06] flex items-center justify-center">
                <Terminal className="size-3.5 text-emerald-300/80" />
              </div>
              <span className="truncate">Shell</span>
            </div>
          </div>

          {/* Native Nov OS Signup / Login Window */}
          <div
            className={`w-full max-w-[390px] max-h-full flex flex-col rounded-[6px] bg-[#141414]/96 shadow-[0_18px_48px_rgba(0,0,0,0.75)] overflow-hidden transition-transform duration-300 ${
              monitorZoomed ? 'scale-100' : 'scale-[0.88] sm:scale-[0.92]'
            }`}
          >
            {/* OS Window Title Bar */}
            <div className="h-7 px-3 bg-[#1c1c1c] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#ff5f57]" />
                <span className="size-2 rounded-full bg-[#febc2e]" />
                <span className="size-2 rounded-full bg-[#28c840]" />
              </div>
              <span className="text-[10px] font-semibold text-white/60 truncate">
                {activeTab === 'register' ? 'Novelo — Create Account' : 'Novelo — Sign In'}
              </span>
              <div className="w-8" />
            </div>

            {/* OS Window Content */}
            <div className="p-4 sm:p-5 overflow-y-auto no-scrollbar">
              <div className="flex items-center justify-center gap-2 mb-3">
                <img src="/logo.png" alt="Novelo" className="size-8 object-contain" />
                <h1 className="text-base sm:text-lg font-black tracking-tight text-white m-0">
                  {activeTab === 'register'
                    ? 'Create a Novelo account'
                    : mode === 'login-only'
                      ? 'Log in to Novelo Studio'
                      : 'Log in to Novelo'}
                </h1>
              </div>

        <form onSubmit={handleSubmit} className="relative z-10 flex flex-col gap-3.5">
          {(error || authUrlError) && (
            <div className="text-xs text-rose-300 text-center leading-snug flex flex-col items-center gap-1">
              <span>{error || authUrlError}</span>
              {authUrlError && resendEmailTarget && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResend}
                  className="text-[11px] font-semibold text-rose-200 hover:text-white underline bg-transparent border-none p-0 cursor-pointer disabled:opacity-50"
                >
                  {resending ? 'Sending...' : 'Resend verification email'}
                </button>
              )}
            </div>
          )}

          {info && (
            <div className="text-xs text-emerald-300 text-center leading-snug flex flex-col items-center gap-1">
              <span>{info}</span>
              {resendEmailTarget && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResend}
                  className="text-[11px] font-semibold text-emerald-200 hover:text-white underline bg-transparent border-none p-0 cursor-pointer disabled:opacity-50"
                >
                  {resending ? 'Sending...' : 'Resend verification email'}
                </button>
              )}
            </div>
          )}

          {activeTab === 'register' ? (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-white/90">Birthday</label>
                <div className="relative">
                  <Calendar className="size-3.5 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    required
                    value={birthday}
                    max={new Date().toISOString().split('T')[0]}
                    onChange={(e) => setBirthday(e.target.value)}
                    className="w-full h-10 pl-9 pr-3.5 rounded-[7px] bg-[#2e221b]/55 backdrop-blur-md hover:bg-[#382a21]/65 border border-[#f2c394]/[0.22] text-xs text-white focus:outline-none focus:border-[#ffe4b8]/50 focus:bg-[#36281f]/75 transition-all [color-scheme:dark]"
                  />
                </div>
                <span className="text-[11px] text-white/65">
                  You must be at least 13 years old.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-white/90">Username</label>
                  <div className="relative">
                    <User className="size-3.5 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={20}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Preferred username"
                      className="w-full h-10 pl-9 pr-3.5 rounded-[7px] bg-[#233423]/55 backdrop-blur-md hover:bg-[#2a3f2a]/65 border border-[#a8cf98]/[0.20] text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#ffe4b8]/45 focus:bg-[#283c28]/75 transition-all"
                    />
                  </div>
                  {username.length > 0 && validateUsername(username) && (
                    <span className="text-[10.5px] text-rose-300 leading-tight">
                      {validateUsername(username)}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-white/90">Email</label>
                  <div className="relative">
                    <Mail className="size-3.5 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-10 pl-9 pr-3.5 rounded-[7px] bg-[#233423]/55 backdrop-blur-md hover:bg-[#2a3f2a]/65 border border-[#a8cf98]/[0.20] text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#ffe4b8]/45 focus:bg-[#283c28]/75 transition-all"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-white/90">Password</label>
                <div className="relative">
                  <Lock className="size-3.5 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-10 pl-9 pr-10 rounded-[7px] bg-[#152216]/60 backdrop-blur-md hover:bg-[#1a2a1b]/70 border border-[#88b37c]/[0.18] text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#ffe4b8]/45 focus:bg-[#19281a]/78 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="size-8 rounded-lg flex items-center justify-center text-white/55 hover:text-white bg-transparent border-none cursor-pointer absolute right-1.5 top-1/2 -translate-y-1/2 transition-colors"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {[1, 2, 3, 4].map((seg) => (
                    <div
                      key={seg}
                      className={`h-[3px] rounded-full transition-colors duration-200 ${
                        strength >= seg ? strengthColors[strength] : 'bg-white/[0.12]'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] text-white/65">
                  Must be at least 8 characters long
                </span>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer pt-0.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={agreedTerms}
                  onClick={() => setAgreedTerms((v) => !v)}
                  className={`size-4 rounded-[6px] mt-0.5 shrink-0 flex items-center justify-center border transition-all cursor-pointer ${
                    agreedTerms
                      ? 'bg-white border-white text-[#0c0d10]'
                      : 'bg-white/[0.04] border-white/15 hover:border-white/35 text-transparent'
                  }`}
                >
                  <Check className="size-3 stroke-[3]" />
                </button>
                <span className="text-[11px] text-white/55 leading-relaxed">
                  I agree to the{' '}
                  <span className="text-white/85 underline">Terms of Service</span>,{' '}
                  <span className="text-white/85 underline">Privacy Policy</span>,{' '}
                  <span className="text-white/85 underline">Community Guidelines</span>, and{' '}
                  <span className="text-white/85 underline">Creator Guidelines</span>.
                </span>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={keepLoggedIn}
                  onClick={() => setKeepLoggedIn((v) => !v)}
                  className={`size-4 rounded-[6px] shrink-0 flex items-center justify-center border transition-all cursor-pointer ${
                    keepLoggedIn
                      ? 'bg-white border-white text-[#0c0d10]'
                      : 'bg-white/[0.04] border-white/15 hover:border-white/35 text-transparent'
                  }`}
                >
                  <Check className="size-3 stroke-[3]" />
                </button>
                <span className="text-[11px] text-white/70">Keep me logged in</span>
              </label>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-white/90">Username or Email</label>
                <div className="relative">
                  <User className="size-3.5 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter your username or email"
                    className="w-full h-10 pl-9 pr-3.5 rounded-[7px] bg-[#2e221b]/55 backdrop-blur-md hover:bg-[#382a21]/65 border border-[#f2c394]/[0.22] text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#ffe4b8]/50 focus:bg-[#36281f]/75 transition-all"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-white/90">Password</label>
                <div className="relative">
                  <Lock className="size-3.5 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-10 pl-9 pr-10 rounded-[7px] bg-[#152216]/60 backdrop-blur-md hover:bg-[#1a2a1b]/70 border border-[#88b37c]/[0.18] text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#ffe4b8]/45 focus:bg-[#19281a]/78 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="size-8 rounded-lg flex items-center justify-center text-white/55 hover:text-white bg-transparent border-none cursor-pointer absolute right-1.5 top-1/2 -translate-y-1/2 transition-colors"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer pt-0.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={keepLoggedIn}
                  onClick={() => setKeepLoggedIn((v) => !v)}
                  className={`size-4 rounded-[6px] shrink-0 flex items-center justify-center border transition-all cursor-pointer ${
                    keepLoggedIn
                      ? 'bg-white border-white text-[#0c0d10]'
                      : 'bg-white/[0.04] border-white/15 hover:border-white/35 text-transparent'
                  }`}
                >
                  <Check className="size-3 stroke-[3]" />
                </button>
                <span className="text-[11px] text-white/70">Keep me logged in</span>
              </label>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="novelo-btn-white mt-2 h-10 w-full disabled:opacity-50 font-semibold text-xs cursor-pointer transition-all active:scale-[0.99]"
          >
            {submitting
              ? 'Please wait...'
              : activeTab === 'register'
                ? 'Create an account'
                : 'Log in'}
          </button>

          {mode === 'both' && (
            <p className="text-xs text-white/50 text-center m-0 pt-2">
              {activeTab === 'register' ? 'Already have an account? ' : "Don't have an account? "}
              <button
                type="button"
                onClick={() => switchTab(activeTab === 'register' ? 'login' : 'register')}
                className="text-white font-bold bg-transparent border-none p-0 cursor-pointer hover:underline"
              >
                {activeTab === 'register' ? 'Log in' : 'Sign up'}
              </button>
            </p>
          )}

          {mode === 'login-only' && (
            <p className="text-[11px] text-white/40 text-center m-0 pt-1">
              Registration is only available on playnovelo.vercel.app or Novelo Player.
            </p>
          )}
        </form>
            </div>
          </div>
        </div>

        {/* Nov OS Bottom Dock */}
        <div className="relative z-20 h-9 flex items-center justify-center pb-1.5 shrink-0 pointer-events-none">
          <div className="px-2.5 py-1 rounded-[6px] bg-black/55 backdrop-blur-md flex items-center gap-2.5">
            <div className="size-5 rounded-[4px] bg-white/[0.12] flex items-center justify-center">
              <img src="/logo.png" alt="" className="size-3.5 object-contain" />
            </div>
            <div className="size-5 rounded-[4px] bg-white/[0.06] flex items-center justify-center text-white/65">
              <Sparkles className="size-3" />
            </div>
            <div className="size-5 rounded-[4px] bg-white/[0.06] flex items-center justify-center text-white/65">
              <MessageSquare className="size-3" />
            </div>
            <div className="size-5 rounded-[4px] bg-white/[0.06] flex items-center justify-center text-white/65">
              <Settings className="size-3" />
            </div>
          </div>
        </div>

        {/* Subtle monitor glass reflection & zoom hint */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(125deg, rgba(255,255,255,0.03) 0%, transparent 32%, transparent 100%)',
          }}
        />
        {!monitorZoomed && (
          <div className="absolute bottom-2 right-2.5 z-30 pointer-events-none px-2 py-0.5 rounded-[4px] bg-black/60 text-[9px] font-medium text-white/70">
            Click screen to zoom in
          </div>
        )}
      </div>
    </div>
  )
}
