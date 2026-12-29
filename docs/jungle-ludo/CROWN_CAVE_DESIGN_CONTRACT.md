# Jungle Ludo Crown Cave design contract

This document records the implemented Crown Cave scene contract. It describes the existing center landmark and its reusable deterministic configuration; it does not claim physical-device acceptance.

## Entrance silhouette and materials (jl-021)

- The cave base is centered at the scene origin, with a tapered cylindrical silhouette: top radius 1.55 world units, bottom radius 1.75, and height 0.62.
- A torus entrance rim uses radius 0.92 and tube radius 0.12 at Y=0.62.
- The base uses a low-reflectance rock material. The entrance rim uses warm gold/bronze metal with restrained emissive illumination.
- These dimensions are centralized in `CROWN_CAVE_LAYOUT`; the renderer consumes that contract rather than duplicating geometry literals.

## Central pedestal placement (jl-022)

- The central pedestal GLB remains an optional visual asset with a procedural fallback.
- Its scene placement is the cave center, Y=0.12, scale 0.7.
- The pedestal is composed with the crown landmark; it does not own game rules, network state, or pawn movement.
- Placement values are centralized in `CROWN_CAVE_LAYOUT`.

## Navigation and camera clearance (jl-023)

- The cave's reserved navigation clearance radius is 1.9 world units, larger than the 1.75-unit base footprint.
- The camera minimum-distance contract is 8 world units from the scene center; existing responsive camera framing remains owned by `getCameraFraming`.
- These are spatial design constraints, not a new pathfinding system or a camera-control mode.
- The current board camera remains fixed to its existing scene framing. No user input, online behavior, or game-state transition is changed.

## Emissive landmark lighting (jl-024)

- Entrance rim: warm amber emissive material, intensity 0.8.
- Crown: gold metallic material, roughness 0.2, emissive intensity 0.55.
- Runes: green emissive material, intensity 1.7, providing a brighter landmark accent.
- Material tokens are centralized in `CROWN_CAVE_LIGHTING`, and the scene renderer consumes those tokens.

## Scene manifest validation (jl-025)

- `CROWN_CAVE_SCENE_MANIFEST` lists the cave base, entrance rim, central pedestal, crown landmark, and cave runes.
- Each entry has a stable unique ID, required flag, render type, and fallback description.
- The pedestal is the only GLB-backed entry and resolves through the existing `pedestal` asset mapping; all other parts are procedural.
- Unit tests validate IDs, required flags, fallback metadata, and asset mapping consistency.

## Compatibility

The contract is scene-only. It does not alter the game engine, 4-player local play, bot turns, room-code multiplayer, agent APIs, WebSocket transport, accessibility/audio controls, or Sprint Bot infrastructure. All dimensions are scene units, not physical measurements.
