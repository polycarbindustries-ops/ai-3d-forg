# Jungle Ludo animal pawn GLB manifest and pivot contract

This contract applies to the six shipped animal pawn GLBs and is validated by the dedicated `jl-031` through `jl-036` unit tests.

| Roadmap task | Pawn | Manifest file | Procedural fallback |
|---|---|---|---|
| jl-031 | Lion | `lion.glb` | `lion` |
| jl-032 | Snake | `snake.glb` | `snake` |
| jl-033 | Monkey | `monkey.glb` | `monkey` |
| jl-034 | Turtle | `turtle.glb` | `turtle` |
| jl-035 | Fox | `fox.glb` | `fox` |
| jl-036 | Rat | `rat.glb` | `rat` |

## Shared GLB contract

- Each file is GLB 2.0 with a valid JSON first chunk and a declared total length matching the binary file.
- The active scene has one root node named `Jungle Ludo {pawn}`.
- The root has a 16-value transform matrix with positive, uniform scale.
- The root remains grounded at Y=0; horizontal X/Z origin offsets are bounded to 0.1 scene units to allow the existing authored geometry and bounding-box normalization.
- The root retains at least five child mesh nodes.
- The six manifest entries must resolve to their matching `.glb` file and matching procedural fallback key.

## Runtime compatibility

- Existing player species mappings remain Lion, Snake, Monkey and Turtle; Fox and Rat remain available as additional pawn assets.
- The scene renderer continues to use the existing procedural fallback if a GLB fails to load.
- These tests validate the checked-in assets, not a newly generated asset, and do not claim visual acceptance on a physical Android device.
- No new dependency, external asset, network request, or paid service is introduced.
