import * as THREE from 'three'
import { NvloInstanceData, Vec3 } from '../core/Instance'

interface BodyState {
  inst: NvloInstanceData
  mesh: THREE.Mesh
  velocity: THREE.Vector3
  onGround: boolean
}

export class PhysicsWorld {
  private bodies: BodyState[] = []
  private gravity = 60
  private onTouchCallback?: (aId: string, bId: string) => void

  constructor(onTouch?: (aId: string, bId: string) => void) {
    this.onTouchCallback = onTouch
  }

  public init(parts: NvloInstanceData[], meshes: Map<string, THREE.Mesh>, gravity = 60): void {
    this.gravity = gravity
    this.bodies = []
    for (const inst of parts) {
      const mesh = meshes.get(inst.id)
      if (!mesh) continue
      this.bodies.push({
        inst,
        mesh,
        velocity: new THREE.Vector3(),
        onGround: false,
      })
    }
  }

  public getBodies(): BodyState[] {
    return this.bodies
  }

  public step(dt: number): void {
    const substeps = 2
    const subDt = dt / substeps
    for (let s = 0; s < substeps; s++) {
      this.stepSub(subDt)
    }
  }

  private stepSub(dt: number): void {
    for (const b of this.bodies) {
      if (b.inst.properties.Anchored !== false) continue

      b.velocity.y -= this.gravity * dt
      b.velocity.x *= 0.99
      b.velocity.z *= 0.99
      b.mesh.position.addScaledVector(b.velocity, dt)
      b.onGround = false

      if (b.inst.properties.CanCollide === false) continue

      const bHalf = new THREE.Vector3(
        b.mesh.scale.x * 0.5,
        b.mesh.scale.y * 0.5,
        b.mesh.scale.z * 0.5,
      )

      for (const other of this.bodies) {
        if (other === b || other.inst.properties.CanCollide === false) continue

        const oPos = other.mesh.position
        const oHalf = new THREE.Vector3(
          other.mesh.scale.x * 0.5,
          other.mesh.scale.y * 0.5,
          other.mesh.scale.z * 0.5,
        )

        const dx = b.mesh.position.x - oPos.x
        const dy = b.mesh.position.y - oPos.y
        const dz = b.mesh.position.z - oPos.z

        const px = bHalf.x + oHalf.x - Math.abs(dx)
        const py = bHalf.y + oHalf.y - Math.abs(dy)
        const pz = bHalf.z + oHalf.z - Math.abs(dz)

        if (px > 0 && py > 0 && pz > 0) {
          this.onTouchCallback?.(b.inst.id, other.inst.id)

          if (py <= px && py <= pz) {
            const sign = dy >= 0 ? 1 : -1
            b.mesh.position.y += sign * py
            if (sign > 0 && b.velocity.y < 0) {
              b.velocity.y = -b.velocity.y * 0.15
              if (Math.abs(b.velocity.y) < 0.8) b.velocity.y = 0
              b.onGround = true
              b.velocity.x *= 0.85
              b.velocity.z *= 0.85
            } else if (sign < 0 && b.velocity.y > 0) {
              b.velocity.y = 0
            }
          } else if (px <= pz) {
            const sign = dx >= 0 ? 1 : -1
            b.mesh.position.x += sign * px
            b.velocity.x = 0
          } else {
            const sign = dz >= 0 ? 1 : -1
            b.mesh.position.z += sign * pz
            b.velocity.z = 0
          }
        }
      }

      // Sync back to instance properties
      b.inst.properties.Position = [
        Number(b.mesh.position.x.toFixed(2)),
        Number(b.mesh.position.y.toFixed(2)),
        Number(b.mesh.position.z.toFixed(2)),
      ] as Vec3
    }
  }
}
