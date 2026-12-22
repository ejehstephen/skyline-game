# REALISTIC FIGHTER JET DESTRUCTION & EXPLOSION VFX SYSTEM

Implement a highly realistic cinematic explosion and aircraft destruction system for my existing Three.js + TypeScript fighter jet game.

The visual quality should resemble modern military flight-combat games.

Use the supplied explosion reference image as the artistic direction.

### EXPLOSION APPEARANCE

Create a powerful explosion with:

- Extremely bright white-hot central flash.
- Bright yellow and orange fireball.
- Deep orange and red outer flames.
- Dark metallic aircraft debris flying outward.
- Numerous glowing sparks and burning fragments.
- Expanding dark grey and black smoke.
- A visible expanding shockwave.
- Glowing embers that gradually fade.

### DESTRUCTION SEQUENCE

When an aircraft reaches zero health:

1. Trigger a critical damage effect.
2. Emit sparks and smoke from the aircraft.
3. Trigger a large explosion.
4. Remove or hide the original aircraft model at the appropriate moment.
5. Spawn multiple pieces of aircraft debris.
6. Apply outward velocity and rotation to debris.
7. Create expanding smoke and fading fire effects.
8. Allow the remaining particles to disappear naturally.

### VISUAL QUALITY

- Use animated particle systems.
- Use shader-based fire effects where practical.
- Use transparent smoke textures or procedural smoke.
- Use additive blending for bright fire and sparks.
- Use realistic lighting and emissive materials.
- Add a brief explosion flash.
- Use an expanding shockwave effect.
- Make debris look metallic and irregular.

### PERFORMANCE

- Reuse particle systems where practical.
- Avoid creating excessive individual objects.
- Use instanced meshes for debris and particles where appropriate.
- Dispose of temporary geometries and materials.
- Avoid memory leaks.
- Optimise for smooth gameplay.

### IMPORTANT GAMEPLAY REQUIREMENTS

- Support both friendly and enemy aircraft destruction.
- Make explosions follow the aircraft's actual world position.
- Ensure the explosion is visible from the game camera.
- Do not break aircraft controls, combat logic or existing collision detection.
- Keep the explosion system reusable.
- Allow different explosion sizes depending on aircraft type and damage.
- Ensure each explosion cleans itself up after completion.

The final result must look like a convincing 3D aircraft explosion, not a flat animated image or a simple orange sphere.