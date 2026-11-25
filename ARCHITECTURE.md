# Architecture

This is the source of rorosharma.me. It is a static site built with Astro, React and TypeScript, and served by GitHub Pages.

The site has two views of the same content:

- **Plain view.** The page itself. Static, semantic HTML that works with JavaScript off, on a phone and in print.
- **OS view.** A desktop-style shell with windows and small apps. It is a progressive enhancement that loads on top of the plain page.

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
| End-to-end tests | `npm run e2e` | Playwright builds `dist/`, serves it on port 4399 and runs `e2e/`. |

To run the end-to-end tests while someone else is running them in the same checkout, pick another port: set the environment variable `E2E_PORT` (for example `4411`). That run builds into `.e2e/dist-4411` and does not touch `dist/`. To run one file, add its path: `npm run e2e -- e2e/chess.spec.ts`.

## Folder map

```
astro.config.mjs        Site address, static output, integrations
tools/                  Build helpers (see "Styles")
public/                 Files copied as they are: CNAME, .nojekyll, favicon.svg, og.png
e2e/                    Playwright tests
src/
  content/site.ts       The one content model
  layouts/Base.astro    Document head and base stylesheets
  pages/index.astro     The plain view
  pages/404.astro       Not-found page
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
    shell/              Window manager, status bar, launcher, keyboard, deep links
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
2. `src/os/boot.ts` runs on the page. It reads the `localStorage` key `view` (`"os"` or `"plain"`). With no stored choice, the OS view is the default only when `(min-width: 1024px) and (pointer: fine)` matches. The choice is made by the pure function `chooseView` in `src/os/view.ts`.
3. In OS mode, boot sets `data-view="os"` on `<html>`, makes the plain content hidden and inert, and loads `src/os/main.tsx` with a dynamic import. `main.tsx` mounts the React shell into `#os-root`.
4. The "Desktop view" button in the plain header and the "Plain view" button in the OS status bar switch views without a reload. The button in the plain header is hidden in the HTML and shown by boot, so it never appears when scripting is off.

A phone downloads only the page, one stylesheet and the boot script. It gets the OS bundle only if the visitor asks for the desktop view.

Ids that code relies on: `#plain-root`, `#os-root`, `#desktop-view`.

## The app contract

Every app has an id and a folder. The ids are `home`, `terminal`, `files`, `viewer`, `results`, `orderbook`, `chess`, `orbit` and `contact`.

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

Unit test files sit next to the code and end in `.test.ts` or `.test.tsx`. End-to-end tests go in `e2e/` in a file named after your folder, for example `e2e/chess.spec.ts`.

## One folder per coder

Several people work on this code at the same time. Each person owns one folder, or a short list of folders, and edits only files inside it.

| Area | Folder or files |
|---|---|
| Shell | `src/os/shell/` |
| One app | `src/os/apps/<id>/` |
| Plain view | `src/pages/`, `src/layouts/`, `src/styles/plain.css` |
| Design tokens and fonts | `src/styles/tokens.css`, `src/styles/os.css`, `public/fonts/` |
| End-to-end test for an area | `e2e/<area>.spec.ts` |

Shared files are frozen. Do not edit them from an app or shell folder:

- `package.json`, `package-lock.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `tools/`
- `src/content/site.ts`
- `src/os/types.ts`, `src/os/registry.ts`, `src/os/view.ts`, `src/os/boot.ts`, `src/os/main.tsx`, `src/os/testing.tsx`
- `src/test/`, `e2e/smoke.spec.ts`

If you need a change in a shared file, write down what you need and why, and hand it to whoever is integrating the work. Do not add dependencies. `chess.js` is installed for the chess app. `sharp` is installed for build scripts such as the Open Graph image.

Do not import from another app's folder. If two apps need the same helper, ask for it to be placed in a shared file.

The shell in `src/os/shell/` and every file in `src/os/apps/` are stubs at this stage. They are marked as stubs at the top of the file. Their owners replace them.

## Styles

There is no CSS framework. Every stylesheet uses the custom properties in `src/styles/tokens.css` and nothing else for colour, type, space, shape and motion.

Fixed names. The dark desk theme is on `:root`. The paper theme is on `[data-theme="paper"]`.

- Colour: `--bg`, `--surface`, `--surface-2`, `--border`, `--border-strong`, `--text`, `--muted`, `--accent`, `--accent-2`, `--up`, `--down`, `--focus`, `--on-accent`
- Type: `--font-display`, `--font-mono`, `--font-sans`, `--text-xs`, `--text-sm`, `--text-md`, `--text-lg`, `--text-xl`, `--text-2xl`
- Space and shape: `--space-1` to `--space-6`, `--radius`, `--radius-lg`, `--shadow`
- Motion: `--dur-fast`, `--dur`, `--ease-out`

The values in `tokens.css` are placeholders until the design step replaces them. Do not hard-code colours or font names anywhere else. Fonts are self-hosted. The page makes no request to another host.

How styles are loaded:

- `tokens.css` and `plain.css` are linked in the HTML of every page.
- `os.css`, the shell styles and each app's styles are imported from OS code. They load with the chunk that imports them. `tools/lazy-os-styles.mjs` is a small build step that removes the eager links Astro would otherwise add for them, so the plain page stays light.
- OS code must not import `tokens.css` or `plain.css`. They are already on the page.

## Accessibility baseline

- Windows are non-modal: `role="dialog"` with `aria-labelledby` that points at the title. Tab is never trapped.
- Every window action has a button: move (arrow keys in a move mode), snap left, snap right, maximise and close.
- Pointer targets are at least 24 by 24 CSS pixels.
- Focus is always visible, with a ring in `--focus`.
- The shell has a keyboard shortcut list that a visitor can open.
- Terminal output is in `role="log"`. Its input is a real, labelled text input.
- No motion is the base state. Add motion only inside `@media (prefers-reduced-motion: no-preference)`, and check `os.reducedMotion` in script.
- Text and controls meet WCAG AA contrast. `--border` reaches 3:1 on `--bg`.
- The plain view has one `h1`, landmarks, a skip link and tables with header cells.

`e2e/smoke.spec.ts` runs an axe scan on the plain view. Add a scan for your own area in your own spec file.

## House style

- British spelling. Short, plain sentences.
- Two dash characters are not allowed anywhere: U+2014 and U+2013. Use a comma, a colon, a full stop, brackets or the word "to". `src/test/punctuation.test.ts` fails the unit tests if either character appears in `src/`, `e2e/`, `public/`, `tools/`, `README.md` or this file.
- Original code and assets only. Dependencies must have an open licence (MIT, BSD, Apache-2.0, ISC, or OFL for fonts).

## Deploy

The site is static. `npm run build` writes `dist/`, which holds `CNAME` (rorosharma.me) and `.nojekyll` from `public/`. GitHub Pages serves that folder. There is no backend and no database.
