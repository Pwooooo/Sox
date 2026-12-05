import * as THREE from 'three'
import type { Vec3 } from '../core/Instance'

export type TerrainBiome =
  | 'Arctic'
  | 'Dunes'
  | 'Canyons'
  | 'Lavascape'
  | 'Water'
  | 'Mountains'
  | 'Hills'
  | 'Plains'
  | 'Marsh'

export type TerrainSculptTool = 'add' | 'subtract' | 'smooth' | 'flatten' | 'paint'

export type TerrainPaintMaterial = 'Grass' | 'Rock' | 'Sand' | 'Snow' | 'Basalt'

export interface TerrainGenerateConfig {
  size: Vec3
  position: Vec3
  biomes: TerrainBiome[]
  blending: number
  biomeSize: number
  seed: number
}

const PAINT_COLORS: Record<TerrainPaintMaterial, THREE.Color> = {
  Grass: new THREE.Color('#4b974b'),
  Rock: new THREE.Color('#64748b'),
  Sand: new THREE.Color('#e6c280'),
  Snow: new THREE.Color('#f1f5f9'),
  Basalt: new THREE.Color('#27272a'),
}

// Deterministic hash-based 2D value noise for seeded terrain generation
function hash2D(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed | 0, 1442695041)
  n = (n ^ (n >>> 13)) | 0
  n = Math.imul(n, 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}

function smoothNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)

  const a = hash2D(ix, iz, seed)
  const b = hash2D(ix + 1, iz, seed)
  const c = hash2D(ix, iz + 1, seed)
  const d = hash2D(ix + 1, iz + 1, seed)

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz
}

function fbm2D(x: number, z: number, seed: number, octaves = 4): number {
  let total = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    total += smoothNoise2D(x * freq, z * freq, seed + i * 101) * amp
    norm += amp
    amp *= 0.5
    freq *= 2.05
  }
  return total / norm
}

export class TerrainSurface {
  public group = new THREE.Group()
  public mesh: THREE.Mesh | null = null
  public waterMesh: THREE.Mesh | null = null
  private geometry: THREE.PlaneGeometry | null = null
  private segX = 96
  private segZ = 96
  private width = 96
  private depth = 76
  private origin: Vec3 = [0, 0, 0]

  public generate(cfg: TerrainGenerateConfig): void {
    this.clear()

    this.width = Math.max(8, cfg.size[0])
    const maxHeight = Math.max(2, cfg.size[1])
    this.depth = Math.max(8, cfg.size[2])
    this.origin = [...cfg.position]

    this.segX = Math.min(128, Math.max(32, Math.round(this.width)))
    this.segZ = Math.min(128, Math.max(32, Math.round(this.depth)))

    const geom = new THREE.PlaneGeometry(this.width, this.depth, this.segX, this.segZ)
    geom.rotateX(-Math.PI / 2)

    const posAttr = geom.attributes.position
    const count = posAttr.count
    const colors = new Float32Array(count * 3)

    const activeBiomes: TerrainBiome[] =
      cfg.biomes.length > 0 ? cfg.biomes : ['Mountains', 'Hills', 'Plains']
    const nonWaterBiomes = activeBiomes.filter((b) => b !== 'Water')
    const biomeList = nonWaterBiomes.length > 0 ? nonWaterBiomes : (['Plains'] as TerrainBiome[])
    const hasWater = activeBiomes.includes('Water')

    const freqScale = 1 / Math.max(15, cfg.biomeSize * 0.45)
    const tmpColor = new THREE.Color()

    for (let i = 0; i < count; i++) {
      const lx = posAttr.getX(i)
      const lz = posAttr.getZ(i)
      const wx = lx + this.origin[0]
      const wz = lz + this.origin[2]

      // Select biome via low-frequency noise
      const biomeNoise = fbm2D(wx * freqScale * 0.45, wz * freqScale * 0.45, cfg.seed + 999, 2)
      const bIdx = Math.min(biomeList.length - 1, Math.floor(biomeNoise * biomeList.length))
      const biome = biomeList[bIdx]

      const n1 = fbm2D(wx * freqScale, wz * freqScale, cfg.seed, 4)
      const n2 = fbm2D(wx * freqScale * 2.2, wz * freqScale * 2.2, cfg.seed + 313, 3)

      let hNorm = n1
      switch (biome) {
        case 'Mountains':
          hNorm = Math.pow(n1, 1.5) * 1.15 + n2 * 0.25
          tmpColor.set(hNorm > 0.72 ? '#f1f5f9' : hNorm > 0.45 ? '#64748b' : '#4b974b')
          break
        case 'Hills':
          hNorm = n1 * 0.65 + 0.1
          tmpColor.set(hNorm > 0.5 ? '#5b7c4f' : '#3f8a47')
          break
        case 'Plains':
          hNorm = n1 * 0.28 + 0.05
          tmpColor.set('#4b974b')
          break
        case 'Dunes':
          hNorm = Math.abs(Math.sin(wx * freqScale * 3.5 + n1 * 4)) * 0.35 + n1 * 0.2
          tmpColor.set('#e6c280')
          break
        case 'Arctic':
          hNorm = n1 * 0.45 + 0.08
          tmpColor.set(hNorm > 0.32 ? '#f1f5f9' : '#93c5fd')
          break
        case 'Canyons':
          hNorm = Math.floor(n1 * 5) / 5 * 0.85 + 0.05
          tmpColor.set(hNorm > 0.45 ? '#c2593f' : '#9a3412')
          break
        case 'Lavascape':
          hNorm = Math.pow(n1, 1.8) * 0.75
          tmpColor.set(hNorm < 0.18 ? '#ea580c' : '#27272a')
          break
        case 'Marsh':
          hNorm = n1 * 0.22
          tmpColor.set(hNorm < 0.1 ? '#0e7490' : '#3f6212')
          break
        default:
          hNorm = n1 * 0.3
          tmpColor.set('#4b974b')
      }

      // Smoothly blend edges to ground level
      const edgeX = 1 - Math.pow(Math.abs(lx) / (this.width * 0.5), 6)
      const edgeZ = 1 - Math.pow(Math.abs(lz) / (this.depth * 0.5), 6)
      const edgeMask = Math.max(0, Math.min(1, edgeX * edgeZ))

      const y = hNorm * maxHeight * edgeMask
      posAttr.setY(i, y)

      colors[i * 3] = tmpColor.r
      colors[i * 3 + 1] = tmpColor.g
      colors[i * 3 + 2] = tmpColor.b
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geom.computeVertexNormals()

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: false,
    })

