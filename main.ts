// STARWARDEN hand-in (Node 22, standard library only).
// Copies this repository's game/ and screenshots/ into the output directory and
// writes /output/dossier.json with the vendored make.fun library, so the sealed
// scorer can check the entry. Deterministic by construction: files are walked in
// sorted order, copied byte for byte, and nothing in the output depends on the
// clock, the filesystem order, or the environment beyond MAKEFUN_OUTPUT_DIR.
//
// Run it:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// (Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.)

import { copyFileSync, lstatSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const REPO_ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the rest
// refuse an entry the scorer would refuse, so failing here is failing early, locally.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const SCREENSHOT_MAX_BYTES = 262144;
const SCREENSHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

// Copy one directory tree into another, files in sorted name order, no symlinks.
function copyTree(sourceDir: string, targetDir: string): { files: number; bytes: number } {
  mkdirSync(targetDir, { recursive: true });
  let files = 0;
  let bytes = 0;
  const entries = readdirSync(sourceDir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const entry of entries) {
    const from = join(sourceDir, entry.name);
    const to = join(targetDir, entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error(`refused: ${from} is a symbolic link (game/ holds plain files only)`);
    }
    if (entry.isDirectory()) {
      const sub = copyTree(from, to);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      copyFileSync(from, to);
      files += 1;
      bytes += statSync(from).size;
    }
  }
  return { files, bytes };
}

// The pre-flight checks the dossier library would make anyway, reported up front
// with the path and the cap, before any byte is handed in.
function preflight(): string[] {
  const problems: string[] = [];
  const gameDir = join(REPO_ROOT, 'game');
  const indexHtml = join(gameDir, 'index.html');
  try {
    if (!statSync(indexHtml).isFile()) problems.push('game/index.html is not a regular file');
    else if (statSync(indexHtml).size > 1024 * 1024) problems.push('game/index.html is over 1 MiB');
  } catch {
    problems.push('game/index.html is missing');
  }
  const shotsDir = join(REPO_ROOT, 'screenshots');
  try {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length < 3 || shots.length > 4) {
      problems.push(`screenshots/ holds ${shots.length} images (needs 3 or 4)`);
    }
    for (const name of shots) {
      if (!SCREENSHOT_NAME.test(name)) problems.push(`screenshots/${name}: bad screenshot name`);
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > SCREENSHOT_MAX_BYTES) problems.push(`screenshots/${name} is ${size} bytes (max ${SCREENSHOT_MAX_BYTES})`);
    }
  } catch {
    problems.push('screenshots/ is missing or unreadable');
  }
  return problems;
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function main(): void {
  const problems = preflight();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`main.ts: ${problem}`);
    process.exitCode = 1;
    return;
  }
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const game = copyTree(join(REPO_ROOT, 'game'), join(OUTPUT_DIR, 'game'));
  const shots = copyTree(join(REPO_ROOT, 'screenshots'), join(OUTPUT_DIR, 'screenshots'));
  let dossier: Uint8Array;
  try {
    // Build the dossier twice from the same output tree and refuse to hand in
    // anything the two builds disagree on: the grader runs this program twice
    // and requires byte-identical output, so a disagreement here is a failure
    // caught locally instead of at grading time.
    const first = buildDossier(OUTPUT_DIR, CAPS);
    const second = buildDossier(OUTPUT_DIR, CAPS);
    const same = first.length === second.length && Buffer.from(first).equals(Buffer.from(second));
    if (!same) {
      console.error('main.ts: refusing to hand in: two dossier builds of the same tree differ');
      process.exitCode = 1;
      return;
    }
    dossier = first;
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
    return;
  }
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);
  console.log(
    `main.ts: handed in ${game.files} game files (${game.bytes} bytes), ` +
      `${shots.files} screenshots, dossier.json ${dossier.length} bytes ` +
      `sha256 ${sha256Hex(dossier)}`,
  );
}

main();
