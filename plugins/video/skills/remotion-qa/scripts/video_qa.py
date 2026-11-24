#!/usr/bin/env python3
"""Frame QA for a rendered video. Python stdlib + a full ffmpeg build (not Remotion's trimmed one).

    video_qa.py info  <video>
    video_qa.py pops  <video> [--cuts 451,15.2s,...] [--size 144]
    video_qa.py loop  <video> [--size 144]
    video_qa.py sheet <video> [--every 0.5] [--width W] [--cols N] [--out DIR]
    video_qa.py strip <video> <t> [--n 12] [--width W] [--cols N] [--out DIR]
    video_qa.py phone <video> [--every 2] [--out DIR]

pops   single-frame jumps: frame diff > 3x both neighbours and > 2.0 (0-255 scale), plus one-frame
       flashes (frame n differs from both neighbours while n-1 and n+1 look alike). Intended hard cuts
       show up too: pass them with --cuts (bare integer = frame, "15.2" or "15.2s" = seconds).
loop   loop seam in position (last frame vs frame 0) AND velocity (motion into frame 0 vs out of it).
sheet  contact sheet, one tile every 0.5 s, timestamps on tiles -> <video dir>/qa/<name>_sheet_NN.png
strip  n consecutive frames around time t, to judge one fast move frame by frame.
phone  one tile every 2 s at 360 px wide: is every caption readable at phone size?

ffmpeg lookup: $FFMPEG, ./ffmpeg in the current folder or next to the video (project root),
~/Projects/light-video/ffmpeg, then PATH.
"""
import math
import operator
import os
import re
import shutil
import subprocess
import sys

FONTS = ["/System/Library/Fonts/Helvetica.ttc", "/System/Library/Fonts/Supplemental/Arial.ttf"]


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
    sys.exit("ffmpeg not found: set FFMPEG=/path/to/ffmpeg (a full build, Remotion's lacks tile/rawvideo)")


def probe(ff, video):
    err = subprocess.run([ff, "-hide_banner", "-i", video], capture_output=True, text=True).stderr
    m = re.search(r"Duration: (\d+):(\d+):(\d+(?:\.\d+)?)", err)
    v = re.search(r"Stream #.*?Video:.*?(\d{2,5})x(\d{2,5})", err)
    f = re.search(r"(\d+(?:\.\d+)?) fps", err) or re.search(r"(\d+(?:\.\d+)?) tbr", err)
    if not (m and v and f):
        sys.exit(f"can't read {video}:\n{err[-600:]}")
    dur = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
    return {"duration": dur, "w": int(v.group(1)), "h": int(v.group(2)), "fps": float(f.group(1)),
            "audio": " Audio: " in err}


