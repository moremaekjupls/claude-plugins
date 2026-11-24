import os, sys, json, time
from datetime import datetime, timedelta
root = os.path.expanduser('~/.claude/projects')
days = int(sys.argv[1]) if len(sys.argv) > 1 else 92
today = datetime.now().astimezone().date()
start = today - timedelta(days=days - 1)
cut = time.time() - (days + 2) * 86400
seen = {}
for dp, _, fs in os.walk(root):
    for f in fs:
        if not f.endswith('.jsonl'):
            continue
        p = os.path.join(dp, f)
        try:
            if os.path.getmtime(p) < cut:
                continue
            fh = open(p, encoding='utf-8', errors='ignore')
        except OSError:
            continue
        with fh:
            for line in fh:
                if '"output_tokens"' not in line:
                    continue
                try:
                    d = json.loads(line)
                except ValueError:
                    continue
                m = d.get('message')
                if not isinstance(m, dict):
                    continue
                u = m.get('usage')
                ts = d.get('timestamp')
                if not u or not ts:
                    continue
                t = (u.get('input_tokens') or 0) + (u.get('output_tokens') or 0) + (u.get('cache_creation_input_tokens') or 0)
                key = m.get('id') or d.get('uuid') or (p, ts)
                if t >= seen.get(key, (0, ''))[0]:
                    seen[key] = (t, ts)
out = {}
for t, ts in seen.values():
    try:
        day = datetime.fromisoformat(ts.replace('Z', '+00:00')).astimezone().date()
    except ValueError:
        continue
    if day < start or day > today:
        continue
    k = day.isoformat()
    out[k] = out.get(k, 0) + t
print(json.dumps({'start': start.isoformat(), 'today': today.isoformat(), 'days': out}))
