import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { NvloInstanceData, Vec3, collectParts } from '../core/Instance'
import { NvloDocument } from '../core/NvloFormat'
import { buildPartMesh, syncMeshFromInstance } from './PartMesh'
import { SkyEnvironment, LightingPreset } from './SkyEnvironment'
import {
  TerrainSurface,
  type TerrainGenerateConfig,
  type TerrainPaintMaterial,
  type TerrainSculptTool,
} from './TerrainMesh'
import { PhysicsWorld } from '../runtime/PhysicsWorld'
import { CharacterController, applyAreaWeightedNormals, attachStandardFace } from '../runtime/CharacterController'
import { ScriptRuntime } from '../runtime/ScriptRuntime'

export type StudioTool = 'select' | 'move' | 'scale' | 'rotate'

export interface ViewportCallbacks {
  onSelect: (id: string | null) => void
  onTransformCommit: (id: string, pos: Vec3, rot: Vec3, size: Vec3) => void
  onMetrics: (fps: number, partCount: number) => void
  onLog?: (msg: string, level?: 'info' | 'warn' | 'error') => void
  onContextMenu?: (id: string, clientX: number, clientY: number) => void
  onTerrainRegionChange?: (size: Vec3, position: Vec3) => void
  onUiChange?: () => void
}

export class NoveloViewport {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private composer: EffectComposer
  private bloomPass: UnrealBloomPass
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private orbit: OrbitControls
  private gizmo: TransformControls
  private sky: SkyEnvironment
  private selectionBox: THREE.BoxHelper | null = null
  private gridHelper: THREE.GridHelper

  private meshes = new Map<string, THREE.Mesh>()
  private rigModels = new Map<string, THREE.Group>()
  private doc: NvloDocument | null = null
  private selectedId: string | null = null
  private currentTool: StudioTool = 'select'
  private snapEnabled = true
  private moveSnap = 1
  private rotateSnapDeg = 45

  private callbacks: ViewportCallbacks
  private rafId = 0
  private lastTime = performance.now()
  private fpsFrames = 0
  private fpsLast = performance.now()
  private keysPressed = new Set<string>()
  private rightMouseDown = false
  private raycaster = new THREE.Raycaster()
  private pointerDownPos = new THREE.Vector2()
  private draggingPartId: string | null = null
  private dragStartPos = new THREE.Vector3()
  private dragOffsetXZ = new THREE.Vector2()
  private dragHasMoved = false

  // Terrain system
  private terrain = new TerrainSurface()
  private terrainPreviewBox: THREE.Group | null = null
  private terrainBrushRing: THREE.Mesh | null = null
  private terrainEditActive = false
  private terrainSculptTool: TerrainSculptTool = 'add'
  private terrainBrushRadius = 8
  private terrainBrushStrength = 0.8
  private terrainPaintMaterial: TerrainPaintMaterial = 'Grass'
  private isSculptingTerrain = false

  // Runtime subsystems
  private isPlaying = false
  private isPaused = false
  private pendingStepFrame = false
  private physics: PhysicsWorld
  private character: CharacterController | null = null
  private scripts = new ScriptRuntime()
  private npcMoveTargets = new Map<string, { target: THREE.Vector3; speed: number }>()
  public onScriptPlayerDamage?: (amount: number) => void
  private resizeObserver: ResizeObserver
  private flyVelocity = new THREE.Vector3()
  private targetZoomDist = 34
  private smoothZoomDist = 34
  private shiftLock = false
  private shiftYaw = 0
  private shiftPitch = 0.28
  private shiftShoulderOffset = 0
  private nativeCursorLocked = false
  private pollingCursor = false
  private isTauriEnv = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
  private statsVisible = false
  private statsEl: HTMLDivElement

  constructor(container: HTMLElement, callbacks: ViewportCallbacks) {
    this.container = container
    this.callbacks = callbacks

    this.scene = new THREE.Scene()
    const w = Math.max(1, container.clientWidth)
    const h = Math.max(1, container.clientHeight)
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 1200)
    this.camera.position.set(24, 18, 28)

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(w, h)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.0
    container.appendChild(this.renderer.domElement)

