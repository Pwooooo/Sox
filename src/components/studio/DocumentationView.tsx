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
    readTime: '2 MIN',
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
    readTime: '3 MIN',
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
    readTime: '3 MIN',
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
    readTime: '3 MIN',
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
    readTime: '4 MIN',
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

const PIXEL_FONT_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap');
.nov-px-font { font-family: 'Silkscreen', ui-monospace, monospace; }
.nov-px-checker {
  background-color: #2b2636;
  background-image:
    linear-gradient(45deg, #352f42 25%, transparent 25%),
    linear-gradient(-45deg, #352f42 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #352f42 75%),
    linear-gradient(-45deg, transparent 75%, #352f42 75%);
  background-size: 64px 64px;
  background-position: 0 0, 0 32px, 32px -32px, -32px 0;
}
.nov-px-panel {
  background: #b6bcc8;
  border: 3px solid #1c1a24;
  box-shadow:
    inset 3px 3px 0 #e6eaf2,
    inset -3px -3px 0 #7b8294,
    0 8px 0 rgba(16, 13, 24, 0.55);
}
.nov-px-inset {
  background: #cdd2dc;
  border: 2px solid #1c1a24;
  box-shadow: inset 2px 2px 0 #8d95a6, inset -2px -2px 0 #f2f4f8;
}
.nov-px-btn {
  background: #dce0e8;
  border: 2px solid #1c1a24;
  box-shadow: inset 2px 2px 0 #ffffff, inset -2px -2px 0 #8f96a8, 0 3px 0 #1c1a24;
  color: #1c1a24;
  transition: transform 80ms steps(2), box-shadow 80ms steps(2);
}
.nov-px-btn:hover { background: #eef0f5; }
.nov-px-btn:active {
  transform: translateY(2px);
  box-shadow: inset 2px 2px 0 #9aa2b3, 0 1px 0 #1c1a24;
}
.nov-px-btn-active {
  background: #2b2636;
  border: 2px solid #1c1a24;
  box-shadow: inset 2px 2px 0 #4d4560, inset -2px -2px 0 #181520, 0 2px 0 #1c1a24;
  color: #f4f6fa;
}
.nov-px-tab {
  background: #8e95a6;
  border: 3px solid #1c1a24;
  border-bottom: none;
  box-shadow: inset 2px 2px 0 #b8bfd0;
  color: #1c1a24;
}
.nov-px-tab-active {
  background: #b6bcc8;
  border: 3px solid #1c1a24;
  border-bottom: none;
  box-shadow: inset 3px 3px 0 #e6eaf2;
  color: #1c1a24;
  margin-bottom: -3px;
  padding-bottom: 11px;
  position: relative;
  z-index: 2;
}
`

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
    <div className="fixed inset-0 h-screen w-screen z-[60] nov-px-checker text-[#1c1a24] flex flex-col items-center justify-center p-3 sm:p-5 md:p-7 overflow-hidden font-mono select-none">
      <style>{PIXEL_FONT_CSS}</style>

      {/* Main Centered Retro Console / Manual Frame */}
      <div className="w-full max-w-[1180px] h-full max-h-[820px] flex flex-col">
        {/* Top Folder-Tab Bar (matching reference silhouette) */}
        <div className="flex items-end justify-between gap-2 px-1 sm:px-2 shrink-0 flex-wrap">
          <div className="flex items-end gap-1.5 flex-wrap">
            {/* Active Title Folder Tab */}
            <div className="nov-px-tab-active px-4 sm:px-6 py-2 rounded-t-[6px] flex items-center gap-2">
              <span className="nov-px-font text-sm sm:text-base font-bold tracking-wide">
                NOVELO DOCS
              </span>
            </div>

            {/* Category Quick-Switch Folder Tabs */}
            {CATEGORIES.map((cat) => {
              const firstInCat = DOCS.find((d) => d.category === cat)
              const active = activeDoc.category === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => firstInCat && setActiveId(firstInCat.id)}
                  className={`hidden sm:inline-flex items-center px-3 py-1.5 rounded-t-[5px] text-[10px] font-bold uppercase tracking-wide cursor-pointer nov-px-font ${
                    active ? 'nov-px-tab-active' : 'nov-px-tab hover:bg-[#a6adc0]'
                  }`}
                >
                  {cat.replace('Getting Started', 'Start').replace('Language Guide', 'Lua').replace('Engine API', 'API')}
                </button>
              )
            })}
          </div>

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="nov-px-btn mb-2 px-3 py-1 rounded-[4px] text-[11px] font-bold nov-px-font inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>BACK</span>
            </button>
          )}
        </div>

        {/* Main Beveled Pixel Window Panel */}
        <div className="nov-px-panel flex-1 min-h-0 rounded-[6px] rounded-tl-none p-3 sm:p-4 flex flex-col md:flex-row gap-3 sm:gap-4 overflow-hidden">
          {/* Left Index / Inventory-Style List */}
          <aside className="md:w-64 shrink-0 flex flex-col gap-2.5 min-h-0">
            {/* Search Input */}
            <div className="relative">
              <Search className="size-3.5 text-[#494d5c] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="SEARCH..."
                className="nov-px-inset w-full h-8 pl-8 pr-2.5 rounded-[4px] text-[11px] font-bold text-[#1c1a24] placeholder:text-[#5c6273] outline-none nov-px-font"
              />
            </div>

            {/* Guide List Slots */}
            <div className="nov-px-inset flex-1 min-h-[100px] md:min-h-0 rounded-[4px] p-2 overflow-y-auto flex flex-col gap-1.5">
              {CATEGORIES.map((cat) => {
                const items = filteredDocs.filter((d) => d.category === cat)
                if (items.length === 0) return null
                return (
                  <div key={cat} className="flex flex-col gap-1 mb-1.5">
                    <span className="nov-px-font text-[9px] font-bold uppercase tracking-wider text-[#4d5366] px-1">
                      {cat}
                    </span>
                    {items.map((doc) => {
                      const isActive = doc.id === activeDoc.id
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setActiveId(doc.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-[4px] text-[11px] font-bold cursor-pointer leading-tight ${
                            isActive ? 'nov-px-btn-active' : 'nov-px-btn'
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
                <div className="text-[11px] text-[#4d5366] text-center py-6 font-bold">
                  NO MATCH
                </div>
              )}
            </div>

            {/* Small Retro Status Strip */}
            <div className="hidden md:flex items-center justify-between px-2 py-1.5 nov-px-inset rounded-[4px] text-[9px] font-bold nov-px-font text-[#3a3f4f]">
              <span>LUA 5.4</span>
              <span>{DOCS.length} PAGES</span>
            </div>
          </aside>

          {/* Right Reading Sheet */}
          <main className="flex-1 min-w-0 min-h-0 nov-px-inset rounded-[4px] p-4 sm:p-5 overflow-y-auto flex flex-col gap-4 select-text">
            {/* Title Banner & Meta Chips */}
            <div className="flex flex-col gap-2 pb-3 border-b-2 border-[#8c93a5]">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold nov-px-font">
                <span className="px-2 py-0.5 rounded-[3px] bg-[#2b2636] text-[#e8ecf4]">
                  {activeDoc.category}
                </span>
                <span className="px-2 py-0.5 rounded-[3px] bg-[#9ea6b8] text-[#1c1a24]">
                  {activeDoc.readTime}
                </span>
              </div>
              <h1 className="nov-px-font text-lg sm:text-2xl font-bold text-[#1c1a24] m-0 leading-snug">
                {activeDoc.title}
              </h1>
              <p className="text-xs sm:text-[13px] font-medium text-[#353947] m-0 leading-relaxed">
                {activeDoc.summary}
              </p>
            </div>

            {/* Paragraphs */}
            <div className="flex flex-col gap-2.5">
              {activeDoc.content.map((para, idx) => (
                <p
                  key={idx}
                  className="text-xs sm:text-[13px] text-[#222530] leading-relaxed m-0"
                >
                  {para}
                </p>
              ))}
            </div>

            {/* Dark Retro Terminal Code Block */}
            {activeDoc.code && (
              <div className="rounded-[4px] border-[3px] border-[#1c1a24] bg-[#1e1b29] overflow-hidden shadow-[0_3px_0_#1c1a24]">
                <div className="px-3 py-1.5 bg-[#2d283b] border-b-2 border-[#1c1a24] flex items-center justify-between">
                  <span className="nov-px-font text-[10px] text-[#d7dcf0] tracking-wide">
                    {activeDoc.codeTitle || 'script.lua'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="nov-px-btn px-2 py-0.5 rounded-[3px] text-[10px] font-bold nov-px-font inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="size-3 text-emerald-700" />
                        <span>OK!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" />
                        <span>COPY</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3.5 m-0 overflow-x-auto text-xs leading-relaxed text-[#e6edf7] font-mono">
                  <code>{activeDoc.code}</code>
                </pre>
              </div>
            )}

            {/* RPG-Style Hint Box (matching amber corner accents in reference) */}
            {activeDoc.tip && (
              <div className="relative rounded-[4px] bg-[#9ea6b8] border-2 border-[#1c1a24] p-3 shadow-[inset_2px_2px_0_#c6ccd9,inset_-2px_-2px_0_#767e91]">
                <span className="absolute -top-1.5 left-2 px-1.5 bg-[#d97706] border-2 border-[#1c1a24] nov-px-font text-[9px] font-bold text-[#fff7ed]">
                  TIP
                </span>
                <p className="text-xs font-medium text-[#1c1a24] m-0 pt-1 leading-relaxed">
                  {activeDoc.tip}
                </p>
              </div>
            )}

            {/* Prev / Next Pixel Buttons */}
            <div className="flex items-center justify-between gap-3 pt-2 mt-auto">
              {prevDoc ? (
                <button
                  type="button"
                  onClick={() => setActiveId(prevDoc.id)}
                  className="nov-px-btn px-3 py-2 rounded-[4px] text-[11px] font-bold nov-px-font inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft className="size-3.5" />
                  <span>PREV</span>
                </button>
              ) : (
                <div />
              )}

              {nextDoc ? (
                <button
                  type="button"
                  onClick={() => setActiveId(nextDoc.id)}
                  className="nov-px-btn px-3 py-2 rounded-[4px] text-[11px] font-bold nov-px-font inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>NEXT</span>
                  <ChevronRight className="size-3.5" />
                </button>
              ) : (
                <div />
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}
