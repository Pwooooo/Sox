import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js'

export type EntropyVariant = 'normal' | 'vip'

interface Entropy3DViewerProps {
  variant?: EntropyVariant
  className?: string
  autoRotate?: boolean
  interactive?: boolean
}

const modelCache = new Map<EntropyVariant, Promise<THREE.Group>>()

function tuneMaterials(group: THREE.Group, variant: EntropyVariant) {
  group.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const mats = Array.isArray(child.material) ? child.material : [child.material]
    const nextMats = mats.map((raw) => {
      const name = (raw?.name || '').toLowerCase()
      if (variant === 'vip') {
        if (name.includes('eye')) {
          return new THREE.MeshStandardMaterial({
            color: new THREE.Color('#fffbe8'),
            emissive: new THREE.Color('#ffe58f'),
            emissiveIntensity: 0.65,
            roughness: 0.15,
            metalness: 0.1,
          })
        }
        if (name.includes('moustache') || name.includes('mouth')) {
          return new THREE.MeshStandardMaterial({
            color: new THREE.Color('#ffca28'),
            roughness: 0.25,
            metalness: 0.85,
          })
        }
        return new THREE.MeshStandardMaterial({
          color: new THREE.Color('#4a3706'),
          emissive: new THREE.Color('#1d1400'),
          emissiveIntensity: 0.25,
          roughness: 0.34,
          metalness: 0.82,
        })
      }

      // Normal Entropy: sleek dark obsidian silhouette with crisp rim sheen
      if (name.includes('eye')) {
        return new THREE.MeshStandardMaterial({
          color: new THREE.Color('#ffffff'),
          emissive: new THREE.Color('#dce3c8'),
          emissiveIntensity: 0.55,
          roughness: 0.18,
          metalness: 0.05,
        })
      }
      if (name.includes('mouth')) {
        return new THREE.MeshStandardMaterial({
          color: new THREE.Color('#45454a'),
          roughness: 0.45,
          metalness: 0.2,
        })
      }
      if (name.includes('moustache')) {
        return new THREE.MeshStandardMaterial({
          color: new THREE.Color('#27272c'),
          roughness: 0.4,
          metalness: 0.25,
        })
      }
      return new THREE.MeshStandardMaterial({
        color: new THREE.Color('#141418'),
        roughness: 0.38,
        metalness: 0.32,
      })
    })
    child.material = nextMats.length === 1 ? nextMats[0] : nextMats
  })
}

function loadEntropyModel(variant: EntropyVariant): Promise<THREE.Group> {
  const existing = modelCache.get(variant)
  if (existing) return existing

  const promise = new Promise<THREE.Group>((resolve, reject) => {
    const mtlLoader = new MTLLoader()
    mtlLoader.setPath('/models/')
    const mtlFile = variant === 'vip' ? 'entropy-vip.mtl' : 'entropy-normal.mtl'
    const objFile = variant === 'vip' ? 'entropy-vip.obj' : 'entropy-normal.obj'

    mtlLoader.load(
      mtlFile,
      (materials) => {
        materials.preload()
        const objLoader = new OBJLoader()
        objLoader.setMaterials(materials)
        objLoader.setPath('/models/')
        objLoader.load(
          objFile,
          (obj) => {
            tuneMaterials(obj, variant)

            // Center & normalize scale strictly by body/head/paws (exclude tail mesh "Plane")
            obj.updateMatrixWorld(true)
            const bodyBox = new THREE.Box3()
            let hasBody = false
            obj.traverse((child) => {
              if (!(child instanceof THREE.Mesh)) return
              const nm = (child.name || '').toLowerCase()
              if (nm === 'plane' || nm.includes('tail')) return
              bodyBox.expandByObject(child)
              hasBody = true
            })
            if (!hasBody) {
              bodyBox.setFromObject(obj)
            }
            const center = bodyBox.getCenter(new THREE.Vector3())
            const size = bodyBox.getSize(new THREE.Vector3())
            const maxDim = Math.max(size.x, size.y, size.z) || 1
            const scale = 2.0 / maxDim

            const root = new THREE.Group()
            obj.position.sub(center)
            root.add(obj)
            root.scale.setScalar(scale)
            resolve(root)
          },
          undefined,
          reject,
        )
      },
      undefined,
      reject,
    )
  })

  modelCache.set(variant, promise)
  return promise
}

