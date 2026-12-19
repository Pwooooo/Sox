import { useEffect, useState } from 'react'
import {
  Sparkles,
  Tag,
  BadgeCheck,
  ImagePlay,
  Frame,
  Coins,
  Ticket,
  ExternalLink,
  Rotate3d,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { loadNovluxBalance, NOVLUX_BALANCE_EVENT } from '@/data/clothingStore'
import { WHOP_PACKAGE_URLS, openWhopCheckout } from '@/lib/whop'
import { Entropy3DViewer, type EntropyVariant } from '@/components/Entropy3DViewer'

interface PackageItem {
  id: string
  amount: string
  bonus?: string
  price: string
  popular?: boolean
}

const NOVELO_PACKAGES: PackageItem[] = [
  { id: 'p1', amount: '24,000', bonus: '+1,500 bonus', price: '€239.99' },
  { id: 'p2', amount: '11,000', bonus: '+1,000 bonus', price: '€119.99' },
  { id: 'p3', amount: '5,250', bonus: '+750 bonus', price: '€59.99' },
  { id: 'p4', amount: '3,625', bonus: '+475 bonus', price: '€39.99', popular: true },
  { id: 'p5', amount: '2,000', bonus: '+300 bonus', price: '€23.99' },
  { id: 'p6', amount: '1,500', bonus: '+200 bonus', price: '€17.99' },
  { id: 'p7', amount: '1,000', bonus: '+100 bonus', price: '€11.99' },
  { id: 'p8', amount: '500', price: '€5.99' },
]

const PLUS_PERKS = [
  { icon: Coins, label: '10% more Novlux when purchasing' },
  { icon: Tag, label: '10% cheaper items in the Marketplace' },
  { icon: ImagePlay, label: 'Animated banners' },
  { icon: Sparkles, label: 'Animated profile pictures' },
  { icon: Frame, label: 'Profile frames' },
  { icon: BadgeCheck, label: 'Novelo Plus badge' },
]

export function Store() {
  const { user, profile } = useAuth()
  const [balance, setBalance] = useState(() => loadNovluxBalance())
  const [purchasingId, setPurchasingId] = useState<string | null>(null)
  const [promoCode, setPromoCode] = useState('')
  const [promoApplied, setPromoApplied] = useState(false)
  const [entropyVariant, setEntropyVariant] = useState<EntropyVariant>('vip')

  useEffect(() => {
    const sync = () => setBalance(loadNovluxBalance())
    window.addEventListener(NOVLUX_BALANCE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(NOVLUX_BALANCE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const handleBuy = async (item: PackageItem) => {
    const whopUrl = WHOP_PACKAGE_URLS[item.id]
    if (!whopUrl) return
    setPurchasingId(item.id)
    try {
      await openWhopCheckout(whopUrl, {
        email: user?.email ?? undefined,
        userId: user?.id,
        username: profile?.username,
      })
    } finally {
      window.setTimeout(() => setPurchasingId(null), 500)
    }
  }

  const handleRedeem = (e: React.FormEvent) => {
    e.preventDefault()
    if (!promoCode.trim()) return
    setPromoApplied(true)
    setTimeout(() => {
      alert(`Code "${promoCode.toUpperCase()}" applied! Bonus added to your account.`)
      setPromoCode('')
      setPromoApplied(false)
    }, 800)
  }

  const isVip = entropyVariant === 'vip'

  return (
    <div className="p-4 md:p-6 lg:p-8 flex flex-col gap-7 max-w-[920px] mx-auto select-none">
      {/* 1. Header with Current Balance */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-white/[0.06]">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
            Novelo Store
          </h1>
          <p className="text-xs md:text-sm text-white/50 mt-1">
            Purchase Novlux to unlock exclusive items, upgrades, and experiences
          </p>
        </div>

        {/* Balance Badge */}
        <div className="flex items-center gap-2.5 px-3.5 h-9 rounded-[8px] bg-[#141414]/90 backdrop-blur-md border border-white/[0.07] self-start sm:self-auto shrink-0">
          <span className="text-[11px] font-medium text-white/45">Balance</span>
          <span className="w-px h-3.5 bg-white/[0.08]" />
          <img src="/novelo-currency.png" alt="Currency" className="size-4 object-contain" />
          <span className="text-sm font-bold text-white font-mono tabular-numbers">
            {balance.toLocaleString()}
          </span>
        </div>
      </div>

      {/* 2. Novelo Currency Packages List */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[15px] md:text-base font-bold text-white tracking-tight flex items-center gap-2">
            <img src="/novelo-currency.png" alt="Currency" className="size-4 object-contain" />
            <span>Novelo Packages</span>
          </h2>
          <span className="text-[11px] text-white/40">Instant digital delivery</span>
        </div>

        <div className="rounded-xl bg-[#141414]/90 backdrop-blur-md border border-white/[0.07] p-2 sm:p-2.5 flex flex-col gap-1 shadow-2xl">
          {NOVELO_PACKAGES.map((pkg) => {
            const whopUrl = WHOP_PACKAGE_URLS[pkg.id]
            const available = Boolean(whopUrl)
            return (
              <div
                key={pkg.id}
                className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-[8px] border transition-colors duration-150 ${
                  pkg.popular
                    ? 'bg-white/[0.05] border-white/[0.08] hover:bg-white/[0.07]'
                    : 'bg-transparent border-transparent hover:bg-white/[0.035] hover:border-white/[0.05]'
                }`}
              >
                {/* Left Side: Currency Icon + Amount + Bonus */}
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src="/novelo-currency.png"
                    alt="Currency"
                    className="size-5 sm:size-6 object-contain shrink-0"
                  />

                  <span className="text-base sm:text-[17px] font-extrabold text-white font-mono tabular-numbers tracking-tight">
                    {pkg.amount}
                  </span>

                  {pkg.bonus && (
                    <span className="text-[10px] sm:text-[11px] font-semibold text-white/80 bg-white/[0.06] border border-white/[0.07] px-2 py-0.5 rounded-[5px] shrink-0">
                      {pkg.bonus}
                    </span>
                  )}

                  {pkg.popular && (
                    <span className="hidden sm:inline-flex text-[10px] font-bold text-black bg-white px-2 py-0.5 rounded-[5px] shrink-0">
                      Most Popular
                    </span>
                  )}
                </div>

                {/* Right Side: Buy Button */}
                <button
                  type="button"
                  disabled={!available}
                  onClick={() => handleBuy(pkg)}
                  title={available ? 'Buy with Whop' : 'Whop checkout not linked yet'}
                  className={`h-8.5 px-4 rounded-[6px] font-semibold text-xs transition-all duration-150 border outline-none select-none shrink-0 flex items-center gap-1.5 ${
                    !available
                      ? 'bg-white/[0.03] border-white/[0.05] text-white/35 cursor-not-allowed'
                      : pkg.popular
                        ? 'bg-white border-white hover:bg-neutral-200 text-black shadow-sm cursor-pointer active:scale-[0.98]'
                        : 'bg-white/[0.06] border-white/[0.08] hover:bg-white/[0.12] text-white cursor-pointer active:scale-[0.98]'
                  }`}
                >
                  <span className="tabular-numbers">
                    {!available
                      ? 'Coming Soon'
                      : purchasingId === pkg.id
                        ? 'Opening...'
                        : pkg.price}
                  </span>
                  {available && purchasingId !== pkg.id && (
                    <ExternalLink className="size-3 opacity-60" />
                  )}
                </button>
              </div>
            )
          })}
        </div>
      </section>

      {/* 3. Novelo Plus Membership Card with Interactive 3D Entropy */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[15px] md:text-base font-bold text-white tracking-tight flex items-center gap-2">
            <img src="/novelo-plus.png" alt="Novelo Plus" className="size-5 object-contain" />
            <span>Novelo Plus Membership</span>
          </h2>

          {/* Normal / VIP 3D toggle */}
          <div className="inline-flex items-center p-0.5 rounded-[6px] bg-white/[0.04] border border-white/[0.07]">
            <button
              type="button"
              onClick={() => setEntropyVariant('normal')}
              className={`h-6 px-2.5 rounded-[4px] text-[11px] font-semibold transition-colors cursor-pointer border-none ${
                !isVip ? 'bg-white/[0.12] text-white' : 'bg-transparent text-white/50 hover:text-white/80'
              }`}
            >
              Normal
            </button>
            <button
              type="button"
              onClick={() => setEntropyVariant('vip')}
              className={`h-6 px-2.5 rounded-[4px] text-[11px] font-semibold transition-colors cursor-pointer border-none ${
                isVip
                  ? 'bg-amber-400/20 text-amber-200'
                  : 'bg-transparent text-white/50 hover:text-white/80'
              }`}
            >
              VIP
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-[#141414]/90 backdrop-blur-md border border-white/[0.07] p-5 sm:p-6 shadow-2xl relative overflow-hidden">
          {/* Ambient Glow responding to selected 3D variant */}
          <div
            className={`absolute -top-20 -left-16 w-72 h-72 rounded-full blur-3xl pointer-events-none transition-colors duration-500 ${
              isVip ? 'bg-amber-400/[0.09]' : 'bg-white/[0.05]'
            }`}
          />

          <div className="relative z-10 flex flex-col md:flex-row gap-6 items-stretch">
            {/* Left: Interactive 3D Entropy Showcase */}
            <div className="md:w-[210px] shrink-0 flex flex-col items-center justify-center rounded-[10px] bg-black/40 border border-white/[0.06] relative overflow-hidden min-h-[190px]">
              <div
                className={`absolute inset-0 pointer-events-none transition-opacity duration-500 ${
                  isVip
                    ? 'bg-[radial-gradient(circle_at_50%_45%,rgba(251,191,36,0.14),transparent_70%)]'
                    : 'bg-[radial-gradient(circle_at_50%_45%,rgba(255,255,255,0.08),transparent_70%)]'
                }`}
              />
              <Entropy3DViewer
                variant={entropyVariant}
                className="w-full h-[185px] md:h-[210px]"
              />
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-black/60 border border-white/[0.08] text-[10px] text-white/55 pointer-events-none whitespace-nowrap">
                <Rotate3d className="size-2.5" />
                <span>Drag to rotate</span>
              </div>
            </div>

            {/* Right: Membership Details & Perks */}
            <div className="flex-1 flex flex-col justify-between gap-5 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-white/[0.06]">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-extrabold text-white tracking-tight">
                      Get Novelo Plus
                    </h3>
                    <span className="text-[10px] font-semibold text-white/80 bg-white/[0.06] border border-white/[0.08] px-2 py-0.5 rounded-[5px]">
                      Coming Soon
                    </span>
                  </div>
                  <p className="text-xs text-white/50 mt-1">
                    {isVip
                      ? 'Includes the exclusive golden VIP Entropy companion'
                      : 'Preview the classic Entropy companion in 3D'}
                  </p>
                </div>

                <div className="flex items-baseline gap-1.5 self-start shrink-0">
                  <span className="text-2xl font-black text-white font-mono tabular-numbers">
                    €5.99
                  </span>
                  <span className="text-xs text-white/40">/ month</span>
                </div>
              </div>

              {/* 2-Column Perks Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-white/75">
                {PLUS_PERKS.map(({ icon: Icon, label }) => (
                  <div key={label} className="flex items-center gap-2.5">
                    <div className="size-7 rounded-[6px] bg-white/[0.04] border border-white/[0.06] flex items-center justify-center shrink-0">
                      <Icon className="size-3.5 text-white/60" />
                    </div>
                    <span className="leading-snug">{label}</span>
                  </div>
                ))}
              </div>

              {/* Action Button */}
              <button
                type="button"
                disabled
                className="w-full h-9.5 rounded-[6px] bg-white/[0.04] border border-white/[0.07] text-white/45 font-semibold text-xs cursor-not-allowed"
              >
                Coming Soon
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Redeem Gift Card / Promo Code Box */}
      <section className="rounded-xl bg-[#141414]/90 backdrop-blur-md border border-white/[0.07] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-9 rounded-[8px] bg-white/[0.05] border border-white/[0.07] flex items-center justify-center shrink-0">
            <Ticket className="size-4 text-white/65" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white">Have a Gift Card or Promo Code?</h3>
            <p className="text-[11px] text-white/45 mt-0.5">
              Enter your code to redeem Novelo currency or exclusive virtual goods
            </p>
          </div>
        </div>

        <form onSubmit={handleRedeem} className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            placeholder="ENTER CODE"
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value)}
            className="h-9 px-3 rounded-[6px] bg-black/50 border border-white/[0.09] text-xs font-mono font-semibold text-white placeholder:text-white/30 focus:outline-none focus:border-white/25 tracking-wider uppercase w-full sm:w-44 transition-colors"
          />
          <button
            type="submit"
            className="h-9 px-4 rounded-[6px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.09] text-white font-semibold text-xs transition-all cursor-pointer shrink-0 active:scale-[0.98]"
          >
            {promoApplied ? 'Applied!' : 'Redeem'}
          </button>
        </form>
      </section>
    </div>
  )
}
