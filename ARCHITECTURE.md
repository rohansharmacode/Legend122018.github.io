# Architecture

This is the source of rorosharma.me. It is a static site built with Astro, React and TypeScript, and served by GitHub Pages.

The site has two views of the same content:

- **Plain view.** The page itself. Static, semantic HTML that works with JavaScript off, on a phone and in print.
- **OS view.** A retro desktop: a pixel-art wallpaper, desktop icons, floating windows, a dock and small apps. It is a progressive enhancement that loads on top of the plain page.

## Run it

Node 22.12 or later and npm are needed. Dependencies are already listed in `package.json`.

| Task | Command | Notes |
|---|---|---|
| Install | `npm install` | Then `npx playwright install chromium` once, for the end-to-end tests. |
| Develop | `npm run dev` | Dev server with hot reload. |
| Type check | `npm run typecheck` | `astro sync`, then `tsc --noEmit` in strict mode. |
| Unit tests | `npm test` | Vitest with jsdom. `npm run test:watch` re-runs on change. |
| Build | `npm run build` | Writes the static site to `dist/`. |
| Preview | `npm run preview` | Serves `dist/`. |
| End-to-end tests | `npm run e2e` | Playwright builds `dist/`, serves it on port 4399 with `tools/serve-dist.mjs` and runs `e2e/`. |

To run the end-to-end tests while someone else is running them in the same checkout, pick another port: set the environment variable `E2E_PORT` (for example `4411`). That run builds into `.e2e/dist-4411` and does not touch `dist/`. To run one file, add its path: `npm run e2e -- e2e/desk.spec.ts`. Set `QA_DIR` to a folder to collect the review screenshots there. Without it they go to `test-results/qa`.

## Folder map

```
astro.config.mjs        Site address, static output, integrations
tools/                  Build helpers (see "Styles") and the static server for the tests
scripts/og.mjs          Draws public/og.png. Run by hand
public/                 Files copied as they are: CNAME, .nojekyll, favicon.svg, og.png
e2e/                    Playwright tests
src/
  content/site.ts       The one content model
  plain/Layout.astro    Document head and base stylesheets
  plain/plain.ts        Pure helpers for the plain view
  pages/index.astro     The plain view
  pages/404.astro       Not-found page
  pages/robots.txt.ts   Builds robots.txt
  styles/tokens.css     Design tokens (custom properties), two themes
  styles/plain.css      Plain view styles, with the print stylesheet
  styles/os.css         Shared OS primitives: .btn, .tabs, .table, .kbd, .field
  test/                 Vitest setup and repository-wide checks
  os/
    types.ts            The contract between the shell and the apps
    registry.ts         The list of apps
    view.ts             Pure logic that picks a view
    boot.ts             Small script on the page that picks a view and loads the OS
    main.tsx            Entry of the OS bundle: mounts the shell
    testing.tsx         Mock OsApi and a render helper for app tests
    shell/              Window manager, status bar, wallpaper, desktop icons, dock, Menu,
                        Help, keyboard, deep links
    shared/             Helpers used by more than one app or by the shell: text helpers, the
                        desk file tree, the project codes, the word list (words.ts), the
                        clipboard helper, the pixel art and its PixelIcon component
    integration.test.ts Checks that the shell and the apps use the same names
    apps/<id>/          One folder per app
```

## One content model

`src/content/site.ts` exports typed data: identity, links, headline results, education, competitions, projects, experience, communities, awards, skills, interests and ticker items. The plain view and every app read from it.

Rules:

- No fact is typed twice. If a page or an app needs a fact, it imports it from `site.ts`.
- Do not add facts that are not already in `site.ts`. Changes to the content go through the owner.
- A demo in an app is a browser demo or a toy model. Label it as one. Do not show numbers, charts or game records as if they were the owner's real output unless they come from `site.ts`.

## How the two views fit together

