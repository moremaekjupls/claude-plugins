// Places a sound effect so its loudest moment, not the file start, lands on frame `at`.
// Copy into src/ next to sfx_peaks.json, made by:
//   python3 ${CLAUDE_SKILL_DIR}/scripts/audio_tools.py peaks public/sfx --json src/sfx_peaks.json
// Re-run that whenever a file in public/sfx changes.
import React from 'react';
import {Audio, Sequence, staticFile, useVideoConfig} from 'remotion';
import peaks from './sfx_peaks.json';

type Peak = {peak: number; peakDb: number; duration: number};

export const Sfx: React.FC<{at: number; name: string; volume?: number; dir?: string}> = ({at, name, volume = 1, dir = 'sfx'}) => {
  const {fps} = useVideoConfig();
  const p = (peaks as Record<string, Peak>)[name];
  if (!p) throw new Error(`sfx_peaks.json has no "${name}": run audio_tools.py peaks`);
  const from = at - Math.round(p.peak * fps);
  // a peak later than `at` would start the sound before frame 0: start at 0 and skip the head instead
  return (
    <Sequence from={Math.max(0, from)} layout="none">
      <Audio src={staticFile(`${dir}/${name}`)} volume={volume} trimBefore={from < 0 ? -from : undefined} />
    </Sequence>
  );
};
