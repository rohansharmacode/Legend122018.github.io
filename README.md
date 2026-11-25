# rorosharma.me

Source for [rorosharma.me](https://rorosharma.me), the personal site of Rohan Sharma. GitHub Pages serves it.

## What it is

One static page with two views of the same content.

- **Plain view.** The page itself: semantic HTML that reads well with JavaScript off, on a phone and in print. It is the default on phones.
- **Desk view.** A small desktop in the browser, dressed as a trading desk, with windows and a few apps. It loads on top of the plain page on a wide screen with a mouse. A visitor can switch between the two views at any time. A phone gets the plain view and does not download the desk.

Every fact on the site is typed once, in `src/content/site.ts`. Both views read from that file.

The interactive parts are browser demos or toy models, and each one says so on screen. The site has no tracking, no cookies, no backend and no database. Fonts are self-hosted. The page makes no request to another host.

## Run it

You need Node 22.12 or later and npm.

```
npm install
npx playwright install chromium   # once, for the end-to-end tests
```

| Task | Command | Notes |
|---|---|---|
| Develop | `npm run dev` | Dev server with hot reload. |
| Type check | `npm run typecheck` | Strict TypeScript. |
| Unit tests | `npm test` | Vitest with jsdom. `npm run test:watch` re-runs on change. |
| Build | `npm run build` | Writes the static site to `dist/`. |
| Preview | `npm run preview` | Serves `dist/`. |
| End-to-end tests | `npm run e2e` | Playwright builds the site, serves it on port 4399 and runs `e2e/`, with axe accessibility scans. Set `E2E_PORT` to use another port. |
| Open Graph image | `node scripts/og.mjs` | Rewrites `public/og.png`. Needs Node 22.18 or later. Run it by hand when the name, the headline or the four lead results change. |

[ARCHITECTURE.md](ARCHITECTURE.md) has the folder map, the contract between the shell and the apps, and the rules for contributors.

## Deploy

`.github/workflows/deploy.yml` type checks, runs the unit tests, builds the site and publishes `dist/` to GitHub Pages. It runs on a push to `main`, or when started by hand from the Actions tab. Nothing else triggers it.

One step is needed first, and only the owner can do it:

1. In the repository, open Settings, then Pages. Under "Build and deployment", set Source to "GitHub Actions".
2. Leave the "Custom domain" field set to `rorosharma.me`.

Do step 1 before this code reaches `main`. Until the source is switched, the workflow cannot publish, and GitHub Pages would serve the unbuilt source files from the branch.

The custom domain is kept by `public/CNAME`, which the build copies into `dist/`, and by the Pages setting in step 2.

## Stack

- [Astro](https://astro.build) 7, static output
- [React](https://react.dev) 19, for the desk view only
- TypeScript, strict mode
- Plain CSS with custom properties. No CSS framework
- Vitest and Testing Library for unit tests
- Playwright and axe-core for end-to-end and accessibility tests
- GitHub Pages and GitHub Actions for hosting and deployment

## Licences

### Fonts

All four fonts are under the SIL Open Font License 1.1. They are installed from Fontsource packages and served from this site.

| Font | Used for | Package |
|---|---|---|
| Instrument Sans | Body text | `@fontsource-variable/instrument-sans` |
| Atkinson Hyperlegible Mono | Tables, figures, window chrome | `@fontsource-variable/atkinson-hyperlegible-mono` |
| Doto | Large figures in the desk view | `@fontsource-variable/doto` |
| Pixelify Sans | Window titles and dock labels in the desk view | `@fontsource-variable/pixelify-sans` |

### Libraries in the built site

| Library | Licence |
|---|---|
| Astro, `@astrojs/react`, `@astrojs/sitemap` | MIT |
| React, React DOM | MIT |
| chess.js | BSD-2-Clause |

### Tools used to build and test

These are not part of the site that visitors receive.

| Tool | Licence |
|---|---|
| TypeScript | Apache-2.0 |
| Vitest, jsdom, Testing Library | MIT |
| Playwright | Apache-2.0 |
| `@axe-core/playwright` (axe-core) | MPL-2.0 |
| sharp | Apache-2.0. Its prebuilt libvips binary is LGPL-3.0-or-later |

## Credit

The idea of a portfolio shown as a desktop in the browser was inspired by [aaryanparveen.com](https://aaryanparveen.com/). The code, the copy and the images in this repository are original. The fonts and the libraries are the work of others and are used under the licences listed above.
