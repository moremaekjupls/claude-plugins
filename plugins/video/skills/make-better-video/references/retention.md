# Hooks and retention: the playbook

Used by the hook-and-retention analyst, the copy role and the judge. Every rule carries its evidence:
**[platform]** what YouTube or Instagram say or show, **[ours]** tested on Damir's own videos or his verdicts, **[craft]** measured on professional films (motionmaxxing), **[3rd]** creator blogs and vendors, weak. Never present a [3rd] number to Damir as fact.

## 0. What the platforms count (read these after posting)
- **YouTube Shorts:** "Stayed to watch" (Viewed vs swiped away) = share of feed viewers who did not swipe in the opening seconds; it is not completion. Also average percentage viewed and engaged views. YouTube publishes no benchmark: compare each Short with the channel's own similar Shorts. Since 31 Mar 2025 raw Shorts views count every start and replay; engaged views are the stricter count. [platform, via 3rd-party write-ups, checked 21.10.2026]
- **Instagram Reels:** skip rate = share of viewers who leave within the first 3 s of the first play; a retention chart shows where the rest drop. No official benchmark (blogs say 30-40% skip is fine, above 50% hurts: [3rd]). Shares/sends are often called the strongest signal [3rd, not confirmed by Instagram].
- **Lengths:** Shorts up to 3 min (since Oct 2024) [platform]. Reels upload up to 20 min for many accounts, but Reels over 3 min are reportedly not recommended to non-followers [3rd, verify in the app]. Default for us: Shorts/Reels 20-60 s, one idea each.
- Consequence: the first 3 s decide distribution on both platforms; everything after decides average % viewed. Diagnose in that order.

