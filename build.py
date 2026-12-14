#!/usr/bin/env python3
"""Build the portfolio site.

Reads content/site.json and content/posts/*.md, copies static/, images/ and files/,
and writes the finished website into docs/. Needs Python 3.8 or newer, nothing else.

    python3 build.py
"""
import datetime
import html
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "docs")
WARN = []


def esc(s):
    return html.escape(str(s), quote=True)


def warn(msg):
    WARN.append(msg)


# ---------------------------------------------------------------- data
with open(os.path.join(ROOT, "content", "site.json"), encoding="utf-8") as fh:
    D = json.load(fh)

_rp = os.path.join(ROOT, "content", "research.json")
if os.path.exists(_rp):
    with open(_rp, encoding="utf-8") as _fh:
        D["research_areas"] = json.load(_fh)["research_areas"]
SHOW = D.get("show", {})


def _load_opt(name, key):
    path = os.path.join(ROOT, "content", name)
    if os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            return json.load(fh).get(key, [])
    return D.get(key, [])


QUOTES_CFG = {}
_qp = os.path.join(ROOT, "content", "quotes.json")
if os.path.exists(_qp):
    with open(_qp, encoding="utf-8") as _qf:
        QUOTES_CFG = json.load(_qf)
BANNER = D.get("banner") or {}
SLIDES_CFG = _load_opt("slides.json", "slides")
DOCS_CFG = _load_opt("documents.json", "documents")
SITE, PROFILE, CONTACT = D["site"], D["profile"], D["contact"]
PUBS, PROJS, AREAS, CV = D["publications"], D["projects"], D["research_areas"], D["cv"]
BY_ID = {p["id"]: ("publications.html", p) for p in PUBS}
BY_ID.update({p["id"]: ("projects.html", p) for p in PROJS})

# ---------------------------------------------------------------- design settings
DESIGN = D.get("design", {})
_dp = os.path.join(ROOT, "content", "design.json")
if os.path.exists(_dp):
    with open(_dp, encoding="utf-8") as _fh:
        DESIGN = {k: v for k, v in json.load(_fh).items() if not k.startswith("_")}

# font name: (Google Fonts weights, heading size factor, available weights, family type)
FONTS = {
    "Silkscreen": ("400;700", 0.9, [400, 700], "mono"),
    "Pixelify Sans": ("400..700", 1.0, [400, 500, 600, 700], "mono"),
    "Press Start 2P": ("400", 0.55, [400], "mono"),
    "Jersey 10": ("400", 1.25, [400], "mono"),
    "Jersey 15": ("400", 1.2, [400], "mono"),
    "Tiny5": ("400", 1.0, [400], "mono"),
    "DotGothic16": ("400", 1.0, [400], "mono"),
    "VT323": ("400", 1.3, [400], "mono"),
    "IBM Plex Mono": ("400;500", 1.0, [400, 500], "mono"),
    "JetBrains Mono": ("400;500", 1.0, [400, 500], "mono"),
    "Space Mono": ("400;700", 1.0, [400, 700], "mono"),
    "Share Tech Mono": ("400", 1.0, [400], "mono"),
    "Roboto Mono": ("400;500", 1.0, [400, 500], "mono"),
    "Fira Code": ("400;500", 1.0, [400, 500], "mono"),
    "IBM Plex Sans": ("400;500;600", 1.0, [400, 500, 600], "sans"),
    "Inter": ("400;500;600", 1.0, [400, 500, 600], "sans"),
    "Space Grotesk": ("400;500;700", 1.0, [400, 500, 700], "sans"),
}
HEAD_FONT = DESIGN.get("heading_font", "Silkscreen")
METRIC_FONT = DESIGN.get("metric_font", "Tiny5")
BODY_FONT = DESIGN.get("body_font", "IBM Plex Sans")
for _name, _label in ((HEAD_FONT, "heading_font"), (METRIC_FONT, "metric_font"), (BODY_FONT, "body_font")):
    if _name not in FONTS:
        warn(f"design.{_label} '{_name}' is not in the font list; see the picker page for valid names")
_w, _scale, _avail, _ = FONTS.get(HEAD_FONT, ("", 1.0, [400, 700], "mono"))
_want = int(DESIGN.get("heading_weight", 400))
HEAD_WEIGHT = _want if _want in _avail else max([a for a in _avail if a <= _want] or [min(_avail)])
DEFAULT_THEME = DESIGN.get("default_theme", "dark")
if DEFAULT_THEME not in ("dark", "light", "auto"):
    DEFAULT_THEME = "dark"
TEXT_PX = {"small": 14, "normal": 15, "large": 17}.get(DESIGN.get("text_size", "normal"), 15)

# colour presets: (dark values, light values). bg, panel, fg, accent, amber
PRESETS = {
    "lab": ({"bg": "#070b11", "panel": "#0d1621", "fg": "#d8e3ee", "accent": "#4fe0f0", "amber": "#ffb648"},
            {"bg": "#eaf0f5", "panel": "#ffffff", "fg": "#12202e", "accent": "#006b80", "amber": "#985a00"}),
    "terminal": ({"bg": "#050a06", "panel": "#0b140c", "fg": "#d3ecd6", "accent": "#5cf08a", "amber": "#f0d04a"},
                 {"bg": "#eef5ee", "panel": "#ffffff", "fg": "#13261a", "accent": "#12703a", "amber": "#8a6a00"}),
    "amber": ({"bg": "#0c0905", "panel": "#17110a", "fg": "#f1e6d2", "accent": "#ffb648", "amber": "#5cd6e8"},
              {"bg": "#f7f1e6", "panel": "#fffdf8", "fg": "#2a1f10", "accent": "#a15d00", "amber": "#006b80"}),
    "violet": ({"bg": "#0a0814", "panel": "#130f22", "fg": "#e3dff2", "accent": "#b794ff", "amber": "#ffcf5c"},
               {"bg": "#f1eefa", "panel": "#ffffff", "fg": "#1d1533", "accent": "#5b34b8", "amber": "#8a5a00"}),
    "paper": ({"bg": "#14171c", "panel": "#1c2027", "fg": "#e8e6e1", "accent": "#e07a5f", "amber": "#81b29a"},
              {"bg": "#f4f1ea", "panel": "#fffefb", "fg": "#23211d", "accent": "#b8452a", "amber": "#2f6f57"}),
}
PRESETS["pcb"] = ({"bg": "#07150c", "panel": "#0e2415", "fg": "#e6f2e8", "accent": "#e8b04a", "amber": "#7be0a0"},
                  {"bg": "#e9f2ea", "panel": "#ffffff", "fg": "#102216", "accent": "#8a5a00", "amber": "#1f7a45"})
_PRESET = DESIGN.get("preset", "lab")
if _PRESET not in PRESETS:
    warn(f"design.preset '{_PRESET}' unknown; using 'lab'. Valid: " + ", ".join(PRESETS))
    _PRESET = "lab"


def _hex(v):
    return v if re.fullmatch(r"#[0-9a-fA-F]{6}", str(v or "")) else ""


def _rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def _mix(a, b, t):
    ra, rb = _rgb(a), _rgb(b)
    return "#%02x%02x%02x" % tuple(round(ra[k] + (rb[k] - ra[k]) * t) for k in range(3))


def _lum(h):
    r, g, bl = [c / 255 for c in _rgb(h)]
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl


def _theme_vars(base, custom, dark):
    c = dict(base)
    for k in ("bg", "panel", "fg", "accent", "amber"):
        if _hex((custom or {}).get(k)):
            c[k] = custom[k]
    line = _mix(c["bg"], _mix(c["fg"], c["accent"], 0.35), 0.2 if dark else 0.28)
    r, g, bl = _rgb(c["accent"])
    return {
        "--bg": c["bg"], "--panel": c["panel"], "--panel-hi": _mix(c["panel"], c["fg"], 0.05 if dark else 0.03),
        "--line": line, "--fg": c["fg"], "--muted": _mix(c["bg"], c["fg"], 0.62 if dark else 0.7),
        "--accent": c["accent"], "--accent-ink": "#04141a" if _lum(c["accent"]) > 0.4 else "#ffffff",
        "--amber": c["amber"], "--grid": f"rgba({r},{g},{bl},{0.045 if dark else 0.07})",
        "--shadow": "#000000" if dark else line,
    }


def _decl(vs, scheme):
    return ";".join(f"{k}:{v}" for k, v in vs.items()) + f";color-scheme:{scheme}"


def _family(name):
    w = FONTS.get(name, ("", 1.0, [], "mono"))[0]
    return name.replace(" ", "+") + (":wght@" + w if w else "")


def _stack(name):
    kind = FONTS.get(name, ("", 1, [], "mono"))[3]
    return f'"{esc(name)}",' + ("system-ui,sans-serif" if kind == "sans" else "ui-monospace,Menlo,Consolas,monospace")


def build_font_url():
    fams, seen = [], set()
    for n in (HEAD_FONT, METRIC_FONT, BODY_FONT, "IBM Plex Mono"):
        if n in FONTS and n not in seen:
            seen.add(n)
            fams.append(_family(n))
    return "https://fonts.googleapis.com/css2?" + "&".join("family=" + f for f in fams) + "&display=swap"


def build_design_style():
    head, metric, body = _stack(HEAD_FONT), _stack(METRIC_FONT), _stack(BODY_FONT)
    mono = _stack(DESIGN.get("mono_font", "IBM Plex Mono"))
    dark_base, light_base = PRESETS[_PRESET]
    dv = _theme_vars(dark_base, DESIGN.get("colors"), True)
    lv = _theme_vars(light_base, DESIGN.get("colors_light"), False)
    fonts = (f"--font-head:{head};--font-pixel:{head};--font-metric:{metric};"
             f"--font-body:{body};--font-mono:{mono};--h1s:{_scale}")
    css = (f":root{{{_decl(dv, 'dark')};{fonts}}}"
           f"@media (prefers-color-scheme: light){{:root:not([data-theme=\"dark\"]){{{_decl(lv, 'light')}}}}}"
           f":root[data-theme=\"light\"]{{{_decl(lv, 'light')}}}"
           f":root[data-theme=\"dark\"]{{{_decl(dv, 'dark')}}}"
           f"h1{{font-weight:{HEAD_WEIGHT}}}body{{font-size:{TEXT_PX}px}}")
    return "<style>" + css + "</style>"


