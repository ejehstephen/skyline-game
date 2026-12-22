# MASTER IMPLEMENTATION PROMPT: COMPLETE REALISTIC FIGHTER JET GAME AUDIO SYSTEM

## ROLE

Act as a senior game audio designer, sound engineer and Three.js/TypeScript developer.

Your task is to source, download, organise, implement and integrate a complete professional audio system into my existing 3D fighter jet combat game.

Do not just explain how to implement the system. I want you to inspect my project, obtain the necessary audio assets, implement the audio functionality and test the finished result.

## 1. PROJECT CONTEXT

My game is a 3D military fighter jet combat game built with:

- Three.js
- TypeScript
- GLB aircraft models
- A third-person camera perspective
- Aircraft movement and flight controls
- Weapons and missile systems
- Aircraft health and destruction
- Multiple game levels with different environments
- A cinematic explosion and particle effects system

The aircraft models and visual effects are being handled separately.

Your responsibility is to create the complete audio experience.

### Audio direction

I want a hybrid sound design:

- Realistic military aircraft sounds.
- Authentic-sounding engine recordings.
- Cinematic weapon and missile sounds.
- Powerful, dramatic aircraft explosions.
- Immersive environmental ambience.
- Adaptive cinematic military background music.

The final audio should resemble the quality and immersion of a modern military flight-combat game.

## 2. IMPORTANT: SOURCE THE ACTUAL AUDIO FILES

Do not simply create JavaScript code that references audio files that do not exist.

You must find and obtain actual sound recordings.

Search the following legitimate audio libraries:

1. https://freesound.org/
2. https://sonniss.com/gameaudiogdc
3. https://opengameart.org/
4. https://pixabay.com/sound-effects/
5. Other reputable royalty-free or commercially licensed game audio libraries where appropriate.

Use audio files that are legally permitted for use in a game that may eventually be commercially released.

### Licensing requirements

For every downloaded audio asset:

- Verify its licence.
- Check whether commercial use is allowed.
- Check attribution requirements.
- Check redistribution restrictions.
- Record the original source URL.
- Record the original asset title and creator.
- Record the licence type.
- Preserve any required attribution.

Do not assume that every free download is commercially usable.

Do not download copyrighted soundtracks, game audio ripped from existing games, or unauthorised military game sound recordings.

Do not bypass paywalls, download restrictions or authentication.

If an asset requires attribution, record it in a credits document.

If a suitable sound cannot be obtained legally, find an alternative or report the missing asset. Do not silently substitute an unrelated recording.

## 3. AIRCRAFT ENGINE SOUND SYSTEM

This is one of the most important parts of the game.

Find suitable high-quality jet engine recordings and implement a layered aircraft engine system.

Source these sounds:

- Fighter jet engine startup.
- Engine idle.
- Normal engine operation.
- Jet engine acceleration.
- High-speed engine roar.
- Afterburner activation.
- Afterburner continuous operation.
- Aircraft airflow.
- High-speed wind.
- Fighter jet flyby.

### Required behaviour

The engine must respond to the aircraft's actual movement and throttle.

When the player accelerates:

- Engine volume gradually increases.
- Engine pitch changes naturally.
- Engine intensity increases.
- Airflow becomes more noticeable.

When the player slows down:

- Engine intensity gradually decreases.
- Engine layers transition smoothly.
- Avoid abrupt changes in volume or pitch.

When afterburner is activated:

- Introduce a more powerful engine layer.
- Increase engine intensity.
- Use a smooth transition.
- Synchronise the sound with the aircraft's afterburner state.

Avoid playing several identical engine recordings simultaneously.

Use appropriate looping, playback-rate changes and crossfading.

## 4. WEAPON AND MISSILE SOUND SYSTEM

Find and integrate authentic-sounding military weapon effects.

Required audio assets:

- Machine gun firing.
- Machine gun impact.
- Missile launch.
- Missile ignition.
- Missile flying.
- Missile passing nearby.
- Missile impact.
- Target acquisition.
- Target lock confirmation.
- Incoming missile warning.
- Weapon cooldown.
- Weapon unavailable.

### Required behaviour

Machine gun sounds must synchronise with the actual firing event.

Missile launch audio must occur when the missile is launched, not before.

Missile flight audio should follow the missile's world position.

Missile impact audio must be triggered by the actual collision or detonation event.

Incoming missile warnings should play when the gameplay system detects an incoming threat.

Avoid playing warnings continuously every frame.

## 5. CINEMATIC AIRCRAFT EXPLOSION AUDIO

Integrate the sound system with my existing explosion and aircraft destruction effects.

Source multiple suitable explosion recordings.

Required sounds:

- Small explosion.
- Medium explosion.
- Large aircraft explosion.
- Heavy cinematic explosion.
- Metallic debris.
- Flying fragments.
- Falling aircraft wreckage.
- Burning aircraft.
- Fire crackling.
- Distant explosion.

### Explosion audio sequence

When an aircraft is destroyed:

1. Play a powerful initial explosion.
2. Play a deeper cinematic blast.
3. Add metallic debris sounds.
4. Add smaller secondary impacts where appropriate.
5. Introduce fading fire and burning ambience.
6. Gradually fade out the remaining sounds.

