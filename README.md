# newsfixd.com

Vercel builds this repo on every push to `main` with `node site/build.mjs` and serves `dist`.

To publish a story, add an article file to a section folder (`global`, `politics`, `science`, `tech`, `business`, `markets`) and push. The build applies the design and adds the story to the front page, its section, the feed and the sitemap. Editing `index.html` or a section `index.html` by hand has no effect.

Files with `persona` or `tax` in the name are treated as unchecked archive pieces: they stay online with a notice, but are kept off the front page and out of search engines.