BG_SCENES = ("array", "waves", "circuit", "beam")
BG = DESIGN.get("background", "auto")
if BG not in BG_SCENES + ("auto", "off"):
    warn(f"design.background '{BG}' unknown; using 'auto'. Valid: auto, off, " + ", ".join(BG_SCENES))
    BG = "auto"
BG_STRENGTH = DESIGN.get("background_strength", "normal")
if BG_STRENGTH not in ("subtle", "normal", "bold"):
    warn("design.background_strength must be subtle, normal or bold; using normal")
    BG_STRENGTH = "normal"
BG_BY_PAGE = {"home": "array", "about": "waves", "research": "waves", "lab": "beam", "publications": "beam", "projects": "circuit",
              "documents": "circuit", "cv": "array", "writing": "waves", "contact": "waves"}
GLASS = bool(DESIGN.get("glass", True))
BOOT = bool(DESIGN.get("boot", True))
CRT_DEFAULT = bool(DESIGN.get("crt", False))
PANEL_TITLES = bool(DESIGN.get("panel_titles", False))
BODY_CLS = ('' if PANEL_TITLES else ' data-ph="0"') + (' class="glass"' if (GLASS and BG != "off") else "") + (' data-crt="1"' if CRT_DEFAULT else "")

FONT_URL = build_font_url()
DESIGN_STYLE = build_design_style()

STATUS = {
    "accepted": ("ok", "Accepted"),
    "published": ("info", "Published"),
    "in_prep": ("wip", "In preparation"),
    "submitted": ("wip", "Submitted"),
    "active": ("wip", "In progress"),
    "complete": ("ok", "Complete"),
}

# ---------------------------------------------------------------- pixel art
SPRITE = [
    "................",
    "...p.p.p.p.p....",
    "..oooooooooooo..",
    "..o#a########o..",
    "ppo##########opp",
    "..o##########o..",
    "ppo##ee##ee##opp",
    "..o##ee##ee##o..",
    "ppo##########opp",
    "..o##########o..",
    "ppo###mmmm###opp",
    "..o##########o..",
    "ppo##########opp",
    "..oooooooooooo..",
    "...p.p.p.p.p....",
    "................",
]
SPRITE_FILL = {"p": "var(--amber)", "o": "var(--accent)", "#": "var(--panel)",
               "e": "var(--fg)", "m": "var(--amber)", "a": "var(--amber)"}
SPRITE_STATIC = {"p": "#ffb648", "o": "#4fe0f0", "#": "#13202f",
                 "e": "#d8e3ee", "m": "#ffb648", "a": "#ffb648"}

ICONS = {
    "chip": ["..#.#.#.", ".#######", "##.....#", ".#.....#", "##.....#", ".#######", "..#.#.#.", "........"],
    "wave": ["........", "..#...#.", ".#.#.#.#", "#...#...", "........", "........", "........", "........"],
    "ris": ["##.##.##", "##.##.##", "........", "##.##.##", "##.##.##", "........", "##.##.##", "##.##.##"],
    "net": ["##....##", "##....##", "..#..#..", "...##...", "...##...", "..#..#..", "##....##", "##....##"],
    "laser": ["........", "##....##", "##....##", "########", "##....##", "##....##", "........", "........"],
    "antenna": ["...##...", "..#..#..", ".#.##.#.", "...##...", "...##...", "..####..", ".######.", "........"],
    "mail": ["########", "##....##", "#.#..#.#", "#..##..#", "#......#", "#......#", "########", "........"],
    "link": ["...#....", "....#...", ".#######", "....#...", "...#....", "........", "........", "........"],
    "doc": ["#####...", "#...##..", "#...#.#.", "#...####", "#.....#.", "#.###.#.", "#.....#.", "#######."],
}


def pixels(rows, colors, size=None, label=None):
    rects = []
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in colors:
                rects.append(f'<rect x="{x}" y="{y}" width="1" height="1" fill="{colors[ch]}"/>')
    w, h = len(rows[0]), len(rows)
    aria = f'role="img" aria-label="{esc(label)}"' if label else 'aria-hidden="true"'
    return (f'<svg viewBox="0 0 {w} {h}" shape-rendering="crispEdges" {aria}>'
            + "".join(rects) + "</svg>")


def icon(name):
    rows = ICONS.get(name, ICONS["chip"])
    return pixels(rows, {"#": "currentColor"})


def sprite():
    return pixels(SPRITE, SPRITE_FILL, label="Pixel-art microchip mascot")


LDO_SVG = """<svg viewBox="0 0 420 215" role="img" aria-label="Block diagram of a low-dropout regulator: error amplifier, PMOS pass device, resistor divider and load">
<text class="d-strong" x="30" y="20">VIN 1.8 V</text>
<line class="d-line" x1="30" y1="30" x2="390" y2="30"/>
<line class="d-line" x1="280" y1="30" x2="280" y2="50"/>
<rect class="d-box d-fill" x="240" y="50" width="80" height="40"/>
<text class="d-strong" x="280" y="67" text-anchor="middle">PMOS</text>
<text class="d-text" x="280" y="81" text-anchor="middle">pass device</text>
<line class="d-line" x1="280" y1="90" x2="280" y2="120"/>
<line class="d-line" x1="150" y1="120" x2="390" y2="120"/>
<rect class="d-node" x="277" y="117" width="6" height="6"/>
<text class="d-strong" x="292" y="112">VOUT 1.2 V</text>
<line class="d-line" x1="360" y1="120" x2="360" y2="142"/>
<rect class="d-box d-fill" x="328" y="142" width="64" height="34"/>
<text class="d-strong" x="360" y="157" text-anchor="middle">LOAD</text>
<text class="d-text" x="360" y="169" text-anchor="middle">0.1–5 mA</text>
<line class="d-line" x1="360" y1="176" x2="360" y2="204"/>
<line class="d-line" x1="346" y1="204" x2="374" y2="204"/>
<rect class="d-node" x="147" y="117" width="6" height="6"/>
<line class="d-line" x1="150" y1="120" x2="150" y2="130"/>
<rect class="d-box d-fill" x="142" y="130" width="16" height="28"/>
<line class="d-line" x1="150" y1="158" x2="150" y2="170"/>
<rect class="d-box d-fill" x="142" y="170" width="16" height="28"/>
<text class="d-text" x="166" y="148">R1</text>
<text class="d-text" x="166" y="188">R2</text>
<line class="d-line" x1="150" y1="198" x2="150" y2="206"/>
<line class="d-line" x1="136" y1="206" x2="164" y2="206"/>
<rect class="d-node" x="147" y="161" width="6" height="6"/>
<polyline class="d-line" points="150,164 30,164 30,108 52,108"/>
<text class="d-amber" x="40" y="180">VFB 0.6 V</text>
<polygon class="d-box d-fill" points="52,58 52,122 118,90"/>
<text class="d-text" x="58" y="76">−</text>
<text class="d-text" x="58" y="112">+</text>
<text class="d-text" x="70" y="94">EA</text>
<line class="d-line" x1="14" y1="72" x2="52" y2="72"/>
<text class="d-amber" x="10" y="62">VREF 0.6 V</text>
<polyline class="d-line" points="118,90 200,90 200,70 240,70"/>
</svg>"""

# ---------------------------------------------------------------- markdown
def md_inline(t):
    t = re.sub(r"`([^`]+)`", lambda m: "<code>" + esc(m.group(1)) + "</code>", t)
    t = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![*\w])\*([^*\n]+)\*(?!\w)", r"<em>\1</em>", t)
    t = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)",
               lambda m: f'<img src="{{ROOT}}assets/images/{esc(m.group(2))}" alt="{esc(m.group(1))}" loading="lazy">', t)
    t = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r'<a href="\2">\1</a>', t)
    return t


def markdown(src):
    lines, out, i = src.split("\n"), [], 0
    para, items = [], []

    def flush_para():
        nonlocal para
        if para:
            out.append("<p>" + md_inline(" ".join(para)) + "</p>")
            para = []

    def flush_list():
        nonlocal items
        if items:
            out.append("<ul>" + "".join(f"<li>{md_inline(x)}</li>" for x in items) + "</ul>")
            items = []

    while i < len(lines):
        ln = lines[i]
        if ln.startswith("```"):
            flush_para(); flush_list()
            i += 1; buf = []
            while i < len(lines) and not lines[i].startswith("```"):
                buf.append(lines[i]); i += 1
            out.append("<pre><code>" + esc("\n".join(buf)) + "</code></pre>")
        elif ln.startswith("## "):
            flush_para(); flush_list(); out.append("<h2>" + md_inline(ln[3:]) + "</h2>")
        elif ln.startswith("> "):
            flush_para(); flush_list()
            buf = [ln[2:]]
            while i + 1 < len(lines) and lines[i + 1].startswith("> "):
                i += 1; buf.append(lines[i][2:])
            out.append("<blockquote><p>" + md_inline(" ".join(buf)) + "</p></blockquote>")
        elif re.match(r"^[-*] ", ln):
            flush_para(); items.append(ln[2:])
        elif ln.strip() == "":
            flush_para(); flush_list()
        else:
            flush_list(); para.append(ln.strip())
        i += 1
    flush_para(); flush_list()
    return "\n".join(out)


def load_posts():
    posts = []
    pdir = os.path.join(ROOT, "content", "posts")
    for fn in sorted(os.listdir(pdir)):
        if not fn.endswith(".md"):
            continue
        raw = open(os.path.join(pdir, fn), encoding="utf-8").read()
        meta, body = {}, raw
        m = re.match(r"^---\n(.*?)\n---\n(.*)$", raw, re.S)
        if m:
            for line in m.group(1).split("\n"):
                if ":" in line:
                    k, v = line.split(":", 1)
                    meta[k.strip()] = v.strip()
            body = m.group(2)
        meta["slug"] = fn[:-3]
        meta["html"] = markdown(body.strip())
        posts.append(meta)
    posts.sort(key=lambda p: p.get("date", ""), reverse=True)
    return posts


# ---------------------------------------------------------------- photos, slides, files
IMG_EXT = (".jpg", ".jpeg", ".png", ".webp", ".gif")


