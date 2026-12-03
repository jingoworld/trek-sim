@AGENTS.md

# trek-sim Visual, Motion & Architecture Guidelines (Sable Style)

## 0. Render Styles & Scope of These Rules (v2.11)
- The app has 7 selectable render styles (`src/lookdev/style.ts`): 애니(sable), 표준(lite), 실사(real), 수채화(watercolor), 수묵화(sumuk), 민화(minhwa — Korean folk painting, replaced the travel poster in v2.34; stored "poster" migrates), 스케치(sketch — pencil, replaced 지브리풍 in v2.36; stored "ghibli" migrates). Phones default to **표준**, PC to **애니**.
- Sections 1–3 (Sable / Ligne claire look, no PBR / normal maps / photo textures) apply to the **stylized** styles. Each stylized style must stay visually distinct at a glance (own lighting model, palette, line treatment, sky, and post pass).
- **Exception — 실사 (real):** requested by the owner for scenery viewing. It may use the Sentinel-2 satellite albedo (`public/terrain/<region>/sat.jpg`, credit "Contains modified Copernicus Sentinel data 2023/2024"), triplanar detail normals, Lambert lighting, volumetric clouds and ACES/AO/bloom post (`src/lookdev/realism.ts`). The character keeps its code-built toon mesh but loses the ink hull and cel band in this style.
- Section 6 performance budget applies to **all** styles (60 FPS mobile, 80–120 draw calls; heavy extras such as AO only on 최상급).

## 1. Core Visual Identity (Sable / Ligne Claire Aesthetic)
- **Art Direction:** Emulate *Sable* (Shedworks) and Moebius's *Ligne claire* (clear line) illustration style across characters, terrain, and props.
- **Shading & Surfaces:** Strictly avoid realistic PBR textures, normal maps, bump maps, and glossy specular highlights. Use flat color blocks with crisp 2-tone cel-shading (lit color + single hard shadow band).
- **Ink Outlines:** Render uniform dark-ink outlines (`#1E1B18` dark charcoal/sepia, never pure `#000000`).
  - **Characters & Props:** Use the **Inverted Hull method** (back-face extruded shell in vertex shader) for zero post-processing overhead on mobile.
  - **Terrain & Ridges:** Use subtle depth/normal edge detection or slope-break rim darkening so mountain ridges and cliff contours read like hand-inked line art without noisy wireframe artifacts on flat ground.

## 2. Character Design & Modular Equipment
- **Proportions:** about 6.5–7 heads tall (small head — owner feedback 2026-11-30: 5.5–6 heads looked too big-headed), slender athletic build with slightly elongated limbs so handholds and footsteps read clearly from a 3rd-person camera.
- **Minimalist Face:** Avoid detailed noses, lips, or realistic eyes to prevent uncanny valley. Default to climbing goggles, visors, scarves/buffs, or minimal geometric features.
- **Modular Equipment Slots:** Share a single skeleton (`rig_root`) across swappable `.glb` meshes:
  - `slot_head` (hair / climbing helmet / sun hat / goggles — equipping a helmet automatically swaps hair to a helmet-compatible base)
  - `slot_torso` (base shell jacket / fleece / windbreaker)
  - `slot_legs` (trekking pants / shorts + climbing harness)
  - `slot_feet` (approach shoes / mountaineering boots)
  - `slot_pack` (daypack / expedition pack)
- **Single Palette UV:** Map all character and gear UVs onto a shared `256x256` color palette texture (or Vertex Colors) so each character renders in **1–2 draw calls**.

## 3. Landscape & Environment Design (Sable Terrain & Atmosphere)
- **No Splatmaps or Photo Textures:** Do NOT use tiled grass/rock image textures on terrain. Generate terrain colors procedurally in the fragment shader based on **surface slope angle**, **elevation**, and **world-space noise bands**:
  - Gentle slopes (`0°–25°`): Warm sand, ochre, or muted alpine meadow tones.
  - Steep rock faces (`25°–65°`): Terracotta, sandstone, or slate gray with stratified horizontal rock bands.
  - Extreme overhangs / high ridges (`>65°` or peak altitude): High-contrast chalk white, dark basalt, or snow caps.
