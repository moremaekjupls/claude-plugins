# Critique loop

The builder is the worst judge of its own film. Scores come from a separate read-only agent that sees only frames.

## Inputs (make them first)
```bash
Q=${CLAUDE_SKILL_DIR}/scripts/video_qa.py
python3 $Q sheet out/draft.mp4      # 1 tile / 0.5 s: rhythm, variety, dead stretches
python3 $Q phone out/draft.mp4      # 1 tile / 2 s at 360 px: can every caption be read on a phone?
python3 $Q strip out/draft.mp4 <t>  # 12 frames around each fast move or flagged pop
```
Plus the intent in one line ("what the viewer should walk away with") and the timeline (scene ids and start frames).

## Judge (subagent, read-only, default reject)
Spawn with the Agent tool, Explore type (reads files, can't edit). Prompt:

> You are a harsh motion director reviewing a draft. You did not make it; nothing is good until the frames prove it. Read these images: <sheet pages>, <phone pages>, <strips>. Score 1-10, one line of evidence each:
> 1. Hook: does the first 2 s give a reason to keep watching (claim, number, motion in frame 1)?
> 2. Readability at 360 px: every caption legible on the phone sheet, nothing under the Instagram/Shorts UI zones?
> 3. Motion quality: springs and eased moves, no linear slides, no frozen frames except the final hold, exits faster than entrances?
> 4. Variety: something new every 2-4 s, no stretch of near-identical tiles?
> 5. Composition: one focal point per frame, safe margins, type not crowding the edges?
> 6. Accuracy: every number and claim looks sourced or labelled as an example; no invented UI?
> 7. Sound sync (only if given the audio notes): hits on the visual beats, voice never masked?
> Then the 3 worst problems, each with timestamp (from the tile labels), what is wrong, and a measurable fix ("caption at 12.5 s is 28 px at phone size, needs 40+"). Default to the lower score when unsure.

## Fresh-eyes test (second subagent, sees only the contact sheet)
> Here is a contact sheet of a short video, read left to right, top to bottom. In ONE sentence: what is this video telling you?

If its sentence doesn't match the intent line, the film fails regardless of scores: the story isn't carried by the picture.

## Fix and repeat
- Fix only axes scored 7 or less; leave 9+ shots alone (fixing what works is how films get worse).
- Re-render just the affected range as a draft (`--frames=a-b`) or stills, re-run the judge on new inputs.
- Stop when every axis is 8+ and the fresh-eyes sentence matches. Usually 2-4 rounds.
- Report the final scores and what changed per round, not just "looks good".
