export type Vec3 = [number, number, number]

export type PartShape = 'Brick' | 'Sphere' | 'Cylinder' | 'Wedge' | 'Truss' | 'Seat'

export type PartMaterial =
  | 'Plastic'
  | 'SmoothPlastic'
  | 'Grass'
  | 'Wood'
  | 'Metal'
  | 'Neon'
  | 'Glass'
  | 'Concrete'
  | 'Marble'

export type NvloClassName =
  | 'World'
  | 'Workspace'
  | 'Lighting'
  | 'ServerScriptService'
  | 'StarterGui'
  | 'ReplicatedStorage'
  | 'Model'
  | 'Folder'
  | 'Tool'
  | 'Humanoid'
  | 'Part'
  | 'MeshPart'
  | 'SpawnLocation'
  | 'PointLight'
  | 'SpotLight'
  | 'SurfaceLight'
  | 'Script'
  | 'LocalScript'
  | 'ModuleScript'
  | 'ScreenGui'
  | 'Frame'
  | 'TextLabel'
  | 'TextButton'
  | 'ImageLabel'
  | 'ImageButton'
  | 'TextBox'
  | 'ScrollingFrame'
  | 'ClickDetector'
  | 'Decal'
  | 'Dialog'
  | 'DialogChoice'
  | 'DragDetector'
  | 'MaterialVariant'
  | 'ProximityPrompt'
  | 'SurfaceAppearance'
  | 'ParticleEmitter'
  | 'Sound'
  | 'BoolValue'
  | 'IntValue'
  | 'NumberValue'
  | 'StringValue'
  | 'ObjectValue'

export type UiElementClass = 'Frame' | 'TextLabel' | 'TextButton' | 'ImageLabel'

export interface NvloInstanceData {
  id: string
  name: string
  className: NvloClassName
  properties: Record<string, string | number | boolean | Vec3>
  children: NvloInstanceData[]
}

let _nextId = 1
export function generateId(prefix = 'inst'): string {
  _nextId += 1
  return `${prefix}_${Date.now().toString(36)}_${_nextId}`
}

export function createPartData(
  name: string,
  shape: PartShape = 'Brick',
  position: Vec3 = [0, 2, 0],
  size: Vec3 = [4, 2, 4],
  color = '#a3a2a5',
  material: PartMaterial = 'Plastic',
  extra: Record<string, string | number | boolean | Vec3> = {},
): NvloInstanceData {
  return {
    id: generateId('part'),
    name,
    className: extra.IsSpawn ? 'SpawnLocation' : 'Part',
    properties: {
      Name: name,
      Shape: shape,
      Position: position,
      Rotation: [0, 0, 0] as Vec3,
      Size: size,
      Color: color,
      Material: material,
      Transparency: 0,
      Anchored: true,
      CanCollide: true,
      Locked: false,
      ...extra,
    },
    children: [],
  }
}

export function createScreenGuiData(name = 'ScreenGui'): NvloInstanceData {
  return {
    id: generateId('screengui'),
    name,
    className: 'ScreenGui',
    properties: {
      Name: name,
      Enabled: true,
      ResetOnSpawn: true,
      DisplayOrder: 0,
    },
    children: [],
  }
}

export function createUiElementData(
  className: UiElementClass,
  name?: string,
): NvloInstanceData {
  const label = name || className
  const baseProps: Record<string, string | number | boolean | Vec3> = {
    Name: label,
    Visible: true,
    PositionX: 120,
    PositionY: 120,
    ScaleX: 0,
    ScaleY: 0,
    Width: className === 'Frame' ? 200 : 180,
    Height: className === 'Frame' ? 120 : 44,
    ScaleW: 0,
    ScaleH: 0,
    AnchorPointX: 0,
    AnchorPointY: 0,
    Rotation: 0,
    ZIndex: 1,
    BackgroundColor: '#ffffff',
    BackgroundTransparency: 0,
    CornerRadius: 0,
    BorderWidth: 0,
    BorderColor: '#000000',
    BorderTransparency: 0,
    GradientColor: '',
    GradientAngle: 90,
    BackdropBlur: 0,
    DropShadow: false,
  }
  if (className === 'Frame') {
    baseProps.LayoutDirection = 'None'
    baseProps.LayoutGap = 6
    baseProps.Padding = 0
  }
  if (className === 'TextLabel' || className === 'TextButton') {
    baseProps.Text = className === 'TextButton' ? 'TextButton' : 'TextLabel'
    baseProps.TextColor = '#0a0a0a'
    baseProps.FontSize = 14
    baseProps.FontFamily = 'Sans'
    baseProps.FontWeight = 'Normal'
    baseProps.TextAlignX = 'Center'
    baseProps.TextAlignY = 'Center'
    baseProps.TextWrapped = false
    baseProps.TextTransparency = 0
    baseProps.TextStrokeWidth = 0
    baseProps.TextStrokeColor = '#000000'
  }
  if (className === 'TextButton') {
    baseProps.HoverBackgroundColor = ''
    baseProps.HoverScale = 1
  }
  if (className === 'ImageLabel') {
    baseProps.ImageUrl = ''
    baseProps.ImageScaleType = 'Fit'
    baseProps.ImageTransparency = 0
  }
  return {
    id: generateId('ui'),
    name: label,
    className,
    properties: baseProps,
    children: [],
  }
}

