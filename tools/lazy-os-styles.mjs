/*
 * Astro integration: keep OS styles out of the plain page.
 *
 * Astro links every stylesheet that a page script can reach, even through a dynamic
 * import. That would make phones download the CSS of the shell and of every app.
 * Vite already loads the CSS of a lazy chunk together with the chunk, so those
 * <link> tags are not needed. This step removes them from the built HTML.
 *
 * Rule: a stylesheet stays in the HTML unless a script chunk lists it as a lazy
 * dependency. If the build output changes shape, nothing is removed and the page
 * still works. e2e/smoke.spec.ts checks the result.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

async function listFiles(dir, extension) {
  const entries = await readdir(dir, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await listFiles(path, extension)));
    } else if (entry.name.endsWith(extension)) {
      found.push(path);
    }
  }
  return found;
}

export default function lazyOsStyles() {
  return {
    name: 'lazy-os-styles',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);

        // Stylesheets that script chunks load on demand, as "_astro/name.hash.css".
        const lazy = new Set();
        for (const file of await listFiles(root, '.js')) {
          const source = await readFile(file, 'utf8');
          for (const match of source.matchAll(/"([\w./-]+\.css)"/g)) {
            lazy.add(`/${match[1]}`);
          }
        }
        if (lazy.size === 0) {
          return;
        }

        let removed = 0;
        for (const file of await listFiles(root, '.html')) {
          const html = await readFile(file, 'utf8');
          const next = html.replace(
            /<link rel="stylesheet" href="([^"]+)"\s*\/?>/g,
            (tag, href) => {
              if (lazy.has(href)) {
                removed += 1;
                return '';
              }
              return tag;
            },
          );
          if (next !== html) {
            await writeFile(file, next);
          }
        }
        logger.info(`Removed ${removed} eager link(s) to lazy OS stylesheets.`);
      },
    },
  };
}
