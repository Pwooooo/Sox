import { useState, useEffect } from 'react'
import type { NvloInstanceData } from '@engine/index'

interface UiCanvasOverlayProps {
  starterGuiChildren: NvloInstanceData[]
  selectedId: string
  isEditMode: boolean
  isPlaying: boolean
  onSelect: (id: string) => void
  onUpdateLayout: (id: string, updates: Record<string, number>) => void
  onGuiClick?: (id: string) => void
  onGuiHover?: (id: string, entered: boolean) => void
  onTextBoxFocusLost?: (id: string, enterPressed: boolean) => void
}

function hexToRgba(hex: string, transparency: number): string {
  const clean = hex.replace('#', '')
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean
  const r = parseInt(full.slice(0, 2), 16)
  const g = parseInt(full.slice(2, 4), 16)
  const b = parseInt(full.slice(4, 6), 16)
  const alpha = Math.max(0, Math.min(1, 1 - transparency))
  return `rgba(${Number.isNaN(r) ? 255 : r}, ${Number.isNaN(g) ? 255 : g}, ${Number.isNaN(b) ? 255 : b}, ${alpha})`
}

function resolveFontFamily(family: string): string {
  switch (family) {
    case 'Serif':
      return 'Georgia, Cambria, "Times New Roman", serif'
    case 'Mono':
      return 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    case 'Display':
      return '"Trebuchet MS", "Arial Black", sans-serif'
    default:
      return 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  }
}

function resolveFontWeight(weight: string): number {
  switch (weight) {
    case 'Medium':
      return 500
    case 'SemiBold':
      return 600
    case 'Bold':
      return 700
    default:
      return 400
  }
}

function resolveAlignX(align: string): 'flex-start' | 'center' | 'flex-end' {
  if (align === 'Left') return 'flex-start'
  if (align === 'Right') return 'flex-end'
  return 'center'
}

function resolveAlignY(align: string): 'flex-start' | 'center' | 'flex-end' {
  if (align === 'Top') return 'flex-start'
  if (align === 'Bottom') return 'flex-end'
  return 'center'
}