export function createInstanceData(className: NvloClassName): NvloInstanceData {
  switch (className) {
    case 'Part':
      return createPartData(
        'Part',
        'Brick',
        [Math.round((Math.random() - 0.5) * 10), 4, Math.round((Math.random() - 0.5) * 10)],
        [4, 2, 4],
        '#a3a2a5',
        'Plastic',
      )
    case 'MeshPart': {
      const part = createPartData(
        'MeshPart',
        'Brick',
        [Math.round((Math.random() - 0.5) * 10), 4, Math.round((Math.random() - 0.5) * 10)],
        [4, 4, 4],
        '#a3a2a5',
        'Plastic',
      )
      return { ...part, className: 'MeshPart', properties: { ...part.properties, MeshId: '' } }
    }
    case 'SpawnLocation':
      return createPartData(
        'SpawnLocation',
        'Brick',
        [0, 0.5, 0],
        [6, 1, 6],
        '#a3a2a5',
        'SmoothPlastic',
        { IsSpawn: true },
      )
    case 'ScreenGui':
      return createScreenGuiData()
    case 'Frame':
    case 'TextLabel':
    case 'TextButton':
    case 'ImageLabel':
      return createUiElementData(className)
    case 'ImageButton':
    case 'TextBox':
    case 'ScrollingFrame': {
      const base = createUiElementData('Frame', className)
      return {
        ...base,
        className,
        properties: {
          ...base.properties,
          ...(className === 'TextBox'
            ? {
                Text: '',
                PlaceholderText: 'TextBox',
                TextColor: '#0a0a0a',
                FontSize: 14,
                FontFamily: 'Sans',
                FontWeight: 'Normal',
                TextAlignX: 'Left',
                TextAlignY: 'Center',
                TextWrapped: false,
                TextTransparency: 0,
              }
            : {}),
          ...(className === 'ImageButton'
            ? {
                ImageUrl: '',
                ImageScaleType: 'Fit',
                ImageTransparency: 0,
                HoverBackgroundColor: '',
                HoverScale: 1,
              }
            : {}),
        },
      }
    }
    case 'Script':
    case 'LocalScript':
    case 'ModuleScript':
      return {
        id: generateId('script'),
        name: className,
        className,
        properties: {
          Name: className,
          Enabled: true,
          Source: 'print("Hello world!")',
        },
        children: [],
      }
    case 'PointLight':
    case 'SpotLight':
    case 'SurfaceLight':
      return {
        id: generateId('light'),
        name: className,
        className,
        properties: { Name: className, Enabled: true, Brightness: 1, Range: 8, Color: '#ffffff' },
        children: [],
      }
    case 'ClickDetector':
      return {
        id: generateId('inst'),
        name: className,
        className,
        properties: { Name: className, MaxActivationDistance: 32 },
        children: [],
      }
    case 'ProximityPrompt':
      return {
        id: generateId('inst'),
        name: className,
        className,
        properties: {
          Name: className,
          ActionText: 'Interact',
          ObjectText: '',
          HoldDuration: 0,
          MaxActivationDistance: 10,
          Enabled: true,
        },
        children: [],
      }
    case 'Decal':
      return {
        id: generateId('inst'),
        name: className,
        className,
        properties: { Name: className, Texture: '', Transparency: 0, Face: 'Front' },
        children: [],
      }
    case 'Sound':
      return {
        id: generateId('inst'),
        name: className,
        className,
        properties: { Name: className, SoundId: '', Volume: 0.5, Looped: false, Playing: false },
        children: [],
      }
    case 'BoolValue':
      return {
        id: generateId('val'),
        name: className,
        className,
        properties: { Name: className, Value: false },
        children: [],
      }
    case 'IntValue':
    case 'NumberValue':
      return {
        id: generateId('val'),
        name: className,
        className,
        properties: { Name: className, Value: 0 },
        children: [],
      }
    case 'StringValue':
      return {
        id: generateId('val'),
        name: className,
        className,
        properties: { Name: className, Value: '' },
        children: [],
      }
    default:
      return {
        id: generateId('inst'),
        name: className,
        className,
        properties: { Name: className },
        children: [],
      }
  }
}

