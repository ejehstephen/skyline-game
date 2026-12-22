# REALISTIC MILITARY FLIGHT GAME — ENVIRONMENT & TERRAIN SPECIFICATION

## 1. Overall Visual Direction

Build a highly realistic 3D environment for a modern military fighter jet combat game.

The game must have a photorealistic military flight simulator appearance. The terrain, mountains, water, clouds, lighting and atmospheric effects must look natural and immersive.

The existing fighter jet GLB models are already available. Preserve their geometry, materials, appearance and proportions. Do not redesign or replace the aircraft.

The environment must visually match the realism and quality of the aircraft.

**Visual references:** Ace Combat 7, War Thunder and modern military flight simulators.

## 2. Realistic Terrain Generation

Do not build the entire world using basic cubes, cones or simple coloured geometric shapes.

Use procedural terrain generation, realistic terrain meshes, height maps, noise-based elevation and detailed PBR materials.

Terrain must feature:

- Naturally shaped mountains with irregular peaks and slopes.
- Realistic rocky surfaces and mountain textures.
- Detailed green forests and vegetation.
- Grasslands, hills and valleys.
- Natural rivers, lakes and waterfalls where appropriate.
- Realistic ground textures with variations in colour and roughness.
- Natural transitions between different terrain types.
- Large environments that extend into the distance.

Avoid repetitive patterns, artificial-looking mountains and obvious geometric terrain.

## 3. Dynamic Environment Per Level

Every game level must have a different environment.

Create a reusable environment system that allows the game to load a different terrain configuration for each level.

### Level 1 — Green Mountain Valley
- Large green mountain ranges.
- Deep valleys and forests.
- Winding rivers.
- Natural rocky formations.
- Bright daytime lighting.
- Blue sky and realistic clouds.
![alt text](src/assets/IMG_4558.PNG)
### Level 2 — Desert Battlefield
- Vast sandy deserts.
- Rocky mountains and canyons.
- Sand dunes and dry riverbeds.
- Dust particles and atmospheric haze.
- Hot sunlight and warm colour grading.
![alt text](src/assets/IMG_4559.PNG)
### Level 3 — Snow Mountain Region
- Snow-covered mountain peaks.
- Frozen lakes and icy terrain.
- Rocky cliffs.
- Cold atmospheric lighting.
- Light snowfall where appropriate.
![alt text](src/assets/IMG_4560.PNG)
### Level 4 — Coastal Military Region
- Large oceans and realistic water surfaces.
- Islands and rocky coastlines.
- Green coastal mountains.
- Beaches and cliffs.
- Dynamic clouds and ocean reflections.
![alt text](src/assets/IMG_4561.PNG)
### Level 5 — Volcanic Battlefield
- Dark volcanic mountains.
- Lava formations where appropriate.
- Ash particles and smoke.
- Dramatic lighting.
- Dark atmospheric clouds.
![alt text](src/assets/IMG_4562.PNG)
Make it possible to add more environments later without rewriting the entire game.

## 4. Realistic Sky and Atmosphere

Implement:

- Realistic sky rendering.
- Procedural cloud formations.
- Atmospheric scattering.
- Distance fog and mountain haze.
- Natural sunlight.
- Dynamic shadows.
- Different lighting conditions depending on the level.
- Optional sunset, sunrise and overcast conditions.

Clouds should have depth and should not look like flat white objects.

## 5. Water Rendering

Where the environment contains water, implement:

- Realistic water colour and reflections.
- Animated water surfaces.
- Natural-looking rivers and lakes.
- Ocean waves for coastal levels.
- Appropriate transparency and reflections.

Water must blend naturally with the surrounding terrain.

## 6. Environmental Effects

Add appropriate environmental effects for each level:

- Dust in desert environments.
- Snow particles in snowy environments.
- Smoke and ash in volcanic environments.
- Atmospheric mist in valleys.
- Moving cloud shadows.
- Wind-driven vegetation movement where practical.

These effects should improve immersion without significantly affecting performance.

## 7. Level Transition System

When a player completes a level and progresses to the next one:

1. Load the next level's environment configuration.
2. Change the terrain and environmental assets.
3. Update the sky, lighting and atmospheric effects.
4. Update the weather and environmental particles.
5. Position the player aircraft in the new environment.
6. Ensure the transition does not cause unnecessary loading delays or visual glitches.

Use loading screens or controlled transitions when necessary.

Do not simply change the terrain colour to represent a new level. Each level must have a genuinely different environment.

## 8. Performance Optimisation

The game uses Three.js and TypeScript.

Optimise the environment for smooth gameplay.

Implement:

- Level of Detail (LOD) for distant terrain.
- Frustum culling.
- Instanced rendering for repeated trees, rocks and vegetation.
- Texture reuse and compression.
- Efficient shadow rendering.
- Terrain chunking where appropriate.
- Asynchronous asset loading.
- Reusable environment components.
- Proper memory cleanup when changing levels.

Prioritise smooth frame rates without sacrificing visual quality unnecessarily.

## 9. Important Technical Requirements

- Use the existing Three.js and TypeScript architecture.
- Do not migrate the project to React Three Fiber.
- Do not rewrite existing game logic unnecessarily.
- Do not break the existing aircraft controls, camera, combat system or level progression.
- Preserve the existing fighter jet GLB models.
- Keep terrain generation separate from aircraft and combat logic.
- Make each environment independently configurable.
- Use realistic PBR materials and appropriate texture maps.
- Ensure the terrain has sufficient scale to make the aircraft feel like they are flying through a real world.

## 10. Final Quality Expectations

The finished game should feel like a modern 3D military flight-combat game.

When the aircraft flies over a mountain, the player should see detailed rocky formations, natural vegetation, valleys and atmospheric depth.

When the aircraft moves into a desert, the entire environment should feel like a different geographical location.

When the aircraft reaches a snowy region, the terrain, atmosphere and lighting should communicate a completely different climate.

**The goal is realism, immersion and visual consistency.**

Before implementing anything, inspect the existing project and understand its current rendering architecture. Then integrate the environment system without destroying existing functionality.

Do not replace realistic terrain with low-poly placeholder scenery in the final implementation.