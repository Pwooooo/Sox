import { useState, useMemo, useEffect } from 'react'
import { Search, Play, ThumbsUp, Sparkles, User, Flame } from 'lucide-react'
import { GameCard } from '@/components/GameCard'
import { GameDetailModal } from '@/components/GameDetailModal'
import type { GameDetailData } from '@/data/homeGames'
import { cn } from '@/lib/utils'
import { fetchPublicExperiences } from '@/lib/supabase'
import { getGameStats } from '@/lib/gameStats'
import { subscribeGamePresence } from '@/lib/gamePresence'

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'popular', label: 'Popular' },
  { id: 'top_rated', label: 'Top Rated' },
  { id: 'fighting', label: 'Action & PvP' },
  { id: 'adventure', label: 'Adventure' },
  { id: 'survival', label: 'Survival' },
  { id: 'horror', label: 'Horror' },
]

export function Games() {
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedGame, setSelectedGame] = useState<GameDetailData | null>(null)
  const [allGames, setAllGames] = useState<GameDetailData[]>([])
  const [featuredIndex, setFeaturedIndex] = useState(0)
  const [featuredCcu, setFeaturedCcu] = useState(0)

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

  const filteredGames = useMemo(() => {
    return allGames.filter((game) => {
      const q = searchQuery.toLowerCase()
      const matchesSearch =
        game.name.toLowerCase().includes(q) ||
        game.creator.toLowerCase().includes(q) ||
        (game.genre && game.genre.toLowerCase().includes(q))

      if (!matchesSearch) return false

      if (selectedCategory === 'popular') {
        return (
          game.players.includes('K') ||
          parseInt(game.players.replace(/[^0-9]/g, ''), 10) > 5000
        )
      }
      if (selectedCategory === 'top_rated') {
        const s = getGameStats(game.id)
        const total = s.likes + s.dislikes
        return total > 0 && Math.round((s.likes / total) * 100) >= 60
      }
      if (selectedCategory === 'fighting') {
        return (
          game.genre?.toLowerCase().includes('action') ||
          game.genre?.toLowerCase().includes('battle') ||
          game.name.toLowerCase().includes('pvp') ||
          game.name.toLowerCase().includes('fight')
        )
      }
      if (selectedCategory === 'adventure') {
        return (
          game.genre?.toLowerCase().includes('adventure') ||
          game.genre?.toLowerCase().includes('rpg')
        )
      }
      if (selectedCategory === 'survival') {
        return (
          game.genre?.toLowerCase().includes('survival') ||
          game.name.toLowerCase().includes('survive')
        )
      }
      if (selectedCategory === 'horror') {
        return (
          game.genre?.toLowerCase().includes('horror') ||
          game.name.toLowerCase().includes('horror')
        )
      }
      return true
    })
  }, [allGames, searchQuery, selectedCategory])

  const featuredGames = useMemo(() => allGames.slice(0, 5), [allGames])
  const safeFeaturedIndex = featuredGames.length > 0 ? featuredIndex % featuredGames.length : 0
  const featuredGame = featuredGames[safeFeaturedIndex] || null

  const featuredStats = useMemo(() => {
    if (!featuredGame) return { likePercent: 0 }
    const s = getGameStats(featuredGame.id)
    const total = s.likes + s.dislikes
    return { likePercent: total > 0 ? Math.round((s.likes / total) * 100) : 0 }
  }, [featuredGame])

  useEffect(() => {
    if (!featuredGame) {
      setFeaturedCcu(0)
      return
    }
    return subscribeGamePresence(featuredGame.id, (sessions) => {
      setFeaturedCcu(sessions.length)
    })
  }, [featuredGame?.id])

  const showEditorialHero = Boolean(featuredGame && !searchQuery && selectedCategory === 'all')

  return (
    <div className="p-4 md:p-6 lg:p-7 flex flex-col gap-6 max-w-[1600px]">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <h1 className="text-2xl font-black text-white tracking-tight m-0 shrink-0">Games</h1>
          <div
            className="flex items-center gap-1 overflow-x-auto no-scrollbar"
            style={{ scrollbarWidth: 'none' }}
          >
            {CATEGORIES.map((cat) => {
              const isActive = selectedCategory === cat.id
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={cn(
                    'px-3 h-8 rounded-[5px] text-xs font-semibold shrink-0 cursor-pointer border-none outline-none transition-colors',
                    isActive
                      ? 'bg-[#222222] text-white'
                      : 'bg-transparent text-white/50 hover:text-white hover:bg-[#1c1c1c]'
                  )}
                >
                  {cat.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="relative w-full md:w-64 shrink-0">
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

      {/* Editorial Featured Deck (Epic/Steam-inspired: 1 crisp hero + vertical Up Next queue) */}
      {showEditorialHero && featuredGame && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Primary Hero Card */}
          <div
            onClick={() => setSelectedGame(featuredGame)}
            className="lg:col-span-8 xl:col-span-9 relative aspect-[16/9] lg:aspect-auto lg:min-h-[360px] max-h-[430px] rounded-[6px] overflow-hidden bg-[#141414] cursor-pointer group"
          >
            {featuredGame.thumbnail ? (
              <img
                src={featuredGame.thumbnail}
                alt={featuredGame.name}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#141414]">
                <Sparkles className="size-12 text-white/15" />
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/35 to-transparent pointer-events-none" />

            <div className="absolute inset-x-0 bottom-0 p-5 md:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex flex-col gap-1.5 min-w-0 max-w-lg">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/70 uppercase tracking-wider">
                  <Flame className="size-3.5 text-[#02b070]" />
                  <span>Featured</span>
                </div>
                <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight leading-none m-0 truncate">
                  {featuredGame.name}
                </h2>
                <div className="flex items-center gap-3 text-xs font-medium text-white/70 tabular-numbers">
                  <span>{featuredGame.creator}</span>
                  <span className="flex items-center gap-1">
                    <User className="size-3.5" />
                    {featuredCcu.toLocaleString()}
                  </span>
                  <span
                    className={cn(
                      'flex items-center gap-1',
                      featuredStats.likePercent < 60 ? 'text-[#ef4444]' : 'text-[#02b070]'
                    )}
                  >
                    <ThumbsUp className="size-3.5 fill-current" />
                    {featuredStats.likePercent}%
                  </span>
                </div>
              </div>

              <div
                className="flex items-center gap-2 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setSelectedGame(featuredGame)}
                  className="h-9 px-5 rounded-[4px] novelo-btn-green text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <Play className="size-3.5 fill-current" />
                  <span>Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedGame(featuredGame)}
                  className="h-9 px-4 rounded-[5px] bg-white/[0.12] hover:bg-white/[0.18] backdrop-blur-xs text-xs font-medium text-white border-none cursor-pointer transition-colors"
                >
                  Details
                </button>
              </div>
            </div>
          </div>

          {/* Right Queue List */}
          <div className="lg:col-span-4 xl:col-span-3 flex flex-row lg:flex-col gap-2 overflow-x-auto lg:overflow-visible no-scrollbar">
            {featuredGames.map((g, idx) => {
              const active = idx === safeFeaturedIndex
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setFeaturedIndex(idx)}
                  className={cn(
                    'flex items-center gap-3 p-2 rounded-[6px] text-left border-none outline-none cursor-pointer transition-colors shrink-0 lg:shrink lg:flex-1 min-w-[200px] lg:min-w-0',
                    active ? 'bg-[#1c1c1c]' : 'bg-[#141414]/70 hover:bg-[#1c1c1c]'
                  )}
                >
                  <div className="w-20 aspect-[16/9] rounded-[4px] overflow-hidden bg-[#222222] shrink-0">
                    {g.thumbnail ? (
                      <img src={g.thumbnail} alt={g.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Sparkles className="size-3.5 text-white/25" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span
                      className={cn(
                        'text-xs font-semibold truncate',
                        active ? 'text-white' : 'text-white/75'
                      )}
                    >
                      {g.name}
                    </span>
                    <span className="text-[11px] text-white/45 truncate">{g.creator}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* Discover Grid Section */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white m-0 tracking-tight">
            {selectedCategory === 'all'
              ? searchQuery
                ? `Results for "${searchQuery}"`
                : 'All Experiences'
              : CATEGORIES.find((c) => c.id === selectedCategory)?.label || 'Experiences'}
          </h2>
          <div className="flex items-center gap-3 text-xs text-white/45">
            <span>{filteredGames.length} games</span>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-white/70 hover:text-white underline bg-transparent border-none cursor-pointer p-0"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {filteredGames.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              aspect="16/9"
              onClick={() => setSelectedGame(game)}
            />
          ))}
        </div>
      </section>

      {/* Empty State */}
      {filteredGames.length === 0 && (
        <div className="py-16 flex flex-col items-center justify-center text-center gap-3 rounded-[6px] bg-[#141414]">
          <Search className="size-8 text-white/30" />
          <h3 className="text-sm font-bold text-white m-0">No experiences found</h3>
          <p className="text-xs text-white/50 max-w-sm m-0">
            Try clearing your search or switching to another category.
          </p>
        </div>
      )}

      {selectedGame && (
        <GameDetailModal
          game={selectedGame}
          onClose={() => setSelectedGame(null)}
        />
      )}
    </div>
  )
}
