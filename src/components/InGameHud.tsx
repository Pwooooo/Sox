import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  MessageSquare,
  Menu,
  Send,
  Users,
  Settings as SettingsIcon,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight,
  Minus,
  X,
  ZoomIn,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { PlayerModel3D } from '@/components/PlayerModel3D'
import { PLAYER_HEALTH_EVENT } from '@/lib/killBrickHook'

interface ChatMessage {
  id: string
  author: string
  text: string
  isSystem?: boolean
}

interface InGameHudProps {
  gameName: string
  onRespawn: () => void
  onLeave: () => void
  leaveLabel?: string
}

const QUALITY_OPTIONS = ['Low', 'Medium', 'High', 'Max'] as const
const FPS_OPTIONS: Array<number | 'Unlimited'> = [30, 60, 120, 144, 240, 'Unlimited']

export function InGameHud({
  gameName,
  onRespawn,
  onLeave,
  leaveLabel = 'Leave',
}: InGameHudProps) {
  const { user, profile } = useAuth()
  const currentUsername =
    profile?.username ||
    (user?.user_metadata?.username as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Player'
  const displayName =
    profile?.display_name ||
    (user?.user_metadata?.display_name as string | undefined) ||
    currentUsername

  const [health, setHealth] = useState(100)
  const [chatOpen, setChatOpen] = useState(true)
  const [playerListOpen, setPlayerListOpen] = useState(true)
  const [selectedPlayerCardOpen, setSelectedPlayerCardOpen] = useState(false)
  const [examineAvatarOpen, setExamineAvatarOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuTab, setMenuTab] = useState<'people' | 'settings'>('people')
  const [peopleView, setPeopleView] = useState<'grid' | 'list'>('grid')
  const [volume, setVolume] = useState(8)
  const [graphicsQuality, setGraphicsQuality] =
    useState<(typeof QUALITY_OPTIONS)[number]>('High')
  const [maxFps, setMaxFps] = useState<number | 'Unlimited'>('Unlimited')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'sys_join',
      author: 'System',
      text: `Joined ${gameName}`,
      isSystem: true,
    },
  ])

  const chatInputRef = useRef<HTMLInputElement>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onHealth = (e: Event) => {
      const h = (e as CustomEvent<{ health?: number }>).detail?.health
      if (typeof h === 'number') setHealth(h)
    }
    window.addEventListener(PLAYER_HEALTH_EVENT, onHealth)
    return () => window.removeEventListener(PLAYER_HEALTH_EVENT, onHealth)
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, chatOpen])

  const toggleFullscreen = async () => {
    if ((window as any).__TAURI_INTERNALS__) {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window')
        const win = getCurrentWindow()
        const cur = await win.isFullscreen()
        await win.setFullscreen(!cur)
        setIsFullscreen(!cur)
        return
      } catch {
        // fallback to DOM fullscreen
      }
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
        setIsFullscreen(true)
      } else {
        await document.exitFullscreen()
        setIsFullscreen(false)
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement
      const isTyping =
        active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
      if (e.key === 'Escape') {
        setMenuOpen((v) => !v)
      } else if (menuOpen && !isTyping && e.key.toLowerCase() === 'l') {
        e.preventDefault()
        setMenuOpen(false)
        onLeave()
      } else if (menuOpen && !isTyping && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        setHealth(100)
        onRespawn()
        setMenuOpen(false)
      } else if (!isTyping && e.key === 'Tab' && !menuOpen) {
        e.preventDefault()
        setPlayerListOpen((v) => !v)
      } else if (!isTyping && e.key === '/' && !menuOpen) {
        e.preventDefault()
        setChatOpen(true)
        setTimeout(() => chatInputRef.current?.focus(), 0)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen, onLeave, onRespawn])

  const cycleQuality = (dir: -1 | 1) => {
    const idx = QUALITY_OPTIONS.indexOf(graphicsQuality)
    const next = (idx + dir + QUALITY_OPTIONS.length) % QUALITY_OPTIONS.length
    setGraphicsQuality(QUALITY_OPTIONS[next])
  }

  const cycleFps = (dir: -1 | 1) => {
    const idx = FPS_OPTIONS.indexOf(maxFps)
    const next = (idx + dir + FPS_OPTIONS.length) % FPS_OPTIONS.length
    setMaxFps(FPS_OPTIONS[next])
  }

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault()
    const text = chatInput.trim()
    if (!text) return
    setMessages((prev) => [
      ...prev,
      { id: `msg_${Date.now()}`, author: currentUsername, text },
    ])
    setChatInput('')
    chatInputRef.current?.blur()
  }

  const healthColor =
    health > 50 ? '#1fe05b' : health > 25 ? '#facc15' : '#ef4444'

  return (
    <div className="absolute inset-0 pointer-events-none z-30 select-none">
      {/* Top-Left Floating Settings, Chat Controls & Health Bar */}
      <div className="absolute top-3 left-3 z-30 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          title="Settings (Esc)"
          className="size-10 rounded-[8px] bg-black/50 hover:bg-black/65 backdrop-blur-md border-none flex items-center justify-center cursor-pointer transition-all duration-200 ease-out shadow-lg overflow-hidden"
        >
          <img
            src="/ingame-settings-logo.png"
            alt="Settings"
            className="size-10 scale-[1.7] object-contain"
          />
        </button>

        <div className="h-10 px-1 rounded-[8px] bg-black/50 backdrop-blur-md flex items-center gap-1 shadow-lg">
          <button
            type="button"
            onClick={() => setPlayerListOpen((v) => !v)}
            title="Player List (Tab)"
            className={`size-8 rounded-[6px] flex items-center justify-center cursor-pointer border-none transition-all duration-200 ease-out ${
              playerListOpen
                ? 'bg-white/[0.14] text-white'
                : 'bg-transparent text-white/85 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            <Menu className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            title="Toggle Chat (/)"
            className={`relative size-8 rounded-[6px] flex items-center justify-center cursor-pointer border-none transition-all duration-200 ease-out ${
              chatOpen
                ? 'bg-white/[0.14] text-white'
                : 'bg-transparent text-white/85 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            <MessageSquare className="size-4" />
          </button>
        </div>

        {/* Health Bar (only shown after taking damage, hides when full) */}
        {health < 100 && (
          <div
            title={`Health: ${Math.round(health)} / 100`}
            className="w-28 h-[18px] rounded-[7px] bg-[#5c6670] border-[3px] border-[#1e262e] overflow-hidden shadow-md"
          >
            <div
              className="h-full rounded-[3px] transition-all duration-150 ease-out"
              style={{
                width: `${Math.max(0, Math.min(100, health))}%`,
                backgroundColor: healthColor,
              }}
            />
          </div>
        )}
      </div>

      {/* Top-Left Translucent Chat Box */}
      {chatOpen && (
        <div className="absolute top-16 left-3 z-20 w-80 max-w-[calc(100%-24px)] rounded-[10px] bg-black/50 backdrop-blur-md flex flex-col overflow-hidden shadow-xl pointer-events-auto">
          <div className="max-h-44 overflow-y-auto px-3 py-2 flex flex-col gap-1 text-xs no-scrollbar">
            {messages.map((m) => (
              <div key={m.id} className="leading-snug break-words">
                {m.isSystem ? (
                  <span className="text-white/50 italic">{m.text}</span>
                ) : (
                  <>
                    <span className="font-bold text-white/95">{m.author}: </span>
                    <span className="text-white/85">{m.text}</span>
                  </>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSendChat}
            className="border-t border-white/[0.08] px-2.5 py-1.5 flex items-center gap-2 bg-black/20"
          >
            <input
              ref={chatInputRef}
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="To chat click here or press /"
              className="flex-1 bg-transparent border-none text-xs text-white placeholder:text-white/40 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!chatInput.trim()}
              className="size-6 rounded-[6px] bg-white/[0.1] hover:bg-white/[0.2] disabled:opacity-35 text-white flex items-center justify-center cursor-pointer border-none transition-colors shrink-0"
            >
              <Send className="size-3" />
            </button>
          </form>
        </div>
      )}

      {/* Top-Right Player List & Player Context Card */}
      {playerListOpen && !menuOpen && (
        <>
          {selectedPlayerCardOpen && (
            <div className="absolute top-9 right-[276px] z-20 w-[276px] rounded-[8px] bg-black/50 backdrop-blur-md overflow-visible shadow-xl pointer-events-auto">
              <div className="px-3.5 pt-2 pb-2.5 bg-white/[0.08] rounded-t-[8px] flex items-center gap-3 relative border-b border-white/[0.08]">
                <div className="size-16 -mt-4 rounded-md overflow-hidden shrink-0 drop-shadow-lg">
                  <PlayerModel3D mode="headshot" className="w-full h-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold text-white leading-tight truncate">
                    {displayName}
                  </p>
                  <p className="text-xs text-white/60 truncate mt-0.5">@{currentUsername}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExamineAvatarOpen(true)}
                className="w-full px-4 py-3 rounded-b-[8px] flex items-center gap-3 text-[13px] font-bold text-white hover:bg-white/[0.08] transition-colors cursor-pointer border-none bg-transparent text-left"
              >
                <ZoomIn className="size-4 text-white/90" />
                <span>Examine Avatar</span>
              </button>
            </div>
          )}

          <div className="absolute top-3 right-3 z-20 w-[260px] rounded-[8px] bg-black/50 backdrop-blur-md overflow-hidden shadow-xl pointer-events-auto">
            <div className="px-3 pt-2 pb-1.5 flex flex-col items-start gap-1">
              <button
                type="button"
                onClick={() => {
                  setPlayerListOpen(false)
                  setSelectedPlayerCardOpen(false)
                }}
                title="Close Player List"
                className="size-4 -ml-0.5 rounded hover:bg-white/10 flex items-center justify-center text-white/85 hover:text-white cursor-pointer border-none bg-transparent"
              >
                <X className="size-3.5 stroke-[2.2]" />
              </button>
              <span className="text-[11px] font-medium text-white/75 pl-1">People</span>
            </div>
            <div className="p-1.5 flex flex-col gap-0.5 max-h-60 overflow-y-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedPlayerCardOpen((v) => !v)}
                className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-[6px] transition-all duration-200 ease-out cursor-pointer border-none text-left ${
                  selectedPlayerCardOpen ? 'bg-white/[0.14]' : 'bg-transparent hover:bg-white/[0.08]'
                }`}
              >
                <div className="size-5 rounded-full overflow-hidden shrink-0">
                  <PlayerModel3D mode="headshot" className="w-full h-full" />
                </div>
                <span className="text-xs font-medium text-white truncate flex-1">
                  {displayName}
                </span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Examine Avatar Modal */}
      {examineAvatarOpen && (
        <div
          className="absolute inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 pointer-events-auto"
          onClick={() => setExamineAvatarOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#141414] border border-white/10 p-4 flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-white">{displayName}</p>
                <p className="text-[11px] text-white/50">@{currentUsername}</p>
              </div>
              <button
                type="button"
                onClick={() => setExamineAvatarOpen(false)}
                className="size-7 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white cursor-pointer border-none bg-transparent"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="h-80 rounded-xl bg-[#141414] border border-white/[0.06] overflow-hidden">
              <PlayerModel3D mode="full" interactive className="w-full h-full" />
            </div>
          </div>
        </div>
      )}

      {/* In-Game People & Settings Menu Overlay */}
      {menuOpen && (
        <div
          className="absolute inset-0 z-40 bg-black/15 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 pointer-events-auto"
          onClick={() => setMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl h-[min(560px,86%)] rounded-[12px] bg-black/50 backdrop-blur-md flex flex-col justify-between overflow-hidden shadow-2xl"
          >
            {/* Top 2 Tabs: People & Settings with Sliding Highlight */}
            <div className="p-2 border-b border-white/[0.08] shrink-0">
              <div className="relative grid grid-cols-2 gap-2">
                <div
                  className={`absolute inset-y-0 w-[calc(50%-4px)] rounded-[8px] bg-white/[0.14] transition-[left] duration-200 ease-out pointer-events-none ${
                    menuTab === 'settings' ? 'left-[calc(50%+4px)]' : 'left-0'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setMenuTab('people')}
                  className={`relative z-10 h-10 rounded-[8px] flex items-center justify-center gap-2 text-xs font-bold cursor-pointer border-none bg-transparent outline-none transition-colors duration-150 ${
                    menuTab === 'people'
                      ? 'text-white'
                      : 'text-white/55 hover:text-white/90'
                  }`}
                >
                  <Users className="size-4" />
                  <span>People</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMenuTab('settings')}
                  className={`relative z-10 h-10 rounded-[8px] flex items-center justify-center gap-2 text-xs font-bold cursor-pointer border-none bg-transparent outline-none transition-colors duration-150 ${
                    menuTab === 'settings'
                      ? 'text-white'
                      : 'text-white/55 hover:text-white/90'
                  }`}
                >
                  <SettingsIcon className="size-4" />
                  <span>Settings</span>
                </button>
              </div>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4 no-scrollbar">
              {menuTab === 'people' ? (
                <>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white m-0">In this server</h3>
                    <div className="flex items-center gap-1 bg-white/[0.06] p-0.5 rounded-[8px]">
                      <button
                        type="button"
                        onClick={() => setPeopleView('grid')}
                        className={`size-7 rounded-[6px] flex items-center justify-center cursor-pointer border-none transition-colors ${
                          peopleView === 'grid'
                            ? 'bg-white/[0.12] text-white'
                            : 'bg-transparent text-white/45 hover:text-white'
                        }`}
                      >
                        <LayoutGrid className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPeopleView('list')}
                        className={`size-7 rounded-[6px] flex items-center justify-center cursor-pointer border-none transition-colors ${
                          peopleView === 'list'
                            ? 'bg-white/[0.12] text-white'
                            : 'bg-transparent text-white/45 hover:text-white'
                        }`}
                      >
                        <List className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {peopleView === 'grid' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="rounded-[10px] bg-white/[0.06] p-2.5 flex flex-col gap-2">
                        <div className="w-full aspect-square rounded-[8px] bg-black/25 overflow-hidden">
                          <PlayerModel3D
                            mode="full"
                            interactive={false}
                            autoRotate={false}
                            initialYaw={0.2}
                            useSavedColors
                            useSavedClothing
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {currentUsername}
                          </div>
                          <div className="text-[11px] text-white/45 truncate">
                            @{currentUsername}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div className="rounded-[10px] bg-white/[0.06] p-2.5 flex items-center gap-3">
                        <div className="size-10 rounded-[8px] bg-black/25 overflow-hidden shrink-0">
                          <PlayerModel3D
                            mode="headshot"
                            interactive={false}
                            autoRotate={false}
                            useSavedColors
                            useSavedClothing
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {currentUsername}
                          </div>
                          <div className="text-[11px] text-white/45 truncate">
                            @{currentUsername}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-bold text-white m-0">Audio</h3>
                    <div className="rounded-[10px] bg-white/[0.06] px-4 py-3 flex items-center justify-between gap-4">
                      <span className="text-xs font-semibold text-white/85">Volume</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setVolume((v) => Math.max(0, v - 1))}
                          className="size-6 rounded-full border border-white/25 text-white/80 hover:text-white flex items-center justify-center bg-transparent cursor-pointer"
                        >
                          <Minus className="size-3" />
                        </button>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: 10 }, (_, idx) => {
                            const level = idx + 1
                            const active = level <= volume
                            return (
                              <button
                                key={level}
                                type="button"
                                onClick={() => setVolume(level)}
                                className={`w-5 h-5 rounded-[4px] border-none cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-white/90 hover:bg-white'
                                    : 'bg-white/15 hover:bg-white/30'
                                }`}
                              />
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-bold text-white m-0">Display &amp; Graphics</h3>

                    <div className="rounded-[10px] bg-white/[0.06] px-4 py-3 flex items-center justify-between gap-4">
                      <span className="text-xs font-semibold text-white/85">Graphics Quality</span>
                      <div className="flex items-center gap-6">
                        <button
                          type="button"
                          onClick={() => cycleQuality(-1)}
                          className="text-white/60 hover:text-white bg-transparent border-none cursor-pointer p-1"
                        >
                          <ChevronLeft className="size-4" />
                        </button>
                        <span className="text-xs font-semibold text-white min-w-16 text-center">
                          {graphicsQuality}
                        </span>
                        <button
                          type="button"
                          onClick={() => cycleQuality(1)}
                          className="text-white/60 hover:text-white bg-transparent border-none cursor-pointer p-1"
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </div>
                    </div>

                    <div className="rounded-[10px] bg-white/[0.06] px-4 py-3 flex items-center justify-between gap-4">
                      <span className="text-xs font-semibold text-white/85">Maximum Frame Rate</span>
                      <div className="flex items-center gap-6">
                        <button
                          type="button"
                          onClick={() => cycleFps(-1)}
                          className="text-white/60 hover:text-white bg-transparent border-none cursor-pointer p-1"
                        >
                          <ChevronLeft className="size-4" />
                        </button>
                        <span className="text-xs font-semibold text-white min-w-20 text-center">
                          {maxFps === 'Unlimited' ? 'Unlimited' : `${maxFps} FPS`}
                        </span>
                        <button
                          type="button"
                          onClick={() => cycleFps(1)}
                          className="text-white/60 hover:text-white bg-transparent border-none cursor-pointer p-1"
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </div>
                    </div>

                    <div className="rounded-[10px] bg-white/[0.06] px-4 py-3 flex items-center justify-between gap-4">
                      <span className="text-xs font-semibold text-white/85">Fullscreen</span>
                      <div className="flex items-center gap-6">
                        <button
                          type="button"
                          onClick={toggleFullscreen}
                          className="text-white/60 hover:text-white bg-transparent border-none cursor-pointer p-1"
                        >
                          <ChevronLeft className="size-4" />
                        </button>
                        <span className="text-xs font-semibold text-white min-w-16 text-center">
                          {isFullscreen ? 'On' : 'Off'}
                        </span>
                        <button
                          type="button"
                          onClick={toggleFullscreen}
                          className="text-white/60 hover:text-white bg-transparent border-none cursor-pointer p-1"
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Action Bar: Leave, Respawn, Resume */}
            <div className="p-4 border-t border-white/[0.08] grid grid-cols-3 gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onLeave()
                }}
                className="h-10 px-4 rounded-[10px] bg-white/[0.08] hover:bg-white/[0.14] border-none text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer transition-all duration-200"
              >
                <span className="px-1.5 py-0.5 rounded-[4px] border border-white/25 text-[10px] font-bold leading-none">
                  L
                </span>
                <span>{leaveLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHealth(100)
                  onRespawn()
                  setMenuOpen(false)
                }}
                className="h-10 px-4 rounded-[10px] bg-white/[0.08] hover:bg-white/[0.14] border-none text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer transition-all duration-200"
              >
                <span className="px-1.5 py-0.5 rounded-[4px] border border-white/25 text-[10px] font-bold leading-none">
                  R
                </span>
                <span>Respawn</span>
              </button>

              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="h-10 px-4 rounded-[5px] bg-white hover:bg-neutral-200 border-none text-xs font-semibold text-black flex items-center justify-center gap-2 cursor-pointer transition-all duration-200"
              >
                <span className="px-1.5 py-0.5 rounded-[4px] border border-black/30 text-[10px] font-bold leading-none">
                  ESC
                </span>
                <span>Resume</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
