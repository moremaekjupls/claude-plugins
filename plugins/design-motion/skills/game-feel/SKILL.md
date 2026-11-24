---
name: game-feel
description: Game feel ("juice") for browser games: the response, contact feedback and audio-visual sync that make correct mechanics feel satisfying. Tween and easing helpers, trauma-based screenshake, hitstop, squash and stretch, impact flash, pickup pop, HUD counter punch, pitch-varied sound, and a tuning table that maps each event to a feedback stack. Use when a game works but feels flat or weightless, when adding hit, pickup, score, combo, win or fail feedback, or when tuning shake, hitstop or bounce. Covers DOM, canvas and WebGL games; the reference code is written for three.js and translates directly.
license: MIT
---

# Game feel

The full reference is `references/game-feel.md`, taken unchanged from the `threejs-gameplay-systems`
skill in https://github.com/majidmanzarpour/threejs-game-skills (MIT, see `LICENSE`). Read it before
adding feedback to a game.

## Order of work

1. Input latency first: the primary verb shows a visible response within about 100 ms.
2. Response curves on the player's own motion (easing, overshoot).
3. Contact feedback at impact, pickup or score (flash, squash, hitstop, shake).
4. Camera or stage motion that amplifies contact without hiding the field.
5. Sound on the same frame as the visual, with pitch and volume variance.

Feedback clarifies game state and never hides the next decision. Scale it: the weakest event
(pickup) stays subtle, the strongest (loss, explosion, win) is unmistakable.

## Translating the reference to DOM and canvas games

The reference code drives a three.js camera and materials. In a DOM or canvas game:

- **Screenshake:** apply the `trauma²` offset as `transform: translate(x, y) rotate(r)` on the
  playfield container (not the HUD), in px instead of world units: about 8–14 px and 1–2° at full
  trauma on a phone. Reset the transform from the base every frame instead of adding to it.
- **Hitstop:** scale the gameplay delta only; keep `requestAnimationFrame`, tweens and the HUD on
  the real delta. CSS animations of game objects can be held with
  `el.getAnimations().forEach(a => a.playbackRate = 0.05)` and restored after 40–90 ms.
- **Squash and stretch, pickup pop, counter punch:** `element.animate()` (Web Animations API) with
  volume-preserving scale (`x = 1 / sqrt(y)`), `easeOutBack`-like overshoot via
  `cubic-bezier(.34, 1.56, .64, 1)`.
- **Impact flash:** on a sprite, `filter: brightness(1.8)` back to 1 over 120–220 ms; on a full
  screen, a `position: fixed` white layer with `pointer-events: none`, opacity 0.8 → 0 in ~100 ms.
- **Audio:** vary `playbackRate` ±6 % per play and duck other sound during hitstop.
- **Reduced motion:** when the user asks for less motion, drop shake and stage motion, keep flashes
  short and sounds as they are.
- **Determinism:** the reference routes all randomness through a seeded RNG. Do the same where a
  game has replays, tests or screenshot baselines; elsewhere `Math.random` is acceptable.