def pretty(fn):
    stem = os.path.splitext(os.path.basename(fn))[0]
    return re.sub(r"[-_]+", " ", stem).strip().capitalize()


def find_photo():
    name = PROFILE.get("photo", "")
    if name:
        if os.path.exists(os.path.join(ROOT, "images", name)):
            return name
        warn(f"profile.photo '{name}' not found in images/")
        return ""
    for ext in IMG_EXT:
        if os.path.exists(os.path.join(ROOT, "images", "profile" + ext)):
            return "profile" + ext
    return ""


PHOTO = find_photo()


def file_url(v):
    if re.match(r"^(https?:|/|#|mailto:|assets/)", v):
        return v
    return "assets/files/" + v


def mark_html(root):
    if PHOTO:
        return f'<img class="mark-img" src="{root}assets/images/{esc(PHOTO)}" alt="" data-pixel="24" width="28" height="28">'
    return pixels(SPRITE, SPRITE_FILL)


def avatar_html():
    if PHOTO:
        px = ' data-pixel="56"' if DESIGN.get("photo_style") == "pixel" else ""
        return f'<img src="assets/images/{esc(PHOTO)}" alt="{esc(PROFILE.get("photo_alt", ""))}"{px}>'
    return sprite()


def get_slides():
    sdir = os.path.join(ROOT, "images", "slides")
    found = sorted(f for f in os.listdir(sdir) if f.lower().endswith(IMG_EXT)) if os.path.isdir(sdir) else []
    listed = {s["file"]: s for s in SLIDES_CFG if s.get("file")}
    order = [s["file"] for s in SLIDES_CFG if s.get("file")] + [f for f in found if f not in listed]
    out = []
    for f in order:
        if not os.path.exists(os.path.join(sdir, f)):
            warn(f"slide image images/slides/{f} not found")
            continue
        s = listed.get(f, {})
        cap = s.get("caption", pretty(f))
        out.append({"file": f, "caption": cap, "alt": s.get("alt", cap)})
    return out


def slideshow_panel(slides):
    figs = ""
    for i, s in enumerate(slides):
        hid = "" if i == 0 else " hidden"
        lazy = "" if i == 0 else ' loading="lazy"'
        figs += (f'<figure class="slide"{hid}><img src="assets/images/slides/{esc(s["file"])}" alt="{esc(s["alt"])}"{lazy}>'
                 f'<figcaption>{esc(s["caption"])}</figcaption></figure>')
    bar = ""
    if len(slides) > 1:
        bar = ('<div class="sl-bar no-print"><button class="btn small" type="button" id="slPrev" aria-label="Previous photo">&lt;</button>'
               '<div class="dots" id="slDots"></div><button class="btn small" type="button" id="slNext" aria-label="Next photo">&gt;</button></div>')
    n = len(slides)
    win = (f'<section class="panel px gal-win"><div class="panel-head"><span class="led info"></span><h2>Photos</h2>'
           f'<span class="ph-meta">{n} photo{"s" if n != 1 else ""}</span></div>'
           f'<div class="slideshow" id="slides" tabindex="0" aria-label="Photo slideshow">{figs}</div>{bar}</section>')
    return sec_title("Gallery") + f'<div class="gal-wrap">{win}</div>'


def get_docs():
    docs, seen = [], set()
    for d in DOCS_CFG:
        if not d.get("file"):
            continue
        d = dict(d)
        d["path"] = d["file"] if "/" in d["file"] else "documents/" + d["file"]
        seen.add(d["path"])
        docs.append(d)
    ddir = os.path.join(ROOT, "files", "documents")
    if os.path.isdir(ddir):
        for f in sorted(os.listdir(ddir)):
            if f.lower().endswith(".pdf") and "documents/" + f not in seen:
                docs.append({"file": f, "path": "documents/" + f, "title": pretty(f)})
    return docs


# ---------------------------------------------------------------- layout
NAV = [("home", "index.html", "Home"), ("about", "about.html", "About"), ("research", "research.html", "Research"),
       ("publications", "publications.html", "Papers"), ("projects", "projects.html", "Projects"),
       ("documents", "documents.html", "Reports"), ("cv", "cv.html", "CV"),
       ("writing", "blog/index.html", "Writing"),
       ("contact", "contact.html", "Contact")]


BN_FONTS = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600&family=Noto+Serif+Bengali:wght@700;800&display=swap">'
            if (BANNER.get("enabled") and (BANNER.get("text") or BANNER.get("title_bn"))) else "")


def head(title, desc, root):
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:type" content="website">
<meta name="theme-color" content="{esc(PRESETS[_PRESET][0]['bg'])}">
<link rel="icon" href="{root}assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{FONT_URL}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,300;0,400;1,300;1,400&display=swap">
<link rel="stylesheet" href="{root}assets/style.css">
{BN_FONTS}
{DESIGN_STYLE}
<script>try{{var d=document.documentElement;if(sessionStorage.getItem('booted')||matchMedia('(prefers-reduced-motion: reduce)').matches)d.classList.add('no-boot');if(localStorage.getItem('crt')==='1')d.classList.add('crt')}}catch(e){{}}</script>
<script>try{{var t=localStorage.getItem('theme')||'{DEFAULT_THEME}';if(t!=='auto')document.documentElement.setAttribute('data-theme',t)}}catch(e){{}}</script>
</head>
<body{BODY_CLS}>
"""


VD_ART = """<svg class="vd-svg" viewBox="0 0 900 260" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" focusable="false">
<defs>
<linearGradient id="vdSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04251c"/><stop offset=".62" stop-color="#0b5d45"/><stop offset="1" stop-color="#1f8052"/></linearGradient>
<radialGradient id="vdGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff6a45" stop-opacity=".8"/><stop offset=".42" stop-color="#f42a41" stop-opacity=".28"/><stop offset="1" stop-color="#f42a41" stop-opacity="0"/></radialGradient>
<g id="vdBody"><circle cx="24" cy="10" r="7.5"/><path d="M13 20Q24 16 35 20L37 55H11Z"/><path d="M11 54H24L22 100H11Z"/><path d="M24 54H37L40 100H28Z"/></g>
</defs>
<rect width="900" height="260" fill="url(#vdSky)"/>
<circle cx="700" cy="168" r="215" fill="url(#vdGlow)"/>
<circle cx="700" cy="168" r="78" fill="#f42a41"/>
<g fill="none" stroke="#ffd9c8" stroke-opacity=".75" stroke-width="1.8" stroke-linecap="round"><path d="M598 84q6-6 12 0q6-6 12 0"/><path d="M630 66q5-5 10 0q5-5 10 0"/><path d="M572 70q5-5 10 0q5-5 10 0"/></g>
<path d="M0 198C70 186 130 194 200 188S330 184 420 192S560 186 640 194S790 188 900 192V260H0Z" fill="#06352a"/>
<path d="M0 214C120 204 220 214 330 208S520 212 640 206S800 212 900 207V260H0Z" fill="#0a4a38"/>
<ellipse cx="700" cy="222" rx="74" ry="5" fill="#f42a41" opacity=".28"/><ellipse cx="700" cy="229" rx="46" ry="3" fill="#f42a41" opacity=".2"/>
<g stroke="#02150f" stroke-width="3.2" stroke-linecap="round" fill="none">
<g transform="translate(520 205) scale(.55)"><path d="M0 0C3-40-1-80 6-120"/><path d="M6-120C-18-132-42-126-58-106M6-120C30-134 52-126 66-104M6-120C-4-142 14-152 34-150M6-120C-14-142-36-146-52-138"/></g>
<g transform="translate(862 240) scale(.85)"><path d="M0 0C3-40-1-80 6-120"/><path d="M6-120C-18-132-42-126-58-106M6-120C30-134 52-126 66-104M6-120C-4-142 14-152 34-150M6-120C-14-142-36-146-52-138"/></g>
</g>
<path d="M0 238C150 230 300 242 450 237S700 241 900 236V260H0Z" fill="#021f18"/>
<g fill="#02150f" stroke="#02150f">
<use href="#vdBody" transform="translate(560 183) scale(.5)" stroke="none"/><use href="#vdBody" transform="translate(580 184) scale(.5)" stroke="none"/>
<g transform="translate(640 138)"><use href="#vdBody" stroke="none"/><g fill="none" stroke-linecap="round"><path d="M34 22L38 48" stroke-width="5"/><path d="M14 22L11 46" stroke-width="5"/><path d="M10 14L38 62" stroke-width="3"/></g></g>
<g transform="translate(690 138)"><use href="#vdBody" stroke="none"/><g fill="none" stroke-linecap="round"><path d="M34 22L44 2" stroke-width="5.5"/><path d="M14 22L9 46" stroke-width="5"/><path d="M24 0L36-2" stroke-width="6"/><path d="M36-2L72-9" stroke-width="3"/></g></g>
<g transform="translate(745 138)"><use href="#vdBody" stroke="none"/><g fill="none" stroke-linecap="round"><path d="M34 24L44 36" stroke-width="5"/><path d="M14 22L10 46" stroke-width="5"/><path d="M44-80V102" stroke-width="2.6"/></g>
<g class="vd-svgflag"><rect x="44" y="-80" width="84" height="50" fill="#006a4e" stroke="#fff" stroke-opacity=".65" stroke-width="1.2"/><circle cx="82" cy="-55" r="16.8" fill="#f42a41"/></g></g>
<g transform="translate(800 153) scale(.85)"><use href="#vdBody" stroke="none"/><g fill="none" stroke-linecap="round"><path d="M34 22L38 48" stroke-width="5.5"/><path d="M14 22L11 46" stroke-width="5.5"/><path d="M10 14L38 62" stroke-width="3.2"/></g></g>
</g>
<path d="M0 246C200 241 420 250 640 245S820 248 900 244V260H0Z" fill="#010f0b" opacity=".85"/>
</svg>"""


def banner_html(root):
    b = BANNER
    if not (b.get("enabled") and (b.get("text") or b.get("title_bn"))):
        return ""
    title_bn = b.get("title_bn") or "মহান বিজয় দিবস"
    kicker_bn = b.get("kicker_bn") or ""
    sub_bn = b.get("sub_bn") or ""
    flag = ('<svg class="vd-flagsvg" viewBox="0 0 200 120" role="img" aria-label="Flag of Bangladesh">'
            '<rect width="200" height="120" fill="#006a4e"/><circle cx="90" cy="60" r="40" fill="#f42a41"/></svg>')
    art = VD_ART
    img = b.get("image")
    if img:
        if os.path.exists(os.path.join(ROOT, "images", img)):
            art = f'<img class="vd-photo" src="{root}images/{esc(img)}" alt="" loading="eager">'
        else:
            warn(f"banner image images/{img} not found, using the built-in artwork")
    return (f'<section class="vd-banner no-print" id="evtBanner" hidden data-from="{esc(b.get("from",""))}" '
            f'data-to="{esc(b.get("to",""))}" aria-label="Victory Day">\n'
            f'<div class="vd-art" aria-hidden="true">{art}</div>\n'
            f'<div class="wrap vd-in">\n'
            f'<div class="vd-flagwrap" aria-hidden="true"><span class="vd-pole"></span><div class="vd-flagwave">{flag}</div></div>\n'
            f'<div class="vd-text">\n'
            + (f'<p class="vd-kicker" lang="bn">{esc(kicker_bn)}</p>\n' if kicker_bn else "")
            + f'<h2 class="vd-title" lang="bn">{esc(title_bn)}</h2>\n'
            + (f'<p class="vd-sub" lang="bn">{esc(sub_bn)}</p>\n' if sub_bn else "")
            + (f'<p class="vd-en">{esc(b["text"])}</p>\n' if b.get("text") else "")
            + '</div>\n</div>\n<div class="vd-stripe" aria-hidden="true"></div>\n</section>\n')



def chrome_top(active, root):
    links = "".join(
        f'<a href="{root}{h}"' + (' aria-current="page"' if k == active else "") + f">{l}</a>"
        for k, h, l in NAV)
    bg = ""
    if BG != "off":
        scene = BG if BG in BG_SCENES else BG_BY_PAGE.get(active, "beam")
        bg = f'<canvas id="bg" data-scene="{scene}" data-strength="{BG_STRENGTH}" aria-hidden="true"></canvas>\n'
    boot = ""
    if BOOT and active == "home" and root == "":
        boot = f'<div class="boot" id="boot" data-name="{esc(SITE["name"]).upper()}" aria-hidden="true"><pre id="bootText"></pre><p>Click or press any key to skip</p></div>\n'
    ban = banner_html(root)
    return f"""{boot}{bg}<a class="skip" href="#main">Skip to content</a>
{ban}
<div class="strip"><div class="wrap strip-in">
  <span class="led ok"></span><span>Online</span><span class="sep">|</span>
  <span>Dhaka UTC+6 <b id="clock">--:--:--</b></span><span class="sep hide-sm">|</span>
  <span class="hide-sm">{esc(PROFILE['affiliation'].split('(')[-1].rstrip(')') if '(' in PROFILE['affiliation'] else PROFILE['affiliation'])} · EEE</span>
  <span class="strip-r"><span class="sig" id="sig" role="img" aria-label="Scroll progress"><i></i><i></i><i></i><i></i><i></i></span><button class="crt-btn" id="crtBtn" type="button" aria-pressed="false" title="Toggle CRT scanlines">CRT</button></span>
