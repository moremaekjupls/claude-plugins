---
name: make-better-video
description: Full improvement pipeline for a video Damir sends or one we made (YouTube Shorts, Instagram Reels, long YouTube). A team of subagents diagnoses it (hook and retention, motion direction, technical QA, copy and claims), the lead rebuilds or repairs it in Remotion, a separate judge re-checks until it passes, and Damir gets the finished file plus title, captions and cover. Use when Damir writes "Make better this video", "make this video better", "improve this video", "сделай видео лучше", "улучши видео", "videoni yaxshila" or sends a video asking to improve it. Orchestrates motionmaxxing, remotion-best-practices, video-shotcraft, remotion-qa and the marketing skills.
---
> Каталог скилла: `${CLAUDE_SKILL_DIR}`. В файлах `references/` эта переменная не подставляется: берите путь из этой строки.


# Make better this video

The phrase means: **do the whole job and come back with a better video.** No approval stops in between. Damir started a YouTube channel with an Instagram Reels account and posts almost daily, so the goal is always the same: catch people in the first 3 seconds, keep them to the end, make them want the next video. Craft serves that goal.

You are the lead. You prepare materials, run the team, decide, build, and deliver. Damir's global rules still apply (reply in Russian unless he wrote in English, no filler, no invented numbers, vault logging per `~/.claude/CLAUDE.md`).

## Defaults (don't ask)
- **Format:** 9:16 source → one file for YouTube Shorts and Instagram Reels, 1080x1920, 30 fps (or the source fps). 16:9 source → long YouTube; vertical cut-downs only if asked.
- **Finish:** H.264 CRF 16-18, AAC, -14 LUFS integrated, true peak at or below -1 dBTP.
- **Language:** keep the video's language; packaging in the same language.
- **Never overwrite:** the original stays; outputs are `out/<slug>_v<N>.mp4`.
- **Ask Damir only when:** no video can be found; `references/channel.md` still has blanks (first run: up to 3 short questions, save the answers); a fix costs money (ElevenLabs beyond re-voicing changed lines, Higgsfield, paid stock); or a fix would change what he says or claims. Everything else: decide, note the assumption in one line, continue.

