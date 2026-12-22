import { useState, useMemo } from 'react'
import {
  Search,
  Copy,
  Check,
  ChevronRight,
  ChevronLeft,
  ArrowLeft,
  BookOpen,
  Code2,
  Cpu,
  Zap,
  Sparkles,
} from 'lucide-react'
import { WaveBackground } from '@/components/WaveBackground'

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
    readTime: '2 min read',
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
    summary: 'Create a simple script that changes a part’s color and waits in a loop.',
    readTime: '3 min read',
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
    readTime: '3 min read',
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
    readTime: '3 min read',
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
    readTime: '4 min read',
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

function categoryIcon(category: DocSection['category']) {
  if (category === 'Getting Started') return <BookOpen className="size-3.5 shrink-0" />
  if (category === 'Language Guide') return <Code2 className="size-3.5 shrink-0" />
  return <Cpu className="size-3.5 shrink-0" />
}

interface DocumentationViewProps {
  onBack?: () => void
}

export function DocumentationView({ onBack }: DocumentationViewProps) {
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

  const handleCopy = () => {
    if (!activeDoc.code) return
    navigator.clipboard?.writeText(activeDoc.code).catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="fixed inset-0 h-screen w-screen z-[60] bg-[#0a0a0a] text-white flex flex-col overflow-hidden font-sans isolate">
      <WaveBackground />

      {/* Standalone Novelo Documentation Top Bar */}
      <header className="relative z-10 h-12 px-4 md:px-6 bg-[#0a0a0a]/60 backdrop-blur-md flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="h-7 px-2.5 rounded-[6px] bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border-none shrink-0"
            >
              <ArrowLeft className="size-3.5" />
              <span>Creator</span>
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <img src="/logo.png" alt="Novelo" className="h-5 w-auto object-contain shrink-0" />
            <span className="text-sm font-black tracking-tight text-white">Novelo</span>
            <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-[4px] bg-white/[0.08] text-white/80 shrink-0">
              Documentation
            </span>
          </div>
        </div>

        <div className="relative w-44 sm:w-64 shrink-0">
          <Search className="size-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search docs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-8 pl-8 pr-3 rounded-[6px] bg-[#1c1c1c] hover:bg-[#222222] focus:bg-[#222222] border-none text-xs text-white placeholder:text-white/45 focus:outline-none transition-colors"
          />
        </div>
      </header>

      <div className="relative z-10 flex-1 flex min-h-0 overflow-hidden">
        {/* Left Docs Sidebar */}
        <aside className="hidden md:flex w-64 flex-col gap-4 py-6 px-4 shrink-0 overflow-y-auto no-scrollbar bg-[#0a0a0a]/30 backdrop-blur-md">
          <nav className="flex flex-col gap-5">
          {CATEGORIES.map((cat) => {
            const items = filteredDocs.filter((d) => d.category === cat)
            if (items.length === 0) return null
            return (
              <div key={cat} className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5 px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/40">
                  {categoryIcon(cat)}
                  <span>{cat}</span>
                </div>
                {items.map((doc) => {
                  const isActive = doc.id === activeDoc.id
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setActiveId(doc.id)}
                      className={`w-full text-left px-3 py-1.5 rounded-[5px] text-xs transition-colors cursor-pointer border-none ${
                        isActive
                          ? 'bg-white/[0.06] text-white font-semibold'
                          : 'bg-transparent text-white/55 hover:text-white hover:bg-white/[0.03]'
                      }`}
                    >
                      {doc.title}
                    </button>
                  )
                })}
              </div>
            )
          })}

          {filteredDocs.length === 0 && (
            <span className="px-2.5 text-xs text-white/40">No docs match "{search}".</span>
          )}
        </nav>
      </aside>

      {/* Main Docs Reading Column */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-6 py-7 md:px-10 lg:px-12">
        <article className="max-w-3xl flex flex-col gap-6 pb-10">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-xs text-white/45">
            <span>Documentation</span>
            <ChevronRight className="size-3.5 text-white/30" />
            <span>{activeDoc.category}</span>
            <ChevronRight className="size-3.5 text-white/30" />
            <span className="text-white/85 font-medium">{activeDoc.title}</span>
          </div>

          {/* Header */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-white/50">
              <span className="px-2 py-0.5 rounded-[4px] bg-[#141414] text-white/75">
                {activeDoc.category}
              </span>
              <span>•</span>
              <span>{activeDoc.readTime}</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight m-0">
              {activeDoc.title}
            </h1>
            <p className="text-sm text-white/60 leading-relaxed m-0">
              {activeDoc.summary}
            </p>
          </div>

          {/* Quick Jump Cards on Overview */}
          {activeDoc.id === 'overview' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  id: 'first-script',
                  icon: <Sparkles className="size-4 text-white/80" />,
                  title: 'Quickstart',
                  desc: 'Write your first loop script in 2 minutes.',
                },
                {
                  id: 'variables-types',
                  icon: <Code2 className="size-4 text-white/80" />,
                  title: 'Language',
                  desc: 'Variables, tables, Vector3 & functions.',
                },
                {
                  id: 'npcs-damage',
                  icon: <Zap className="size-4 text-white/80" />,
                  title: 'Engine API',
                  desc: 'Control NPCs, walkspeed & events.',
                },
              ].map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setActiveId(card.id)}
                  className="p-4 rounded-[6px] bg-[#141414] hover:bg-[#1c1c1c] text-left border-none cursor-pointer transition-colors flex flex-col gap-1.5"
                >
                  {card.icon}
                  <span className="text-xs font-bold text-white mt-1">{card.title}</span>
                  <span className="text-[11px] text-white/50 leading-snug">{card.desc}</span>
                </button>
              ))}
            </div>
          )}

          {/* Body Paragraphs */}
          <div className="flex flex-col gap-3">
            {activeDoc.content.map((para, idx) => (
              <p key={idx} className="text-[13.5px] text-white/80 leading-relaxed m-0">
                {para}
              </p>
            ))}
          </div>

          {/* Code Example Block */}
          {activeDoc.code && (
            <div className="rounded-[6px] bg-[#141414] overflow-hidden">
              <div className="h-9 px-3.5 bg-[#1c1c1c] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Code2 className="size-3.5 text-white/50" />
                  <span className="text-[11px] font-mono text-white/75">
                    {activeDoc.codeTitle || 'example.lua'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="h-6 px-2 rounded-[4px] bg-white/[0.06] hover:bg-white/[0.12] text-[10.5px] font-semibold text-white/80 hover:text-white flex items-center gap-1 cursor-pointer border-none transition-colors"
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
              <pre className="p-4 m-0 overflow-x-auto text-xs font-mono leading-relaxed text-white/85">
                <code>{activeDoc.code}</code>
              </pre>
            </div>
          )}

          {/* Tip Callout */}
          {activeDoc.tip && (
            <div className="p-4 rounded-[6px] bg-[#1c1c1c] flex items-start gap-3">
              <Sparkles className="size-4 text-white/70 shrink-0 mt-0.5" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/70">
                  Tip
                </span>
                <p className="text-xs text-white/65 leading-relaxed m-0">{activeDoc.tip}</p>
              </div>
            </div>
          )}

          {/* Previous / Next Navigation */}
          <div className="grid grid-cols-2 gap-3 pt-4">
            {prevDoc ? (
              <button
                type="button"
                onClick={() => setActiveId(prevDoc.id)}
                className="p-3.5 rounded-[6px] bg-[#141414] hover:bg-[#1c1c1c] text-left border-none cursor-pointer transition-colors flex flex-col gap-0.5"
              >
                <span className="text-[10.5px] text-white/45 flex items-center gap-1">
                  <ChevronLeft className="size-3" />
                  <span>Previous</span>
                </span>
                <span className="text-xs font-semibold text-white truncate">{prevDoc.title}</span>
              </button>
            ) : (
              <div />
            )}

            {nextDoc ? (
              <button
                type="button"
                onClick={() => setActiveId(nextDoc.id)}
                className="p-3.5 rounded-[6px] bg-[#141414] hover:bg-[#1c1c1c] text-right border-none cursor-pointer transition-colors flex flex-col items-end gap-0.5"
              >
                <span className="text-[10.5px] text-white/45 flex items-center gap-1">
                  <span>Next</span>
                  <ChevronRight className="size-3" />
                </span>
                <span className="text-xs font-semibold text-white truncate">{nextDoc.title}</span>
              </button>
            ) : (
              <div />
            )}
          </div>
        </article>
      </div>
      </div>
    </div>
  )
}