</div></div>
<div class="bar"><div class="wrap bar-in">
  <a class="mark" href="{root}index.html">{mark_html(root)}<span>{esc(SITE['name']).upper()}</span></a>
  <nav aria-label="Main">{links}</nav>
  <button class="theme" id="themeBtn" type="button" aria-label="Switch colour theme">THEME</button>
</div></div>
<main id="main" class="wrap">
"""


def chrome_bottom(root):
    BG_SCRIPT = f'<script src="{root}assets/bg.js"></script>\n' if BG != "off" else ""
    stamp = datetime.date.today().isoformat()
    return f"""</main>
<footer class="wrap site-foot">
  <span>© {datetime.date.today().year} {esc(SITE['name'])} · {esc(PROFILE['location'])}</span>
  <span>Last built {stamp}</span>
</footer>
{BG_SCRIPT}<script src="{root}assets/site.js"></script>
<script src="{root}assets/extras.js"></script>
<script src="{root}assets/lab.js"></script>
<script src="{root}assets/hero.js"></script>
</body>
</html>
"""


def write(path, active, title, desc, body, root=""):
    full = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    doc = head(title, desc, root) + chrome_top(active, root) + body + chrome_bottom(root)
    doc = doc.replace("{ROOT}", root)
    with open(full, "w", encoding="utf-8") as fh:
        fh.write(doc)


def panel(title, body, meta="", led="", cls="", pid="", body_cls=""):
    led_html = f'<span class="led {led}"></span>' if led else ""
    idattr = f' id="{pid}"' if pid else ""
    meta_html = f'<span class="ph-meta">{meta}</span>' if meta else ""
    return (f'<section class="panel px {cls}"{idattr}><div class="panel-head">{led_html}'
            f'<h2>{esc(title)}</h2>{meta_html}</div><div class="panel-body {body_cls}">{body}</div></section>')


def readout(r, tile=False):
    unit = f'<span class="ru">{esc(r["unit"])}</span>' if r.get("unit") else ""
    return (f'<div class="readout"><div class="rl">{esc(r["label"])}</div>'
            f'<div class="rv">{esc(r["value"])}{unit}</div></div>')


def sec_title(text, small=""):
    s = f"<small>{esc(small)}</small>" if small else ""
    return f'<h2 class="sec-title">{esc(text)}{s}</h2>'


def chips(items):
    return '<ul class="chips">' + "".join(f"<li>{esc(i)}</li>" for i in items) + "</ul>" if items else ""


def link_to(rid, root=""):
    page, rec = BY_ID[rid]
    return f'<a href="{root}{page}#{rid}">{esc(rec["code"])} {esc(rec["title"])}</a>'


# ---------------------------------------------------------------- publications
def bibtex(p):
    lines = [f"@inproceedings{{{p.get('bibtex_key') or p['id']},"]
    if p.get("authors"):
        lines.append(f"  author = {{{p['authors']}}},")
    else:
        lines.append("  % author = {add authors},")
    lines += [f"  title = {{{p['title']}}},", f"  booktitle = {{{p['venue']}}},", f"  year = {{{p['year']}}},"]
    doi = re.sub(r"^https?://(dx\.)?doi\.org/", "", p.get("links", {}).get("doi", ""))
    if doi:
        lines.append(f"  doi = {{{doi}}},")
    if p["status"] != "published":
        lines.append(f"  note = {{{STATUS[p['status']][1]}}}")
    else:
        lines[-1] = lines[-1].rstrip(",")
    lines.append("}")
    return "\n".join(lines)


def pub_record(p):
    led, label = STATUS[p["status"]]
    text = " ".join([p["title"], p["venue"], p["year"], p.get("summary", ""), p["type"], label]).lower()
    abstract = (f'<details class="abs"><summary>Abstract</summary><p>{esc(p["abstract"])}</p></details>'
                if p.get("abstract") else "")
    acts = ""
    for key, name in (("pdf", "PDF"), ("doi", "DOI"), ("code", "Code")):
        url = p.get("links", {}).get(key, "")
        if url:
            acts += f'<a class="btn small" href="{esc(file_url(url) if key == "pdf" else url)}">{name}</a>'
    bid = f"bib-{p['id']}"
    authors = f'<div class="rec-meta">{esc(p["authors"])}</div>' if p.get("authors") else \
        '<div class="rec-meta"><span class="todo">add authors in content/site.json</span></div>'
    return f"""<article class="rec" id="{p['id']}" data-status="{p['status']}" data-text="{esc(text)}">
  <div class="rec-id">{esc(p['code'])}</div>
  <div>
    <h3 class="rec-title">{esc(p['title'])}</h3>
    {authors}
    <div class="rec-meta">{esc(p['venue'])} · {esc(p['year'])} · {esc(p['type'])}</div>
    <p>{esc(p.get('summary', ''))}</p>
    {abstract}
    <div class="rec-actions">{acts}<button class="btn small bib-toggle" type="button" aria-controls="{bid}" aria-expanded="false">BibTeX</button></div>
    <div class="bib" id="{bid}" hidden><pre id="{bid}-t">{esc(bibtex(p))}</pre><button class="btn small copy-btn" type="button" data-src="{bid}-t">Copy</button></div>
  </div>
  <div class="rec-status"><span class="led {led}"></span>{label}</div>
</article>"""


# ---------------------------------------------------------------- pages
def auto_value(v):
    return {"auto:publications": str(len(PUBS)), "auto:projects": str(len(PROJS))}.get(v, v)


def page_home(posts):
    av = avatar_html()
    intro = f'<p class="lede">{esc(PROFILE["intro"])}</p>' if PROFILE.get("intro") else ""
    status = (f'<p class="statusline"><span class="led ok"></span>{esc(PROFILE["status"])}</p>'
              if PROFILE.get("status") else "")
    hero = f"""<div class="hero-body">
  <div class="avatar">{av}</div>
  <div>
    <p class="eyebrow">{esc(PROFILE['role'])}</p>
    <h1>{esc(SITE['name'])}</h1>
    {intro}{status}
    <div class="row">
      <a class="btn primary" href="publications.html">Papers</a>
      <a class="btn" href="research.html">Research</a>
      <a class="btn" href="cv.html">CV</a>
    </div>
  </div>
</div>"""
    tabs = "".join(
        f'<button class="tab-btn" type="button" data-scene="{i}" aria-pressed="{"true" if i == 0 else "false"}">{n}</button>'
        for i, n in enumerate(["Antennas", "Channels", "FSO", "RFIC", "Analog"]))
    mapbody = f"""<div class="map-wrap"><canvas id="map" role="img" aria-label="Animated pixel scenes for five research areas: antennas, channels, free-space optics, RFIC and analog IC"></canvas></div>
<div class="map-tabs" role="group" aria-label="Research scenes">{tabs}</div>
<p class="map-cap" id="mapCap"></p>"""
    tiles = ""
    if D.get("headline"):
        tiles = '<div class="tiles">' + "".join(
            readout({**h, "value": auto_value(h["value"])}) for h in D["headline"]) + "</div>"
    slides = get_slides() if SHOW.get("slides", True) else []
    slides_html = slideshow_panel(slides) if slides else ""
    areas = ""
    for a in AREAS:
        stage = status_tag(a)
        areas += f"""<section class="panel px"><div class="panel-head"><span class="led info"></span><h2>{esc(a['id'])}</h2>{stage}</div>
