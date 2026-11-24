#!/usr/bin/env python3
"""Считает слоп-приметы в интерфейсе по регулярным выражениям.

Использование: count_tells.py [--surface] [--max N] <файл-или-папка> [...]
Вывод: JSON {правило: {count, examples: [файл:строка, ...до 5]}, total}.
--max N: код 1, если total > N. Нет пути: код 2. Только stdlib.
Скрипт эвристический: он не видит подзаголовки, дубли заголовка, объяснения
поведения и лишние подписи у полей. Их ищет глаз по SKILL.md.
"""
import argparse, json, os, re, sys

EXT = {".html", ".htm", ".jsx", ".tsx", ".js", ".mjs", ".cjs", ".ts", ".vue",
       ".svelte", ".astro", ".css", ".scss", ".less"}
PROSE_EXT = {".md", ".mdx"}  # только с --prose: README и доки не интерфейс
SKIP_DIRS = {"node_modules", ".git", "dist", "build", ".next", ".svelte-kit",
             ".astro", "coverage", ".venv", "venv", "__pycache__", ".wrangler",
             "archive", "_archive", "backups", "tests", "test-results", ".claude"}
HASHED = re.compile(r"\.[A-Za-z0-9_-]{8}\.(?:css|js)$")  # собранные бандлы
SKIP_FILES = {"package.json", "package-lock.json"}

EMOJI = "[\U0001F300-\U0001FAFF☀-⛿⭐⬆⬇➡✅❌]"
SEP = r"(?:·|&middot;|&bull;)"

CHART_CTX = re.compile(r"chart|recharts|d3\.|plotly|apexcharts|echarts", re.I)
THEAD = re.compile(r"(?:^|[\s,}>])(?:th|thead|\.q-num)\b|<th\b|TableHead")
FUNC_GRAD = re.compile(r"mask|skeleton|shimmer", re.I)

RULES = {
    # U1: надпись капсом с разрядкой над заголовком
    "U1_eyebrow": re.compile(r"(?:uppercase[^\"'`]{0,60}tracking-|tracking-[^\"'`]{0,60}uppercase|text-transform:\s*uppercase)"),
    # U2: декоративная нумерация
    "U2_numbering": re.compile(r">\s*0[1-9]\s*<|[\"']0[1-9][\"']|\b0[1-9]\s*//"),  # padStart не считаем: это формат времени
    # U6: цепочка статусов через разделитель
    "U6_status_chain": re.compile(r"\w\s*" + SEP + r"\s*[^<\n]{1,60}?\s" + SEP + r"\s*\w"),
    # U9: плашки без состояния
    "U9_badge": re.compile(r">\s*(?:LIVE|NEW|BETA|PRO|HOT|AI)\s*<|<(?:span|sup|small|mark|Badge|Pill|Chip|Tag)[^>]*>\s*(?:Live|New|Beta|Pro|Hot|Popular|Most popular|Coming soon|Featured|Trending|AI-powered|Powered by AI)\s*<"),
    # U10: точки-статусы и пульс
    "U10_status_dot": re.compile(r"animate-ping|animate-pulse(?![^\"'`]*(?:bg-muted|skeleton))|(?:size|w|h)-(?:1|1\.5|2|2\.5|3)\b[^\"'`]{0,40}rounded-full|rounded-full[^\"'`]{0,40}(?:size|w|h)-(?:1|1\.5|2|2\.5|3)\b"),
    # U11: эмодзи и иконка в тонированном квадрате
    "U11_emoji": re.compile(EMOJI),
    "U11_icon_tile": re.compile(r"(?:size|w|h)-(?:7|8|9|10|11|12)\b[^\"'`]{0,60}rounded[^\"'`]{0,60}bg-[a-z]+-(?:50|100|200)\b|bg-[a-z]+-(?:50|100|200)\b[^\"'`]{0,60}rounded[^\"'`]{0,60}(?:size|w|h)-(?:7|8|9|10|11|12)\b"),
    # U12: заголовок называет тип графика
    "U12_chart_title": re.compile(r"\b(?:bar|line|pie|area|scatter|donut|column)\s+(?:chart|graph|plot)\s+(?:of|showing|for)\b", re.I),
    # U13: инструкция по чтению
    "U13_reading_hint": re.compile(r"\beach\s+(?:bar|point|dot|line|slice|column|row)\s+(?:represents|shows|is)\b|\bhover\s+(?:over|for|to see)\b|наведите[^<\n]{0,30}(?:подробн|деталей)|каждый\s+(?:столбец|столбик|сегмент)\s+(?:показывает|обозначает)", re.I),
    # U15: обвязка диаграммы
    "U15_chart_scaffold": re.compile(r"feDropShadow|drop-shadow\(|shadowBlur|shadowColor|minor:\s*\{"),
    # U16: легенда
    "U16_legend": re.compile(r"legend:\s*\{\s*display:\s*true|<Legend\b|showlegend:\s*true"),
    # текст: длинное тире
    "dash_em": re.compile(r"—|&mdash;|&#8212;"),
    # наши запреты из site.md и памяти
    "N1_gradient": re.compile(r"bg-gradient-to-|bg-(?:linear|radial|conic)-|(?:linear|radial|conic)-gradient\(|bg-clip-text"),
    "N2_hover_scale": re.compile(r"hover:scale-|transition-all|transition:\s*all"),
    "N3_ai_phrase": re.compile(r"не просто [^.\n]{1,40}, а |играет ключев|давайте разберёмся|(?:serves|stands) as\b|\bseamless\b|\bdelve\b|\bunlock the\b", re.I),
}
SURFACE = {
    "U18_offscale_spacing": re.compile(r"\b(?:m|p|gap|space)[trblxy]?-\[(?:\d*[1357]|\d*[0-9]{2}(?![0-9]*[048]\b))px\]"),
    "U19_heavy_weight": re.compile(r"font-extrabold|font-black|font-weight:\s*(?:800|900)\b|font-\[(?:800|900)\]"),
}

