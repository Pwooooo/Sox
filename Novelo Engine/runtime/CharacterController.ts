import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { NvloInstanceData } from '../core/Instance'

export function applyAreaWeightedNormals(geometry: THREE.BufferGeometry): void {
  const pos = geometry.getAttribute('position')
  if (!pos) return

  const index = geometry.getIndex()
  const count = pos.count
  const accum = new Float32Array(count * 3)
  const keyMap = new Map<string, number[]>()

  for (let i = 0; i < count; i++) {
    const key = `${pos.getX(i).toFixed(4)}_${pos.getY(i).toFixed(4)}_${pos.getZ(i).toFixed(4)}`
    let list = keyMap.get(key)
    if (!list) {
      list = []
      keyMap.set(key, list)
    }
    list.push(i)
  }

  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const ab = new THREE.Vector3()
  const ac = new THREE.Vector3()
  const fn = new THREE.Vector3()

  const triCount = index ? index.count / 3 : count / 3
  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2

    a.fromBufferAttribute(pos, i0)
    b.fromBufferAttribute(pos, i1)
    c.fromBufferAttribute(pos, i2)

    ab.subVectors(b, a)
    ac.subVectors(c, a)
    fn.crossVectors(ab, ac) // length = 2 * triangle area
    const area2 = fn.lengthSq() // area^2 weighting keeps large flat faces crisp
    if (area2 < 1e-12) continue
    fn.normalize().multiplyScalar(area2)

    for (const idx of [i0, i1, i2]) {
      const key = `${pos.getX(idx).toFixed(4)}_${pos.getY(idx).toFixed(4)}_${pos.getZ(idx).toFixed(4)}`
      const shared = keyMap.get(key)!
      for (const s of shared) {
        accum[s * 3] += fn.x
        accum[s * 3 + 1] += fn.y
        accum[s * 3 + 2] += fn.z
      }
    }
  }

  const normals = new Float32Array(count * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    v.set(accum[i * 3], accum[i * 3 + 1], accum[i * 3 + 2])
    if (v.lengthSq() > 0) v.normalize()
    else v.set(0, 1, 0)
    normals[i * 3] = v.x
    normals[i * 3 + 1] = v.y
    normals[i * 3 + 2] = v.z
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
}

export function attachStandardFace(model: THREE.Object3D): void {
  if (model.userData.__noveloFaceAttached) return
  model.userData.__noveloFaceAttached = true
  model.updateMatrixWorld(true)

  let headTarget: THREE.Object3D | null = null
  let headMesh: THREE.Mesh | null = null
  model.traverse((obj) => {
    const lower = obj.name.toLowerCase()
    if (!headTarget && (obj as THREE.Bone).isBone && lower.includes('head')) {
      headTarget = obj
    }
    if (!headMesh && (obj as THREE.Mesh).isMesh && lower.includes('head')) {
      headMesh = obj as THREE.Mesh
    }
  })

  const headBox = new THREE.Box3()
  if (headMesh) {
    headBox.setFromObject(headMesh)
  } else {
    const wp = new THREE.Vector3()
    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const pos = (obj as THREE.Mesh).geometry.getAttribute('position')
        if (!pos) return
        for (let i = 0; i < pos.count; i++) {
          wp.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld)
          if (wp.y >= 3.45) headBox.expandByPoint(wp)
        }
      }
    })
  }
  if (headBox.isEmpty()) return

  const faceTex = new THREE.TextureLoader().load('/models/Novelo_Standard_Face.png')
  faceTex.colorSpace = THREE.SRGBColorSpace
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    transparent: true,
    alphaTest: 0.05,
    roughness: 0.8,
    metalness: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })

  const hSize = new THREE.Vector3()
  const hCenter = new THREE.Vector3()
  headBox.getSize(hSize)
  headBox.getCenter(hCenter)
  const faceSize = Math.min(hSize.x, hSize.y) * 0.94
  const faceGeo = new THREE.PlaneGeometry(faceSize, faceSize, 16, 1)
  const cylRadius = hSize.z * 0.5 + 0.005
  const posAttr = faceGeo.getAttribute('position')
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i)
    const theta = x / cylRadius
    posAttr.setX(i, cylRadius * Math.sin(theta))
    posAttr.setZ(i, cylRadius * Math.cos(theta) - cylRadius)
  }
  faceGeo.computeVertexNormals()

  const faceMesh = new THREE.Mesh(faceGeo, faceMat)
  const worldFront = new THREE.Vector3(hCenter.x, hCenter.y - hSize.y * 0.03, headBox.max.z + 0.005)
  const attachParent = headTarget || headMesh || model
  attachParent.updateMatrixWorld(true)
  attachParent.worldToLocal(worldFront)
  faceMesh.position.copy(worldFront)

  const pQuat = new THREE.Quaternion()
  attachParent.getWorldQuaternion(pQuat)
  const mQuat = new THREE.Quaternion()
  model.getWorldQuaternion(mQuat)
  faceMesh.quaternion.copy(pQuat).invert().multiply(mQuat)
  attachParent.add(faceMesh)
}

