#!/usr/bin/env python3
"""Rewrites the doc pages' images and videos to the uniform layout.

    python3 markup.py fr/doc/tutorials/compte.md en/doc/tutorials/compte.md …

- An image with an encoded screenshot (sizes.json) points to Name.webp (FR) or Name_en.webp (EN),
  falling back to Name.webp when there's no English variant (shots with no text).
- Class "shot" (text width) for full-viewport shots, "shot-small" (centered, natural size) for
  crops narrower than the text column. width/height give the natural CSS size, so the layout doesn't jump.
- Other images keep their file: "shot" when at least as wide as the column, else "shot-small" at
  the smaller of their file width and old width attribute (never upscaled).
- Two or more images on one line become a centered <p class="shot-pair">.
- Video iframes go in a responsive 16:9 .media block, which is full bleed.
- alt texts: from alts.json when the image has one, else the existing alt.
Idempotent.
"""
import json, re, sys, os, struct

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
IMG = os.path.join(ROOT, "assets/img/doc")
sizes = json.load(open(os.path.join(os.path.dirname(__file__), "sizes.json")))
alts_file = os.path.join(os.path.dirname(__file__), "alts.json")
alts = json.load(open(alts_file)) if os.path.exists(alts_file) else {}
SMALL_BELOW = 600   # old images: their old width attribute
CROP_BELOW = 900    # new shots: narrower than the ~904 px text column


def file_size(path):
    """(width, height) of an image file, through Pillow"""
    from PIL import Image
    with Image.open(path) as im:
        return im.size


def attr(tag, name):
    m = re.search(r'\b%s\s*=\s*"([^"]*)"' % name, tag)
    return m.group(1) if m else None


def render(src, alt, w, h, small):
    cls = "shot-small" if small else "shot"
    return f'<img class="{cls}" src="{src}" alt="{alt}" width="{w}" height="{h}" loading="lazy" />'


def convert_img(tag, lang):
    src = attr(tag, "src")
    if not src or not src.startswith("/assets/img/doc/"):
        return tag
    base = os.path.splitext(os.path.basename(src))[0]
    name = re.sub(r"_en$", "", base)
    alt = attr(tag, "alt") or ""
    key = name if lang == "fr" else name + "_en"
    if name in sizes or key in sizes:
        if lang == "en" and key in sizes:
            entry, file = sizes[key], key
        else:
            entry, file = sizes.get(name) or sizes[key], name if name in sizes else key
        w, h = entry["css"]
        src = f"/assets/img/doc/{file}.webp"
        small = w < CROP_BELOW
    else:
        path = os.path.join(ROOT, src.lstrip("/"))
        fw, fh = file_size(path)
        old = attr(tag, "width") or ""
        # never upscale: files narrower than the column are shown at most at their own size
        small = fw < CROP_BELOW
        w = fw
        if small and old.isdigit():
            w = min(int(old), fw)
        h = round(fh * w / fw)
    alt = alts.get(lang, {}).get(name, alt)
    return render(src, alt.replace('"', "&quot;"), w, h, small)


IMG_RE = re.compile(r"<img\b[^>]*>")
IFRAME_RE = re.compile(r"(?<!ratio-16x9\">)\n?<iframe\b([^>]*)>\s*</iframe>")


def convert(text, lang):
    out = []
    lines = text.split("\n")
    in_code = False
    for line in lines:
        if line.lstrip().startswith("```"):
            in_code = not in_code
        if in_code or "<img" not in line:
            out.append(line)
            continue
        # images inside a <figure>, a link or inline with text are left alone (icons, figures)
        stripped = line.strip()
        imgs = IMG_RE.findall(stripped)
        rest = IMG_RE.sub("", stripped).strip()
        if rest and not re.fullmatch(r'<p class="shot-pair">\s*</p>', rest):
            out.append(line)
            continue
        new = [convert_img(t, lang) for t in imgs]
        if len(new) > 1:
            out.append('<p class="shot-pair">' + " ".join(new) + "</p>")
        else:
            out.append(new[0])
    text = "\n".join(out)

    def wrap(m):
        attrs = m.group(1)
        src = attr("<x " + attrs + ">", "src") or ""
        title = attr("<x " + attrs + ">", "title") or attr("<x " + attrs + ">", "name") or ""
        allow = attr("<x " + attrs + ">", "allow")
        extra = f' allow="{allow}"' if allow else ""
        fs = " allowfullscreen" if "allowfullscreen" in attrs else ""
        return f'\n<div class="media ratio ratio-16x9"><iframe src="{src}" title="{title}"{extra}{fs} loading="lazy"></iframe></div>'
    # only top-level iframes (a line of their own), not the ones in an example code block
    parts = re.split(r"(```.*?```)", text, flags=re.S)
    for i in range(0, len(parts), 2):
        parts[i] = re.sub(r'(?m)^[ \t]*<iframe\b([^>]*)>\s*</iframe>[ \t]*$', lambda m: wrap(m).lstrip("\n"), parts[i])
    return "".join(parts)


if __name__ == "__main__":
    for p in sys.argv[1:]:
        lang = "en" if "/en/" in "/" + p else "fr"
        s = open(p).read()
        n = convert(s, lang)
        if n != s:
            open(p, "w").write(n)
            print("updated", p)
