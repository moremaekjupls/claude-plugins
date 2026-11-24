#!/usr/bin/env python3
"""Сводка по транскриптам Claude Code для мода stats-plus.

Читает ~/.claude/projects/**/*.jsonl, берёт только числа (usage, стоимость,
заголовки сессий, cwd), текст сообщений не читает. Печатает один JSON в stdout.
"""
import collections
import datetime
import glob
import json
import os
import sys

HOME = os.path.expanduser("~")
ROOT = os.path.join(HOME, ".claude", "projects")
DAYS = 84


def label(cwd):
    if not cwd:
        return "?"
    if "scratch-workspaces" in cwd:
        return "Desktop scratch"
    if "iCloud~md~obsidian" in cwd:
        return "Obsidian vault"
    return os.path.basename(cwd.rstrip("/")) or cwd


def local_day(ts):
    try:
        dt = datetime.datetime.fromisoformat(ts.replace("Z", "+00:00"))
        return dt.astimezone()
    except Exception:
        return None


def main():
    files = glob.glob(ROOT + "/*/*.jsonl") + glob.glob(ROOT + "/*/*/subagents/*.jsonl")
    ledger = {}
    titles = {}
    replies = {}
    cwds = collections.defaultdict(collections.Counter)

    for path in files:
        try:
            fh = open(path, errors="ignore")
        except OSError:
            continue
        with fh:
            for line in fh:
                if '"assistant"' in line:
                    kind = "a"
                elif '"cost-state"' in line:
                    kind = "c"
                elif '"custom-title"' in line:
                    kind = "t"
                else:
                    continue
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                t = o.get("type")
                if kind == "c" and t == "cost-state":
                    sid = o.get("sessionId")
                    prev = ledger.get(sid)
                    if prev is None or o.get("totalCostUSD", 0) >= prev.get("totalCostUSD", 0):
                        ledger[sid] = o
                elif kind == "t" and t == "custom-title":
                    titles[o.get("sessionId")] = o.get("customTitle")
                elif kind == "a" and t == "assistant":
                    m = o.get("message") or {}
                    u = m.get("usage")
                    if not u or m.get("model") == "<synthetic>":
                        continue
                    key = m.get("id") or o.get("requestId")
                    out = u.get("output_tokens", 0)
                    prev = replies.get(key)
                    if prev is None or out >= prev["output"]:
                        replies[key] = {
                            "ts": prev["ts"] if prev else o.get("timestamp"),
                            "output": out,
                            "cacheRead": u.get("cache_read_input_tokens", 0),
                            "sid": o.get("sessionId"),
                        }
                    if o.get("cwd"):
                        cwds[o.get("sessionId")][o["cwd"]] += 1

    today = datetime.date.today()
    day_keys = [(today - datetime.timedelta(d)).isoformat() for d in range(DAYS - 1, -1, -1)]
    by_day = {k: {"day": k, "replies": 0, "output": 0, "cacheRead": 0, "costUSD": 0.0} for k in day_keys}
    by_hour = [0] * 24
    active = set()
    for r in replies.values():
        dt = local_day(r["ts"] or "")
        if dt is None:
            continue
        d = dt.date().isoformat()
        active.add(d)
        by_hour[dt.hour] += 1
        if d in by_day:
            by_day[d]["replies"] += 1
            by_day[d]["output"] += r["output"]
            by_day[d]["cacheRead"] += r["cacheRead"]

    totals = collections.Counter()
    by_model = collections.defaultdict(collections.Counter)
    by_project = collections.defaultdict(lambda: {"costUSD": 0.0, "sessions": 0})
    sessions = []
    cost = 0.0
    api_ms = 0
    open_ms = 0
    today_cost = 0.0
    for sid, o in ledger.items():
        c = o.get("totalCostUSD", 0.0)
        cost += c
        api_ms += o.get("totalAPIDuration", 0)
        open_ms += o.get("totalDuration", 0)
        out_s = 0
        for model, mu in (o.get("modelUsage") or {}).items():
            row = by_model[model]
            row["input"] += mu.get("inputTokens", 0)
            row["output"] += mu.get("outputTokens", 0)
            row["cacheRead"] += mu.get("cacheReadInputTokens", 0)
            row["cacheWrite"] += mu.get("cacheCreationInputTokens", 0)
            row["costUSD"] += mu.get("costUSD", 0.0)
            out_s += mu.get("outputTokens", 0)
        for k, src in (("input", "inputTokens"), ("output", "outputTokens"),
                       ("cacheRead", "cacheReadInputTokens"), ("cacheWrite", "cacheCreationInputTokens")):
            totals[k] += sum((mu.get(src, 0) for mu in (o.get("modelUsage") or {}).values()))
        cw = cwds.get(sid)
        project = label(cw.most_common(1)[0][0]) if cw else "?"
        start = o.get("startTime")
        day = ""
        if start:
            day = datetime.datetime.fromtimestamp(start / 1000).date().isoformat()
        if day in by_day:
            by_day[day]["costUSD"] += c
        if day == today.isoformat():
            today_cost += c
        p = by_project[project]
        p["costUSD"] += c
        p["sessions"] += 1
        sessions.append({
            "id": sid,
            "title": titles.get(sid) or (sid or "?")[:8],
            "project": project,
            "day": day,
            "costUSD": c,
            "apiHours": o.get("totalAPIDuration", 0) / 3.6e6,
            "output": out_s,
        })

    streak = 0
    cursor = today if today.isoformat() in active else today - datetime.timedelta(1)
    while cursor.isoformat() in active:
        streak += 1
        cursor -= datetime.timedelta(1)

    peak = max(range(24), key=lambda h: by_hour[h]) if any(by_hour) else None
    sessions.sort(key=lambda s: -s["costUSD"])
    models = [dict(model=m, **dict(v)) for m, v in by_model.items()]
    models.sort(key=lambda r: -r["costUSD"])
    projects = [dict(name=n, **v) for n, v in by_project.items()]
    projects.sort(key=lambda r: -r["costUSD"])

    snap = {
        "generatedAt": int(datetime.datetime.now().timestamp() * 1000),
        "sessions": len(ledger),
        "replies": len(replies),
        "activeDays": len(active),
        "streak": streak,
        "peakHour": peak,
        "totals": {k: totals.get(k, 0) for k in ("input", "output", "cacheRead", "cacheWrite")},
        "costUSD": cost,
        "todayCostUSD": today_cost,
        "apiHours": api_ms / 3.6e6,
        "openHours": open_ms / 3.6e6,
        "byModel": models,
        "byDay": [by_day[k] for k in day_keys],
        "byHour": by_hour,
        "byProject": projects[:8],
        "topSessions": sessions[:10],
    }
    sys.stdout.write(json.dumps(snap, ensure_ascii=True))


if __name__ == "__main__":
    main()