export class CharacterController {
  public group: THREE.Group
  public velocity = new THREE.Vector3()
  public onGround = false
  public walkSpeed = 16

  private fallbackGroup: THREE.Group
  private leftArm: THREE.Mesh
  private rightArm: THREE.Mesh
  private leftLeg: THREE.Mesh
  private rightLeg: THREE.Mesh
  private torso: THREE.Mesh

  private mixer: THREE.AnimationMixer | null = null
  private actions: Record<string, THREE.AnimationAction> = {}
  private currentAnimName = ''

  private walkPhase = 0
  private coyoteTimer = 0
  private jumpBufferTimer = 0
  private spawnPos = new THREE.Vector3(0, 4, 0)
  private halfSize = new THREE.Vector3(0.85, 2.35, 0.75)

  constructor(spawn: [number, number, number]) {
    this.spawnPos.set(spawn[0], spawn[1] + 2.5, spawn[2])
    this.group = new THREE.Group()
    this.fallbackGroup = new THREE.Group()

    const skinMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.45 })
    const torsoMat = new THREE.MeshStandardMaterial({ color: '#2b7fff', roughness: 0.4 })
    const limbMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 })

    this.torso = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.8, 0.9), torsoMat)
    this.torso.position.y = 2.4
    this.torso.castShadow = true

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), skinMat)
    head.position.y = 3.9
    head.castShadow = true

    this.leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.7, 0.75), skinMat)
    this.leftArm.position.set(-1.2, 2.4, 0)
    this.leftArm.castShadow = true

    this.rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.7, 0.75), skinMat)
    this.rightArm.position.set(1.2, 2.4, 0)
    this.rightArm.castShadow = true

    this.leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.5, 0.8), limbMat)
    this.leftLeg.position.set(-0.42, 0.75, 0)
    this.leftLeg.castShadow = true

    this.rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.5, 0.8), limbMat)
    this.rightLeg.position.set(0.42, 0.75, 0)
    this.rightLeg.castShadow = true

    this.fallbackGroup.add(this.torso, head, this.leftArm, this.rightArm, this.leftLeg, this.rightLeg)
    this.group.add(this.fallbackGroup)
    this.group.position.copy(this.spawnPos)

    this.loadNoveloModel()
  }

  private loadNoveloModel(): void {
    const loader = new GLTFLoader()
    loader.load(
      '/models/Novelo_Player.glb',
      (gltf) => {
        const model = gltf.scene
        model.traverse((obj) => {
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

        // Normalize model height to ~4.7 studs and align feet to y = 0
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

        this.fallbackGroup.visible = false
        this.group.add(model)

        this.mixer = new THREE.AnimationMixer(model)
        for (const clip of gltf.animations) {
          const action = this.mixer.clipAction(clip)
          if (clip.name === 'Novelo_Jump') {
            action.setLoop(THREE.LoopOnce, 1)
            action.clampWhenFinished = true
          }
          this.actions[clip.name] = action
        }

        this.playAnimation('Novelo_Idle')
      },
      undefined,
      (err) => {
        console.warn('[Novelo Engine] Failed to load /models/Novelo_Player.glb, using fallback rig:', err)
      },
    )
  }

  private playAnimation(name: string, timeScale = 1): void {
    const next = this.actions[name]
    if (!next) return
    next.setEffectiveTimeScale(timeScale)
    if (this.currentAnimName === name) return

    const prev = this.actions[this.currentAnimName]
    if (prev) {
      prev.fadeOut(0.14)
    }
    next.reset().setEffectiveWeight(1).fadeIn(0.14).play()
    this.currentAnimName = name
  }

  public updateFreeFly(
    dt: number,
    keys: Set<string>,
    camera: THREE.Camera,
  ): { delta: THREE.Vector3; speedRatio: number } {
    const isSprinting = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const maxSpeed = isSprinting ? 48 : 24

    const forward = new THREE.Vector3()
    camera.getWorldDirection(forward)
    if (forward.lengthSq() < 0.0001) forward.set(0, 0, -1)
    forward.normalize()
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()

    const wish = new THREE.Vector3()
    if (keys.has('KeyW') || keys.has('ArrowUp')) wish.add(forward)
    if (keys.has('KeyS') || keys.has('ArrowDown')) wish.sub(forward)
    if (keys.has('KeyD') || keys.has('ArrowRight')) wish.add(right)
    if (keys.has('KeyA') || keys.has('ArrowLeft')) wish.sub(right)
    if (keys.has('Space') || keys.has('KeyE')) wish.y += 1
    if (keys.has('KeyQ') || keys.has('KeyC')) wish.y -= 1

    const isMoving = wish.lengthSq() > 0
    if (isMoving) {
      wish.normalize().multiplyScalar(maxSpeed)
      const horizSq = wish.x * wish.x + wish.z * wish.z
      if (horizSq > 0.01) {
        const targetAngle = Math.atan2(wish.x, wish.z)
        let diff = targetAngle - this.group.rotation.y
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2
        this.group.rotation.y += diff * (1 - Math.exp(-12 * dt))
      }
    }

    const accel = 1 - Math.exp(-(isMoving ? 10 : 8) * dt)
    this.velocity.lerp(wish, accel)

    const prevPos = this.group.position.clone()
    this.group.position.addScaledVector(this.velocity, dt)
    this.mixer?.update(dt)

    return {
      delta: this.group.position.clone().sub(prevPos),
      speedRatio: Math.min(1, this.velocity.length() / 48),
    }
  }

  public update(
    dt: number,
    keys: Set<string>,
    camera: THREE.Camera,
    colliders: { inst: NvloInstanceData; mesh: THREE.Mesh }[],
    onTouchPart?: (partId: string) => void,
    shiftLock = false,
  ): THREE.Vector3 {
    const speed = this.walkSpeed

    const forward = new THREE.Vector3()
    camera.getWorldDirection(forward)
    forward.y = 0
    if (forward.lengthSq() < 0.0001) forward.set(0, 0, -1)
    forward.normalize()
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()

    const move = new THREE.Vector3()
    if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(forward)
    if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(forward)
    if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right)
    if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right)

    const isMoving = move.lengthSq() > 0
    if (isMoving) {
      move.normalize().multiplyScalar(speed)
    }

    if (shiftLock) {
      const targetAngle = Math.atan2(forward.x, forward.z)
      let diff = targetAngle - this.group.rotation.y
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      this.group.rotation.y += diff * (1 - Math.exp(-22 * dt))
    } else if (isMoving) {
      const targetAngle = Math.atan2(move.x, move.z)
      let diff = targetAngle - this.group.rotation.y
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      this.group.rotation.y += diff * Math.min(1, dt * 14)
    }

    const accelRate = this.onGround ? 24 : 9
    const alpha = 1 - Math.exp(-accelRate * dt)
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, move.x, alpha)
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, move.z, alpha)

    const gravity = this.velocity.y > 0 ? 58 : 76
    this.velocity.y -= gravity * dt

    if (this.onGround) {
      this.coyoteTimer = 0.12
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt)
    }

    if (keys.has('Space')) {
      this.jumpBufferTimer = 0.11
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt)
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.velocity.y = 26
      this.onGround = false
      this.coyoteTimer = 0
      this.jumpBufferTimer = 0
    }

    const prevPos = this.group.position.clone()
    this.group.position.addScaledVector(this.velocity, dt)
    this.onGround = false

    // Full 3D AABB + Wedge slope collision
    for (const { inst, mesh } of colliders) {
      if (inst.properties.CanCollide === false) continue

      const oPos = mesh.position
      const oHalf = new THREE.Vector3(mesh.scale.x * 0.5, mesh.scale.y * 0.5, mesh.scale.z * 0.5)

      if (inst.properties.Shape === 'Wedge') {
        const invQuat = mesh.quaternion.clone().invert()
        const local = this.group.position.clone().sub(oPos).applyQuaternion(invQuat)
        const localPrev = prevPos.clone().sub(oPos).applyQuaternion(invQuat)

        const withinX = Math.abs(local.x) < oHalf.x + this.halfSize.x
        const withinZ = Math.abs(local.z) < oHalf.z + this.halfSize.z
        const withinY =
          this.group.position.y < oPos.y + oHalf.y + 0.5 &&
          this.group.position.y + this.halfSize.y * 2 > oPos.y - oHalf.y

        if (withinX && withinZ && withinY) {
          // Hitting the tall back vertical wall (-Z face) from outside
          if (localPrev.z <= -oHalf.z - this.halfSize.z * 0.5 && this.group.position.y < oPos.y + oHalf.y - 0.5) {
            const pushLocal = new THREE.Vector3(0, 0, -oHalf.z - this.halfSize.z - local.z)
            pushLocal.applyQuaternion(mesh.quaternion)
            this.group.position.add(pushLocal)
            this.velocity.x = 0
            this.velocity.z = 0
            continue
          }

          const t = THREE.MathUtils.clamp((oHalf.z - local.z) / Math.max(0.01, mesh.scale.z), 0, 1)
          const slopeY = oPos.y - oHalf.y + t * mesh.scale.y

          // Walking onto or down the slope
          if (this.group.position.y <= slopeY + 0.35 && prevPos.y >= slopeY - 1.5 && this.velocity.y <= 5) {
            this.group.position.y = slopeY
            this.velocity.y = 0
            this.onGround = true
            onTouchPart?.(inst.id)
            continue
          }

          // Hitting the side walls (±X) of the wedge while below the slope surface
          if (this.group.position.y < slopeY - 0.3) {
            const pxSide = oHalf.x + this.halfSize.x - Math.abs(local.x)
            const pushLocal = new THREE.Vector3((local.x >= 0 ? 1 : -1) * pxSide, 0, 0)
            pushLocal.applyQuaternion(mesh.quaternion)
            this.group.position.add(pushLocal)
            this.velocity.x = 0
            this.velocity.z = 0
          }
        }
        continue
      }

      const charCenterY = this.group.position.y + this.halfSize.y
      const dx = this.group.position.x - oPos.x
      const dy = charCenterY - oPos.y
      const dz = this.group.position.z - oPos.z

      const px = this.halfSize.x + oHalf.x - Math.abs(dx)
      const py = this.halfSize.y + oHalf.y - Math.abs(dy)
      const pz = this.halfSize.z + oHalf.z - Math.abs(dz)

      if (px > 0 && py > 0 && pz > 0) {
        onTouchPart?.(inst.id)

        // Smooth step-up for small ledges (<= 1.25 studs) instead of choppy instant teleport
        const topY = oPos.y + oHalf.y
        const stepDiff = topY - this.group.position.y
        if (stepDiff > 0 && stepDiff <= 1.25 && this.velocity.y <= 4) {
          this.group.position.y = THREE.MathUtils.lerp(this.group.position.y, topY, 1 - Math.exp(-22 * dt))
          this.velocity.y = 0
          this.onGround = true
          continue
        }

        if (py <= px && py <= pz) {
          const sign = dy >= 0 ? 1 : -1
          this.group.position.y += sign * py
          if (sign > 0 && this.velocity.y <= 0) {
            this.velocity.y = 0
            this.onGround = true
          } else if (sign < 0 && this.velocity.y > 0) {
            this.velocity.y = 0
          }
        } else if (px <= pz) {
          this.group.position.x += (dx >= 0 ? 1 : -1) * px
          this.velocity.x = 0
        } else {
          this.group.position.z += (dz >= 0 ? 1 : -1) * pz
          this.velocity.z = 0
        }
      }
    }

    if (this.group.position.y < -50) {
      this.group.position.copy(this.spawnPos)
      this.velocity.set(0, 0, 0)
    }

    // Drive GLB AnimationMixer (Novelo_Idle, Novelo_Walk, Novelo_Jump) or fallback procedural rig
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z)
    if (this.mixer) {
      if (!this.onGround) {
        this.playAnimation('Novelo_Jump', 1)
      } else if (horizSpeed > 0.6) {
        this.playAnimation('Novelo_Walk', Math.max(0.75, horizSpeed / 13))
      } else {
        this.playAnimation('Novelo_Idle', 1)
      }
      this.mixer.update(dt)
    } else {
      const blend = 1 - Math.exp(-16 * dt)
      if (!this.onGround) {
        this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -2.35, blend)
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -2.35, blend)
        this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0.35, blend)
        this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -0.35, blend)
        this.torso.rotation.x = THREE.MathUtils.lerp(this.torso.rotation.x, 0.06, blend)
      } else if (horizSpeed > 0.6) {
        this.walkPhase += dt * (horizSpeed * 0.65)
        const amp = Math.min(0.85, horizSpeed / 18)
        const swing = Math.sin(this.walkPhase) * amp
        this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, swing, blend)
        this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -swing, blend)
        this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -swing * 0.85, blend)
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, swing * 0.85, blend)
        this.torso.rotation.x = THREE.MathUtils.lerp(this.torso.rotation.x, 0.05, blend)
      } else {
        this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, blend)
        this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, blend)
        this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, blend)
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0, blend)
        this.torso.rotation.x = THREE.MathUtils.lerp(this.torso.rotation.x, 0, blend)
      }
    }

    return this.group.position.clone().sub(prevPos)
  }
}
