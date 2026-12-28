# Playable archive

All cabinets are embedded in `dist/index.html`. The arcade launcher and chapter links use the cabinet IDs below.

- `sound-engine.js`: the shared `window.LartSound` Web Audio synthesizer. Audio is muted until a visitor enables it. `play('click' | 'type' | 'chime' | 'jump' | 'win' | 'fail')` plays a bounded, synthesized effect. Casse-Briques also uses dedicated Oric impact and combo sounds. `setMuted(boolean)` and the shared output bus also control the museum ambience.

## Fullscreen Arcade Mode

Playing, resuming, or restarting any cabinet opens it across the viewport. **Plein écran** also opens the cabinet from its ready screen. The browser can hide its own controls when it grants native fullscreen. The same viewport layout works on browsers that decline or lack native fullscreen.

Fullscreen keeps the HUD and touch controls available. The playfields use a 960 × 540 coordinate space. Éclipse Néon uses a closer crop in narrow layouts. Sound can be toggled during play. Results stay on screen so you can read your score and replay. Press **Échap**, **Pause / Quitter le focus**, or **Quitter le plein écran (Échap)** to return to the same place in the exhibition. Leaving native fullscreen, opening an archive dialog, or hiding the page also pauses play and restores the embedded cabinet.

## Casse-Briques 1984 : L’Atelier 8-Bit

`casse-briques-1984/` houses the first playable exhibit, an original arcade homage to the Oric-1, Thomson MO5, Amstrad CPC and the era of Loriciels and Infogrames. The cabinet keeps its existing `#vera-cruz-game` link and `window.LartVeraCruz` namespace, also available as `window.CasseBriques1984`.

- `physics.js`: 960 × 540 world and deterministic 120 Hz simulation, with three mosaics (Oric cassette, MO5 microcomputer and L’Aigle d’Or), swept collisions, falling capsules, paddle spin, and Overdrive.
- `effects.js`: bounded pools for particles, shockwaves and score popups, plus camera and reel feedback.
- `renderer.js`: procedural CRT background and pixel art on Canvas 2D, with cached backgrounds and sprites. No external art, audio or fonts are required.
- `game.js`: HUD, explicit start and resume, focus and pointer input, shared sound, and one animation frame scheduled at a time while playing. Escape, blur, leaving the screen or hiding the page pauses the game. The timer advances only during play.
- `styles.css`: scoped, responsive cabinet and touch controls. Reduced motion omits ball trails and decorative flashes, and reduces sparks.

Move with Left/Right, A/D, Q/D, the mouse or touch. Launch with Space, Up, W, Z, a click or Lancer. On touchscreens, drag on the canvas or hold an on-screen arrow. The ball docks at the start of every tableau. Missing the last active ball adds one to **Balles perdues** and resets the streak; your score and broken bricks are preserved.

Cyan bricks take one hit. Amber and magenta take two, and silver deflectors are permanent. Emerald cores damage adjacent bricks and drop capsules. **Large** widens the paddle for 12 seconds, **Multi** adds a ball (up to three), and **Aimant** slows the balls by 20% and doubles brick points for 10 seconds. Catching a capsule awards 50 points. The multiplier follows the streak up to ×8. At ×6, Overdrive doubles ball damage and lets the ball pierce weakened bricks. Clear all three tableaux to see your final score, time, and lost-ball count.

Run `node --test scripts/casse-briques-1984.test.mjs` for the simulation, rendering, cabinet lifecycle and the shared `LartSound` tests. The suite is included in `npm test` and `npm run check`.

## Bubble Ghost (1987) — Hommage à ERE Informatique

`bubble-ghost/` contains a second original tribute, embedded after the late-1980s counterpoint in the pioneers section.

- `physics.js`: three original rooms, 120 Hz fixed-step bubble physics, wind, extinguishable candles, currents, collision geometry, and a bounded pool of 160 particles.
- `renderer.js`: procedural Canvas 2D scenery and characters, with cached static masonry and at most 2× pixel density. No downloaded art or audio.
- `game.js`: focused keyboard/mouse/touch input, start/pause/victory UI, and a single animation loop. Blur, Escape, offscreen scrolling, page visibility, and page lifecycle changes cancel its pending frame. Returning requires an explicit resume.
- `styles.css`: scoped museum framing and responsive controls. Reduced motion removes decorative bobbing, flame flicker, portal pulsing, and reduces particle emission; gameplay starts only on request.

Use arrows, WASD/ZQSD, or the mouse to move. Get behind the bubble or near a candle and hold Space or left click to blow. The ghost aims automatically, and a dotted guide shows when it is targeting a flame. The ghost passes through walls. In Room 2, the marked currents push the bubble up-right or down-left and light up on contact. Touch players can drag to move and hold Souffler with a second finger. Escape or Pause releases canvas focus. The game uses the global mute state.

