---
name: remotion-qa
description: Check and finish a Remotion video after it renders. Fast draft render, single-frame pop and flash detector, loop seam check (position and velocity), contact sheets for review, music drop found by band energy and landed on a chosen film second, sound effects placed by their measured peak, two-pass loudness to -14 LUFS, and a critique loop with a separate judge agent. Use when rendering, checking, reviewing or polishing a Remotion film, syncing music to a moment, placing SFX, or fixing loudness. Not for writing Remotion components or directing the film itself.
---
> Каталог скилла: `${CLAUDE_SKILL_DIR}`. В файлах `references/` эта переменная не подставляется: берите путь из этой строки.


# Remotion QA and audio finishing

Two stdlib-only Python scripts (no numpy) plus one TSX helper. They need a **full** ffmpeg build: Remotion's bundled one lacks `tile`, `rawvideo`, `alimiter`. Lookup order: `$FFMPEG`, `./ffmpeg` (every project has the symlink), `~/Projects/light-video/ffmpeg`, PATH.

```bash
Q=${CLAUDE_SKILL_DIR}/scripts/video_qa.py
AU=${CLAUDE_SKILL_DIR}/scripts/audio_tools.py
```
Run them from the project root. Each prints its usage with no arguments.

## Order of work
1. **Stills first** (the project's `tools/render.mjs stills|scenes`): look at them before any video render.
2. **Draft render** to judge rhythm, not sharpness:
   ```bash
   npx remotion render src/index.ts <Comp> out/draft.mp4 --scale=0.5 --crf=28 --x264-preset=veryfast --concurrency=6
   ```
   CLI flags override `remotion.config.ts`. Re-render one section with `--frames=300-450`. Master only after the draft passes.
3. **Frame QA** on the draft:
   - `python3 $Q pops out/draft.mp4 --cuts <scene start frames>`: every jump > 3x its neighbours and every one-frame flash. Pass the intended hard cuts (scene starts from the timeline) so only surprises are left; big unlabelled diffs get a "(hard cut?)" hint. Look at each unexplained one: `python3 $Q strip out/draft.mp4 <t>`.
   - `python3 $Q loop out/draft.mp4`: **loops only**. A loop must match in position AND velocity; a speed break means springs from the previous cycle are missing at t=0.
4. **Audio**:
   - Music: `python3 $AU drop music/song.mp3 --at <film second> [--pick N] [--profile]` prints the `<Audio trimBefore>` that lands the drop on that second. Candidates are ranked by size, not time (a second drop is often bigger); `--profile` shows energy per bar to choose. Ears decide the final pick.
   - SFX: `python3 $AU peaks public/sfx --json src/sfx_peaks.json`, copy `assets/Sfx.tsx` into `src/`, then `<Sfx at={frame} name="whoosh.mp3" volume={0.3} />`. The **peak** lands on `at`, not the file start (a whoosh peaks ~9 frames in, a riser ~70). Peaks later than `at` start at frame 0 with the head trimmed.
   - Loudness, on the **final mix**, never on stems: `python3 $AU loudnorm out/film.mp4 out/film_final.mp4` (video stream copied). Two passes, soft-limits peaks first so the gain stays linear, re-measures. `measure <file>` just reads LUFS / true peak.
5. **Critique loop** before the master and after it: read [references/critique.md](references/critique.md). Judge is a separate read-only agent, default reject; repeat until every axis is 8+.

## Measured on real projects (21.10.2026)
- Mars Shorts (1080x1920, 36 s, 1079 frames): `pops` 1.2 s, found 21 jumps, none a bug: the big ones (18-67) are scene hard cuts, the small ones (2-6) intended effects (the red 00:15.00 blinking every 6 frames, counter digits stepping, caption words popping in). Expect that: `pops` finds every abrupt change, you decide which were meant. `sheet` and `phone` 2 pages each.
- Draft vs full render of Mars (same CLI, `--concurrency=6`, bundling included): 44 s vs 84 s, 3.2 MB vs 23.8 MB. `pops` on the draft finds the same 21 jumps as on the master, so run frame QA on drafts.
- Mars SFX by file start were late by their peak offset: whoosh 0.31 s, static 0.51 s, heartbeat 2.09 s, riser 2.29 s.
- Mars and light-video final mixes sat at -16.8 / -16.9 LUFS; `loudnorm` brought both to -14.0 with true peak -1.2 / -1.4 dBTP, linear. A bare voice stem needs ~7 dB of limiting to reach -14: normalise the mix instead.
- `drop` checked against hand-measured tracks: Cat Walk 130.2 BPM (130), drop 14.756 s (14.769); Head Bang 149.1 (74 half-time, 148), drop 12.972 s (12.96); synthetic 119.5 (120), 12.121 s (12.130). Ambient beds: "weak" or none, correctly.

## Gotchas
- `remotion.config.ts` with `setCrf` breaks `--codec=wav` ("wav does not support crf"): render audio checks as mp4, or use a config without CRF.
- Remotion's bundled ffmpeg can't do this QA; the `./ffmpeg` symlink is the imageio-ffmpeg 7.1 build.
- BPM can come out at half or double: the line prints both; pass `--bpm` if the feel is wrong. The drop time barely depends on it.
- `pops` thresholds are on a 0-255 grey scale at 144x144: a diff of 2 is a small flicker, 40+ a full-frame change.
