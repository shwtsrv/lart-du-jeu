# Exhibition design and interaction

## Shared visual system

[theme.css](dist/theme.css) defines Soft Linen `#F2ECE1`, Midnight Black
`#1C1C1C` and Burgundy `#800020`. The masthead toggle selects Linen or
Midnight for the exhibition. [theme.js](dist/theme.js) restores the selection
before the first paint and updates the browser chrome. The type specimen uses
Linen. Filled active controls use Burgundy with Linen text.
Arcade cabinets and artwork use their original palettes. ASCII illustrations
select their artwork colors for the current backdrop. See
[Typography](TYPOGRAPHY.md) for the four font families.

## Rooms and controls

- The entrance combines the ASCII landscape, chapter index and arcade shortcuts.
  The animated sequence has a 2.1-second count followed by the curtain. The enter
  button, Escape and the skip link can release it early. Reduced motion skips the
  animated sequence. The background controls stay inert during the introduction.
- Desktop era links and the mobile menu navigate the same chapter anchors. The
  fixed header reports exhibition progress. Language switches the visible content
  and control labels in place while preserving the current reading position.
- The Origins and Pioneers panels pair their records with ASCII studies. The
  studio chronicle advances by year and sizes its graph and story to the viewport.
  Year buttons, arrow keys and previous/next controls work independently of scroll.
- The Auteurs gallery pins on suitable desktop layouts and uses a horizontally
  scrollable track on narrow or reduced-motion layouts. Its dots and arrows
  navigate the same cards. The CD-ROM study links three track controls to the
  corresponding archive records.
- The Signature installation uses four Canvas 2D ASCII compositions. Chapter
  controls drive the same stories and artwork as the scroll-linked progression.
  Recent games appear in the Renaissance ledger with artifact dialogs.
- The colophon provides return links, historical sources and screenshot credits.
  The arcade launcher links directly to each cabinet. See
  [Playable archive](dist/games/README.md) for keyboard, touch and fullscreen behavior.

## Interaction review

Serve the site over HTTP with `node scripts/serve.mjs`. Check desktop and narrow
phone layouts, keyboard focus order, intro skip, chapter navigation, gallery dots
and arrows, the chart and Signature, and both dialogs. Test saved language, scrolling and deep links in both directions, and the system
reduced-motion setting.
On phone layouts verify that each cabinet stays usable with touch and returns to
the same room after fullscreen. See [Rendering performance](PERFORMANCE.md) for
renderer and fallback verification.

## Motion and pointer polish

The curtain, headline wipes and menu arrivals share the exhibition easing
curves. Headlines retain their text layout while masks reveal each line, with
extra room for Instrument Serif italics. Chronicle and Signature story titles
use a modest width adjustment on the bundled variable Archivo face. The pinned
gallery and Signature settle more quickly during scroll, and the Signature
entrance reveals the lower edge of the artwork as it approaches its pin.

On fine pointers, primary controls and header links follow a bounded magnetic
pull. Exhibition cards retain the local specular highlight. The Renaissance
ledger lowers the opacity of surrounding rows during hover or keyboard focus.
The dialog keeps a stable reading surface through its morph and restores focus
to the activating control on close.
