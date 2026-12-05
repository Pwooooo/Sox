import * as THREE from 'three'
import { PartMaterial } from '../core/Instance'

const textureCache = new Map<string, THREE.CanvasTexture>()

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

function getOrCreateTexture(key: string, draw: (ctx: CanvasRenderingContext2D, size: number) => void, repeat = 1): THREE.CanvasTexture {
  const cacheKey = `${key}_${repeat}`
  const existing = textureCache.get(cacheKey)
  if (existing) return existing

  const size = 256
  const [canvas, ctx] = makeCanvas(size)
  draw(ctx, size)

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  textureCache.set(cacheKey, tex)
  return tex
}

function getStudBumpTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('stud_bump', (ctx, size) => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    const step = size / 4
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        const cx = x * step + step / 2
        const cy = y * step + step / 2
        const grad = ctx.createRadialGradient(cx, cy, step * 0.1, cx, cy, step * 0.34)
        grad.addColorStop(0, '#e5e5e5')
        grad.addColorStop(0.75, '#cccccc')
        grad.addColorStop(1, '#808080')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cx, cy, step * 0.34, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }, 2)
}

function getNoiseBumpTexture(kind: 'grass' | 'concrete' | 'wood' | 'marble' | 'metal'): THREE.CanvasTexture {
  return getOrCreateTexture(`bump_${kind}`, (ctx, size) => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)

    if (kind === 'wood') {
      for (let y = 0; y < size; y += 2) {
        const v = 110 + Math.sin(y * 0.12) * 28 + (Math.random() - 0.5) * 18
        ctx.fillStyle = `rgb(${v},${v},${v})`
        ctx.fillRect(0, y, size, 2)
      }
      return
    }

    if (kind === 'metal') {
      for (let y = 0; y < size; y++) {
        const v = 120 + (Math.random() - 0.5) * 24
        ctx.fillStyle = `rgb(${v},${v},${v})`
        ctx.fillRect(0, y, size, 1)
      }
      return
    }

    if (kind === 'marble') {
      ctx.strokeStyle = 'rgba(220,220,220,0.35)'
      ctx.lineWidth = 2
      for (let i = 0; i < 14; i++) {
        ctx.beginPath()
        let x = Math.random() * size
        let y = 0
        ctx.moveTo(x, y)
        while (y < size) {
          y += 16
          x += (Math.random() - 0.5) * 28
          ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
      return
    }

    // Grass / Concrete speckled grain
    const count = kind === 'grass' ? 2600 : 1800
    for (let i = 0; i < count; i++) {
      const v = kind === 'grass' ? 95 + Math.random() * 85 : 105 + Math.random() * 65
      ctx.fillStyle = `rgb(${v},${v},${v})`
      ctx.fillRect(Math.random() * size, Math.random() * size, kind === 'grass' ? 2 : 3, kind === 'grass' ? 5 : 3)
    }
  }, 2)
}

function getGrassColorTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('albedo_grass', (ctx, size) => {
    ctx.fillStyle = '#c8e6c9'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 3200; i++) {
      const shade = 175 + Math.floor(Math.random() * 55)
      const g = Math.min(255, shade + 24)
      ctx.fillStyle = `rgb(${shade - 15},${g},${shade - 20})`
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 5)
    }
  }, 16)
}

export function applyPartMaterial(
  mat: THREE.MeshStandardMaterial,
  materialType: PartMaterial,
  colorHex: string,
  transparency: number,
): void {
  const color = new THREE.Color(colorHex || '#a3a2a5')
  const opacity = Math.max(0, Math.min(1, 1 - transparency))
  const transparent = opacity < 0.999 || materialType === 'Glass'

  mat.color.copy(color)
  mat.emissive.setHex(0x000000)
  mat.emissiveIntensity = 0
  mat.map = null
  mat.bumpMap = null
  mat.bumpScale = 0
  mat.transparent = transparent
  mat.opacity = opacity

  switch (materialType) {
    case 'Neon':
      mat.emissive.copy(color)
      mat.emissiveIntensity = 0.72
      mat.roughness = 0.2
      mat.metalness = 0.05
      break
    case 'Metal':
      mat.roughness = 0.24
      mat.metalness = 0.88
      mat.bumpMap = getNoiseBumpTexture('metal')
      mat.bumpScale = 0.03
      break
    case 'Glass':
      mat.roughness = 0.06
      mat.metalness = 0.15
      mat.transparent = true
      mat.opacity = Math.min(opacity, 0.42)
      break
    case 'SmoothPlastic':
      mat.roughness = 0.18
      mat.metalness = 0.04
      break
    case 'Marble':
      mat.roughness = 0.25
      mat.metalness = 0.06
      mat.bumpMap = getNoiseBumpTexture('marble')
      mat.bumpScale = 0.03
      break
    case 'Concrete':
      mat.roughness = 0.92
      mat.metalness = 0.0
      mat.bumpMap = getNoiseBumpTexture('concrete')
      mat.bumpScale = 0.08
      break
    case 'Wood':
      mat.roughness = 0.78
      mat.metalness = 0.0
      mat.bumpMap = getNoiseBumpTexture('wood')
      mat.bumpScale = 0.06
      break
    case 'Grass':
      mat.roughness = 0.94
      mat.metalness = 0.0
      mat.map = getGrassColorTexture()
      mat.bumpMap = getNoiseBumpTexture('grass')
      mat.bumpScale = 0.12
      break
    case 'Plastic':
    default:
      mat.roughness = 0.45
      mat.metalness = 0.05
      mat.bumpMap = getStudBumpTexture()
      mat.bumpScale = 0.045
      break
  }

  mat.needsUpdate = true
}