export function createRigModelData(
  preset: string,
  rigType: 'R15' | 'R6',
  bodyShape: 'Masculine' | 'Feminine',
): NvloInstanceData {
  const offsetX = Math.round((Math.random() - 0.5) * 8)
  const offsetZ = Math.round((Math.random() - 0.5) * 8)

  const humanoid: NvloInstanceData = {
    id: generateId('hum'),
    name: 'Humanoid',
    className: 'Humanoid',
    properties: {
      Name: 'Humanoid',
      RigType: rigType,
      WalkSpeed: 8,
      JumpPower: 50,
      MaxHealth: 100,
      Health: 100,
    },
    children: [],
  }

  const rigName = preset === 'Man' ? 'Man' : 'YourAvatar'
  return {
    id: generateId('rig'),
    name: rigName,
    className: 'Model',
    properties: {
      Name: rigName,
      Preset: preset,
      RigType: rigType,
      BodyShape: bodyShape,
      RigModelUrl: '/models/Novelo_Player.glb',
      Position: [offsetX, 0, offsetZ] as Vec3,
      Rotation: [0, 0, 0] as Vec3,
    },
    children: [humanoid],
  }
}

export function findInstanceById(root: NvloInstanceData, id: string): NvloInstanceData | null {
  if (root.id === id) return root
  for (const child of root.children) {
    const found = findInstanceById(child, id)
    if (found) return found
  }
  return null
}

export function cloneInstanceTree(node: NvloInstanceData): NvloInstanceData {
  return JSON.parse(JSON.stringify(node)) as NvloInstanceData
}

export function collectParts(node: NvloInstanceData, out: NvloInstanceData[] = []): NvloInstanceData[] {
  if (
    node.className === 'ReplicatedStorage' ||
    node.className === 'ServerScriptService' ||
    node.className === 'StarterGui'
  ) {
    return out
  }
  if (node.className === 'Part' || node.className === 'SpawnLocation' || node.className === 'MeshPart') {
    out.push(node)
  }
  for (const child of node.children || []) {
    collectParts(child, out)
  }
  return out
}

function findParentAndIndex(
  root: NvloInstanceData,
  targetId: string,
): { parent: NvloInstanceData; index: number } | null {
  for (let i = 0; i < (root.children?.length || 0); i++) {
    const child = root.children[i]
    if (child.id === targetId) return { parent: root, index: i }
    const sub = findParentAndIndex(child, targetId)
    if (sub) return sub
  }
  return null
}

export function reparentInstance(
  root: NvloInstanceData,
  childId: string,
  targetId: string,
  position: 'inside' | 'before' | 'after' = 'inside',
): boolean {
  if (childId === targetId) return false
  const childNode = findInstanceById(root, childId)
  const targetNode = findInstanceById(root, targetId)
  if (!childNode || !targetNode) return false
  // Prevent dropping a node into itself or any of its own descendants
  if (findInstanceById(childNode, targetId)) return false

  if (position === 'inside') {
    if (!removeInstanceById(root, childId)) return false
    if (!targetNode.children) targetNode.children = []
    targetNode.children.push(childNode)
    return true
  }

  // Reorder before/after targetId inside targetId's parent
  if (!removeInstanceById(root, childId)) return false
  const targetLoc = findParentAndIndex(root, targetId)
  if (!targetLoc) return false
  const insertIdx = position === 'before' ? targetLoc.index : targetLoc.index + 1
  targetLoc.parent.children.splice(insertIdx, 0, childNode)
  return true
}

export function removeInstanceById(root: NvloInstanceData, id: string): boolean {
  const idx = root.children.findIndex((c) => c.id === id)
  if (idx !== -1) {
    root.children.splice(idx, 1)
    return true
  }
  for (const child of root.children) {
    if (removeInstanceById(child, id)) return true
  }
  return false
}