## The team
| Role | Agent | Uses | Brief |
|---|---|---|---|
| Lead (you) | this session | this skill, `remotion-qa`, `motionmaxxing` look.py | — |
| Hook and retention analyst | Explore | `references/retention.md` | team.md §1 |
| Motion director | Explore | `motionmaxxing` (never-ship, craft laws, Damir's verdicts) | team.md §2 |
| Technical QA | Explore | `remotion-qa` results | team.md §3 |
| Copy, claims, packaging | Explore | WebSearch, `marketing:draft-content`, `marketing:brand-review` checks, `anthropic-skills:humanizer` for English | team.md §4 |
| Builders (only for videos > 90 s, one per section) | general-purpose | `remotion-best-practices`, `motionmaxxing`, `video-shotcraft` (product/UI shots only), `remotion-qa` `Sfx.tsx` | team.md Builder |
| Judge + fresh eyes | Explore, new each round | `remotion-qa` critique, `motionmaxxing` slop.md, retention.md | team.md Judge |

Briefs: [references/team.md](references/team.md). Playbook: [references/retention.md](references/retention.md). Channel: [references/channel.md](references/channel.md).

## Pipeline

### 0. Intake (≈5 min)
1. **Find the video:** a path in the message; else a file Damir attached; else the newest video in `~/Downloads` or `~/Desktop` from the last 24 h. Say which file in one line. Nothing found → ask.
2. **Classify:**
   - **A. Ours:** it comes from a Remotion project in `~/Projects/*-video/` (an `out/*.mp4` there, or Damir names the project). Improve the source code.
   - **B. External:** anything else (talking head, screen recording, CapCut or phone edit, AI-generated). Build an improve project around it (see "Project for B").
3. **Probe:** `ffprobe -v error -show_streams -show_format -of json <video>` (size, fps, duration, audio); `python3 ${CLAUDE_SKILL_DIR}/../remotion-qa/scripts/audio_tools.py measure <video>`.
4. **Transcript with word timings:** A → `src/timeline.json` already has words. B → `node ~/Projects/video-tools/transcribe.mjs <video> <project>/review/transcript.json` (local Whisper, free; English `small.en`, other languages `--model small --language ru|uz|…`). If it fails, say so; ElevenLabs speech-to-text costs credits, so ask first.
5. **Read** `references/channel.md`, Damir's section of `${CLAUDE_SKILL_DIR}/../motionmaxxing/taste/verdicts.md`.
6. **Start `IMPROVE.md`** in the project: source, platform, length, language, the intent in ONE sentence ("by the end the viewer knows/feels …"), assumptions.

### 1. Materials (lead makes them once; the team never renders)
Into `review/v0/` (later rounds `v1`, `v2`…):
```bash
Q=${CLAUDE_SKILL_DIR}/../remotion-qa/scripts/video_qa.py; MM=${CLAUDE_SKILL_DIR}/../motionmaxxing/scripts/look.py
mkdir -p review/v0/look
python3 $MM <video> --out review/v0/look --expect <s> --expect-audio [--events cuts.json] > review/v0/look/report.txt
python3 $Q sheet <video> --out review/v0            # one tile per 0.5 s
python3 $Q phone <video> --out review/v0            # one tile per 2 s at 360 px
python3 $Q strip <video> 1.5 --n 45 --cols 9 --out review/v0   # frames 0-3 s: the hook strip
python3 $Q pops <video> [--cuts <scene starts>] > review/v0/qa.txt
python3 ${CLAUDE_SKILL_DIR}/../remotion-qa/scripts/audio_tools.py measure <video> >> review/v0/qa.txt
python3 $Q strip <video> <t> --out review/v0        # at every pop qa.txt can't explain
```
`--events cuts.json` = `[{"type": "cut", "frame": N}, …]` from the scene starts (A); without it look.py finds cuts itself. Name the files in the briefs as they come out (scripts print the paths). Add `transcript.json`/`.txt` and, if text on screen matters, `onscreen.txt` (read it off the sheets).

### 2. Diagnose: four analysts in parallel
Spawn §1-§4 from team.md **in a single message**. Each returns scores, a findings table with times and severity (P0/P1/P2), and a KEEP list. Save the four reports in `review/v0/`.

### 3. Plan
Merge into the `IMPROVE.md` fix table: `id | time | sev | problem | fix | owner | status`. Order: (1) hook, first 3 s; (2) promise and open loop; (3) predicted drop points; (4) ending, loop, CTA; (5) motion and look; (6) sound; (7) packaging. Conflicts: **truth > retention > taste rules**; one line per decision. Scope: every P0 and P1; P2 when cheap. Respect every KEEP.

What B allows (we can't reshoot): re-cut and reorder (cold open with the strongest moment), trim dead air, speed up slightly, punch-in zooms on emphasis, captions, a hook overlay, code-drawn graphics and B-roll over the footage, SFX and music, a new end. Never synthesize Damir's own voice or change what he says; a new narrator only if the video was already TTS.

### 4. Build
- **A:** copy the project's current version forward (`v<N+1>`), edit `src/`, keep `timeline.json` the source of truth, re-voice only changed lines (`python3 tools/elevenlabs.py check` first; the free plan has no commercial rights, say so if the channel monetises).
- **B:** see "Project for B".
- Always: craft laws and never-ship list from `motionmaxxing`, API rules from `remotion-best-practices`, product/UI shots from `video-shotcraft` cards, SFX by measured peak (`remotion-qa` `Sfx.tsx`), safe zone x 90-940 / y 250-1500, text that carries meaning ≥ 0.04 H.
- Stills first (`npx remotion still src/index.ts <Comp> out/s.png --frame=N`, with `--props='{"guides":true}'` in B), look at them, then a draft: `npx remotion render src/index.ts <Comp> out/draft.mp4 --scale=0.5 --crf=28 --x264-preset=veryfast --concurrency=6`.
- Videos over 90 s: split by section, one builder per file, in parallel (team.md Builder).

### 5. Check loop (at most 3 rounds)
On each draft: rebuild the materials into `review/v<N>/`, then spawn the **Judge** and the **Fresh-eyes** agent (new agents every round). Fix every axis scored 7 or less and every remaining P0/P1; leave 9+ alone. Stop when the judge says SHIP and the fresh-eyes sentence matches the intent, or after round 3 (then report what is left and why).

### 6. Finish and deliver
1. Master render, then `audio_tools.py loudnorm out/<slug>_v<N>.mp4 out/<slug>_v<N>_final.mp4`; final `look.py` run (quote G0/G2/G3).
2. **Cover:** a Remotion still from the strongest frame with 3-5 words of title inside the 3:4 centre; `higgsfield-youtube-thumbnail` only for long-form and only with Damir's OK.
3. **Packaging** (from the copy role, final pass through `anthropic-skills:humanizer` for English): 3 titles with one recommended, YouTube description, Instagram caption, pinned comment. Save as `out/<slug>_v<N>_post.md`.
4. **Before/after numbers:** length, time to first change, shots per 10 s, end hold, LUFS, look.py gates, judge scores per round.
5. `IMPROVE.md` changelog: what changed and why, per row.
6. `open -R` the final file.

### 7. Learn
- When Damir reacts to the result: append his words to his section in `${CLAUDE_SKILL_DIR}/../motionmaxxing/taste/verdicts.md`.
- When he shares YouTube Studio or Instagram Insights numbers (screenshots or CSV): run `marketing:performance-report` on them, then add the narrowest lessons to `references/retention.md` §8 "What works on our channel". Monthly, if asked: `marketing:competitive-brief` on 3-5 channels in the same niche for hook and format ideas.
- Publishing or scheduling (`postiz`) only when Damir asks, and confirm the exact post before it goes out.

## Report to Damir (in Russian, short)
1. One line: what the video was missing and what it has now.
2. Top changes (at most 5), each with a timestamp.
3. Before → after numbers (from §6.4) and the judge's final scores.
4. Files: final video, cover, `_post.md`. Paste the recommended title and the Instagram caption inline, ready to copy.
5. What was not checked or could not be fixed. No offers at the end.

## Project for B (external video)
```bash
P=~/Projects/<slug>-video; T=${CLAUDE_SKILL_DIR}/assets/improve-template
mkdir -p $P/public $P/out $P/review && cd $P
cp ~/Projects/mars-video/{package.json,tsconfig.json,remotion.config.ts} . && cp -R $T/src .
ln -s ../light-video/node_modules node_modules && ln -s ../light-video/ffmpeg ffmpeg
cp <video> public/source.mp4
```
Then set `src/edit.json` (fps, size, segments in source seconds, optional `zoom` per segment) and copy the transcript to `src/captions.json`. `Improve.tsx` plays the segments with `OffthreadVideo`, maps the captions onto the new timeline (cut words disappear, no page bleeds across a cut), shows each word 100 ms early to offset Whisper's late starts, draws word-by-word captions in the safe zone, and has a slot for new layers. Composition id `Improve`. Fix `package.json` "name" to the slug. **If the source already has burned-in captions, set `captions.json` to `[]`** (two caption tracks fight).

## Measured (21.10.2026)
- `transcribe.mjs` (`small.en`, quantized, model cached in `~/Projects/video-tools/node_modules`): Mars voice 36 s → 93 words; the full Mars mp4 with music and SFX → 91 words in 9 s. Word starts vs ElevenLabs' exact timings: median +100 ms, p90 +287 ms, worst 520 ms late. First run on a new machine downloads the model (~100 s total).
- Template tested with the Mars mp4 as a stand-in source: two segments (0-4.2 s, 6-12 s with zoom 1.12), stills at frames 15-200, `tsc` clean; the cross-cut caption bleed was found and fixed.
- `look.py` on Remotion renders: ~4 s for 36 s; cut detection matched 15 of 17 scene starts to the frame.
- First real run (21.10.2026, `~/Projects/venus-video`, 60 s Russian TTS + AI footage): the picture was one 15 s clip looped 4 times, so the improve-template (which re-cuts the source picture) did not fit; the film was rebuilt as Remotion scenes over the source voice, with `tools/build_voice.py` cutting the voice by source intervals and remapping word timings by transcript index. Labels burned into AI footage: take clean copies from other loop repeats. 24 fps footage slowed in a 30 fps comp judders: `minterpolate=fps=60:mi_mode=mci` first. This ffmpeg has no soxr. Voice and music share one track: cut only in silences, put a hit on each splice. Build each round's materials from a render and freeze the code until the judge returns (two judges reviewed stale renders). The fresh-eyes agent flagged the same slow first 5 s three rounds running: cheapest, most useful signal.

## Files
| File | For |
|---|---|
| `references/retention.md` | hooks, keeping attention, phone readability, sound, ending, packaging, what the platforms count; evidence-tagged |
| `references/team.md` | the briefs for every subagent and the shared report format |
| `references/channel.md` | who the channel is for, its voice and look; fill blanks on first run |
| `scripts/transcribe.mjs` | local Whisper with word timings; installed copy runs from `~/Projects/video-tools/` |
| `assets/improve-template/src/` | Remotion base for external videos: segments, captions, safe-zone guides |
