import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

export interface DossierCaps {
  text_max_bytes: number;
  screenshots: {
    max: number;
    max_bytes: number;
  };
  game_max_files: number;
  game_max_bytes: number;
  game_path_max_bytes: number;
}

export interface BuildDossierOptions {
  rootDir: string;
  gameDir: string;
  screenshotsDir: string;
  bounty?: string;
  title?: string;
  twist?: string;
  caps: DossierCaps;
}

export interface DossierFileEntry {
  path: string;
  bytes: number;
}

export interface Dossier {
  schema: 'makefun-game-dossier/v1';
  bounty: string;
  title: string;
  twist: string;
  entry: string;
  caps: DossierCaps;
  counts: {
    game_files: number;
    game_bytes: number;
    screenshots: number;
    text_bytes: number;
  };
  screenshots: DossierFileEntry[];
  files: DossierFileEntry[];
  text: string;
}

const TEXT_EXTENSIONS = new Set(['.html', '.js', '.css', '.json', '.md', '.txt']);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg']);

function walkFiles(dir: string, baseDir: string): DossierFileEntry[] {
  if (!existsSync(dir)) return [];
  const entries = readdirSync(dir, { withFileTypes: true });
  const results: DossierFileEntry[] = [];
  for (const entry of entries) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(abs, baseDir));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, abs).split(path.sep).join('/');
      const st = statSync(abs);
      results.push({ path: rel, bytes: st.size });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

export function buildDossier(options: BuildDossierOptions): Dossier {
  const { rootDir, gameDir, screenshotsDir, caps } = options;

  const gameFiles = walkFiles(gameDir, gameDir);
  if (gameFiles.length === 0) {
    throw new Error(`No files found in game directory: ${gameDir}`);
  }
  if (gameFiles.length > caps.game_max_files) {
    throw new Error(
      `game/ file count ${gameFiles.length} exceeds cap ${caps.game_max_files}`,
    );
  }

  let totalGameBytes = 0;
  for (const file of gameFiles) {
    const pathBytes = Buffer.byteLength(file.path, 'utf8');
    if (pathBytes > caps.game_path_max_bytes) {
      throw new Error(
        `game/ path "${file.path}" (${pathBytes} bytes) exceeds cap ${caps.game_path_max_bytes}`,
      );
    }
    totalGameBytes += file.bytes;
  }
  if (totalGameBytes > caps.game_max_bytes) {
    throw new Error(
      `game/ total size ${totalGameBytes} bytes exceeds cap ${caps.game_max_bytes}`,
    );
  }

  const rawShots = walkFiles(screenshotsDir, screenshotsDir).filter((f) =>
    IMAGE_EXTENSIONS.has(path.extname(f.path).toLowerCase()),
  );
  if (rawShots.length > caps.screenshots.max) {
    throw new Error(
      `screenshots/ count ${rawShots.length} exceeds cap ${caps.screenshots.max}`,
    );
  }
  for (const shot of rawShots) {
    if (shot.bytes > caps.screenshots.max_bytes) {
      throw new Error(
        `Screenshot "${shot.path}" (${shot.bytes} bytes) exceeds cap ${caps.screenshots.max_bytes}`,
      );
    }
  }

  // Collect human-written source text for dossier inspection (excluding minified vendor libs)
  const textParts: string[] = [];
  const readmePath = path.join(rootDir, 'README.md');
  if (existsSync(readmePath)) {
    textParts.push(`=== README.md ===\n${readFileSync(readmePath, 'utf8')}`);
  }
  for (const file of gameFiles) {
    if (file.path.startsWith('vendor/')) continue;
    if (file.path.endsWith('.min.js')) continue;
    const ext = path.extname(file.path).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) continue;
    const content = readFileSync(path.join(gameDir, file.path), 'utf8');
    textParts.push(`=== game/${file.path} ===\n${content}`);
  }

  const text = textParts.join('\n\n');
  const textBytes = Buffer.byteLength(text, 'utf8');
  if (textBytes > caps.text_max_bytes) {
    throw new Error(
      `Dossier source text (${textBytes} bytes) exceeds cap ${caps.text_max_bytes}`,
    );
  }

  return {
    schema: 'makefun-game-dossier/v1',
    bounty: options.bounty ?? 'make-minecraft-01',
    title: options.title ?? 'VoxelWars',
    twist:
      options.twist ??
      '4 floating Bedwars islands over a void: gravity pulls DOWN to your island, but flips UP to the inverted enemy sky island above when you cross the mid-line.',
    entry: 'game/index.html',
    caps,
    counts: {
      game_files: gameFiles.length,
      game_bytes: totalGameBytes,
      screenshots: rawShots.length,
      text_bytes: textBytes,
    },
    screenshots: rawShots,
    files: gameFiles,
    text,
  };
}