def gray_frames(ff, video, size):
    """Yield every frame as size x size grayscale bytes, streamed (long films stay in memory budget)."""
    p = subprocess.Popen([ff, "-v", "error", "-i", video, "-vf", f"scale={size}:{size},format=gray",
                          "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    n = size * size
    while True:
        b = p.stdout.read(n)
        if len(b) < n:
            break
        yield b
    p.wait()


def mad(a, b):
    """Mean absolute difference of two frames, 0-255."""
    return sum(map(abs, map(operator.sub, a, b))) / len(a)


def parse_cuts(s, fps):
    out = set()
    for x in filter(None, (s or "").split(",")):
        x = x.strip()
        if x.endswith("s") or "." in x:
            out.add(round(float(x.rstrip("s")) * fps))
        else:
            out.add(int(x.rstrip("f")))
    return out


def opt(args, name, default):
    if name in args:
        i = args.index(name)
        v = args[i + 1]
        del args[i:i + 2]
        return v
    return default


def cmd_info(ff, video, args):
    i = probe(ff, video)
    print(f"{video}: {i['w']}x{i['h']}  {i['fps']:g} fps  {i['duration']:.2f} s  ~{round(i['duration'] * i['fps'])} frames"
          f"  audio: {'yes' if i['audio'] else 'no'}")


def cmd_pops(ff, video, args):
    size = int(opt(args, "--size", 144))
    info = probe(ff, video)
    fps = info["fps"]
    cuts = parse_cuts(opt(args, "--cuts", ""), fps)
    d, skip = [], {}
    p2 = p1 = None
    for f in gray_frames(ff, video, size):
        if p1 is not None:
            d.append(mad(p1, f))
            n = len(d) - 1  # d[n] = change from frame n to frame n+1
            # one-frame flash at frame n: both diffs around it big, n-1 and n+1 alike
            if p2 is not None and min(d[n - 1], d[n]) > 2.0:
                skip[n] = mad(p2, f)
        p2, p1 = p1, f
    if not d:
        sys.exit("no frames decoded")
    med = sorted(d)[len(d) // 2]
    tag = lambda fr: "  [cut, expected]" if any(abs(fr - c) <= 1 for c in cuts) else ""
    hint = lambda v: "  (hard cut?)" if v >= 15 else ""
    hits = []
    for i in range(len(d)):
        nb = max(d[i - 1] if i else 0, d[i + 1] if i + 1 < len(d) else 0, 0.3)
        if d[i] > 3 * nb and d[i] > 2.0:
            hits.append((i + 1, d[i], nb))
    flashes = [(n, min(d[n - 1], d[n]), s) for n, s in sorted(skip.items()) if s < 0.35 * min(d[n - 1], d[n])]
    print(f"{video}: {len(d) + 1} frames @ {fps:g} fps, median frame step {med:.2f}")
    print(f"pops: {len(hits)}  (diff > 3x neighbours and > 2.0)")
    for fr, v, nb in hits:
        print(f"  frame {fr:5d}  t {fr / fps:7.3f}s  diff {v:6.2f}  neighbours {nb:5.2f}{tag(fr) or hint(v)}")
    print(f"one-frame flashes: {len(flashes)}  (frame differs from both neighbours, n-1 ~ n+1)")
    for n, v, s in flashes:
        print(f"  frame {n:5d}  t {n / fps:7.3f}s  diff {v:6.2f}  n-1 vs n+1 {s:5.2f}{tag(n)}")
    unexplained = sum(1 for fr, _, _ in hits if not tag(fr)) + sum(1 for n, _, _ in flashes if not tag(n))
    print(f"unexplained: {unexplained}" + ("  -> look at each with: video_qa.py strip <video> <t>" if unexplained else ""))


def cmd_loop(ff, video, args):
    size = int(opt(args, "--size", 144))
    first, steps, prev, last2 = [], [], None, []
    for f in gray_frames(ff, video, size):
        if len(first) < 2:
            first.append(f)
        if prev is not None:
            steps.append(mad(prev, f))
        last2 = (last2 + [f])[-2:]
        prev = f
    if len(first) < 2 or len(steps) < 3:
        sys.exit("video too short for a loop check")
    med = sorted(steps)[len(steps) // 2] or 0.3
    seam = mad(last2[-1], first[0])
    vin, vout = mad(last2[0], last2[1]), mad(first[0], first[1])
    print(f"seam: last frame vs frame 0 = {seam:.2f} (median frame step {med:.2f}) -> "
          f"{'OK' if seam <= 2 * med else 'JUMP: positions at t=0 and t=end differ'}")
    ok = abs(vin - vout) <= max(1.0, 0.5 * max(vin, vout))
    print(f"velocity: into frame 0 {vin:.2f} / out of frame 0 {vout:.2f} -> "
          f"{'OK' if ok else 'SPEED BREAK at the seam: add the tail of the previous cycle (springs still settling)'}")


def tiles(ff, video, info, vf_pre, cols, width, label, out_pattern, ss=None, count=None):
    font = next((f for f in FONTS if os.path.exists(f)), None)
    w = width
    h = round(info["h"] * w / info["w"] / 2) * 2
    rows_per_page = max(1, min(8, (1900 // (h + 6))))
    chain = [vf_pre, f"scale={w}:{h}"]
    if label and font:
        fs = max(12, w // 11)
        chain.append(f"drawtext=fontfile={font}:text='%{{pts\\:hms}}':x=6:y=6:fontsize={fs}:fontcolor=white:"
                     f"box=1:boxcolor=black@0.6:boxborderw=4")
    chain.append(f"tile={cols}x{rows_per_page}:padding=6:margin=0:color=0x303030")
    cmd = [ff, "-v", "error", "-y"]
    if ss is not None:
        cmd += ["-ss", f"{ss:.3f}"]
    if count:  # read only `count` frames, then one page per cols x rows tiles
        cmd += ["-t", f"{(count + 0.5) / info['fps']:.4f}"]
    cmd += ["-i", video, "-vf", ",".join(c for c in chain if c)]
    if count:
        cmd += ["-frames:v", str(math.ceil(count / (cols * rows_per_page)))]
    d = os.path.dirname(out_pattern)
    os.makedirs(d, exist_ok=True)
    # clear only this sheet's own earlier pages (<name>_<kind>_NN.png), so a shorter rerun leaves no stale page
    own = re.compile(re.escape(os.path.basename(out_pattern).split("%")[0]) + r"\d{2}\.png")
    for old in os.listdir(d):
        if own.fullmatch(old):
            os.remove(os.path.join(d, old))
    subprocess.run(cmd + ["-start_number", "1", out_pattern], check=True)
    made = sorted(os.path.join(d, x) for x in os.listdir(d) if own.fullmatch(x))
    for m in made:
        print(m)
    return made


def qa_dir(video, args):
    return opt(args, "--out", os.path.join(os.path.dirname(os.path.abspath(video)), "qa"))


def name(video):
    return os.path.splitext(os.path.basename(video))[0]


def cmd_sheet(ff, video, args):
    info = probe(ff, video)
    every = float(opt(args, "--every", 0.5))
    vertical = info["h"] > info["w"]
    cols = int(opt(args, "--cols", 12 if vertical else 8))
    width = int(opt(args, "--width", 180 if vertical else 270))
    out = qa_dir(video, args)
    print(f"contact sheet: 1 tile / {every:g} s, {cols} columns")
    tiles(ff, video, info, f"fps=1/{every}", cols, width, True, os.path.join(out, f"{name(video)}_sheet_%02d.png"))


def cmd_strip(ff, video, args):
    info = probe(ff, video)
    n = int(opt(args, "--n", 12))
    vertical = info["h"] > info["w"]
    cols = int(opt(args, "--cols", 6 if vertical else 6))
    width = int(opt(args, "--width", 240 if vertical else 320))
    out = qa_dir(video, args)
    t = float(args.pop(0))
    start = max(0.0, t - (n // 2) / info["fps"])
    print(f"strip: {n} consecutive frames from {start:.3f} s (around {t:g} s)")
    tag = f"{t:.2f}".replace(".", "_")
    # setpts keeps real time on the labels after an input seek
    tiles(ff, video, info, f"setpts=PTS+{start}/TB", cols, width, True,
          os.path.join(out, f"{name(video)}_strip_{tag}_%02d.png"), ss=start, count=n)


def cmd_phone(ff, video, args):
    info = probe(ff, video)
    every = float(opt(args, "--every", 2))
    out = qa_dir(video, args)
    print(f"phone check: 1 tile / {every:g} s at 360 px wide (read every caption at this size)")
    tiles(ff, video, info, f"fps=1/{every}", 6, 360, True, os.path.join(out, f"{name(video)}_phone_%02d.png"))


def main():
    args = sys.argv[1:]
    cmds = {"info": cmd_info, "pops": cmd_pops, "loop": cmd_loop, "sheet": cmd_sheet, "strip": cmd_strip, "phone": cmd_phone}
    if len(args) < 2 or args[0] not in cmds:
        sys.exit(__doc__)
    cmd, video = args[0], args[1]
    if not os.path.exists(video):
        sys.exit(f"no such file: {video}")
    cmds[cmd](find_ffmpeg(video), video, args[2:])


if __name__ == "__main__":
    main()