export function UiCanvasOverlay({
  starterGuiChildren,
  selectedId,
  isEditMode,
  isPlaying,
  onSelect,
  onUpdateLayout,
  onGuiClick,
  onGuiHover,
  onTextBoxFocusLost,
}: UiCanvasOverlayProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [, setTextTick] = useState(0)
  const [dragState, setDragState] = useState<{
    id: string
    mode: 'move' | 'resize'
    startX: number
    startY: number
    origX: number
    origY: number
    origW: number
    origH: number
  } | null>(null)

  useEffect(() => {
    if (!dragState) return
    const onMove = (e: PointerEvent) => {
      const dx = Math.round(e.clientX - dragState.startX)
      const dy = Math.round(e.clientY - dragState.startY)
      if (dragState.mode === 'move') {
        onUpdateLayout(dragState.id, {
          PositionX: dragState.origX + dx,
          PositionY: dragState.origY + dy,
        })
      } else {
        onUpdateLayout(dragState.id, {
          Width: Math.max(16, dragState.origW + dx),
          Height: Math.max(16, dragState.origH + dy),
        })
      }
    }
    const onUp = () => setDragState(null)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [dragState, onUpdateLayout])

  const isUiElement = (cls: string) =>
    cls === 'Frame' ||
    cls === 'TextLabel' ||
    cls === 'TextButton' ||
    cls === 'ImageLabel' ||
    cls === 'ImageButton' ||
    cls === 'TextBox' ||
    cls === 'ScrollingFrame'

  const renderUiNode = (el: NvloInstanceData, inFlowLayout = false) => {
    const p = el.properties || {}
    if (p.Visible === false) return null

    const x = Number(p.PositionX ?? 120)
    const y = Number(p.PositionY ?? 120)
    const scaleX = Number(p.ScaleX ?? 0)
    const scaleY = Number(p.ScaleY ?? 0)
    const w = Number(p.Width ?? 200)
    const h = Number(p.Height ?? 120)
    const scaleW = Number(p.ScaleW ?? 0)
    const scaleH = Number(p.ScaleH ?? 0)
    const anchorX = Number(p.AnchorPointX ?? 0)
    const anchorY = Number(p.AnchorPointY ?? 0)
    const rotation = Number(p.Rotation ?? 0)
    const zIndex = Number(p.ZIndex ?? 1)

    const bgColor = String(p.BackgroundColor ?? '#ffffff')
    const bgTrans = Number(p.BackgroundTransparency ?? 0)
    const radius = Number(p.CornerRadius ?? 0)
    const borderWidth = Math.max(0, Number(p.BorderWidth ?? 0))
    const borderColor = String(p.BorderColor ?? '#000000')
    const borderTrans = Number(p.BorderTransparency ?? 0)
    const gradientColor = String(p.GradientColor ?? '').trim()
    const gradientAngle = Number(p.GradientAngle ?? 90)
    const backdropBlur = Math.max(0, Number(p.BackdropBlur ?? 0))
    const dropShadow = Boolean(p.DropShadow)

    const text = String(p.Text ?? '')
    const placeholderText = String(p.PlaceholderText ?? 'TextBox')
    const textColor = String(p.TextColor ?? '#0a0a0a')
    const fontSize = Number(p.FontSize ?? 14)
    const fontFamily = resolveFontFamily(String(p.FontFamily ?? 'Sans'))
    const fontWeight = resolveFontWeight(String(p.FontWeight ?? 'Normal'))
    const textAlignX = String(p.TextAlignX ?? 'Center')
    const textAlignY = String(p.TextAlignY ?? 'Center')
    const textWrapped = Boolean(p.TextWrapped)
    const textTrans = Number(p.TextTransparency ?? 0)
    const textStrokeWidth = Math.max(0, Number(p.TextStrokeWidth ?? 0))
    const textStrokeColor = String(p.TextStrokeColor ?? '#000000')

    const imgUrl = String(p.ImageUrl ?? '')
    const imgScaleType = String(p.ImageScaleType ?? 'Fit')
    const imgTrans = Number(p.ImageTransparency ?? 0)

    const hoverBg = String(p.HoverBackgroundColor ?? '').trim()
    const hoverScale = Number(p.HoverScale ?? 1)
    const isHovered = isPlaying && hoveredId === el.id
    const isButton = el.className === 'TextButton' || el.className === 'ImageButton'

    const layoutDir = String(p.LayoutDirection ?? 'None')
    const layoutGap = Math.max(0, Number(p.LayoutGap ?? 6))
    const padding = Math.max(0, Number(p.Padding ?? 0))
    const hasFlowLayout = (el.className === 'Frame' || el.className === 'ScrollingFrame') && layoutDir !== 'None'

    const isSelected = isEditMode && selectedId === el.id
    const nestedUi = (el.children || [])
      .filter((c) => isUiElement(c.className))
      .sort((a, b) => Number(a.properties?.ZIndex ?? 1) - Number(b.properties?.ZIndex ?? 1))

    const activeBgHex = isHovered && hoverBg ? hoverBg : bgColor
    const bgRgba = hexToRgba(activeBgHex, bgTrans)
    const backgroundStyle =
      gradientColor !== ''
        ? { backgroundImage: `linear-gradient(${gradientAngle}deg, ${bgRgba}, ${hexToRgba(gradientColor, bgTrans)})` }
        : { backgroundColor: bgRgba }

    const widthCss = scaleW !== 0 ? `calc(${scaleW * 100}% + ${w}px)` : w
    const heightCss = scaleH !== 0 ? `calc(${scaleH * 100}% + ${h}px)` : h
    const leftCss = scaleX !== 0 ? `calc(${scaleX * 100}% + ${x}px)` : x
    const topCss = scaleY !== 0 ? `calc(${scaleY * 100}% + ${y}px)` : y

    const activeScale = isHovered && isButton && hoverScale !== 1 ? hoverScale : 1
    const transformParts: string[] = []
    if (!inFlowLayout && (anchorX !== 0 || anchorY !== 0)) {
      transformParts.push(`translate(${-anchorX * 100}%, ${-anchorY * 100}%)`)
    }
    if (rotation !== 0) transformParts.push(`rotate(${rotation}deg)`)
    if (activeScale !== 1) transformParts.push(`scale(${activeScale})`)

    const imgObjectClass =
      imgScaleType === 'Fill' ? 'object-cover' : imgScaleType === 'Stretch' ? 'object-fill' : 'object-contain'

    const isTextLike = el.className === 'TextLabel' || el.className === 'TextButton'

    return (
      <div
        key={el.id}
        onClick={(e) => {
          if (!isPlaying) return
          if (isButton) {
            e.stopPropagation()
            onGuiClick?.(el.id)
          }
        }}
        onMouseEnter={() => {
          if (!isPlaying) return
          setHoveredId(el.id)
          onGuiHover?.(el.id, true)
        }}
        onMouseLeave={() => {
          if (!isPlaying) return
          setHoveredId((prev) => (prev === el.id ? null : prev))
          onGuiHover?.(el.id, false)
        }}
        onPointerDown={(e) => {
          if (!isEditMode) return
          e.stopPropagation()
          onSelect(el.id)
          setDragState({
            id: el.id,
            mode: 'move',
            startX: e.clientX,
            startY: e.clientY,
            origX: x,
            origY: y,
            origW: w,
            origH: h,
          })
        }}
        style={{
          ...(inFlowLayout ? { position: 'relative' as const, flexShrink: 0 } : { position: 'absolute' as const, left: leftCss, top: topCss }),
          width: widthCss,
          height: heightCss,
          zIndex,
          borderRadius: radius,
          border: borderWidth > 0 ? `${borderWidth}px solid ${hexToRgba(borderColor, borderTrans)}` : undefined,
          backdropFilter: backdropBlur > 0 ? `blur(${backdropBlur}px)` : undefined,
          boxShadow: dropShadow ? '0 10px 28px rgba(0, 0, 0, 0.42)' : undefined,
          transform: transformParts.length > 0 ? transformParts.join(' ') : undefined,
          padding: padding > 0 ? padding : undefined,
          gap: hasFlowLayout ? layoutGap : undefined,
          justifyContent: hasFlowLayout ? 'flex-start' : isTextLike ? resolveAlignX(textAlignX) : 'center',
          alignItems: hasFlowLayout ? 'flex-start' : isTextLike ? resolveAlignY(textAlignY) : 'center',
          ...backgroundStyle,
        }}
        className={`flex select-none transition-transform duration-100 ${
          hasFlowLayout ? (layoutDir === 'Horizontal' ? 'flex-row flex-wrap' : 'flex-col') : ''
        } ${el.className === 'ScrollingFrame' ? 'overflow-y-auto overflow-x-hidden' : ''} ${
          isEditMode
            ? 'pointer-events-auto cursor-move'
            : isPlaying && (isButton || el.className === 'TextBox' || el.className === 'ScrollingFrame')
              ? `pointer-events-auto ${isButton ? 'cursor-pointer active:scale-95' : el.className === 'TextBox' ? 'cursor-text' : ''}`
              : 'pointer-events-none'
        } ${isSelected ? 'ring-1 ring-[#38bdf8] shadow-[0_0_0_1px_rgba(0,0,0,0.45)]' : ''}`}
      >
        {isTextLike && (
          <span
            style={{
              color: hexToRgba(textColor, textTrans),
              fontSize,
              fontFamily,
              fontWeight,
              textAlign: textAlignX.toLowerCase() as 'left' | 'center' | 'right',
              WebkitTextStroke: textStrokeWidth > 0 ? `${textStrokeWidth}px ${textStrokeColor}` : undefined,
            }}
            className={`px-2 pointer-events-none w-full ${textWrapped ? 'whitespace-normal break-words' : 'truncate'}`}
          >
            {text}
          </span>
        )}

        {el.className === 'TextBox' &&
          (isPlaying ? (
            <input
              type="text"
              value={text}
              placeholder={placeholderText}
              onChange={(e) => {
                el.properties.Text = e.target.value
                setTextTick((t) => t + 1)
              }}
              onBlur={() => onTextBoxFocusLost?.(el.id, false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onTextBoxFocusLost?.(el.id, true)
                  ;(e.target as HTMLInputElement).blur()
                }
              }}
              onClick={(e) => e.stopPropagation()}
              style={{
                color: hexToRgba(textColor, textTrans),
                fontSize,
                fontFamily,
                fontWeight,
                textAlign: textAlignX.toLowerCase() as 'left' | 'center' | 'right',
              }}
              className="w-full h-full px-2 bg-transparent border-none outline-none"
            />
          ) : (
            <span
              style={{
                color: hexToRgba(textColor, textTrans),
                fontSize,
                fontFamily,
                fontWeight,
                opacity: text ? 1 : 0.45,
                textAlign: textAlignX.toLowerCase() as 'left' | 'center' | 'right',
              }}
              className="px-2 truncate pointer-events-none w-full"
            >
              {text || placeholderText}
            </span>
          ))}

        {(el.className === 'ImageLabel' || el.className === 'ImageButton') && imgUrl.trim() !== '' && (
          <img
            src={imgUrl}
            alt={el.name}
            draggable={false}
            style={{ opacity: Math.max(0, Math.min(1, 1 - imgTrans)), borderRadius: radius }}
            className={`w-full h-full ${imgObjectClass} pointer-events-none`}
          />
        )}

        {nestedUi.map((child) => renderUiNode(child, hasFlowLayout))}

        {isSelected && (
          <div
            onPointerDown={(e) => {
              e.stopPropagation()
              setDragState({
                id: el.id,
                mode: 'resize',
                startX: e.clientX,
                startY: e.clientY,
                origX: x,
                origY: y,
                origW: w,
                origH: h,
              })
            }}
            className="absolute -bottom-1 -right-1 size-2.5 bg-white border border-black/70 cursor-nwse-resize"
            title="Resize"
          />
        )}
      </div>
    )
  }

  // Render enabled ScreenGuis sorted by DisplayOrder, plus any direct UI elements in StarterGui
  const screenGuis = starterGuiChildren
    .filter((n) => n.className === 'ScreenGui' && n.properties?.Enabled !== false)
    .sort((a, b) => Number(a.properties?.DisplayOrder ?? 0) - Number(b.properties?.DisplayOrder ?? 0))

  const directElements = starterGuiChildren
    .filter((n) => isUiElement(n.className))
    .sort((a, b) => Number(a.properties?.ZIndex ?? 1) - Number(b.properties?.ZIndex ?? 1))

  if (screenGuis.length === 0 && directElements.length === 0) return null

  return (
    <div className="absolute inset-0 z-20 overflow-hidden pointer-events-none">
      {screenGuis.map((sg) => {
        const children = (sg.children || [])
          .filter((c) => isUiElement(c.className))
          .sort((a, b) => Number(a.properties?.ZIndex ?? 1) - Number(b.properties?.ZIndex ?? 1))
        return (
          <div
            key={sg.id}
            style={{ zIndex: Number(sg.properties?.DisplayOrder ?? 0) }}
            className="absolute inset-0 pointer-events-none"
          >
            {children.map((el) => renderUiNode(el))}
          </div>
        )
      })}
      {directElements.map((el) => renderUiNode(el))}
    </div>
  )
}
