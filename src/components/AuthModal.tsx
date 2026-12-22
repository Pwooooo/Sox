import { useMemo, useState, type FormEvent } from 'react'
import { Eye, EyeOff, Check, User, Mail, Lock, Calendar } from 'lucide-react'
import { useAuth, validateUsername } from '@/lib/auth'
import { RetroDitherBg } from '@/components/RetroDitherBg'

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
    <div className="min-h-screen w-full bg-[#0a0a0a] text-white flex items-stretch justify-center relative overflow-hidden">
      {/* Form Side (centered on mobile, left side on desktop) */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8 lg:max-w-[54%] overflow-hidden">
        <RetroDitherBg />
        <div className="relative z-10 w-full max-w-[420px] rounded-[6px] bg-[#141414]/95 backdrop-blur-xs p-6 sm:p-7 flex flex-col gap-5 shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
        {/* Header */}
        <div className="flex flex-col items-center gap-2 text-center">
          <img src="/logo.png" alt="Novelo" className="size-10 object-contain" />
          <h1 className="text-xl font-black tracking-tight text-white m-0">
            {activeTab === 'register'
              ? 'Create a Novelo account'
              : mode === 'login-only'
                ? 'Log in to Novelo Studio'
                : 'Log in to Novelo'}
          </h1>
          <p className="text-xs text-white/50 m-0">
            {activeTab === 'register'
              ? 'Fill in your details to get started.'
              : 'Welcome back. Sign in to continue.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {(error || authUrlError) && (
            <div className="text-xs text-rose-300 text-center leading-snug flex flex-col items-center gap-1 rounded-[5px] bg-rose-500/10 px-3 py-2">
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
            <div className="text-xs text-emerald-300 text-center leading-snug flex flex-col items-center gap-1 rounded-[5px] bg-emerald-500/10 px-3 py-2">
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
                <label className="text-xs font-semibold text-white/80">Birthday</label>
                <div className="relative">
                  <Calendar className="size-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    required
                    value={birthday}
                    max={new Date().toISOString().split('T')[0]}
                    onChange={(e) => setBirthday(e.target.value)}
                    className="w-full h-10 pl-9 pr-3 rounded-[6px] bg-[#1c1c1c] hover:bg-[#222222] border-none text-xs text-white focus:outline-none transition-colors [color-scheme:dark]"
                  />
                </div>
                <span className="text-[11px] text-white/45">
                  You must be at least 13 years old.
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-white/80">Username</label>
                <div className="relative">
                  <User className="size-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={20}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Preferred username"
                    className="w-full h-10 pl-9 pr-3 rounded-[6px] bg-[#1c1c1c] hover:bg-[#222222] border-none text-xs text-white placeholder:text-white/45 focus:outline-none transition-colors"
                  />
                </div>
                {username.length > 0 && validateUsername(username) && (
                  <span className="text-[11px] text-rose-300 leading-tight">
                    {validateUsername(username)}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-white/80">Email</label>
                <div className="relative">
                  <Mail className="size-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-10 pl-9 pr-3 rounded-[6px] bg-[#1c1c1c] hover:bg-[#222222] border-none text-xs text-white placeholder:text-white/45 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-white/80">Password</label>
                <div className="relative">
                  <Lock className="size-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 characters"
                    className="w-full h-10 pl-9 pr-10 rounded-[6px] bg-[#1c1c1c] hover:bg-[#222222] border-none text-xs text-white placeholder:text-white/45 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="size-8 rounded flex items-center justify-center text-white/45 hover:text-white bg-transparent border-none cursor-pointer absolute right-1 top-1/2 -translate-y-1/2 transition-colors"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                  {[1, 2, 3, 4].map((seg) => (
                    <div
                      key={seg}
                      className={`h-[3px] rounded-full transition-colors duration-200 ${
                        strength >= seg ? strengthColors[strength] : 'bg-white/[0.12]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer pt-0.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={agreedTerms}
                  onClick={() => setAgreedTerms((v) => !v)}
                  className={`size-4 rounded-[4px] mt-0.5 shrink-0 flex items-center justify-center border transition-all cursor-pointer ${
                    agreedTerms
                      ? 'bg-white border-white text-[#0c0d10]'
                      : 'bg-[#1c1c1c] border-white/20 hover:border-white/40 text-transparent'
                  }`}
                >
                  <Check className="size-3 stroke-[3]" />
                </button>
                <span className="text-[11px] text-white/55 leading-relaxed">
                  I agree to the{' '}
                  <span className="text-white/85 underline">Terms of Service</span>,{' '}
                  <span className="text-white/85 underline">Privacy Policy</span>, and{' '}
                  <span className="text-white/85 underline">Community Guidelines</span>.
                </span>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={keepLoggedIn}
                  onClick={() => setKeepLoggedIn((v) => !v)}
                  className={`size-4 rounded-[4px] shrink-0 flex items-center justify-center border transition-all cursor-pointer ${
                    keepLoggedIn
                      ? 'bg-white border-white text-[#0c0d10]'
                      : 'bg-[#1c1c1c] border-white/20 hover:border-white/40 text-transparent'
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
                <label className="text-xs font-semibold text-white/80">Username or Email</label>
                <div className="relative">
                  <User className="size-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter your username or email"
                    className="w-full h-10 pl-9 pr-3 rounded-[6px] bg-[#1c1c1c] hover:bg-[#222222] border-none text-xs text-white placeholder:text-white/45 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-white/80">Password</label>
                <div className="relative">
                  <Lock className="size-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-10 pl-9 pr-10 rounded-[6px] bg-[#1c1c1c] hover:bg-[#222222] border-none text-xs text-white placeholder:text-white/45 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="size-8 rounded flex items-center justify-center text-white/45 hover:text-white bg-transparent border-none cursor-pointer absolute right-1 top-1/2 -translate-y-1/2 transition-colors"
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
                  className={`size-4 rounded-[4px] shrink-0 flex items-center justify-center border transition-all cursor-pointer ${
                    keepLoggedIn
                      ? 'bg-white border-white text-[#0c0d10]'
                      : 'bg-[#1c1c1c] border-white/20 hover:border-white/40 text-transparent'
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
            className="novelo-btn-white mt-1 h-10 w-full disabled:opacity-50 font-semibold text-xs cursor-pointer transition-all active:scale-[0.99]"
          >
            {submitting
              ? 'Please wait...'
              : activeTab === 'register'
                ? 'Create an account'
                : 'Log in'}
          </button>

          {mode === 'both' && (
            <p className="text-xs text-white/50 text-center m-0 pt-1">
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

      {/* Mascot 2 Artwork Panel (fills right side on desktop, softly blended into #0a0a0a) */}
      <div className="hidden lg:flex items-center justify-end relative w-[46%] min-h-screen overflow-hidden pointer-events-none select-none bg-[#0a0a0a] pr-4">
        <img
          src="/maskot-2.png"
          alt="Novelo mascot"
          style={{
            maskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.8) 18%, black 42%, black 100%)',
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.8) 18%, black 42%, black 100%)',
          }}
          className="h-screen w-auto max-w-full object-contain brightness-[0.84] contrast-[1.05]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0a0a0a] via-transparent to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a]/60 via-transparent to-[#0a0a0a]/20" />
      </div>
    </div>
  )
}
