import { NvloDocument } from '../core/NvloFormat'
import {
  NvloClassName,
  NvloInstanceData,
  Vec3,
  cloneInstanceTree,
  createInstanceData,
  findInstanceById,
  generateId,
  removeInstanceById,
} from '../core/Instance'

export type LogFn = (msg: string, level?: 'info' | 'warn' | 'error') => void

class ScriptStoppedError extends Error {
  constructor() {
    super('ScriptStopped')
  }
}

/**
 * Lightweight Luau-to-async-JavaScript transpiler.
 * Preserves strings & comments while translating Luau control flow,
 * operators, tables, `:` method calls, and `task.wait` / `wait`.
 */
export function transpileLuau(source: string): string {
  // If code looks like raw JS (const / let / =>), pass through with wait support
  if (/^\s*(const|let|var|async\s+function)\b/m.test(source) || /=>/.test(source)) {
    return source
  }

  const tokens: { type: 'code' | 'str' | 'comment'; text: string }[] = []
  let i = 0
  let buf = ''
  const flush = () => {
    if (buf) {
      tokens.push({ type: 'code', text: buf })
      buf = ''
    }
  }

  while (i < source.length) {
    // Multi-line comment --[[ ... ]]
    if (source.startsWith('--[[', i)) {
      flush()
      const end = source.indexOf(']]', i + 4)
      const slice = end === -1 ? source.slice(i) : source.slice(i, end + 2)
      tokens.push({ type: 'comment', text: `/*${slice.slice(4, end === -1 ? undefined : -2)}*/` })
      i = end === -1 ? source.length : end + 2
      continue
    }
    // Single-line comment -- ...
    if (source.startsWith('--', i)) {
      flush()
      const nl = source.indexOf('\n', i)
      const slice = nl === -1 ? source.slice(i) : source.slice(i, nl)
      tokens.push({ type: 'comment', text: `//${slice.slice(2)}` })
      i = nl === -1 ? source.length : nl
      continue
    }
    // String literals "..." or '...' or `...`
    const ch = source[i]
    if (ch === '"' || ch === "'" || ch === '`') {
      flush()
      const quote = ch
      let j = i + 1
      while (j < source.length) {
        if (source[j] === '\\') {
          j += 2
          continue
        }
        if (source[j] === quote) {
          j += 1
          break
        }
        j += 1
      }
      tokens.push({ type: 'str', text: source.slice(i, j) })
      i = j
      continue
    }
    buf += ch
    i += 1
  }
  flush()

  const transformCode = (code: string): string => {
    let s = code

    // Table key syntax inside { ... }: [key] = val -> [key]: val, ident = val -> ident: val
    // Careful not to touch ==, ~=, <=, >=
    s = s.replace(/([\{,]\s*)\[([^\]]+)\]\s*=(?!=)/g, '$1[$2]:')
    s = s.replace(/([\{,]\s*)([A-Za-z_]\w*)\s*=(?!=)/g, '$1$2:')

    // Method definitions: local function obj:method(...) or function obj:method(...)
    s = s.replace(
      /\blocal\s+function\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/g,
      'let $1 = async function($2) {',
    )
    s = s.replace(
      /\bfunction\s+([A-Za-z_]\w*(?:[.:][A-Za-z_]\w*)+)\s*\(([^)]*)\)/g,
      (_, path: string, args: string) => `${path.replace(/:/g, '.')} = async function(${args}) {`,
    )
    s = s.replace(/\bfunction\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/g, 'async function $1($2) {')
    s = s.replace(/\bfunction\s*\(([^)]*)\)/g, 'async function($1) {')

    // Local variables
    s = s.replace(/\blocal\s+/g, 'let ')

    // Control flow
    // Numeric for: for i = start, stop, step do  OR  for i = start, stop do
    s = s.replace(
      /\bfor\s+([A-Za-z_]\w*)\s*=\s*([^,\n]+),\s*([^,\n]+),\s*([^\n]+?)\s+do\b/g,
      'for (let $1 = $2; ($4) >= 0 ? $1 <= $3 : $1 >= $3; $1 += $4) {',
    )
    s = s.replace(
      /\bfor\s+([A-Za-z_]\w*)\s*=\s*([^,\n]+),\s*([^\n]+?)\s+do\b/g,
      'for (let $1 = $2; $1 <= $3; $1 += 1) {',
    )
    // Generic for: for k, v in pairs(t) do / ipairs(t) do
    s = s.replace(
      /\bfor\s+([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*)\s+in\s+(?:i?pairs)\s*\(([^)]+)\)\s+do\b/g,
      'for (const [$1, $2] of __pairs($3)) {',
    )
    s = s.replace(/\bfor\s+([A-Za-z_]\w*)\s+in\s+([^\n]+?)\s+do\b/g, 'for (const $1 of $2) {')

    s = s.replace(/\belseif\s+([^\n]+?)\s+then\b/g, '} else if ($1) {')
    s = s.replace(/\bif\s+([^\n]+?)\s+then\b/g, 'if ($1) {')
    s = s.replace(/\belse\b/g, '} else {')
    s = s.replace(/\bwhile\s+([^\n]+?)\s+do\b/g, 'while ($1) {')
    s = s.replace(/\brepeat\b/g, 'do {')
    s = s.replace(/\buntil\s+([^\n]+)/g, '} while (!($1))')
    s = s.replace(/\bdo\b/g, '{')
    s = s.replace(/\bend\b/g, '}')

    // Operators & literals
    s = s.replace(/~=/g, '!==')
    s = s.replace(/(^|[^=!<>])==([^=]|$)/g, '$1===$2')
    s = s.replace(/\band\b/g, '&&')
    s = s.replace(/\bor\b/g, '||')
    s = s.replace(/\bnot\s+/g, '!')
    s = s.replace(/\bnil\b/g, 'null')
    s = s.replace(/\.\./g, '+')
    s = s.replace(/#([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)/g, '__len($1)')

    // Method calls: obj:Method( -> obj.Method(
    s = s.replace(/([A-Za-z_]\w*|\))\s*:\s*([A-Za-z_]\w*)\s*\(/g, '$1.$2(')

    // Luau typeof(x) -> __typeof(x) (avoid JS reserved keyword)
    s = s.replace(/\btypeof\s*\(/g, '__typeof(')

    // Await task.wait / wait
    s = s.replace(/\btask\.wait\s*\(/g, 'await task.wait(')
    s = s.replace(/(?<![.\w])wait\s*\(/g, 'await wait(')

    return s
  }

  return tokens
    .map((t) => (t.type === 'code' ? transformCode(t.text) : t.text))
    .join('')
}

function color3ToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  )
}

export class ScriptRuntime {
  private heartbeatCallbacks: ((dt: number) => void)[] = []
  private touchListeners = new Map<string, ((other: any) => void)[]>()
  private guiClickListeners = new Map<string, (() => void)[]>()
  private guiHoverEnterListeners = new Map<string, (() => void)[]>()
  private guiHoverLeaveListeners = new Map<string, (() => void)[]>()
  private textBoxFocusLostListeners = new Map<string, ((enterPressed: boolean) => void)[]>()
  private moduleCache = new Map<string, any>()
  private running = false
  private runToken = 0
  private onNpcMoveTo?: (rigId: string, target: [number, number, number], walkSpeed: number) => void
  private onPlayerDamage?: (amount: number) => void
  private getPlayerPosition?: () => [number, number, number]
  private getPlayerWalkSpeed?: () => number
  private setPlayerWalkSpeed?: (speed: number) => void
  private localPlayerRootProxy: any = null

  public setNpcHooks(hooks: {
    onNpcMoveTo?: (rigId: string, target: [number, number, number], walkSpeed: number) => void
    onPlayerDamage?: (amount: number) => void
    getPlayerPosition?: () => [number, number, number]
    getPlayerWalkSpeed?: () => number
    setPlayerWalkSpeed?: (speed: number) => void
  }): void {
    this.onNpcMoveTo = hooks.onNpcMoveTo
    this.onPlayerDamage = hooks.onPlayerDamage
    this.getPlayerPosition = hooks.getPlayerPosition
    this.getPlayerWalkSpeed = hooks.getPlayerWalkSpeed
    this.setPlayerWalkSpeed = hooks.setPlayerWalkSpeed
  }

  private buildEnv(
    doc: NvloDocument,
    onSyncPart: (inst: NvloInstanceData) => void,
    log: LogFn,
    token: number,
  ) {
    const proxyCache = new WeakMap<NvloInstanceData, any>()

    const findParentNode = (root: NvloInstanceData, targetId: string): NvloInstanceData | null => {
      for (const c of root.children) {
        if (c.id === targetId) return root
        const sub = findParentNode(c, targetId)
        if (sub) return sub
      }
      return null
    }

    const wrap = (node: NvloInstanceData): any => {
      if (proxyCache.has(node)) return proxyCache.get(node)

      const methods: Record<string, any> = {
        FindFirstChild: (name: string, recursive = false): any => {
          const direct = node.children.find((c) => c.name === name)
          if (direct) return wrap(direct)
          if (recursive) {
            const walk = (arr: NvloInstanceData[]): NvloInstanceData | null => {
              for (const c of arr) {
                if (c.name === name) return c
                const found = walk(c.children)
                if (found) return found
              }
              return null
            }
            const res = walk(node.children)
            if (res) return wrap(res)
          }
          return null
        },
        WaitForChild: async (name: string, timeout = 5): Promise<any> => {
          const deadline = Date.now() + timeout * 1000
          while (Date.now() < deadline) {
            if (!this.running || this.runToken !== token) throw new ScriptStoppedError()
            const found = node.children.find((c) => c.name === name)
            if (found) return wrap(found)
            await new Promise((r) => setTimeout(r, 50))
          }
          return null
        },
        GetChildren: () => node.children.map((c) => wrap(c)),
        GetDescendants: () => {
          const out: any[] = []
          const walk = (arr: NvloInstanceData[]) => {
            for (const c of arr) {
              out.push(wrap(c))
              walk(c.children)
            }
          }
          walk(node.children)
          return out
        },
        IsA: (cls: string) => node.className === cls,
        FindFirstChildOfClass: (cls: string) => {
          const direct = node.children.find((c) => c.className === cls)
          return direct ? wrap(direct) : null
        },
        MoveTo: (target: any) => {
          if (node.className !== 'Humanoid') return
          const parentRig = findParentNode(doc.root, node.id)
          if (!parentRig) return
          const tx = Number(target?.X ?? target?.[0] ?? 0) || 0
          const ty = Number(target?.Y ?? target?.[1] ?? 0) || 0
          const tz = Number(target?.Z ?? target?.[2] ?? 0) || 0
          const speed = Number(node.properties?.WalkSpeed ?? 16) || 16
          this.onNpcMoveTo?.(parentRig.id, [tx, ty, tz], speed)
        },
        TakeDamage: (amount = 0) => {
          if (node.className !== 'Humanoid') return
          const dmg = Math.max(0, Number(amount) || 0)
          const cur = Number(node.properties?.Health ?? 100)
          node.properties.Health = Math.max(0, cur - dmg)
        },
        Clone: () => {
          const cloned = cloneInstanceTree(node)
          const reId = (n: NvloInstanceData) => {
            n.id = generateId('inst')
            for (const c of n.children) reId(c)
          }
          reId(cloned)
          return wrap(cloned)
        },
        Destroy: () => {
          removeInstanceById(doc.root, node.id)
          onSyncPart(node)
        },
      }

      const makeSignal = <T extends (...args: any[]) => void>(map: Map<string, T[]>) => ({
        Connect: (fn: T) => {
          const arr = map.get(node.id) || []
          arr.push(fn)
          map.set(node.id, arr)
          return {
            Disconnect: () => {
              const cur = map.get(node.id)
              if (!cur) return
              map.set(
                node.id,
                cur.filter((f) => f !== fn),
              )
            },
          }
        },
      })

      const touchedSignal = makeSignal(this.touchListeners)
      const guiClickSignal = makeSignal(this.guiClickListeners)
      const guiHoverEnterSignal = makeSignal(this.guiHoverEnterListeners)
      const guiHoverLeaveSignal = makeSignal(this.guiHoverLeaveListeners)
      const textBoxFocusLostSignal = makeSignal(this.textBoxFocusLostListeners)

      const isGuiClass = (cls: string) =>
        cls === 'ScreenGui' ||
        cls === 'Frame' ||
        cls === 'TextLabel' ||
        cls === 'TextButton' ||
        cls === 'ImageLabel' ||
        cls === 'ImageButton' ||
        cls === 'TextBox' ||
        cls === 'ScrollingFrame'

      const proxy = new Proxy(node, {
        get(target, prop) {
          if (prop === '__raw') return target
          if (prop === 'Name') return target.name
          if (prop === 'ClassName') return target.className
          if (prop === 'Parent') {
            const p = findParentNode(doc.root, target.id)
            return p ? wrap(p) : null
          }
          if (prop === 'Touched') return touchedSignal
          if (prop === 'MouseButton1Click' || prop === 'Activated') return guiClickSignal
          if (prop === 'MouseEnter') return guiHoverEnterSignal
          if (prop === 'MouseLeave') return guiHoverLeaveSignal
          if (prop === 'FocusLost') return textBoxFocusLostSignal
          if (typeof prop === 'string' && prop in methods) return methods[prop]
          if (typeof prop === 'string' && prop in target.properties) {
            const val = target.properties[prop]
            if (Array.isArray(val) && val.length === 3) {
              return makeVector3(val[0], val[1], val[2])
            }
            return val
          }
          if (typeof prop === 'string') {
            const child = target.children.find((c) => c.name === prop)
            if (child) return wrap(child)
          }
          return undefined
        },
        set(target, prop, value) {
          if (prop === 'Name') {
            target.name = String(value)
            target.properties.Name = target.name
            return true
          }
          if (prop === 'Parent') {
            removeInstanceById(doc.root, target.id)
            const nextParent = value?.__raw as NvloInstanceData | undefined
            if (nextParent) nextParent.children.push(target)
            if (
              target.className === 'Part' ||
              target.className === 'SpawnLocation' ||
              target.className === 'MeshPart' ||
              isGuiClass(target.className)
            ) {
              onSyncPart(target)
            }
            return true
          }
          if (typeof prop === 'string') {
            if (value && typeof value === 'object' && 'X' in value && 'Y' in value && 'Z' in value) {
              target.properties[prop] = [Number(value.X), Number(value.Y), Number(value.Z)] as Vec3
            } else if (value && typeof value === 'object' && '__hex' in value) {
              target.properties[prop] = String(value.__hex)
            } else {
              target.properties[prop] = value
            }
            if (
              target.className === 'Part' ||
              target.className === 'SpawnLocation' ||
              target.className === 'MeshPart' ||
              isGuiClass(target.className)
            ) {
              onSyncPart(target)
            }
            return true
          }
          return false
        },
      })

      proxyCache.set(node, proxy)
      return proxy
    }

    const makeVector3 = (x = 0, y = 0, z = 0) => ({
      X: x,
      Y: y,
      Z: z,
      Magnitude: Math.hypot(x, y, z),
      get Unit() {
        const m = Math.hypot(x, y, z) || 1
        return makeVector3(x / m, y / m, z / m)
      },
      Add: (o: any) => makeVector3(x + o.X, y + o.Y, z + o.Z),
      Sub: (o: any) => makeVector3(x - o.X, y - o.Y, z - o.Z),
      Mul: (s: number) => makeVector3(x * s, y * s, z * s),
      toString: () => `${x}, ${y}, ${z}`,
    })

    const Vector3 = {
      new: (x = 0, y = 0, z = 0) => makeVector3(x, y, z),
      zero: makeVector3(0, 0, 0),
      one: makeVector3(1, 1, 1),
    }

    const Color3 = {
      fromRGB: (r = 255, g = 255, b = 255) => ({ __hex: color3ToHex(r, g, b), R: r / 255, G: g / 255, B: b / 255 }),
      new: (r = 1, g = 1, b = 1) => ({ __hex: color3ToHex(r * 255, g * 255, b * 255), R: r, G: g, B: b }),
      fromHex: (hex: string) => ({ __hex: hex.startsWith('#') ? hex : `#${hex}` }),
    }

    const task = {
      wait: async (sec = 0.016) => {
        const ms = Math.max(1, sec * 1000)
        await new Promise((res) => setTimeout(res, ms))
        if (!this.running || this.runToken !== token) {
          throw new ScriptStoppedError()
        }
        return sec
      },
      spawn: (fn: (...args: any[]) => any, ...args: any[]) => {
        Promise.resolve().then(() => fn(...args)).catch((err) => {
          if (!(err instanceof ScriptStoppedError)) log(`[task.spawn] ${err?.message ?? err}`, 'error')
        })
      },
      delay: (sec: number, fn: (...args: any[]) => any, ...args: any[]) => {
        setTimeout(() => {
          if (!this.running || this.runToken !== token) return
          Promise.resolve(fn(...args)).catch((err) => {
            if (!(err instanceof ScriptStoppedError)) log(`[task.delay] ${err?.message ?? err}`, 'error')
          })
        }, Math.max(1, sec * 1000))
      },
    }

    const RunService = {
      Heartbeat: {
        Connect: (fn: (dt: number) => void) => {
          this.heartbeatCallbacks.push(fn)
          return {
            Disconnect: () => {
              this.heartbeatCallbacks = this.heartbeatCallbacks.filter((f) => f !== fn)
            },
          }
        },
      },
      RenderStepped: {
        Connect: (fn: (dt: number) => void) => RunService.Heartbeat.Connect(fn),
      },
      IsRunning: () => this.running,
    }

    const wsNode = findInstanceById(doc.root, 'workspace')
    const lightingNode = findInstanceById(doc.root, 'lighting')
    const sssNode = findInstanceById(doc.root, 'server_script_service')
    const sgNode = findInstanceById(doc.root, 'starter_gui')
    const rsNode = findInstanceById(doc.root, 'replicated_storage')

    const localHumanoid = {
      Name: 'Humanoid',
      ClassName: 'Humanoid',
      IsA: (cls: string) => cls === 'Humanoid',
      TakeDamage: (amount = 0) => {
        this.onPlayerDamage?.(Math.max(0, Number(amount) || 0))
      },
      get Health() {
        return typeof (window as any).__noveloPlayerHealth === 'number'
          ? (window as any).__noveloPlayerHealth
          : 100
      },
      MaxHealth: 100,
      get WalkSpeed() {
        return selfGetWalkSpeed()
      },
      set WalkSpeed(v: number) {
        selfSetWalkSpeed(v)
      },
    }

    const localCharacter: any = {
      Name: 'Player1',
      ClassName: 'Model',
      Humanoid: localHumanoid,
      FindFirstChild: (name: string) => {
        if (name === 'Humanoid') return localHumanoid
        if (name === 'HumanoidRootPart') return localRootPart
        return null
      },
      FindFirstChildOfClass: (cls: string) => (cls === 'Humanoid' ? localHumanoid : null),
    }

    const localRootPart: any = {
      Name: 'HumanoidRootPart',
      ClassName: 'Part',
      Parent: localCharacter,
      IsA: (cls: string) => cls === 'Part' || cls === 'BasePart',
      get Position() {
        const p = getPos()
        return makeVector3(p[0], p[1], p[2])
      },
    }

    const getPos = (): [number, number, number] =>
      this.getPlayerPosition ? this.getPlayerPosition() : [0, 4, 0]
    const selfGetWalkSpeed = () => (this.getPlayerWalkSpeed ? this.getPlayerWalkSpeed() : 16)
    const selfSetWalkSpeed = (v: number) =>
      this.setPlayerWalkSpeed?.(Math.max(0, Number(v) || 0))

    localCharacter.HumanoidRootPart = localRootPart
    this.localPlayerRootProxy = localRootPart

    const localPlayer = {
      Name: 'Player1',
      UserId: 1,
      Character: localCharacter,
    }

    const Players = {
      LocalPlayer: localPlayer,
      GetPlayers: () => [localPlayer],
    }

    const serviceMap: Record<string, any> = {
      Workspace: wsNode ? wrap(wsNode) : null,
      Lighting: lightingNode ? wrap(lightingNode) : null,
      ServerScriptService: sssNode ? wrap(sssNode) : null,
      StarterGui: sgNode ? wrap(sgNode) : null,
      ReplicatedStorage: rsNode ? wrap(rsNode) : null,
      RunService,
      Players,
    }

    const game = {
      Workspace: serviceMap.Workspace,
      Lighting: serviceMap.Lighting,
      ServerScriptService: serviceMap.ServerScriptService,
      StarterGui: serviceMap.StarterGui,
      ReplicatedStorage: serviceMap.ReplicatedStorage,
      RunService,
      Players,
      GetService: (name: string) => serviceMap[name] ?? null,
    }

    const Instance = {
      new: (className: string, parent?: any) => {
        const inst = createInstanceData(className as NvloClassName)
        const targetParent = (parent?.__raw as NvloInstanceData | undefined) ?? wsNode
        targetParent?.children.push(inst)
        if (inst.className === 'Part' || inst.className === 'SpawnLocation' || inst.className === 'MeshPart') {
          onSyncPart(inst)
        }
        return wrap(inst)
      },
    }

    const stringLib = {
      len: (s: string) => String(s).length,
      sub: (s: string, i: number, j?: number) => String(s).slice(i - 1, j),
      upper: (s: string) => String(s).toUpperCase(),
      lower: (s: string) => String(s).toLowerCase(),
      format: (fmt: string, ...args: any[]) => {
        let idx = 0
        return fmt.replace(/%[sdif]/g, () => String(args[idx++] ?? ''))
      },
    }

    const tableLib = {
      insert: (arr: any[], posOrVal: any, val?: any) => {
        if (val === undefined) arr.push(posOrVal)
        else arr.splice(posOrVal - 1, 0, val)
      },
      remove: (arr: any[], pos?: number) => {
        if (pos === undefined) return arr.pop()
        return arr.splice(pos - 1, 1)[0]
      },
    }

    const __pairs = (t: any): [any, any][] => {
      if (!t) return []
      if (Array.isArray(t)) return t.map((v, i) => [i + 1, v])
      return Object.entries(t)
    }
    const __len = (t: any): number => {
      if (!t) return 0
      if (typeof t === 'string' || Array.isArray(t)) return t.length
      return Object.keys(t).length
    }

    return {
      wrap,
      globals: {
        print: (...args: any[]) => log(args.map((a) => String(a)).join(' '), 'info'),
        warn: (...args: any[]) => log(args.map((a) => String(a)).join(' '), 'warn'),
        error: (msg: any) => {
          throw new Error(String(msg))
        },
        task,
        wait: task.wait,
        RunService,
        Workspace: serviceMap.Workspace,
        workspace: serviceMap.Workspace,
        Players,
        game,
        Instance,
        Vector3,
        Color3,
        math: Math,
        string: stringLib,
        table: tableLib,
        pairs: __pairs,
        ipairs: __pairs,
        __pairs,
        __len,
        tostring: (v: any) => String(v),
        tonumber: (v: any) => {
          const n = Number(v)
          return Number.isNaN(n) ? null : n
        },
        type: (v: any) => (v === null ? 'nil' : typeof v),
        __typeof: (v: any) => (v === null ? 'nil' : typeof v),
      },
    }
  }

  private executeSource(
    name: string,
    source: string,
    env: ReturnType<ScriptRuntime['buildEnv']>,
    scriptNode: NvloInstanceData | null,
    log: LogFn,
    returnExport = false,
  ): Promise<any> {
    const jsCode = transpileLuau(source)
    const g = env.globals
    const keys = Object.keys(g)
    const vals = keys.map((k) => (g as any)[k])

    const requireFn = async (mod: any) => {
      const raw = mod?.__raw as NvloInstanceData | undefined
      if (!raw) return null
      if (this.moduleCache.has(raw.id)) return this.moduleCache.get(raw.id)
      const modSrc = String(raw.properties.Source ?? '')
      const res = await this.executeSource(raw.name, modSrc, env, raw, log, true)
      this.moduleCache.set(raw.id, res)
      return res
    }

    const wrappedBody = returnExport
      ? `"use strict"; return (async () => {\n${jsCode}\n})();`
      : `"use strict"; return (async () => {\n${jsCode}\n})();`

    const fn = new Function(...keys, 'script', 'require', wrappedBody)
    return fn(...vals, scriptNode ? env.wrap(scriptNode) : null, requireFn).catch((err: any) => {
      if (err instanceof ScriptStoppedError) return null
      log(`[Script:${name}] ${err?.message ?? err}`, 'error')
      return null
    })
  }

  public start(doc: NvloDocument, onSyncPart: (inst: NvloInstanceData) => void, log: LogFn): void {
    this.stop()
    this.running = true
    this.runToken += 1
    const token = this.runToken

    const scripts: NvloInstanceData[] = []
    const walk = (n: NvloInstanceData) => {
      if (
        (n.className === 'Script' || n.className === 'LocalScript') &&
        n.properties.Enabled !== false &&
        !n.properties.Disabled
      ) {
        scripts.push(n)
      }
      for (const c of n.children) walk(c)
    }
    walk(doc.root)

    const env = this.buildEnv(doc, onSyncPart, log, token)

    for (const scr of scripts) {
      const source = String(scr.properties.Source ?? '')
      if (!source.trim()) continue
      try {
        void this.executeSource(scr.name, source, env, scr, log)
      } catch (err: any) {
        log(`[Script:${scr.name}] Syntax error: ${err?.message ?? err}`, 'error')
      }
    }
  }

  public runSnippet(
    source: string,
    doc: NvloDocument,
    onSyncPart: (inst: NvloInstanceData) => void,
    log: LogFn,
    scriptNode: NvloInstanceData | null = null,
  ): void {
    const prevRunning = this.running
    if (!this.running) {
      this.running = true
      this.runToken += 1
    }
    const env = this.buildEnv(doc, onSyncPart, log, this.runToken)
    try {
      void this.executeSource(scriptNode?.name || 'CommandBar', source, env, scriptNode, log).finally(() => {
        if (!prevRunning) {
          this.running = false
        }
      })
    } catch (err: any) {
      log(`[CommandBar] Syntax error: ${err?.message ?? err}`, 'error')
    }
  }

  public step(dt: number): void {
    if (!this.running) return
    for (const cb of this.heartbeatCallbacks) {
      try {
        cb(dt)
      } catch {
        // ignore per-frame runtime error
      }
    }
  }

  public emitTouch(partId: string, otherId: string): void {
    if (!this.running) return
    const listeners = this.touchListeners.get(partId)
    if (!listeners) return
    for (const fn of listeners) {
      try {
        fn(
          otherId === 'player' && this.localPlayerRootProxy
            ? this.localPlayerRootProxy
            : { Name: otherId, ClassName: 'Part' },
        )
      } catch {
        // ignore
      }
    }
  }

  public emitGuiClick(instanceId: string): void {
    if (!this.running) return
    const listeners = this.guiClickListeners.get(instanceId)
    if (!listeners) return
    for (const fn of listeners) {
      try {
        fn()
      } catch {
        // ignore
      }
    }
  }

  public emitGuiHover(instanceId: string, entered: boolean): void {
    if (!this.running) return
    const listeners = (entered ? this.guiHoverEnterListeners : this.guiHoverLeaveListeners).get(instanceId)
    if (!listeners) return
    for (const fn of listeners) {
      try {
        fn()
      } catch {
        // ignore
      }
    }
  }

  public emitTextBoxFocusLost(instanceId: string, enterPressed: boolean): void {
    if (!this.running) return
    const listeners = this.textBoxFocusLostListeners.get(instanceId)
    if (!listeners) return
    for (const fn of listeners) {
      try {
        fn(enterPressed)
      } catch {
        // ignore
      }
    }
  }

  public stop(): void {
    this.running = false
    this.runToken += 1
    this.heartbeatCallbacks = []
    this.touchListeners.clear()
    this.guiClickListeners.clear()
    this.guiHoverEnterListeners.clear()
    this.guiHoverLeaveListeners.clear()
    this.textBoxFocusLostListeners.clear()
    this.moduleCache.clear()
  }
}
