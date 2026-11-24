#!/usr/bin/env python3
"""Static pre-deploy scan. Read-only, stdlib only, no network.

Usage: python3 -I predeploy_scan.py <project_root> [--max-findings N]

Prints a Markdown report grouped by checklist item. Every finding is a
heuristic: open file:line and confirm before calling it a blocker.
Secret values are redacted in the output.
"""
import os
import re
import subprocess
import sys

SKIP_DIRS = {
    "node_modules", ".git", ".venv", "venv", "__pycache__", ".next/cache",
    ".turbo", ".cache", "coverage", ".wrangler", ".aistudio", ".pytest_cache",
}
BUILD_DIRS = {"dist", "build", "out", ".next", "public", "static", "site"}
TEXT_EXT = {
    ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".html",
    ".htm", ".json", ".py", ".rb", ".go", ".php", ".toml", ".yaml", ".yml",
    ".env", ".ini", ".cfg", ".conf", ".sh", ".sql", ".md", ".txt", "",
}
MAX_BYTES = 3_000_000

SECRET_PATTERNS = [
    ("Google API key", r"AIza[0-9A-Za-z_\-]{35}"),
    ("OpenAI key", r"sk-(?:proj-)?[A-Za-z0-9_\-]{20,}"),
    ("Anthropic key", r"sk-ant-[A-Za-z0-9_\-]{20,}"),
    ("Stripe live key", r"(?:sk|rk)_live_[0-9A-Za-z]{16,}"),
    ("GitHub token", r"gh[pousr]_[A-Za-z0-9]{30,}"),
    ("Slack token", r"xox[baprs]-[A-Za-z0-9\-]{10,}"),
    ("Telegram bot token", r"\b\d{8,10}:AA[A-Za-z0-9_\-]{33}\b"),
    ("Private key", r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"),
    ("AWS access key", r"AKIA[0-9A-Z]{16}"),
    ("Supabase service role", r"service_role"),
    ("JWT", r"eyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}"),
]

CLIENT_TRUST = [
    (r"req\.(?:body|query|params)\??\.(?:isPro|isAdmin|isPaid|isPremium|isSubscribed|premium|paid|plan|tier|credits|role)\b",
     "сервер читает флаг прав/оплаты из запроса"),
    (r"headers\[['\"]x-(?:pro|admin|paid|premium|subscriber|role)[^'\"]*['\"]\]",
     "сервер читает права из заголовка клиента"),
    (r"request\.(?:json|form|args|data)(?:\(\))?\[?['\"]?(?:is_pro|is_admin|is_paid|premium|role|plan)",
     "сервер (Python) читает флаг прав/оплаты из запроса"),
    (r"localStorage\.(?:setItem|getItem)\([^)]*(?:subscri|isPro|premium|paid|license|plan)",
     "подписка/права хранятся в localStorage"),
    (r"\{[^{}=]*\b(isPro|isAdmin|isPaid|isPremium|isSubscribed|premium|paid|tier|credits|role)\b[^{}=]*\}\s*=\s*req\.(?:body|query|params)",
     "сервер берёт флаг прав/оплаты из тела запроса (деструктуризация)"),
]
CLIENT_STORE_FLAG = r"\b(?:isSubscribed|isPro|isPremium|isPaid)\b"

PROMO = [
    (r"(?:valid|promo|coupon|invite|vip)[A-Za-z]*Codes?\s*[:=]\s*\[",
     "список промокодов в коде"),
    (r"(?:promo|coupon)[^\n]{0,40}['\"][A-Z0-9]{4,}['\"]", "похоже на промокод в коде"),
    (r"(?:admin|master)_?pass(?:word)?\s*[:=]\s*['\"][^'\"]{3,}['\"]", "пароль в коде"),
]

PAID_API = r"generateContent|generateImages|chat\.completions|responses\.create|messages\.create|elevenlabs|text_to_speech|images\.generate|higgsfield"
RATE_LIMIT = r"rate.?limit|rateLimit|RateLimiter|limiter|express-rate-limit|slowapi|throttl|ratelimit|quota|credits?\b"
AUTH = r"authenticat|requireAuth|verifyToken|getSession|auth\.getUser|jwt\.verify|login_required|IsAuthenticated|session\.user|req\.user"
CORS_STAR = [
    (r"Access-Control-Allow-Origin['\"]?\s*[:,]\s*['\"]\*", "CORS: Allow-Origin *"),
    (r"\bcors\(\s*\)", "CORS: cors() без списка доменов"),
    (r"origin\s*:\s*['\"]\*['\"]", "CORS: origin '*'"),
    (r"CORS_ALLOW_ALL_ORIGINS\s*=\s*True|CORS_ORIGIN_ALLOW_ALL\s*=\s*True", "CORS: разрешены все домены (Django)"),
]
UNSAFE_HTML = r"dangerouslySetInnerHTML|\.innerHTML\s*=|v-html=|\|safe\b|mark_safe\("
CSP = r"Content-Security-Policy|contentSecurityPolicy|helmet\(|CSP_DEFAULT_SRC|SECURE_CSP"


def redact(s):
    s = s.strip()
    return s[:6] + "…" + f"({len(s)} симв.)" if len(s) > 10 else s


def iter_files(root):
    for dirpath, dirnames, filenames in os.walk(root):
        rel = os.path.relpath(dirpath, root)
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".git")]
        for fn in filenames:
            ext = os.path.splitext(fn)[1].lower()
            if ext not in TEXT_EXT and not fn.startswith(".env"):
                continue
            path = os.path.join(dirpath, fn)
            try:
                if os.path.getsize(path) > MAX_BYTES:
                    continue
                with open(path, "r", encoding="utf-8", errors="ignore") as f:
                    text = f.read()
            except OSError:
                continue
            relpath = os.path.normpath(os.path.join(rel, fn))
            yield relpath, text


