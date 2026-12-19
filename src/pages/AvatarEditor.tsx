import { useState, useRef, useEffect, useCallback } from 'react'
import { Sparkles, Check, Save, RotateCw, X, Plus } from 'lucide-react'
import { ITEMS, Item } from '@/data/items'
import { IsometricMannequin } from '@/components/IsometricMannequin'
import { PlayerModel3D, loadSavedBodyColors, saveBodyColors } from '@/components/PlayerModel3D'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import {
  loadCreatedClothing,
  loadEquippedClothingIds,
  saveEquippedClothingIds,
  resolveEquippedClothing,
  CLOTHING_UPDATED_EVENT,
  CreatedClothingItem,
  EquippedClothingIds,
} from '@/data/clothingStore'

type BodyPart = 'all' | 'head' | 'torso' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg'
type CategoryTab = 'Hats' | 'Hairs' | 'Faces' | 'Clothings' | 'Accessorys' | 'Body'

interface BodyColors {
  head: string
  torso: string
  leftArm: string
  rightArm: string
  leftLeg: string
  rightLeg: string
}

// Quick skin tone dots under the hue bar matching Image 3
const PRESET_SKIN_TONES = [
  '#2a1b18',
  '#3f271d',
  '#593826',
  '#784c33',
  '#996242',
  '#b87a52',
  '#d19366',
  '#e2aa80',
  '#ebbfa0',
  '#f2d2b8',
  '#f7e1cf',
  '#faeee2',
  '#ffffff',
]

// HSV Color utilities
function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  s = s / 100
  v = v / 100
  const i = Math.floor((h / 60) % 6)
  const f = h / 60 - i
  const p = v * (1 - s)
  const q = v * (1 - f * s)
  const t = v * (1 - (1 - f) * s)
  let r = 0, g = 0, b = 0
  switch (i) {
    case 0: r = v; g = t; b = p; break
    case 1: r = q; g = v; b = p; break
    case 2: r = p; g = v; b = t; break
    case 3: r = p; g = q; b = v; break
    case 4: r = t; g = p; b = v; break
    case 5: r = v; g = p; b = q; break
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)]
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase()
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return null
  const num = parseInt(clean, 16)
  if (isNaN(num)) return null
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const diff = max - min
  let h = 0
  if (diff !== 0) {
    if (max === r) h = ((g - b) / diff) % 6
    else if (max === g) h = (b - r) / diff + 2
    else h = (r - g) / diff + 4
    h = Math.round(h * 60)
    if (h < 0) h += 360
  }
  const s = max === 0 ? 0 : (diff / max) * 100
  const v = max * 100
  return [h, Math.round(s), Math.round(v)]
}

