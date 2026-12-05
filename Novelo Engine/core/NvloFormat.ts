import { NvloInstanceData, createPartData, generateId } from './Instance'

export interface NvloDocument {
  format: 'nvlo'
  version: 1
  metadata: {
    name: string
    createdAt: string
  }
  lighting: {
    preset: 'BrightDay' | 'GoldenSunset' | 'StarryMidnight' | 'CyberpunkNeon'
    sunColor: string
    ambientColor: string
    fogEnabled: boolean
  }
  root: NvloInstanceData
}

export function createStarterWorld(projectName = 'MyNoveloWorld'): NvloDocument {
  const baseplate = createPartData(
    'Baseplate',
    'Brick',
    [0, -1, 0],
    [120, 2, 120],
    '#4b974b',
    'Grass',
    { Locked: true },
  )

  const spawn = createPartData(
    'SpawnLocation',
    'Brick',
    [0, 0.5, 0],
    [6, 1, 6],
    '#e5e7eb',
    'SmoothPlastic',
    { IsSpawn: true },
  )

  const mainScript: NvloInstanceData = {
    id: generateId('script'),
    name: 'GameLoop',
    className: 'Script',
    properties: {
      Name: 'GameLoop',
      Source:
        '// Novelo Engine Script\nprint("[Novelo Engine] World initialized!");\n',
      Disabled: false,
    },
    children: [],
  }

  return {
    format: 'nvlo',
    version: 1,
    metadata: {
      name: projectName,
      createdAt: new Date().toISOString(),
    },
    lighting: {
      preset: 'BrightDay',
      sunColor: '#fff7e6',
      ambientColor: '#94a3b8',
      fogEnabled: false,
    },
    root: {
      id: 'world',
      name: 'World',
      className: 'World',
      properties: { Name: 'World' },
      children: [
        {
          id: 'workspace',
          name: 'Workspace',
          className: 'Workspace',
          properties: { Name: 'Workspace', Gravity: 196.2 },
          children: [baseplate, spawn],
        },
        {
          id: 'lighting',
          name: 'Lighting',
          className: 'Lighting',
          properties: { Name: 'Lighting', TimeOfDay: '14:00:00', Brightness: 2 },
          children: [],
        },
        {
          id: 'server_script_service',
          name: 'ServerScriptService',
          className: 'ServerScriptService',
          properties: { Name: 'ServerScriptService' },
          children: [mainScript],
        },
        {
          id: 'starter_gui',
          name: 'StarterGui',
          className: 'StarterGui',
          properties: { Name: 'StarterGui' },
          children: [],
        },
        {
          id: 'replicated_storage',
          name: 'ReplicatedStorage',
          className: 'ReplicatedStorage',
          properties: { Name: 'ReplicatedStorage' },
          children: [],
        },
      ],
    },
  }
}

export function serializeNvlo(doc: NvloDocument): string {
  return JSON.stringify(doc, null, 2)
}

export function deserializeNvlo(raw: string): NvloDocument {
  const parsed = JSON.parse(raw) as NvloDocument
  if (!parsed || parsed.format !== 'nvlo' || !parsed.root) {
    throw new Error('Invalid .nvlo world file')
  }
  return parsed
}
