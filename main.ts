import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.join(rootDir, 'game');
const screenshotsDir = path.join(rootDir, 'screenshots');
const outDir = path.resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });

const outGame = path.join(outDir, 'game');
const outShots = path.join(outDir, 'screenshots');
rmSync(outGame, { recursive: true, force: true });
rmSync(outShots, { recursive: true, force: true });

cpSync(gameDir, outGame, { recursive: true });
if (existsSync(screenshotsDir)) {
  cpSync(screenshotsDir, outShots, { recursive: true });
} else {
  mkdirSync(outShots, { recursive: true });
}

const dossier = buildDossier({
  rootDir,
  gameDir: outGame,
  screenshotsDir: outShots,
  bounty: 'make-minecraft-01',
  title: 'VoxelWars',
  twist:
    '4 floating Bedwars islands over a void: gravity pulls DOWN to your island, and flips UP to the inverted enemy island above when you cross the mid-line.',
  caps,
});

const dossierPath = path.join(outDir, 'dossier.json');
const dossierJson = JSON.stringify(dossier, null, 2);
writeFileSync(dossierPath, dossierJson, 'utf8');

console.log(`Packaged game/       -> ${outGame} (${dossier.counts.game_files} files, ${dossier.counts.game_bytes} bytes)`);
console.log(`Packaged screenshots -> ${outShots} (${dossier.counts.screenshots} files)`);
console.log(`Wrote dossier.json   -> ${dossierPath} (${Buffer.byteLength(dossierJson, 'utf8')} bytes, text=${dossier.counts.text_bytes}/${caps.text_max_bytes} bytes)`);
