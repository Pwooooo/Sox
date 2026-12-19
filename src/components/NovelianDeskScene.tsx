import { useEffect, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { loadSavedBodyColors } from '@/components/PlayerModel3D'

interface NovelianDeskSceneProps {
  zoomed: boolean
  screenRef: RefObject<HTMLDivElement | null>
}

export function NovelianDeskScene({ zoomed, screenRef }: NovelianDeskSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const zoomedRef = useRef(zoomed)
  const typingBoostRef = useRef(0)

  useEffect(() => {
    zoomedRef.current = zoomed
  }, [zoomed])

  useEffect(() => {
    const onKeyDown = () => {
      typingBoostRef.current = Math.min(2.4, typingBoostRef.current + 0.95)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let disposed = false
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#090b0f')
    scene.fog = new THREE.Fog('#090b0f', 7.5, 18)

    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      40
    )
    camera.position.set(0, 1.5, 3.2)
    camera.lookAt(0, 1.2, 0)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(renderer.domElement)

    // Cozy dark room lighting
    const ambient = new THREE.AmbientLight('#b3c7e6', 0.65)
    scene.add(ambient)

    const hemi = new THREE.HemisphereLight('#c4d8f2', '#1a1c22', 0.5)
    scene.add(hemi)

    const keyLight = new THREE.DirectionalLight('#e6f0ff', 1.35)
    keyLight.position.set(1.5, 4.2, 3.5)
    keyLight.castShadow = true
    scene.add(keyLight)

    const screenLight = new THREE.PointLight('#cfe4ff', 2.4, 7.5, 1.4)
    screenLight.position.set(0, 1.25, 0.75)
    scene.add(screenLight)

    const warmRim = new THREE.PointLight('#ffbe7d', 2.0, 8, 1.4)
    warmRim.position.set(-2.6, 2.2, 0.4)
    scene.add(warmRim)

    // Soft dark back wall behind the desk setup
    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 14),
      new THREE.MeshStandardMaterial({ color: '#0d0f14', roughness: 0.96 })
    )
    backWall.position.set(0, 2.5, -2.5)
    scene.add(backWall)

    const loader = new GLTFLoader()

    // Dynamic screen plane bounds computed directly from gamer.glb's "Display" mesh
    const screenBounds = {
      ready: false,
      centerX: 0,
      centerY: 1.22,
      z: -0.2,
      width: 2.34,
      height: 1.38,
    }

    // Load the user's real gamer.blend setup (exported to /models/desk/gamer.glb)
    loader.load('/models/desk/gamer.glb', (gltf) => {
      if (disposed) return
      const root = gltf.scene
      // Rotate so the monitor front (facing +X in Blender / +X after glTF export) faces +Z toward camera
      root.rotation.y = -Math.PI / 2
      root.updateMatrixWorld(true)

      const fullBox = new THREE.Box3().setFromObject(root)
      const fullCenter = new THREE.Vector3()
      fullBox.getCenter(fullCenter)

      // Place floor at y = 0 and center horizontally on X
      root.position.set(-fullCenter.x, -fullBox.min.y, -fullCenter.z)
      root.updateMatrixWorld(true)

      // Locate Display mesh for exact Nov OS screen locking
      let displayMesh: THREE.Mesh | null = null
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true
          o.receiveShadow = true
          if (!displayMesh && o.name.toLowerCase() === 'display') {
            displayMesh = o
          }
        }
      })

      if (displayMesh) {
        const dBox = new THREE.Box3().setFromObject(displayMesh)
        const dSize = new THREE.Vector3()
        const dCenter = new THREE.Vector3()
        dBox.getSize(dSize)
        dBox.getCenter(dCenter)

        // Recenter the entire desk horizontally on the Display's X so camera looks dead-center at monitor
        const shiftX = -dCenter.x
        root.position.x += shiftX
        root.updateMatrixWorld(true)

        const alignedBox = new THREE.Box3().setFromObject(displayMesh)
        const aSize = new THREE.Vector3()
        const aCenter = new THREE.Vector3()
        alignedBox.getSize(aSize)
        alignedBox.getCenter(aCenter)

        screenBounds.centerX = aCenter.x
        screenBounds.centerY = aCenter.y
        screenBounds.z = alignedBox.max.z + 0.004
        screenBounds.width = aSize.x * 0.992
        screenBounds.height = aSize.y * 0.992
        screenBounds.ready = true

        screenLight.position.set(aCenter.x, aCenter.y, alignedBox.max.z + 0.65)
      }

      scene.add(root)
    })

    // Load actual Novelo Player Model arms (/models/Novelo_Player.glb) with crisp flat normals
    const leftArmPivot = new THREE.Group()
    const rightArmPivot = new THREE.Group()
    scene.add(leftArmPivot, rightArmPivot)

    const colors = loadSavedBodyColors()
    const armMatL = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colors?.leftArm || '#e2e2e2'),
      roughness: 0.62,
      metalness: 0.02,
      flatShading: true,
    })
    const armMatR = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colors?.rightArm || '#e2e2e2'),
      roughness: 0.62,
      metalness: 0.02,
      flatShading: true,
    })

    loader.load('/models/Novelo_Player.glb', (gltf) => {
      if (disposed) return
      gltf.scene.updateMatrixWorld(true)

      const attachClonedArm = (
        matchName: string,
        pivot: THREE.Group,
        mat: THREE.MeshStandardMaterial
      ) => {
        let found: THREE.Mesh | null = null
        gltf.scene.traverse((obj) => {
          if (found || !(obj instanceof THREE.Mesh)) return
          const clean = obj.name.toLowerCase().replace(/[^a-z]/g, '')
          if (clean.includes(matchName)) found = obj
        })
        if (!found) return

        const source = found as THREE.Mesh
        const baseGeom = source.geometry.clone()
        const geom = baseGeom.index ? baseGeom.toNonIndexed() : baseGeom
        geom.computeVertexNormals()
        geom.computeBoundingBox()
        const box = geom.boundingBox!
        const size = new THREE.Vector3()
        const center = new THREE.Vector3()
        box.getSize(size)
        box.getCenter(center)

        geom.translate(-center.x, -center.y, -center.z)
        const targetLen = 0.86
        const maxDim = Math.max(size.x, size.y, size.z, 0.001)
        const scale = targetLen / maxDim

        const mesh = new THREE.Mesh(geom, mat)
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.scale.setScalar(scale)

        if (size.y >= size.z && size.y >= size.x) {
          mesh.rotation.x = Math.PI / 2
        } else if (size.x >= size.z && size.x >= size.y) {
          mesh.rotation.y = Math.PI / 2
        }
        mesh.position.set(0, -0.02, -targetLen * 0.48)
        pivot.add(mesh)
      }

      attachClonedArm('leftarm', leftArmPivot, armMatL)
      attachClonedArm('rightarm', rightArmPivot, armMatR)
    })

    const topLeft = new THREE.Vector3()
    const topRight = new THREE.Vector3()
    const bottomLeft = new THREE.Vector3()
    const bottomRight = new THREE.Vector3()

    const onResize = () => {
      if (!container) return
      const w = container.clientWidth
      const h = Math.max(container.clientHeight, 1)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', onResize)

    let raf = 0
    const clock = new THREE.Clock()

    const animate = () => {
      raf = requestAnimationFrame(animate)
      const dt = Math.min(clock.getDelta(), 0.05)
      const t = clock.elapsedTime

      typingBoostRef.current = Math.max(0, typingBoostRef.current - dt * 2.4)
      const speed = 10.5 + typingBoostRef.current * 8

      // Smoothly position & zoom camera straight toward gamer.glb's Display mesh
      const cy = screenBounds.centerY
      const sz = screenBounds.z
      const distOut = Math.max(screenBounds.height * 1.95, 2.7)
      const distIn = Math.max(screenBounds.height * 1.24, 1.65)
      const targetZ = sz + (zoomedRef.current ? distIn : distOut)
      const targetY = cy + (zoomedRef.current ? 0 : screenBounds.height * 0.14)
      const targetLookY = cy - (zoomedRef.current ? 0 : screenBounds.height * 0.12)

      camera.position.z += (targetZ - camera.position.z) * Math.min(1, dt * 6.5)
      camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 6.5)
      camera.position.x = screenBounds.centerX
      camera.lookAt(screenBounds.centerX, targetLookY, sz)
      camera.updateMatrixWorld()

      // Energetic player-model hand mashing positioned over the keyboard below the monitor
      const armBaseY = cy - screenBounds.height * 0.66
      const armBaseZ = sz + screenBounds.height * 1.1
      const leftMash = Math.max(0, Math.sin(t * speed))
      const rightMash = Math.max(0, Math.sin(t * speed + Math.PI * 0.85))
      const wobbleL = Math.sin(t * 4.3) * 0.07
      const wobbleR = Math.cos(t * 4.7) * 0.07

      leftArmPivot.position.set(screenBounds.centerX - 0.36 + wobbleL, armBaseY + leftMash * 0.07, armBaseZ)
      leftArmPivot.rotation.set(0.16 + leftMash * 0.22, -0.22, -0.04 + Math.sin(t * speed * 0.5) * 0.05)

      rightArmPivot.position.set(screenBounds.centerX + 0.36 + wobbleR, armBaseY + rightMash * 0.07, armBaseZ)
      rightArmPivot.rotation.set(0.16 + rightMash * 0.22, 0.22, 0.04 - Math.cos(t * speed * 0.5) * 0.05)

      renderer.render(scene, camera)

      // Project exact Display corners onto Nov OS HTML screen edge-to-edge
      const screenEl = screenRef.current
      if (screenEl && screenBounds.ready) {
        const vw = container.clientWidth
        const vh = Math.max(container.clientHeight, 1)
        const halfW = screenBounds.width * 0.5
        const halfH = screenBounds.height * 0.5

        topLeft.set(screenBounds.centerX - halfW, cy + halfH, sz).project(camera)
        topRight.set(screenBounds.centerX + halfW, cy + halfH, sz).project(camera)
        bottomLeft.set(screenBounds.centerX - halfW, cy - halfH, sz).project(camera)
        bottomRight.set(screenBounds.centerX + halfW, cy - halfH, sz).project(camera)

        const left = (Math.min(topLeft.x, bottomLeft.x) * 0.5 + 0.5) * vw
        const right = (Math.max(topRight.x, bottomRight.x) * 0.5 + 0.5) * vw
        const top = (-Math.max(topLeft.y, topRight.y) * 0.5 + 0.5) * vh
        const bottom = (-Math.min(bottomLeft.y, bottomRight.y) * 0.5 + 0.5) * vh

        const w = Math.max(120, right - left)
        const h = Math.max(100, bottom - top)
        const virtualW = 820
        const virtualH = Math.round((virtualW * screenBounds.height) / Math.max(screenBounds.width, 0.001))
        const scaleX = w / virtualW
        const scaleY = h / virtualH

        screenEl.style.left = `${left.toFixed(2)}px`
        screenEl.style.top = `${top.toFixed(2)}px`
        screenEl.style.width = `${virtualW}px`
        screenEl.style.height = `${virtualH}px`
        screenEl.style.transformOrigin = 'top left'
        screenEl.style.transform = `scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`
      }
    }
    animate()

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [screenRef])

  return <div ref={containerRef} className="fixed inset-0 z-0 pointer-events-none" />
}
