import type { NvloDocument, NoveloViewport } from '@engine/index'

type NvloNode = NvloDocument['root']

function findNodeById(root: NvloNode, id: string): NvloNode | null {
  if (root.id === id) return root
  for (const child of root.children) {
    const found = findNodeById(child, id)
    if (found) return found
  }
  return null
}

/**
 * Wraps NoveloViewport's ScriptRuntime.emitTouch so touching any part with
 * `properties.KillBrick === true` immediately respawns the player.
 */
export function attachKillBrickHandler(
  viewport: NoveloViewport,
  getDoc: () => NvloDocument | null,
) {
  const scripts = (viewport as any).scripts
  if (!scripts || typeof scripts.emitTouch !== 'function' || scripts.__killBrickHooked) {
    return
  }
  const origEmitTouch = scripts.emitTouch.bind(scripts)
  let lastKillAt = 0

  scripts.emitTouch = (partId: string, otherId: string) => {
    origEmitTouch(partId, otherId)
    if (otherId !== 'player') return
    const now = performance.now()
    if (now - lastKillAt < 400) return
    const doc = getDoc()
    if (!doc) return
    const node = findNodeById(doc.root, partId)
    if (node?.properties?.KillBrick === true) {
      lastKillAt = now
      setTimeout(() => {
        try {
          viewport.stopPlay()
          viewport.startPlay()
        } catch {
          // ignore if viewport disposed
        }
      }, 0)
    }
  }
  scripts.__killBrickHooked = true
}
