import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CSS3DRenderer, CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js'
import { loadSavedBodyColors } from '@/components/PlayerModel3D'

interface NovelianDeskSceneProps {
  zoomed: boolean
  children?: ReactNode
}

const VIRTUAL_W = 820
const DEFAULT_VIRTUAL_H = 502

export function NovelianDeskScene({ zoomed, children }: NovelianDeskSceneProps) {
  const webglHostRef = useRef<HTMLDivElement>(null)
  const cssHostRef = useRef<HTMLDivElement>(null)
  const zoomedRef = useRef(zoomed)
  const typingBoostRef = useRef(0)

  // Stable DOM element owned by CSS3DObject; React renders into it safely via createPortal
  const screenElRef = useRef<HTMLDivElement | null>(null)
  if (!screenElRef.current && typeof document !== 'undefined') {
    const el = document.createElement('div')
    el.style.width = `${VIRTUAL_W}px`
    el.style.height = `${DEFAULT_VIRTUAL_H}px`
    el.style.overflow = 'hidden'
    el.style.pointerEvents = 'auto'
    el.style.backfaceVisibility = 'hidden'
    el.style.webkitBackfaceVisibility = 'hidden'
    el.style.background = '#0c0f14'
    screenElRef.current = el
  }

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
    const webglHost = webglHostRef.current
    const cssHost = cssHostRef.current
    const screenEl = screenElRef.current
    if (!webglHost || !cssHost || !screenEl) return

    let disposed = false
    const width = webglHost.clientWidth
    const height = Math.max(webglHost.clientHeight, 1)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#090b0f')
    scene.fog = new THREE.Fog('#090b0f', 7.5, 18)

    const cssScene = new THREE.Scene()

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 40)
    camera.position.set(0, 1.5, 3.2)
    camera.lookAt(0, 1.2, 0)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    webglHost.appendChild(renderer.domElement)

    const cssRenderer = new CSS3DRenderer()
    cssRenderer.setSize(width, height)
    cssRenderer.domElement.style.position = 'absolute'
    cssRenderer.domElement.style.top = '0'
    cssRenderer.domElement.style.left = '0'
    cssRenderer.domElement.style.pointerEvents = 'none'
    cssHost.appendChild(cssRenderer.domElement)

    // Attach the Nov OS HTML element as a true 3D object in cssScene
    const cssObject = new CSS3DObject(screenEl)
    cssObject.visible = false
    cssScene.add(cssObject)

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

    // Dynamic screen plane bounds computed directly from gamer.glb's "Display" mesh front face
    const screenBounds = {
      ready: false,
      centerX: 0,
      centerY: 1.22,
      centerZ: -0.2,
      normalX: 0,
      normalZ: 1,
      yaw: 0,
      width: 2.34,
      height: 1.38,
    }

    // Load the user's real gamer.blend setup (exported to /models/desk/gamer.glb)
    loader.load('/models/desk/gamer.glb', (gltf) => {
      if (disposed) return
      const root = gltf.scene
      // Rotate so the monitor front faces +Z toward camera
      root.rotation.y = -Math.PI / 2
      root.updateMatrixWorld(true)

      const fullBox = new THREE.Box3().setFromObject(root)
      const fullCenter = new THREE.Vector3()
      fullBox.getCenter(fullCenter)

      // Place floor at y = 0 and center horizontally on X
      root.position.set(-fullCenter.x, -fullBox.min.y, -fullCenter.z)
      root.updateMatrixWorld(true)

      // Locate Display mesh for exact CSS3D screen mounting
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
        const dCenter = new THREE.Vector3()
        dBox.getCenter(dCenter)

        // Recenter desk horizontally on the Display's X so camera looks dead-center at monitor
        root.position.x += -dCenter.x
        root.updateMatrixWorld(true)

        const alignedBox = new THREE.Box3().setFromObject(displayMesh)
        const aSize = new THREE.Vector3()
        const aCenter = new THREE.Vector3()
        alignedBox.getSize(aSize)
        alignedBox.getCenter(aCenter)

        // Compute the true front-face plane normal & exact corner span of gamer.glb's Display mesh
        const meshRef = displayMesh as THREE.Mesh
        const posAttr = meshRef.geometry.getAttribute('position')
        const normAttr = meshRef.geometry.getAttribute('normal')
        const normalMat = new THREE.Matrix3().getNormalMatrix(meshRef.matrixWorld)
        const vTmp = new THREE.Vector3()
        const nTmp = new THREE.Vector3()
        const avgNormal = new THREE.Vector3()
        const frontVerts: THREE.Vector3[] = []

        if (posAttr && normAttr) {
          for (let i = 0; i < posAttr.count; i++) {
            nTmp.fromBufferAttribute(normAttr, i).applyMatrix3(normalMat).normalize()
            if (nTmp.z > 0.5) {
              avgNormal.add(nTmp)
              vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(meshRef.matrixWorld)
              frontVerts.push(vTmp.clone())
            }
          }
        }

        if (frontVerts.length >= 4 && avgNormal.lengthSq() > 0.0001) {
          avgNormal.normalize()
          // Project front vertices onto the horizontal tangent right vector so width matches the tilted bezel
          const up = new THREE.Vector3(0, 1, 0)
          const right = new THREE.Vector3().crossVectors(up, avgNormal).normalize()
          const faceCenter = new THREE.Vector3()
          let minU = Infinity
          let maxU = -Infinity
          let minY = Infinity
          let maxY = -Infinity
          let maxD = -Infinity

          for (const p of frontVerts) {
            faceCenter.add(p)
            const u = p.dot(right)
            if (u < minU) minU = u
            if (u > maxU) maxU = u
            if (p.y < minY) minY = p.y
            if (p.y > maxY) maxY = p.y
          }
          faceCenter.divideScalar(frontVerts.length)
          for (const p of frontVerts) {
            const d = p.clone().sub(faceCenter).dot(avgNormal)
            if (d > maxD) maxD = d
          }

          const planeCenter = faceCenter.clone().addScaledVector(avgNormal, maxD + 0.003)
          const targetW = (maxU - minU) * 1.0
          const targetH = (maxY - minY) * 1.0
          const virtualH = Math.round((VIRTUAL_W * targetH) / Math.max(targetW, 0.001))

          screenBounds.centerX = planeCenter.x
          screenBounds.centerY = planeCenter.y
          screenBounds.centerZ = planeCenter.z
          screenBounds.normalX = avgNormal.x
          screenBounds.normalZ = avgNormal.z
          screenBounds.yaw = Math.atan2(avgNormal.x, avgNormal.z)
          screenBounds.width = targetW
          screenBounds.height = targetH
          screenBounds.ready = true

          screenEl.style.width = `${VIRTUAL_W}px`
          screenEl.style.height = `${virtualH}px`
          cssObject.position.copy(planeCenter)
          cssObject.rotation.set(0, screenBounds.yaw, 0)
          cssObject.scale.set(targetW / VIRTUAL_W, targetH / virtualH, 1)
          cssObject.visible = true

          screenLight.position.copy(planeCenter).addScaledVector(avgNormal, 0.65)
        } else {
          // Fallback to AABB alignment
          const targetW = aSize.x
          const targetH = aSize.y
          const virtualH = Math.round((VIRTUAL_W * targetH) / Math.max(targetW, 0.001))

          screenBounds.centerX = aCenter.x
          screenBounds.centerY = aCenter.y
          screenBounds.centerZ = alignedBox.max.z + 0.003
          screenBounds.normalX = 0
          screenBounds.normalZ = 1
          screenBounds.yaw = 0
          screenBounds.width = targetW
          screenBounds.height = targetH
          screenBounds.ready = true

          screenEl.style.width = `${VIRTUAL_W}px`
          screenEl.style.height = `${virtualH}px`
          cssObject.position.set(screenBounds.centerX, screenBounds.centerY, screenBounds.centerZ)
          cssObject.rotation.set(0, 0, 0)
          cssObject.scale.set(targetW / VIRTUAL_W, targetH / virtualH, 1)
          cssObject.visible = true

          screenLight.position.set(aCenter.x, aCenter.y, alignedBox.max.z + 0.65)
        }

        // Darken original Display panel so there is no color bleed behind CSS3D
        meshRef.material = new THREE.MeshBasicMaterial({ color: '#05070a' })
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

    const onResize = () => {
      if (!webglHost) return
      const w = webglHost.clientWidth
      const h = Math.max(webglHost.clientHeight, 1)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
      cssRenderer.setSize(w, h)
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

      // Smoothly zoom camera along the Display mesh's exact normal so edges align dead-square
      const cy = screenBounds.centerY
      const cz = screenBounds.centerZ
      const distOut = Math.max(screenBounds.height * 1.95, 2.7)
      const distIn = Math.max(screenBounds.height * 1.24, 1.65)
      const dist = zoomedRef.current ? distIn : distOut
      const swayX = zoomedRef.current ? 0 : Math.sin(t * 0.45) * 0.045
      const targetX = screenBounds.centerX + screenBounds.normalX * dist + swayX
      const targetZ = cz + screenBounds.normalZ * dist
      const targetY = cy + (zoomedRef.current ? 0 : screenBounds.height * 0.14)
      const targetLookY = cy - (zoomedRef.current ? 0 : screenBounds.height * 0.12)

      camera.position.z += (targetZ - camera.position.z) * Math.min(1, dt * 6.5)
      camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 6.5)
      camera.position.x += (targetX - camera.position.x) * Math.min(1, dt * 4)
      camera.lookAt(screenBounds.centerX, targetLookY, cz)
      camera.updateMatrixWorld()

      // Energetic player-model hand mashing positioned over the keyboard below the monitor
      const armBaseY = cy - screenBounds.height * 0.66
      const armBaseZ = cz + screenBounds.height * 1.1
      const leftMash = Math.max(0, Math.sin(t * speed))
      const rightMash = Math.max(0, Math.sin(t * speed + Math.PI * 0.85))
      const wobbleL = Math.sin(t * 4.3) * 0.07
      const wobbleR = Math.cos(t * 4.7) * 0.07

      leftArmPivot.position.set(
        screenBounds.centerX - 0.36 + wobbleL,
        armBaseY + leftMash * 0.07,
        armBaseZ
      )
      leftArmPivot.rotation.set(
        0.16 + leftMash * 0.22,
        -0.22,
        -0.04 + Math.sin(t * speed * 0.5) * 0.05
      )

      rightArmPivot.position.set(
        screenBounds.centerX + 0.36 + wobbleR,
        armBaseY + rightMash * 0.07,
        armBaseZ
      )
      rightArmPivot.rotation.set(
        0.16 + rightMash * 0.22,
        0.22,
        0.04 - Math.cos(t * speed * 0.5) * 0.05
      )

      // Render both WebGL and CSS3D with the exact same camera so screen is locked in true 3D perspective
      renderer.render(scene, camera)
      cssRenderer.render(cssScene, camera)
    }
    animate()

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      cssScene.remove(cssObject)
      renderer.dispose()
      if (renderer.domElement.parentNode === webglHost) {
        webglHost.removeChild(renderer.domElement)
      }
      if (cssRenderer.domElement.parentNode === cssHost) {
        cssHost.removeChild(cssRenderer.domElement)
      }
    }
  }, [])

  return (
    <>
      <div ref={webglHostRef} className="fixed inset-0 z-0 pointer-events-none" />
      <div ref={cssHostRef} className="fixed inset-0 z-10 pointer-events-none overflow-hidden" />
      {screenElRef.current && createPortal(children, screenElRef.current)}
    </>
  )
}
