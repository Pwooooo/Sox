import { useState, useMemo, useEffect } from 'react'
import { Search, Play, ChevronLeft, ChevronRight, ThumbsUp, Sparkles, User } from 'lucide-react'
import { GameCard } from '@/components/GameCard'
import { GameDetailModal } from '@/components/GameDetailModal'
import type { GameDetailData } from '@/data/homeGames'
import { cn } from '@/lib/utils'
import { fetchPublicExperiences } from '@/lib/supabase'
import { getGameStats } from '@/lib/gameStats'
import { subscribeGamePresence } from '@/lib/gamePresence'

const CATEGORIES = [
  { id: 'all', label: 'All Experiences' },
  { id: 'popular', label: 'Popular' },
  { id: 'top_rated', label: 'Top Rated' },
  { id: 'fighting', label: 'Fighting & PvP' },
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
        // Ignore remote error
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
        // Ignore Tauri error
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
        // Ignore offline fetch error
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
      const matchesSearch =
        game.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        game.creator.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (game.genre && game.genre.toLowerCase().includes(searchQuery.toLowerCase()))

      if (!matchesSearch) return false

      if (selectedCategory === 'popular') {
        return (
          game.players.includes('K') ||
          parseInt(game.players.replace(/[^0-9]/g, '')) > 5000
        )
      }
      if (selectedCategory === 'top_rated') {
        return game.likePercent >= 85
      }
      if (selectedCategory === 'fighting') {
        return (
          game.genre?.toLowerCase().includes('action') ||
          game.genre?.toLowerCase().includes('battle') ||
          game.name.toLowerCase().includes('pvp') ||
          game.name.toLowerCase().includes('fight') ||
          game.name.toLowerCase().includes('strongest')
        )
      }
      if (selectedCategory === 'adventure') {
        return (
          game.genre?.toLowerCase().includes('adventure') ||
          game.genre?.toLowerCase().includes('rpg') ||
          game.name.toLowerCase().includes('extinction') ||
          game.name.toLowerCase().includes('tundra')
        )
      }
      if (selectedCategory === 'survival') {
        return (
          game.genre?.toLowerCase().includes('survival') ||
          game.name.toLowerCase().includes('survive') ||
          game.name.toLowerCase().includes('lava') ||
          game.name.toLowerCase().includes('zombie')
        )
      }
      if (selectedCategory === 'horror') {
        return (
          game.genre?.toLowerCase().includes('horror') ||
          game.name.toLowerCase().includes('music') ||
          game.name.toLowerCase().includes('zombie') ||
          game.name.toLowerCase().includes('where')
        )
      }
      return true
    })
  }, [allGames, searchQuery, selectedCategory])

  const featuredGames = useMemo(() => allGames.slice(0, 6), [allGames])
  const safeFeaturedIndex = featuredGames.length > 0 ? featuredIndex % featuredGames.length : 0
  const featuredGame = featuredGames[safeFeaturedIndex] || null
  const featuredStats = useMemo(() => {
    if (!featuredGame) return { likePercent: 0 }
    const s = getGameStats(featuredGame.id)
    const total = s.likes + s.dislikes
    return {
      likePercent: total > 0 ? Math.round((s.likes / total) * 100) : 0,
    }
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

  return (
    <div className="p-4 md:p-6 lg:p-7 flex flex-col gap-6 max-w-[1700px]">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
            Games
          </h1>
          <p className="text-xs md:text-sm text-white/50 mt-0.5">
            Community-built experiences on Novelo
          </p>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex items-center gap-2.5">
          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-white/40" />
            <input
              type="text"
              placeholder="Search experiences..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-10 pl-9 pr-3.5 rounded-[6px] bg-[#141414] hover:bg-[#1c1c1c] border-none text-xs md:text-sm text-white placeholder:text-white/50 focus:outline-none transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Crisp Spotlight Showcase (sharp 16:9 preview + ambient info panel) */}
      {featuredGame && !searchQuery && selectedCategory === 'all' && (
        <section className="flex flex-col gap-3">
          <div className="relative rounded-[6px] overflow-hidden bg-[#141414] grid grid-cols-1 lg:grid-cols-12">
            {/* Subtle blurred color wash from active game thumbnail */}
            {featuredGame.thumbnail && (
              <img
                src={featuredGame.thumbnail}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover blur-3xl scale-125 opacity-[0.18] pointer-events-none"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#141414]/65 via-[#141414]/85 to-[#141414]/95 pointer-events-none" />

            {/* Left: Crisp native 16:9 preview image (never stretched or cropped weirdly) */}
            <div className="relative z-10 lg:col-span-5 xl:col-span-4 p-4 lg:p-5 flex items-center">
              <div className="w-full aspect-[16/9] rounded-[6px] overflow-hidden bg-[#1c1c1c] shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
                {featuredGame.thumbnail ? (
                  <img
                    src={featuredGame.thumbnail}
                    alt={featuredGame.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[#1c1c1c]">
                    <Sparkles className="size-10 text-white/20" />
                  </div>
                )}
              </div>
            </div>

            {/* Right: Clean metadata, stats & actions */}
            <div className="relative z-10 lg:col-span-7 xl:col-span-8 p-5 pt-0 lg:pt-5 lg:pl-2 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
                    Spotlight
                  </span>
                  <h2 className="text-xl md:text-2xl font-black text-white tracking-tight leading-tight m-0 truncate">
                    {featuredGame.name}
                  </h2>
                  <p className="text-xs md:text-sm text-white/60 line-clamp-2 m-0 max-w-xl">
                    {featuredGame.description || 'Created in Novelo Studio.'}
                  </p>
                </div>

                {featuredGames.length > 1 && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setFeaturedIndex((prev) => (prev - 1 + featuredGames.length) % featuredGames.length)
                      }
                      aria-label="Previous featured game"
                      className="size-8 rounded-[5px] bg-white/[0.06] hover:bg-white/[0.12] text-white/75 hover:text-white flex items-center justify-center cursor-pointer border-none transition-colors"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeaturedIndex((prev) => (prev + 1) % featuredGames.length)}
                      aria-label="Next featured game"
                      className="size-8 rounded-[5px] bg-white/[0.06] hover:bg-white/[0.12] text-white/75 hover:text-white flex items-center justify-center cursor-pointer border-none transition-colors"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-white/65 tabular-numbers">
                  <span>By <span className="text-white/90 font-semibold">{featuredGame.creator}</span></span>
                  <span className="flex items-center gap-1 text-white/75">
                    <User className="size-3.5" />
                    {featuredCcu.toLocaleString()} playing
                  </span>
                  <span
                    className={cn(
                      'flex items-center gap-1',
                      featuredStats.likePercent < 60 ? 'text-[#ef4444]' : 'text-[#02b070]'
                    )}
                  >
                    <ThumbsUp className="size-3.5 fill-current" />
                    {featuredStats.likePercent}% liked
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedGame(featuredGame)}
                    className="h-9 px-5 rounded-[4px] novelo-btn-green text-xs md:text-sm font-semibold text-white flex items-center gap-2 cursor-pointer transition-all"
                  >
                    <Play className="size-3.5 fill-current" />
                    <span>Play</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedGame(featuredGame)}
                    className="h-9 px-4 rounded-[5px] bg-[#1c1c1c] hover:bg-[#222222] text-xs md:text-sm font-medium text-white cursor-pointer border-none transition-colors"
                  >
                    Details
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Crisp Thumbnail Selector Row underneath */}
          {featuredGames.length > 1 && (
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-3">
              {featuredGames.map((g, idx) => {
                const active = idx === safeFeaturedIndex
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setFeaturedIndex(idx)}
                    className={cn(
                      'flex flex-col text-left bg-transparent p-0 border-none outline-none cursor-pointer transition-opacity',
                      active ? 'opacity-100' : 'opacity-45 hover:opacity-80'
                    )}
                  >
                    <div className="w-full aspect-[16/9] rounded-[6px] overflow-hidden bg-[#1c1c1c]">
                      {g.thumbnail ? (
                        <img src={g.thumbnail} alt={g.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[#141414]">
                          <Sparkles className="size-4 text-white/25" />
                        </div>
                      )}
                    </div>
                    <span className="mt-1.5 text-[11px] font-semibold text-white truncate px-0.5">
                      {g.name}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1" style={{ scrollbarWidth: 'none' }}>
        {CATEGORIES.map((cat) => {
          const isActive = selectedCategory === cat.id
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={cn(
                "group flex items-center px-3.5 h-8 rounded-[5px] text-xs font-semibold shrink-0 cursor-pointer transition-all duration-150 border-none outline-none select-none active:scale-[0.97]",
                isActive
                  ? "bg-white/[0.1] text-white font-bold"
                  : "bg-transparent text-white/50 hover:text-white hover:bg-white/[0.04]"
              )}
            >
              <span className="tracking-tight">{cat.label}</span>
            </button>
          )
        })}
      </div>

      {/* Games Count */}
      <div className="flex items-center justify-between text-xs text-white/40 px-0.5">
        <span>Showing {filteredGames.length} experiences</span>
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="text-xs text-white/60 hover:text-white underline cursor-pointer bg-transparent border-none"
          >
            Clear search
          </button>
        )}
      </div>

      {/* Games Grid (16:9 widescreen cards matching Roblox) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 md:gap-4">
        {filteredGames.map((game) => (
          <GameCard
            key={game.id}
            game={game}
            aspect="16/9"
            onClick={() => setSelectedGame(game)}
          />
        ))}
      </div>

      {/* Empty State */}
      {filteredGames.length === 0 && (
        <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
          <div className="size-16 rounded-[6px] bg-[#141414] flex items-center justify-center text-white/40">
            <Search className="size-8 stroke-[1.5]" />
          </div>
          <h3 className="text-base font-bold text-white">No experiences found</h3>
          <p className="text-xs text-white/50 max-w-sm">
            We couldn't find any games matching "{searchQuery}". Try searching with different keywords.
          </p>
        </div>
      )}

      {/* Roblox Game Detail Modal */}
      {selectedGame && (
        <GameDetailModal
          game={selectedGame}
          onClose={() => setSelectedGame(null)}
        />
      )}
    </div>
  )
}
