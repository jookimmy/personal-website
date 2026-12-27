# Personal site

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # writes the finished site to dist/
```

**Write a post:** add a Markdown file to `src/content/writing/`. The file name becomes the URL.

```md
---
title: My first post
date: 2026-12-26
draft: true   # optional: visible in dev, left out of the build
---
```

**Add a tab:** add a Markdown file to `src/pages/`, and it appears in the menu. Copy `about.md`; `order` sets its position.

**Change your name, intro or social links:** `src/site.js`. The links in the About text are in `src/pages/about.md`.

**Change the scene:** `src/scene/desert.js` for the desert (day and night colors are in `LOOKS`), `src/scene/meteor.js` for what happens when you click the name, `src/scene/pixels.js` for the characters. Day runs from 6am to 6pm on the visitor's clock, set in `src/layouts/Base.astro`.

**Spell check:** every PR is checked for common misspellings by [typos](https://github.com/crate-ci/typos). If it flags a word you meant, allow it in a `_typos.toml` file at the top of the repo:

```toml
[default.extend-words]
yourword = "yourword"
```
