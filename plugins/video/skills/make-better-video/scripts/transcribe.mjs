// Local Whisper transcription with word timings (Remotion's @remotion/whisper-webgpu), no API key, no credits.
//   node transcribe.mjs <video-or-audio> <out.json> [--model small.en|small|...] [--language en|ru|uz|...]
// Writes Remotion captions [{text, startMs, endMs, timestampMs, confidence}] relative to the source file,
// plus <out>.txt with one line per caption ("12.34  word") for reading.
// Imports resolve from this file's folder: run it from ~/Projects/video-tools/ (has the packages), not from the skill.
import {registerMediabunnyServer} from '@mediabunny/server';
import {
  WHISPER_WEBGPU_SAMPLE_RATE,
  canUseWhisperWebGpu,
  downloadWhisperModel,
  loadWhisperModel,
  toCaptions,
  transcribe,
} from '@remotion/whisper-webgpu';
import {ALL_FORMATS, Conversion, FilePathSource, Input, NullTarget, Output, WavOutputFormat} from 'mediabunny';
import {writeFile} from 'node:fs/promises';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : def;
};
const model = opt('--model', 'small.en');
const language = opt('--language', undefined);
const [src, out] = args;
if (!src || !out) {
  console.error('usage: node transcribe.mjs <video-or-audio> <out.json> [--model small.en] [--language xx]');
  process.exit(2);
}
if (!model.endsWith('.en') && !language) {
  console.error('multilingual models need --language (no auto-detection)');
  process.exit(2);
}

registerMediabunnyServer();
const support = await canUseWhisperWebGpu();
if (!support.supported) throw new Error(support.detailedReason);

const t0 = Date.now();
const chunks = [];
const input = new Input({formats: ALL_FORMATS, source: new FilePathSource(src)});
const audioTrack = await input.getPrimaryAudioTrack();
if (audioTrack === null) throw new Error('no audio track in ' + src);
const conversion = await Conversion.init({
  input,
  output: new Output({format: new WavOutputFormat(), target: new NullTarget()}),
  video: {discard: true},
  audio: (track) =>
    track.id !== audioTrack.id
      ? {discard: true}
      : {
          codec: 'pcm-f32',
          forceTranscode: true,
          numberOfChannels: 1,
          sampleFormat: 'f32',
          sampleRate: WHISPER_WEBGPU_SAMPLE_RATE,
          process: (sample) => {
            const waveform = new Float32Array(sample.allocationSize({format: 'f32', planeIndex: 0}) / Float32Array.BYTES_PER_ELEMENT);
            sample.copyTo(waveform, {format: 'f32', planeIndex: 0});
            chunks.push({startFrame: Math.round(sample.timestamp * WHISPER_WEBGPU_SAMPLE_RATE), waveform});
            return sample;
          },
        },
});
if (!conversion.isValid) throw new Error('the audio track cannot be decoded');
await conversion.execute();
input.dispose?.();

const length = chunks.reduce((m, c) => Math.max(m, c.startFrame + c.waveform.length), 0);
const channelWaveform = new Float32Array(length);
for (const c of chunks) {
  const dst = Math.max(0, c.startFrame);
  const from = Math.max(0, -c.startFrame);
  const n = Math.min(c.waveform.length - from, channelWaveform.length - dst);
  if (n > 0) channelWaveform.set(c.waveform.subarray(from, from + n), dst);
}

await downloadWhisperModel({model});
const handle = await loadWhisperModel({model});
const transcription = await transcribe({channelWaveform, model, ...(language ? {language} : {})});
await handle[Symbol.asyncDispose]?.();
const {captions} = toCaptions({whisperWebGpuOutput: transcription});

await writeFile(out, JSON.stringify(captions, null, 2));
await writeFile(out.replace(/\.json$/, '') + '.txt', captions.map((c) => `${(c.startMs / 1000).toFixed(2).padStart(7)}  ${c.text.trim()}`).join('\n') + '\n');
console.log(`${captions.length} captions, ${(length / WHISPER_WEBGPU_SAMPLE_RATE).toFixed(1)} s of audio, model ${model}, ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${out}`);