<div class="panel-body"><div class="area-top">{icon(a['icon'])}</div><h3 class="area-title">{esc(a['title'])}</h3>
<p>{esc(a['summary'])}</p>
<div class="readouts">{''.join(readout(r) for r in a['readouts'][:2])}</div>
<ul class="links"><li><a href="research.html#{a['id']}">Open research bench</a></li></ul></div></section>"""
    bottom = []
    if SHOW.get("news", True) and D.get("news"):
        news = '<ul class="log">' + "".join(
            f"<li><time>{esc(n['date'])}</time><span>{esc(n['text'])}</span></li>" for n in D["news"]) + "</ul>"
        bottom.append(panel("Event log", news, led="wip"))
    if SHOW.get("latest_paper", True) and PUBS:
        latest = pub_record(PUBS[0]).replace('class="rec"', 'class="rec" style="padding:0;border:0;grid-template-columns:60px minmax(0,1fr)"').replace('<div class="rec-status">', '<div class="rec-status" style="grid-column:2;justify-self:start">')
        bottom.append(panel("Latest record", latest, meta='<a href="publications.html">all papers</a>', led="ok"))
    bottom_html = ""
    if bottom:
        bottom_html = sec_title("Log") + f'<div class="grid {"g-2" if len(bottom) == 2 else ""}">' + "".join(bottom) + "</div>"
    bench = ""
    if SHOW.get("research_bench", True):
        bench = sec_title("Research bench", f"{len(AREAS)} areas") + f'<div class="grid g-areas">{areas}</div>'
    bio_v = PROFILE.get("bio")
    bio = "".join(f"<p>{esc(x)}</p>" for x in bio_v if x) if isinstance(bio_v, list) else (f"<p>{esc(bio_v)}</p>" if bio_v else "")
    prof_body = f'{bio}<div class="row"><a class="btn primary" href="publications.html">Papers</a><a class="btn" href="about.html">About</a><a class="btn" href="contact.html">Contact</a></div>'
    chips = "".join(f'<a class="hchip" href="research.html#{esc(a["id"])}">{esc(a["title"])}</a>' for a in AREAS)
    h_head = PROFILE.get("headline") or "Engineering the Invisible."
    h_tag = PROFILE.get("tagline") or "Signals. Waves. Circuits."
    h_html = esc(h_head)
    if h_html.endswith("Invisible."):
        h_html = h_html[:-len("Invisible.")] + "<em>Invisible.</em>"
    av_big = (f'<img src="assets/images/{esc(PHOTO)}" alt="{esc(PROFILE.get("photo_alt", ""))}" width="144" height="180">' if PHOTO else av)
    qs = QUOTES_CFG.get("quotes") or []
    quote_html = ""
    if qs and QUOTES_CFG.get("show", True):
        q0 = qs[0]
        quote_html = (f'<figure class="quote-strip" id="quoteStrip" data-quotes="{esc(json.dumps(qs, ensure_ascii=False))}">'
                      f'<blockquote id="qText">&ldquo;{esc(q0["text"])}&rdquo;</blockquote>'
                      f'<figcaption id="qBy">{esc(q0["by"])}</figcaption>'
                      f'<button type="button" class="qnext" id="qNext" aria-label="Next quote">&rsaquo;</button></figure>')
    hero2 = f"""<section class="hero2" aria-labelledby="heroTitle">
  <div class="hero2-text">
    <div class="h2-by"><span class="h2-photo">{av_big}</span><span><b>{esc(SITE['name'])}</b><br>{esc(PROFILE['role'])} &middot; {esc(PROFILE.get('affiliation',''))}</span></div>
    <h1 id="heroTitle">{h_html}</h1>
    <p class="h2-tag">{esc(h_tag)}</p>
    {intro}
    <div class="h2-chips" aria-label="Research interests">{chips}</div>
    <div class="row"><a class="btn primary" href="research.html">Explore Research</a><a class="btn" href="cv.html">View CV</a></div>
    {status}
  </div>
  <div class="hero2-viz" id="heroViz" role="img" aria-label="Animated illustration: electromagnetic wavefronts spreading from an antenna, a free-space optical beam between two terminals, and integrated-circuit traces carrying light pulses.">
    <canvas id="heroCv" aria-hidden="true"></canvas>
  </div>
</section>"""
    body = f"""<div class="page-pad stack">
  {hero2}
  <div class="grid g-hero">
    {panel("Profile", prof_body, meta=esc(PROFILE['location']), led="ok")}
    {panel("Research map", mapbody, meta=f"{len(AREAS)} areas", led="info")}
  </div>
  {tiles}
  {quote_html}
</div>
{bench}
{bottom_html}
{slides_html}"""
    write("index.html", "home", SITE["title"], SITE["description"], body)


RIS_HTML = """<div class="bench">
  <div>
    <div class="ctl"><label for="risAng">Steering angle <b id="risAngOut">30°</b></label><input id="risAng" type="range" min="-60" max="60" step="1" value="30"></div>
    <div class="ctl"><label for="risN">Elements <b id="risNOut">16</b></label><input id="risN" type="range" min="4" max="64" step="4" value="16"></div>
    <div class="ctl"><label for="risBits">Phase resolution</label><select class="sel" id="risBits"><option value="0">Continuous</option><option value="1">1 bit (2 states)</option><option value="2" selected>2 bit (4 states)</option><option value="3">3 bit (8 states)</option></select></div>
    <div class="readouts">
      <div class="readout"><div class="rl">Half-power beamwidth</div><div class="rv"><span id="risHp">0</span><span class="ru">°</span></div></div>
      <div class="readout"><div class="rl">Array gain</div><div class="rv"><span id="risG">0</span><span class="ru">dB</span></div></div>
      <div class="readout"><div class="rl">Strongest other lobe</div><div class="rv"><span id="risSll">0</span><span class="ru">dB</span></div></div>
      <div class="readout"><div class="rl">Phase step per element</div><div class="rv"><span id="risPh">0</span><span class="ru">°</span></div></div>
    </div>
  </div>
  <div>
    <div class="scope-wrap"><canvas id="risCv" role="img" aria-label="Polar radiation pattern of a steered array" style="aspect-ratio:5/3"></canvas></div>
    <p class="fine">Rings: 0, −10, −20 and −30 dB. Isotropic elements at λ/2 spacing, phases set for the chosen angle. Fewer phase states raise the sidelobes, which is the main limit of real RIS hardware.</p>
  </div>
</div>"""

SMITH_HTML = """<div class="bench">
  <div>
    <div class="ctl"><label for="smR">Resistance R <b id="smROut">50 Ω</b></label><input id="smR" type="range" min="1" max="300" step="1" value="50"></div>
    <div class="ctl"><label for="smX">Reactance X <b id="smXOut">0 Ω</b></label><input id="smX" type="range" min="-200" max="200" step="1" value="0"></div>
    <div class="presets"><button class="btn small" type="button" data-sm="50,0">50 Ω match</button><button class="btn small" type="button" data-sm="25,25">25 + j25</button><button class="btn small" type="button" data-sm="100,-50">100 − j50</button></div>
    <div class="readouts" style="margin-top:14px">
      <div class="readout"><div class="rl">Reflection |Γ|</div><div class="rv"><span id="smG">0</span></div></div>
      <div class="readout"><div class="rl">VSWR</div><div class="rv"><span id="smV">1</span></div></div>
      <div class="readout"><div class="rl">Return loss</div><div class="rv"><span id="smRL">∞</span><span class="ru">dB</span></div></div>
      <div class="readout"><div class="rl">Mismatch loss</div><div class="rv"><span id="smML">0</span><span class="ru">dB</span></div></div>
    </div>
  </div>
  <div>
    <div class="scope-wrap"><canvas id="smithCv" role="img" aria-label="Smith chart with the load impedance marked" style="aspect-ratio:1/1;cursor:crosshair;touch-action:none"></canvas></div>
    <p class="fine">Z0 = 50 Ω. Click or drag on the chart to move the load. Normalised impedance z = (R + jX) / 50, and Γ = (z − 1) / (z + 1).</p>
  </div>
</div>"""

LDO_HTML = """<section class="panel px widget"><div class="panel-head"><span class="led info"></span><h2>Try it: load regulation</h2><span class="ph-meta">teaching model</span></div>
<div class="panel-body"><div class="bench">
  <div>
    <div class="ctl"><label for="ldoI">Load current <b id="ldoIOut">1 mA</b></label><input id="ldoI" type="range" min="0.1" max="5" step="0.1" value="1"></div>
    <div class="ctl"><label for="ldoA">Error amplifier gain <b id="ldoAOut">40 dB</b></label><input id="ldoA" type="range" min="20" max="70" step="1" value="40"></div>
    <div class="ctl"><label for="ldoL">Channel-length modulation λ <b id="ldoLOut">0.10 /V</b></label><input id="ldoL" type="range" min="0.05" max="0.4" step="0.01" value="0.10"></div>
    <div class="ctl"><label for="ldoV">Pass device overdrive <b id="ldoVOut">0.20 V</b></label><input id="ldoV" type="range" min="0.1" max="0.4" step="0.01" value="0.20"></div>
    <div class="readouts">
      <div class="readout"><div class="rl">Loop gain T at this load</div><div class="rv"><span id="ldoT">0</span><span class="ru">dB</span></div></div>
      <div class="readout"><div class="rl">Output resistance</div><div class="rv"><span id="ldoR">0</span><span class="ru">Ω</span></div></div>
      <div class="readout"><div class="rl">ΔVOUT, 0.1 to 5 mA</div><div class="rv"><span id="ldoD">0</span><span class="ru">mV</span></div></div>
      <div class="readout"><div class="rl">Load regulation</div><div class="rv"><span id="ldoM">0</span><span class="ru">mV/mA</span></div></div>
    </div>
  </div>
  <div>
    <div class="scope-wrap"><canvas id="ldoCv" role="img" aria-label="Output voltage against load current" style="aspect-ratio:5/3"></canvas></div>
    <p class="fine" id="ldoScale"></p>
    <p class="fine">First-order model: Rout,cl = Rout,ol / (1 + T), T = A·β·gm·Rout,ol, with β = 0.5, gm = 2I/Vov, ro = 1/(λI) and a 100 kΩ divider. It illustrates the equations above and is not a Cadence simulation result.</p>
  </div>
