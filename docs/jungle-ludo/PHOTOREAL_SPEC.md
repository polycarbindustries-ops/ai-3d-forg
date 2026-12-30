# Jungle Ludo — Photorealistic Art & PBR Specification

Status: **reference/specification only**. No external photograph or texture is bundled by this document. The values below are authored starting points for this game's stylized-realistic direction, not measured physical constants. Validate visually on Android WebGL before raising quality defaults.

## Reference board and provenance

Use the following as visual study references; do not copy, scrape, or bundle third-party images without checking their individual license and attribution requirements.

- **Mossy sandstone / cave masonry:** [Poly Haven — Mossy Sandstone](https://polyhaven.com/a/mossy_sandstone), a free CC0 material with diffuse, normal, roughness, AO and related maps. Best direct PBR reference for the Crown Cave's damp stone and moss seams.
- **Weathered ochre rock:** [Poly Haven — Worn Rock Natural 01](https://polyhaven.com/a/worn_rock_natural_01), with diffuse, normal, roughness, AO and displacement maps. Use as the sunlit sandstone and chipped edge reference.
- **Sandstone relief and erosion:** [Lion Triclinium, Petra (Wikimedia Commons)](https://commons.wikimedia.org/wiki/File:Lion_Triclinium,_Petra.jpg), a real carved sandstone lion relief; treat as shape/erosion inspiration only and verify file-level reuse terms before distribution.
- **Natural cave arch and layered rock:** [Unsplash — Curving sandstone walls with green moss and water](https://unsplash.com/photos/curving-sandstone-walls-with-green-moss-and-water-1bDB_Df2zW8), a visual reference for moss placement, water-darkened stone and cave scale; follow the Unsplash License for any reuse.
- **Moss + waterfall composition:** Bigăr Waterfall and mossy-rock waterfall photographs are useful for wet-surface highlight breakup and cascading-water composition, not as game textures.

The Poly Haven materials are the preferred production texture candidates because their material pages expose PBR map sets and CC0 provenance. Keep downloaded texture dimensions conservative; prefer 1K maps on mobile and generate lower mip levels. Never package paid, restricted, or unlicensed image assets.

## Material conventions

- Use glTF metallic-roughness semantics. Stone, soil, wood, fur, shell, foliage and water are dielectrics: metalness is **0.00**. Reserve metalness **0.55–0.85** for small gold/copper rune or trim accents only.
- Albedo values below are sRGB hex ranges for baseColor; avoid baking lighting or deep shadows into albedo.
- Roughness and metalness are normalized 0–1. Normal strength is a multiplier for the tangent-space normal vector; bump strength is a Three.js `bumpScale` starting point if a normal map is unavailable.
- Emissive intensity is a restrained MeshStandardMaterial starting value. It is not a promise of physically measured luminance.
- Lighting temperature is a creative white-point target; Three.js light colors should be calibrated in the scene's working color space rather than converted by guessing RGB values.
- Three.js `MeshStandardMaterial` implements metallic-roughness PBR; roughness 0 is mirror-like and 1 is fully diffuse. Normal maps perturb shading, not geometry. Use real bevel geometry for silhouettes and contact edges.

## PBR material library

| Surface | Base albedo (sRGB) | Roughness | Metalness | Normal strength / bumpScale | Emissive intensity | Key light target |
|---|---:|---:|---:|---:|---:|---:|
| Crown cave sandstone | #76513A–#B98A5D | 0.78–0.94 | 0.00 | 0.55 / 0.035 | 0.00 | 3900–4400 K warm bounce |
| Weathered sandstone edge | #9A6842–#D0A06A | 0.72–0.90 | 0.00 | 0.65 / 0.045 | 0.00 | 4800–5600 K |
| Damp stone | #39483B–#68735B | 0.38–0.68 | 0.00 | 0.45 / 0.025 | 0.00 | 5000–6200 K cool fill |
| Emerald moss / lichen | #244C32–#63834A | 0.88–1.00 | 0.00 | 0.30 / 0.018 | 0.00 | 5200–6200 K |
| Gold / amber rune | #A96A1B–#F5C45A | 0.28–0.48 | 0.55–0.85 | 0.12 / 0.008 | 0.65–1.15 | 2000–2800 K accent |
| Lion cave sandstone | #8B4D2B–#D59A55 | 0.72–0.90 | 0.00 | 0.55 / 0.035 | 0.00 | 3000–3800 K |
| Turtle shell stone | #344F45–#77836A | 0.42–0.72 | 0.00 | 0.45 / 0.025 | 0.00 | 6000–7500 K |
| Wet waterfall rock | #263D3C–#526D66 | 0.22–0.48 | 0.00 | 0.38 / 0.018 | 0.00 | 6500–8000 K |
| Bamboo / carved wood | #76502E–#B58A50 | 0.62–0.86 | 0.00 | 0.25 / 0.015 | 0.00 | 4300–5200 K |
| Fox cave rock | #654A38–#A66A3D | 0.68–0.88 | 0.00 | 0.48 / 0.030 | 0.00 | 3000–3900 K |
| Copper trim | #8C4D2E–#C47B49 | 0.32–0.52 | 0.65–0.85 | 0.18 / 0.010 | 0.05–0.18 | 2800–3600 K |
| Animal fur / skin | #5B4937–#C39A65 | 0.82–0.98 | 0.00 | 0.12 / 0.006 | 0.00 | 4800–6000 K |
| Turtle shell | #355E4D–#8C9A69 | 0.48–0.76 | 0.00 | 0.32 / 0.018 | 0.00 | 5200–6500 K |
| Carved board stone | #777064–#B2A48A | 0.76–0.94 | 0.00 | 0.42 / 0.025 | 0.00 | 5000–5800 K |
| Shield rune | #1F8B65–#68E6A5 | 0.32–0.52 | 0.05–0.18 | 0.10 / 0.006 | 0.55–0.95 | 5000–6200 K |
| +3 amber glyph | #C47B20–#FFD36A | 0.30–0.50 | 0.10–0.28 | 0.08 / 0.004 | 0.65–1.00 | 2200–3000 K |
| Swap cyan portal | #168FA4–#74E8F0 | 0.22–0.42 | 0.08–0.22 | 0.08 / 0.004 | 0.70–1.10 | 6500–8000 K |

## Landmark art direction

### Crown Cave
- Layered, weathered sandstone arch with a readable dark entrance; carved relief bands should be shallow and catch side light.
- Moss accumulates in cracks, lower ledges and moisture paths, not as a uniform green overlay.
- Gold/amber runes sit slightly proud of the stone and use emissive accents sparingly.
- Pedestal and crown remain the central silhouette. Add bevels to stone edges and small chips as geometry only where they remain legible at phone scale.
- Use warm key bounce (3900–4400 K), neutral/cool ambient fill (6000–7000 K), and a restrained amber rim.

### Four home-base caves
- **Lion:** sunlit ochre sandstone, low-relief lion carving, amber torch pools and red-gold banners; warm 3000–3800 K local accents.
- **Turtle:** rounded mossy river-stone shell silhouette, turquoise waterfall ribbons and wet-rock highlights; cool 6000–8000 K fill.
- **Monkey:** bamboo-and-stone temple arch, rope-bridge silhouettes and hanging vines; sapphire runes remain emissive accents, not broad blue wash.
- **Fox:** forest rock den with copper/orange fern silhouettes, warm lanterns and small cyan/amber runes.

### Animals and ambience
- Keep species proportions recognizable at board-camera distance: lion mane mass, turtle shell dome, monkey limb length, fox muzzle/ears; optional snake/rat remain secondary.
- Fur/skin should read as matte micro-roughness, not metallic shine. Turtle shell plates need shallow normal variation and restrained specular response.
- Birds and fireflies are low-poly/point-based ambience with capped counts and no costly per-frame allocations. Do not imply skeletal animation exists unless licensed rigged clips are present.

### Board and power tiles
- Stone tiles use a real chamfer/bevel silhouette, subtle height variation, edge lichen and restrained micro-crack normal detail.
- Safe shield: emerald ring/rune, emissive 0.55–0.95.
- +3: amber arrow glyph, emissive 0.65–1.00.
- Swap: cyan portal swirl, emissive 0.70–1.10.
- Maintain color-independent icon/shape cues for accessibility.

## Mobile rendering budget and fallback

1. Preserve the current low-power renderer, capped pixel ratio, quality profiles, and existing nine-GLB integrity/size assertions.
2. Prefer one 512–1024 px tileable albedo plus one packed AO/roughness/metalness map and one normal map per shared material family. Avoid unique high-resolution textures per pawn.
3. Use CanvasTexture only for small generated masks or glyphs; mark color maps as sRGB and data maps as NoColorSpace.
4. Use contact shadows selectively; avoid full-resolution shadow maps on low-end devices. Keep firefly/particle counts tied to quality profiles.
5. If a free generator is quota-limited, keep the current validated GLBs and improve Three.js materials/procedural geometry. Do not label procedural models as photogrammetric or photorealistic scanned assets.
6. No external model generation is claimed by this specification. Any future generated GLB must pass the GLB v2 magic/length/JSON-chunk checks and the existing 256 KiB per-asset / 1 MiB combined budget before inclusion.

## Implementation references

- [Three.js MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) — metallic-roughness workflow, normal/bump maps, emissive and color-space behavior.
- [Three.js Materials manual](https://threejs.org/manual/pages/materials.html) — roughness/metalness meaning and mobile performance trade-offs.
- [Poly Haven Mossy Sandstone](https://polyhaven.com/a/mossy_sandstone) — CC0 source material and map set.
- [Poly Haven Worn Rock Natural 01](https://polyhaven.com/a/worn_rock_natural_01) — CC0 weathered rock reference and map set.