Run `node --test scripts/bubble-ghost.test.mjs` to verify physics, collisions, level progression, input capture, lifecycle cleanup, frame scheduling, and motion preferences. This suite is registered in both project test commands.

## Odyssée Ubisoft : De Rayman à Assassin’s Creed

`odyssee-ubisoft/` contains an original endless rooftop runner beside the Ubisoft studio entry in the modern-era section.

- `physics.js`: 120 Hz fixed steps, variable jump height, coyote time and jump buffering, held helicopter glide, wall slides and kicks, swing rings, wind columns, awning rebounds and breakable pots. Lums award +10, rare artefacts +50, and breakable pots +25. Effects reuse a pool of 128 particles.
- `course.js`: seeded rooftop generation with slopes, crumbling ledges, hazards and alternate routes. Old roofs and objects are removed behind the camera.
- `motion.js`: animation for the limbs, scarf, deformation and camera, advanced on the physics clock without affecting collisions.
- `renderer.js`: entirely procedural Canvas 2D art, with reusable paths for three layers of Paris architecture, a crescent moon, a scarf-wearing runner, helicopter animation, and score-driven palette blends. 200 points opens the 2007 era; 650 opens the modern era. Decorative parallax and secondary motion respect reduced motion.
- `game.js`: explicit start/replay, keyboard/mouse/touch controls, focus and visibility suspension, and a guarded localStorage high score under `lart-french-touch-runner-best`. Storage failures keep the record available in memory for the current session. Scores are saved on pause, game over, restart, and page exit.
- `styles.css`: scoped museum framing, HUD, era markers, overlays, and responsive controls.

Run automatically; tap Space / Up / W (or click/touch) for a short jump and hold for a higher jump. Keep holding during descent to glide, or press jump near a ring to grab it. Press Down or S to dive, or use the dive button on touchscreens. Release jump before the next jump. Escape or Pause releases focus. No keys are intercepted outside focused play, and returning from another tab or scrolling back never automatically resumes. This game shares the existing sound engine and global mute state.

Run `node --test scripts/odyssee-ubisoft.test.mjs` for mechanics, course reachability, bounded resources, high-score persistence, and input/lifecycle checks. The suite is included in both project test commands.

## Éclipse Néon : L’Arène Indé (2016–2025)

`eclipse-neon/` houses the playable finale. The arena pays tribute to Furi, Dead Cells, Sifu, and Clair Obscur: Expedition 33. The existing `#quiz-arcade-game` link and `window.FrenchTouchQuiz` namespace also expose the game as `window.EclipseNeon`.

- `waves.js`: three encounter configurations and the victory ranks based on hits received.
- `physics.js`: fixed 120 Hz simulation in a 960 × 540 world. It handles movement, dash, parries, drones, and beams with reusable pools of 64 projectiles, 12 drones, and 128 sparks.
- `renderer.js`: procedural Canvas 2D arena and a victory celebration that ends in under four seconds. Reduced motion removes dash afterimages and the decorative perimeter pulse, limits sparks, and shows one still celebration.
- `game.js`: HUD, explicit start and resume, keyboard and pointer controls, lifecycle pause, and the shared `LartSound` engine.
- `styles.css`: responsive arcade cabinet with a closer view of the arena on small screens.

Move with the arrow keys, WASD, ZQSD, or the mouse. Press Space, Shift, or the left mouse button to dash. On touchscreens, drag to move and tap **Éclair / Parade** with a second finger. Press Escape or Pause to release canvas focus. Leaving the canvas, window, or visible playfield pauses the run and stops the active clock. Resume is explicit.

Reflect white-centred cyan or gold orbs into the core for 14 or 18 damage. Parrying awards 100 base points. Slashing a drone deals 10 damage and awards 50 base points. Both actions instantly recharge the dash. A direct core slash deals 6 damage and knocks you back. The shield blocks further direct damage for 1.4 seconds. Consecutive strikes raise the score multiplier to ×2 and then ×3.

Dashed lines warn of a sweeping laser in every wave. The Guardian uses one beam alongside its rotating volleys and aimed fans. The Hive adds twin beams to its pursuing drones and counter-rotating bursts. The Monolith combines faster twin sweeps with gold-orb scatter and accelerates below 50% health.

Taking a hit costs one integrity, resets the streak, clears nearby hostile orbs, and grants 0.65 seconds of protection. Six hits in one wave end the run. Each new wave refills your integrity, and your total hits still determine your rank.

Defeat all three bosses to earn **Légende de la French Touch !** (0–1 hits), **Maître de l’Arène Néon** (2–4), or **Apprenti du Sabre Clair-Obscur** (5+).

Run `node --test scripts/eclipse-neon.test.mjs` for arena physics, wave progression, controls, and celebration lifecycle. The suite is included in `npm test` and `npm run check`.
