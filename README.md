# Shaikat portfolio

A static website built from one content file. You edit text and drop in images. A small script turns them into the finished pages.

## Folders

```
content/site.json     All the text: profile, research, papers, projects, CV, news
content/posts/        One Markdown file per blog post
images/               Your photos and figures (profile photo, project images, blog images)
files/                Downloads, for example cv.pdf
static/               Design (style.css) and behaviour (site.js)
build.py              Builds the site
docs/                 The finished website (generated, do not edit by hand)
```

## Preview on your computer

```
python3 build.py
cd docs
python3 -m http.server 8000
```

Open http://localhost:8000. Run `python3 build.py` again after every change.

## Edit content

Open `content/site.json` in any text editor.

- **Contact details:** the `contact` block. Empty links are hidden.
- **Profile photo:** copy the photo into `images/` and set `"photo": "me.jpg"` in `profile`. With no photo the pixel-art chip mascot shows.
- **Add a paper:** copy one entry in `publications`, give it a new `id` and `code`. Set `status` to `accepted`, `published`, `submitted` or `in_prep`. Add `authors`, and `links` for the PDF, DOI and code. The BibTeX entry is generated from these fields.
- **Add a project:** copy one entry in `projects`. Put a figure in `images/` and set `"image": "figure.png"` and `"image_alt"`. The `specs` list becomes the instrument readouts.
- **Research areas, news, CV, tools:** the `research_areas`, `news` and `cv` blocks work the same way.
- **CV download:** copy your PDF to `files/cv.pdf`.

JSON rules: keep the quotes and commas, and put a comma between entries but not after the last one.

## Write a blog post

1. Copy `content/posts/load-regulation-pmos-ldo.md` to a new file, for example `content/posts/my-post.md`.
2. Edit the lines between the `---` markers: `title`, `date` (YYYY-MM-DD), `tag`, `status` (`draft` or `published`), `summary`.
3. Write below them. Supported: `## headings`, **bold**, *italic*, `code`, `[links](https://...)`, lists with `-`, quotes with `>`, fenced code blocks, and images with `![description](figure.png)` where the file is in `images/`.

## Publish

### Option A: GitHub Pages, edit in the browser (recommended)

1. Create a GitHub repository and upload this whole folder, including the hidden `.github` folder.
2. Repository Settings, Pages, Source: **GitHub Actions**.
3. From then on, edit `content/site.json`, add posts, or upload images straight on github.com. Each save rebuilds and publishes the site in about a minute. This works from a phone too.

Name the repository `<username>.github.io` to get `https://<username>.github.io`.

### Option B: Netlify or Cloudflare Pages

Run `python3 build.py`, then upload the `docs` folder (Netlify: drag it onto app.netlify.com/drop).

### Custom domain

Add it in the Pages or Netlify settings. Nothing in the site depends on the address.

## Immersive ambient background

The site includes a lightweight canvas background with drifting signal nodes, faint network links, a low-amplitude waveform, and a slow scan sweep. It is decorative only, does not track pointer movement, pauses when the tab is hidden, and respects `prefers-reduced-motion`. The canvas is shared across pages through the common site shell.

## Version 4 — animated research-scene background

The site background now renders four continuously animated technical scenes: an antenna array with expanding radiation wavefronts, a wireless multipath/NLOS link, a free-space optical laser link, and an analog op-amp feedback circuit with an output waveform. A small spectrum trace and slow scan beam complete the instrument aesthetic. The scene is drawn on the fixed background canvas, stays behind page content, adapts to light/dark themes and mobile layouts, pauses when the tab is hidden, and becomes a static illustration when reduced motion is enabled.