    // Subtle post-processing (gentle HDR highlight bloom + ACES Output) with 4x MSAA
    const msaaTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: this.renderer.capabilities.isWebGL2 ? 4 : 0,
    })
    this.composer = new EffectComposer(this.renderer, msaaTarget)
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.composer.setSize(w, h)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.06, 0.35, 1.4)
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(new OutputPass())

    this.sky = new SkyEnvironment(this.scene, this.renderer)
    this.physics = new PhysicsWorld((a, b) => this.scripts.emitTouch(a, b))
    this.scene.add(this.terrain.group)

    // Studio Grid
    this.gridHelper = new THREE.GridHelper(240, 120, '#ffffff', '#ffffff')
    const gridMats = Array.isArray(this.gridHelper.material) ? this.gridHelper.material : [this.gridHelper.material]
    gridMats.forEach((m) => {
      m.transparent = true
      m.opacity = 0.14
    })
    this.gridHelper.position.y = 0.02
    this.scene.add(this.gridHelper)

    // Orbit Controls (rotate ONLY with right-click hold, pan with middle mouse)
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement)
    this.orbit.enableDamping = true
    this.orbit.dampingFactor = 0.08
    this.orbit.enablePan = true
    this.orbit.enableZoom = false
    this.orbit.minDistance = 2
    this.orbit.maxDistance = 240
    this.orbit.minPolarAngle = 0.08
    this.orbit.maxPolarAngle = Math.PI - 0.08
    this.orbit.mouseButtons = {
      LEFT: undefined as any,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    }
    this.orbit.target.set(0, 2, 0)
    this.smoothZoomDist = this.camera.position.distanceTo(this.orbit.target)
    this.targetZoomDist = this.smoothZoomDist
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: false })

    // F3 Performance Statistics HUD
    this.statsEl = document.createElement('div')
    this.statsEl.style.cssText =
      'position:absolute;top:10px;right:10px;z-index:60;pointer-events:none;display:none;' +
      'background:rgba(10,10,12,0.82);backdrop-filter:blur(10px);' +
      'border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:10px 12px;' +
      'font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.55;' +
      'color:#e5e7eb;min-width:210px;box-shadow:0 8px 24px rgba(0,0,0,0.45);'
    this.container.appendChild(this.statsEl)

    // Transform Gizmos
    this.gizmo = new TransformControls(this.camera, this.renderer.domElement)
    this.gizmo.addEventListener('dragging-changed', (event: any) => {
      this.orbit.enabled = !event.value
      if (!event.value && this.terrainPreviewBox && this.gizmo.object === this.terrainPreviewBox) {
        const box = this.terrainPreviewBox
        const newSize: Vec3 = [
          Math.max(4, Math.round(box.scale.x)),
          Math.max(2, Math.round(box.scale.y)),
          Math.max(4, Math.round(box.scale.z)),
        ]
        const newPos: Vec3 = [
          Math.round(box.position.x),
          Math.round(box.position.y - newSize[1] * 0.5),
          Math.round(box.position.z),
        ]
        this.callbacks.onTerrainRegionChange?.(newSize, newPos)
        return
      }
      if (!event.value && this.selectedId) {
        const mesh = this.meshes.get(this.selectedId) ?? this.rigModels.get(this.selectedId)
        if (mesh) {
          const pos: Vec3 = [
            Number(mesh.position.x.toFixed(2)),
            Number(mesh.position.y.toFixed(2)),
            Number(mesh.position.z.toFixed(2)),
          ]
          const rot: Vec3 = [
            Number(THREE.MathUtils.radToDeg(mesh.rotation.x).toFixed(1)),
            Number(THREE.MathUtils.radToDeg(mesh.rotation.y).toFixed(1)),
            Number(THREE.MathUtils.radToDeg(mesh.rotation.z).toFixed(1)),
          ]
          const size: Vec3 = [
            Number(mesh.scale.x.toFixed(2)),
            Number(mesh.scale.y.toFixed(2)),
            Number(mesh.scale.z.toFixed(2)),
          ]
          this.callbacks.onTransformCommit(this.selectedId, pos, rot, size)
        }
      }
    })
    this.gizmo.addEventListener('objectChange', () => {
      if (this.terrainPreviewBox && this.gizmo.object === this.terrainPreviewBox) {
        const box = this.terrainPreviewBox
        box.scale.set(
          Math.max(4, box.scale.x),
          Math.max(2, box.scale.y),
          Math.max(4, box.scale.z),
        )
        const newSize: Vec3 = [
          Math.round(box.scale.x),
          Math.round(box.scale.y),
          Math.round(box.scale.z),
        ]
        const newPos: Vec3 = [
          Math.round(box.position.x),
          Math.round(box.position.y - newSize[1] * 0.5),
          Math.round(box.position.z),
        ]
        this.callbacks.onTerrainRegionChange?.(newSize, newPos)
        return
      }
      if (this.selectionBox) this.selectionBox.update()
    })
    this.scene.add(this.gizmo.getHelper())

    // Input Events
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown)
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp)
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('mousemove', this.onMouseMove)
    document.addEventListener('pointerlockchange', this.onPointerLockChange)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)

    this.resizeObserver = new ResizeObserver(() => this.handleResize())
    this.resizeObserver.observe(container)

    this.animate()
  }

  public loadDocument(doc: NvloDocument): void {
    this.doc = doc
    this.sky.applyPreset(doc.lighting.preset)

    for (const mesh of this.meshes.values()) {
      this.scene.remove(mesh)
      mesh.geometry.dispose()
    }
    this.meshes.clear()
    for (const rig of this.rigModels.values()) {
      this.scene.remove(rig)
    }
    this.rigModels.clear()
    this.gizmo.detach()

    const parts = collectParts(doc.root)
    for (const p of parts) {
      const mesh = buildPartMesh(p)
      this.scene.add(mesh)
      this.meshes.set(p.id, mesh)
    }

    const syncRigTree = (node: NvloInstanceData) => {
      if (node.className === 'Model' && typeof node.properties?.RigModelUrl === 'string') {
        this.syncRigModel(node)
      }
      for (const c of node.children || []) syncRigTree(c)
    }
    syncRigTree(doc.root)

    if (this.selectedId && (this.meshes.has(this.selectedId) || this.rigModels.has(this.selectedId))) {
      this.selectInstance(this.selectedId)
    } else {
      this.selectInstance(null)
    }

    // No character in edit mode
    if (!this.isPlaying && this.character) {
      this.scene.remove(this.character.group)
      this.character = null
    }
  }

  public captureThumbnail(width = 320, height = 200): string | null {
    try {
      this.composer.render()
      const src = this.renderer.domElement
      if (!src.width || !src.height) return null
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      const srcAspect = src.width / src.height
      const dstAspect = width / height
      let sx = 0
      let sy = 0
      let sw = src.width
      let sh = src.height
      if (srcAspect > dstAspect) {
        sw = src.height * dstAspect
        sx = (src.width - sw) / 2
      } else {
        sh = src.width / dstAspect
        sy = (src.height - sh) / 2
      }
      ctx.drawImage(src, sx, sy, sw, sh, 0, 0, width, height)
      return canvas.toDataURL('image/jpeg', 0.75)
    } catch {
      return null
    }
  }

  public setLightingPreset(preset: LightingPreset): void {
    if (this.doc) this.doc.lighting.preset = preset
    this.sky.applyPreset(preset)
  }

  private getSelectableObjects(): THREE.Object3D[] {
    return [...this.meshes.values(), ...this.rigModels.values()]
  }

  public syncRigModel(inst: NvloInstanceData): void {
    const pos = (inst.properties?.Position as Vec3) || [0, 0, 0]
    const rot = (inst.properties?.Rotation as Vec3) || [0, 0, 0]
    const scale = (inst.properties?.Size as Vec3) || [1, 1, 1]
    const existing = this.rigModels.get(inst.id)
    if (existing) {
      existing.position.set(pos[0], pos[1], pos[2])
      existing.rotation.set(
        THREE.MathUtils.degToRad(rot[0]),
        THREE.MathUtils.degToRad(rot[1]),
        THREE.MathUtils.degToRad(rot[2]),
      )
      existing.scale.set(scale[0], scale[1], scale[2])
      if (this.selectionBox && this.selectedId === inst.id) {
        this.selectionBox.update()
      }
      return
    }

    const group = new THREE.Group()
    group.name = inst.name
    group.userData.instanceId = inst.id
    group.position.set(pos[0], pos[1], pos[2])
    group.rotation.set(
      THREE.MathUtils.degToRad(rot[0]),
      THREE.MathUtils.degToRad(rot[1]),
      THREE.MathUtils.degToRad(rot[2]),
    )
    group.scale.set(scale[0], scale[1], scale[2])
    this.scene.add(group)
    this.rigModels.set(inst.id, group)

    const url = String(inst.properties?.RigModelUrl || '/models/Novelo_Player.glb')
    const loader = new GLTFLoader()
    loader.load(
      url,
      (gltf) => {
        if (!this.rigModels.has(inst.id)) return
        const model = gltf.scene
        model.traverse((obj) => {
          obj.userData.instanceId = inst.id
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh
            mesh.castShadow = true
            mesh.receiveShadow = false
            applyAreaWeightedNormals(mesh.geometry)
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
            for (const m of mats) {
              if (m instanceof THREE.MeshPhysicalMaterial) {
                m.clearcoat = 0
                m.roughness = 0.52
                m.needsUpdate = true
              } else if (m instanceof THREE.MeshStandardMaterial) {
                m.roughness = 0.52
                m.needsUpdate = true
              }
            }
          }
        })

        const box = new THREE.Box3().setFromObject(model)
        const size = new THREE.Vector3()
        box.getSize(size)
        if (size.y > 0.001) {
          const scale = 4.7 / size.y
          model.scale.setScalar(scale)
          model.updateMatrixWorld(true)
          const scaledBox = new THREE.Box3().setFromObject(model)
          model.position.y -= scaledBox.min.y
        }

        group.add(model)
        attachStandardFace(model)
        if (gltf.animations && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model)
          const idleClip = gltf.animations.find((a) => /idle/i.test(a.name)) || gltf.animations[0]
          const walkClip = gltf.animations.find((a) => /walk|run/i.test(a.name))
          const idleAction = idleClip ? mixer.clipAction(idleClip) : undefined
          const walkAction = walkClip ? mixer.clipAction(walkClip) : undefined
          idleAction?.play()
          group.userData.npcAnim = { mixer, idleAction, walkAction, walking: false }
        }
        if (this.selectedId === inst.id) {
          this.selectInstance(inst.id)
        }
      },
      undefined,
      (err) => {
        console.warn('[Novelo Engine] Failed to load rig model:', err)
      },
    )
  }

  public syncPart(inst: NvloInstanceData): void {
    if (
      inst.className === 'ScreenGui' ||
      inst.className === 'Frame' ||
      inst.className === 'TextLabel' ||
      inst.className === 'TextButton' ||
      inst.className === 'ImageLabel' ||
      inst.className === 'ImageButton' ||
      inst.className === 'TextBox' ||
      inst.className === 'ScrollingFrame'
    ) {
      this.callbacks.onUiChange?.()
      return
    }
    let mesh = this.meshes.get(inst.id)
    if (!mesh) {
      mesh = buildPartMesh(inst)
      this.scene.add(mesh)
      this.meshes.set(inst.id, mesh)
    } else {
      syncMeshFromInstance(mesh, inst)
    }
    if (this.selectionBox && this.selectedId === inst.id) {
      this.selectionBox.update()
    }
  }

  public removePart(id: string): void {
    const mesh = this.meshes.get(id)
    if (mesh) {
      this.scene.remove(mesh)
      mesh.geometry.dispose()
      this.meshes.delete(id)
    }
    const rig = this.rigModels.get(id)
    if (rig) {
      this.scene.remove(rig)
      this.rigModels.delete(id)
    }
    if (this.selectedId === id) {
      this.selectInstance(null)
    }
  }

  public selectInstance(id: string | null): void {
    this.selectedId = id
    if (this.selectionBox) {
      this.scene.remove(this.selectionBox)
      this.selectionBox.dispose()
      this.selectionBox = null
    }
    this.gizmo.detach()

    if (!id || this.isPlaying) return
    const targetObj = this.meshes.get(id) ?? this.rigModels.get(id)
    if (!targetObj) return

    this.selectionBox = new THREE.BoxHelper(targetObj, '#ffffff')
    this.scene.add(this.selectionBox)

    if (this.currentTool !== 'select') {
      this.gizmo.attach(targetObj)
      this.applyGizmoMode()
    }
  }

  public setTool(tool: StudioTool): void {
    this.currentTool = tool
    if (this.terrainPreviewBox && !this.isPlaying && !this.selectedId) {
      this.gizmo.attach(this.terrainPreviewBox)
      this.gizmo.setMode(tool === 'move' ? 'translate' : 'scale')
      return
    }
    if (tool === 'select' || !this.selectedId || this.isPlaying) {
      if (this.terrainPreviewBox && !this.isPlaying) {
        this.gizmo.attach(this.terrainPreviewBox)
        this.gizmo.setMode('scale')
        return
      }
      this.gizmo.detach()
      return
    }
    const mesh = this.meshes.get(this.selectedId)
    if (mesh) {
      this.gizmo.attach(mesh)
      this.applyGizmoMode()
    }
  }

  public setSnapping(enabled: boolean, moveStuds = 1, rotateDeg = 45): void {
    this.snapEnabled = enabled
    this.moveSnap = moveStuds
    this.rotateSnapDeg = rotateDeg
    this.applyGizmoMode()
  }

  public focusSelected(): void {
    if (!this.selectedId) return
    const mesh = this.meshes.get(this.selectedId)
    if (!mesh) return
    this.orbit.target.copy(mesh.position)
    this.camera.position.copy(mesh.position).add(new THREE.Vector3(12, 8, 12))
    this.targetZoomDist = this.camera.position.distanceTo(this.orbit.target)
    this.smoothZoomDist = this.targetZoomDist
  }

  public generateTerrain(cfg: TerrainGenerateConfig): void {
    this.terrain.generate(cfg)
  }

  public clearTerrain(): void {
    this.terrain.clear()
  }

  public setTerrainPreviewBox(visible: boolean, size: Vec3 = [96, 28, 76], position: Vec3 = [0, 0, 0]): void {
    if (this.terrainPreviewBox) {
      if (this.gizmo.object === this.terrainPreviewBox) {
        this.gizmo.detach()
      }
      this.scene.remove(this.terrainPreviewBox)
      this.terrainPreviewBox.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose()
        if ((obj as THREE.Mesh).material) ((obj as THREE.Mesh).material as THREE.Material).dispose()
      })
      this.terrainPreviewBox = null
    }
    if (!visible) return

    const group = new THREE.Group()
    const boxGeom = new THREE.BoxGeometry(1, 1, 1)
    const fillMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    })
    const fillMesh = new THREE.Mesh(boxGeom, fillMat)
    const edges = new THREE.EdgesGeometry(boxGeom)
    const lineMat = new THREE.LineBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.55,
    })
    const wireframe = new THREE.LineSegments(edges, lineMat)
    group.add(fillMesh)
    group.add(wireframe)
    group.scale.set(Math.max(4, size[0]), Math.max(2, size[1]), Math.max(4, size[2]))
    group.position.set(position[0], position[1] + size[1] * 0.5, position[2])
    this.terrainPreviewBox = group
    this.scene.add(group)

    if (!this.isPlaying) {
      this.gizmo.attach(group)
      this.gizmo.setMode(this.currentTool === 'move' ? 'translate' : 'scale')
      this.gizmo.setTranslationSnap(this.snapEnabled ? this.moveSnap : null)
      this.gizmo.setScaleSnap(this.snapEnabled ? 0.25 : null)
    }
  }

  public setTerrainSculptMode(
    active: boolean,
    tool: TerrainSculptTool = 'add',
    radius = 8,
    strength = 0.8,
    paintMat: TerrainPaintMaterial = 'Grass',
  ): void {
    this.terrainEditActive = active
    this.terrainSculptTool = tool
    this.terrainBrushRadius = radius
    this.terrainBrushStrength = strength
    this.terrainPaintMaterial = paintMat

    if (!active && this.terrainBrushRing) {
      this.terrainBrushRing.visible = false
    }
    if (active && !this.terrainBrushRing) {
      const ringGeom = new THREE.RingGeometry(0.88, 1.0, 40)
      ringGeom.rotateX(-Math.PI / 2)
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthTest: false,
      })
      this.terrainBrushRing = new THREE.Mesh(ringGeom, ringMat)
      this.terrainBrushRing.visible = false
      this.scene.add(this.terrainBrushRing)
    }
    if (this.terrainBrushRing) {
      this.terrainBrushRing.scale.set(radius, 1, radius)
    }
  }

  public startPlay(): void {
    if (this.isPlaying || !this.doc) return
    this.isPlaying = true
    this.isPaused = false
    this.pendingStepFrame = false
    this.gizmo.detach()
    if (this.selectionBox) {
      this.scene.remove(this.selectionBox)
      this.selectionBox = null
    }
    this.gridHelper.visible = false

    const parts = collectParts(this.doc.root)
    this.physics.init(parts, this.meshes, 62)

    const spawn = parts.find((p) => p.className === 'SpawnLocation' || p.properties.IsSpawn)
    const spawnPos = (spawn?.properties.Position as Vec3) || [0, 2, 0]

    if (this.character) {
      this.scene.remove(this.character.group)
    }
    this.character = new CharacterController(spawnPos)
    this.scene.add(this.character.group)

    this.orbit.target.copy(this.character.group.position).add(new THREE.Vector3(0, 2.5, 0))
    this.camera.position.copy(this.character.group.position).add(new THREE.Vector3(0, 7, 15))
    this.targetZoomDist = this.camera.position.distanceTo(this.orbit.target)
    this.smoothZoomDist = this.targetZoomDist

    this.npcMoveTargets.clear()
    this.scripts.setNpcHooks({
      onNpcMoveTo: (rigId, target, speed) => {
        this.npcMoveTargets.set(rigId, {
          target: new THREE.Vector3(target[0], target[1], target[2]),
          speed: Math.max(0.1, speed),
        })
      },
      getPlayerPosition: () =>
        this.character
          ? [
              this.character.group.position.x,
              this.character.group.position.y,
              this.character.group.position.z,
            ]
          : [0, 4, 0],
      onPlayerDamage: (amount) => {
        this.onScriptPlayerDamage?.(amount)
      },
      getPlayerWalkSpeed: () => (this.character ? this.character.walkSpeed : 16),
      setPlayerWalkSpeed: (speed) => {
        if (this.character) this.character.walkSpeed = speed
      },
    })

    this.scripts.start(
      this.doc,
      (inst) => this.syncPart(inst),
      (msg, lvl) => this.callbacks.onLog?.(msg, lvl),
    )
    this.callbacks.onLog?.('[Novelo Engine] Play Test started — WASD + Shift + Space', 'info')
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused
  }

  public stepFrame(): void {
    if (this.isPlaying && this.isPaused) {
      this.pendingStepFrame = true
    }
  }

  public runScriptSnippet(source: string, scriptNode: NvloInstanceData | null = null): void {
    if (!this.doc) return
    this.scripts.runSnippet(
      source,
      this.doc,
      (inst) => this.syncPart(inst),
      (msg, lvl) => this.callbacks.onLog?.(msg, lvl),
      scriptNode,
    )
  }

  public triggerGuiClick(instanceId: string): void {
    this.scripts.emitGuiClick(instanceId)
  }

  public triggerGuiHover(instanceId: string, entered: boolean): void {
    this.scripts.emitGuiHover(instanceId, entered)
  }

  public triggerTextBoxFocusLost(instanceId: string, enterPressed: boolean): void {
    this.scripts.emitTextBoxFocusLost(instanceId, enterPressed)
  }

  public stopPlay(): void {
    if (!this.isPlaying) return
    this.isPlaying = false
    this.isPaused = false
    this.pendingStepFrame = false
    this.setShiftLock(false)
    this.npcMoveTargets.clear()
    this.scripts.stop()
    this.gridHelper.visible = true
    if (this.character) {
      this.scene.remove(this.character.group)
      this.character = null
    }
    if (this.doc) {
      this.loadDocument(this.doc)
    }
    this.callbacks.onLog?.('[Novelo Engine] Play Test stopped — Edit world restored', 'info')
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId)
    this.scripts.stop()
    this.resizeObserver.disconnect()
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown)
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp)
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu)
    this.renderer.domElement.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('mousemove', this.onMouseMove)
    document.removeEventListener('pointerlockchange', this.onPointerLockChange)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.gizmo.dispose()
    this.orbit.dispose()
    this.terrain.clear()
    this.setTerrainPreviewBox(false)
    this.sky.dispose()
    this.composer.dispose()
    this.renderer.dispose()
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement)
    }
    if (this.statsEl.parentElement === this.container) {
      this.container.removeChild(this.statsEl)
    }
  }

  private applyGizmoMode(): void {
    if (this.currentTool === 'move') this.gizmo.setMode('translate')
    else if (this.currentTool === 'rotate') this.gizmo.setMode('rotate')
    else if (this.currentTool === 'scale') this.gizmo.setMode('scale')

    this.gizmo.setTranslationSnap(this.snapEnabled ? this.moveSnap : null)
    this.gizmo.setRotationSnap(this.snapEnabled ? THREE.MathUtils.degToRad(this.rotateSnapDeg) : null)
    this.gizmo.setScaleSnap(this.snapEnabled ? 0.5 : null)
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.composer.setSize(w, h)
    this.bloomPass.setSize(w, h)
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault()
  }

  private isInstanceLocked(id: string): boolean {
    if (!this.doc) return false
    const stack = [this.doc.root]
    while (stack.length > 0) {
      const node = stack.pop()!
      if (node.id === id) return Boolean(node.properties?.Locked)
      if (node.children) stack.push(...node.children)
    }
    return false
  }

  private commitMeshTransform(id: string, mesh: THREE.Mesh): void {
    const pos: Vec3 = [
      Number(mesh.position.x.toFixed(2)),
      Number(mesh.position.y.toFixed(2)),
      Number(mesh.position.z.toFixed(2)),
    ]
    const rot: Vec3 = [
      Number(THREE.MathUtils.radToDeg(mesh.rotation.x).toFixed(1)),
      Number(THREE.MathUtils.radToDeg(mesh.rotation.y).toFixed(1)),
      Number(THREE.MathUtils.radToDeg(mesh.rotation.z).toFixed(1)),
    ]
    const size: Vec3 = [
      Number(mesh.scale.x.toFixed(2)),
      Number(mesh.scale.y.toFixed(2)),
      Number(mesh.scale.z.toFixed(2)),
    ]
    this.callbacks.onTransformCommit(id, pos, rot, size)
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.set(e.clientX, e.clientY)
    if (e.button === 2) {
      this.rightMouseDown = true
      if (this.isTauriEnv && !this.shiftLock) {
        this.shiftYaw = this.orbit.getAzimuthalAngle()
        this.shiftPitch = Math.PI / 2 - this.orbit.getPolarAngle()
        this.orbit.enabled = false
        this.nativeCursorLocked = true
        import('@tauri-apps/api/core')
          .then(({ invoke }) => invoke('begin_cursor_lock'))
          .catch(() => {})
      }
      return
    }

    if (!this.isPlaying && e.button === 0) {
      if (this.terrainEditActive && this.terrain.mesh) {
        const rect = this.renderer.domElement.getBoundingClientRect()
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1,
        )
        this.raycaster.setFromCamera(ndc, this.camera)
        const terrainHits = this.raycaster.intersectObject(this.terrain.mesh, false)
        if (terrainHits.length > 0) {
          this.isSculptingTerrain = true
          this.orbit.enabled = false
          this.terrain.sculptAt(
            terrainHits[0].point,
            this.terrainSculptTool,
            this.terrainBrushRadius,
            this.terrainBrushStrength,
            this.terrainPaintMaterial,
          )
          return
        }
      }

      // Let TransformControls handle gizmo axis drags without hijacking
      if (this.gizmo.axis || this.gizmo.dragging) return

      const rect = this.renderer.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
      this.raycaster.setFromCamera(ndc, this.camera)
      const hits = this.raycaster.intersectObjects(this.getSelectableObjects(), true)
      if (hits.length > 0) {
        const hit = hits[0]
        const id = hit.object.userData.instanceId as string | undefined
        if (id) {
          this.selectInstance(id)
          this.callbacks.onSelect(id)
          if (!this.isInstanceLocked(id)) {
            const mesh = this.meshes.get(id)
            if (mesh) {
              this.draggingPartId = id
              this.dragHasMoved = false
              this.dragStartPos.copy(mesh.position)
              this.dragOffsetXZ.set(mesh.position.x - hit.point.x, mesh.position.z - hit.point.z)
              this.orbit.enabled = false
              this.renderer.domElement.style.cursor = 'grabbing'
            }
          }
        }
      }
    }
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (this.terrainEditActive && !this.isPlaying && this.terrain.mesh) {
      const rect = this.renderer.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
      this.raycaster.setFromCamera(ndc, this.camera)
      const terrainHits = this.raycaster.intersectObject(this.terrain.mesh, false)
      if (terrainHits.length > 0) {
        const pt = terrainHits[0].point
        if (this.terrainBrushRing) {
          this.terrainBrushRing.visible = true
          this.terrainBrushRing.position.set(pt.x, pt.y + 0.15, pt.z)
        }
        if (this.isSculptingTerrain) {
          this.terrain.sculptAt(
            pt,
            this.terrainSculptTool,
            this.terrainBrushRadius,
            this.terrainBrushStrength,
            this.terrainPaintMaterial,
          )
        }
      } else if (this.terrainBrushRing) {
        this.terrainBrushRing.visible = false
      }
      if (this.isSculptingTerrain) return
    }

    if (!this.draggingPartId || this.isPlaying) return
    const mesh = this.meshes.get(this.draggingPartId) ?? this.rigModels.get(this.draggingPartId)
    if (!mesh) return

    if (!this.dragHasMoved) {
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y)
      if (dist <= 4) return
      this.dragHasMoved = true
    }

    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(ndc, this.camera)

    const otherMeshes = Array.from(this.meshes.values()).filter(
      (m) => m.userData.instanceId !== this.draggingPartId,
    )
    const otherHits = this.raycaster.intersectObjects(otherMeshes, false)

    let targetX = mesh.position.x
    let targetY = this.dragStartPos.y
    let targetZ = mesh.position.z

    if (otherHits.length > 0) {
      const targetHit = otherHits[0]
      targetX = targetHit.point.x
      targetZ = targetHit.point.z
      const worldNormal = targetHit.face
        ? targetHit.face.normal.clone().transformDirection(targetHit.object.matrixWorld)
        : new THREE.Vector3(0, 1, 0)
      if (worldNormal.y > 0.5) {
        targetY = targetHit.point.y + mesh.scale.y * 0.5
      } else {
        targetY = this.dragStartPos.y
      }
    } else {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.dragStartPos.y)
      const intersectPt = new THREE.Vector3()
      if (this.raycaster.ray.intersectPlane(plane, intersectPt)) {
        targetX = intersectPt.x + this.dragOffsetXZ.x
        targetZ = intersectPt.z + this.dragOffsetXZ.y
      }
    }

    if (this.snapEnabled && this.moveSnap > 0) {
      targetX = Math.round(targetX / this.moveSnap) * this.moveSnap
      targetZ = Math.round(targetZ / this.moveSnap) * this.moveSnap
    }

    mesh.position.set(targetX, targetY, targetZ)
    if (this.selectionBox) this.selectionBox.update()
  }

  private onPointerUp = (e: PointerEvent): void => {
    if (e.button === 2) {
      this.rightMouseDown = false
      if (this.nativeCursorLocked) {
        this.nativeCursorLocked = false
        import('@tauri-apps/api/core')
          .then(({ invoke }) => invoke('end_cursor_lock'))
          .catch(() => {})
        if (!this.shiftLock) {
          this.orbit.enabled = true
          this.orbit.update()
        }
      }
      if (!this.isPlaying) {
        const rightDist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y)
        if (rightDist <= 4) {
          const rect = this.renderer.domElement.getBoundingClientRect()
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1,
          )
          this.raycaster.setFromCamera(ndc, this.camera)
          const hits = this.raycaster.intersectObjects(this.getSelectableObjects(), true)
          if (hits.length > 0) {
            const id = hits[0].object.userData.instanceId as string | undefined
            if (id) {
              this.selectInstance(id)
              this.callbacks.onSelect(id)
              this.callbacks.onContextMenu?.(id, e.clientX, e.clientY)
            }
          }
        }
      }
      return
    }
    if (e.button === 0 && this.isSculptingTerrain) {
      this.isSculptingTerrain = false
      if (!this.shiftLock) {
        this.orbit.enabled = true
      }
      return
    }
    if (e.button === 0 && this.draggingPartId) {
      const id = this.draggingPartId
      const moved = this.dragHasMoved
      this.draggingPartId = null
      this.dragHasMoved = false
      if (!this.shiftLock) {
        this.orbit.enabled = true
      }
      this.renderer.domElement.style.cursor = 'default'
      if (moved) {
        const mesh = this.meshes.get(id)
        if (mesh) this.commitMeshTransform(id, mesh)
        return
      }
    }
    if (this.isPlaying || e.button !== 0 || this.gizmo.dragging) return
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y)
    if (dist > 5) return

    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(ndc, this.camera)
    const hits = this.raycaster.intersectObjects(this.getSelectableObjects(), true)
    if (hits.length > 0) {
      const id = hits[0].object.userData.instanceId as string | undefined
      this.selectInstance(id ?? null)
      this.callbacks.onSelect(id ?? null)
    } else {
      this.selectInstance(null)
      this.callbacks.onSelect(null)
    }
  }

  private setShiftLock(enabled: boolean): void {
    this.shiftLock = enabled
    if (enabled) {
      this.shiftYaw = this.orbit.getAzimuthalAngle()
      this.shiftPitch = Math.PI / 2 - this.orbit.getPolarAngle()
      this.orbit.enabled = false
      this.renderer.domElement.style.cursor = 'crosshair'
      try {
        this.renderer.domElement.requestPointerLock?.()
      } catch {
        // fallback if pointer lock blocked
      }
    } else {
      this.orbit.enabled = true
      this.renderer.domElement.style.cursor = 'default'
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.()
      }
    }
  }

  private onPointerLockChange = (): void => {
    if (this.shiftLock && document.pointerLockElement !== this.renderer.domElement) {
      // User pressed Esc to exit pointer lock
      this.setShiftLock(false)
    }
  }

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.isPlaying || !this.shiftLock) return
    this.shiftYaw -= e.movementX * 0.0032
    this.shiftPitch = THREE.MathUtils.clamp(this.shiftPitch + e.movementY * 0.0032, -1.45, 1.45)
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'F3') {
      e.preventDefault()
      if (!e.repeat) {
        this.statsVisible = !this.statsVisible
        this.statsEl.style.display = this.statsVisible ? 'block' : 'none'
      }
      return
    }
    if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return
    this.keysPressed.add(e.code)
    if (this.isPlaying && !e.repeat && (e.code === 'ShiftLeft' || e.code === 'ShiftRight')) {
      this.setShiftLock(!this.shiftLock)
    }
    if (!this.isPlaying && e.code === 'KeyF') {
      this.focusSelected()
    }
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault()
    const factor = Math.exp(e.deltaY * 0.0014)
    this.targetZoomDist = THREE.MathUtils.clamp(this.targetZoomDist * factor, 2, 220)
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.code)
  }

  private stepStudioFlyCamera(dt: number): void {
    const isFast = this.keysPressed.has('ShiftLeft') || this.keysPressed.has('ShiftRight')
    const zoomScale = THREE.MathUtils.clamp(this.smoothZoomDist / 28, 0.45, 2.6)
    const maxSpeed = (isFast ? 62 : 28) * zoomScale

    const forward = new THREE.Vector3()
    this.camera.getWorldDirection(forward)
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()
    const wish = new THREE.Vector3()

    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) wish.add(forward)
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) wish.sub(forward)
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) wish.add(right)
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) wish.sub(right)
    if (this.keysPressed.has('KeyE') || this.keysPressed.has('Space')) wish.y += 1
    if (this.keysPressed.has('KeyQ') || this.keysPressed.has('KeyC')) wish.y -= 1

    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(maxSpeed)
    const accel = 1 - Math.exp(-(wish.lengthSq() > 0 ? 12 : 10) * dt)
    this.flyVelocity.lerp(wish, accel)

    if (this.flyVelocity.lengthSq() > 0.0001) {
      const delta = this.flyVelocity.clone().multiplyScalar(dt)
      this.camera.position.add(delta)
      this.orbit.target.add(delta)
    }
  }

  private stepNpcRigs(dt: number): void {
    const playerPos = this.character?.group.position
    const parts = this.doc ? collectParts(this.doc.root) : []
    const boxes: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }[] = []
    for (const p of parts) {
      if (p.properties?.CanCollide === false) continue
      const m = this.meshes.get(p.id)
      if (!m) continue
      const pos = m.position
      const half = m.scale
      boxes.push({
        minX: pos.x - half.x * 0.5,
        maxX: pos.x + half.x * 0.5,
        minY: pos.y - half.y * 0.5,
        maxY: pos.y + half.y * 0.5,
        minZ: pos.z - half.z * 0.5,
        maxZ: pos.z + half.z * 0.5,
      })
    }

    const isBlockedXZ = (x: number, y: number, z: number, radius: number) => {
      for (const b of boxes) {
        if (
          x + radius > b.minX &&
          x - radius < b.maxX &&
          z + radius > b.minZ &&
          z - radius < b.maxZ &&
          b.maxY > y + 1.35 &&
          b.minY < y + 4.2
        ) {
          return true
        }
      }
      return false
    }

    const getGroundY = (x: number, curY: number, z: number, radius: number): number | null => {
      let best: number | null = null
      for (const b of boxes) {
        if (
          x + radius > b.minX &&
          x - radius < b.maxX &&
          z + radius > b.minZ &&
          z - radius < b.maxZ &&
          b.maxY <= curY + 1.5
        ) {
          if (best === null || b.maxY > best) best = b.maxY
        }
      }
      return best
    }

    for (const [rigId, group] of this.rigModels.entries()) {
      const anim = group.userData.npcAnim as
        | {
            mixer: THREE.AnimationMixer
            idleAction?: THREE.AnimationAction
            walkAction?: THREE.AnimationAction
            walking: boolean
          }
        | undefined

      const radius = 0.8 * Math.max(0.5, group.scale.x)
      const moveInfo = this.npcMoveTargets.get(rigId)
      let isMoving = false
      if (moveInfo) {
        const dx = moveInfo.target.x - group.position.x
        const dz = moveInfo.target.z - group.position.z
        const dist = Math.hypot(dx, dz)
        if (dist > 0.35) {
          const step = Math.min(dist, moveInfo.speed * dt)
          const stepX = (dx / dist) * step
          const stepZ = (dz / dist) * step
          const nextX = group.position.x + stepX
          const nextZ = group.position.z + stepZ
          const canMoveX = !isBlockedXZ(nextX, group.position.y, group.position.z, radius)
          const canMoveZ = !isBlockedXZ(group.position.x, group.position.y, nextZ, radius)
          if (canMoveX) group.position.x = nextX
          if (canMoveZ) group.position.z = nextZ
          if (canMoveX || canMoveZ) {
            isMoving = true
            group.rotation.y = Math.atan2(dx, dz)
          }
        } else {
          this.npcMoveTargets.delete(rigId)
        }
      }

      const groundY = getGroundY(group.position.x, group.position.y, group.position.z, radius)
      if (groundY !== null) {
        if (group.position.y > groundY) {
          group.position.y = Math.max(groundY, group.position.y - 36 * dt)
        } else {
          group.position.y = groundY
        }
      } else {
        group.position.y -= 36 * dt
      }

      if (anim) {
        if (isMoving !== anim.walking) {
          anim.walking = isMoving
          if (isMoving && anim.walkAction) {
            anim.idleAction?.fadeOut(0.15)
            anim.walkAction.reset().fadeIn(0.15).play()
          } else if (!isMoving && anim.idleAction) {
            anim.walkAction?.fadeOut(0.15)
            anim.idleAction.reset().fadeIn(0.15).play()
          }
        }
        anim.mixer.update(dt)
      }

      if (playerPos) {
        const pdx = playerPos.x - group.position.x
        const pdz = playerPos.z - group.position.z
        const pdy = playerPos.y - group.position.y
        if (Math.hypot(pdx, pdz) < 2.6 && Math.abs(pdy) < 4.5) {
          this.scripts.emitTouch(rigId, 'player')
        }
      }
    }
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate)
    const now = performance.now()
    const dt = Math.min(0.05, (now - this.lastTime) / 1000)
    this.lastTime = now

    const shouldStepSim = !this.isPaused || this.pendingStepFrame
    if (this.isPlaying && this.doc && shouldStepSim) {
      this.pendingStepFrame = false
      this.physics.step(dt)
      if (this.character) {
        const parts = collectParts(this.doc.root)
        const colliders = parts
          .map((inst) => ({ inst, mesh: this.meshes.get(inst.id)! }))
          .filter((c) => Boolean(c.mesh))

        this.character.update(
          dt,
          this.keysPressed,
          this.camera,
          colliders,
          (partId) => {
            this.scripts.emitTouch(partId, 'player')
          },
          this.shiftLock,
        )

        // Smooth shoulder offset for Roblox Shift Lock
        const targetShoulder = this.shiftLock ? 1.75 : 0
        this.shiftShoulderOffset = THREE.MathUtils.lerp(
          this.shiftShoulderOffset,
          targetShoulder,
          1 - Math.exp(-16 * dt),
        )

        const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion)
        camRight.y = 0
        if (camRight.lengthSq() > 0.0001) camRight.normalize()

        const desiredTarget = this.character.group.position
          .clone()
          .add(new THREE.Vector3(0, 2.5, 0))
          .addScaledVector(camRight, this.shiftShoulderOffset)

        const shift = desiredTarget.clone().sub(this.orbit.target)
        this.orbit.target.copy(desiredTarget)
        this.camera.position.add(shift)
      }
      this.stepNpcRigs(dt)
      this.scripts.step(dt)
    } else {
      this.stepStudioFlyCamera(dt)
    }

    if (this.nativeCursorLocked && !this.pollingCursor) {
      this.pollingCursor = true
      import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke<[number, number]>('poll_cursor_delta'))
        .then(([dx, dy]) => {
          if (this.nativeCursorLocked) {
            this.shiftYaw -= dx * 0.004
            this.shiftPitch = THREE.MathUtils.clamp(this.shiftPitch + dy * 0.004, -1.45, 1.45)
          }
        })
        .catch(() => {})
        .finally(() => {
          this.pollingCursor = false
        })
    }

    const useManualAngles = this.shiftLock || this.nativeCursorLocked
    if (!useManualAngles) {
      this.orbit.update()
    }

    // Smooth Roblox-style exponential zoom glide
    this.smoothZoomDist = THREE.MathUtils.lerp(this.smoothZoomDist, this.targetZoomDist, 1 - Math.exp(-16 * dt))
    if (useManualAngles) {
      const horizDist = Math.cos(this.shiftPitch) * this.smoothZoomDist
      const vertDist = Math.sin(this.shiftPitch) * this.smoothZoomDist
      this.camera.position.set(
        this.orbit.target.x + Math.sin(this.shiftYaw) * horizDist,
        this.orbit.target.y + vertDist,
        this.orbit.target.z + Math.cos(this.shiftYaw) * horizDist,
      )
      this.camera.lookAt(this.orbit.target)
    } else {
      const camOffset = this.camera.position.clone().sub(this.orbit.target)
      if (camOffset.lengthSq() > 0.0001) {
        camOffset.normalize().multiplyScalar(this.smoothZoomDist)
        this.camera.position.copy(this.orbit.target).add(camOffset)
      }
    }

    const frameStart = performance.now()
    this.sky.updateShadowCenter(this.orbit.target)
    this.composer.render()
    const renderCpuMs = performance.now() - frameStart

    this.fpsFrames += 1
    if (now - this.fpsLast >= 500) {
      const elapsed = now - this.fpsLast
      const fps = (this.fpsFrames * 1000) / elapsed
      const avgFrameMs = elapsed / Math.max(1, this.fpsFrames)
      this.fpsFrames = 0
      this.fpsLast = now
      this.callbacks.onMetrics(fps, this.meshes.size)

      if (this.statsVisible) {
        const info = this.renderer.info
        const memMb = (performance as any).memory?.usedJSHeapSize
          ? ((performance as any).memory.usedJSHeapSize / (1024 * 1024)).toFixed(1) + ' MB'
          : 'N/A'
        const fpsColor = fps >= 55 ? '#4ade80' : fps >= 30 ? '#fbbf24' : '#f87171'
        const p = this.camera.position
        this.statsEl.innerHTML =
          `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid rgba(255,255,255,0.1)">` +
          `<span style="font-weight:700;color:#60a5fa">Novelo Stats (F3)</span>` +
          `<span style="font-size:10px;color:#9ca3af">${this.isPlaying ? 'PLAY' : 'EDIT'}</span></div>` +
          `<div style="display:flex;justify-content:space-between"><span>FPS</span><span style="color:${fpsColor};font-weight:700">${fps.toFixed(1)}</span></div>` +
          `<div style="display:flex;justify-content:space-between"><span>Frame Time</span><span>${avgFrameMs.toFixed(2)} ms</span></div>` +
          `<div style="display:flex;justify-content:space-between"><span>Render Latency</span><span>${renderCpuMs.toFixed(2)} ms</span></div>` +
          `<div style="display:flex;justify-content:space-between"><span>Draw Calls</span><span>${info.render.calls}</span></div>` +
          `<div style="display:flex;justify-content:space-between"><span>Triangles</span><span>${info.render.triangles.toLocaleString()}</span></div>` +
          `<div style="display:flex;justify-content:space-between"><span>Geo / Tex</span><span>${info.memory.geometries} / ${info.memory.textures}</span></div>` +
          `<div style="display:flex;justify-content:space-between"><span>Memory</span><span>${memMb}</span></div>` +
          `<div style="display:flex;justify-content:space-between"><span>Objects</span><span>${this.meshes.size}</span></div>` +
          `<div style="display:flex;justify-content:space-between;color:#9ca3af;margin-top:4px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.08)">` +
          `<span>Cam</span><span>${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}</span></div>`
      }
    }
  }
}
