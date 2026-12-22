import { useState, useMemo } from 'react'
import { Copy, Check, Search, ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'

interface ApiEntry {
  signature: string
  description: string
}

interface DocSection {
  id: string
  category: 'Getting Started' | 'Language Guide' | 'Engine API' | 'Gameplay'
  title: string
  summary: string
  readTime: string
  content: string[]
  api?: ApiEntry[]
  codeTitle?: string
  code?: string
  tip?: string
}

const DOCS: DocSection[] = [
  // ── GETTING STARTED ───────────────────────────────────────────────
  {
    id: 'overview',
    category: 'Getting Started',
    title: 'Overview',
    summary: 'How Lua scripting brings parts, NPCs, physics, and UI to life inside Novelo Studio.',
    readTime: '2 min',
    content: [
      'Every experience in Novelo is powered by lightweight Lua scripts attached to objects in the Explorer tree — such as Parts in Workspace, NPC rigs, or Buttons in StarterGui.',
      'When you press Play, Novelo compiles and runs each enabled script using the built-in ScriptRuntime. Use scripts to react to touches, animate objects, control NPCs, damage players, and toggle UI menus.',
    ],
    api: [
      { signature: 'game', description: 'Root container for all services and objects in your experience.' },
      { signature: 'workspace', description: 'The 3D world containing all parts, models, and NPCs.' },
      { signature: 'script.Parent', description: 'The object that directly holds the current script.' },
    ],
    codeTitle: 'hello_novelo.lua',
    code: `-- Welcome to Novelo Scripting!
local part = script.Parent

print("Script started on:", part.Name)

part.Touched:Connect(function(hit)
  print(hit.Name .. " touched the part!")
end)`,
    tip: 'Press Ctrl+S inside Novelo Studio to save your changes and keep your scripts synced with your experience.',
  },
  {
    id: 'first-script',
    category: 'Getting Started',
    title: 'Your First Script',
    summary: 'Attach a script to a Part, change its color, and repeat actions with a loop.',
    readTime: '3 min',
    content: [
      'Select any Part in the Explorer panel, insert a Script inside it, and open the Script Editor. Use script.Parent to control that Part directly.',
      'To repeat an action over time without freezing the engine, always pause each iteration with task.wait(seconds).',
    ],
    codeTitle: 'color_cycle.lua',
    code: `local part = script.Parent
local palette = {
  Color3.fromRGB(255, 90, 90),
  Color3.fromRGB(80, 200, 120),
  Color3.fromRGB(90, 160, 255),
}

while true do
  for _, color in ipairs(palette) do
    part.Color = color
    task.wait(1)
  end
end`,
    tip: 'Never write an empty while true loop without task.wait() — always yield so your game stays responsive.',
  },
  {
    id: 'debugging',
    category: 'Getting Started',
    title: 'Output & Debugging',
    summary: 'Print values, surface warnings, and track down script bugs quickly.',
    readTime: '2 min',
    content: [
      'The Output panel shows logs from your running scripts in real time. Use print() to inspect variables and confirm events are firing.',
      'Use warn() to highlight missing objects or unexpected states in yellow without stopping your script.',
    ],
    api: [
      { signature: 'print(...)', description: 'Logs one or more values to the Studio Output panel.' },
      { signature: 'warn(...)', description: 'Logs a warning message to highlight potential issues.' },
    ],
    codeTitle: 'debug_check.lua',
    code: `local npc = workspace:FindFirstChild("Guard")

if not npc then
  warn("Guard NPC was not found in Workspace!")
  return
end

print("Found NPC:", npc.Name, "Children:", #npc:GetChildren())`,
  },

  // ── LANGUAGE GUIDE ────────────────────────────────────────────────
  {
    id: 'variables-types',
    category: 'Language Guide',
    title: 'Variables & Types',
    summary: 'Store numbers, text, booleans, tables, vectors, and colors using local variables.',
    readTime: '3 min',
    content: [
      'Declare variables with the local keyword so they stay scoped to the current file or block and run cleanly without leaking globals.',
      'Lua supports numbers, strings, booleans (true/false), nil (empty), tables, and functions. Novelo adds Vector3 and Color3 for 3D games.',
    ],
    codeTitle: 'variables.lua',
    code: `local playerName = "Novelian"
local health = 100
local walkSpeed = 16
local isAlive = true
local spawnPos = Vector3.new(0, 5, 0)
local accent = Color3.fromRGB(2, 176, 112)

print(playerName, "HP:", health, "Alive:", isAlive)`,
    tip: 'Use ".." to join strings together: "Hello, " .. playerName.',
  },
  {
    id: 'conditionals-loops',
    category: 'Language Guide',
    title: 'Conditionals & Loops',
    summary: 'Control script flow with if / elseif / else, for loops, and while loops.',
    readTime: '4 min',
    content: [
      'Use if / elseif / else to make decisions based on health, distance, or player actions.',
      'Use numeric for loops for fixed counts, ipairs() for ordered lists, and while loops for ongoing behavior.',
    ],
    codeTitle: 'flow_control.lua',
    code: `local score = 75

if score >= 100 then
  print("Gold rank!")
elseif score >= 50 then
  print("Silver rank!")
else
  print("Keep playing!")
end

-- Numeric loop
for i = 1, 5 do
  print("Countdown:", i)
  task.wait(0.5)
end`,
  },
  {
    id: 'functions-tables',
    category: 'Language Guide',
    title: 'Functions & Tables',
    summary: 'Organize reusable logic with functions and store structured data inside tables.',
    readTime: '4 min',
    content: [
      'Functions let you write logic once and call it anywhere with different arguments. They can also return values.',
      'Tables act as both arrays (ordered lists starting at index 1) and dictionaries (key-value maps).',
    ],
    codeTitle: 'functions_tables.lua',
    code: `local function doubleDamage(base)
  return base * 2
end

local inventory = { "Sword", "Shield", "Potion" }
local stats = {
  coins = 120,
  level = 3,
}

for index, item in ipairs(inventory) do
  print(index, item)
end

print("Crit damage:", doubleDamage(15))
print("Coins:", stats.coins)`,
    tip: 'Remember: Lua arrays start at index 1, not 0.',
  },

  // ── ENGINE API ────────────────────────────────────────────────────
  {
    id: 'instances-hierarchy',
    category: 'Engine API',
    title: 'Instances & Hierarchy',
    summary: 'Find, wait for, clone, and destroy objects inside the experience tree.',
    readTime: '4 min',
    content: [
      'Every Part, Model, NPC, Script, and UI element is an Instance with properties, children, and helper methods.',
      'Use FindFirstChild() to look up objects safely without crashing if they do not exist yet, and Clone()/Destroy() to spawn or remove copies at runtime.',
    ],
    api: [
      { signature: 'obj:FindFirstChild(name, recursive?)', description: 'Returns the matching child (or descendant if recursive is true), or nil.' },
      { signature: 'obj:FindFirstChildOfClass(className)', description: 'Returns the first child matching a class such as "Humanoid".' },
      { signature: 'obj:WaitForChild(name, timeout?)', description: 'Yields until a child exists (defaults to 5s timeout).' },
      { signature: 'obj:GetChildren()', description: 'Returns an array of all direct children.' },
      { signature: 'obj:Clone()', description: 'Creates a deep copy with fresh IDs.' },
      { signature: 'obj:Destroy()', description: 'Removes the instance and cleans it up from the world.' },
    ],
    codeTitle: 'hierarchy.lua',
    code: `local template = workspace:FindFirstChild("Coin")
if template then
  local copy = template:Clone()
  copy.Position = Vector3.new(0, 8, 0)
  copy.Parent = workspace

  task.wait(5)
  copy:Destroy()
end`,
  },
  {
    id: 'vector3-color3',
    category: 'Engine API',
    title: 'Vector3 & Color3',
    summary: 'Work with 3D positions, directions, sizes, and RGB colors.',
    readTime: '3 min',
    content: [
      'Vector3 represents a 3D point or size (X, Y, Z). Use it for part Position, Size, and NPC MoveTo targets.',
      'Color3 represents an RGB color. Use Color3.fromRGB(0–255) for standard color values or Color3.new(0–1) for normalized values.',
    ],
    api: [
      { signature: 'Vector3.new(x, y, z)', description: 'Creates a new 3D vector.' },
      { signature: 'Vector3.zero / Vector3.one', description: 'Shorthand for (0,0,0) and (1,1,1).' },
      { signature: 'v:Add(other) / v:Sub(other) / v:Mul(s)', description: 'Performs vector math and returns a new Vector3.' },
      { signature: 'Color3.fromRGB(r, g, b)', description: 'Creates a color using 0–255 RGB integers.' },
      { signature: 'Color3.new(r, g, b)', description: 'Creates a color using 0–1 floating-point channels.' },
    ],
    codeTitle: 'vectors_colors.lua',
    code: `local basePos = Vector3.new(0, 2, 0)
local raised = basePos:Add(Vector3.new(0, 6, 0))

local part = script.Parent
part.Position = raised
part.Color = Color3.fromRGB(2, 176, 112)`,
  },
  {
    id: 'events-signals',
    category: 'Engine API',
    title: 'Events & Signals',
    summary: 'React to player touches, button clicks, and disconnect listeners cleanly.',
    readTime: '3 min',
    content: [
      'Events fire automatically when something happens in the experience. Call :Connect(function(...) end) to attach a listener.',
      'Store the returned connection if you plan to call :Disconnect() later so the listener stops running.',
    ],
    api: [
      { signature: 'signal:Connect(fn)', description: 'Subscribes a function and returns a connection object.' },
      { signature: 'connection:Disconnect()', description: 'Unsubscribes the listener so it stops firing.' },
      { signature: 'part.Touched', description: 'Fires when another part or character touches this part.' },
      { signature: 'button.MouseButton1Click / Activated', description: 'Fires when a player clicks a UI button.' },
    ],
    codeTitle: 'events.lua',
    code: `local pad = script.Parent
local conn

conn = pad.Touched:Connect(function(hit)
  print("Triggered once by:", hit.Name)
  conn:Disconnect()
end)`,
  },
  {
    id: 'timing-runservice',
    category: 'Engine API',
    title: 'Timing & RunService',
    summary: 'Delay code with task.wait and run smooth frame updates using Heartbeat.',
    readTime: '3 min',
    content: [
      'Use task.wait(seconds) or wait(seconds) to pause execution for a duration without stalling other scripts.',
      'For continuous motion or smooth animation every frame, connect to RunService.Heartbeat and multiply speeds by delta time (dt).',
    ],
    api: [
      { signature: 'task.wait(seconds)', description: 'Pauses the current script for the given duration (in seconds).' },
      { signature: 'wait(seconds)', description: 'Legacy alias for task.wait(seconds).' },
      { signature: 'RunService.Heartbeat:Connect(fn)', description: 'Calls fn(dt) every frame with elapsed delta time.' },
    ],
    codeTitle: 'heartbeat.lua',
    code: `local part = script.Parent
local elapsed = 0

RunService.Heartbeat:Connect(function(dt)
  elapsed = elapsed + dt
  part.Position = Vector3.new(0, 4 + math.sin(elapsed * 2) * 2, 0)
end)`,
  },

  // ── GAMEPLAY GUIDES ───────────────────────────────────────────────
  {
    id: 'npcs-damage',
    category: 'Gameplay',
    title: 'NPCs, WalkSpeed & Damage',
    summary: 'Move NPC dummies, customize walkspeed, and apply fair touch damage.',
    readTime: '4 min',
    content: [
      'Every NPC dummy contains a Humanoid object. Adjust humanoid.WalkSpeed from scripts to make slow zombies, guards, or fast chasers.',
      'Call humanoid:MoveTo(target) to walk an NPC toward a Vector3 position, and target:TakeDamage(amount) with a debounce cooldown when touching players.',
    ],
    api: [
      { signature: 'humanoid.WalkSpeed', description: 'Number controlling how fast the NPC or player walks (default 16).' },
      { signature: 'humanoid:MoveTo(target)', description: 'Directs the NPC rig to walk toward a Vector3 position.' },
      { signature: 'humanoid:TakeDamage(amount)', description: 'Reduces health by the given amount.' },
    ],
    codeTitle: 'npc_patrol_damage.lua',
    code: `local npc = script.Parent
local humanoid = npc:FindFirstChildOfClass("Humanoid")
local debounce = false

if humanoid then
  humanoid.WalkSpeed = 8
  humanoid:MoveTo(Vector3.new(10, 0, 10))
end

npc.Touched:Connect(function(hit)
  if debounce then return end
  local target = hit.Parent and hit.Parent:FindFirstChildOfClass("Humanoid")
  if target and target ~= humanoid then
    debounce = true
    target:TakeDamage(15)
    task.wait(1)
    debounce = false
  end
end)`,
    tip: 'Always add a debounce flag on Touched damage listeners so a single bump does not drain health instantly.',
  },
  {
    id: 'ui-menus',
    category: 'Gameplay',
    title: 'Interactive UI & Menus',
    summary: 'Wire StarterGui buttons to open, close, and customize menus in-game.',
    readTime: '3 min',
    content: [
      'UI screens live under game.StarterGui. Reference elements by chaining their names down the Explorer hierarchy.',
      'Connect a TextButton’s MouseButton1Click event to toggle Frame.Visible when players click it.',
    ],
    codeTitle: 'close_menu.lua',
    code: `local frame = game.StarterGui.ScreenGui.Frame
local playBtn = game.StarterGui.ScreenGui.Frame.TextButton

playBtn.MouseButton1Click:Connect(function()
  frame.Visible = false
  print("Start menu hidden!")
end)`,
    tip: 'Keep UI button names clear in the Explorer (like PlayButton or CloseButton) so scripts stay easy to read.',
  },
]

const CATEGORIES: DocSection['category'][] = [
  'Getting Started',
  'Language Guide',
  'Engine API',
  'Gameplay',
]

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
  border: none;
  box-shadow: 4px 4px 0 #000000;
}
.nov-rui-btn {
  background: #1c1c1c;
  color: #ffffff;
  border: none;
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
  border: none;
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
    <svg viewBox="0 0 11 11" className={className} shapeRendering="crispEdges" aria-hidden="true">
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
        d.category.toLowerCase().includes(q) ||
        d.api?.some(
          (a) =>
            a.signature.toLowerCase().includes(q) || a.description.toLowerCase().includes(q),
        ),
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

      {/* Top Nav Bar */}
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
            onClick={() => openDoc('instances-hierarchy')}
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

      {/* HOME / LANDING VIEW */}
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
                <span>{DOCS.length} guides ready</span>
                <span>100%</span>
              </div>
              <div className="h-3.5 bg-[#141414] p-0.5 shadow-[3px_3px_0_#000]">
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
              <div className="h-7 px-2.5 bg-[#1c1c1c] text-[10px] text-white/45 flex items-center">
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
                onClick={() => openDoc('instances-hierarchy')}
                className="nov-rui-btn h-10 px-5 rounded-[4px] nov-rui-font text-xs font-bold cursor-pointer"
              >
                Engine API
              </button>
            </div>
            <PixelSparkle className="size-7 self-start ml-8 -mt-1" />
          </div>
        </main>
      ) : (
        /* DOCS READER VIEW */
        <div className="flex-1 flex min-h-0 overflow-hidden px-4 md:px-8 pb-6 gap-6 max-w-[1400px] w-full mx-auto">
          {/* Left Sidebar */}
          <aside className="hidden md:flex w-64 flex-col gap-4 shrink-0 overflow-y-auto no-scrollbar pt-2 pb-6">
            <div className="relative">
              <Search className="size-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search docs & API..."
                className="w-full h-9 pl-8 pr-3 bg-[#141414] border-none shadow-[3px_3px_0_#000] text-xs text-white placeholder:text-white/45 outline-none transition-colors focus:bg-[#1c1c1c]"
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

              {filteredDocs.length === 0 && (
                <span className="text-xs text-white/40 px-1">No docs match "{search}".</span>
              )}
            </nav>
          </aside>

          {/* Main Reading Article */}
          <main className="flex-1 min-w-0 overflow-y-auto no-scrollbar pt-2 pr-1">
            <article className="max-w-3xl flex flex-col gap-6 pb-10">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-[10px] font-bold nov-rui-font">
                  <span className="px-2 py-0.5 bg-[#1c1c1c] text-white/80">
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

              {/* Function / API Reference List */}
              {activeDoc.api && activeDoc.api.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="nov-rui-font text-[11px] font-bold text-white/70 uppercase tracking-wider">
                    Reference
                  </span>
                  <div className="flex flex-col gap-2">
                    {activeDoc.api.map((entry) => (
                      <div
                        key={entry.signature}
                        className="nov-rui-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                      >
                        <code className="text-xs font-mono font-bold text-[#02b070] shrink-0">
                          {entry.signature}
                        </code>
                        <span className="text-xs text-white/65 sm:text-right">
                          {entry.description}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeDoc.code && (
                <div className="nov-rui-card overflow-hidden">
                  <div className="px-4 py-2 bg-[#1c1c1c] flex items-center justify-between">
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