- **Time-of-Day Color Grading:** Define environmental palettes as structured presets (Midday Ochre, Golden Hour Terracotta, Dusk Violet/Magenta, Night Indigo) that smoothly interpolate directional light color, shadow tint, sky dome gradient, and distance fog.
- **Atmospheric Scale & Fog:** Use exponential or height-banded distance fog (`FogExp2` / custom shader haze) that flattens distant mountain ranges into layered pastel silhouettes, creating vast *Sable*-like scale with low polygon counts.
- **Minimalist Environmental Props:**
  - Scatter boulders, sparse wind-animated grass ribbons, stone cairns (돌탑), wooden trail signposts, and weathered alpine ruins using `THREE.InstancedMesh`.
  - Animate grass and shrub clusters via a lightweight vertex-shader wind wave rather than CPU updates.

## 4. Character Motion, Trekking Gait & Climbing IK
- **Tactile Rhythmic Movement:** Give movement deliberate weight and clear silhouette posing (inspired by *Sable* and *Jusant*). Prioritize crisp key poses and responsive transitions over floaty root-motion blends.
- **Slope-Adaptive Trekking Gait:**
  - **Uphill:** Pitch torso forward (`10°–20°`), shorten stride length, and increase knee lift proportional to terrain incline.
  - **Downhill:** Lean torso slightly back, widen stance slightly for braking stability, and adjust step cadence.
  - **Foot Placement IK:** Use downward raycasts per foot to align boots to uneven trail rocks and slopes so feet never float or clip into terrain.
- **Rock Climbing & Bouldering Mechanics:**
  - **4-Point Procedural Limb IK:** When in climbing state, project hand and foot IK targets onto the cliff surface normal. Move one limb at a time while keeping at least 3 points of contact anchored.
  - **Center of Mass & Stamina:** Keep hips pulled close to the wall; shift lateral weight over the planted foot before reaching upward. Add subtle limb tremor and faster breathing chest motion when stamina drops below 25%.
  - **Mantling:** Trigger a clean ledge-vault animation when hand IK reaches a walkable flat surface (`<25°` slope) at the top of a climb.
- **Secondary Physics:** Add lightweight spring-damper motion (2–3 bones max) to scarves, backpack straps, or jacket tails reacting to movement velocity and wind direction.

## 5. Camera Framing & Scale
- **Exploration Camera:** Position the 3rd-person camera slightly off-center (Rule of Thirds) with a wide enough FOV (`50°–55°`) so the character occupies ~15–20% of screen height, emphasizing vast mountain ridges and horizon lines.
- **Climbing Camera:** Smoothly pull closer and angle slightly upward/sideways during rock climbing so handholds, cliff wall contours, and vertical drop depth remain clearly visible.

## 6. Web & Mobile Performance Budget (`trek-sim`)
- **Character Triangle Budget:** Under **4,500 tris** total (character + gear), max **38–42 bones**.
- **Terrain & Props:** Use chunked terrain LODs and `InstancedMesh` batching to stay under **80–120 total draw calls** and maintain **60 FPS** on mobile browsers.
- **Resolution Scaling:** Cap `devicePixelRatio` at `2` (or `1.5` on low-tier mobile GPUs) and avoid heavy multi-pass post-processing pipelines.

## 7. Code Generation Rules for Claude Code
- Keep shaders modular (`src/shaders/toonCharacter.ts`, `src/shaders/sableTerrain.ts`) with uniforms exposed for shadow threshold, ink outline thickness, slope color stops, and fog tint.
- Separate locomotion/IK math (`src/animation/climbingIK.ts`, `src/animation/slopeGait.ts`) from Three.js mesh rendering so physics and animations stay deterministic and easy to tune.
