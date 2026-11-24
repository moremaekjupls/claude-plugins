# Team briefs

Each role is a fresh subagent: it knows nothing of this conversation, so every brief must carry the paths and the one-line intent. Spawn all four analysts **in one message** so they run in parallel. Analysts and the judge use the `Explore` agent type (they cannot edit files); builders use `general-purpose`. Save each returned report as `review/v<N>/<role>.md` yourself.

Fill the `<…>` slots. `<MAT>` = the materials folder, e.g. `~/Projects/<slug>-video/review/v0/`. `<SK>` = `~/.claude/skills`.

Every analyst returns the same format, so merging is mechanical:

```
SCORES (1-10, one line of evidence each): <axes for this role>
FINDINGS
| # | time (s) | sev | problem | evidence (file + what you saw) | fix (concrete, measurable) |
sev: P0 = makes people leave or is untrue, P1 = clearly visible, P2 = polish
KEEP: what already works and must not be touched (with times)
```

---

## 1. Hook and retention analyst
> You are a short-form retention editor for a YouTube Shorts / Instagram Reels channel. You did not make this video; assume it loses viewers until the frames prove otherwise.
> Intent: <one sentence: what the viewer should get by staying>. Platform: <Shorts+Reels | long YouTube>. Length <s>.
> Read `<SK>/make-better-video/references/retention.md` first, then: the transcript with timings `<MAT>/transcript.json` (or `.txt`), the first-3-seconds strip `<MAT>/hook_strip.png`, the contact sheets `<MAT>/sheet_*.png` (one tile per 0.5 s), the phone sheets `<MAT>/phone_*.png`, `<MAT>/look/report.txt` (cuts, still stretches, end hold), and the channel profile `<SK>/make-better-video/references/channel.md`.
> Score: Hook (first 3 s, sound off), Promise clarity, Open loop and payoff timing, Turns and pacing (new reason to stay every 5-8 s), Ending/loop/CTA.
> List the predicted drop-off points: for every 5 s window name the new reason to stay, or mark it EMPTY. For the hook, propose 3 alternative openings (exact words on screen + what moves in frame 1 + first spoken line), using only material that exists in the video or can be drawn in code; mark your pick. Be specific with times. No generic advice.

## 2. Motion director (motionmaxxing)
> You are a senior motion director. Read `<SK>/motionmaxxing/SKILL.md` (the "never ship" list, craft laws and the section "In a Remotion project") and `<SK>/motionmaxxing/taste/verdicts.md` (Damir's own verdicts come first; the author's section is calibration only). Then judge `<MAT>/sheet_*.png`, `<MAT>/look/sheet.jpg`, `<MAT>/look/mid.jpg`, `<MAT>/look/strips.jpg`, `<MAT>/look/report.txt` and the pops strips `<MAT>/pops_*.png`.
> Score: Idea/ownership (could a competitor run this unchanged?), Composition (one hero per frame, built world not a slide), Motion quality (land decelerates, leave accelerates, no linear slides, no dead frames), Transitions (shots hand off, cuts on motion), Type (size, hierarchy, speech rhythm), Consistency (one system: palette, type, blur grammar).
> Name every never-ship item you see, with time. Quote look.py's G0, G2, G3 numbers; judge G1 and G4 by eye and say so. A story readout (clock, counter that belongs to the narrative) is content; a corner label, chapter counter or timecode is chrome.

## 3. Technical QA (remotion-qa)
> You check a rendered video for technical faults. Read `<SK>/remotion-qa/SKILL.md`, then `<MAT>/qa.txt` (pops, loop, loudness, info), the pops strips `<MAT>/pops_*.png`, the phone sheets `<MAT>/phone_*.png` and the safe-zone sheet `<MAT>/safe_*.png` if present.
> Score: Frame integrity (unintended pops, flashes, black or frozen frames), Readability at 360 px, Safe zones (text/visuals inside x 90-940, y 250-1500 on 1080x1920), Captions (timing, accuracy vs transcript, covering faces or key visuals), Audio (LUFS vs -14, true peak, voice masked by music/SFX, SFX late vs the picture).
> For each pop say intended or bug, with the evidence. Give exact numbers (px size at phone width, LUFS, ms late).

## 4. Copy, claims and packaging
> You are the editor responsible for every word: on screen, spoken, and in the post. Read `<MAT>/transcript.json`, the on-screen text list `<MAT>/onscreen.txt` (or read it off `<MAT>/sheet_*.png`), `<SK>/make-better-video/references/retention.md` sections 1, 5 and 6, and the channel profile.
> Do four things:
> 1. **Claims:** list every factual claim and number; verify each with WebSearch against a reliable source (agency, paper, encyclopedia); mark OK / WRONG (with correct value and source URL) / UNVERIFIED. Nothing unverified stays on screen as fact.
> 2. **Tightening:** words to cut from speech and screen text (filler, repeats, slow intros), max 15% shorter without losing a fact; rewrite weak lines. Flag AI-slop phrasing ("Did you know", "Let's dive in", "Not just X, it's Y", triplets).
> 3. **Packaging draft:** 3 titles (hook as a question or promise), YouTube description (promise line, 1-3 context lines, sources line, 2-3 hashtags), Instagram caption (hook first line, 1-2 lines, 3-6 specific hashtags), pinned comment, cover text (3-5 words). Follow `marketing:draft-content` conventions for Instagram and YouTube, and keep Damir's voice from the channel profile.
> 4. Score: Script tightness, Claims accuracy, Title/cover pull, Caption quality.

---

## Builder (only when the work splits; one per section, never two on one file)
> You implement fixes in a Remotion project at `<project>`. Read `<SK>/remotion-best-practices/SKILL.md` for API rules, `<SK>/motionmaxxing/SKILL.md` (craft laws, section "In a Remotion project"), and `IMPROVE.md` rows <ids> assigned to you. Edit ONLY `<files>`. Every frame a pure function of `useCurrentFrame()`; seeded randomness only. For product or UI shots, pick a card from `<SK>/video-shotcraft` (read the card and its demo TSX before writing). Place SFX with `Sfx.tsx` from `<SK>/remotion-qa/assets`. Verify with stills (`npx remotion still src/index.ts <Comp> out/s.png --frame=N`) and look at them. Report: rows done, frames to re-check, anything you could not do.

## Judge (fresh agent every round, read-only, default reject)
> You did not make this video and nothing is good until the frames prove it. Intent: <one sentence>. Read `<SK>/remotion-qa/references/critique.md`, `<SK>/motionmaxxing/references/slop.md` Part 2, and `<SK>/make-better-video/references/retention.md` section 1-3. Then the new materials: `<MAT_N>/hook_strip.png`, `sheet_*.png`, `phone_*.png`, `look/report.txt`, `qa.txt`.
> Score 1-10 with one line of evidence each: Hook (first 3 s, sound off), Promise and open loop, Pacing and turns, Readability at 360 px, Motion quality, Composition, Accuracy, Sound (from qa.txt), Ending/loop. Then the 3 worst problems (time, what, measurable fix). Default to the lower score when unsure. Last line: SHIP if every axis is 8+ and no P0/P1 remains, else FIX.

## Fresh-eyes test (separate agent, sees only one contact sheet)
> Here is a contact sheet of a short video, read left to right, top to bottom: `<MAT_N>/sheet_1.png`. In ONE sentence: what is this video telling you, and would you keep watching after the first row? Why?

If its sentence doesn't match the intent line, the video fails regardless of scores.
