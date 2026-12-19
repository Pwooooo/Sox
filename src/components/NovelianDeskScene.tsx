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
    scene.fog = new THREE.Fog('#090b0f', 5.2, 12)

    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      30
    )
    camera.position.set(0, 1.48, 2.95)
    camera.lookAt(0, 1.04, -0.35)

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(renderer.domElement)

    // Cozy dark room lighting
    const ambient = new THREE.AmbientLight('#a6badb', 0.42)
    scene.add(ambient)

    const screenLight = new THREE.PointLight('#d8eaff', 2.6, 6.5, 1.4)
    screenLight.position.set(0, 1.24, 0.25)
    scene.add(screenLight)

    const lampLight = new THREE.PointLight('#ffbd7a', 2.0, 6, 1.5)
    lampLight.position.set(-1.75, 1.72, -0.1)
    lampLight.castShadow = true
    scene.add(lampLight)

    const rimLight = new THREE.DirectionalLight('#7a8fb8', 0.55)
    rimLight.position.set(2.4, 2.5, -1.6)
    scene.add(rimLight)

    // Back wall
    const wallMat = new THREE.MeshStandardMaterial({ color: '#101217', roughness: 0.96 })
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), wallMat)
    backWall.position.set(0, 2.2, -1.6)
    scene.add(backWall)

    // Wooden Desk
    const deskMat = new THREE.MeshStandardMaterial({ color: '#2b2019', roughness: 0.78, metalness: 0.05 })
    const desk = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.14, 2.8), deskMat)
    desk.position.set(0, 0, 0.15)
    desk.receiveShadow = true
    scene.add(desk)

    // Desk Pad
    const padMat = new THREE.MeshStandardMaterial({ color: '#131418', roughness: 0.92 })
    const deskPad = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.015, 1.08), padMat)
    deskPad.position.set(0.08, 0.078, 0.65)
    deskPad.receiveShadow = true
    scene.add(deskPad)

    // Monitor (16:10 widescreen bezel centered at y=1.22, z=-0.35)
    const monitorW = 2.48
    const monitorH = 1.52
    const monitorCenterY = 1.22
    const monitorZ = -0.35
    const bezelThickness = 0.065

    const bezelMat = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.4, metalness: 0.35 })
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.036, 0.44), bezelMat)
    standBase.position.set(0, 0.09, -0.25)
    standBase.castShadow = true
    standBase.receiveShadow = true
    scene.add(standBase)

    const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.56, 0.08), bezelMat)
    standNeck.position.set(0, 0.36, -0.38)
    standNeck.castShadow = true
    scene.add(standNeck)

    const monitorBody = new THREE.Mesh(
      new THREE.BoxGeometry(monitorW + bezelThickness * 2, monitorH + bezelThickness * 2, 0.12),
      bezelMat
    )
    monitorBody.position.set(0, monitorCenterY, monitorZ - 0.06)
    monitorBody.castShadow = true
    scene.add(monitorBody)

    const screenSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(monitorW, monitorH),
      new THREE.MeshBasicMaterial({ color: '#0d1015' })
    )
    screenSurface.position.set(0, monitorCenterY, monitorZ + 0.002)
    scene.add(screenSurface)

    // Small glowing power LED on bottom-right bezel chin
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.038, 0.012, 0.01),
      new THREE.MeshBasicMaterial({ color: '#02b070' })
    )
    led.position.set(monitorW * 0.46, monitorCenterY - monitorH * 0.5 - bezelThickness * 0.5, monitorZ + 0.004)
    scene.add(led)

    // Desk Lamp (left)
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.04, 24), bezelMat)
    lampBase.position.set(-1.75, 0.09, -0.15)
    scene.add(lampBase)
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.94, 12), bezelMat)
    lampStem.position.set(-1.75, 0.56, -0.2)
    lampStem.rotation.z = -0.14
    scene.add(lampStem)
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.26, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: '#1f2228', side: THREE.DoubleSide, roughness: 0.5 })
    )
    lampShade.position.set(-1.6, 1.02, -0.1)
    lampShade.rotation.z = 0.45
    scene.add(lampShade)
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#ffd091' })
    )
    bulb.position.set(-1.55, 0.96, -0.1)
    scene.add(bulb)

    // Coffee mug (right)
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.068, 0.17, 20),
      new THREE.MeshStandardMaterial({ color: '#e6e8ed', roughness: 0.3 })
    )
    mug.position.set(1.52, 0.155, 0.05)
    mug.castShadow = true
    scene.add(mug)

    // Mechanical Keyboard
    const kbGroup = new THREE.Group()
    kbGroup.position.set(0, 0.09, 0.66)
    scene.add(kbGroup)

    const kbBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.055, 0.44),
      new THREE.MeshStandardMaterial({ color: '#181a20', roughness: 0.48, metalness: 0.2 })
    )
    kbBase.castShadow = true
    kbBase.receiveShadow = true
    kbGroup.add(kbBase)

    const keycapMeshes: { mesh: THREE.Mesh; baseY: number; phase: number }[] = []
    const keyGeo = new THREE.BoxGeometry(0.072, 0.036, 0.072)
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 12; c++) {
        const isAccent = (r === 2 && c === 11) || (r === 0 && c === 0)
        const keyMat = new THREE.MeshStandardMaterial({
          color: isAccent ? '#2d3748' : '#252830',
          emissive: new THREE.Color('#000000'),
          roughness: 0.4,
        })
        const key = new THREE.Mesh(keyGeo, keyMat)
        const y = 0.042
        key.position.set(-0.495 + c * 0.09, y, -0.135 + r * 0.09)
        key.castShadow = true
        kbGroup.add(key)
        keycapMeshes.push({ mesh: key, baseY: y, phase: (r * 7 + c * 13) * 0.6 })
      }
    }

    const spacebar = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.036, 0.072),
      new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.4 })
    )
    spacebar.position.set(-0.04, 0.042, 0.165)
    spacebar.scale.set(1, 1, 0.72)
    kbGroup.add(spacebar)
    keycapMeshes.push({ mesh: spacebar, baseY: 0.042, phase: 2.3 })

    // Mouse (right)
    const mouse = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.065, 0.25),
      new THREE.MeshStandardMaterial({ color: '#1b1d23', roughness: 0.35 })
    )
    mouse.position.set(0.92, 0.11, 0.68)
    mouse.castShadow = true
    scene.add(mouse)

    // Load actual Novelo Player Model arms (/models/Novelo_Player.glb)
    const leftArmPivot = new THREE.Group()
    const rightArmPivot = new THREE.Group()
    leftArmPivot.position.set(-0.42, 0.32, 1.38)
    rightArmPivot.position.set(0.42, 0.32, 1.38)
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

    const loader = new GLTFLoader()
    loader.load(
      '/models/Novelo_Player.glb',
      (gltf) => {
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
          // Convert to non-indexed and recompute crisp flat face normals to eliminate smooth-shading blotches
          const geom = baseGeom.index ? baseGeom.toNonIndexed() : baseGeom
          geom.computeVertexNormals()
          geom.computeBoundingBox()
          const box = geom.boundingBox!
          const size = new THREE.Vector3()
          const center = new THREE.Vector3()
          box.getSize(size)
          box.getCenter(center)

          // Center geometry, then scale so the player arm sits cleanly over the keyboard
          geom.translate(-center.x, -center.y, -center.z)
          const targetLen = 0.84
          const maxDim = Math.max(size.x, size.y, size.z, 0.001)
          const scale = targetLen / maxDim

          const mesh = new THREE.Mesh(geom, mat)
          mesh.castShadow = true
          mesh.receiveShadow = true
          mesh.scale.setScalar(scale)

          // Orient lengthwise forward (-Z) reaching toward the keyboard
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
      },
      undefined,
      () => {
        // Fallback if GLB fails to load
        const fallbackGeo = new THREE.BoxGeometry(0.24, 0.22, 0.84)
        const lMesh = new THREE.Mesh(fallbackGeo, armMatL)
        lMesh.position.set(0, -0.02, -0.42)
        const rMesh = new THREE.Mesh(fallbackGeo, armMatR)
        rMesh.position.set(0, -0.02, -0.42)
        leftArmPivot.add(lMesh)
        rightArmPivot.add(rMesh)
      }
    )

    // Wall Shelf + tiny books + succulent plant (cozy room props)
    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.05, 0.28),
      new THREE.MeshStandardMaterial({ color: '#241b15', roughness: 0.82 })
    )
    shelf.position.set(-1.65, 2.08, -1.42)
    scene.add(shelf)
    const bookColors = ['#3b4a62', '#6b423a', '#354f45', '#524963']
    bookColors.forEach((col, i) => {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.065, 0.28 + (i % 2) * 0.05, 0.2),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.75 })
      )
      book.position.set(-2.22 + i * 0.075, 2.24, -1.42)
      scene.add(book)
    })
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.065, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: '#b56e54', roughness: 0.85 })
    )
    pot.position.set(-1.08, 2.18, -1.42)
    scene.add(pot)
    const plant = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({ color: '#3b6b47', roughness: 0.9, flatShading: true })
    )
    plant.position.set(-1.08, 2.31, -1.42)
    scene.add(plant)

    // Preallocated vectors for projecting the 3D monitor screen rectangle to viewport pixels
    const topLeft = new THREE.Vector3()
    const bottomRight = new THREE.Vector3()
    const topRight = new THREE.Vector3()
    const bottomLeft = new THREE.Vector3()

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

      // Smooth camera zoom when user clicks the monitor
      const targetZ = zoomedRef.current ? 1.56 : 2.95
      const targetY = zoomedRef.current ? 1.24 : 1.48
      const targetLookY = zoomedRef.current ? 1.22 : 1.04
      camera.position.z += (targetZ - camera.position.z) * Math.min(1, dt * 6.5)
      camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 6.5)
      camera.position.x = Math.sin(t * 0.45) * (zoomedRef.current ? 0.004 : 0.022)
      camera.lookAt(0, targetLookY, monitorZ)
      camera.updateMatrixWorld()

      // Energetic player-model hand mashing on keyboard
      const leftMash = Math.max(0, Math.sin(t * speed))
      const rightMash = Math.max(0, Math.sin(t * speed + Math.PI * 0.85))
      const wobbleL = Math.sin(t * 4.3) * 0.07
      const wobbleR = Math.cos(t * 4.7) * 0.07

      leftArmPivot.position.x = -0.36 + wobbleL
      leftArmPivot.position.y = 0.28 + leftMash * 0.08
      leftArmPivot.rotation.y = -0.22
      leftArmPivot.rotation.x = 0.14 + leftMash * 0.22
      leftArmPivot.rotation.z = -0.04 + Math.sin(t * speed * 0.5) * 0.05

      rightArmPivot.position.x = 0.36 + wobbleR
      rightArmPivot.position.y = 0.28 + rightMash * 0.08
      rightArmPivot.rotation.y = 0.22
      rightArmPivot.rotation.x = 0.14 + rightMash * 0.22
      rightArmPivot.rotation.z = 0.04 - Math.cos(t * speed * 0.5) * 0.05

      // Depress & flash keys as hands mash
      for (let i = 0; i < keycapMeshes.length; i++) {
        const k = keycapMeshes[i]
        const wave = Math.sin(t * speed * 0.9 + k.phase)
        const pressed = wave > 0.88 ? 1 : 0
        k.mesh.position.y = k.baseY - pressed * 0.018
        const mat = k.mesh.material as THREE.MeshStandardMaterial
        mat.emissive.setHex(pressed ? 0x20354f : 0x000000)
      }

      renderer.render(scene, camera)

      // Project exact 3D monitor screen bounds onto the HTML signup overlay
      const screenEl = screenRef.current
      if (screenEl) {
        const vw = container.clientWidth
        const vh = Math.max(container.clientHeight, 1)
        const halfW = monitorW * 0.5
        const halfH = monitorH * 0.5
        const z = monitorZ + 0.004

        topLeft.set(-halfW, monitorCenterY + halfH, z).project(camera)
        topRight.set(halfW, monitorCenterY + halfH, z).project(camera)
        bottomLeft.set(-halfW, monitorCenterY - halfH, z).project(camera)
        bottomRight.set(halfW, monitorCenterY - halfH, z).project(camera)

        const left = (Math.min(topLeft.x, bottomLeft.x) * 0.5 + 0.5) * vw
        const right = (Math.max(topRight.x, bottomRight.x) * 0.5 + 0.5) * vw
        const top = (-Math.max(topLeft.y, topRight.y) * 0.5 + 0.5) * vh
        const bottom = (-Math.min(bottomLeft.y, bottomRight.y) * 0.5 + 0.5) * vh

        screenEl.style.left = `${left}px`
        screenEl.style.top = `${top}px`
        screenEl.style.width = `${Math.max(120, right - left)}px`
        screenEl.style.height = `${Math.max(100, bottom - top)}px`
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
