# Licensing

This repository mixes materials under different licenses. Apply the license
for each material separately: article text and the photos that accompany it
have separate reuse terms.

## Source code — MIT

The site's own source code (TypeScript, JavaScript, TSX, CSS, scripts and
configuration) is released under the MIT License in [`LICENSE`](./LICENSE),
Copyright (c) 2026 NEHS Photography Club.
Third-party fonts and libraries retain their own licenses.

## Photos and graphics

Club photographs, including article covers and inline photos taken by the
club, the club logo and other club-made graphics are © NEHS Photography Club,
**all rights reserved**. [Contact the club](https://nehsnepc.com/contact) for
permission to reuse them.

Third-party photos follow their source licenses. The credited photos on the
About page are used under the [Unsplash License](https://unsplash.com/license).
See the [licensing page](https://nehsnepc.com/licensing) for photographer
credits and photo-page links, maintained in
[`lib/unsplash-credits.js`](./lib/unsplash-credits.js).

Original sources live under versioned `assets/sources/` and
`assets/satellites/` directories. Generated derivatives under `public/images/generated/` inherit the
license of their source image.

## Article images

Versioned club originals under `assets/articles/<slug>/` are © NEHS
Photography Club, all rights reserved. Neither covers nor inline images
are included in the article text's Creative Commons license:

- `cover.<ext>` files are per-article cover originals (the Keystatic cover
  field forces the `<fieldKey>.<ext>` name by design).
- `<uuid>-<basename><ext>` files are Figure originals (uuid-collision-safe
  editor naming; see `lib/keystatic/image-naming.ts`).

History: the original article-image migration copied the club's
`assets/sources/hero-1.jpg` and `assets/sources/contact-bg.jpg` byte for byte
into cover and Figure sources, respectively. The migration did not change
their licensing. This describes the migration, not the current image inventory.

Generated article derivatives under `public/images/generated/articles/` plus
the manifest `public/images/generated/articles.manifest.json` are unlicensed
build artifacts, not separately licensed works: they are gitignored, regenerated
by build preparation (`pnpm images:articles`) and the dev watcher from the tracked
sources above, and must never be copied out as standalone assets. Treat them
like compiled output — the sources are the owned originals.

## Article text — CC BY-SA 4.0

The text of all articles in `content/articles/*.mdx`, including club news, is
released under [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/).
You may share and adapt it, including commercially, if you credit the author
and source, link to the license, and indicate changes. If you distribute an
adaptation, release it under the same license. See the
[license summary](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hant)
and [legal code](https://creativecommons.org/licenses/by-sa/4.0/legalcode.zh-hant).
