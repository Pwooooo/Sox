import { useEffect, useRef } from 'react'
import * as THREE from 'three'

interface NovelianDeskSceneProps {
  zoomed: boolean
}

export function NovelianDeskScene({ zoomed }: NovelianDeskSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const zoomedRef = useRef(zoomed)
  const typingBoostRef = useRef(0)

  useEffect(() => {
    zoomedRef.current = zoomed
  }, [zoomed])

  useEffect(() => {
    const onKeyDown = () => {
      typingBoostRef.current = Math.min(2.2, typingBoostRef.current + 0.9)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#090b0f')
    scene.fog = new THREE.Fog('#090b0f', 4.5, 11)

    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      30
    )
    camera.position.set(0, 1.55, 2.55)
    camera.lookAt(0, 0.98, -0.35)

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(renderer.domElement)

    // Lighting — cozy dark room lit by the monitor + warm desk lamp
    const ambient = new THREE.AmbientLight('#9fb4d6', 0.32)
    scene.add(ambient)

    const screenLight = new THREE.PointLight('#dcecff', 2.4, 6.5, 1.5)
    screenLight.position.set(0, 1.18, 0.15)
    scene.add(screenLight)

    const lampLight = new THREE.PointLight('#ffbd7a', 1.8, 5.5, 1.6)
    lampLight.position.set(-1.55, 1.65, -0.15)
    lampLight.castShadow = true
    scene.add(lampLight)

    const rimLight = new THREE.DirectionalLight('#6b7fa6', 0.45)
    rimLight.position.set(2.2, 2.4, -1.8)
    scene.add(rimLight)

    // Desk & Room Back Wall
    const wallMat = new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.95 })
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(12, 7), wallMat)
    backWall.position.set(0, 2.2, -1.55)
    scene.add(backWall)

    const deskMat = new THREE.MeshStandardMaterial({ color: '#2b2019', roughness: 0.78, metalness: 0.05 })
    const desk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 2.6), deskMat)
    desk.position.set(0, 0.0, 0.1)
    desk.receiveShadow = true
    scene.add(desk)

    // Dark desk pad
    const padMat = new THREE.MeshStandardMaterial({ color: '#141519', roughness: 0.92 })
    const deskPad = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.015, 1.05), padMat)
    deskPad.position.set(0.08, 0.078, 0.62)
    deskPad.receiveShadow = true
    scene.add(deskPad)

    // Monitor Stand & Bezel (matches HTML overlay behind/around)
    const bezelMat = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.42, metalness: 0.35 })
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.035, 0.42), bezelMat)
    standBase.position.set(0, 0.09, -0.25)
    standBase.castShadow = true
    standBase.receiveShadow = true
    scene.add(standBase)

    const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.08), bezelMat)
    standNeck.position.set(0, 0.35, -0.36)
    standNeck.castShadow = true
    scene.add(standNeck)

    const monitorBody = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.48, 0.11), bezelMat)
    monitorBody.position.set(0, 1.18, -0.35)
    monitorBody.castShadow = true
    scene.add(monitorBody)

    const monitorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.22, 1.35),
      new THREE.MeshBasicMaterial({ color: '#11161e' })
    )
    monitorGlow.position.set(0, 1.18, -0.292)
    scene.add(monitorGlow)

    // Desk lamp (left)
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.04, 24), bezelMat)
    lampBase.position.set(-1.55, 0.09, -0.15)
    scene.add(lampBase)
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 12), bezelMat)
    lampStem.position.set(-1.55, 0.54, -0.2)
    lampStem.rotation.z = -0.12
    scene.add(lampStem)
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.24, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: '#1f2228', side: THREE.DoubleSide, roughness: 0.5 })
    )
    lampShade.position.set(-1.42, 0.98, -0.12)
    lampShade.rotation.z = 0.45
    scene.add(lampShade)
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#ffcf8f' })
    )
    bulb.position.set(-1.38, 0.93, -0.12)
    scene.add(bulb)

    // Coffee mug (right side back)
    const mugMat = new THREE.MeshStandardMaterial({ color: '#e6e8ed', roughness: 0.3 })
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.17, 20), mugMat)
    mug.position.set(1.25, 0.155, 0.05)
    mug.castShadow = true
    scene.add(mug)

    // Mechanical Keyboard
    const kbGroup = new THREE.Group()
    kbGroup.position.set(0, 0.09, 0.62)
    scene.add(kbGroup)

    const kbBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.055, 0.44),
      new THREE.MeshStandardMaterial({ color: '#181a20', roughness: 0.48, metalness: 0.2 })
    )
    kbBase.castShadow = true
    kbBase.receiveShadow = true
    kbGroup.add(kbBase)

    const keycapMeshes: { mesh: THREE.Mesh; baseY: number; phase: number }[] = []
    const rows = 4
    const cols = 12
    const keyGeo = new THREE.BoxGeometry(0.072, 0.036, 0.072)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const isAccent = (r === 2 && c === cols - 1) || (r === 0 && c === 0)
        const keyMat = new THREE.MeshStandardMaterial({
          color: isAccent ? '#2d3748' : '#252830',
          emissive: new THREE.Color('#000000'),
          roughness: 0.4,
        })
        const key = new THREE.Mesh(keyGeo, keyMat)
        const x = -0.495 + c * 0.09
        const z = -0.135 + r * 0.09
        const y = 0.042
        key.position.set(x, y, z)
        key.castShadow = true
        kbGroup.add(key)
        keycapMeshes.push({ mesh: key, baseY: y, phase: (r * 7 + c * 13) * 0.6 })
      }
    }

    // Spacebar
    const spaceGeo = new THREE.BoxGeometry(0.42, 0.036, 0.072)
    const spaceMat = new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.4 })
    const spacebar = new THREE.Mesh(spaceGeo, spaceMat)
    spacebar.position.set(-0.04, 0.042, 0.165)
    spacebar.scale.set(1, 1, 0.72)
    kbGroup.add(spacebar)
    keycapMeshes.push({ mesh: spacebar, baseY: 0.042, phase: 2.3 })

    // Mouse (right)
    const mouse = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.065, 0.25),
      new THREE.MeshStandardMaterial({ color: '#1b1d23', roughness: 0.35 })
    )
    mouse.position.set(0.88, 0.11, 0.64)
    mouse.castShadow = true
    scene.add(mouse)

    // First-person POV Blocky Novelian Arms + Hands mashing keyboard!
    const skinMat = new THREE.MeshStandardMaterial({ color: '#f3d2b3', roughness: 0.55 })
    const sleeveMat = new THREE.MeshStandardMaterial({ color: '#2a2f3a', roughness: 0.75 })

    const makeArm = (side: -1 | 1) => {
      const pivot = new THREE.Group()
      pivot.position.set(side * 0.52, 0.34, 1.32)

      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.62), sleeveMat)
      sleeve.position.set(0, 0, -0.26)
      sleeve.castShadow = true
      pivot.add(sleeve)

      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.24), skinMat)
      hand.position.set(0, -0.01, -0.68)
      hand.castShadow = true
      pivot.add(hand)

      pivot.rotation.y = side * 0.26
      pivot.rotation.x = 0.2
      scene.add(pivot)
      return pivot
    }

    const leftArm = makeArm(-1)
    const rightArm = makeArm(1)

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

      // Smooth camera zoom when clicking the monitor
      const targetZ = zoomedRef.current ? 1.52 : 2.55
      const targetY = zoomedRef.current ? 1.24 : 1.55
      const targetLookY = zoomedRef.current ? 1.16 : 0.98
      camera.position.z += (targetZ - camera.position.z) * Math.min(1, dt * 6)
      camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 6)
      camera.position.x = Math.sin(t * 0.45) * (zoomedRef.current ? 0.008 : 0.03)
      camera.lookAt(0, targetLookY, -0.35)

      // Energetic hand mashing animation on keyboard
      const leftMash = Math.max(0, Math.sin(t * speed))
      const rightMash = Math.max(0, Math.sin(t * speed + Math.PI * 0.85))
      const wobbleL = Math.sin(t * 4.3) * 0.08
      const wobbleR = Math.cos(t * 4.7) * 0.08

      leftArm.position.x = -0.34 + wobbleL
      leftArm.position.y = 0.28 + leftMash * 0.08
      leftArm.rotation.x = 0.14 + leftMash * 0.22
      leftArm.rotation.z = -0.05 + Math.sin(t * speed * 0.5) * 0.06

      rightArm.position.x = 0.34 + wobbleR
      rightArm.position.y = 0.28 + rightMash * 0.08
      rightArm.rotation.x = 0.14 + rightMash * 0.22
      rightArm.rotation.z = 0.05 - Math.cos(t * speed * 0.5) * 0.06

      // Randomly press keys + flash tiny backlit glow
      for (let i = 0; i < keycapMeshes.length; i++) {
        const k = keycapMeshes[i]
        const wave = Math.sin(t * speed * 0.9 + k.phase)
        const pressed = wave > 0.88 ? 1 : 0
        k.mesh.position.y = k.baseY - pressed * 0.018
        const mat = k.mesh.material as THREE.MeshStandardMaterial
        mat.emissive.setHex(pressed ? 0x20354f : 0x000000)
      }

      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  return <div ref={containerRef} className="fixed inset-0 z-0 pointer-events-none" />
}
