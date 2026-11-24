#!/usr/bin/env python3
"""Music sync, SFX placement and loudness for a Remotion film. Python stdlib + a full ffmpeg build.

    audio_tools.py drop     <song> [--at <film sec>] [--pick N] [--fps 30] [--bpm N] [--profile]
    audio_tools.py peaks    <dir|files...> [--fps 30] [--json src/sfx_peaks.json]
    audio_tools.py loudnorm <in> <out> [--i -14] [--tp -1] [--lra 11]
    audio_tools.py measure  <file>

drop      find the real drop by energy, never by an auto beat grid: BPM from onset autocorrelation,
          low band (<150 Hz: kick + bass) energy over 2 bars before vs after every beat, the biggest
          jumps refined to 25 ms. Candidates are ranked by size, not time (a song's second drop is often
          bigger). With --at, prints the <Audio trimBefore> that lands candidate --pick (default 1) on that
          second of the film.
peaks     loudest sample of each SFX (s, frames, dBFS). Place the PEAK on the visual hit, not the file
          start: --json writes the table that assets/Sfx.tsx reads.
loudnorm  two-pass EBU R128 to -14 LUFS / -1 dBTP (linear when possible). wav/mp3 in -> audio out;
          mp4/mov in and out -> video stream copied, audio AAC 256k. Re-measures the result.
measure   integrated loudness, true peak, LRA of a file.

ffmpeg lookup: $FFMPEG, ./ffmpeg in the current folder or next to the input, ~/Projects/light-video/ffmpeg, PATH.
"""
import array
import json
import math
import operator
import os
import shutil
import subprocess
import sys

AUDIO_EXT = {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac", ".aif", ".aiff"}
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".webm"}


def find_ffmpeg(near=None):
    cands = [os.environ.get("FFMPEG"), os.path.join(os.getcwd(), "ffmpeg")]
    if near:
        d = os.path.dirname(os.path.abspath(near))
        for _ in range(3):
            cands.append(os.path.join(d, "ffmpeg"))
            d = os.path.dirname(d)
    cands.append(os.path.expanduser("~/Projects/light-video/ffmpeg"))
    for c in cands:
        if c and os.path.isfile(c) and os.access(c, os.X_OK):
            return c
    p = shutil.which("ffmpeg")
    if p:
        return p
    sys.exit("ffmpeg not found: set FFMPEG=/path/to/ffmpeg (a full build, Remotion's lacks loudnorm stats)")


def opt(args, name, default, flag=False):
    if name in args:
        i = args.index(name)
        if flag:
            del args[i]
            return True
        v = args[i + 1]
        del args[i:i + 2]
        return v
    return default


