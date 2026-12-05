import type { NvloDocument, NoveloViewport } from '@engine/index'
import { applyAvatarToRiggedModel, loadSavedBodyColors } from '@/components/PlayerModel3D'
import { loadEquippedClothingIds, resolveEquippedClothing } from '@/data/clothingStore'

export const PLAYER_HEALTH_EVENT = 'novelo-player-health'

type NvloNode = NvloDocument['root']

function findNodeById(root: NvloNode, id: string): NvloNode | null {
  if (root.id === id) return root
  for (const child of root.children) {
    const found = findNodeById(child, id)
    if (found) return found
  }
  return null
}

function tryApplyPlayerAvatar(viewport: NoveloViewport): boolean {
  const charGroup = (viewport as any)?.character?.group
  if (!charGroup || !charGroup.children || charGroup.children.length < 2) return false
  const riggedModel = charGroup.children[1]
  if (!riggedModel) return false
  applyAvatarToRiggedModel(
    riggedModel,
    loadSavedBodyColors(),
    resolveEquippedClothing(loadEquippedClothingIds()),
  )
  return true
}

function applyPlayerAvatarOnSpawn(viewport: NoveloViewport) {
  if (tryApplyPlayerAvatar(viewport)) return
  let tries = 0
  const poll = window.setInterval(() => {
    tries += 1
    if (tryApplyPlayerAvatar(viewport) || tries >= 40) {
      window.clearInterval(poll)
    }
  }, 50)
}

/**
 * Wraps NoveloViewport's ScriptRuntime.emitTouch and startPlay/stopPlay so:
 * - Touching a part with `properties.DamageOnTouch === true` deals `properties.Damage` (default 0)
 * - Player regenerates 5 HP/s (overridable via `window.__noveloRegenPerSec`)
 * - Respawning or dying automatically re-applies the player's saved avatar colors and clothing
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
  const origStartPlay = viewport.startPlay.bind(viewport)
  const origStopPlay = viewport.stopPlay.bind(viewport)
  let playerHealth = 100
  let lastDamageAt = 0
  let regenTimer: ReturnType<typeof setInterval> | null = null

  const emitHealth = (health: number) => {
    const clamped = Math.max(0, Math.min(100, health))
    ;(window as any).__noveloPlayerHealth = clamped
    window.dispatchEvent(
      new CustomEvent(PLAYER_HEALTH_EVENT, { detail: { health: clamped } }),
    )
  }

  const stopRegen = () => {
    if (regenTimer !== null) {
      clearInterval(regenTimer)
      regenTimer = null
    }
  }

  const startRegen = () => {
    stopRegen()
    regenTimer = setInterval(() => {
      const externalHealth = (window as any).__noveloPlayerHealth
      if (typeof externalHealth === 'number' && Math.abs(externalHealth - playerHealth) > 0.01) {
        playerHealth = Math.max(0, Math.min(100, externalHealth))
        emitHealth(playerHealth)
      }
      if (playerHealth <= 0 || playerHealth >= 100) return
      const w = window as any
      const rate = typeof w.__noveloRegenPerSec === 'number' ? Math.max(0, w.__noveloRegenPerSec) : 5
      if (rate <= 0) return
      playerHealth = Math.min(100, playerHealth + rate * 0.1)
      emitHealth(playerHealth)
    }, 100)
  }

  const applyDamage = (amount: number) => {
    const dmg = Math.max(0, Number(amount) || 0)
    if (dmg <= 0) return
    const now = performance.now()
    if (now - lastDamageAt < 250) return
    lastDamageAt = now
    playerHealth = Math.max(0, playerHealth - dmg)
    emitHealth(playerHealth)
    if (playerHealth <= 0) {
      playerHealth = 100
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

  ;(viewport as any).onScriptPlayerDamage = applyDamage

  viewport.startPlay = () => {
    playerHealth = 100
    emitHealth(playerHealth)
    startRegen()
    origStartPlay()
    applyPlayerAvatarOnSpawn(viewport)
  }

  viewport.stopPlay = () => {
    stopRegen()
    playerHealth = 100
    emitHealth(playerHealth)
    origStopPlay()
  }

  scripts.emitTouch = (partId: string, otherId: string) => {
    origEmitTouch(partId, otherId)
    if (otherId !== 'player') return
    const doc = getDoc()
    if (!doc) return
    const node = findNodeById(doc.root, partId)
    if (node?.properties?.DamageOnTouch !== true) return
    applyDamage(Number(node.properties?.Damage ?? 0) || 0)
  }
  scripts.__killBrickHooked = true
}
