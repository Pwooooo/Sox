import { useEffect, useState } from 'react'
import { ThumbsUp, User, Sparkles, Play } from 'lucide-react'
import { GameDetailData } from '@/data/homeGames'
import { cn } from '@/lib/utils'
import { subscribeGamePresence } from '@/lib/gamePresence'
import { getGameStats, GAME_STATS_EVENT } from '@/lib/gameStats'

function getStoredCardStats(gameId: string): { likePercent: number; visits: number } {
  const { likes, dislikes, visits } = getGameStats(gameId)
  const total = likes + dislikes
  return {
    likePercent: total > 0 ? Math.round((likes / total) * 100) : 0,
    visits,
  }
}

interface GameCardProps {
  game: GameDetailData
  aspect?: '16/9' | '1/1'
  className?: string
  onClick?: () => void
}

export function GameCard({ game, aspect, className, onClick }: GameCardProps) {
  const [imageError, setImageError] = useState(false)
  const [activePlayers, setActivePlayers] = useState(0)
  const [cardStats, setCardStats] = useState(() => getStoredCardStats(game.id))
  const cardAspect = aspect || game.aspect || '16/9'

  useEffect(() => {
    setCardStats(getStoredCardStats(game.id))
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'novelo_game_stats_v1') {
        setCardStats(getStoredCardStats(game.id))
      }
    }
    const onStatsEvent = (e: Event) => {
      const gid = (e as CustomEvent<{ gameId?: string }>).detail?.gameId
      if (!gid || gid === game.id) setCardStats(getStoredCardStats(game.id))
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener(GAME_STATS_EVENT, onStatsEvent)
    const unsub = subscribeGamePresence(game.id, (sessions) => {
      setActivePlayers(sessions.length)
    })
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(GAME_STATS_EVENT, onStatsEvent)
      unsub()
    }
  }, [game.id])

  return (
    <div
      onClick={onClick}
      className={cn(
        "group flex flex-col cursor-pointer select-none transition-transform duration-150 active:scale-[0.98]",
        cardAspect === '1/1' ? "w-[125px] md:w-[136px] shrink-0" : "w-full",
        className
      )}
    >
      {/* Thumbnail Aspect Container */}
      <div
        className={cn(
          "relative w-full rounded-[6px] overflow-hidden bg-[#1c1c1c] transition-all duration-200 group-hover:shadow-[0_8px_20px_rgba(0,0,0,0.55)]",
          cardAspect === '16/9' ? "aspect-[16/9]" : "aspect-square"
        )}
      >
        {game.thumbnail && !imageError ? (
          <img
            src={game.thumbnail}
            alt={game.name}
            onError={() => setImageError(true)}
            className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          /* Sparkle placeholder */
          <div className="size-full flex items-center justify-center bg-[#141414]">
            <Sparkles className="size-7 text-white/30 group-hover:text-white/50 transition-colors" />
          </div>
        )}
      </div>

      {/* Title & Metadata Row */}
      <div className="mt-2 px-0.5 flex flex-col gap-0.5">
        <h4 className="text-[13px] md:text-[13.5px] font-semibold text-white truncate leading-snug">
          {game.name}
        </h4>

        <div className="flex items-center justify-between gap-2 text-[11.5px] font-medium tabular-numbers">
          <span className="text-white/50 truncate">{game.creator || 'Creator'}</span>

          <div className="flex items-center gap-2 shrink-0">
            {activePlayers > 0 && (
              <div className="flex items-center gap-1 text-white/75">
                <User className="size-3 shrink-0" />
                <span>{activePlayers.toLocaleString()}</span>
              </div>
            )}

            <div className="flex items-center gap-1 text-white/60">
              <Play className="size-3 fill-current shrink-0" />
              <span>{cardStats.visits.toLocaleString()}</span>
            </div>

            <div
              className={cn(
                "flex items-center gap-1",
                cardStats.likePercent < 60 ? "text-[#ef4444]" : "text-[#02b070]"
              )}
            >
              <ThumbsUp className="size-3 fill-current shrink-0" />
              <span>{cardStats.likePercent}%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
