import { useEffect, useRef } from 'react'

// 4x4 ordered Bayer matrix normalized 0..1
const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
]

// Subtle dark-monochrome / cool-slate ramp matching #0a0a0a and maskot-2.png
const PALETTE: [number, number, number][] = [
  [10, 10, 10], // #0a0a0a
  [18, 18, 22], // deep charcoal
  [28, 27, 34], // muted slate
  [42, 40, 50], // soft retro gray-violet
  [62, 59, 72], // highlight dither pixel
]

export function RetroDitherBg() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const pixelSize = 6
    let raf = 0
    let start = performance.now()
    let imgW = 0
    let imgH = 0
    let imgData: ImageData | null = null

    const resize = () => {
      const parent = canvas.parentElement
      const w = parent ? parent.clientWidth : window.innerWidth
      const h = parent ? parent.clientHeight : window.innerHeight
      imgW = Math.max(1, Math.ceil(w / pixelSize))
      imgH = Math.max(1, Math.ceil(h / pixelSize))
      canvas.width = imgW
      canvas.height = imgH
      imgData = ctx.createImageData(imgW, imgH)
    }

    resize()
    window.addEventListener('resize', resize)

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      if (!imgData) return

      const t = (now - start) * 0.00028
      const data = imgData.data
      const maxIdx = PALETTE.length - 1

      for (let y = 0; y < imgH; y++) {
        const ny = y / imgH
        const bayerRow = BAYER_4X4[y & 3]
        for (let x = 0; x < imgW; x++) {
          const nx = x / imgW

          // Soft drifting organic waves (similar feel to retro sky/cloud dithering)
          const wave1 = Math.sin(nx * 4.2 + t * 1.4 + Math.cos(ny * 3.1 - t * 0.9))
          const wave2 = Math.cos(ny * 3.8 - t * 1.1 + Math.sin(nx * 2.6 + t * 0.7))
          const radial = Math.hypot((nx - 0.35) * 1.1, (ny - 0.45) * 1.15)
          let v = 0.42 + wave1 * 0.2 + wave2 * 0.16 - radial * 0.26

          // Fade smoothly toward right edge so it blends into #0a0a0a beside the mascot
          const rightFade = Math.max(0, Math.min(1, (1.0 - nx) * 2.4))
          v = Math.max(0, Math.min(1, v * rightFade))

          // Ordered Bayer dithering across palette bands
          const scaled = v * maxIdx
          const base = Math.floor(scaled)
          const frac = scaled - base
          const threshold = bayerRow[x & 3]
          const colorIdx = Math.min(maxIdx, frac > threshold ? base + 1 : base)
          const [r, g, b] = PALETTE[colorIdx]

          const i = (y * imgW + x) * 4
          data[i] = r
          data[i + 1] = g
          data[i + 2] = b
          data[i + 3] = 255
        }
      }

      ctx.putImageData(imgData, 0, 0)
    }

    raf = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    />
  )
}