Synchronise the explosion audio with the actual visual explosion.

Use the aircraft's world position.

Make the sound powerful without causing clipping or excessive distortion.

### Different explosion strengths

Create different sound profiles for:

- Small projectile impacts.
- Missile explosions.
- Aircraft destruction.
- Large environmental explosions.

Do not use the same explosion recording for every event.

## 6. THIRD-PERSON SPATIAL AUDIO

The game primarily uses a third-person camera.

Implement realistic positional audio for:

- Enemy fighter jets.
- Enemy aircraft engines.
- Incoming missiles.
- Missile flybys.
- Explosions.
- Distant gunfire.
- Environmental sound sources.

Use Three.js PositionalAudio where appropriate.

Sounds should respond to the camera's position and orientation.

Implement:

- Distance attenuation.
- Left/right spatial positioning.
- Smooth volume changes.
- Appropriate maximum hearing distances.
- Doppler-style pitch changes for fast-moving aircraft where supported.

### Aircraft flyby effect

This is particularly important.

When another fighter jet passes near the player's aircraft:

- Its engine should become louder as it approaches.
- Its sound should move across the stereo field.
- Its pitch should change naturally where appropriate.
- Its volume should decrease as it moves away.

The effect should make the aircraft feel like a real object moving through 3D space.

## 7. ADAPTIVE CINEMATIC BACKGROUND MUSIC

Find legally usable cinematic military-style music or musical stems.

I want the soundtrack to adapt to the gameplay.

Create these musical states:

### State A: Exploration

- Atmospheric orchestral music.
- Subtle percussion.
- Calm but serious military atmosphere.
- Lower musical intensity.

### State B: Enemy Detection

- Suspenseful strings.
- Rising tension.
- Gradually increasing percussion.
- More intense atmosphere.

### State C: Active Combat

- Powerful cinematic drums.
- Dramatic orchestral elements.
- Faster rhythm.
- Increased intensity.

### State D: Boss Encounter

- Heavy orchestral percussion.
- Dramatic brass.
- Powerful cinematic atmosphere.
- Maximum intensity.

### State E: Victory

- Triumphant orchestral music.
- Positive resolution.
- Smooth transition from combat music.

### State F: Defeat

- Dramatic, atmospheric ending.
- Appropriate musical resolution.

### Adaptive music implementation

Do not simply stop one song and immediately play another.

Implement:

- Smooth crossfades.
- Volume automation.
- Musical loop points.
- Synchronised transitions where possible.
- Event-driven music state changes.
- Audio ducking during major explosions and important events.

Where possible, obtain compatible musical stems or create layered music arrangements.

Do not combine unrelated music tracks and pretend they are synchronised.

Avoid unnecessary music restarts during combat.

## 8. ENVIRONMENT AUDIO FOR DIFFERENT LEVELS

My game has different terrain and environmental settings for different levels.

The audio system must support changing environmental ambience as the player progresses.

### Green mountain valley

Source:
- Mountain wind.
- High-altitude wind ambience.
- Distant atmospheric sounds.

### Desert battlefield

Source:
- Desert wind.
- Dusty environmental ambience.
- Occasional distant environmental effects.

### Snowy mountain region

Source:
- Cold mountain wind.
- Blizzard ambience.
- Snowstorm effects.

### Coastal battlefield

Source:
- Ocean ambience.
- Coastal wind.
- Distant thunder.
- Storm ambience.

### Volcanic region

Source:
- Deep environmental rumbling.
- Wind.
- Volcanic ambience.

When the level changes, smoothly transition from the previous environment ambience to the new one.

Stop obsolete environment loops.

## 9. RADAR, COCKPIT AND GAME INTERFACE AUDIO

Find or create suitable short interface sounds.

Required audio:

- Radar scanning.
- Enemy detected.
- Target lock.
- Missile warning.
- Critical damage warning.
- Low health warning.
- Mission start.
- Mission complete.
- Mission failed.
- Menu selection.
- Button click.
- Weapon ready.
- Weapon cooldown.

These sounds should be clear, short and professional.

Avoid excessive beeping.

Prioritise warning sounds appropriately so important threats are not hidden beneath ordinary interface sounds.

## 10. AUDIO SETTINGS INTERFACE

Implement an audio settings section.

Include independent volume controls for:

- Master volume.
- Aircraft engines.
- Weapons.
- Explosions.
- Environmental sounds.
- Background music.
- Interface sounds.

Also include:

- Mute/unmute.
- Restore default settings.
- Immediate volume updates.
- Persistent settings.

Integrate the settings into the existing user interface.

Do not redesign the entire game interface unnecessarily.

## 11. TECHNICAL IMPLEMENTATION

Use the existing Three.js and TypeScript architecture.

Prefer the existing project audio conventions where possible.

Use:

- THREE.AudioListener.
- THREE.Audio.
- THREE.PositionalAudio.
- Web Audio API.
- AudioLoader or an appropriate existing asset-loading system.

Implement a central AudioManager.