def decode(ff, path, sr, af=None):
    """Mono 16-bit samples at `sr`."""
    cmd = [ff, "-v", "error", "-i", path, "-vn", "-ac", "1", "-ar", str(sr)]
    if af:
        cmd += ["-af", af]
    raw = subprocess.run(cmd + ["-f", "s16le", "-"], capture_output=True, check=True).stdout
    a = array.array("h")
    a.frombytes(raw[:len(raw) // 2 * 2])
    if sys.byteorder != "little":
        a.byteswap()
    return a


def energies(a, hop):
    """Mean square per hop (0..1 scale)."""
    k = 1 / (hop * 32768.0 ** 2)
    return [sum(map(operator.mul, a[i:i + hop], a[i:i + hop])) * k for i in range(0, len(a) - hop + 1, hop)]


def db(x):
    return 10 * math.log10(x + 1e-12)


def estimate_bpm(e, fps_h):
    # energy over 4 hops (1024 samples, 46 ms): a 256-sample window is shorter than one bass period,
    # so a steady bass ripples with its own period and fakes a tempo
    e = [e[i] + e[i + 1] + e[i + 2] + e[i + 3] for i in range(len(e) - 3)]
    le = [math.log(v + 1e-9) for v in e]
    on = [max(0.0, le[i] - le[i - 1]) for i in range(1, len(le))]
    # 1-hop onset spikes split a beat that isn't a whole number of hops across two lags; smooth first
    on = [(on[max(0, i - 2)] + 2 * on[max(0, i - 1)] + 3 * on[i] + 2 * on[min(len(on) - 1, i + 1)]
           + on[min(len(on) - 1, i + 2)]) / 9 for i in range(len(on))]
    m = sum(on) / len(on)
    on = [v - m for v in on]
    lo, hi = int(0.33 * fps_h), int(1.0 * fps_h) + 1
    ac = {}
    for lag in range(10, hi + 2):
        ac[lag] = sum(map(operator.mul, on[:-lag], on[lag:])) / (len(on) - lag)
    best = max(range(lo, hi), key=lambda l: ac[l])
    # octave rule: steady 4/4 correlates at two beats as well as one, so the peak often sits at half tempo;
    # take the double tempo when its own peak is at least 0.6 of the best (tested on 130, 74/148 and 120 BPM tracks)
    dbl = max(range(max(10, best // 2 - 2), best // 2 + 3), key=lambda l: ac[l])
    if 60 * fps_h / dbl <= 185 and ac[dbl] >= 0.6 * ac[best]:
        best = dbl
    a, b, c = ac[best - 1], ac[best], ac[best + 1]
    den = a - 2 * b + c
    shift = 0.5 * (a - c) / den if den else 0.0
    return 60 * fps_h / (best + shift)


def cmd_drop(ff, args):
    fps = float(opt(args, "--fps", 30))
    at = opt(args, "--at", None)
    bpm = opt(args, "--bpm", None)
    pick = opt(args, "--pick", 1)
    profile = opt(args, "--profile", False, flag=True)
    song = args[0]
    SR, HOP = 22050, 256
    full = decode(ff, song, SR)
    low = decode(ff, song, SR, "lowpass=f=150,lowpass=f=150")
    dur = len(full) / SR
    ef = energies(full, HOP)
    fps_h = SR / HOP
    bpm = float(bpm) if bpm else estimate_bpm(ef, fps_h)
    beat = 60 / bpm
    nb = int(dur / beat)

    def per_beat(a):
        out = []
        for k in range(nb):
            seg = a[int(k * beat * SR):int((k + 1) * beat * SR)]
            out.append(sum(map(operator.mul, seg, seg)) / max(1, len(seg)) / 32768.0 ** 2)
        return out

    bl, bf = per_beat(low), per_beat(full)
    print(f"{os.path.basename(song)}: {dur:.2f} s, BPM ~{bpm:.1f} (beat {beat:.3f} s, bar {4 * beat:.3f} s)"
          f"  [half/double: {bpm / 2:.1f} / {bpm * 2:.1f}: pass --bpm if the feel is wrong]")
    W = 4  # 1 bar on each side: with 2 bars a build-up lifts "before" and the pick lands a bar early
    cands = []
    for k in range(8, nb - 4):  # 2 full bars before: a fade-in is not a drop
        before = sum(bl[max(0, k - W):k]) / len(bl[max(0, k - W):k])
        after = sum(bl[k:k + W]) / len(bl[k:k + W])
        fb = sum(bf[max(0, k - W):k]) / len(bf[max(0, k - W):k])
        fa = sum(bf[k:k + W]) / len(bf[k:k + W])
        cands.append((db(after) - db(before), db(fa) - db(fb), k))
    cands.sort(reverse=True)
    picked = []
    for c in cands:
        if c[0] < 3:  # under 3 dB is texture, not a drop
            break
        if all(abs(c[2] - p[2]) >= 8 for p in picked):
            picked.append(c)
        if len(picked) == 3:
            break
    # refine each candidate to 25 ms: the first window that stays loud for 2 windows, against the previous
    # 150 ms (a mean over the next 150 ms would score every boundary inside that span the same)
    w = int(0.025 * SR)
    print("drop candidates (low band <150 Hz, 1 bar after vs 1 bar before):"
          + ("" if picked else "\n  none: no low-band jump of 3 dB or more (a bed or a flat track; place the moment by --profile)"))
    results = []
    for jl, jf, k in picked:
        t0 = k * beat
        a0, a1 = max(0, int((t0 - beat - 0.2) * SR)), min(len(low), int((t0 + beat + 0.2) * SR))
        ew = energies(low[a0:a1], w)
        best, bt = -1e9, t0
        for i in range(6, len(ew) - 6):
            r = db(min(ew[i], ew[i + 1])) - db(sum(ew[i - 6:i]) / 6)
            t = (a0 + i * w) / SR
            if abs(t - t0) <= beat and r > best:
                best, bt = r, t
        results.append(bt)
        print(f"  {bt:8.3f} s   low {jl:+5.1f} dB  full {jf:+5.1f} dB   (beat {k}, bar {k / 4 + 1:.2f}; 25 ms step {best:+.1f} dB)"
              + ("  weak" if jl < 6 else ""))
    if profile:
        print("per-bar energy, dB (low / full):")
        row = []
        for b in range(0, nb, 4):
            lo_ = db(sum(bl[b:b + 4]) / len(bl[b:b + 4]))
            fu_ = db(sum(bf[b:b + 4]) / len(bf[b:b + 4]))
            row.append(f"{b * beat:6.2f}s {lo_:5.1f}/{fu_:5.1f}")
        for i in range(0, len(row), 4):
            print("   " + "   ".join(row[i:i + 4]))
    if at is not None and results:
        at = float(at)
        pick = min(int(pick), len(results))
        d = results[pick - 1]
        start = d - at
        print(f"\nland drop candidate {pick} ({d:.3f} s in the song) on {at:g} s of the film ({fps:g} fps):"
              + ("  [WEAK: maybe no real drop]" if picked[pick - 1][0] < 6 else ""))
        if start >= 0:
            print(f"  <Audio src={{staticFile('music/{os.path.basename(song)}')}} trimBefore={{{round(start * fps)}}} />"
                  f"   // song starts {start:.3f} s in")
        else:
            print(f"  <Sequence from={{{round(-start * fps)}}} layout=\"none\"><Audio src={{staticFile('music/{os.path.basename(song)}')}} /></Sequence>"
                  f"   // song starts {-start:.3f} s into the film")
        print("  Check by ear: the auto pick can sit one bar early on a build-up; compare candidates with --profile.")


def cmd_peaks(ff, args):
    fps = float(opt(args, "--fps", 30))
    out = opt(args, "--json", None)
    files = []
    for a in args:
        if os.path.isdir(a):
            files += sorted(os.path.join(a, f) for f in os.listdir(a) if os.path.splitext(f)[1].lower() in AUDIO_EXT)
        else:
            files.append(a)
    if not files:
        sys.exit("no audio files")
    SR = 48000
    table = {}
    print(f"{'file':<24}{'peak s':>9}{'frames':>8}{'dBFS':>8}{'length':>9}")
    for f in files:
        try:
            a = decode(ff, f, SR)
        except subprocess.CalledProcessError:
            a = None
        if not a:
            print(f"{os.path.basename(f):<24}  (missing or no audio)")
            continue
        hi, lo = max(a), min(a)
        i = a.index(hi) if hi >= -lo else a.index(lo)
        peak = max(hi, -lo)
        t = i / SR
        table[os.path.basename(f)] = {"peak": round(t, 4), "peakDb": round(20 * math.log10(peak / 32768 + 1e-9), 1),
                                      "duration": round(len(a) / SR, 3)}
        r = table[os.path.basename(f)]
        print(f"{os.path.basename(f):<24}{t:9.3f}{t * fps:8.1f}{r['peakDb']:8.1f}{r['duration']:9.2f}")
    if out:
        os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
        with open(out, "w") as fh:
            json.dump(table, fh, indent=1)
        print(f"-> {out}")


def loudnorm_stats(ff, path, af_extra="", pre=""):
    err = subprocess.run([ff, "-hide_banner", "-nostats", "-i", path, "-vn", "-af",
                          f"{pre}loudnorm=print_format=json{af_extra}", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    return json.loads(err[err.rindex("{"):err.rindex("}") + 1])


def cmd_measure(ff, args):
    j = loudnorm_stats(ff, args[0])
    print(f"{os.path.basename(args[0])}: {j['input_i']} LUFS integrated, true peak {j['input_tp']} dBTP, LRA {j['input_lra']} LU")


def cmd_loudnorm(ff, args):
    I = float(opt(args, "--i", -14))
    TP = float(opt(args, "--tp", -1))
    LRA = float(opt(args, "--lra", 11))
    src, dst = args[0], args[1]
    j3 = normalize(ff, src, dst, I, TP, LRA)
    over = float(j3["input_tp"]) - TP
    if over > 0.2:
        # heavy limiting flattens peaks and the 192 -> 48 kHz resample rings over them: aim lower once
        print(f"true peak {over:+.2f} dB over the target (resampler overshoot on limited peaks): one more pass at TP {TP - over - 0.2:.2f}")
        j3 = normalize(ff, src, dst, I, TP - over - 0.2, LRA)


def normalize(ff, src, dst, I, TP, LRA):
    target = f":I={I}:TP={TP}:LRA={LRA}"
    j = loudnorm_stats(ff, src, target)
    print(f"pass 1: {j['input_i']} LUFS, true peak {j['input_tp']} dBTP, LRA {j['input_lra']} LU")
    pre, ceil = "", 0.0
    # a linear gain that pushes peaks over TP makes loudnorm fall back to dynamic mode (undershoots, pumps):
    # soft-limit the peaks first. Limiting also lowers loudness, so re-measure and lower the ceiling again.
    # 0.5 dB margin: alimiter sees samples, TP is inter-sample.
    for _ in range(4):
        gain = I - float(j["input_i"])
        if float(j["input_tp"]) + gain <= TP:
            break
        ceil = max(-24.0, min(ceil, 0.0) + TP - (float(j["input_tp"]) + gain) - 0.5) if pre else max(-24.0, TP - gain - 0.5)
        pre = f"alimiter=limit={10 ** (ceil / 20):.4f}:attack=5:release=50:level=disabled,"
        j = loudnorm_stats(ff, src, target, pre)
        print(f"limiter: peaks held under {ceil:.1f} dBFS (now {j['input_i']} LUFS, true peak {j['input_tp']} dBTP)")
    af = (f"{pre}loudnorm=I={I}:TP={TP}:LRA={LRA}:measured_I={j['input_i']}:measured_TP={j['input_tp']}"
          f":measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}"
          f":linear=true:print_format=json")
    keep_video = os.path.splitext(dst)[1].lower() in VIDEO_EXT and os.path.splitext(src)[1].lower() in VIDEO_EXT
    cmd = [ff, "-hide_banner", "-nostats", "-y", "-i", src]
    if keep_video:
        cmd += ["-map", "0:v:0", "-map", "0:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart"]
    else:
        cmd += ["-vn"]
    cmd += ["-af", af, "-ar", "48000", dst]
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode:
        sys.exit(p.stderr[-800:])
    j2 = json.loads(p.stderr[p.stderr.rindex("{"):p.stderr.rindex("}") + 1])
    print(f"pass 2: {j2.get('normalization_type', '?')} normalisation"
          + ("  (dynamic = the true-peak limit forced compression; lower the music or SFX peaks if it matters)"
             if j2.get("normalization_type") == "dynamic" else ""))
    j3 = loudnorm_stats(ff, dst)
    print(f"result: {j3['input_i']} LUFS, true peak {j3['input_tp']} dBTP -> {dst}")
    return j3


def main():
    args = sys.argv[1:]
    cmds = {"drop": cmd_drop, "peaks": cmd_peaks, "loudnorm": cmd_loudnorm, "measure": cmd_measure}
    if len(args) < 2 or args[0] not in cmds:
        sys.exit(__doc__)
    cmd = args.pop(0)
    near = next((a for a in args if os.path.exists(a)), None)
    cmds[cmd](find_ffmpeg(near), args)


if __name__ == "__main__":
    main()