1. `src/pages/index.astro` renders all the content inside `<div id="plain-root">`. It also holds an empty, hidden `<div id="os-root">`.
2. `src/os/boot.ts` runs on the page. It reads the `localStorage` key `view` (`"os"` or `"plain"`). With no stored choice, the OS view is the default only when `(min-width: 1024px) and (pointer: fine)` matches. The choice is made by the pure function `chooseView` in `src/os/view.ts`. Two addresses win over the stored choice and are not stored: `/?view=plain` shows the plain view, and a `#/app/<id>` address on a desktop shows the desk.
3. In OS mode, boot sets `data-view="os"` on `<html>`, makes the plain content hidden and inert, and loads `src/os/main.tsx` with a dynamic import. `main.tsx` mounts the React shell into `#os-root`.
4. The "Desktop view" button in the plain header and the "Plain view" button in the OS status bar switch views without a reload. Alt+P does the same from either side. A switch stores the choice and adds a history entry (`/?view=plain` for the plain view, the bare path for the desk), so Back returns to the other view. The desk stays mounted, hidden and inert, while the plain view shows, so its windows and running demos are still there when the visitor comes back. The button in the plain header is hidden in the HTML and shown by boot, so it never appears when scripting is off. `plain.css` also hides it under 960px wide and on a coarse pointer: the desk needs a wide screen and a mouse.

A phone downloads only the page, one stylesheet and the boot script. The OS bundle is downloaded only when the OS view is shown. The wallpaper, the pixel art and the pixel face are part of that bundle, so a phone never downloads them either.

## The desk

The shell draws, from back to front:

