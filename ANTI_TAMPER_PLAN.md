# Anti-Tamper Watchdog Hardening Plan (Rolling Keyed Heartbeat)

Goal: Replace the plain `GetTickCount64()` timestamp in `src-tauri/src/antitamper.rs` so an attacker cannot emulate the watchdog heartbeat by overwriting `WATCHDOG_HEARTBEAT_MS` after suspending the background thread.

## 1. Per-Process Secret & Baseline Coupling (`src-tauri/src/antitamper.rs`)
- Add atomics alongside `WATCHDOG_HEARTBEAT_MS`:
  - `HB_SECRET: AtomicU64`
  - `HB_CHUNK0_HASH: AtomicU64`
  - `HB_EPOCH: AtomicU64`
  - `HB_TOKEN: AtomicU64`
- Add `mix64(mut x: u64) -> u64` (SplitMix64 finalizer).
- In `imp::init()`:
  - Derive `secret` at runtime from `QueryPerformanceCounter ^ GetCurrentProcessId() ^ (&secret as *const u64 as u64) ^ GetTickCount64()`.
  - Store `chunks[0].2` (baseline `.text` chunk `0` hash) in `HB_CHUNK0_HASH`.
  - Initialize `HB_EPOCH = 1` and `HB_TOKEN = mix64(secret ^ 1 ^ chunk0_hash)`.

## 2. Watchdog Tick Update (`imp::init` thread loop)
- After `check_debugger()` and rotating `.text` chunk verification succeed:
  - Increment `epoch = HB_EPOCH.fetch_add(1, Ordering::AcqRel) + 1`.
  - Compute `token = mix64(secret ^ epoch ^ chunk0_hash)` and store `HB_TOKEN.store(token, Ordering::Release)`.
  - Update `WATCHDOG_HEARTBEAT_MS.store(GetTickCount64(), Ordering::Release)`.

## 3. Token + Inline Verification (`imp::verify_heartbeat`)
- In `imp::verify_heartbeat()` (invoked by Tauri commands in `src-tauri/src/lib.rs`):
  1. Verify `WATCHDOG_ACTIVE` is `true` and `now.saturating_sub(last_ms) <= 6000`.
  2. Read `epoch = HB_EPOCH.load(Ordering::Acquire)` and `token = HB_TOKEN.load(Ordering::Acquire)`.
  3. Recompute `expected = mix64(HB_SECRET.load(Ordering::Acquire) ^ epoch ^ HB_CHUNK0_HASH.load(Ordering::Acquire))`; terminate via `kill_process()` if `token != expected`.
  4. Check `IsDebuggerPresent() != 0` inline so suspending/patching only the background thread cannot bypass debugger detection.

## 4. Verification
- Build `NoveloStudio.exe` (`tauri build --no-bundle`) and verify:
  - Forging `WATCHDOG_HEARTBEAT_MS` without a valid `HB_TOKEN` triggers `0xDEADC0DE`.
  - `LoadLibraryW` unsigned DLL injection, `.text` byte patching, and stale heartbeat all trigger `0xDEADC0DE`.
  - `NoveloStudio.exe` runs cleanly with zero false positives.
