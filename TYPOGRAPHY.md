# Exhibition typography

The exhibition and [type specimen](http://127.0.0.1:4173/typography.html) both
load `dist/assets/exhibition-fonts.css` and `dist/typography.css`. Keep the WOFF2 files
under `dist/assets/fonts/`; license and source information is in
`dist/assets/THIRD-PARTY-LICENSES.txt`.

| Role | CSS token | Local face |
| --- | --- | --- |
| Display, headings and large numerals | `--font-display` | Archivo variable, weight 100–900 and width 62–125%, with Latin and Latin Extended subsets |
| Editorial leads and italic headings | `--font-editorial` | Instrument Serif regular and italic, weight 400 |
| Reading, navigation and buttons | `--font-text` | Geist variable roman, weight 100–900 |
| Labels, telemetry and ASCII | `--font-mono` | IBM Plex Mono regular and medium, weights 400 and 500 |

The root aliases `--serif`, `--sans` and `--mono` keep component styles connected
to these roles. Both pages preload the Archivo Latin, Instrument Serif italic,
Geist roman and IBM Plex Mono medium files. All faces declare `font-display:swap`.
The alternate Archivo subset covers characters such as uppercase Ÿ. The text and
editorial stacks provide fallbacks when a face lacks a glyph.

`typography.css` supplies the fluid heading and body scales, compact pinned-room
overrides, and tabular figures for counters. `exhibition.css` follows it on the
main page and applies component-specific sizing and spacing. Large titles combine
Archivo with true Instrument Serif italic. Body copy scales from 1rem to 1.125rem,
and `.type-measure` caps line length at 68ch. The specimen shows editorial and
reading samples, French glyphs, metrics and controls.

`exhibition-runtime.js` bounds the initial font wait and refreshes editorial measurements when
fonts settle late. Canvas modules that sample fonts maintain their own refresh
paths. Use the HTTP preview to review the specimen and the exhibition at wide and
narrow widths. The repository validator follows the CSS font URLs on both pages.