export function AvatarEditor() {
  const { user, profile } = useAuth()
  const currentUsername =
    profile?.username || (user?.user_metadata?.username as string) || 'Player'
  const [bodyColors, setBodyColors] = useState<BodyColors>(() => (
    loadSavedBodyColors() ?? {
      head: '#eab308',
      torso: '#3b82f6',
      leftArm: '#eab308',
      rightArm: '#eab308',
      leftLeg: '#18181b',
      rightLeg: '#18181b',
    }
  ))

  const [selectedPart, setSelectedPart] = useState<BodyPart>('torso')
  const [activeTab, setActiveTab] = useState<CategoryTab>('Hats')
  const [equippedIds, setEquippedIds] = useState<number[]>([])
  const [createdClothing, setCreatedClothing] = useState<CreatedClothingItem[]>(() =>
    loadCreatedClothing()
  )
  const [equippedClothingIds, setEquippedClothingIds] = useState<EquippedClothingIds>(() =>
    loadEquippedClothingIds()
  )
  const [savedNotification, setSavedNotification] = useState(false)

  useEffect(() => {
    const sync = () => setCreatedClothing(loadCreatedClothing())
    window.addEventListener(CLOTHING_UPDATED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CLOTHING_UPDATED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const [redrawKey, setRedrawKey] = useState(0)
  const [isSpinning, setIsSpinning] = useState(false)

  // Color picker HSV state
  const [hue, setHue] = useState(0)
  const [saturation, setSaturation] = useState(0)
  const [value, setValue] = useState(100)
  const [hexInput, setHexInput] = useState('#FFFFFF')

  const spectrumRef = useRef<HTMLDivElement>(null)
  const isDraggingRef = useRef(false)

  // Sync color changes to body part
  const applyColor = useCallback((h: number, s: number, v: number) => {
    const [r, g, b] = hsvToRgb(h, s, v)
    const hex = rgbToHex(r, g, b)
    setHexInput(hex)

    setBodyColors((prev) => {
      if (selectedPart === 'all') {
        return {
          head: hex,
          torso: hex,
          leftArm: hex,
          rightArm: hex,
          leftLeg: hex,
          rightLeg: hex,
        }
      }
      return {
        ...prev,
        [selectedPart]: hex,
      }
    })
  }, [selectedPart])

  // When selected part changes, sync HSV to that part's current color
  useEffect(() => {
    const currentColor = selectedPart === 'all' ? bodyColors.head : bodyColors[selectedPart as keyof BodyColors]
    const rgb = hexToRgb(currentColor)
    if (rgb) {
      const [h, s, v] = rgbToHsv(...rgb)
      setHue(h)
      setSaturation(s)
      setValue(v)
      setHexInput(currentColor.toUpperCase())
    }
  }, [selectedPart, bodyColors])

  // 2D Saturation / Value picker handler
  const handleSpectrumMove = useCallback((e: MouseEvent | React.MouseEvent) => {
    if (!spectrumRef.current) return
    const rect = spectrumRef.current.getBoundingClientRect()
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left))
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top))
    const s = Math.round((x / rect.width) * 100)
    const v = Math.round((1 - y / rect.height) * 100)
    setSaturation(s)
    setValue(v)
    applyColor(hue, s, v)
  }, [hue, applyColor])

  const handleSpectrumDown = (e: React.MouseEvent) => {
    isDraggingRef.current = true
    handleSpectrumMove(e)

    const onMouseMove = (ev: MouseEvent) => {
      if (isDraggingRef.current) {
        handleSpectrumMove(ev)
      }
    }
    const onMouseUp = () => {
      isDraggingRef.current = false
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
  }

  // Hex input change
  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value
    if (!val.startsWith('#')) val = '#' + val
    setHexInput(val)
    if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
      const rgb = hexToRgb(val)
      if (rgb) {
        const [h, s, v] = rgbToHsv(...rgb)
        setHue(h)
        setSaturation(s)
        setValue(v)
        setBodyColors((prev) => ({
          ...prev,
          ...(selectedPart === 'all'
            ? { head: val, torso: val, leftArm: val, rightArm: val, leftLeg: val, rightLeg: val }
            : { [selectedPart]: val }),
        }))
      }
    }
  }

  // Quick preset click
  const handlePresetClick = (hex: string) => {
    setHexInput(hex.toUpperCase())
    const rgb = hexToRgb(hex)
    if (rgb) {
      const [h, s, v] = rgbToHsv(...rgb)
      setHue(h)
      setSaturation(s)
      setValue(v)
      setBodyColors((prev) => ({
        ...prev,
        ...(selectedPart === 'all'
          ? { head: hex, torso: hex, leftArm: hex, rightArm: hex, leftLeg: hex, rightLeg: hex }
          : { [selectedPart]: hex }),
      }))
    }
  }

  const toggleEquip = (id: number) => {
    setEquippedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const toggleEquipClothing = (item: CreatedClothingItem) => {
    setEquippedClothingIds((prev) => {
      const key =
        item.type === 'Shirt' ? 'shirtId' : item.type === 'Pants' ? 'pantsId' : 'tshirtId'
      return {
        ...prev,
        [key]: prev[key] === item.id ? undefined : item.id,
      }
    })
  }

  const handleRedraw = () => {
    setIsSpinning(true)
    setRedrawKey((k) => k + 1)
    setTimeout(() => setIsSpinning(false), 600)
  }

  const handleSave = () => {
    saveBodyColors(bodyColors)
    saveEquippedClothingIds(equippedClothingIds)
    if (supabase && user) {
      void supabase.auth.updateUser({
        data: {
          avatar_colors: bodyColors,
          equipped_clothing: equippedClothingIds,
        },
      })
    }
    setSavedNotification(true)
    setTimeout(() => setSavedNotification(false), 2500)
  }

  // Filter items based on active tab
  const getFilteredItems = (): Item[] => {
    switch (activeTab) {
      case 'Hats':
        return ITEMS.filter((item) => item.type === 'hat')
      case 'Hairs':
        return ITEMS.filter((item) => item.type === 'hair')
      case 'Faces':
        return ITEMS.filter((item) => item.type === 'face')
      case 'Clothings':
        return ITEMS.filter((item) => item.type === 'clothing')
      case 'Accessorys':
        return ITEMS.filter((item) => item.type === 'accessory' || item.type === 'tool')
      default:
        return []
    }
  }

  const equippedItemsList = ITEMS.filter((item) => equippedIds.includes(item.id))
  const filteredItems = getFilteredItems()

  const getPartLabel = (part: BodyPart) => {
    switch (part) {
      case 'all': return 'All'
      case 'head': return 'Head'
      case 'torso': return 'Torso'
      case 'leftArm': return 'Left Arm'
      case 'rightArm': return 'Right Arm'
      case 'leftLeg': return 'Left Leg'
      case 'rightLeg': return 'Right Leg'
    }
  }

  return (
    <div className="p-4 md:p-6 lg:p-7 flex flex-col gap-6 max-w-[1500px]">
      {/* Title & Save Bar */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
            Avatar Editor
          </h1>
          <p className="text-xs md:text-sm text-white/50 mt-0.5">
            Customize your Novelo avatar appearance, skin tones, and equipped wardrobe items
          </p>
        </div>

        <button
          onClick={handleSave}
          className="h-9 px-4 rounded-[5px] bg-white text-black hover:bg-neutral-200 transition-all font-semibold text-xs flex items-center gap-1.5 cursor-pointer border-none shadow-md active:scale-95"
        >
          {savedNotification ? <Check className="size-4" /> : <Save className="size-4" />}
          <span>{savedNotification ? 'Outfit Saved!' : 'Save Outfit'}</span>
        </button>
      </div>

      {/* Main 2-Column Roblox Layout matching Screenshot 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* =========================================================================
            LEFT COLUMN: AVATAR DISPLAY (Screenshot 2: Preview, Currently Wearing, R6)
            ========================================================================= */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-5">
          {/* 1. Avatar Visual Display Card */}
          <div className="relative rounded-2xl bg-[#141414] border border-white/[0.06] p-3 flex flex-col items-center justify-center h-[440px] shadow-2xl overflow-hidden group">
            {/* Ambient Studio Lighting Backdrop */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(255,255,255,0.05)_0%,_transparent_75%)] pointer-events-none" />

            <PlayerModel3D
              key={redrawKey}
              mode="full"
              interactive
              bodyColors={bodyColors}
              clothing={resolveEquippedClothing(equippedClothingIds)}
              className="w-full h-full relative z-10"
            />
          </div>

          {/* 2. Outfit Cost readout matching Screenshot 2 */}
          <div className="flex items-center justify-between text-xs text-white/50 px-1">
            <span className="flex items-center gap-1.5">
              Outfit Cost:
              <span className="inline-flex items-center gap-1 text-white font-mono font-bold">
                <img src="/novelo-currency.png" alt="Currency" className="size-3.5 object-contain" />
                0
              </span>
              <span className="text-white/40">• 6 offsale</span>
            </span>
          </div>

          {/* 3. Currently Wearing Section matching Screenshot 2 */}
          <div className="p-4 rounded-xl bg-[#141414] border border-white/[0.04] flex flex-col gap-3 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white tracking-tight">Currently Wearing</h3>
                <p className="text-[11px] text-white/40">Click the red X to unequip items.</p>
              </div>

              {/* Redraw Avatar Button (Clean White) */}
              <button
                onClick={handleRedraw}
                title="Redraw Avatar"
                className="px-2.5 py-1 rounded-[5px] bg-white hover:bg-neutral-200 text-black font-semibold text-xs flex items-center gap-1 transition-all cursor-pointer border-none shadow-sm active:scale-95"
              >
                <RotateCw className={`size-3 ${isSpinning ? 'animate-spin' : ''}`} />
                <span>Redraw</span>
              </button>
            </div>

            {/* Equipped Items Horizontal Slot Strip matching Screenshot 2 */}
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pt-2.5 pb-2 px-1">
              {equippedItemsList.map((item) => (
                <div
                  key={item.id}
                  className="relative size-14 rounded-xl bg-[#151518] border border-white/10 flex flex-col items-center justify-center p-1 shrink-0 group/slot overflow-visible"
                >
                  <Sparkles className="size-5 text-white/50" />
                  <span className="text-[9px] font-bold text-white/70 truncate w-full text-center">
                    {item.name.slice(0, 7)}..
                  </span>

                  {/* Red X to unequip directly matching Screenshot 2 (No clipping) */}
                  <button
                    onClick={() => toggleEquip(item.id)}
                    title={`Unequip ${item.name}`}
                    className="absolute -top-1 -right-1 size-4 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center cursor-pointer border border-black/40 shadow-md transition-transform hover:scale-110 z-20"
                  >
                    <X className="size-2.5 stroke-[3]" />
                  </button>
                </div>
              ))}

              {/* Empty Add Slot */}
              <button
                onClick={() => setActiveTab('Hats')}
                title="Add more items"
                className="size-14 rounded-xl border border-dashed border-white/10 hover:border-white/30 flex items-center justify-center text-white/30 hover:text-white transition-all cursor-pointer bg-transparent shrink-0"
              >
                <Plus className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {/* =========================================================================
            RIGHT COLUMN: CATEGORY TABS + CONTENT (Body or Wardrobe Items Grid)
            ========================================================================= */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-4">
          {/* Top Category Tabs Row matching Screenshot 1 + "Body" Tab behind Accessories */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {(['Hats', 'Hairs', 'Faces', 'Clothings', 'Accessorys', 'Body'] as CategoryTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 h-8 rounded-[10px] text-xs font-semibold shrink-0 transition-all duration-150 cursor-pointer border-none outline-none select-none active:scale-[0.97] ${
                  activeTab === tab
                    ? 'bg-white/[0.08] text-white font-bold backdrop-blur-xs'
                    : 'bg-transparent text-white/50 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* TAB CONTENT: Either "Body" (Avatar Editor + Color Selector) OR Items Grid */}
          {activeTab === 'Body' ? (
            /* =======================================================================
               BODY TAB: 6-Part Humanoid Schematic + 2D HSV Color Spectrum (Image 3)
               ======================================================================= */
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left: The Humanoid Body Part Clicker */}
              <div className="xl:col-span-5 rounded-2xl bg-[#141414] border border-white/[0.04] p-6 flex flex-col items-center justify-center min-h-[460px] shadow-2xl relative select-none">
                {/* Top Control: All Toggle */}
                <div className="w-full flex items-center justify-between mb-4">
                  <span className="text-[11px] font-bold text-white/40 uppercase tracking-wider">Body Parts</span>
                  <button
                    onClick={() => setSelectedPart(selectedPart === 'all' ? 'torso' : 'all')}
                    className={`px-3 py-1 rounded-[8px] text-xs font-bold transition-all cursor-pointer border-none ${
                      selectedPart === 'all'
                        ? 'bg-white/[0.08] backdrop-blur-xs text-white border border-white/20 shadow-xs'
                        : 'bg-transparent text-white/50 hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    Color All
                  </button>
                </div>

                {/* Interactive Roblox Humanoid Structure (Black Selection Outlines, Not Too Round) */}
                <div className="flex flex-col items-center select-none py-2">
                  {/* Head */}
                  <button
                    onClick={() => setSelectedPart('head')}
                    title="Head"
                    className={`w-24 h-24 rounded-[14px] mb-2 transition-all cursor-pointer relative ${
                      selectedPart === 'head' || selectedPart === 'all'
                        ? 'border-[3px] border-black shadow-[0_0_0_1px_rgba(255,255,255,0.2)] scale-[1.02]'
                        : 'border border-black/20 hover:brightness-105'
                    }`}
                    style={{ backgroundColor: bodyColors.head }}
                  />

                  {/* Torso & Arms Row */}
                  <div className="flex items-start gap-2 mb-2">
                    {/* Left Arm */}
                    <button
                      onClick={() => setSelectedPart('leftArm')}
                      title="Left Arm"
                      className={`w-16 h-36 rounded-[14px] transition-all cursor-pointer ${
                        selectedPart === 'leftArm' || selectedPart === 'all'
                          ? 'border-[3px] border-black shadow-[0_0_0_1px_rgba(255,255,255,0.2)] scale-[1.02]'
                          : 'border border-black/20 hover:brightness-105'
                      }`}
                      style={{ backgroundColor: bodyColors.leftArm }}
                    />

                    {/* Torso */}
                    <button
                      onClick={() => setSelectedPart('torso')}
                      title="Torso"
                      className={`w-36 h-36 rounded-[14px] transition-all cursor-pointer relative ${
                        selectedPart === 'torso' || selectedPart === 'all'
                          ? 'border-[3px] border-black shadow-[0_0_0_1px_rgba(255,255,255,0.2)] scale-[1.02]'
                          : 'border border-black/20 hover:brightness-105'
                      }`}
                      style={{ backgroundColor: bodyColors.torso }}
                    />

                    {/* Right Arm */}
                    <button
                      onClick={() => setSelectedPart('rightArm')}
                      title="Right Arm"
                      className={`w-16 h-36 rounded-[14px] transition-all cursor-pointer ${
                        selectedPart === 'rightArm' || selectedPart === 'all'
                          ? 'border-[3px] border-black shadow-[0_0_0_1px_rgba(255,255,255,0.2)] scale-[1.02]'
                          : 'border border-black/20 hover:brightness-105'
                      }`}
                      style={{ backgroundColor: bodyColors.rightArm }}
                    />
                  </div>

                  {/* Legs Row */}
                  <div className="flex items-center gap-2">
                    {/* Left Leg */}
                    <button
                      onClick={() => setSelectedPart('leftLeg')}
                      title="Left Leg"
                      className={`w-17 h-38 rounded-[14px] transition-all cursor-pointer ${
                        selectedPart === 'leftLeg' || selectedPart === 'all'
                          ? 'border-[3px] border-black shadow-[0_0_0_1px_rgba(255,255,255,0.2)] scale-[1.02]'
                          : 'border border-black/20 hover:brightness-105'
                      }`}
                      style={{ backgroundColor: bodyColors.leftLeg }}
                    />

                    {/* Right Leg */}
                    <button
                      onClick={() => setSelectedPart('rightLeg')}
                      title="Right Leg"
                      className={`w-17 h-38 rounded-[14px] transition-all cursor-pointer ${
                        selectedPart === 'rightLeg' || selectedPart === 'all'
                          ? 'border-[3px] border-black shadow-[0_0_0_1px_rgba(255,255,255,0.2)] scale-[1.02]'
                          : 'border border-black/20 hover:brightness-105'
                      }`}
                      style={{ backgroundColor: bodyColors.rightLeg }}
                    />
                  </div>
                </div>

                {/* White Part Label matching Image 1 request */}
                <span className="text-sm font-bold text-white tracking-wide mt-3">
                  {getPartLabel(selectedPart)}
                </span>
              </div>

              {/* Right: Full 2D Color Picker matching Image 3 */}
              <div className="xl:col-span-7 p-6 rounded-2xl bg-[#141414] border border-white/[0.04] flex flex-col gap-4 shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">
                    Coloring: <span className="text-white font-extrabold">{getPartLabel(selectedPart)}</span>
                  </span>
                  <span className="text-xs text-white/40">Drag spectrum or pick from skin presets</span>
                </div>

                {/* 1. Large 2D Saturation / Value Gradient Canvas */}
                <div
                  ref={spectrumRef}
                  onMouseDown={handleSpectrumDown}
                  className="relative w-full h-64 rounded-2xl cursor-crosshair overflow-hidden shadow-inner select-none"
                  style={{
                    backgroundColor: `hsl(${hue}, 100%, 50%)`,
                  }}
                >
                  {/* White to Transparent (Horizontal Saturation) */}
                  <div
                    className="absolute inset-0"
                    style={{
                      background: 'linear-gradient(to right, #ffffff, transparent)',
                    }}
                  />
                  {/* Transparent to Black (Vertical Value / Brightness) */}
                  <div
                    className="absolute inset-0"
                    style={{
                      background: 'linear-gradient(to top, #000000, transparent)',
                    }}
                  />

                  {/* Draggable Circle Selector Point */}
                  <div
                    className="absolute size-4 rounded-full border-2 border-white shadow-[0_0_4px_rgba(0,0,0,0.8)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    style={{
                      left: `${saturation}%`,
                      top: `${100 - value}%`,
                      backgroundColor: hexInput,
                    }}
                  />
                </div>

                {/* 2. Rainbow Hue Slider */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs text-white/60">
                    <span className="font-semibold text-white/70">Hue</span>
                  </div>
                  <div className="relative flex items-center h-5 w-full px-1">
                    <input
                      type="range"
                      min="0"
                      max="360"
                      value={hue}
                      onChange={(e) => {
                        const h = Number(e.target.value)
                        setHue(h)
                        applyColor(h, saturation, value)
                      }}
                      className="hue-slider w-full h-2.5 rounded-full cursor-pointer outline-none"
                      style={{
                        background:
                          'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
                      }}
                    />
                  </div>
                </div>

                {/* 3. Skin Tone Swatches Row (With horizontal padding so ends are never cropped) */}
                <div className="flex items-center justify-between gap-1.5 px-3 py-2 overflow-x-auto no-scrollbar">
                  {PRESET_SKIN_TONES.map((color) => {
                    const isSelected = hexInput.toLowerCase() === color.toLowerCase()
                    return (
                      <button
                        key={color}
                        onClick={() => handlePresetClick(color)}
                        style={{ backgroundColor: color }}
                        className={`size-6 rounded-full cursor-pointer transition-all duration-150 border border-black/30 shrink-0 ${
                          isSelected
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0e0e10] scale-110 z-10'
                            : 'hover:scale-110 opacity-90 hover:opacity-100'
                        }`}
                      />
                    )
                  })}
                </div>

                {/* 4. Saturation & Brightness Readout */}
                <div className="flex items-center justify-between text-xs text-white/50 pt-0.5">
                  <span>Saturation {saturation}%</span>
                  <span>Brightness {value}%</span>
                </div>

                {/* 5. Hex Input Box */}
                <div className="flex items-center gap-3 pt-2 border-t border-white/[0.04]">
                  <span className="text-xs font-semibold text-white/70">Hex</span>
                  <div className="flex-1 flex items-center justify-between h-9 px-3.5 rounded-[10px] bg-[#141414] border border-white/10">
                    <input
                      type="text"
                      value={hexInput}
                      onChange={handleHexChange}
                      maxLength={7}
                      className="w-full bg-transparent text-xs font-mono font-bold text-white focus:outline-none tracking-wider uppercase"
                    />
                    <div
                      className="size-5 rounded-md border border-white/20 shrink-0 ml-2"
                      style={{ backgroundColor: hexInput }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* =======================================================================
               WARDROBE ITEMS GRID TAB matching Screenshot 2 (Hats, Hairs, Faces, etc.)
               ======================================================================= */
            <div className="p-6 rounded-2xl bg-[#141414] border border-white/[0.04] flex flex-col gap-4 shadow-xl">
              <div className="flex items-center justify-between pb-1 border-b border-white/[0.04]">
                <span className="text-xs font-bold text-white/60 uppercase tracking-wider">
                  {activeTab} (
                  {activeTab === 'Clothings'
                    ? filteredItems.length + createdClothing.length
                    : filteredItems.length}{' '}
                  items)
                </span>
                <span className="text-xs text-white/40">Click any item to equip or unequip</span>
              </div>

              {/* 5-Column Grid matching Screenshot 2 & Card Design */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
                {activeTab === 'Clothings' &&
                  createdClothing.map((cItem) => {
                    const isEquipped =
                      equippedClothingIds.shirtId === cItem.id ||
                      equippedClothingIds.pantsId === cItem.id ||
                      equippedClothingIds.tshirtId === cItem.id
                    const clothingSel =
                      cItem.type === 'Shirt'
                        ? { shirt: cItem.textureDataUrl }
                        : cItem.type === 'Pants'
                          ? { pants: cItem.textureDataUrl }
                          : { tshirt: cItem.textureDataUrl }
                    return (
                      <div
                        key={cItem.id}
                        onClick={() => toggleEquipClothing(cItem)}
                        className={`group rounded-[12px] p-2.5 flex flex-col gap-2 cursor-pointer transition-colors duration-150 relative select-none ${
                          isEquipped
                            ? 'bg-[#1c1c1c] ring-1 ring-white/20 shadow-lg'
                            : 'bg-[#141414] hover:bg-[#1c1c1c]'
                        }`}
                      >
                        {isEquipped && (
                          <div className="absolute top-2 right-2 size-5 rounded-full bg-white text-black flex items-center justify-center shadow-md z-20">
                            <Check className="size-3 stroke-[3]" />
                          </div>
                        )}

                        <div className="w-full h-32 rounded-xl overflow-hidden">
                          <PlayerModel3D
                            mode="full"
                            useSavedColors={false}
                            useSavedClothing={false}
                            autoRotate={false}
                            initialYaw={0.22}
                            clothing={clothingSel}
                            className="w-full h-full"
                          />
                        </div>

                        <div className="w-full flex flex-col gap-0.5 text-left">
                          <h4 className="text-xs md:text-[13px] font-bold text-white truncate leading-tight">
                            {cItem.name}
                          </h4>
                          <span className="text-[11px] text-white/50 truncate">
                            By{' '}
                            <span className="text-white/70 font-medium">
                              {!cItem.creator || cItem.creator === 'JadexDraft1337'
                                ? currentUsername
                                : cItem.creator}
                            </span>
                          </span>
                          <div className="flex items-center gap-1 mt-0.5 text-xs font-bold text-white">
                            {cItem.price === 0 ? (
                              <span className="text-[11px] font-bold text-white/80">Free</span>
                            ) : (
                              <>
                                <img
                                  src="/novelo-currency.png"
                                  alt="Currency"
                                  className="size-3 object-contain shrink-0"
                                />
                                <span>{cItem.price}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                {filteredItems.map((item) => {
                  const isEquipped = equippedIds.includes(item.id)
                  return (
                    <div
                      key={item.id}
                      onClick={() => toggleEquip(item.id)}
                      className={`group rounded-[12px] p-2.5 flex flex-col gap-2 cursor-pointer transition-colors duration-150 relative select-none ${
                        isEquipped
                          ? 'bg-[#1c1c1c] ring-1 ring-white/20 shadow-lg'
                          : 'bg-[#141414] hover:bg-[#1c1c1c]'
                      }`}
                    >
                      {/* Top Right Equipped Checkmark Circle */}
                      {isEquipped && (
                        <div className="absolute top-2 right-2 size-5 rounded-full bg-white text-black flex items-center justify-center shadow-md z-20">
                          <Check className="size-3 stroke-[3]" />
                        </div>
                      )}

                      {/* Mannequin Thumbnail matching user reference */}
                      <IsometricMannequin name={item.name} type={item.type} />

                      {/* Left-Aligned Card Details matching reference */}
                      <div className="w-full flex flex-col gap-0.5 text-left">
                        <h4 className="text-xs md:text-[13px] font-bold text-white truncate leading-tight group-hover:text-white">
                          {item.name}
                        </h4>
                        <span className="text-[11px] text-white/50 truncate">
                          By <span className="text-white/70 font-medium">{item.creator}</span>
                        </span>
                        <div className="flex items-center gap-1 mt-0.5 text-xs font-bold text-white">
                          {item.price === 0 ? (
                            <span className="text-[11px] font-bold text-white/80">Free</span>
                          ) : (
                            <>
                              <img
                                src="/novelo-currency.png"
                                alt="Currency"
                                className="size-3 object-contain shrink-0"
                              />
                              <span>{item.price}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}