</div></div></section>"""

WIDGET_POSTS = {"load-regulation-pmos-ldo": LDO_HTML}


STAGE_CLS = {"active": "ok", "current research": "ok", "experienced": "info", "developing": "warn", "growing": "warn", "exploring": "mute"}


def stage_pill(s):
    return f'<span class="stage {STAGE_CLS.get((s or "").lower(), "mute")}">{esc(s)}</span>' if s else ""


def status_tag(a):
    """Glowing square LED plus a mono label, like an ONLINE indicator."""
    txt = a.get("status") or a.get("stage")
    if not txt:
        return ""
    tone = a.get("status_tone") or STAGE_CLS.get((a.get("stage") or "").lower(), "mute")
    tone = {"warn": "wip", "ok": "ok", "wip": "wip", "info": "info", "mute": "mute"}.get(tone, "mute")
    return f'<span class="stag {tone}"><i aria-hidden="true"></i>{esc(txt)}</span>'


def page_research():
    blocks = ""
    for a in AREAS:
        rel = "".join(f"<li>{link_to(r)}</li>" for r in a.get("links", []) if r in BY_ID)
        if a.get("post"):
            rel += f'<li><a href="blog/{esc(a["post"])}.html">Background note</a></li>'
        rel_html = f'<ul class="links">{rel}</ul>' if rel else ""
        stage = status_tag(a)
        cw_html = (f'<p class="fine"><strong>Coursework:</strong> {", ".join(esc(c) for c in a.get("coursework", []))}</p>'
                   if a.get("coursework") else "")
        blocks += f"""<section class="panel px" id="{a['id']}"><div class="panel-head"><span class="led info"></span><h2>{esc(a['id'])}</h2>{stage}</div>
<div class="panel-body"><div class="grid g-2" style="gap:24px;align-items:start">
<div><div class="area-head">{icon(a['icon'])}<h3>{esc(a['title'])}</h3></div><p>{esc(a['summary'])}</p>{chips(a.get('keywords'))}{cw_html}{rel_html}</div>
<div class="area-side"><div class="readouts">{''.join(readout(r) for r in a['readouts'])}</div></div></div></div></section>"""
    ov = "".join(f'<li><a href="#{esc(a["id"])}"><span class="ov-name">{esc(a.get("short") or a["title"])}</span>{status_tag(a)}</a></li>' for a in AREAS)
    overview = (f'<nav class="area-ov" aria-label="Research areas at a glance"><ul>{ov}</ul></nav>'
                '<p class="stag-key" aria-hidden="true"><span class="stag ok"><i></i>Current</span><span class="stag wip"><i></i>In development</span>'
                '<span class="stag info"><i></i>Experience</span><span class="stag mute"><i></i>Interest</span></p>')
    body = f"""<div class="page-pad"><h1 class="page-title">Research</h1>
<p class="lede">Five areas that meet at the receiver front end: antennas, channels, optical links, RF circuits and analog circuits.</p></div>
{overview}
<div class="stack">{blocks}</div>
{sec_title("Interactive benches")}
{bench_grid()}"""
    write("research.html", "research", "Research | " + SITE["name"],
          "Research areas: antennas and metasurfaces, wireless channels, free-space optics, RFIC and analog IC design.", body)


def fig(cid, w, h, label, cap_id, extra=""):
    return (f'<div class="lab-fig"><div class="scope-wrap"><canvas id="{cid}" data-lab="1" role="img" aria-label="{esc(label)}" '
            f'style="aspect-ratio:{w}/{h}"></canvas></div>{extra}<p class="lab-cap" id="{cap_id}" aria-live="polite"></p></div>')


def bench_grid():
    sp_btns = "".join(f'<button class="btn small" type="button" data-sp="{k}" aria-pressed="true">{k} GHz</button>' for k in (24, 28, 60, 100))
    sp_btns += '<button class="btn small" type="button" data-sp="hold" aria-pressed="false">Max hold</button>'
    spectrum = fig("spCv", 160, 80, "Spectrum analyzer trace with carriers at 24, 28, 60 and 100 GHz", "spCap",
                   f'<div class="presets lab-ctl">{sp_btns}</div>')
    ldo = fig("ldoSchCv", 192, 108, "Schematic of a low-dropout regulator with moving current", "ldoSchCap",
              '<div class="presets lab-ctl"><button class="btn small" type="button" data-ldo="0.2" aria-pressed="false">Light load</button>'
              '<button class="btn small" type="button" data-ldo="0.5" aria-pressed="true">Medium load</button>'
              '<button class="btn small" type="button" data-ldo="0.9" aria-pressed="false">Heavy load</button>'
              '<button class="btn small" type="button" data-ldo="pulse" aria-pressed="false">Load pulse</button></div>')
    rx = fig("rxCv", 192, 84, "Receiver chain: antenna, LNA, mixer, filter and ADC", "rxCap",
             '<div class="presets lab-ctl"><button class="btn small" type="button" data-rx="lna" aria-pressed="true">LNA on</button>'
             '<button class="btn small" type="button" data-rx="lo" aria-pressed="true">Oscillator on</button></div>')
    fso = fig("fsoCv", 192, 96, "Free-space optical link between two buildings", "fsoCap",
              '<div class="presets lab-ctl"><button class="btn small" type="button" data-fso="clear" aria-pressed="true">Clear</button>'
              '<button class="btn small" type="button" data-fso="fog" aria-pressed="false">Fog</button>'
              '<button class="btn small" type="button" data-fso="rain" aria-pressed="false">Rain</button>'
              '<button class="btn small" type="button" data-fso="turb" aria-pressed="false">Turbulence</button></div>'
              '<div class="ctl" style="margin-top:12px"><label for="fsoTilt">Transmitter tilt <b id="fsoTiltOut">0°</b></label>'
              '<input id="fsoTilt" type="range" min="-8" max="8" step="1" value="0"></div>')
    jump = ('<ul class="chips lab-jump"><li><a href="#antennas">Antennas</a></li><li><a href="#rf">RF and RFIC</a></li>'
            '<li><a href="#analog">Analog</a></li><li><a href="#optical">Optical</a></li></ul>')
    def cell(title, inner, meta=""):
        return panel(title, inner, meta=meta, led="info")
    return ('<div class="bench-grid">'
            + cell("Beam steering", RIS_HTML) + cell("Smith chart", SMITH_HTML) + cell("Spectrum analyzer", spectrum)
            + cell("Receiver chain", rx) + cell("LDO schematic", ldo) + cell("FSO link", fso) + '</div>')


def page_about():
    path = os.path.join(ROOT, "content", "story.md")
    if not os.path.exists(path):
        return
    html = markdown(open(path, encoding="utf-8").read().strip())
    side = (f'<p class="mono" style="font-size:13px;color:var(--muted);margin:0">{esc(PROFILE["affiliation"])} · {esc(PROFILE["location"])}</p>'
            f'<div class="row" style="margin-top:14px"><a class="btn" href="cv.html">CV</a><a class="btn" href="contact.html">Contact</a></div>')
    body = f"""<div class="page-pad"><h1 class="page-title">About</h1>
<p class="lede">Background, research and what I am working toward.</p></div>
<div class="stack"><section class="panel px"><div class="panel-body"><div class="prose story">{html}</div></div></section>
<section class="panel px"><div class="panel-body">{side}</div></section></div>"""
    write("about.html", "about", "About | " + SITE["name"], "About and research background of " + SITE["name"] + ".", body)


def page_publications():
    present = [k for k in ("published", "accepted", "in_prep", "submitted") if any(p["status"] == k for p in PUBS)]
    fbtn = "".join(f'<button class="chip-btn" type="button" data-filter="{k}" aria-pressed="false">{STATUS[k][1]}</button>' for k in present) if len(present) > 1 else ""
    toolbar = f"""<div class="toolbar"><input id="q" type="search" placeholder="Search title, venue, year" aria-label="Search publications">
<button class="chip-btn" type="button" data-filter="all" aria-pressed="true">All</button>{fbtn}
<span class="count" id="count"></span></div>"""
    recs = "".join(pub_record(p) for p in PUBS) + '<div class="empty" id="none" hidden>No records match.</div>'
    body = f"""<div class="page-pad"><h1 class="page-title">Papers</h1>
<p class="lede">Published conference papers. Each record has an abstract, a DOI link where available and a BibTeX entry you can copy.</p></div>
<div class="stack">
{panel("Filter", toolbar, led="info")}
<section class="panel px"><div class="panel-head"><span class="led ok"></span><h2>Register</h2><span class="ph-meta">{len(PUBS)} total</span></div><div>{recs}</div></section>
</div>"""
    write("publications.html", "publications", "Papers | " + SITE["name"],
          "Conference papers on 6G channel modeling, MIMO performance and metasurface polarization converters.", body)


def gallery_html(p, root):
    items = ""
    for g in p.get("gallery", []):
        if not os.path.exists(os.path.join(ROOT, "images", "figures", g["file"])):
            warn(f"figure images/figures/{g['file']} not found")
            continue
        u = f"{root}assets/images/figures/{esc(g['file'])}"
        items += (f'<figure class="gfig"><a href="{u}" target="_blank" rel="noopener"><img src="{u}" alt="{esc(g["caption"])}" loading="lazy"></a>'
                  f'<figcaption>{esc(g["caption"])}</figcaption></figure>')
    return f'<div class="fig-grid">{items}</div>' if items else ""


def page_projects():
    blocks = ""
    for p in PROJS:
        led, label = STATUS[p["status"]]
        fig = ""
        if p.get("image") and os.path.exists(os.path.join(ROOT, "images", p["image"])):
            fig = (f'<figure class="fig"><img src="assets/images/{esc(p["image"])}" alt="{esc(p.get("image_alt", ""))}" loading="lazy">'
                   f'<figcaption>{esc(p.get("image_alt", ""))}</figcaption></figure>')
        elif p.get("image"):
            warn(f"project {p['id']} image '{p['image']}' not found in images/")
        if not fig and p.get("diagram") == "ldo":
            fig = ('<figure class="fig">' + LDO_SVG +
                   "<figcaption>Block diagram: 1.8 V in, 1.2 V out. With R1 = R2 the divider returns 0.6 V to match the reference.</figcaption></figure>")
        links_li = f'<li><a href="projects/{esc(p["id"])}.html">Open datasheet view</a></li>'
        if p.get("post"):
            links_li += f'<li><a href="blog/{esc(p["post"])}.html">Read the background note</a></li>'
        post = f'<ul class="links">{links_li}</ul>'
        files_html = ""
        for fl in p.get("files", []):
            files_html += f'<a class="btn small" href="{esc(file_url(fl["file"]))}">{esc(fl.get("title", "Document"))}</a>'
        if files_html:
            files_html = f'<div class="row" style="margin-top:14px">{files_html}</div>'
        gh = gallery_html(p, "")
        gal = (f'<details class="abs" style="margin-top:16px"><summary>Simulation figures ({len(p["gallery"])})</summary>{gh}</details>' if gh else "")
        right = fig or f'<div class="readouts" style="grid-template-columns:1fr">{"".join(readout(s) for s in p["specs"])}</div>'
        specs = f'<div class="readouts" style="margin-top:14px">{"".join(readout(s) for s in p["specs"])}</div>' if fig else ""
        blocks += f"""<section class="panel px" id="{p['id']}"><div class="panel-head"><span class="led {led}"></span><h2>{esc(p['code'])}</h2><span class="ph-meta">{label}</span></div>
