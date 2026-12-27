# Personal site

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # writes the finished site to dist/
```

**Write a post:** add a Markdown file to `src/content/writing/`. The file name becomes the URL.

```md
---
title: You are not unique
date: 2026-12-26
draft: true   # optional: visible in dev, left out of the build
---
```

**Add a tab:** add a Markdown file to `src/pages/`, and it appears in the menu. Copy `about.md`; `order` sets its position.

**Change your name or intro:** `src/site.js`

**Change the scene:** `src/scene/night.js` for the hill, `src/scene/pixels.js` for the characters.
