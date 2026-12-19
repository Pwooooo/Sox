import { useState, useMemo, useEffect } from 'react'
import {
  Search,
  Play,
  ThumbsUp,
  Sparkles,
  User,
  ChevronLeft,
  ChevronRight,
  Info,
} from 'lucide-react'
import { GameCard } from '@/components/GameCard'
import { GameDetailModal } from '@/components/GameDetailModal'
import type { GameDetailData } from '@/data/homeGames'
import { cn } from '@/lib/utils'
import { fetchPublicExperiences } from '@/lib/supabase'
import { getGameStats } from '@/lib/gameStats'
import { subscribeGamePresence } from '@/lib/gamePresence'

const GENRES = [
  'All',
  'Action',
  'Adventure',
  'Survival',
  'Horror',
  'RPG',
  'Simulator',
  'Obby',
  'Tycoon',
  'Sports',
  'Social',
]

type SortTab = 'newest' | 'popular' | 'top_rated'

export function Games() {
  const [selectedGenre, setSelectedGenre] = useState('All')
  const [sortTab, setSortTab] = useState<SortTab>('newest')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedGame, setSelectedGame] = useState<GameDetailData | null>(null)
  const [allGames, setAllGames] = useState<GameDetailData[]>([])
  const [featuredIndex, setFeaturedIndex] = useState(0)
  const [ccuMap, setCcuMap] = useState<Record<string, number>>({})

  useEffect(() => {
    let cancelled = false
    const mapProjects = (list: any[]): GameDetailData[] =>
      list
        .filter((p: any) => !p.archived && p.privacy === 'Public')
        .map((p: any) => ({
          id: p.id,
          name: p.name || 'Untitled Experience',
          creator: p.owner_username || 'Creator',
          thumbnail: p.thumbnail || '',
          likePercent: 100,
          players: '0',
          visitsCount: '0',
          genre: p.genre || 'All',
          subgenre: p.subgenre || 'None',
          description: p.description || 'Created in Novelo Studio.',
          serverSize: 20,
        }))

    const load = async () => {
      const merged = new Map<string, GameDetailData>()
      try {
        const remote = await fetchPublicExperiences()
        for (const g of mapProjects(remote)) merged.set(g.id, g)
      } catch {
        // ignore
      }
      try {
        if ((window as any).__TAURI_INTERNALS__) {
          const { invoke } = await import('@tauri-apps/api/core')
          const raw = await invoke<string>('load_studio_projects')
          if (raw) {
            const parsed = JSON.parse(raw)
            if (Array.isArray(parsed)) {
              for (const g of mapProjects(parsed)) {
                if (!merged.has(g.id)) merged.set(g.id, g)
              }
            }
          }
        }
      } catch {
        // ignore
      }
      try {
        const res = await fetch('/api/studio-projects')
        if (res.ok) {
          const list = await res.json()
          if (Array.isArray(list)) {
            for (const g of mapProjects(list)) {
              if (!merged.has(g.id)) merged.set(g.id, g)
            }
          }
        }
      } catch {
        // ignore
      }
      if (!cancelled) {
        setAllGames(Array.from(merged.values()))
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  // Track live CCU across games for hero + Top Playing sidebar
  useEffect(() => {
    if (allGames.length === 0) return
    const unsubs = allGames.slice(0, 12).map((g) =>
      subscribeGamePresence(g.id, (sessions) => {
        setCcuMap((prev) =>
          prev[g.id] === sessions.length ? prev : { ...prev, [g.id]: sessions.length }
        )
      })
    )
    return () => {
      unsubs.forEach((u) => u())
    }
  }, [allGames])

  const getLikePercent = (gameId: string) => {
    const s = getGameStats(gameId)
    const total = s.likes + s.dislikes
    return total > 0 ? Math.round((s.likes / total) * 100) : 0
  }

  const featuredGames = useMemo(() => allGames.slice(0, 5), [allGames])
  const safeFeaturedIndex = featuredGames.length > 0 ? featuredIndex % featuredGames.length : 0
  const featuredGame = featuredGames[safeFeaturedIndex] || null
  const featuredLikePct = featuredGame ? getLikePercent(featuredGame.id) : 0
  const featuredCcu = featuredGame ? ccuMap[featuredGame.id] || 0 : 0

  // Slowly cycle through highlighted experiences (1 -> 5)
  useEffect(() => {
    if (featuredGames.length <= 1) return
    const timer = window.setInterval(() => {
      setFeaturedIndex((i) => (i + 1) % featuredGames.length)
    }, 6500)
    return () => window.clearInterval(timer)
  }, [featuredGames.length])

  const filteredGames = useMemo(() => {
    const q = searchQuery.toLowerCase()
    const list = allGames.filter((game) => {
      const matchesSearch =
        !q ||
        game.name.toLowerCase().includes(q) ||
        game.creator.toLowerCase().includes(q) ||
        (game.genre && game.genre.toLowerCase().includes(q))

      if (!matchesSearch) return false
      if (selectedGenre === 'All') return true
      return (
        game.genre?.toLowerCase().includes(selectedGenre.toLowerCase()) ||
        game.name.toLowerCase().includes(selectedGenre.toLowerCase())
      )
    })

    if (sortTab === 'popular') {
      return [...list].sort((a, b) => (ccuMap[b.id] || 0) - (ccuMap[a.id] || 0))
    }
    if (sortTab === 'top_rated') {
      return [...list].sort((a, b) => getLikePercent(b.id) - getLikePercent(a.id))
    }
    return list
  }, [allGames, searchQuery, selectedGenre, sortTab, ccuMap])

  const topPlaying = useMemo(() => {
    return [...allGames]
      .sort((a, b) => (ccuMap[b.id] || 0) - (ccuMap[a.id] || 0))
      .slice(0, 5)
  }, [allGames, ccuMap])

  return (
    <div className="relative p-4 md:p-6 lg:p-7 flex flex-col gap-5 max-w-[1640px] min-h-full">
      {/* Full-page blurred background synced to currently highlighted experience */}
      {featuredGame?.thumbnail && (
        <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
          <img
            key={featuredGame.id}
            src={featuredGame.thumbnail}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover blur-3xl scale-110 opacity-[0.22] transition-opacity duration-1000"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0a0a0a]/60 via-[#0a0a0a]/75 to-[#0a0a0a]/95" />
        </div>
      )}

      {/* 1. Cinematic Top Spotlight Banner */}
      {featuredGame && (
        <section className="relative z-10 w-full h-[260px] sm:h-[310px] md:h-[350px] rounded-[6px] overflow-hidden bg-[#141414]">
          {/* Ambient blurred backdrop + right-side hero image */}
          {featuredGame.thumbnail ? (
            <>
              <img
                src={featuredGame.thumbnail}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-30 pointer-events-none"
              />
              <img
                src={featuredGame.thumbnail}
                alt={featuredGame.name}
                style={{
                  maskImage: 'linear-gradient(to right, transparent 0%, black 32%, black 100%)',
                  WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 32%, black 100%)',
                }}
                className="absolute right-0 top-0 h-full w-full md:w-[75%] object-cover object-center opacity-85"
              />
            </>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-[#141414]">
              <Sparkles className="size-14 text-white/15" />
            </div>
          )}

          {/* Smooth directional vignette fades */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0e0e0e] via-[#0e0e0e]/75 to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0e0e0e] via-transparent to-black/30 pointer-events-none" />

          {/* Top Bar inside Hero */}
          <div className="relative z-10 flex items-center justify-between p-4 md:p-5">
            <div className="inline-flex items-center px-2.5 py-1 rounded-[5px] bg-black/55 backdrop-blur-xs text-[11px] font-semibold text-white/90">
              <span>{featuredCcu.toLocaleString()} Playing Now</span>
            </div>

            {featuredGames.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setFeaturedIndex((i) => (i - 1 + featuredGames.length) % featuredGames.length)
                  }
                  aria-label="Previous"
                  className="size-7 rounded-[5px] bg-black/55 hover:bg-black/80 text-white/80 hover:text-white flex items-center justify-center border-none cursor-pointer transition-colors"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <div className="px-2.5 h-7 rounded-[5px] bg-black/55 flex items-center text-[11px] font-semibold text-white/85 tabular-numbers">
                  {safeFeaturedIndex + 1} / {featuredGames.length}
                </div>
                <button
                  type="button"
                  onClick={() => setFeaturedIndex((i) => (i + 1) % featuredGames.length)}
                  aria-label="Next"
                  className="size-7 rounded-[5px] bg-black/55 hover:bg-black/80 text-white/80 hover:text-white flex items-center justify-center border-none cursor-pointer transition-colors"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            )}
          </div>

          {/* Bottom Content Row inside Hero */}
          <div className="absolute inset-x-0 bottom-0 z-10 p-5 md:p-7 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex flex-col gap-2 max-w-xl min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span className="px-2 py-0.5 rounded-[4px] bg-white/[0.12] text-white/90">
                  {featuredGame.genre || 'All'}
                </span>
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-[4px] bg-white/[0.1] inline-flex items-center gap-1',
                    featuredLikePct < 60 ? 'text-[#ef4444]' : 'text-[#02b070]'
                  )}
                >
                  <ThumbsUp className="size-3 fill-current" />
                  <span>{featuredLikePct}%</span>
                </span>
                <span className="px-2 py-0.5 rounded-[4px] bg-white/[0.1] text-white/75">
                  By {featuredGame.creator}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tight leading-none m-0 truncate">
                {featuredGame.name}
              </h1>

              <p className="text-xs md:text-[13px] text-white/65 line-clamp-2 m-0 leading-relaxed">
                {featuredGame.description || 'Created in Novelo Studio.'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedGame(featuredGame)}
                className="h-9 px-4 rounded-[5px] bg-[#1c1c1c]/90 hover:bg-[#222222] text-xs font-bold uppercase tracking-wide text-white inline-flex items-center gap-1.5 border-none cursor-pointer transition-colors"
              >
                <Info className="size-3.5" />
                <span>Details</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedGame(featuredGame)}
                className="h-9 px-5 rounded-[4px] novelo-btn-green text-xs font-bold uppercase tracking-wide text-white inline-flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <Play className="size-3.5 fill-current" />
                <span>Play Now</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 2. Scrollable Genre Strip */}
      <div
        className="relative z-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        style={{ scrollbarWidth: 'none' }}
      >
        {GENRES.map((genre) => {
          const active = selectedGenre === genre
          return (
            <button
              key={genre}
              type="button"
              onClick={() => setSelectedGenre(genre)}
              className={cn(
                'px-3.5 h-8 rounded-[5px] text-xs font-semibold shrink-0 border-none outline-none cursor-pointer transition-colors',
                active
                  ? 'bg-[#222222] text-white'
                  : 'bg-[#141414] text-white/60 hover:text-white hover:bg-[#1c1c1c]'
              )}
            >
              {genre}
            </button>
          )
        })}
      </div>

      {/* 3. Main 2-Column Discovery Area (Grid Left + Ranked Sidebar Right) */}
      <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Segmented Sort Bar + Games Grid */}
        <div className="xl:col-span-9 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Segmented tabs matching reference */}
            <div className="inline-flex items-center gap-1 p-1 rounded-[6px] bg-[#141414] w-fit">
              {(
                [
                  { id: 'newest', label: 'NEWEST' },
                  { id: 'popular', label: 'POPULAR' },
                  { id: 'top_rated', label: 'TOP RATED' },
                ] as { id: SortTab; label: string }[]
              ).map((tab) => {
                const active = sortTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSortTab(tab.id)}
                    className={cn(
                      'px-3.5 h-7 rounded-[4px] text-[11px] font-bold tracking-wide border-none cursor-pointer transition-colors',
                      active
                        ? 'bg-[#222222] text-white'
                        : 'bg-transparent text-white/50 hover:text-white'
                    )}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-white/40" />
              <input
                type="text"
                placeholder="Search games..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-8 pr-3 rounded-[6px] bg-[#141414] hover:bg-[#1c1c1c] border-none text-xs text-white placeholder:text-white/50 focus:outline-none transition-colors"
              />
            </div>
          </div>

          {filteredGames.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {filteredGames.map((game) => (
                <GameCard
                  key={game.id}
                  game={game}
                  aspect="16/9"
                  onClick={() => setSelectedGame(game)}
                />
              ))}
            </div>
          ) : (
            <div className="py-16 rounded-[6px] bg-[#141414] flex flex-col items-center justify-center text-center gap-2">
              <Search className="size-7 text-white/25" />
              <p className="text-sm font-bold text-white m-0">No games found</p>
              <p className="text-xs text-white/50 m-0">
                Try adjusting your search or selecting another genre.
              </p>
            </div>
          )}
        </div>

        {/* Right: TOP PLAYING Sidebar */}
        <aside className="xl:col-span-3 rounded-[6px] bg-[#141414] p-4 flex flex-col gap-3">
          <div className="text-xs font-black uppercase tracking-wider text-white">
            Top Playing
          </div>

          <div className="flex flex-col gap-2">
            {topPlaying.map((g, idx) => {
              const likePct = getLikePercent(g.id)
              const ccu = ccuMap[g.id] || 0
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGame(g)}
                  className="relative overflow-hidden flex items-center px-3 py-3 rounded-[6px] bg-[#1c1c1c] hover:bg-[#222222] text-left border-none cursor-pointer transition-all group"
                >
                  {g.thumbnail && (
                    <img
                      src={g.thumbnail}
                      alt=""
                      aria-hidden="true"
                      style={{
                        maskImage: 'linear-gradient(to left, black 10%, transparent 92%)',
                        WebkitMaskImage: 'linear-gradient(to left, black 10%, transparent 92%)',
                      }}
                      className="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:opacity-70 group-hover:scale-[1.03] transition-all duration-300 pointer-events-none"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-[#141414]/92 via-[#141414]/65 to-transparent pointer-events-none" />

                  <div className="relative z-10 flex flex-col min-w-0 flex-1 gap-0.5">
                    <span className="text-xs font-bold text-white truncate drop-shadow-sm">
                      {idx + 1}. {g.name}
                    </span>
                    <div className="flex items-center gap-2 text-[11px] text-white/65 tabular-numbers">
                      <span className="truncate">{g.genre || 'All'}</span>
                      <span className="flex items-center gap-0.5 text-white/80 shrink-0">
                        <User className="size-2.5" />
                        {ccu}
                      </span>
                      <span
                        className={cn(
                          'flex items-center gap-0.5 shrink-0',
                          likePct < 60 ? 'text-[#ef4444]' : 'text-[#02b070]'
                        )}
                      >
                        <ThumbsUp className="size-2.5 fill-current" />
                        {likePct}%
                      </span>
                    </div>
                  </div>
                </button>
              )
            })}
            {topPlaying.length === 0 && (
              <span className="text-xs text-white/40 py-4 text-center">No games available yet.</span>
            )}
          </div>
        </aside>
      </div>

      {selectedGame && (
        <GameDetailModal
          game={selectedGame}
          onClose={() => setSelectedGame(null)}
        />
      )}
    </div>
  )
}
