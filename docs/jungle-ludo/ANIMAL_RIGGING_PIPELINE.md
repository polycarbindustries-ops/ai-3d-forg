# Jungle Ludo free animal rigging and animation pipeline

## Current runtime truth
The shipped animal GLBs are static geometry. They do not claim embedded skeletons, skins or clips. The runtime supports real embedded glTF clips through Three.js AnimationMixer when a future compatible rigged GLB supplies them. Until then, species-specific procedural gait drives static root transforms and any named head/ear nodes present.

## Free Blender workflow
1. Start from a neutral front/three-quarter animal reference with a clear silhouette and separated limbs.
2. In free, open-source Blender, clean topology, apply transforms, set a grounded origin, and create a quadruped armature. Rigify is free; adapt/build a quadruped rig with spine, neck, head, tail and four-leg chains. Do not assume human auto-riggers reliably rig quadrupeds.
3. Skin with normalized weights and inspect shoulder, hip, knee, ankle, neck and tail deformation.
4. Author in-place Idle, Walk, Run and Celebrate actions; optional Jump, Captured and Roar. Keep root translation/yaw neutral because game navigation owns movement.
5. Export binary glTF 2.0 (.glb) with mesh, skin, joints and embedded clips. Simplify geometry and quantize keys only with verified decoder compatibility.
6. Validate foot contact, sliding, limb intersections, tail deformation, grounded pivot and mobile frame time in Blender and the app.
7. Existing pawn budget is 256 KiB each. Rigged animated quadrupeds may exceed it; do not fake compliance. Measure and revise only with Android performance evidence.

## Runtime mapping
The adapter recognizes idle, walk, run, jump, celebrate, captured and roar clip names and cross-fades available actions. Missing clips are safe no-ops and procedural locomotion remains active. Imported clips must be in-place.

## Provenance and licensing
Use Blender-authored or explicitly free/licensed sources only. Record author, source URL, exact license, attribution, source hash, export settings and final GLB SHA-256. No paid APIs, hosted auto-riggers or paid asset subscriptions are required. This is a workflow specification, not a claim that rigged assets have been created.
