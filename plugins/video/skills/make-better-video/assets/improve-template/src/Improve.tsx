// Base for improving a video that was NOT made in Remotion: the source plays as cut segments,
// captions come from tools/transcribe.mjs, and new layers (hook, graphics, SFX) go on top.
// edit.json: {source, fps, width, height, segments: [{from, to, zoom?}]} — from/to in SOURCE seconds.
// captions.json: Remotion captions relative to the source file (startMs/endMs), never pre-shifted.
import React from 'react';
import {AbsoluteFill, Easing, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Inter';
import edit from './edit.json';
import captions from './captions.json';

const {fontFamily} = loadFont('normal', {weights: ['800'], subsets: ['latin', 'cyrillic']});

type Segment = {from: number; to: number; zoom?: number};
type Caption = {text: string; startMs: number; endMs: number};

export const FPS: number = edit.fps;
export const WIDTH: number = edit.width;
export const HEIGHT: number = edit.height;
const SEGMENTS: Segment[] = edit.segments;

// Each segment's place on the composition timeline, in frames.
const PLACED = SEGMENTS.reduce<{seg: Segment; at: number; len: number}[]>((acc, seg) => {
  const at = acc.length ? acc[acc.length - 1].at + acc[acc.length - 1].len : 0;
  acc.push({seg, at, len: Math.round((seg.to - seg.from) * FPS)});
  return acc;
}, []);
export const DURATION = PLACED.reduce((s, p) => s + p.len, 0);

// Source time (ms) -> composition frame, or null when that moment was cut out.
export const toFrame = (ms: number): number | null => {
  for (const p of PLACED) {
    const s = ms / 1000;
    if (s >= p.seg.from && s < p.seg.to) return p.at + Math.round((s - p.seg.from) * FPS);
  }
  return null;
};

// Safe zone for Shorts and Reels UI on 1080x1920 (tested on Reels): x 90-940, y 250-1500.
const SAFE = {x0: 90, x1: 940, y0: 250, y1: 1500};

const Clip: React.FC<{seg: Segment; len: number}> = ({seg, len}) => {
  const f = useCurrentFrame();
  const z = seg.zoom ?? 1;
  const scale = z === 1 ? 1 : interpolate(f, [0, Math.min(8, len)], [1, z], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  return (
    <AbsoluteFill style={{transform: `scale(${scale})`}}>
      <OffthreadVideo
        src={staticFile(edit.source)}
        trimBefore={Math.round(seg.from * FPS)}
        trimAfter={Math.round(seg.to * FPS)}
        style={{width: '100%', height: '100%', objectFit: 'cover'}}
      />
    </AbsoluteFill>
  );
};

// Whisper word starts run late against the real speech (Mars, 86 words: median +100 ms, p90 +287 ms),
// and on-screen words should land 0-2 frames before they are heard: show each word this much earlier.
const LEAD_MS = 100;

// Words grouped into short pages (max 3 words, a new page after a pause), active word highlighted.
const PAGES = (() => {
  const words = (captions as Caption[])
    .map((c) => ({text: c.text.trim(), at: toFrame(c.startMs - LEAD_MS), end: toFrame(c.endMs - LEAD_MS)}))
    .filter((w): w is {text: string; at: number; end: number | null} => w.text !== '' && w.at !== null);
  const pages: {words: typeof words; from: number; to: number}[] = [];
  for (const w of words) {
    const last = pages[pages.length - 1];
    const prev = last?.words[last.words.length - 1];
    if (!last || last.words.length >= 3 || w.at - (prev?.end ?? prev!.at) > FPS * 0.35) pages.push({words: [w], from: w.at, to: w.end ?? w.at + 8});
    else {
      last.words.push(w);
      last.to = w.end ?? w.at + 8;
    }
  }
  // A page never outlives its segment: words just before a cut must not bleed into the next segment.
  const segEnd = (f: number) => {
    const p = PLACED.find((q) => f >= q.at && f < q.at + q.len);
    return p ? p.at + p.len : f;
  };
  pages.forEach((p, i) => (p.to = Math.min(pages[i + 1]?.from ?? p.to + FPS, p.to + 6, segEnd(p.from))));
  return pages;
})();

const Captions: React.FC = () => {
  const f = useCurrentFrame();
  const page = PAGES.find((p) => f >= p.from && f < p.to);
  if (!page) return null;
  const pop = interpolate(f - page.from, [0, 4], [0.85, 1], {extrapolateRight: 'clamp', easing: Easing.out(Easing.back(2))});
  return (
    <div
      style={{
        position: 'absolute', left: SAFE.x0, width: SAFE.x1 - SAFE.x0, top: HEIGHT * 0.62, textAlign: 'center',
        fontFamily, fontWeight: 800, fontSize: 78, lineHeight: 1.05, color: '#fff', textTransform: 'uppercase',
        textShadow: '0 4px 18px rgba(0,0,0,.75)', transform: `scale(${pop})`,
      }}
    >
      {page.words.map((w, i) => (
        <span key={i} style={{color: f >= w.at ? '#ffb02e' : '#fff', marginRight: 18}}>{w.text}</span>
      ))}
    </div>
  );
};

// Studio/stills only: draw the safe zone. Render stills with --props='{"guides":true}'.
const Guides: React.FC = () => (
  <div style={{position: 'absolute', left: SAFE.x0, top: SAFE.y0, width: SAFE.x1 - SAFE.x0, height: SAFE.y1 - SAFE.y0, border: '4px dashed #00e5ff'}} />
);

export const Improve: React.FC<{guides?: boolean}> = ({guides}) => (
  <AbsoluteFill style={{background: '#000'}}>
    {PLACED.map((p, i) => (
      <Sequence key={i} from={p.at} durationInFrames={p.len}>
        <Clip seg={p.seg} len={p.len} />
      </Sequence>
    ))}
    {/* New layers go here: hook overlay in the first 3 s, graphics, <Sfx/> from remotion-qa, music. */}
    <Captions />
    {guides ? <Guides /> : null}
  </AbsoluteFill>
);
