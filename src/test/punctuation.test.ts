// @vitest-environment node
/*
 * House style check for the whole repository.
 * Two dash characters are not allowed in any text file: U+2014 and U+2013.
 * Use a comma, a colon, a full stop, brackets or the word "to".
 * The characters are built from their code points so this file stays clean.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');

const FORBIDDEN = [
  { name: 'U+2014', char: String.fromCharCode(0x2014) },
  { name: 'U+2013', char: String.fromCharCode(0x2013) },
];

/** Folders and single files to scan, relative to the repository root. */
const TARGETS = ['src', 'e2e', 'public', 'tools', 'README.md', 'ARCHITECTURE.md'];

/** Files with these extensions are not text. They are skipped. */
const BINARY = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.avif',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.pdf',
  '.mp4',
  '.webm',
  '.mp3',
  '.wasm',
  '.zip',
]);

function listFiles(path: string): string[] {
  let stats;
  try {
    stats = statSync(path);
  } catch {
    return [];
  }
  if (stats.isFile()) {
    return [path];
  }
  return readdirSync(path).flatMap((entry) => listFiles(join(path, entry)));
}

function textFiles(): string[] {
  return TARGETS.flatMap((target) => listFiles(join(ROOT, target))).filter(
    (file) => !BINARY.has(extname(file).toLowerCase()),
  );
}

describe('house style', () => {
  it('finds files to check', () => {
    expect(textFiles().length).toBeGreaterThan(10);
  });

  it('has no forbidden dash characters in any text file', () => {
    const problems: string[] = [];
    for (const file of textFiles()) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, index) => {
        for (const { name, char } of FORBIDDEN) {
          if (line.includes(char)) {
            problems.push(`${relative(ROOT, file)}:${index + 1} contains ${name}`);
          }
        }
      });
    }
    expect(problems).toEqual([]);
  });
});
