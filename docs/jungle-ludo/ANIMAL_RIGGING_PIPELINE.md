# Jungle Ludo free animal rigging pipeline

Current shipped GLBs are static geometry unless their loaded glTF explicitly supplies skins and animation clips. Runtime AnimationMixer support is optional; the existing static assets use procedural locomotion and capture choreography. Never label a static GLB as rigged.

## Free Blender workflow
1. Prepare a neutral, clean animal mesh with clear limb separation and applied transforms.
2. In free Blender, create/adapt a quadruped armature (Rigify is free; quadrupeds need a suitable custom/adapted rig, not a generic human auto-rig).
3. Skin and inspect shoulder, hip, knee, ankle, neck and tail deformation. Keep root motion in-place.
4. Author Idle, Walk, Run, Jump, Attack/Pounce and Celebrate actions; optional Captured and Roar. Keep action names stable for runtime state matching.
5. Export glTF 2.0 binary with mesh, skin, joints and embedded clips. Record exact export options, source provenance, license and SHA-256.
6. Validate foot contact, deformation, mobile frame time and actual file size. Existing 256 KiB target is a budget, not a guarantee; never fake compliance if animation data pushes an asset over budget.
7. Use only free/open-source tools and explicitly licensed source assets. No paid auto-rigger or hosted API is required.
