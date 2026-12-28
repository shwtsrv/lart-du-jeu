# L’Art du Jeu

**A bilingual (English / French) online exhibition about the history of video games in France**, made for a college French class. It runs from the first home-computer studios of the 1980s to *Clair Obscur: Expedition 33*, with four small arcade games to play along the way.

## Features

- **Chapters:** Prologue, Pioneers, Auteurs, Worlds and Renaissance, followed by a colophon with sources and credits
- **English / French switch** that translates the page in place and remembers your choice
- **Light and dark themes**
- **Interactive exhibits:** ASCII artwork, a studio timeline, a CD-ROM reader, a gallery and an archive of games and studios
- **Four original browser games** inspired by French game history
- Layouts for desktop and phone, keyboard controls and support for the system reduced-motion setting

| Game | Tribute to |
| --- | --- |
| Casse-Briques 1984 | The Oric-1, Thomson MO5 and Amstrad CPC era |
| Bubble Ghost | ERE Informatique’s 1987 game |
| Odyssée Ubisoft | Rayman to Assassin’s Creed |
| Éclipse Néon | Furi, Dead Cells, Sifu and Clair Obscur |

Controls and rules are in the [games guide](dist/games/README.md).

## Run it locally

You need [Node.js](https://nodejs.org/) 24 or newer. There is nothing to install and no build step.

```sh
npm run dev
```

Then open <http://127.0.0.1:4173/>. Use the server rather than opening `index.html` directly, because browsers block some features on `file://` pages.

To validate the pages and run all the tests:

```sh
npm run check
```

## Project structure

```text
dist/                 The website itself: edit and publish this folder
  index.html          The exhibition
  typography.html     Type specimen page
  *.css, *.js         Styles and scripts
  assets/             Images, fonts, credits and third-party libraries
  games/              The four arcade games and their sound engine
scripts/              Preview server, validator and tests
```

`dist/` holds the hand-written source, not generated output, so it must stay in the repository.

More detail: [design and interaction](EXHIBITION-DESIGN.md), [typography](TYPOGRAPHY.md), [performance](PERFORMANCE.md) and [contributor guidelines](AGENTS.md).

## Publish it

Any static host works. On services such as Cloudflare Pages or Netlify, leave the build command empty and set the output (publish) directory to `dist`. GitHub Pages cannot publish a folder named `dist` directly from a branch, so it needs a GitHub Actions workflow that uploads `dist`.

## Built with

HTML, CSS and JavaScript, using Canvas 2D, SVG, WebGL and Web Audio. Bundled libraries: GSAP with ScrollTrigger, Lenis, Three.js and SplitType.

## Team

| Name | Role |
| --- | --- |
| Shashwat | Lead Developer & UI/UX Designer |
| Kanvit | Content Ops & Game Concept Lead |
| Saathwik | Media & QA Lead |
| Dhanmanth | Research & Editorial Lead |

## Credits

This is a student project. Game screenshots, titles and trademarks belong to their respective owners. Sources are listed in [image-credits.json](dist/assets/image-credits.json), and library and font licences are in [THIRD-PARTY-LICENSES.txt](dist/assets/THIRD-PARTY-LICENSES.txt).
