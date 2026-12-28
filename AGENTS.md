# Repository guidelines

L’Art du Jeu is a bilingual exhibition about the history of video games in France. The
site uses static HTML, CSS and browser JavaScript, with Canvas 2D, SVG, WebGL and
optional Web Audio. Edit the source in `dist/`, which is also the HTTP document root.
There is no build step or package dependency.

## Local preview and checks

Run these commands from the repository root with Node.js on PATH. The checks were
verified with Node.js 24.22.1. The preview and
validator also resolve their paths relative to their script files.

```powershell
node scripts/serve.mjs
node scripts/check.mjs
node --test 'scripts/*.test.mjs'
```

Open [the exhibition](http://127.0.0.1:4173/) or [the type specimen](http://127.0.0.1:4173/typography.html).
Use HTTP for the hero worker and image credits. Stop the Node preview with Ctrl+C.
With npm, `npm run dev` starts the same server, `npm test` runs the Node tests, and
`npm run check` validates both pages, syntax-checks repository JavaScript, and runs
the full test suite. The VS Code Live Server configuration uses the same document
root and port. Run one preview server at a time.

## Source layout

- `dist/index.html` contains the exhibition, chapter anchors, dialogs and four arcade
  cabinets. `dist/typography.html` is a standalone specimen.
- `exhibition-runtime.js` owns scrolling, the entrance, ambient effects, gallery and dialogs.
  `exhibition-ui.js` connects language, arcade fullscreen, the launcher, the CD-ROM
  reader, gallery controls and footer interactions. `exhibition-content.js` supplies
  archive entries and translations.
- `exhibition-base.css` contains base layout. `theme.css` defines the three pigments and
  local room tokens. `theme.js` applies the saved theme and switches the page
  palette and browser chrome. `typography.css` defines shared font roles.
  `exhibition.css` applies the final shared layout, color and component rules.
- `frame-clock.js` and `render-performance.js` provide the shared clocks, frame
  queues, measured geometry and ambient rendering budget. Keep feature scripts
  after their providers. The deferred frame clock and scheduler load before the
  vendor libraries that use them.
- `hero-ascii.js` owns hero input and lifecycle. The classic worker imports
  `frame-clock.js` and `hero-ascii-renderer.js`; the page uses the same renderer
  for its Canvas 2D fallback. `chronicle.js` and `chronicle-plot.js` pair the studio
  timeline with SVG and WebGL. The ASCII signature and archive share drawing helpers.
- `dist/games/` contains Casse-Briques 1984, Bubble Ghost, Odyssée Ubisoft,
  Éclipse Néon and their shared sound engine. Retain the published `#vera-cruz-game` and `#quiz-arcade-game` anchors and their compatibility
  globals. See [Playable archive](dist/games/README.md) for gameplay and lifecycle.
- `dist/assets/` contains the emblem, credited screenshots, local fonts and the
  vendored GSAP and ScrollTrigger 3.12.5, Lenis 1.0.42, Three.js r158 and SplitType
  0.3.4. Both pages load `assets/exhibition-fonts.css`.
- `scripts/` contains the preview server, validator and ten Node test suites.
  Tests use `node:test`, `node:assert/strict` and `node:vm` fixtures.
  Name test files `scripts/<feature>.test.mjs` for automatic discovery.

## Working conventions

Use strict-mode IIFEs and shared `window` interfaces for browser code. Use ES modules
for Node scripts. Match nearby formatting, preserve LF endings and keep markup IDs,
ARIA references, data attributes and script order synchronized with their callers.
When adding screenshots, record the local filename and attribution in
`dist/assets/image-credits.json`. Keep vendor and font notices in
`dist/assets/THIRD-PARTY-LICENSES.txt` and `dist/assets/fonts/`.

The site persists language and the runner record in `localStorage` under
`lart-lang` and `lart-french-touch-runner-best`. Motion follows the
system preference. User interaction enables audio for the current page session.

Run the complete check before submitting. Review visual and interaction changes
in a browser at desktop and phone sizes, across both room surfaces, with the system motion
preference and keyboard controls. Verify that animation loops and game input
suspend under the lifecycle conditions they support. Use focused, imperative
commit subjects and include validation and visual evidence in relevant PRs.