def strip_comments(text):
    def blank(m): return re.sub(r"[^\n]", " ", m.group(0))
    text = re.sub(r"<!--.*?-->", blank, text, flags=re.S)
    text = re.sub(r"/\*.*?\*/", blank, text, flags=re.S)
    text = re.sub(r"\{/\*.*?\*/\}", blank, text, flags=re.S)
    text = re.sub(r"(?m)(^|[;,{}()\s])//(?!/).*$", lambda m: m.group(1) + re.sub(r"[^\n]", " ", m.group(0)[len(m.group(1)):]), text)
    return text

PROSE = False

def iter_files(paths):
    for p in paths:
        if os.path.isfile(p):
            yield p
        else:
            for root, dirs, files in os.walk(p):
                dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
                for f in files:
                    ext = os.path.splitext(f)[1]
                    if ((ext in EXT or (PROSE and ext in PROSE_EXT)) and f not in SKIP_FILES
                            and ".min." not in f and not HASHED.search(f)):
                        fp = os.path.join(root, f)
                        if os.path.getsize(fp) <= 1_000_000:
                            yield fp

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("paths", nargs="+")
    ap.add_argument("--surface", action="store_true")
    ap.add_argument("--max", type=int)
    ap.add_argument("--prose", action="store_true", help="считать и .md/.mdx")
    a = ap.parse_args()
    global PROSE
    PROSE = a.prose
    for p in a.paths:
        if not os.path.exists(p):
            print(json.dumps({"error": f"нет пути: {p}"}, ensure_ascii=False)); sys.exit(2)
    rules = dict(RULES)
    if a.surface: rules.update(SURFACE)
    out = {k: {"count": 0, "examples": []} for k in rules}
    for fp in iter_files(a.paths):
        try:
            text = strip_comments(open(fp, encoding="utf-8").read())
        except (UnicodeDecodeError, OSError):
            continue
        has_chart = bool(CHART_CTX.search(text))
        for name, rx in rules.items():
            if name == "U15_chart_scaffold" and not has_chart:
                continue  # тени вне файлов с графиками не наши
            for m in rx.finditer(text):
                if name == "dash_em":
                    line_txt = text[text.rfind("\n", 0, m.start()) + 1: text.find("\n", m.end()) if text.find("\n", m.end()) != -1 else len(text)]
                    if (re.fullmatch(r"\W*(?:<[^>]+>)?\s*—\s*(?:</[^>]+>)?\W*", line_txt.strip())
                            or re.search(r">\s*—\s*<|['\"`]—['\"`]", line_txt)):
                        continue  # одинокое тире в пустой ячейке
                ls = text.rfind("\n", 0, m.start()) + 1
                le = text.find("\n", m.end())
                line = text[ls: le if le != -1 else len(text)]
                if name == "U1_eyebrow" and (THEAD.search(line) or "::first-letter" in line):
                    continue  # заголовки таблиц капсом и капитализация первой буквы не eyebrow
                if name == "N1_gradient" and FUNC_GRAD.search(line):
                    continue  # маска затухания и shimmer скелета: функция, не декор
                ln = text.count("\n", 0, m.start()) + 1
                out[name]["count"] += 1
                if len(out[name]["examples"]) < 5:
                    out[name]["examples"].append(f"{fp}:{ln}")
    out = {k: v for k, v in out.items() if v["count"]}
    out["total"] = sum(v["count"] for v in out.values())
    print(json.dumps(out, ensure_ascii=False, indent=2))
    if a.max is not None and out["total"] > a.max: sys.exit(1)

if __name__ == "__main__":
    main()