    const mesh = new THREE.Mesh(geom, mat)
    mesh.position.set(this.origin[0], this.origin[1], this.origin[2])
    mesh.receiveShadow = true
    mesh.castShadow = true
    mesh.userData.isTerrain = true

    this.geometry = geom
    this.mesh = mesh
    this.group.add(mesh)

    if (hasWater) {
      const waterGeom = new THREE.PlaneGeometry(this.width, this.depth)
      waterGeom.rotateX(-Math.PI / 2)
      const waterMat = new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        transparent: true,
        opacity: 0.62,
        roughness: 0.12,
        metalness: 0.1,
      })
      const water = new THREE.Mesh(waterGeom, waterMat)
      water.position.set(this.origin[0], this.origin[1] + maxHeight * 0.16, this.origin[2])
      water.receiveShadow = true
      this.waterMesh = water
      this.group.add(water)
    }
  }

  public sculptAt(
    worldPoint: THREE.Vector3,
    tool: TerrainSculptTool,
    radius: number,
    strength: number,
    paintMat: TerrainPaintMaterial = 'Grass',
  ): void {
    if (!this.geometry || !this.mesh) return

    const posAttr = this.geometry.attributes.position
    const colorAttr = this.geometry.attributes.color
    const lxCenter = worldPoint.x - this.mesh.position.x
    const lzCenter = worldPoint.z - this.mesh.position.z
    const lyCenter = worldPoint.y - this.mesh.position.y

    const paintColor = PAINT_COLORS[paintMat]

    // For smooth tool, compute average height in brush first
    let avgY = lyCenter
    if (tool === 'smooth') {
      let sum = 0
      let cnt = 0
      for (let i = 0; i < posAttr.count; i++) {
        const dx = posAttr.getX(i) - lxCenter
        const dz = posAttr.getZ(i) - lzCenter
        if (dx * dx + dz * dz <= radius * radius) {
          sum += posAttr.getY(i)
          cnt++
        }
      }
      if (cnt > 0) avgY = sum / cnt
    }

    for (let i = 0; i < posAttr.count; i++) {
      const dx = posAttr.getX(i) - lxCenter
      const dz = posAttr.getZ(i) - lzCenter
      const dist = Math.hypot(dx, dz)
      if (dist > radius) continue

      const falloff = 0.5 * (1 + Math.cos((Math.PI * dist) / radius))
      const curY = posAttr.getY(i)

      if (tool === 'add') {
        posAttr.setY(i, curY + strength * falloff * 0.6)
      } else if (tool === 'subtract') {
        posAttr.setY(i, Math.max(0, curY - strength * falloff * 0.6))
      } else if (tool === 'smooth') {
        posAttr.setY(i, curY + (avgY - curY) * Math.min(1, falloff * 0.35 * strength))
      } else if (tool === 'flatten') {
        posAttr.setY(i, curY + (lyCenter - curY) * Math.min(1, falloff * 0.4 * strength))
      } else if (tool === 'paint' && colorAttr) {
        const t = Math.min(1, falloff * 0.55 * strength)
        const r = colorAttr.getX(i)
        const g = colorAttr.getY(i)
        const b = colorAttr.getZ(i)
        colorAttr.setXYZ(
          i,
          r + (paintColor.r - r) * t,
          g + (paintColor.g - g) * t,
          b + (paintColor.b - b) * t,
        )
      }
    }

    posAttr.needsUpdate = true
    if (colorAttr) colorAttr.needsUpdate = true
    this.geometry.computeVertexNormals()
  }

  public clear(): void {
    if (this.mesh) {
      this.group.remove(this.mesh)
      ;(this.mesh.material as THREE.Material).dispose()
      this.mesh = null
    }
    if (this.waterMesh) {
      this.group.remove(this.waterMesh)
      this.waterMesh.geometry.dispose()
      ;(this.waterMesh.material as THREE.Material).dispose()
      this.waterMesh = null
    }
    if (this.geometry) {
      this.geometry.dispose()
      this.geometry = null
    }
  }
}