- **Wallpaper.** `shell/wallpaper.svg` ("Candle Row"), put into the page as markup by `Wallpaper.tsx` so `shell.css` can style its classes. It is decoration: `aria-hidden`, no pointer events. The marked rects (`.lit`, `.tape`, `.last`, `.beacon`, `.glint`, `.barge`) loop in hard steps, and only inside `prefers-reduced-motion: no-preference`. The paper theme shows a flat page with the lattice only. Forced colours remove it.
- **Status bar.** Left to right: brand, the ticker of results (two cells from 1280px wide, one below, only the items that are not on the Summary tiles, each with its full sentence as a tooltip), "Pause ticker" or "Play ticker" and "Next result", a gap, "Reset desk", "Theme" with "Dark" and "Light", "Plain view", "Contact" (opens the Contact window), "Help" and a London clock (from 1520px wide: it is the first item to go when room runs out). Every item has a fixed width and "Next result" is always there, so nothing in the bar moves when the ticker is paused. The bar fits without clipping from 1024px wide.
- **Skip to dock.** The first Tab stop, out of sight until it has keyboard focus. It moves focus to the dock.
- **Desktop icons.** A column of shortcuts (`DesktopIcons.tsx`): Summary, Competitions, Experience, Contact and About this site. Each opens the same window as the dock tile of the same name. About this site opens the Reader on `about-this-site.txt`. One Tab stop: Up, Down, Home and End move inside it. Each label sits on a solid chip.
- **Windows.** They float. The first screen is the Summary alone. On a workspace 960px wide or more it floats in the middle: x = max(124, W / 2 minus 500), y = 16, width = min(1000, W minus 140), height = H minus 32 (`startRect` in `wm.ts`). A narrower workspace gets it maximised. A new window opens centred, 16px down, stepped by 24px for each open window, and never left of 124px on a wide desk. A closed window comes back where it was. "Reset desk" closes every window and shows the Summary at its start. The layout is saved in `sessionStorage`, so a reload keeps the windows and a new visit starts clean. Snap left, snap right and maximise are on every window, with tooltips that show at once. The Move button is for the keyboard and shows only while it has keyboard focus. The Close tooltip and the resize grip name their keys (Alt+W, Alt+R). The `tile` command puts the open windows side by side. The content windows (Competitions, Experience, Files, Reader) ask for 800px of height, so on a laptop they open as tall as the room above the dock. When a window's content runs on below its edge, a fade with the words "More below" covers its bottom edge until the visitor scrolls to the end. A desk tag on a title bar has a tooltip that says what it is.
- **Dock.** `Dock.tsx`: a toolbar with the Menu tile (`GO`, Ctrl+K) and one labelled tile for each app in `dockOrder.ts`, in groups. The Reader is not on the dock: it opens only with something to show. Every tile shows its name at all times. A tile's accessible name is that name, then ", running" when the app is open: the tag is not on the tile, so it is not read. A mark under a tile shows a running app. One Tab stop: Left, Right, Home and End move inside it.
- **Menu.** `Launcher.tsx`: a palette 16px above the dock. A line to type a word, then the dock apps, then Projects, Education, Skills and About this site (sections that live inside other windows), then Plain view, Reset desk and Help. The list keeps only the entries that start with the typed text. A known word with no entry of its own (copy, dark, a project code) says that Enter runs it. The `GO` tile or Ctrl+K opens it. Esc closes it. It is a dialog that is not modal. The visible name changed from Launcher to Menu, and the code keeps the old name on purpose: the file `Launcher.tsx`, `LauncherProps`, the Dock props `launcherOpen`, `launcherButton` and `onLauncher`, the Shell's `openLauncher` and `launcherReturn`, the keymap action `launcher` and the `os-launch` class names. Renaming them would touch every test and buys a visitor nothing.
- **Help.** `HelpDialog.tsx`: how the desk works, then "Words on this desk" (every tag, GO, project codes, folders, ticker words and LON, read from the registry and the desk tree where it can be), then the keyboard table. The Help button, `?` (not while typing in a field) and the word `help` open it.
- **Words.** `shared/words.ts` is the one word list for the Menu and the Console. A word names an app, a section to print, or a desk action. `open WORD` and `WORD go` open that word's window in both places. An unknown word gets a suggestion when a known word is within 2 edits. `education` (also `grades`, `school`, `degree`) and `skills` open those files in the Reader, or print them in the Console. `record` opens Files at the `record/` folder. `about` opens the Summary from the Menu, and in the Console names both places it can mean.
- **One file tree.** `shared/deskTree.ts` holds the text of every file. Files, the Reader and the Console all read it, so a file says the same thing everywhere. The Console keeps its own field layout for the project files only, because the Reader shows a project as a page with tabs. A web address in a file is a real link in the Reader and in the Console. The email address stays plain text, with Copy address beside it in the Summary and the Contact window.

Projects is the right column of the Summary, with the columns Project, Headline and Code. Its rows come from `shared/instruments.ts`. The left column runs: name, headline, short bio, the four results, the address with Copy address, the links, the featured demos, then Course (with a "Grades" button that opens `record/education.txt`) and Current work. A line under the Projects table names Ctrl+K and Help. Project names are in the text colour with a faint underline, so the lemon accent stays with the result figures and the one primary button.

Pixel art is data, not image files: `shared/pixelArt.ts` holds one string per row, and `shared/PixelIcon.tsx` draws it as inline SVG rects. Each letter maps to a colour token, so the icons follow the theme. Draw an icon at a whole multiple of its grid (16, 32 or 48 pixels for the 16 pixel icons).

Ids that code relies on: `#plain-root`, `#os-root`, `#desktop-view`.

## The app contract

Every app has an id and a folder. The ids are `home`, `terminal`, `files`, `viewer`, `results`, `experience`, `orderbook`, `chess`, `orbit` and `contact`.

- `src/os/apps/<id>/index.tsx` default-exports a React component that takes `AppProps`.
- `src/os/registry.ts` has one entry per app: `{ id, title, mnemonic, defaultSize, minSize, load }`. `load` is a dynamic import, so each app is its own lazy chunk.
- The shell renders the app inside a window. The app does not draw its own window frame.