<div class="panel-body"><div class="proj-grid"><div>
<h3 class="proj-title">{esc(p['title'])}</h3><div class="proj-tag">{esc(p['tag'])}</div>
<p>{esc(p['summary'])}</p>{chips(p.get('tools'))}{post}{files_html}</div>
<div>{right}{specs}</div></div>{gal}</div></section>"""
    body = f"""<div class="page-pad"><h1 class="page-title">Projects</h1>
<p class="lede">Designs and studies, with the numbers that define each one.</p></div>
<div class="stack">{blocks}</div>"""
    write("projects.html", "projects", "Projects | " + SITE["name"],
          "Analog IC and RF projects: a CMOS LDO, a two-stage op-amp and a bandgap reference in GPDK045, analog VLSI training and an LNA to RIS link study.", body)


def _rel(url, root):
    return url if re.match(r"^(https?:|/|#|mailto:)", url) else root + url


def page_datasheet(p):
    root = "../"
    led, label = STATUS[p["status"]]
    rows = "".join(
        f"<tr><td>{esc(s['label'])}</td><td class='num'>{esc(s['value'])}</td><td>{esc(s.get('unit', ''))}</td></tr>"
        for s in p.get("specs", []))
    table = (f'<div class="table-scroll"><table class="reg"><thead><tr><th>Parameter</th><th>Value</th><th>Unit</th></tr></thead>'
             f'<tbody>{rows}</tbody></table></div>') if rows else "<p>No specifications listed yet.</p>"
    fig = ""
    if p.get("image") and os.path.exists(os.path.join(ROOT, "images", p["image"])):
        fig = (f'<figure class="fig"><img src="{root}assets/images/{esc(p["image"])}" alt="{esc(p.get("image_alt", ""))}">'
               f'<figcaption>{esc(p.get("image_alt", ""))}</figcaption></figure>')
    elif p.get("diagram") == "ldo":
        fig = '<figure class="fig">' + LDO_SVG + "<figcaption>Block diagram: 1.8 V in, 1.2 V out. With R1 = R2 the divider returns 0.6 V to match the reference.</figcaption></figure>"
    gl = list(p.get("gallery", []))
    if not fig and gl and os.path.exists(os.path.join(ROOT, "images", "figures", gl[0]["file"])):
        g0 = gl.pop(0)
        fig = (f'<figure class="fig"><a href="{root}assets/images/figures/{esc(g0["file"])}" target="_blank" rel="noopener">'
               f'<img src="{root}assets/images/figures/{esc(g0["file"])}" alt="{esc(g0["caption"])}"></a><figcaption>{esc(g0["caption"])}</figcaption></figure>')
    gp = dict(p, gallery=gl)
    feats = [p["tag"]] + list(p.get("tools", []))
    feat_html = chips(feats)
    rel = ""
    if p.get("post"):
        rel += f'<li><a href="{root}blog/{esc(p["post"])}.html">Background note</a></li>'
    for fl in p.get("files", []):
        rel += f'<li><a href="{esc(_rel(file_url(fl["file"]), root))}">{esc(fl.get("title", "Document"))}</a></li>'
    rel += f'<li><a href="{root}projects.html#{esc(p["id"])}">Back to projects</a></li>'
    head_html = f"""<div class="page-pad"><p class="eyebrow">{esc(p['code'])} · Datasheet view</p>
<h1 class="page-title">{esc(p['title'])}</h1>
<p class="statusline"><span class="led {led}"></span>{label}</p></div>"""
    body = f"""{head_html}
<div class="stack">
{panel("Description", f"<p>{esc(p['summary'])}</p>", led=led)}
<div class="grid g-2">
  {panel("Specifications", table, meta="design targets", led="info")}
  {panel("Block diagram", fig or "<p>No diagram yet.</p>", led="info")}
</div>
{panel("Figures", gallery_html(gp, root), meta=str(len(gl)) + " plots and testbenches", led="info") if gl else ""}
{panel("Features and tools", feat_html, led="ok")}
{panel("Related", '<ul class="links">' + rel + '</ul><div class="row no-print" style="margin-top:14px"><button class="btn" id="printBtn" type="button">Print this page</button></div>', led="wip")}
</div>"""
    write(f"projects/{p['id']}.html", "projects", f"{p['code']} datasheet | {SITE['name']}",
          p["summary"][:160], body, root=root)


def page_documents():
    docs = get_docs()
    cards = ""
    for n, d in enumerate(docs, 1):
        full = os.path.join(ROOT, "files", d["path"])
        if not os.path.exists(full):
            warn(f"document files/{d['path']} not found")
            continue
        size = os.path.getsize(full)
        sz = f"{size / 1048576:.1f} MB" if size >= 102400 else f"{max(1, size // 1024)} KB"
        href = "assets/files/" + d["path"]
        title = d.get("title") or pretty(d["file"])
        meta = " · ".join(x for x in [d.get("type"), d.get("course"), d.get("year")] if x)
        meta_html = f'<div class="proj-tag">{esc(meta)}</div>' if meta else ""
        summ = f'<p>{esc(d["summary"])}</p>' if d.get("summary") else ""
        cards += f"""<section class="panel px" id="doc-{n}"><div class="panel-head"><span class="led ok"></span><h2>D-{n:02d}</h2><span class="ph-meta">PDF · {sz}</span></div>
<div class="panel-body"><h3 class="proj-title">{esc(title)}</h3>{meta_html}{summ}
<div class="row"><a class="btn primary small" href="{esc(href)}">Open PDF</a><a class="btn small" href="{esc(href)}" download>Download</a></div>
<details class="abs" style="margin-top:12px"><summary>Preview</summary><iframe class="pdf" src="{esc(href)}" title="{esc(title)}" loading="lazy"></iframe></details></div></section>"""
    if not cards:
        cards = panel("Reports", "<p>Reports and coursework will appear here.</p>", led="wip")
    body = f"""<div class="page-pad"><h1 class="page-title">Reports</h1>
<p class="lede">Coursework reports, project write-ups and other documents.</p></div>
<div class="stack">{cards}</div>"""
    write("documents.html", "documents", "Reports | " + SITE["name"], "Coursework reports and project documents.", body)


def cv_file_ok():
    fn = CONTACT.get("cv_file", "")
    return bool(fn) and os.path.exists(os.path.join(ROOT, "files", fn))


def page_cv():
    def tl(items):
        return '<ol class="tl">' + "".join(
            f"""<li><h3>{esc(e['title'])}</h3><div class="tl-meta">{esc(e['place']) if e.get('place') else ''}{' · ' if e.get('place') and e.get('period') else ''}{esc(e['period']) if e.get('period') else ''}</div>{('<p>' + esc(e['detail']) + '</p>') if e.get('detail') else ''}</li>"""
            for e in items) + "</ol>"
    def bullets(items):
        return '<ul class="cvl">' + "".join(f"<li>{esc(x)}</li>" for x in items) + "</ul>"
    edu = tl(CV["education"])
    teach = tl(CV.get("teaching", []))
    train = tl(CV.get("Training") or CV.get("training") or [])
    projs = "".join(f'<p class="cv-line"><span class="mono">{esc(p["code"])}</span><strong>{esc(p["title"])}</strong>. {esc(p["summary"])}</p>' for p in PROJS)
    th = CV.get("thesis")
    thesis = (f'<p class="cv-line"><span class="mono">THESIS</span><strong>{esc(th["title"])}</strong>. {esc(th["detail"])}</p>') if th else ""
    acad = "".join(f'<p class="cv-line"><span class="mono">ACAD</span><strong>{esc(t)}</strong>. {esc(d)}</p>' for t, d in CV.get("academic_projects", []))
    rows = "".join(f"<tr><td>{esc(t['name'])}</td><td>{esc(t['domain'])}</td><td>{esc(t['used_in'])}</td></tr>" for t in CV["tools"])
    reg = f'<div class="table-scroll"><table class="reg"><thead><tr><th>Tool</th><th>Domain</th><th>Used in</th></tr></thead><tbody>{rows}</tbody></table></div>'
    actions = '<div class="row cv-actions no-print">'
    if cv_file_ok():
        actions += f'<a class="btn primary" href="assets/files/{esc(CONTACT["cv_file"])}" download>Download PDF</a>'
        actions += f'<a class="btn" href="assets/files/{esc(CONTACT["cv_file"])}" target="_blank" rel="noopener">Print CV (PDF)</a></div>'
    else:
        warn(f"CV file files/{CONTACT.get('cv_file', 'cv.pdf')} not found; the download button is hidden")
    if not cv_file_ok():
        actions += '<button class="btn" id="printBtn" type="button">Print this page</button></div>'
    summary = f'<p>{esc(CV["summary"])}</p><p class="mono" style="font-size:13px;color:var(--muted)">{esc(PROFILE["affiliation"])} · {esc(PROFILE["location"])}</p>{actions}'
    body = f"""<div class="page-pad"><h1 class="page-title">Curriculum vitae</h1></div>
