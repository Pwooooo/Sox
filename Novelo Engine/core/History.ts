import { NvloDocument } from './NvloFormat'
import { cloneInstanceTree } from './Instance'

export class HistoryStack {
  private undoStack: string[] = []
  private redoStack: string[] = []
  private maxEntries = 50

  public pushSnapshot(doc: NvloDocument): void {
    const snap = JSON.stringify(doc)
    if (this.undoStack.length > 0 && this.undoStack[this.undoStack.length - 1] === snap) {
      return
    }
    this.undoStack.push(snap)
    if (this.undoStack.length > this.maxEntries) {
      this.undoStack.shift()
    }
    this.redoStack = []
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0
  }

  public undo(current: NvloDocument): NvloDocument | null {
    const prev = this.undoStack.pop()
    if (!prev) return null
    this.redoStack.push(JSON.stringify(current))
    const parsed = JSON.parse(prev) as NvloDocument
    parsed.root = cloneInstanceTree(parsed.root)
    return parsed
  }

  public redo(current: NvloDocument): NvloDocument | null {
    const next = this.redoStack.pop()
    if (!next) return null
    this.undoStack.push(JSON.stringify(current))
    const parsed = JSON.parse(next) as NvloDocument
    parsed.root = cloneInstanceTree(parsed.root)
    return parsed
  }

  public clear(): void {
    this.undoStack = []
    this.redoStack = []
  }
}