def is_build(relpath):
    parts = relpath.split(os.sep)
    return any(p in BUILD_DIRS for p in parts[:-1])


SAMPLE_DIRS = {"samples", "sample", "fixtures", "vendor", "third_party", "research", "testdata"}


def is_sample(relpath):
    return any(p in SAMPLE_DIRS for p in relpath.split(os.sep)[:-1])


def is_test(relpath):
    return bool(re.search(r"(\.test\.|\.spec\.|/tests?/|__tests__|\.example$|\.md$)", relpath))


def line_of(text, idx):
    return text.count("\n", 0, idx) + 1


def snippet(text, idx, width=90):
    start = text.rfind("\n", 0, idx) + 1
    end = text.find("\n", idx)
    end = len(text) if end == -1 else end
    line = text[start:end].strip()
    if len(line) > width:
        col = idx - start
        a = max(0, col - width // 2)
        line = "…" + line[a:a + width] + "…"
    return line


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        print(__doc__)
        sys.exit(2)
    root = os.path.abspath(args[0])
    if not os.path.isdir(root):
        print(f"Папка не найдена: {root}")
        sys.exit(2)
    tracked = None
    try:
        out = subprocess.run(["git", "-C", root, "ls-files"], capture_output=True, text=True, timeout=20)
        if out.returncode == 0:
            tracked = set(os.path.normpath(f) for f in out.stdout.splitlines())
    except (OSError, subprocess.TimeoutExpired):
        pass
    max_findings = 12
    if "--max-findings" in sys.argv:
        max_findings = int(sys.argv[sys.argv.index("--max-findings") + 1])

    findings = {k: [] for k in ("11", "10", "12", "4", "3", "15", "14", "secrets_git")}
    files = list(iter_files(root))
    server_paid, server_limit, server_auth = [], False, False
    has_csp = False
    has_build = any(is_build(p) for p, _ in files)

    for relpath, text in files:
        build = is_build(relpath)
        test = is_test(relpath)
        if re.search(CSP, text):
            has_csp = True
        sample = is_sample(relpath)
        local_env = os.path.basename(relpath).startswith(".env") and tracked is not None and relpath not in tracked
        if not test and not local_env:
            for name, pat in SECRET_PATTERNS:
                for m in re.finditer(pat, text):
                    where = "бандл" if build else ("образец/чужой файл, вероятно не наш" if sample else "исходник")
                    findings["11"].append(f"`{relpath}:{line_of(text, m.start())}` {name} ({where}): {redact(m.group(0))}")
                    break
            for pat, msg in PROMO:
                for m in re.finditer(pat, text, re.I):
                    findings["11"].append(f"`{relpath}:{line_of(text, m.start())}` {msg}: `{snippet(text, m.start())}`")
                    break
        if build or sample:
            continue
        for pat, msg in CLIENT_TRUST:
            for m in re.finditer(pat, text):
                pos = m.start(1) if m.groups() else m.start()
                findings["10"].append(f"`{relpath}:{line_of(text, pos)}` {msg} (проверь, что это не самоназначение прав): `{snippet(text, pos)}`")
        if "localStorage" in text and re.search(CLIENT_STORE_FLAG, text) and not test:
            m = re.search(CLIENT_STORE_FLAG, text)
            findings["10"].append(f"`{relpath}:{line_of(text, m.start())}` флаг подписки/прав рядом с localStorage — проверь, что сервер его не учитывает")
        for pat, msg in CORS_STAR:
            for m in re.finditer(pat, text):
                findings["4"].append(f"`{relpath}:{line_of(text, m.start())}` {msg}")
        if not test:
            for m in re.finditer(UNSAFE_HTML, text):
                findings["3"].append(f"`{relpath}:{line_of(text, m.start())}` вставка HTML без экранирования: `{snippet(text, m.start())}`")
            looks_server = bool(re.search(r"express\(|app\.(?:post|get)\(|export default \{\s*async fetch|onRequest|FastAPI\(|Flask\(|urlpatterns|aiogram|telebot|Deno\.serve", text))
            if looks_server:
                for m in re.finditer(PAID_API, text):
                    server_paid.append(f"`{relpath}:{line_of(text, m.start())}`")
                if re.search(RATE_LIMIT, text):
                    server_limit = True
                if re.search(AUTH, text):
                    server_auth = True

    if server_paid and not (server_limit and server_auth):
        missing = []
        if not server_auth:
            missing.append("проверки входа")
        if not server_limit:
            missing.append("лимита/квоты")
        findings["12"].append(
            "Вызовы платного API на сервере без " + " и ".join(missing) + " в тех же файлах: " + ", ".join(server_paid[:6]))

    if not has_csp:
        findings["15"].append("Нигде не найден Content-Security-Policy (`_headers`, meta, helmet, Caddy `header`). Проверь живой ответ: `curl -sI <url>`.")

    # dependency hygiene
    if os.path.exists(os.path.join(root, "package.json")):
        lock = any(os.path.exists(os.path.join(root, f)) for f in ("package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"))
        findings["14"].append("Node: запусти `npm audit --omit=dev`" + ("" if lock else "; lock-файла нет — установка невоспроизводима"))
        if os.path.exists(os.path.join(root, "bun.lock")) and not os.path.exists(os.path.join(root, "package-lock.json")):
            findings["14"].append("Есть только `bun.lock`: проверь, что `npm ci`/`bun install` проходит из чистого состояния без `--legacy-peer-deps`.")
    for req in ("requirements.txt", "pyproject.toml"):
        if os.path.exists(os.path.join(root, req)):
            findings["14"].append(f"Python: запусти `pip-audit -r {req}`" if req.endswith(".txt") else "Python: запусти `pip-audit`")

    # .env tracked in git
    try:
        out = subprocess.run(["git", "-C", root, "ls-files"], capture_output=True, text=True, timeout=20)
        if out.returncode == 0:
            for f in out.stdout.splitlines():
                base = os.path.basename(f)
                if base.startswith(".env") and not base.endswith((".example", ".sample", ".template")):
                    findings["secrets_git"].append(f"`{f}` в git")
                if base.endswith((".pem", ".key", ".p12")) or base in ("identity.json", "service-account.json"):
                    findings["secrets_git"].append(f"`{f}` в git — проверь, не ключ ли это")
        else:
            findings["secrets_git"].append("Не git-репозиторий: откат по коммиту невозможен (пункт 9).")
    except (OSError, subprocess.TimeoutExpired):
        pass

    titles = [
        ("11", "11. Секреты и рабочие коды в клиенте/репозитории"),
        ("secrets_git", "11. Файлы с секретами в git / откат"),
        ("10", "10. Сервер верит флагам от клиента"),
        ("12", "12. Платный API без входа или квоты"),
        ("4", "4. CORS"),
        ("3", "3. Вставка HTML без экранирования"),
        ("15", "15. CSP и заголовки"),
        ("14", "14. Зависимости"),
    ]
    print(f"# Скан перед деплоем: {root}\n")
    print(f"Файлов просмотрено: {len(files)}. Сборка в проекте: {'есть' if has_build else 'не найдена — собери проект и запусти снова, чтобы проверить бандл'}.\n")
    total = 0
    for key, title in titles:
        items = list(dict.fromkeys(findings[key]))
        if not items:
            continue
        total += len(items)
        print(f"## {title}")
        for it in items[:max_findings]:
            print(f"- {it}")
        if len(items) > max_findings:
            print(f"- … ещё {len(items) - max_findings}")
        print()
    if total == 0:
        print("Статический скан ничего не нашёл. Это не значит «ок»: пункты 1, 2, 5–9, 13 проверяются только чеклистом и пробами.")
    else:
        print("Остальные пункты (1, 2, 5–9, 13) скан не проверяет: пройди их по `references/checklist.md`.")


if __name__ == "__main__":
    main()