The AudioManager must handle:

- Loading.
- Playback.
- Looping.
- Positional audio.
- Volume.
- Pitch and playback rate.
- Crossfading.
- Sound categories.
- Sound instance limits.
- Audio pooling.
- Cleanup.
- Missing asset handling.

Use event-driven integration with the existing game systems.

For example:

Aircraft accelerates → update engine sound.

Player fires weapon → play firing sound.

Missile launches → play launch sound.

Enemy detected → update adaptive music.

Aircraft destroyed → trigger explosion audio.

Mission completed → transition to victory music.

Do not use arbitrary repeated polling where a gameplay event already exists.

## 12. AUDIO ASSET ORGANISATION

Download and organise all audio files into this structure:

public/
  audio/
    aircraft/
      engine-start.ogg
      engine-idle.ogg
      engine-flight.ogg
      engine-acceleration.ogg
      engine-afterburner.ogg
      airflow.ogg
      jet-flyby.ogg

    weapons/
      machine-gun.ogg
      gun-impact.ogg
      missile-launch.ogg
      missile-flight.ogg
      missile-flyby.ogg
      missile-impact.ogg
      target-lock.ogg
      incoming-missile.ogg

    explosions/
      small-explosion.ogg
      medium-explosion.ogg
      aircraft-explosion.ogg
      heavy-explosion.ogg
      debris.ogg
      wreckage-fall.ogg
      fire-crackle.ogg

    interface/
      radar-scan.ogg
      enemy-detected.ogg
      critical-warning.ogg
      low-health.ogg
      weapon-ready.ogg
      button-click.ogg
      mission-start.ogg
      mission-complete.ogg
      mission-failed.ogg

    environment/
      mountain-wind.ogg
      desert-wind.ogg
      snow-wind.ogg
      ocean-ambience.ogg
      storm.ogg
      volcanic-ambience.ogg

    music/
      exploration.ogg
      enemy-detected.ogg
      combat.ogg
      boss-battle.ogg
      victory.ogg
      defeat.ogg

Create an audio asset manifest containing the actual file paths.

Do not create manifest entries for files that have not actually been downloaded or generated.

## 13. AUDIO LICENSING DOCUMENTATION

Create a document named AUDIO_CREDITS.md.

For every audio file, record:

- File name.
- Audio category.
- Original title.
- Creator.
- Source URL.
- Licence.
- Attribution requirements.
- Whether commercial use is permitted.

Do not include assets with unclear licensing in the final production build.

## 14. PERFORMANCE

The game must remain smooth during intense combat.

Implement:

- Appropriate audio preloading.
- Asynchronous loading for less important sounds.
- Reuse of decoded audio buffers.
- Limits on simultaneous sound effects.
- Sound pooling where appropriate.
- Efficient looping.
- Proper cleanup.
- No unnecessary audio object creation.
- Graceful handling of missing files.
- Browser audio activation after player interaction.

Do not allow multiple explosions or weapon sounds to create an overwhelming audio mix.

## 15. IMPLEMENTATION WORKFLOW

Follow this sequence:

PHASE 1:
Inspect the project and identify the existing aircraft, weapons, collision, explosion, mission and camera systems.

PHASE 2:
Search for legally usable audio assets and download them into the correct folders.

PHASE 3:
Verify every downloaded file, its format and licence.

PHASE 4:
Build the central AudioManager and asset manifest.

PHASE 5:
Implement engine sounds and aircraft movement integration.

PHASE 6:
Implement weapon, missile and explosion audio.

PHASE 7:
Implement third-person spatial audio and flyby effects.

PHASE 8:
Implement adaptive music.

PHASE 9:
Implement environmental ambience and interface sounds.

PHASE 10:
Implement audio settings, optimise and test the entire system.

After each phase, check for errors and preserve existing functionality.

## 16. FINAL TESTING

Test the following scenarios:

1. Start the game and verify that audio activates after player interaction.
2. Accelerate and decelerate the fighter jet.
3. Activate afterburner.
4. Fire machine guns.
5. Launch missiles.
6. Have an enemy aircraft fly past the player.
7. Trigger an enemy aircraft explosion.
8. Trigger player aircraft destruction.
9. Detect an enemy.
10. Enter active combat.
11. Complete a mission.
12. Fail a mission.
13. Progress to another level and verify that environmental ambience changes.
14. Adjust every audio volume slider.
15. Verify that sounds do not continue playing after their objects are removed.

Fix any errors discovered during testing.

## FINAL INSTRUCTION

I want a working, integrated audio system, not just a demonstration or placeholder implementation.

You are responsible for sourcing the actual audio assets, checking their licences, downloading them, organising them, implementing playback and integrating them with the existing gameplay events.

Do not replace existing aircraft models, combat mechanics, camera controls or mission systems.

Do not invent audio files or claim an asset was downloaded when it was not.

If an asset cannot be obtained legally or a feature cannot be completed, clearly report it and continue with the remaining work.

The final result should deliver an immersive military fighter jet game experience with powerful aircraft engines, realistic weapons, cinematic explosions, convincing 3D spatial audio and adaptive orchestral combat music.