export function Entropy3DViewer({
  variant = 'vip',
  className = '',
  autoRotate = true,
  interactive = true,
}: Entropy3DViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let disposed = false
    setLoaded(false)
    setFailed(false)

    const width = Math.max(1, container.clientWidth)
    const height = Math.max(1, container.clientHeight)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100)
    camera.position.set(0, 0.15, 4.1)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.25
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    // Studio lighting so dark obsidian fur and metallic VIP gold both read crisply
    const hemi = new THREE.HemisphereLight(
      variant === 'vip' ? 0xfff0b8 : 0xe4ecff,
      0x18181f,
      variant === 'vip' ? 1.4 : 1.15,
    )
    scene.add(hemi)

    const keyLight = new THREE.DirectionalLight(variant === 'vip' ? 0xffdf85 : 0xffffff, 2.8)
    keyLight.position.set(3.5, 4, 4.5)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(variant === 'vip' ? 0xffb703 : 0xa5b4fc, 2.2)
    rimLight.position.set(-4, 2.5, -3.5)
    scene.add(rimLight)

    const backRim = new THREE.DirectionalLight(0xffffff, 1.4)
    backRim.position.set(2.5, -1.5, -4)
    scene.add(backRim)

    const pivot = new THREE.Group()
    pivot.rotation.y = -0.35
    pivot.rotation.x = 0.08
    scene.add(pivot)

    let modelClone: THREE.Group | null = null
    loadEntropyModel(variant)
      .then((cached) => {
        if (disposed) return
        modelClone = cached.clone(true)
        pivot.add(modelClone)
        setLoaded(true)
      })
      .catch(() => {
        if (disposed) return
        setFailed(true)
      })

    // Pointer drag rotation with gentle momentum
    let isDragging = false
    let lastX = 0
    let lastY = 0
    let velX = 0
    let velY = 0

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return
      isDragging = true
      lastX = e.clientX
      lastY = e.clientY
      velX = 0
      velY = 0
      container.setPointerCapture?.(e.pointerId)
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      velX = dx * 0.011
      velY = dy * 0.008
      pivot.rotation.y += velX
      pivot.rotation.x = THREE.MathUtils.clamp(pivot.rotation.x + velY, -0.65, 0.65)
    }

    const onPointerUp = (e: PointerEvent) => {
      isDragging = false
      container.releasePointerCapture?.(e.pointerId)
    }

    if (interactive) {
      container.addEventListener('pointerdown', onPointerDown)
      window.addEventListener('pointermove', onPointerMove)
      window.addEventListener('pointerup', onPointerUp)
    }

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth)
      const h = Math.max(1, container.clientHeight)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    })
    resizeObserver.observe(container)

    let rafId = 0
    let lastTime = performance.now()
    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate)
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now

      if (!isDragging) {
        if (Math.abs(velX) > 0.0002 || Math.abs(velY) > 0.0002) {
          pivot.rotation.y += velX
          pivot.rotation.x = THREE.MathUtils.clamp(pivot.rotation.x + velY, -0.65, 0.65)
          velX *= 0.92
          velY *= 0.92
        } else if (autoRotate) {
          pivot.rotation.y += dt * 0.55
        }
        // Subtle breathing bob
        pivot.position.y = Math.sin(now * 0.0018) * 0.06
      }

      renderer.render(scene, camera)
    }
    rafId = requestAnimationFrame(animate)

    return () => {
      disposed = true
      cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      if (interactive) {
        container.removeEventListener('pointerdown', onPointerDown)
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerup', onPointerUp)
      }
      if (modelClone) {
        pivot.remove(modelClone)
      }
      renderer.dispose()
    }
  }, [variant, autoRotate, interactive])

  return (
    <div className={`relative ${className}`}>
      <div
        ref={containerRef}
        className={`w-full h-full ${interactive ? 'cursor-grab active:cursor-grabbing touch-none' : ''}`}
      />
      {!loaded && !failed && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="size-6 rounded-full border-2 border-white/15 border-t-white/60 animate-spin" />
        </div>
      )}
    </div>
  )
}