```ts
interface AppProps {
  windowId: string;
  args?: Record<string, string>;
  os: OsApi;
}

interface OsApi {
  openApp(id: AppId, args?: Record<string, string>): void;
  closeWindow(windowId: string): void;
  focusWindow(windowId: string): void;
  setTitle(windowId: string, title: string): void;
  announce(message: string): void; // polite live region for screen readers
  setView(view: 'plain' | 'os'): void;
  reducedMotion: boolean;
}
```

What an app may assume:

- It can fill the body of its window. The window can be as small as `minSize`.
- `args` come from the caller of `openApp` or from a deep link such as `#/app/viewer?file=projects/orbit`. All values are strings. Treat them as untrusted input.
- The design tokens and the primitives in `src/styles/os.css` are loaded before the app renders.

What an app must do:

- Keep the default export and the `AppProps` signature.
- Render a heading with its title, so the window has a clear start.
- Put its styles in a CSS file in its own folder and import that file from its own code. Prefix class names with the app id (for example `.chess-board`).
- Use `os.announce` for changes a screen reader user would miss.
- Not animate when `os.reducedMotion` is true.
- Make no network requests to other hosts. No tracking, no analytics.

### Testing an app

`src/os/testing.tsx` gives a mock `OsApi` and a render helper:

```tsx
import { screen } from '@testing-library/react';
import { renderApp } from '../../testing';
import ChessApp from './index';

it('sets the window title', () => {
  const { os, windowId } = renderApp(ChessApp, { args: { side: 'white' } });
  expect(screen.getByRole('heading', { name: 'Chess' })).toBeInTheDocument();
  expect(os.setTitle).toHaveBeenCalledWith(windowId, expect.any(String));
});
```

Unit test files sit next to the code and end in `.test.ts` or `.test.tsx`. End-to-end tests go in `e2e/`.

## One folder per coder

Several people work on this code at the same time. Each person owns one folder, or a short list of folders, and edits only files inside it.

| Area | Folder or files |
|---|---|
| Shell | `src/os/shell/` |
| One app | `src/os/apps/<id>/` |
| Plain view | `src/pages/`, `src/plain/`, `src/styles/plain.css` |
| Design tokens and fonts | `src/styles/tokens.css`, `src/styles/os.css`, `public/fonts/` |
| End-to-end test for an area | `e2e/<area>.spec.ts` |

Shared files are frozen. Do not edit them from an app or shell folder:

- `package.json`, `package-lock.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `tools/`
- `src/content/site.ts`
- `src/os/types.ts`, `src/os/registry.ts`, `src/os/view.ts`, `src/os/boot.ts`, `src/os/main.tsx`, `src/os/testing.tsx`
- `src/test/`, `e2e/smoke.spec.ts`

If you need a change in a shared file, write down what you need and why, and hand it to whoever is integrating the work. Do not add dependencies. `chess.js` is installed for the chess app. `sharp` is installed for build scripts such as the Open Graph image. `@fontsource-variable/pixelify-sans` is installed for the pixel face of the desk.

Do not import from another app's folder. A helper that two apps need lives in `src/os/shared/`. An app may send a window or theme command to the shell with `sendShellCommand` from `src/os/shell/`.

The registry holds the plain name and the desk tag of each app: Summary `TS`, Console `CLI`, Files `CAB`, Reader `LST`, Competitions `TAPE`, Experience `SEAT`, Market maker `MM`, Chess `CHESS`, Orbit `ORB`, Contact `MAIL`. Every visible name, the Console's `names.ts` included, reads it from there. The ids and folder names stay as listed above.

## Styles

There is no CSS framework. Every stylesheet uses the custom properties in `src/styles/tokens.css` and nothing else for colour, type, space, shape and motion.

Fixed names. The dark desk theme is on `:root`. Its colours are Teletext: lemon `--accent` (#F2EC5A) for the focused frame, links, the one primary button and figures, cyan `--accent-2` (#52D9FA) for tags, pink `--focus` (#FF7EF0) for focus rings only, on cool black `--bg` (#060C1C). The paper theme is on `[data-theme="paper"]`, and its button is labelled "Light".

- Colour: `--bg`, `--surface`, `--surface-2`, `--border`, `--border-strong`, `--text`, `--muted`, `--accent`, `--accent-2`, `--up`, `--down`, `--focus`, `--on-accent`
- Type: `--font-display`, `--font-mono`, `--font-sans`, `--text-xs`, `--text-sm`, `--text-md`, `--text-lg`, `--text-xl`, `--text-2xl`
- Space and shape: `--space-1` to `--space-6`, `--radius`, `--radius-lg`, `--shadow`
- Motion: `--dur-fast`, `--dur`, `--ease-out`

Do not hard-code colours or font names anywhere else. The one exception is the art of the wallpaper, whose colours are in `wallpaper.svg`. Fonts are self-hosted. The page makes no request to another host.

How styles are loaded:

- `tokens.css` and `plain.css` are linked in the HTML of every page.
- The desk-only tokens of the retro layer are set in `os.css`, not in `tokens.css`, so the plain page stays as it was: `--font-pixel`, `--bar-h`, `--dock-h`, `--dock-tile`, `--title-h`, `--radius-win`, `--shadow-hard`, `--bevel-hi`, `--bevel-lo`, `--hatch`, `--tip-bg`, `--scan-line`, `--wp-sky`, `--dur-boot`. The pixel face (Pixelify Sans, Latin subset, weight 400) is declared there too, beside Doto. Use it at 20px or 14px, never at 16px and never bold: the notch of its capital C closes and the letter reads as an O. Use it in sentence case, for the brand, window titles and headings in windows only. No text on the desk uses Doto: figures are Atkinson Hyperlegible Mono at weight 700.
- `os.css`, the shell styles and each app's styles are imported from OS code. They load with the chunk that imports them. `tools/lazy-os-styles.mjs` is a small build step that removes the eager links Astro would otherwise add for them, so the plain page stays light.
- OS code must not import `tokens.css` or `plain.css`. They are already on the page.

## Accessibility baseline

- Windows are non-modal: `role="dialog"` with `aria-labelledby` that points at the title. Tab is never trapped. The Menu and Help are dialogs of the same kind.
- Tab order: status bar, desktop icons, windows, dock. The icon column and the dock are one Tab stop each, with arrow keys inside.
- Windows and bars are opaque. No text sits on the wallpaper itself.
- Every window action has a button: move (arrow keys in a move mode), snap left, snap right, maximise and close.
- Pointer targets are at least 24 by 24 CSS pixels.
- Focus is always visible, with a ring in `--focus`.
- The shell has a Help dialog, with the keyboard table, that a visitor can open.
- Terminal output is in `role="log"`. Its input is a real, labelled text input.
- No motion is the base state. Add motion only inside `@media (prefers-reduced-motion: no-preference)`, and check `os.reducedMotion` in script.
- Text and controls meet WCAG AA contrast. `--border` reaches 3:1 on `--bg`.
- The plain view has one `h1`, landmarks, a skip link and tables with header cells.

`e2e/plain.spec.ts` runs an axe scan on the plain view. `e2e/desk.spec.ts` scans the desk at load in both themes, with the Menu and Help open, with Experience open, and with the Market maker and Chess demos running.

## House style

- British spelling. Short, plain sentences.
- Two dash characters are not allowed anywhere: U+2014 and U+2013. Use a comma, a colon, a full stop, brackets or the word "to". `src/test/punctuation.test.ts` fails the unit tests if either character appears in `src/`, `e2e/`, `public/`, `tools/`, `README.md` or this file.
- Original code and assets only. Dependencies must have an open licence (MIT, BSD, Apache-2.0, ISC, or OFL for fonts).

## Deploy

The site is static. `npm run build` writes `dist/`, which holds `CNAME` (rorosharma.me) and `.nojekyll` from `public/`. GitHub Pages serves that folder. There is no backend and no database.