## 1. The first 3 seconds (the hook)
- **Frame 1 is the hook, not a title card.** Readable in under 1 s with the sound off: 3-6 words of type plus a picture that already moves. No logo intro, no "In this video", no greeting, no black or fade-in first frame. [3rd + ours: Mars frame 1 = planet + "You're on MARS"]
- **Start at the most interesting moment.** If the best line or shot comes later, cut it to the front as a cold open and come back to it. [3rd]
- **Hook types that fit a science/knowledge channel:** a stakes question addressed to "you" ("You're on Mars. No spacesuit. How long do you last?") [ours: Mars, accepted with no edits]; a myth flipped ("Forget the cold"); a surprising number with a unit people feel; the end result first, then "here's how"; a picture that is impossible to scroll past. Pick ONE; don't stack three hooks in 3 s.
- **The promise must be answerable.** The viewer should know what they will get by staying (an answer, a number, a reveal). Write it as one sentence in IMPROVE.md; if you can't, the hook is vague.
- **Avoid the slop hooks:** "Did you know…", "Let's dive in", "You won't believe…", rhetorical triplets, "Not just X, it's Y" (also banned in Damir's own writing rules). [craft + ours]

## 2. Keeping them to the end
- **Open loop:** the hook's question is answered late (Mars: asked at 2 s, answered at 29 s of 36). Never answer the hook in the first third. [ours]
- **Visible progress** that belongs to the story (a survival clock, a counter that climbs, "3 of 5" only if the video is genuinely a list). Decorative chapter counters and timecodes are chrome, not progress. [ours + craft]
- **A turn every 5-8 s:** "But…", "Forget…", a contradiction, a stamp, a reveal. Each turn re-opens the loop. [ours: Mars turns every 3-5 s]
- **A new picture about every 2 s** for Shorts (Mars average 2.0 s, 18 shots in 36 s) [ours]; blogs quote 1.5-4 s [3rd]. Fast is not chaos: one hero per frame, one thing moves at a time. [craft]
- **Dead air:** cut pauses over ~0.3 s in speech; a slight speed-up (atempo 1.05-1.1) without pitch change keeps energy (Mars 1.07) [ours]. Keep a designed breath (0.6-1.5 s) only before a payoff, with a reason. [craft]
- **Energy from cuts, word size and camera, not from shaking.** Damir rejected frame shake on words, per-frame grain flicker, heavy white flashes and big rotations. [ours]
- **Drop-off hunting:** for each 5 s window ask "what new reason to stay appears here?" A window with none is a predicted drop point; fix it with a turn, a reveal, a number or a cut.

## 3. Picture and text on a phone
- **Safe zone on 1080x1920:** keep text and key visuals inside x 90-940, y 250-1500; Instagram and Shorts UI cover the top, the bottom and the right edge. [ours: tested on Reels]
- **Captions:** word-by-word with the active word highlighted, 2-4 words per line, inside the safe zone, never over a face or the key visual; hide captions where the same words are already a big headline. [ours: Mars]
- **Minimum text size:** anything meant to be read must survive the phone check (`video_qa.py phone`, 360 px wide). Small mono annotations at ~1.5% of frame height failed the Mars check. Target 0.04 H (77 px) for text that carries meaning, 0.03 H at the very least. [craft G1 + ours]
- **No text under moving decoration** (Mars: bubbles over "Here water boils at ~0°C"). [ours]
- **Sound-off test:** muted, can a stranger say what the video is about from the frames alone? (the judge's fresh-eyes test) [3rd + craft]

## 4. Sound
- Final mix at -14 LUFS integrated, true peak at or below -1 dBTP (`audio_tools.py loudnorm`). Mars and light-video shipped at -16.8/-16.9: too quiet next to other Shorts. [ours]
- Voice on top; music clearly under it; never let an SFX hit sit on a spoken key word's first syllable unless it IS the emphasis. [ours: Mars ebur128 check]
- SFX placed by their measured peak (`Sfx.tsx`), on real visual events only; 1-3 hero hits per Short, silence before the biggest one. [ours + craft]
- Music: the drop lands on the key visual moment (`audio_tools.py drop --at`). [ours]

## 5. Ending, loop, CTA
- **Payoff, then out.** Once the answer lands, end within ~2 s. The end hold (picture unchanged at the end) should be 0.6-1.4 s (`look.py` G3); Mars held 1.93 s. [craft + ours]
- **Loop for Shorts/Reels:** the last frame rhymes with the first (Mars: Mars globe at both ends) so a replay feels continuous. Replays now count as raw Shorts views; whether loops raise engaged views is unproven. [ours + hypothesis]
- **CTA:** one short spoken line ("Subscribe so you're ready when we go") with a small, quick subscribe animation; it must not become a held web-footer end card. [ours + craft]
- **Instagram:** do not ask for a specific comment word to game reach; Instagram has said it won't recommend content that explicitly asks for engagement bait (later clarified that DM automation tools are not the target). Effect on reach unconfirmed. [platform]

## 6. Packaging (title, cover, caption)
- **Title** = the hook as a question or promise, not a label ("How long would you survive on Mars without a suit?", not "Mars facts"). Give 3 options, recommend one. Run English copy through `anthropic-skills:humanizer`.
- **Cover:** a Remotion still at the strongest frame with 3-5 words, text inside the centre so a 3:4 profile-grid crop (1080x1440 centre) keeps it [3rd: Instagram moved the grid to 3:4 in 2025, verify on the profile]. Free and on-brand; use `higgsfield-youtube-thumbnail` only for long-form YouTube thumbnails and only with Damir's OK (credits).
- **YouTube description:** first line restates the promise, 1-3 lines of context, source line for any numbers, 2-3 relevant hashtags.
- **Instagram caption:** first line is a hook (it's cut off after ~2 lines), then 1-2 lines, a few specific hashtags. Use `marketing:draft-content` (Instagram format) and keep Damir's voice.
- **Cross-posting:** upload the clean file to each platform; never re-upload a file with another platform's watermark. [platform guidance]

## 7. Long-form YouTube (16:9), when the video is long
- The first 30 s carry the hook and the promise; show the payoff's outline early ("by the end you'll know X").
- Chapters in the description, a re-hook at each chapter start, a pattern change every 20-40 s (graphic, B-roll, angle).
- A real thumbnail matters more than for Shorts: concept with an information gap; `higgsfield-youtube-thumbnail` with Damir's OK.
- Optional vertical cut-downs: one idea per Short, never a compressed whole video.

## 8. What works on our channel (living section)
Append after each analytics review (`marketing:performance-report` on Damir's YouTube Studio / Instagram Insights screenshots or CSVs): date, video, stayed-to-watch % or skip rate, average % viewed, what the hook was, the narrowest lesson. Prefer these lines over everything above once they exist.

- (no analytics yet, 21.10.2026)
