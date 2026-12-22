import { useState, useMemo } from 'react'
import { Copy, Check, Search, ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'

interface DocSection {
  id: string
  category: 'Getting Started' | 'Language Guide' | 'Engine API'
  title: string
  summary: string
  readTime: string
  content: string[]
  codeTitle?: string
  code?: string
  tip?: string
}

const DOCS: DocSection[] = [
  {
    id: 'overview',
    category: 'Getting Started',
    title: 'Novelo Scripting Overview',
    summary: 'Learn how Lua scripting powers experiences, physics, NPCs, and UI inside Novelo Studio.',
    readTime: '2 min',
    content: [
      'Every experience in Novelo is powered by lightweight Lua scripts attached to objects in the Workspace, StarterGui, or ServerScriptService.',
      'Scripts let you react to player touches, move parts smoothly, spawn NPCs, customize walkspeed, and build interactive menus.',
    ],
    codeTitle: 'hello_novelo.lua',
    code: `-- Welcome to Novelo Scripting
local part = script.Parent

part.Touched:Connect(function(hit)
  local character = hit.Parent
  local humanoid = character:FindFirstChild("Humanoid")
  if humanoid then
    print("Hello, " .. character.Name .. "!")
    part.BrickColor = BrickColor.new("Bright green")
  end
end)`,
    tip: 'Press Ctrl+S inside Novelo Studio to save your script and keep it synced with your experience.',
  },
  {
    id: 'first-script',
    category: 'Getting Started',
    title: 'Your First Script',
    summary: 'Create a simple script that changes a part color and waits inside a loop.',
    readTime: '3 min',
    content: [
      'Insert a Part into the Workspace, then add a Script inside it from the Explorer panel. Use script.Parent to reference the Part.',
      'task.wait(seconds) pauses the current script without freezing the rest of your game.',
    ],
    codeTitle: 'color_cycle.lua',
    code: `local part = script.Parent
local colors = { "Bright red", "Bright blue", "Bright yellow" }

while true do
  for _, color in ipairs(colors) do
    part.BrickColor = BrickColor.new(color)
    task.wait(1)
  end
end`,
    tip: 'Avoid tight while loops without task.wait() — always yield so your experience stays smooth.',
  },
  {
    id: 'variables-types',
    category: 'Language Guide',
    title: 'Variables & Types',
    summary: 'Store numbers, strings, booleans, tables, and Vector3 positions with local variables.',
    readTime: '3 min',
    content: [
      'Always declare variables with the local keyword so they stay scoped to your script and run faster.',
      'Tables act as both arrays and dictionaries, making them ideal for inventories, scores, and configuration.',
    ],
    codeTitle: 'variables.lua',
    code: `local playerName = "Novelian"
local health = 100
local isAlive = true
local spawnPos = Vector3.new(0, 5, 0)

local stats = {
  coins = 250,
  level = 4,
}

print(playerName, "level:", stats.level)`,
  },
  {
    id: 'events-signals',
    category: 'Language Guide',
    title: 'Events & Signals',
    summary: 'Connect functions to events like Touched and MouseButton1Click.',
    readTime: '3 min',
    content: [
      'Events fire automatically when something happens in the world. Use :Connect() to listen for them.',
      'Disconnect signals you no longer need to keep memory usage clean.',
    ],
    codeTitle: 'button_click.lua',
    code: `local button = game.StarterGui.ScreenGui.Frame.TextButton
local menu = game.StarterGui.ScreenGui.Frame

button.MouseButton1Click:Connect(function()
  menu.Visible = false
  print("Menu closed!")
end)`,
  },
  {
    id: 'npcs-damage',
    category: 'Engine API',
    title: 'NPCs & Damage',
    summary: 'Control NPC walkspeed and deal touch damage to players.',
    readTime: '4 min',
    content: [
      'NPC dummies have a Humanoid object inside them. You can tweak WalkSpeed directly from scripts to make slower or faster enemies.',
      'Combine Touched events with a simple debounce flag so damage applies fairly instead of every single frame.',
    ],
    codeTitle: 'npc_damage.lua',
    code: `local npc = script.Parent
local humanoid = npc:FindFirstChild("Humanoid")
local debounce = false

if humanoid then
  humanoid.WalkSpeed = 8
end

npc.Torso.Touched:Connect(function(hit)
  if debounce then return end
  local target = hit.Parent:FindFirstChild("Humanoid")
  if target and target ~= humanoid then
    debounce = true
    target:TakeDamage(15)
    task.wait(1)
    debounce = false
  end
end)`,
    tip: 'Use debounce cooldowns on every Touched damage script to prevent instant KOs.',
  },
]

const CATEGORIES: DocSection['category'][] = ['Getting Started', 'Language Guide', 'Engine API']

const RETRO_UI_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap');
.nov-rui-font { font-family: 'Silkscreen', ui-monospace, monospace; }
.nov-rui-grid {
  background-color: #0a0a0a;
  background-image:
    linear-gradient(to right, rgba(255, 255, 255, 0.04) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255, 255, 255, 0.04) 1px, transparent 1px);
  background-size: 28px 28px;
}
.nov-rui-card {
  background: #141414;
  border: 2px solid #2e2e34;
  box-shadow: 4px 4px 0 #000000;
}
.nov-rui-btn {
  background: #1c1c1c;
  color: #ffffff;
  border: 2px solid #383840;
  box-shadow: 3px 3px 0 #000000;
  transition: transform 80ms ease, box-shadow 80ms ease, background 120ms ease;
}
.nov-rui-btn:hover { background: #222222; }
.nov-rui-btn:active {
  transform: translate(2px, 2px);
  box-shadow: 1px 1px 0 #000000;
}
.nov-rui-btn-white {
  background: #ffffff;
  color: #0a0a0a;
  border: 2px solid #d4d4d8;
  box-shadow: 3px 3px 0 #000000;
  transition: transform 80ms ease, box-shadow 80ms ease, opacity 120ms ease;
}
.nov-rui-btn-white:hover { opacity: 0.92; }
.nov-rui-btn-white:active {
  transform: translate(2px, 2px);
  box-shadow: 1px 1px 0 #000000;
}
`

function PixelSparkle({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 11 11"
      className={className}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="5" y="0" width="1" height="2" fill="#e4e4e7" />
      <rect x="5" y="9" width="1" height="2" fill="#e4e4e7" />
      <rect x="0" y="5" width="2" height="1" fill="#e4e4e7" />
      <rect x="9" y="5" width="2" height="1" fill="#e4e4e7" />
      <rect x="4" y="2" width="3" height="7" fill="#1c1c1c" />
      <rect x="2" y="4" width="7" height="3" fill="#1c1c1c" />
      <rect x="5" y="3" width="1" height="5" fill="#ffffff" />
      <rect x="3" y="5" width="5" height="1" fill="#ffffff" />
      <rect x="4" y="4" width="3" height="3" fill="#02b070" />
    </svg>
  )
}

interface DocumentationViewProps {
  onBack?: () => void
}

export function DocumentationView({ onBack }: DocumentationViewProps) {
  const [mode, setMode] = useState<'home' | 'docs'>('home')
  const [activeId, setActiveId] = useState<string>(DOCS[0].id)
  const [search, setSearch] = useState('')
  const [copied, setCopied] = useState(false)

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return DOCS
    return DOCS.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.summary.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q),
    )
  }, [search])

  const activeIndex = DOCS.findIndex((d) => d.id === activeId)
  const activeDoc = DOCS[activeIndex >= 0 ? activeIndex : 0]
  const prevDoc = activeIndex > 0 ? DOCS[activeIndex - 1] : null
  const nextDoc = activeIndex < DOCS.length - 1 ? DOCS[activeIndex + 1] : null

  const openDoc = (id: string) => {
    setActiveId(id)
    setMode('docs')
  }

  const handleCopy = () => {
    if (!activeDoc.code) return
    navigator.clipboard?.writeText(activeDoc.code).catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="fixed inset-0 h-screen w-screen z-[60] nov-rui-grid text-white flex flex-col overflow-hidden font-mono">
      <style>{RETRO_UI_CSS}</style>

      {/* Top RetroUI-style Nav Bar */}
      <header className="relative z-20 h-14 px-5 md:px-8 flex items-center justify-between gap-4 shrink-0">
        <button
          type="button"
          onClick={() => setMode('home')}
          className="flex items-center gap-2.5 bg-transparent border-none p-0 cursor-pointer text-white"
        >
          <img src="/logo.png" alt="Novelo" className="size-6 object-contain" />
          <span className="nov-rui-font text-base font-bold tracking-tight">Novelo Docs</span>
        </button>

        <nav className="flex items-center gap-5 text-xs font-medium">
          <button
            type="button"
            onClick={() => openDoc('overview')}
            className="bg-transparent border-none p-0 cursor-pointer text-white/75 hover:text-white transition-colors"
          >
            Guides
          </button>
          <button
            type="button"
            onClick={() => openDoc('npcs-damage')}
            className="bg-transparent border-none p-0 cursor-pointer text-white/75 hover:text-white transition-colors"
          >
            API
          </button>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="nov-rui-btn h-8 px-3 rounded-[4px] text-[11px] font-bold nov-rui-font inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>Creator</span>
            </button>
          )}
        </nav>
      </header>

      {/* HOME / LANDING VIEW (RetroUI Hero with floating tilted cards in Novelo palette) */}
      {mode === 'home' ? (
        <main className="relative flex-1 flex items-center justify-center overflow-hidden px-6">
          {/* Left Floating Tilted Snippets */}
          <div className="hidden lg:flex flex-col gap-12 absolute left-8 xl:left-14 top-1/2 -translate-y-1/2 pointer-events-none select-none">
            <div className="flex flex-col gap-2 rotate-[5deg]">
              {['What is Lua?', 'How do scripts run?', 'How do I spawn NPCs?'].map((q) => (
                <div
                  key={q}
                  className="nov-rui-card w-56 px-3 py-2 text-[11px] text-white/85 flex items-center gap-2"
                >
                  <span className="text-[#02b070]">▸</span>
                  <span>{q}</span>
                </div>
              ))}
            </div>

            <div className="w-56 rotate-[-8deg] flex flex-col gap-1">
              <div className="flex justify-between text-[10px] text-white/60">
                <span>Scripting mastery</span>
                <span>100%</span>
              </div>
              <div className="h-3.5 bg-[#141414] border-2 border-[#2e2e34] p-0.5">
                <div className="h-full w-full bg-[#02b070]" />
              </div>
            </div>

            <div className="nov-rui-card w-60 p-3 rotate-[4deg] text-[11px] text-white/80">
              “task.wait() keeps every loop buttery smooth.”
            </div>
          </div>

          {/* Right Floating Tilted Snippets */}
          <div className="hidden lg:flex flex-col gap-10 absolute right-8 xl:right-14 top-1/2 -translate-y-1/2 pointer-events-none select-none">
            <div className="nov-rui-card w-60 p-3.5 rotate-[-6deg] flex flex-col gap-2">
              <div className="flex items-center justify-between text-[10px] text-white/50">
                <span className="nov-rui-font text-white">npc.lua</span>
                <span className="text-[#02b070]">LIVE</span>
              </div>
              <pre className="m-0 text-[10px] leading-relaxed text-white/80 font-mono overflow-hidden">
{`humanoid.WalkSpeed = 8
npc.Touched:Connect(function(h)
  h:TakeDamage(15)
end)`}
              </pre>
            </div>

            <div className="nov-rui-card w-60 p-3.5 rotate-[6deg] flex flex-col gap-2.5">
              <div className="h-7 px-2.5 bg-[#1c1c1c] border-2 border-[#2e2e34] text-[10px] text-white/45 flex items-center">
                Search docs...
              </div>
              <div className="flex items-center gap-2">
                <div className="nov-rui-btn-white flex-1 h-7 text-[10px] font-bold nov-rui-font flex items-center justify-center">
                  RUN
                </div>
                <div className="nov-rui-btn flex-1 h-7 text-[10px] font-bold nov-rui-font flex items-center justify-center">
                  COPY
                </div>
              </div>
            </div>
          </div>

          {/* Centered Hero */}
          <div className="relative z-10 flex flex-col items-center text-center gap-5 max-w-xl">
            <PixelSparkle className="size-8 self-end mr-6 -mb-2" />
            <h1 className="nov-rui-font text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white m-0 leading-none">
              Novelo Docs
            </h1>
            <p className="text-sm sm:text-base text-white/65 m-0">
              A clean <strong className="text-white font-bold">pixelated</strong> guide to scripting in Novelo.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => openDoc('overview')}
                className="nov-rui-btn-white h-10 px-5 rounded-[4px] nov-rui-font text-xs font-bold cursor-pointer"
              >
                Get Started
              </button>
              <button
                type="button"
                onClick={() => openDoc('npcs-damage')}
                className="nov-rui-btn h-10 px-5 rounded-[4px] nov-rui-font text-xs font-bold cursor-pointer"
              >
                Engine API
              </button>
            </div>
            <PixelSparkle className="size-7 self-start ml-8 -mt-1" />
          </div>
        </main>
      ) : (
        /* DOCS READER VIEW (RetroUI grid-paper + sharp hard-shadow dark cards) */
        <div className="flex-1 flex min-h-0 overflow-hidden px-4 md:px-8 pb-6 gap-6 max-w-[1400px] w-full mx-auto">
          {/* Left Sidebar */}
          <aside className="hidden md:flex w-60 flex-col gap-4 shrink-0 overflow-y-auto no-scrollbar pt-2">
            <div className="relative">
              <Search className="size-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search docs..."
                className="w-full h-9 pl-8 pr-3 bg-[#141414] border-2 border-[#2e2e34] shadow-[3px_3px_0_#000] text-xs text-white placeholder:text-white/45 outline-none focus:border-white/45 transition-colors"
              />
            </div>

            <nav className="flex flex-col gap-4">
              {CATEGORIES.map((cat) => {
                const items = filteredDocs.filter((d) => d.category === cat)
                if (items.length === 0) return null
                return (
                  <div key={cat} className="flex flex-col gap-1.5">
                    <span className="nov-rui-font text-[10px] font-bold uppercase tracking-wider text-white/45 px-1">
                      {cat}
                    </span>
                    {items.map((doc) => {
                      const isActive = doc.id === activeDoc.id
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setActiveId(doc.id)}
                          className={`w-full text-left px-3 py-2 text-xs font-semibold cursor-pointer ${
                            isActive ? 'nov-rui-btn-white font-bold' : 'nov-rui-btn'
                          }`}
                        >
                          {doc.title}
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </nav>
          </aside>

          {/* Main Reading Article */}
          <main className="flex-1 min-w-0 overflow-y-auto no-scrollbar pt-2 pr-1">
            <article className="max-w-3xl flex flex-col gap-6 pb-8">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-[10px] font-bold nov-rui-font">
                  <span className="px-2 py-0.5 bg-[#1c1c1c] border border-[#383840] text-white/80">
                    {activeDoc.category}
                  </span>
                  <span className="text-white/40">{activeDoc.readTime}</span>
                </div>
                <h1 className="nov-rui-font text-2xl sm:text-3xl font-bold text-white m-0 leading-snug">
                  {activeDoc.title}
                </h1>
                <p className="text-sm text-white/65 leading-relaxed m-0">{activeDoc.summary}</p>
              </div>

              <div className="flex flex-col gap-3">
                {activeDoc.content.map((para, idx) => (
                  <p key={idx} className="text-[13.5px] text-white/85 leading-relaxed m-0">
                    {para}
                  </p>
                ))}
              </div>

              {activeDoc.code && (
                <div className="nov-rui-card overflow-hidden">
                  <div className="px-4 py-2 bg-[#1c1c1c] border-b-2 border-[#2e2e34] flex items-center justify-between">
                    <span className="nov-rui-font text-[10px] text-white/80">
                      {activeDoc.codeTitle || 'script.lua'}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="nov-rui-btn h-6 px-2.5 text-[10px] font-bold nov-rui-font inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="size-3 text-[#02b070]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-4 m-0 overflow-x-auto text-xs leading-relaxed text-white/90 font-mono">
                    <code>{activeDoc.code}</code>
                  </pre>
                </div>
              )}

              {activeDoc.tip && (
                <div className="nov-rui-card p-4 bg-[#1c1c1c] flex flex-col gap-1">
                  <span className="nov-rui-font text-[10px] font-bold text-[#02b070]">TIP</span>
                  <p className="text-xs text-white/75 leading-relaxed m-0">{activeDoc.tip}</p>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2">
                {prevDoc ? (
                  <button
                    type="button"
                    onClick={() => setActiveId(prevDoc.id)}
                    className="nov-rui-btn h-9 px-4 text-[11px] font-bold nov-rui-font inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ChevronLeft className="size-3.5" />
                    <span>Prev</span>
                  </button>
                ) : (
                  <div />
                )}

                {nextDoc ? (
                  <button
                    type="button"
                    onClick={() => setActiveId(nextDoc.id)}
                    className="nov-rui-btn-white h-9 px-4 text-[11px] font-bold nov-rui-font inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="size-3.5" />
                  </button>
                ) : (
                  <div />
                )}
              </div>
            </article>
          </main>
        </div>
      )}
    </div>
  )
}
