# Fieldnote web app

Vite + React 19 + TypeScript + Tailwind v4 front end for Fieldnote.
Routing uses `HashRouter` (GitHub Pages can't serve client-side routes):
`#/` landing, `#/atlas`, `#/atlas/papers`, `#/atlas/opportunities`,
`#/atlas/archives`, `#/atlas/prompt`.

```sh
npm --prefix web ci          # install exact locked deps
npm --prefix web run dev     # dev server on http://localhost:5173
npm --prefix web run typecheck
npm --prefix web run build   # -> web/dist (bundles under web/dist/app/)
```

## Data

The JSON in `../data/` is fetched at runtime (`src/lib/data.ts`), never bundled.
In dev, a small middleware in `vite.config.ts` serves the repo's real `data/`
(and the legacy `assets/` folder, for `favicon.svg` / `styles.css`) from disk.
In production, `scripts/build_site.py` copies `data/` next to the built app.
