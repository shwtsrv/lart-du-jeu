# Rendering performance

The exhibition uses the display cadence exposed by the browser. A frame has
16.67 ms at 60 Hz, 8.33 ms at 120 Hz, 4.17 ms at 240 Hz, and 2.78 ms at 360 Hz.
The scheduler and animations add no refresh-rate ceiling.

## Frame scheduling and motion

- `render-performance.js` dispatches one main-thread `requestAnimationFrame`.
  It batches invalidated geometry and input measurements before visual writes.
  A callback that reschedules itself runs on the next native tick. Geometry is
  refreshed on resize, font settling, relevant scroll, and ScrollTrigger refresh.
- The local GSAP ticker uses a monotonic clock and an uncapped native dispatch
  mode. Lenis advances before GSAP renders and synchronizes ScrollTrigger on
  scroll. ScrollTrigger skips the redundant native notification for a position
  already handled by Lenis. Its scroll-end synchronization remains active.
  The bundled integration changes are listed in `dist/assets/THIRD-PARTY-LICENSES.txt`.
- `frame-clock.js` measures elapsed seconds, starts at zero after a reset, and
  bounds a stalled frame to 50 ms. Damping uses `-expm1(-rate * dt)`. The scroll
  follower and the CD-ROM spin integrate exponential decay over the elapsed
  interval. Cursor mist emits by distance along the pointer path. CSS and GSAP
  transitions use time-based easing.
- Arcade simulations retain their fixed 120 Hz steps. The cabinet renderers
  interpolate that state and draw at native cadence. Pending input and frame
  callbacks are cleared on pause and lifecycle transitions.

## Graphics and lifecycle

- The hero uses a worker-owned OffscreenCanvas and native worker frames. The
  page coalesces pointer updates through one recyclable transferable buffer.
  Versioned paint receipts cover resize and palette updates. The same renderer
  on the main thread provides the fallback when the worker cannot start.
- The CD-ROM draws from a pre-rendered glyph atlas at native cadence. Its discrete
  RPM readout updates independently. The colophon eye evaluates its pose each
  tick and avoids repainting identical glyphs.
- The hero, archive, Signature, chronicle plot, gallery planes and colophon use
  viewport visibility to suspend graphics. Hidden pages, dialogs and active
  arcade overlays suspend background effects. Reduced motion uses still or
  directly controlled states. The SVG chronicle remains accessible and provides
  the chart fallback when WebGL is unavailable or loses context.
- Gallery images decode asynchronously. Hover-only WebGL planes bound texture
  dimensions, omit unused mipmaps, and dispose textures, materials, geometry and
  contexts when they leave view or become ineligible. The cursor uses local
  transforms and styling.
- The ambient renderer reduces its drawing-buffer resolution only after sustained
  missed refresh slots. It estimates cadence from observed intervals, including
  rates above 240 Hz, and recovers after sustained headroom. This does not skip
  animation ticks. Other renderers use bounded canvases and dirty regions.
- The header toggle updates the page palette and notifies the artwork on
  demand. The contour shader paints premultiplied strokes behind the content
  and blends each travelling crest into burgundy. CSS animates the contour
  color when WebGL is unavailable.

## Verification

Run `node scripts/check.mjs` and `node --test 'scripts/*.test.mjs'`, or use
`npm run check`. Tests exercise the real GSAP ticker and frame dispatcher through
480 Hz and verify worker cadence, arcade timing, lifecycle, fallback and cleanup.

Run `node scripts/serve.mjs` for browser checks. Verify the hero canvas
`data-renderer`, artwork and arcade controls in light and dark mode and with reduced
motion. Use the browser Performance panel to sample animation-frame scripting,
layout, paint and GPU work during wheel scrolling, dragging, hovering, dialog
transitions and gameplay. Compare these measurements with the display interval.
A headless trace measures browser work under emulation. Verify delivered frame
cadence and GPU headroom separately on high-refresh hardware.
