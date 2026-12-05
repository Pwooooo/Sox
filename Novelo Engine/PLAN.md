# Novelo Engine — Architecture & Implementation Plan

## 1. Overview
**Novelo Engine** is a unified, built-in 3D game engine written in TypeScript on top of **Three.js (WebGL2)**, running directly inside the same Tauri/WebView process as **Novelo Studio** (`NoveloStudio.exe`) and **Novelo Player** (`NoveloPlayer.exe` + web client).

- **No external window embedding:** Everything (3D viewport, gizmos, physics, scripts, Explorer, Properties, Ribbon, and Novelo's `#0a0a0a` + `WaveBackground` UI) lives in one app.
- **Native `.nvlo` world format:** Clean JSON-based `.nvlo` project/world files shared between Studio, Player, and Web.

---

## 2. Directory Structure (`Novelo Engine/`)

```text
Novelo Engine/
├── PLAN.md                     # This plan
├── core/
│   ├── Instance.ts             # Base NvloInstance class (id, name, className, parent, children, events)
│   ├── World.ts                # Service tree (Workspace, Lighting, Players, ReplicatedStorage, ServerScriptService, StarterGui)
│   ├── NvloFormat.ts           # .nvlo serialize / deserialize / starter templates
│   └── History.ts              # Undo / Redo command stack
├── render/
│   ├── EngineRenderer.ts       # Three.js WebGL2 renderer, shadows, skybox/atmosphere presets, baseplate grid
│   ├── PartMesh.ts             # 3D Part geometries (Brick, Sphere, Cylinder, Wedge, Truss, Seat) + PBR materials
│   ├── StudioCamera.ts         # Right-click WASD fly + orbit + focus-on-selection (F)
│   └── Gizmos.ts               # Raycast click-to-select, selection box, TransformControls (Move / Rotate / Scale) + snapping
├── runtime/
│   ├── PhysicsWorld.ts         # Gravity, AABB/sphere collisions, Anchored vs unanchored parts, CanCollide
│   ├── CharacterController.ts  # Third-person playable character (WASD, Jump, SpawnLocation, camera follow)
│   └── ScriptRuntime.ts        # Sandboxed script execution (Heartbeat, Touched, PlayerAdded, print -> Output Console)
└── index.ts                    # Public engine API consumed by RobloxStudioView & Player
```

---

## 3. Core Data Model & `.nvlo` Format

Every object in a Novelo world is an `NvloInstance` serialized to `.nvlo`:

```json
{
  "format": "nvlo",
  "version": 1,
  "metadata": {
    "name": "MyProject",
    "author": "Sabri"
  },
  "lighting": {
    "preset": "BrightDay",
    "ambientColor": "#8fa8c8",
    "sunBrightness": 1.3,
    "fogEnabled": false
  },
  "root": {
    "id": "world",
    "className": "World",
    "name": "World",
    "children": [
      { "id": "workspace", "className": "Workspace", "name": "Workspace", "children": [] },
      { "id": "lighting", "className": "Lighting", "name": "Lighting", "children": [] },
      { "id": "scripts", "className": "ServerScriptService", "name": "ServerScriptService", "children": [] }
    ]
  }
}
```

### Supported `Part` Properties
- `Name`, `Shape` (`Brick | Sphere | Cylinder | Wedge | Truss | Seat`)
- `Position` `[x, y, z]`, `Rotation` `[rx, ry, rz]`, `Size` `[sx, sy, sz]`
- `Color` (hex), `Material` (`Plastic | SmoothPlastic | Grass | Wood | Metal | Neon | Glass | Concrete | Marble`)
- `Transparency` (`0..1`), `Anchored` (`boolean`), `CanCollide` (`boolean`), `Locked` (`boolean`), `IsSpawn` (`boolean`)

---

## 4. Implementation Phases

### Phase 1 — Core 3D Viewport & `.nvlo` Format
1. Install `three` and `@types/three` in `package.json`.
2. Implement `Instance.ts`, `World.ts`, `PartMesh.ts`, `EngineRenderer.ts`, `StudioCamera.ts`, and `NvloFormat.ts`.
3. Replace the static SVG placeholder in `src/components/studio/RobloxStudioView.tsx` with the live `EngineRenderer` canvas.
4. Remove the external Godot process spawning & Win32 `SetParent` hooks from `src-tauri/src/lib.rs` (keeping Tauri clean and fast).

### Phase 2 — Studio Editing Tools & Live Sync
1. Implement `Gizmos.ts` (`Select`, `Move`, `Rotate`, `Scale`) with stud/degree snapping and raycast selection.
2. Wire **Explorer ↔ 3D Viewport ↔ Properties** two-way state sync:
   - Selecting in 3D highlights in Explorer and populates Properties.
   - Editing Position/Size/Color/Material/Anchored/CanCollide in Properties updates the 3D mesh immediately.
3. Implement `History.ts` (`Ctrl+Z` / `Ctrl+Shift+Z`), `Duplicate` (`Ctrl+D`), `Delete` (`Del`), `Group` (`Ctrl+G`), and `Focus` (`F`).
4. Wire **File → Open / Save / Save As (.nvlo)** using Tauri file dialogs or local storage fallback.

### Phase 3 — Play Test, Physics & Character Controller
1. Implement `PhysicsWorld.ts` for gravity and collision resolution (`Anchored = false`, `CanCollide = true`).
2. Implement `CharacterController.ts`:
   - Pressing **Play** snapshots the edit-mode `.nvlo` state, spawns a Novelo character at `SpawnLocation` (or `(0, 4, 0)`), and switches the camera to third-person follow.
   - Pressing **Stop** tears down the runtime simulation and restores the exact edit-mode snapshot.

### Phase 4 — Scripting & Novelo Player Integration
1. Implement `ScriptRuntime.ts` with `Workspace`, `Players`, `Touched`, `Heartbeat`, `task.wait`, and `print()` piped into the Studio Output Console.
2. Connect the **Script** editor tab in Studio so user scripts run live during Play Test.
3. Mount the same `Novelo Engine` runtime in `NoveloPlayer` so published `.nvlo` worlds play identically in the client and on the web.
