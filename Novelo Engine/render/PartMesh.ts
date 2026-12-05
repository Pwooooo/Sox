import * as THREE from 'three'
import { NvloInstanceData, PartMaterial, PartShape, Vec3 } from '../core/Instance'
import { applyPartMaterial } from './MaterialLibrary'

let _spawnDecalTex: THREE.Texture | null = null

function createWedgeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry()
  const hw = 0.5
  const hh = 0.5
  const hd = 0.5

  const positions = new Float32Array([
    -hw, -hh, -hd,  hw, -hh, -hd,  hw, -hh, hd,
    -hw, -hh, -hd,  hw, -hh, hd,  -hw, -hh, hd,
    -hw, -hh, -hd, -hw, hh, -hd,  hw, hh, -hd,
    -hw, -hh, -hd,  hw, hh, -hd,  hw, -hh, -hd,
    -hw, hh, -hd, -hw, -hh, hd,  hw, -hh, hd,
    -hw, hh, -hd,  hw, -hh, hd,  hw, hh, -hd,
    -hw, -hh, -hd, -hw, -hh, hd, -hw, hh, -hd,
     hw, -hh, -hd,  hw, hh, -hd,  hw, -hh, hd,
  ])

  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
    0, 0, 0, 1, 1, 1,
    0, 0, 1, 1, 1, 0,
    0, 1, 0, 0, 1, 0,
    0, 1, 1, 0, 1, 1,
    0, 0, 1, 0, 0, 1,
    0, 0, 0, 1, 1, 0,
  ])

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.computeVertexNormals()
  return geo
}

function createGeometryForShape(shape: PartShape): THREE.BufferGeometry {
  switch (shape) {
    case 'Sphere':
      return new THREE.SphereGeometry(0.5, 32, 22)
    case 'Cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 28)
    case 'Wedge':
      return createWedgeGeometry()
    case 'Truss':
    case 'Seat':
    case 'Brick':
    default:
      return new THREE.BoxGeometry(1, 1, 1)
  }
}

export function buildPartMesh(inst: NvloInstanceData): THREE.Mesh {
  const shape = (inst.properties.Shape as PartShape) || 'Brick'
  const geo = createGeometryForShape(shape)
  const mat = new THREE.MeshStandardMaterial()
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData.instanceId = inst.id

  syncMeshFromInstance(mesh, inst)
  return mesh
}

export function syncMeshFromInstance(mesh: THREE.Mesh, inst: NvloInstanceData): void {
  const pos = (inst.properties.Position as Vec3) || [0, 0, 0]
  const rot = (inst.properties.Rotation as Vec3) || [0, 0, 0]
  const size = (inst.properties.Size as Vec3) || [4, 2, 4]
  const matType = (inst.properties.Material as PartMaterial) || 'Plastic'
  const colorHex = (inst.properties.Color as string) || '#a3a2a5'
  const transparency = Number(inst.properties.Transparency ?? 0)

  mesh.position.set(pos[0], pos[1], pos[2])
  mesh.rotation.set(
    THREE.MathUtils.degToRad(rot[0]),
    THREE.MathUtils.degToRad(rot[1]),
    THREE.MathUtils.degToRad(rot[2]),
  )
  mesh.scale.set(Math.max(0.1, size[0]), Math.max(0.1, size[1]), Math.max(0.1, size[2]))

  const mat = mesh.material as THREE.MeshStandardMaterial
  applyPartMaterial(mat, matType, colorHex, transparency)

  // Real world-space PointLight for Neon parts so they illuminate nearby surfaces from any angle
  let neonLight = mesh.getObjectByName('__noveloNeonLight') as THREE.PointLight | undefined
  if (matType === 'Neon') {
    if (!neonLight) {
      neonLight = new THREE.PointLight(colorHex || '#ffffff', 2.2, 22, 1.6)
      neonLight.name = '__noveloNeonLight'
      mesh.add(neonLight)
    }
    neonLight.color.set(colorHex || '#ffffff')
  } else if (neonLight) {
    mesh.remove(neonLight)
    neonLight.dispose()
  }

  // Top-face decal for SpawnLocation
  const isSpawn = inst.className === 'SpawnLocation' || Boolean(inst.properties.IsSpawn)
  let spawnDecal = mesh.getObjectByName('__noveloSpawnDecal') as THREE.Mesh | undefined
  if (isSpawn) {
    if (!spawnDecal) {
      if (!_spawnDecalTex) {
        _spawnDecalTex = new THREE.TextureLoader().load('/textures/spawn-decal.png')
        _spawnDecalTex.colorSpace = THREE.SRGBColorSpace
      }
      const decalGeo = new THREE.PlaneGeometry(0.92, 0.92)
      const decalMat = new THREE.MeshStandardMaterial({
        map: _spawnDecalTex,
        transparent: true,
        roughness: 0.6,
        metalness: 0.05,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
      spawnDecal = new THREE.Mesh(decalGeo, decalMat)
      spawnDecal.name = '__noveloSpawnDecal'
      spawnDecal.userData.instanceId = inst.id
      spawnDecal.rotation.x = -Math.PI / 2
      spawnDecal.position.y = 0.503
      mesh.add(spawnDecal)
    }
  } else if (spawnDecal) {
    mesh.remove(spawnDecal)
    spawnDecal.geometry.dispose()
    ;(spawnDecal.material as THREE.Material).dispose()
  }
}
