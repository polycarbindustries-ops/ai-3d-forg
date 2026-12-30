# Jungle Ludo Android performance and QA baseline

## jl-086 — 30 FPS low-end Android budget
The low-end profile targets 30 FPS (33.34 ms/frame), caps device pixel ratio at 1, disables real-time shadows and limits decorative fireflies to 12. These are engineering budgets, not a claim that physical-device profiling has already measured 30 FPS. Verify on a representative low-memory Android device before release; record device model, Android version, scene, thermal state and sustained frame-time samples.

## jl-087 — asset and memory budgets
The nine tracked GLB files have a combined source budget of 1 MiB, with a 512 KiB per-file ceiling. The deterministic test checks actual repository file sizes. The decoded-memory estimate uses an 8× source-size safety multiplier as a conservative project guardrail; it is not a GPU-memory profiler and does not include runtime textures, Three.js objects or browser overhead.

## jl-088 — crash-safe save/resume
Game snapshots are validated through the existing versioned game-state codec. The save store writes a staging record before replacing the primary record, and recovery chooses the newest valid record if a write is interrupted. Tests cover interrupted writes, corrupt records and clearing both slots. Runtime integration into the match UI and real Android process-kill testing remain release-validation work.

## jl-089 — visual regression capture checklist
Capture matching screenshots after fonts and assets settle:
- Portrait and landscape lobby, waiting room and active match.
- Full board, all four player colors, all six pawn types and Crown Cave.
- Dice result, safe tile, +3 boost, swap, friendly capture return and victory.
- Compact HUD, turn indicator, room status, touch targets and safe-area insets.
- Mute/SFX/Ambience states, reduced-motion and low-effects settings.
- Low-end profile, asset fallback, reconnect and offline/local-mode messaging.
- Compare against the approved baseline at identical viewport, DPR and quality tier; log differences rather than silently updating the baseline.

## jl-090 — manual Android viewport QA matrix
| Class | Viewport | Orientation | Required checks |
|---|---:|---|---|
| Compact phone | 360×640 | Portrait | HUD fit, touch targets, safe areas, board legibility |
| Standard phone | 393×873 | Portrait | Full lobby/game flow, overlays, scrolling |
| Large phone | 412×915 | Portrait | HUD spacing, notch/cutout, keyboard overlap |
| Small landscape | 640×360 | Landscape | Board framing, no clipped controls |
| Standard landscape | 873×393 | Landscape | Scene/HUD balance, tap reach |
| Tablet | 800×1280 | Portrait | Centered board, sensible maximum width |
| Tablet | 1280×800 | Landscape | Board scale, HUD placement and dialog bounds |

For each device, test fresh install, returning launch, offline single-player, bots, online room join/leave, background/resume, rotation, sound settings, reduced motion, low-effects and a prolonged match. This is a manual checklist; no emulator or physical-device screenshot run is claimed by the unit tests.