<div class="stack">
{panel("Summary", summary, led="ok")}
<div class="grid g-2">
  <div class="stack">
    {panel("Education", edu, led="info")}
    {panel("Training", train, led="info") if (CV.get("Training") or CV.get("training")) else ""}
  </div>
  <div class="stack">
    {panel("Research interests", bullets(CV.get("interests", [])), led="ok")}
    {panel("Memberships", bullets(CV.get("memberships", [])), led="info")}
  </div>
</div>
{panel("Thesis and projects", thesis + projs + acad, led="wip")}
{panel("Tool register", reg, meta="where each tool was used", led="info")}
<div class="grid g-2">
  {panel("Relevant coursework", bullets(CV.get("coursework", [])), led="info")}
  {panel("Teaching and mentoring", teach, led="ok")}
</div>
</div>"""
    write("cv.html", "cv", "CV | " + SITE["name"], "Education, projects, skills and experience of " + SITE["name"] + ".", body)


def page_writing(posts):
    items = ""
    for p in posts:
        wip = '<span class="tag wip">Draft</span>' if p.get("status") == "draft" else ""
        items += f"""<article class="rec" style="grid-template-columns:minmax(0,1fr)"><div>
<h3 class="rec-title"><a class="plain" href="{esc(p['slug'])}.html">{esc(p['title'])}</a></h3>
<div class="meta">{wip}<time datetime="{esc(p.get('date', ''))}">{esc(p.get('date', ''))}</time><span>{esc(p.get('tag', ''))}</span></div>
<p>{esc(p.get('summary', ''))}</p></div></article>"""
    news = '<ul class="log">' + "".join(
        f"<li><time>{esc(n['date'])}</time><span>{esc(n['text'])}</span></li>" for n in D["news"]) + "</ul>"
    body = f"""<div class="page-pad"><h1 class="page-title">Writing</h1>
<p class="lede">Notes on analog design and mmWave systems, plus research news.</p></div>
<div class="stack">
<section class="panel px"><div class="panel-head"><span class="led wip"></span><h2>Notes</h2></div><div>{items}</div></section>
{panel("News", news, led="info")}
</div>"""
    write("blog/index.html", "writing", "Writing | " + SITE["name"],
          "Notes on analog design and mmWave systems.", body, root="../")
    for p in posts:
        wip = '<span class="tag wip">Draft</span>' if p.get("status") == "draft" else ""
        pb = f"""<article class="post">
<p class="back"><a href="index.html">← All writing</a></p>
<div class="page-pad"><p class="eyebrow">{esc(p.get('tag', ''))}</p><h1 class="page-title">{esc(p['title'])}</h1>
<div class="meta">{wip}<time datetime="{esc(p.get('date', ''))}">{esc(p.get('date', ''))}</time><span>{esc(SITE['name'])}</span></div></div>
<div class="prose">{p['html']}</div>{WIDGET_POSTS.get(p['slug'], '')}</article>"""
        write(f"blog/{p['slug']}.html", "writing", p["title"] + " | " + SITE["name"],
              p.get("summary", ""), pb, root="../")


def page_contact():
    c = CONTACT
    email = c["email"]
    if "example.com" in email:
        warn("contact.email is still the placeholder")
    todo = '<span class="todo">replace in content/site.json</span>' if "example.com" in email else ""
    topics = c.get("topics") or ["PhD or research enquiry", "Collaboration", "Question about a paper", "Something else"]
    opts = "".join(f"<option>{esc(t)}</option>" for t in topics)
    tx = f"""<div class="txbox" aria-hidden="true"><span class="ring"></span><span class="ring r2"></span><span class="ring r3"></span><div class="txicon">{icon("antenna")}</div></div>"""
    openbody = f"""<div class="open-grid">
  <div>
    <p class="eyebrow">Open channel</p>
    <a class="mailbig" id="mail" href="mailto:{esc(email)}">{esc(email)}</a>{todo}
    <p class="statusline"><span class="led ok"></span>Reading messages from Dhaka, UTC+6</p>
    <div class="row no-print"><button class="btn small copy-btn" type="button" data-src="mail">Copy address</button></div>
  </div>
  {tx}
</div>"""
    form = f"""<form class="form" id="composeForm" data-to="{esc(email)}">
  <label for="cTopic">Topic<select id="cTopic">{opts}</select></label>
  <label for="cName">Your name<input id="cName" type="text" autocomplete="name"></label>
  <label for="cReply">Your email<input id="cReply" type="email" autocomplete="email"></label>
  <label for="cMsg">Message<textarea id="cMsg" rows="6" required></textarea></label>
  <div class="row"><button class="btn primary" type="submit">Transmit</button></div>
  <p class="fine">This opens your email app with the message filled in. Nothing is stored on this site.</p>
</form>"""
    tiles = ""
    items = [("Email", email, f"mailto:{email}", "mail")]
    for key, label in (("scholar", "Google Scholar"), ("orcid", "ORCID"), ("github", "GitHub"), ("linkedin", "LinkedIn")):
        if c.get(key):
            items.append((label, c[key].replace("https://", "").rstrip("/"), c[key], "link"))
    if cv_file_ok():
        items.append(("CV", "Download PDF", f"assets/files/{c['cv_file']}", "doc"))
    for lab, val, href, ic in items:
        tiles += f'<a class="tile" href="{esc(href)}"><span class="ti">{icon(ic)}</span><span><b>{esc(lab)}</b><span>{esc(val)}</span></span></a>'
    channels = f'<div class="tiles-c">{tiles}</div>'
    where = f"""<dl class="contact">
<dt>Affiliation</dt><dd>{esc(PROFILE['affiliation'])}</dd>
<dt>Location</dt><dd>{esc(PROFILE['location'])}</dd>
<dt>Supervisor</dt><dd>{esc(PROFILE['supervisor'])}</dd></dl>"""
    discuss = chips([a["title"] for a in AREAS])
    body = f"""<div class="page-pad"><h1 class="page-title">Contact</h1>
<p class="lede">For research questions, collaboration and PhD enquiries.</p></div>
<div class="stack">
{panel("Channel", openbody, meta="status: open", led="ok")}
<div class="grid g-2">
  {panel("Compose", form, meta="email", led="info")}
  <div class="stack">
    {panel("Other channels", channels, led="wip")}
    {panel("Happy to discuss", discuss, led="ok")}
    {panel("Where", where, led="info")}
  </div>
</div>
</div>"""
    write("contact.html", "contact", "Contact | " + SITE["name"], "Email, profile links and a message form.", body)


def page_404():
    body = """<div class="page-pad"><h1 class="page-title">404</h1><p class="lede">No such page. Try the <a href="/index.html">home page</a>.</p></div>"""
    write("404.html", "", "Page not found | " + SITE["name"], "Page not found.", body)


# ---------------------------------------------------------------- run
def copy_dir(src, dst):
    if os.path.isdir(src) and os.listdir(src):
        shutil.copytree(src, dst, dirs_exist_ok=True)


def optimise_images(src, dst):
    """Copy images, shrinking large photos when Pillow is installed."""
    try:
        from PIL import Image, ImageOps
    except Exception:
        warn("Pillow not installed: photos are copied at full size. Add 'pip install pillow' to the deploy workflow to shrink them.")
        copy_dir(src, dst)
        return
    saved = [0, 0]
    for folder, _dirs, names in os.walk(src):
        rel = os.path.relpath(folder, src)
        out = os.path.join(dst, rel) if rel != "." else dst
        os.makedirs(out, exist_ok=True)
        for fn in names:
            s, d = os.path.join(folder, fn), os.path.join(out, fn)
            ext = os.path.splitext(fn)[1].lower()
            if ext not in (".jpg", ".jpeg", ".png", ".webp"):
                shutil.copy2(s, d)
                continue
            limit = 1600 if ("slides" in rel.split(os.sep) or "figures" in rel.split(os.sep)) else 1000
            try:
                im = Image.open(s)
                im = ImageOps.exif_transpose(im)
                big = max(im.size) > limit
                if not big and os.path.getsize(s) < 300000:
                    shutil.copy2(s, d)
                    continue
                if big:
                    im.thumbnail((limit, limit), Image.LANCZOS)
                if ext in (".jpg", ".jpeg"):
                    im.convert("RGB").save(d, "JPEG", quality=82, optimize=True, progressive=True)
                elif ext == ".png":
                    im.save(d, "PNG", optimize=True)
                else:
                    im.save(d, "WEBP", quality=82)
                a, c = os.path.getsize(s), os.path.getsize(d)
                if c >= a:
                    shutil.copy2(s, d)
                    c = a
                saved[0] += a
                saved[1] += c
            except Exception as exc:
                warn(f"could not shrink {fn}: {exc}")
                shutil.copy2(s, d)
    if saved[0]:
        print(f"  images: {saved[0] / 1048576:.1f} MB -> {saved[1] / 1048576:.1f} MB")


def main():
    if os.path.exists(OUT):
        shutil.rmtree(OUT)
    os.makedirs(os.path.join(OUT, "assets"))
    copy_dir(os.path.join(ROOT, "static"), os.path.join(OUT, "assets"))
    optimise_images(os.path.join(ROOT, "images"), os.path.join(OUT, "assets", "images"))
    copy_dir(os.path.join(ROOT, "files"), os.path.join(OUT, "assets", "files"))
    rows = "".join(
        f'<rect x="{x}" y="{y}" width="1" height="1" fill="{SPRITE_STATIC[ch]}"/>'
        for y, r in enumerate(SPRITE) for x, ch in enumerate(r) if ch in SPRITE_STATIC)
    with open(os.path.join(OUT, "assets", "favicon.svg"), "w", encoding="utf-8") as fh:
        fh.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">{rows}</svg>')
    open(os.path.join(OUT, ".nojekyll"), "w").close()
    posts = load_posts()
    page_home(posts)
    page_research()
    page_about()
    page_publications()
    page_projects()
    for _p in PROJS:
        page_datasheet(_p)
    page_documents()
    page_cv()
    page_writing(posts)
    page_contact()
    page_404()
    print(f"Built {len(os.listdir(OUT))} items into docs/")
    for w in WARN:
        print("  note:", w)


if __name__ == "__main__":
    main()
