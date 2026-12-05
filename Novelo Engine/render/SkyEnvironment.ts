import * as THREE from 'three'

export type LightingPreset = 'BrightDay' | 'GoldenSunset' | 'StarryMidnight' | 'CyberpunkNeon'

interface SkyPalette {
  top: string
  horizon: string
  bottom: string
  sunColor: string
  sunIntensity: number
  sunPos: [number, number, number]
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  rimColor: string
  fogColor: string
}

const PALETTES: Record<LightingPreset, SkyPalette> = {
  BrightDay: {
    top: '#2563eb',
    horizon: '#7dd3fc',
    bottom: '#e0f2fe',
    sunColor: '#fff6e8',
    sunIntensity: 1.75,
    sunPos: [62, 88, 48],
    hemiSky: '#bae6fd',
    hemiGround: '#3b4a3f',
    hemiIntensity: 0.62,
    rimColor: '#93c5fd',
    fogColor: '#bae6fd',
  },
  GoldenSunset: {
    top: '#3b0764',
    horizon: '#fb923c',
    bottom: '#fde047',
    sunColor: '#fed7aa',
    sunIntensity: 1.9,
    sunPos: [-85, 30, -55],
    hemiSky: '#fdba74',
    hemiGround: '#312e81',
    hemiIntensity: 0.95,
    rimColor: '#f472b6',
    fogColor: '#fdba74',
  },
  StarryMidnight: {
    top: '#020617',
    horizon: '#1e1b4b',
    bottom: '#312e81',
    sunColor: '#cbd5e1',
    sunIntensity: 0.9,
    sunPos: [40, 75, -50],
    hemiSky: '#6366f1',
    hemiGround: '#0f172a',
    hemiIntensity: 0.75,
    rimColor: '#38bdf8',
    fogColor: '#1e1b4b',
  },
  CyberpunkNeon: {
    top: '#090d16',
    horizon: '#9333ea',
    bottom: '#06b6d4',
    sunColor: '#f5d0fe',
    sunIntensity: 1.5,
    sunPos: [-45, 65, 55],
    hemiSky: '#c084fc',
    hemiGround: '#083344',
    hemiIntensity: 0.9,
    rimColor: '#22d3ee',
    fogColor: '#581c87',
  },
}

export class SkyEnvironment {
  private skyMesh: THREE.Mesh
  private skyMat: THREE.ShaderMaterial
  private sunLight: THREE.DirectionalLight
  private rimLight: THREE.DirectionalLight
  private hemiLight: THREE.HemisphereLight
  private ambientLight: THREE.AmbientLight
  private sunOffset = new THREE.Vector3(62, 88, 48)
  private scene: THREE.Scene
  private renderer: THREE.WebGLRenderer
  private pmrem: THREE.PMREMGenerator
  private currentEnv: THREE.WebGLRenderTarget | null = null

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene
    this.renderer = renderer
    this.pmrem = new THREE.PMREMGenerator(renderer)

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#2563eb') },
        horizonColor: { value: new THREE.Color('#7dd3fc') },
        bottomColor: { value: new THREE.Color('#e0f2fe') },
        sunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
        sunColor: { value: new THREE.Color('#fff5e0') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.52))
            : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.55));
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sunDot, 140.0) * 1.5;
          col += sunColor * pow(sunDot, 10.0) * 0.28;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 20), this.skyMat)
    this.skyMesh.frustumCulled = false
    this.scene.add(this.skyMesh)

    this.hemiLight = new THREE.HemisphereLight('#bae6fd', '#3b4a3f', 0.62)
    this.scene.add(this.hemiLight)

    this.ambientLight = new THREE.AmbientLight('#e2e8f0', 0.16)
    this.scene.add(this.ambientLight)

    this.sunLight = new THREE.DirectionalLight('#fff6e8', 1.75)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(2048, 2048)
    this.sunLight.shadow.radius = 3
    this.sunLight.shadow.bias = -0.00015
    this.sunLight.shadow.normalBias = 0.04
    this.sunLight.shadow.camera.near = 1
    this.sunLight.shadow.camera.far = 280
    const d = 75
    this.sunLight.shadow.camera.left = -d
    this.sunLight.shadow.camera.right = d
    this.sunLight.shadow.camera.top = d
    this.sunLight.shadow.camera.bottom = -d
    this.scene.add(this.sunLight)
    this.scene.add(this.sunLight.target)

    this.rimLight = new THREE.DirectionalLight('#93c5fd', 0.25)
    this.rimLight.position.set(-55, 40, -55)
    this.scene.add(this.rimLight)

    this.applyPreset('BrightDay')
  }

  public applyPreset(preset: LightingPreset): void {
    const p = PALETTES[preset] || PALETTES.BrightDay
    this.skyMat.uniforms.topColor.value.set(p.top)
    this.skyMat.uniforms.horizonColor.value.set(p.horizon)
    this.skyMat.uniforms.bottomColor.value.set(p.bottom)
    this.skyMat.uniforms.sunColor.value.set(p.sunColor)
    this.skyMat.uniforms.sunDir.value.set(...p.sunPos).normalize()

    this.sunOffset.set(...p.sunPos)
    this.sunLight.color.set(p.sunColor)
    this.sunLight.intensity = p.sunIntensity
    this.sunLight.position.copy(this.sunOffset)

    this.hemiLight.color.set(p.hemiSky)
    this.hemiLight.groundColor.set(p.hemiGround)
    this.hemiLight.intensity = p.hemiIntensity

    this.rimLight.color.set(p.rimColor)

    this.scene.fog = new THREE.Fog(p.fogColor, 175, 520)

    const envScene = new THREE.Scene()
    const envSky = new THREE.Mesh(this.skyMesh.geometry, this.skyMat)
    envScene.add(envSky)
    if (this.currentEnv) this.currentEnv.dispose()
    this.currentEnv = this.pmrem.fromScene(envScene, 0.04)
    this.scene.environment = this.currentEnv.texture
    this.scene.environmentIntensity = 0.72
  }

  public updateShadowCenter(center: THREE.Vector3): void {
    // Snap shadow frustum center to 2-stud increments to eliminate shadow swimming
    const sx = Math.round(center.x / 2) * 2
    const sz = Math.round(center.z / 2) * 2
    this.sunLight.target.position.set(sx, 0, sz)
    this.sunLight.position.set(sx + this.sunOffset.x, this.sunOffset.y, sz + this.sunOffset.z)
    this.sunLight.target.updateMatrixWorld()
  }

  public dispose(): void {
    if (this.currentEnv) this.currentEnv.dispose()
    this.pmrem.dispose()
    this.skyMesh.geometry.dispose()
    this.skyMat.dispose()
  }
}
