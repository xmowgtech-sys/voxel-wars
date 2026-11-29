import * as THREE from 'three';
import { ArmorTier, BlockType, ItemId, SKIN_CATALOG, SkinId, TexturePackId } from './types';

function hash2d(x: number, y: number, seed = 1337): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function makePixelCanvas(
  draw: (ctx: CanvasRenderingContext2D) => void,
  size = 16,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  return c;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseHexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shadeHex(hex: string, delta: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgb(${clampByte(r + delta)},${clampByte(g + delta)},${clampByte(b + delta)})`;
}

export function createPixelTexture(
  draw: (ctx: CanvasRenderingContext2D) => void,
  size = 16,
): THREE.CanvasTexture {
  const canvas = makePixelCanvas(draw, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export interface BlockMaterialSet {
  materials: Map<BlockType, THREE.MeshLambertMaterial>;
  grassSideMaterial: THREE.MeshLambertMaterial;
  oakLogTopMaterial: THREE.MeshLambertMaterial;
  sandstoneTopMaterial: THREE.MeshLambertMaterial;
  woolMaterial: THREE.MeshLambertMaterial;
  glassMaterial: THREE.MeshLambertMaterial;
  bedBlanketMaterial: THREE.MeshLambertMaterial;
  bedPillowMaterial: THREE.MeshLambertMaterial;
  bedWoodMaterial: THREE.MeshLambertMaterial;
  tntSideMaterial: THREE.MeshLambertMaterial;
  tntTopMaterial: THREE.MeshLambertMaterial;
  chestFrontMaterial: THREE.MeshLambertMaterial;
  chestTopMaterial: THREE.MeshLambertMaterial;
  enderChestFrontMaterial: THREE.MeshLambertMaterial;
  enderChestTopMaterial: THREE.MeshLambertMaterial;
  crackMaterials: THREE.MeshBasicMaterial[];
  getFaceMaterial: (bType: BlockType, normalY: number) => THREE.MeshLambertMaterial;
  getCubeMaterials: (bType: BlockType, teamHex?: string) => THREE.MeshLambertMaterial[];
  dispose: () => void;
}

export function createBlockMaterialSet(pack: TexturePackId): BlockMaterialSet {
  const textures: THREE.Texture[] = [];
  const materials = new Map<BlockType, THREE.MeshLambertMaterial>();
  const extraMaterials: THREE.Material[] = [];

  const isPastel = pack === 'clean_pastel';
  const contrast = isPastel ? 0.65 : pack === 'pvp_short' ? 1.08 : 1.0;

  const reg = (
    tex: THREE.CanvasTexture,
    opts?: THREE.MeshLambertMaterialParameters,
  ): THREE.MeshLambertMaterial => {
    textures.push(tex);
    const mat = new THREE.MeshLambertMaterial({
      map: tex,
      ...opts,
    });
    extraMaterials.push(mat);
    return mat;
  };

  // 1. STONE (Authentic 16x16 Minecraft 1.8.9 bright mottled stone — subtle horizontal strata, never dark basalt)
  const stoneMat = reg(
    createPixelTexture((ctx) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const band = hash2d(Math.floor(x / 3), y, 101);
          const streak = hash2d(Math.floor((x + (y % 2)) / 2), y, 105);
          const fine = hash2d(x, y, 102);
          // Classic Minecraft subtle light-gray stone strata
          const crack = band < 0.14 ? -14 : band > 0.86 ? 12 : 0;
          const delta = ((streak - 0.5) * 14 + (fine - 0.5) * 10 + crack) * contrast;
          const base = isPastel ? 156 : 148;
          const c = clampByte(base + delta);
          ctx.fillStyle = `rgb(${c},${c},${c + 1})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );
  materials.set(BlockType.STONE, stoneMat);

  // 2. DIRT (Authentic Minecraft 16x16 rich brown soil + lighter loam + gray pebble flecks)
  const drawDirt = (ctx: CanvasRenderingContext2D) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const h = hash2d(x, y, 303);
        const clod = hash2d(Math.floor(x / 2), Math.floor(y / 2), 309);
        if (h > 0.91 && !isPastel) {
          ctx.fillStyle = '#929292';
        } else if (h < 0.14) {
          ctx.fillStyle = '#684730';
        } else {
          const v = ((h - 0.5) * 28 + (clod - 0.5) * 18) * contrast;
          const r = clampByte(146 + v);
          const g = clampByte(106 + v * 0.74);
          const b = clampByte(74 + v * 0.54);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  };
  const dirtMat = reg(createPixelTexture(drawDirt));
  materials.set(BlockType.DIRT, dirtMat);

  // 3. GRASS TOP (Authentic Minecraft Plains Biome 16x16 crisp mottled pixel grass)
  const drawGrassTop = (ctx: CanvasRenderingContext2D) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const h = hash2d(x, y, 202);
        const blade = hash2d(x + (y % 2) * 3, y, 217);
        const speck = h < 0.18 ? -20 : h > 0.82 ? 18 : 0;
        const v = ((blade - 0.5) * 26 + speck) * contrast;
        const r = clampByte((isPastel ? 124 : 118) + v * 0.65);
        const g = clampByte((isPastel ? 198 : 192) + v);
        const b = clampByte((isPastel ? 86 : 78) + v * 0.52);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  };
  const grassTopMat = reg(createPixelTexture(drawGrassTop));
  materials.set(BlockType.GRASS, grassTopMat);

  // 4. GRASS SIDE (Authentic Minecraft Dirt + ragged multi-tone Plains grass overhang)
  const grassSideMaterial = reg(
    createPixelTexture((ctx) => {
      drawDirt(ctx);
      const fringeDepths = [4, 5, 3, 4, 6, 4, 3, 5, 4, 3, 5, 6, 4, 3, 4, 5];
      for (let x = 0; x < 16; x++) {
        const depth = fringeDepths[x];
        if (depth < 16) {
          ctx.fillStyle = '#5D3F28';
          ctx.fillRect(x, depth, 1, 1);
        }
        for (let y = 0; y < depth; y++) {
          const v = (hash2d(x, y, 209) - 0.5) * 28 * contrast;
          const tip = y === depth - 1 ? -16 : y === 0 ? 10 : 0;
          const r = clampByte(116 + v * 0.6 + tip * 0.65);
          const g = clampByte(190 + v + tip);
          const b = clampByte(76 + v * 0.48 + tip * 0.5);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 5. OAK PLANKS (Authentic warm golden honey-oak 16x16 4-board Minecraft planks)
  const oakPlanksMat = reg(
    createPixelTexture((ctx) => {
      for (let y = 0; y < 16; y++) {
        const plankRow = Math.floor(y / 4);
        const isHorizontalSeam = y % 4 === 3;
        const isHighlightRow = y % 4 === 0;
        const vSeamX = (plankRow * 7 + 4) % 16;
        for (let x = 0; x < 16; x++) {
          const isVerticalSeam = x === vSeamX;
          const grain = (hash2d(Math.floor(x / 3), y, 404) - 0.5) * 18 * contrast;
          const fine = (hash2d(x, y, 409) - 0.5) * 8 * contrast;
          const seamDelta = isHorizontalSeam || isVerticalSeam ? -34 : isHighlightRow ? 12 : 0;
          const r = clampByte(194 + grain + fine + seamDelta);
          const g = clampByte(158 + (grain + fine) * 0.84 + seamDelta * 0.82);
          const b = clampByte(102 + (grain + fine) * 0.64 + seamDelta * 0.62);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );
  materials.set(BlockType.OAK_PLANKS, oakPlanksMat);

  // 6. OAK LOG (Authentic Minecraft vertical ridged bark + bright concentric oak rings top)
  materials.set(
    BlockType.OAK_LOG,
    reg(
      createPixelTexture((ctx) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const ridge = hash2d(x, Math.floor(y / 3), 505);
            const knot = hash2d(x, y, 509);
            const stripe =
              ((x % 3 === 0 ? -16 : x % 3 === 1 ? 10 : -2) +
                (ridge - 0.5) * 22 +
                (knot - 0.5) * 10) *
              contrast;
            const r = clampByte(108 + stripe);
            const g = clampByte(85 + stripe * 0.82);
            const b = clampByte(51 + stripe * 0.6);
            ctx.fillStyle = `rgb(${r},${g},${b})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
    ),
  );

  const oakLogTopMaterial = reg(
    createPixelTexture((ctx) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const dist = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
          const jitter = (hash2d(x, y, 515) - 0.5) * 12;
          if (dist >= 6.5) {
            ctx.fillStyle = `rgb(${clampByte(104 + jitter)},${clampByte(82 + jitter * 0.8)},${clampByte(50 + jitter * 0.6)})`;
          } else {
            const ring = Math.floor(dist) % 2 === 0 ? 14 : -10;
            ctx.fillStyle = `rgb(${clampByte(180 + ring + jitter)},${clampByte(146 + ring + jitter * 0.8)},${clampByte(92 + ring + jitter * 0.6)})`;
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 7. WOOL (Authentic classic Minecraft 1.8.9 soft woven wool — seamless without dark grid lines)
  const woolMaterial = reg(
    createPixelTexture((ctx) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const weave = ((x + y) % 2 === 0 ? 5 : -5) * contrast;
          const tuft =
            (hash2d(Math.floor(x / 2), Math.floor(y / 2), 606) - 0.5) * 14 * contrast;
          const fine = (hash2d(x, y, 612) - 0.5) * 10 * contrast;
          const subtleEdge = x === 0 || y === 0 ? 5 : x === 15 || y === 15 ? -7 : 0;
          const c = clampByte(242 + weave + tuft + fine + subtleEdge);
          ctx.fillStyle = `rgb(${c},${c},${c})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
    { color: 0xffffff },
  );
  materials.set(BlockType.WOOL, woolMaterial);

  // 8. TERRACOTTA / HARDENED CLAY (Clean matte clay with 1px PvP border)
  materials.set(
    BlockType.TERRACOTTA,
    reg(
      createPixelTexture((ctx) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const border = x === 0 || y === 0 ? 12 : x === 15 || y === 15 ? -16 : 0;
            const v = (hash2d(x, y, 707) - 0.5) * 14 * contrast + border;
            const c = clampByte(208 + v);
            ctx.fillStyle = `rgb(${c},${clampByte(c * 0.85)},${clampByte(c * 0.78)})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
      { color: 0xffffff },
    ),
  );

  // 9. BLAST-PROOF GLASS (Authentic 1.8.9 pixel glass frame + diagonal shine)
  const glassMaterial = reg(
    createPixelTexture((ctx) => {
      ctx.clearRect(0, 0, 16, 16);
      ctx.fillStyle = 'rgba(180, 228, 255, 0.18)';
      ctx.fillRect(1, 1, 14, 14);
      // 1px outer pixel frame
      ctx.fillStyle = '#D8F3FF';
      ctx.fillRect(0, 0, 16, 1);
      ctx.fillRect(0, 15, 16, 1);
      ctx.fillRect(0, 0, 1, 16);
      ctx.fillRect(15, 0, 1, 16);
      // Diagonal pixel glint
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(2, 2, 2, 1);
      ctx.fillRect(2, 3, 1, 2);
      ctx.fillRect(4, 4, 1, 1);
      ctx.fillRect(11, 11, 2, 1);
      ctx.fillRect(12, 10, 1, 2);
    }),
    { transparent: true, opacity: 0.78, alphaTest: 0.05, depthWrite: false },
  );
  materials.set(BlockType.GLASS, glassMaterial);

  // 10. END STONE (Crisp 16x16 Minecraft 1.8.9 pale yellow End Stone cobble grid)
  const endStoneMat = reg(
    createPixelTexture((ctx) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const cell = hash2d(Math.floor(x / 2), Math.floor(y / 2), 808);
          const fine = hash2d(x, y, 809);
          const isCrater = cell > 0.66 || (fine > 0.8 && (x + y) % 3 === 0);
          const border = x === 0 || y === 0 ? 10 : x === 15 || y === 15 ? -14 : 0;
          const r = (isCrater ? 194 : 232) + border;
          const g = (isCrater ? 196 : 234) + border;
          const b = (isCrater ? 142 : 178) + border;
          const jitter = Math.round((fine - 0.5) * 10);
          ctx.fillStyle = `rgb(${clampByte(r + jitter)},${clampByte(g + jitter)},${clampByte(b + jitter)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );
  materials.set(BlockType.END_STONE, endStoneMat);

  // 11. OBSIDIAN (Deep dark purple-black volcanic glass with violet crystal flecks)
  materials.set(
    BlockType.OBSIDIAN,
    reg(
      createPixelTexture((ctx) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const h = hash2d(x, y, 909);
            const border = x === 0 || y === 0 ? 12 : x === 15 || y === 15 ? -8 : 0;
            const shard = (h > 0.78 ? 30 : h < 0.25 ? -8 : 8) + border;
            const r = clampByte(22 + shard * 0.75);
            const g = clampByte(16 + shard * 0.4);
            const b = clampByte(38 + shard * 1.35);
            ctx.fillStyle = `rgb(${r},${g},${b})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
    ),
  );

  // 12. LADDER
  materials.set(
    BlockType.LADDER,
    reg(
      createPixelTexture((ctx) => {
        ctx.clearRect(0, 0, 16, 16);
        ctx.fillStyle = '#785532';
        ctx.fillRect(2, 0, 2, 16);
        ctx.fillRect(12, 0, 2, 16);
        for (const y of [1, 5, 9, 13]) {
          ctx.fillStyle = '#AC8654';
          ctx.fillRect(1, y, 14, 2);
          ctx.fillStyle = '#6A4B2B';
          ctx.fillRect(1, y + 2, 14, 1);
        }
      }),
      { transparent: true, alphaTest: 0.5, side: THREE.DoubleSide },
    ),
  );

  // 13. RESOURCE BLOCKS (Iron, Gold, Diamond, Emerald)
  const metalSpecs: [BlockType, string, string, string][] = [
    [BlockType.IRON_BLOCK, '#DCDCDC', '#FFFFFF', '#A8A8A8'],
    [BlockType.GOLD_BLOCK, '#F9D824', '#FFF588', '#C6920A'],
    [BlockType.DIAMOND_BLOCK, '#62EDE6', '#B8FFF9', '#2CB5AF'],
    [BlockType.EMERALD_BLOCK, '#2AD65F', '#86FFAB', '#118C38'],
  ];
  for (const [bType, baseHex, hiHex, loHex] of metalSpecs) {
    materials.set(
      bType,
      reg(
        createPixelTexture((ctx) => {
          ctx.fillStyle = baseHex;
          ctx.fillRect(0, 0, 16, 16);
          // Outer dark border
          ctx.fillStyle = loHex;
          ctx.fillRect(0, 0, 16, 1);
          ctx.fillRect(0, 0, 1, 16);
          ctx.fillRect(0, 15, 16, 1);
          ctx.fillRect(15, 0, 1, 16);
          // Inner bevel highlight
          ctx.fillStyle = hiHex;
          ctx.fillRect(1, 1, 14, 2);
          ctx.fillRect(1, 1, 2, 14);
          // Inner bevel shadow
          ctx.fillStyle = loHex;
          ctx.fillRect(1, 13, 14, 2);
          ctx.fillRect(13, 1, 2, 14);
          // Diagonal shine stripe
          ctx.fillStyle = hiHex;
          for (let i = 4; i < 11; i++) {
            ctx.fillRect(i, 15 - i, 2, 1);
          }
        }),
      ),
    );
  }

  // 14. SANDSTONE (Side with top chiseled band + Smooth Top)
  const drawSandstoneTop = (ctx: CanvasRenderingContext2D) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const v = (hash2d(x, y, 1230) - 0.5) * 18 * contrast;
        ctx.fillStyle = `rgb(${clampByte(222 + v)},${clampByte(206 + v)},${clampByte(158 + v)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  };
  const sandstoneTopMaterial = reg(createPixelTexture(drawSandstoneTop));

  materials.set(
    BlockType.SANDSTONE,
    reg(
      createPixelTexture((ctx) => {
        drawSandstoneTop(ctx);
        // Classic Minecraft sandstone top brick band
        ctx.fillStyle = '#B8A472';
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 4, 16, 1);
        ctx.fillStyle = '#EFE3B2';
        ctx.fillRect(0, 1, 16, 3);
        ctx.fillStyle = '#C4B07B';
        ctx.fillRect(7, 1, 1, 3);
        ctx.fillRect(15, 1, 1, 3);
      }),
    ),
  );

  // 15. PRISMARINE, QUARTZ, LEAVES
  materials.set(
    BlockType.PRISMARINE,
    reg(
      createPixelTexture((ctx) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const v = (hash2d(x, y, 1340) - 0.5) * 32 * contrast;
            const crack = (x + y * 2) % 7 === 0 ? -18 : 0;
            ctx.fillStyle = `rgb(${clampByte(76 + v + crack)},${clampByte(154 + v + crack)},${clampByte(142 + v + crack)})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
    ),
  );

  materials.set(
    BlockType.QUARTZ,
    reg(
      createPixelTexture((ctx) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const border = x === 0 || y === 0 ? 6 : x === 15 || y === 15 ? -10 : 0;
            const v = (hash2d(x, y, 1450) - 0.5) * 10 * contrast + border;
            const c = clampByte(236 + v);
            ctx.fillStyle = `rgb(${c},${c - 3},${c - 8})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
    ),
  );

  materials.set(
    BlockType.LEAVES,
    reg(
      createPixelTexture((ctx) => {
        // Authentic sunlit Minecraft Oak Leaves: bright Plains foliage clusters + crisp shadowed pores
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const h = hash2d(x, y, 1560);
            const cluster = hash2d(Math.floor((x + y) / 3), Math.floor((y - x + 16) / 3), 1569);
            const isCavity = (h < 0.17 && cluster < 0.52) || ((x * 5 + y * 7) % 15 === 0);
            if (isCavity) {
              ctx.fillStyle = '#285A1A';
            } else {
              const lift = h > 0.72 ? 24 : cluster > 0.60 ? 14 : -6;
              ctx.fillStyle = `rgb(${clampByte(84 + lift * 0.7)},${clampByte(162 + lift)},${clampByte(52 + lift * 0.5)})`;
            }
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
    ),
  );

  // 15b. SPONGE (Authentic 1.8.9 yellow sponge with dark olive pores)
  materials.set(
    BlockType.SPONGE,
    reg(
      createPixelTexture((ctx) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const h = hash2d(x, y, 1670);
            const isPore = h < 0.22 && x > 0 && x < 15 && y > 0 && y < 15;
            const border = x === 0 || y === 0 ? 12 : x === 15 || y === 15 ? -14 : 0;
            if (isPore) {
              ctx.fillStyle = '#8F8424';
            } else {
              const v = (h - 0.5) * 18 + border;
              ctx.fillStyle = `rgb(${clampByte(216 + v)},${clampByte(204 + v)},${clampByte(74 + v)})`;
            }
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
    ),
  );

  // 16. BED & TNT TEXTURES
  const bedBlanketMaterial = reg(
    createPixelTexture((ctx) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const weave = (x + y) % 2 === 0 ? 6 : -6;
          const trim = y >= 13 ? -22 : 0;
          const c = clampByte(235 + weave + trim);
          ctx.fillStyle = `rgb(${c},${c},${c})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  const bedPillowMaterial = reg(
    createPixelTexture((ctx) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const edge = x === 0 || y === 0 || x === 15 || y === 15 ? -18 : 0;
          const c = clampByte(244 + edge);
          ctx.fillStyle = `rgb(${c},${c},${c + 2})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  const bedWoodMaterial = materials.get(BlockType.OAK_PLANKS)!;

  const tntSideMaterial = reg(
    createPixelTexture((ctx) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const stick = x % 4 === 0 ? -18 : 0;
          if (y >= 5 && y <= 10) {
            ctx.fillStyle = '#F2F2F2';
          } else {
            ctx.fillStyle = `rgb(${clampByte(212 + stick)},${clampByte(42 + stick * 0.3)},${clampByte(32 + stick * 0.3)})`;
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Pixel "TNT" lettering across white band
      ctx.fillStyle = '#111111';
      // T
      ctx.fillRect(2, 6, 3, 1);
      ctx.fillRect(3, 7, 1, 3);
      // N
      ctx.fillRect(6, 6, 1, 4);
      ctx.fillRect(7, 7, 1, 1);
      ctx.fillRect(8, 8, 1, 1);
      ctx.fillRect(9, 6, 1, 4);
      // T
      ctx.fillRect(11, 6, 3, 1);
      ctx.fillRect(12, 7, 1, 3);
    }),
  );

  const tntTopMaterial = reg(
    createPixelTexture((ctx) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const fuse = x >= 6 && x <= 9 && y >= 6 && y <= 9;
          ctx.fillStyle = fuse ? '#2B2B2B' : (x + y) % 2 === 0 ? '#D92B2B' : '#B82020';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 17. STONE BRICKS (Authentic 16x16 Minecraft 1.8.9 carved gray masonry bricks)
  materials.set(
    BlockType.STONE_BRICKS,
    reg(
      createPixelTexture((ctx) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const isHorizMortar = y === 0 || y === 8;
            const isVertMortar = (y < 8 && x === 0) || (y >= 8 && x === 8);
            const isHi = y === 1 || y === 9 || (y < 8 && x === 1) || (y >= 8 && x === 9);
            const isLo = y === 7 || y === 15 || (y < 8 && x === 15) || (y >= 8 && x === 7);
            const n = (hash2d(x, y, 2301) - 0.5) * 14 * contrast;
            let base = isPastel ? 150 : 132;
            if (isHorizMortar || isVertMortar) base = 76;
            else if (isHi) base += 18;
            else if (isLo) base -= 16;
            const c = clampByte(base + n);
            ctx.fillStyle = `rgb(${c},${c},${c + 2})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
    ),
  );

  // 18. COBBLESTONE (Authentic 16x16 Minecraft interlocking stone pebbles)
  materials.set(
    BlockType.COBBLESTONE,
    reg(
      createPixelTexture((ctx) => {
        const mortar = [
          '1111111011111110',
          '1222220122222201',
          '1233220123322011',
          '1222201122220122',
          '0000012200001232',
          '1222012322201222',
          '1232012222200000',
          '1222000000012221',
          '0001222222012321',
          '2201233222012221',
          '3201222220100000',
          '2200000001222220',
          '0122222012332220',
          '1233222012222201',
          '1222220100000012',
          '0000001222222012',
        ];
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const code = mortar[y][x];
            const n = (hash2d(x, y, 2401) - 0.5) * 12 * contrast;
            const base = code === '0' ? 74 : code === '1' ? 108 : code === '2' ? 132 : 158;
            const c = clampByte(base + n);
            ctx.fillStyle = `rgb(${c},${c},${c})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
    ),
  );

  // 19. GLOWSTONE (Warm golden crystal lantern block)
  materials.set(
    BlockType.GLOWSTONE,
    reg(
      createPixelTexture((ctx) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const v = hash2d(Math.floor(x / 2), Math.floor(y / 2), 2501);
            const f = hash2d(x, y, 2502);
            const border = x === 0 || y === 0 || x === 15 || y === 15;
            if (border || v < 0.22) {
              ctx.fillStyle = '#996C2E';
            } else if (v > 0.72 || f > 0.85) {
              ctx.fillStyle = '#FFF7C2';
            } else if (v > 0.45) {
              ctx.fillStyle = '#F7C948';
            } else {
              ctx.fillStyle = '#D19334';
            }
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
      { emissive: new THREE.Color('#6E4C14'), emissiveIntensity: 0.75 },
    ),
  );

  // 20. TEAM CHEST (Authentic Oak Minecraft Chest sides, top & latch front)
  const drawWoodChestBase = (ctx: CanvasRenderingContext2D, withLidSeam: boolean, withLatch: boolean) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const edge = x === 0 || x === 15 || y === 0 || y === 15;
        const inner = x === 1 || x === 14 || y === 1 || y === 14;
        const n = (hash2d(x, Math.floor(y / 2), 2601) - 0.5) * 16;
        if (edge) {
          ctx.fillStyle = '#3B250E';
        } else if (inner) {
          ctx.fillStyle = '#6E471B';
        } else if (withLidSeam && y === 5) {
          ctx.fillStyle = '#2B1908';
        } else {
          ctx.fillStyle = `rgb(${clampByte(178 + n)},${clampByte(126 + n * 0.7)},${clampByte(48 + n * 0.4)})`;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
    if (withLatch) {
      ctx.fillStyle = '#3D3D3D';
      ctx.fillRect(6, 4, 4, 5);
      ctx.fillStyle = '#E6D690';
      ctx.fillRect(7, 5, 2, 3);
    }
  };
  const chestSideMat = reg(createPixelTexture((ctx) => drawWoodChestBase(ctx, true, false)));
  const chestFrontMaterial = reg(createPixelTexture((ctx) => drawWoodChestBase(ctx, true, true)));
  const chestTopMaterial = reg(createPixelTexture((ctx) => drawWoodChestBase(ctx, false, false)));
  materials.set(BlockType.CHEST, chestSideMat);

  // 21. ENDER CHEST (Obsidian-Teal Minecraft Ender Chest with glowing latch)
  const drawEnderChestBase = (ctx: CanvasRenderingContext2D, withLidSeam: boolean, withLatch: boolean) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const edge = x === 0 || x === 15 || y === 0 || y === 15;
        const inner = x === 1 || x === 14 || y === 1 || y === 14;
        const n = (hash2d(x, y, 2701) - 0.5) * 14;
        if (edge) {
          ctx.fillStyle = '#0D1719';
        } else if (inner) {
          ctx.fillStyle = '#1E3C3C';
        } else if (withLidSeam && y === 5) {
          ctx.fillStyle = '#091214';
        } else {
          const glow = hash2d(x, y, 2705) > 0.88;
          ctx.fillStyle = glow
            ? '#3CE6C8'
            : `rgb(${clampByte(24 + n)},${clampByte(54 + n)},${clampByte(56 + n)})`;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
    if (withLatch) {
      ctx.fillStyle = '#1B2A2B';
      ctx.fillRect(6, 4, 4, 5);
      ctx.fillStyle = '#55FFD8';
      ctx.fillRect(7, 5, 2, 3);
    }
  };
  const enderChestSideMat = reg(
    createPixelTexture((ctx) => drawEnderChestBase(ctx, true, false)),
    { emissive: new THREE.Color('#0E3B36'), emissiveIntensity: 0.4 },
  );
  const enderChestFrontMaterial = reg(
    createPixelTexture((ctx) => drawEnderChestBase(ctx, true, true)),
    { emissive: new THREE.Color('#134D45'), emissiveIntensity: 0.5 },
  );
  const enderChestTopMaterial = reg(
    createPixelTexture((ctx) => drawEnderChestBase(ctx, false, false)),
    { emissive: new THREE.Color('#0E3B36'), emissiveIntensity: 0.4 },
  );
  materials.set(BlockType.ENDER_CHEST, enderChestSideMat);

  // 22. POPPY FLOWER (Cutout transparent 16x16 classic Minecraft Red Poppy)
  const makePlantMat = (grid: string[], palette: Record<string, string>) =>
    reg(
      createPixelTexture((ctx) => {
        ctx.clearRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          const row = grid[y] || '';
          for (let x = 0; x < 16; x++) {
            const ch = row[x];
            if (!ch || ch === '.') continue;
            ctx.fillStyle = palette[ch] || '#FFFFFF';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }),
      { transparent: true, alphaTest: 0.5, side: THREE.DoubleSide },
    );

  materials.set(
    BlockType.POPPY,
    makePlantMat(
      [
        '................',
        '................',
        '................',
        '......RRRR......',
        '.....RHHHHR.....',
        '....RRHKKHRR....',
        '....RRKKKKRR....',
        '.....RRRRRR.....',
        '......GGGG......',
        '.......GG.......',
        '.....L.GG.L.....',
        '......LGG.......',
        '.......GG.L.....',
        '.......GGL......',
        '.......GG.......',
        '.......GG.......',
      ],
      { R: '#D92626', H: '#FF5252', K: '#3D0F0F', G: '#2E7D32', L: '#4CAF50' },
    ),
  );

  // 23. DANDELION FLOWER (Cutout transparent 16x16 classic Minecraft Yellow Dandelion)
  materials.set(
    BlockType.DANDELION,
    makePlantMat(
      [
        '................',
        '................',
        '................',
        '................',
        '.....YYYYYY.....',
        '....YHHHHHHY....',
        '....YHYOOYHY....',
        '.....YYYYYY.....',
        '......GGGG......',
        '.......GG.......',
        '......LGG.......',
        '.......GGL......',
        '......LGG.......',
        '.......GG.......',
        '.......GG.......',
        '.......GG.......',
      ],
      { Y: '#FACC15', H: '#FEF08A', O: '#CA8A04', G: '#2E7D32', L: '#52B748' },
    ),
  );

  // 24. TALL GRASS (Cutout transparent 16x16 lush Minecraft grass blades)
  materials.set(
    BlockType.TALL_GRASS,
    makePlantMat(
      [
        '................',
        '................',
        '................',
        '................',
        '...L......H.....',
        '...G..H...G..L..',
        '..LG..G..LG..G..',
        '..GG..GL.GG.LG..',
        '.LGG.LGG.GG.GG..',
        '.GGG.GGG.GGLGG..',
        '.GGGGGGGGGGGGG..',
        '.DDDGGGDGGGGDD..',
        '..DGGGDGGGDGG...',
        '..DGGGGGGGGGG...',
        '..DDGGDGGDDGG...',
        '..DDDDDDDDDDD...',
      ],
      { H: '#7ED957', L: '#5EC446', G: '#46A635', D: '#2F7D24' },
    ),
  );

  // 25. 10 BLOCK-BREAKING CRACK STAGES (Authentic pixel fracture web)
  const crackMaterials: THREE.MeshBasicMaterial[] = [];
  for (let stage = 0; stage < 10; stage++) {
    const tex = createPixelTexture((ctx) => {
      ctx.clearRect(0, 0, 16, 16);
      ctx.fillStyle = 'rgba(15, 15, 15, 0.78)';
      const reach = Math.min(7, Math.floor((stage + 1) * 0.75));
      for (let b = 0; b < stage + 3; b++) {
        const angle = (b * 2.39996) % (Math.PI * 2);
        for (let r = 1; r <= reach; r++) {
          const px = clampByte(Math.round(8 + Math.cos(angle + r * 0.25) * r));
          const py = clampByte(Math.round(8 + Math.sin(angle - r * 0.2) * r));
          ctx.fillRect(px, py, 1, 1);
          if (stage >= 5 && r % 2 === 0) {
            ctx.fillRect(px + 1, py, 1, 1);
          }
        }
      }
    });
    textures.push(tex);
    crackMaterials.push(
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
  }

  const getFaceMaterial = (bType: BlockType, normalY: number): THREE.MeshLambertMaterial => {
    if (bType === BlockType.GRASS) {
      if (normalY > 0.5) return grassTopMat;
      if (normalY < -0.5) return dirtMat;
      return grassSideMaterial;
    }
    if (bType === BlockType.OAK_LOG) {
      if (Math.abs(normalY) > 0.5) return oakLogTopMaterial;
      return materials.get(BlockType.OAK_LOG)!;
    }
    if (bType === BlockType.SANDSTONE) {
      if (Math.abs(normalY) > 0.5) return sandstoneTopMaterial;
      return materials.get(BlockType.SANDSTONE)!;
    }
    return materials.get(bType) ?? woolMaterial;
  };

  const getCubeMaterials = (
    bType: BlockType,
    teamHex?: string,
  ): THREE.MeshLambertMaterial[] => {
    // BoxGeometry face order: +X, -X, +Y (Top), -Y (Bottom), +Z, -Z
    const faces = [0, 0, 1, -1, 0, 0];
    return faces.map((ny) => {
      const m = getFaceMaterial(bType, ny).clone();
      if (
        teamHex &&
        (bType === BlockType.WOOL || bType === BlockType.TERRACOTTA)
      ) {
        m.color.set(teamHex);
      }
      return m;
    });
  };

  return {
    materials,
    grassSideMaterial,
    oakLogTopMaterial,
    sandstoneTopMaterial,
    woolMaterial,
    glassMaterial,
    bedBlanketMaterial,
    bedPillowMaterial,
    bedWoodMaterial,
    tntSideMaterial,
    tntTopMaterial,
    chestFrontMaterial,
    chestTopMaterial,
    enderChestFrontMaterial,
    enderChestTopMaterial,
    crackMaterials,
    getFaceMaterial,
    getCubeMaterials,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      extraMaterials.forEach((m) => m.dispose());
      crackMaterials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Generates authentic 8x8 / 8x12 Minecraft 1.8.9 pixel-art character materials for:
 * - 'steve' (Classic Steve: brown hair, tan skin, cyan shirt #00AAAA, indigo jeans #3B3B8F)
 * - 'alex' (Classic Alex: ginger hair, olive tunic #5B8731, brown boots)
 * - 'techno' (Crown Legend: golden jewel crown, pink pig face, royal red cape/tunic)
 * - 'sweat_hoodie' (Ranked Sweat: dark bangs, crimson/black hoodie, fingerless PvP gloves)
 * - 'diamond_knight' (Diamond Knight: cyan visor helm, crusader plate armor)
 * - 'enderman' (Void Enderman: obsidian skin, glowing purple eyes #E879F9)
 * - Villager NPCs (Shopkeeper & Team Upgrades)
 */
export function createMinecraftCharacterMaterials(
  teamHex: string,
  isNpc = false,
  isUpgradeNpc = false,
  skinId: SkinId = 'steve',
): {
  headMaterials: THREE.MeshLambertMaterial[];
  torsoMaterial: THREE.MeshLambertMaterial;
  armMaterial: THREE.MeshLambertMaterial;
  legMaterial: THREE.MeshLambertMaterial;
} {
  const skinMeta =
    SKIN_CATALOG.find((s) => s.id === skinId) ?? SKIN_CATALOG[0];

  const hairCol = isNpc
    ? isUpgradeNpc
      ? '#1E3A5F'
      : '#4A321F'
    : skinMeta.hairColor;
  const skinCol = isNpc ? '#C89D7C' : skinMeta.skinTone;
  const skinShadow = isNpc ? '#B08565' : shadeHex(skinCol, -24);
  const shirtCol = isNpc
    ? isUpgradeNpc
      ? '#2E6F95'
      : '#7A4928'
    : skinMeta.shirtColor;
  const pantsCol = isNpc ? '#2E2218' : skinMeta.pantsColor;

  // Front face of head (8x8 pixel grid scaled to 16x16)
  const headFront = new THREE.MeshLambertMaterial({
    map: createPixelTexture((ctx) => {
      ctx.fillStyle = skinCol;
      ctx.fillRect(0, 0, 16, 16);

      if (isNpc) {
        // Authentic Minecraft Villager head: tall brow, heavy unibrow, emerald-green eyes, skin tones
        ctx.fillStyle = '#B88967';
        ctx.fillRect(0, 0, 16, 4);
        ctx.fillStyle = '#9D7153';
        ctx.fillRect(0, 0, 16, 1);
        // Classic Villager thick unibrow
        ctx.fillStyle = '#2B1B0F';
        ctx.fillRect(1, 5, 14, 2);
        // Classic Villager eyes (white sclera + emerald-green iris)
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(2, 7, 4, 2);
        ctx.fillRect(10, 7, 4, 2);
        ctx.fillStyle = isUpgradeNpc ? '#16A34A' : '#10B981';
        ctx.fillRect(4, 7, 2, 2);
        ctx.fillRect(10, 7, 2, 2);
        // Subtle shadow behind 3D villager nose + mouth line
        ctx.fillStyle = '#9E7152';
        ctx.fillRect(6, 9, 4, 4);
        ctx.fillStyle = '#6E4A32';
        ctx.fillRect(5, 13, 6, 1);
        return;
      }

      if (skinId === 'techno') {
        // Golden Royal Crown with Gems
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(0, 0, 16, 4);
        ctx.fillStyle = '#EAB308';
        ctx.fillRect(0, 3, 16, 1);
        // Gems (Ruby, Emerald, Diamond)
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(7, 1, 2, 2);
        ctx.fillStyle = '#10B981';
        ctx.fillRect(2, 1, 2, 2);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(12, 1, 2, 2);
        // Pig Eyes on outer edges
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 8, 2, 2);
        ctx.fillRect(14, 8, 2, 2);
        ctx.fillStyle = '#111827';
        ctx.fillRect(2, 8, 2, 2);
        ctx.fillRect(12, 8, 2, 2);
        // 3D Pig Snout
        ctx.fillStyle = '#F9A8D4';
        ctx.fillRect(4, 9, 8, 5);
        ctx.fillStyle = '#9D174D';
        ctx.fillRect(5, 11, 2, 2);
        ctx.fillRect(9, 11, 2, 2);
        return;
      }

      if (skinId === 'diamond_knight') {
        // Full Diamond Crusader Helmet
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#7DD3FC';
        ctx.fillRect(2, 0, 12, 2);
        ctx.fillStyle = '#0284C7';
        ctx.fillRect(0, 4, 16, 2);
        // Dark T-Visor
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(2, 7, 12, 3);
        ctx.fillRect(6, 7, 4, 8);
        // Glowing Cyan Eyes inside visor
        ctx.fillStyle = '#A5F3FC';
        ctx.fillRect(3, 8, 3, 1);
        ctx.fillRect(10, 8, 3, 1);
        return;
      }

      if (skinId === 'enderman') {
        // Pitch black obsidian head + glowing purple Ender eyes
        ctx.fillStyle = '#111115';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#1F1F28';
        ctx.fillRect(2, 2, 4, 2);
        ctx.fillRect(10, 4, 4, 2);
        ctx.fillStyle = '#F5D0FE';
        ctx.fillRect(1, 8, 5, 2);
        ctx.fillRect(10, 8, 5, 2);
        ctx.fillStyle = '#D946EF';
        ctx.fillRect(2, 8, 3, 2);
        ctx.fillRect(11, 8, 3, 2);
        return;
      }

      // Classic Steve, Alex, or Ranked Sweat
      ctx.fillStyle = hairCol;
      ctx.fillRect(0, 0, 16, 4);
      ctx.fillRect(0, 4, 2, 4);
      ctx.fillRect(14, 4, 2, 4);
      if (skinId === 'alex') {
        // Alex side bangs
        ctx.fillRect(2, 4, 4, 2);
        ctx.fillRect(12, 4, 4, 4);
      } else if (skinId === 'sweat_hoodie') {
        // E-Boy bangs sweeping across forehead
        ctx.fillRect(2, 4, 12, 3);
        ctx.fillRect(2, 7, 4, 2);
      }

      // Eyes (2x2 whites + 2x2 pupils)
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(2, 8, 4, 2);
      ctx.fillRect(10, 8, 4, 2);
      ctx.fillStyle = skinMeta.eyeColor;
      ctx.fillRect(4, 8, 2, 2);
      ctx.fillRect(10, 8, 2, 2);

      // Nose & Iconic Steve Beard / Mouth
      ctx.fillStyle = skinShadow;
      ctx.fillRect(6, 10, 4, 2);
      if (skinId === 'steve') {
        // Classic Steve brown goatee/mouth
        ctx.fillStyle = '#6E3F28';
        ctx.fillRect(4, 12, 8, 2);
        ctx.fillRect(4, 10, 2, 2);
        ctx.fillRect(10, 10, 2, 2);
      } else {
        ctx.fillStyle = '#9A5B42';
        ctx.fillRect(6, 12, 4, 2);
      }
    }),
  });

  const headSide = new THREE.MeshLambertMaterial({
    map: createPixelTexture((ctx) => {
      ctx.fillStyle = skinCol;
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = hairCol;
      ctx.fillRect(0, 0, 16, 6);
      ctx.fillRect(0, 6, 6, 4);
      if (!isNpc) {
        ctx.fillStyle = teamHex;
        ctx.fillRect(0, 2, 16, 2);
      }
    }),
  });

  const headBack = new THREE.MeshLambertMaterial({
    map: createPixelTexture((ctx) => {
      ctx.fillStyle = hairCol;
      ctx.fillRect(0, 0, 16, 12);
      ctx.fillStyle = skinCol;
      ctx.fillRect(0, 12, 16, 4);
      if (!isNpc) {
        ctx.fillStyle = teamHex;
        ctx.fillRect(0, 2, 16, 2);
      }
    }),
  });

  const headTop = new THREE.MeshLambertMaterial({
    map: createPixelTexture((ctx) => {
      ctx.fillStyle = hairCol;
      ctx.fillRect(0, 0, 16, 16);
    }),
  });

  // Torso (Combines iconic skin shirt/coat with team Bedwars chest trim, or Villager Robe + Apron)
  const torsoMaterial = new THREE.MeshLambertMaterial({
    map: createPixelTexture((ctx) => {
      ctx.fillStyle = shirtCol;
      ctx.fillRect(0, 0, 16, 16);
      if (isNpc) {
        // Authentic Minecraft Villager Robe & Apron
        ctx.fillStyle = isUpgradeNpc ? '#F8FAFC' : '#5B341B';
        ctx.fillRect(3, 1, 10, 14);
        ctx.fillStyle = isUpgradeNpc ? '#38BDF8' : '#D97706';
        ctx.fillRect(6, 0, 4, 15);
        // Villager brown leather sash & emerald/gold clasp
        ctx.fillStyle = '#2B1B0F';
        ctx.fillRect(0, 11, 16, 2);
        ctx.fillStyle = isUpgradeNpc ? '#55FFFF' : '#55FF55';
        ctx.fillRect(6, 11, 4, 2);
        return;
      }
      // Team-colored shoulder pauldrons & Bedwars sash so team is unmistakable while preserving Steve's cyan shirt
      ctx.fillStyle = teamHex;
      ctx.fillRect(0, 0, 4, 5);
      ctx.fillRect(12, 0, 4, 5);
      ctx.fillRect(4, 9, 8, 3);
      // Collar & Neckline
      ctx.fillStyle = skinCol;
      ctx.fillRect(5, 0, 6, 2);
      ctx.fillStyle = shadeHex(shirtCol, -28);
      ctx.fillRect(0, 12, 16, 4);
      // Belt buckle
      ctx.fillStyle = '#2B2B2B';
      ctx.fillRect(0, 13, 16, 2);
      ctx.fillStyle = '#E5CC22';
      ctx.fillRect(6, 13, 4, 2);
    }),
  });

  // Arm (Top half iconic skin sleeve, bottom half pixel skin + wrist shading / fingerless glove)
  const armMaterial = new THREE.MeshLambertMaterial({
    map: createPixelTexture((ctx) => {
      ctx.fillStyle = shirtCol;
      ctx.fillRect(0, 0, 16, 6);
      ctx.fillStyle = isNpc ? shadeHex(shirtCol, -25) : teamHex;
      ctx.fillRect(0, 5, 16, 2);
      ctx.fillStyle = skinCol;
      ctx.fillRect(0, 7, 16, 9);
      if (skinId === 'sweat_hoodie' && !isNpc) {
        // Fingerless black PvP glove on hand
        ctx.fillStyle = '#18181B';
        ctx.fillRect(0, 11, 16, 3);
      }
      ctx.fillStyle = skinShadow;
      ctx.fillRect(0, 14, 16, 2);
    }),
  });

  // Leg (Iconic Steve indigo jeans / skin trousers + boots)
  const legMaterial = new THREE.MeshLambertMaterial({
    map: createPixelTexture((ctx) => {
      ctx.fillStyle = pantsCol;
      ctx.fillRect(0, 0, 16, 11);
      ctx.fillStyle = shadeHex(pantsCol, -20);
      ctx.fillRect(0, 9, 16, 2);
      ctx.fillStyle = '#4B5563';
      ctx.fillRect(0, 11, 16, 5);
      ctx.fillStyle = '#1F2937';
      ctx.fillRect(0, 14, 16, 2);
    }),
  });

  // BoxGeometry order: +X (right), -X (left), +Y (top), -Y (bottom), +Z (front), -Z (back)
  const headMaterials = [headSide, headSide, headTop, headTop, headFront, headBack];
  return { headMaterials, torsoMaterial, armMaterial, legMaterial };
}

/**
 * Renders a crisp 2D pixel-art character portrait (head + torso + arms + sword) onto an HTML5 Canvas
 * for the Title Screen Skin Locker and HUD Scoreboard!
 */
export function drawSkinAvatarCanvas(
  canvas: HTMLCanvasElement,
  skinId: SkinId,
  teamHex = '#EF4444',
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const meta = SKIN_CATALOG.find((s) => s.id === skinId) ?? SKIN_CATALOG[0];
  const scale = Math.max(1, Math.floor(Math.min(canvas.width, canvas.height) / 16));
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * scale, y * scale, w * scale, h * scale);
  };

  // Head (8x8 centered at x=4..12, y=1..9)
  px(4, 1, 8, 8, meta.skinTone);
  if (skinId === 'techno') {
    px(4, 1, 8, 2, '#FACC15');
    px(5, 1, 1, 1, '#10B981');
    px(7, 1, 2, 1, '#EF4444');
    px(10, 1, 1, 1, '#38BDF8');
    px(4, 5, 1, 1, '#FFFFFF');
    px(5, 5, 1, 1, '#111827');
    px(11, 5, 1, 1, '#FFFFFF');
    px(10, 5, 1, 1, '#111827');
    px(6, 5, 4, 3, '#F9A8D4');
    px(6, 6, 1, 1, '#9D174D');
    px(9, 6, 1, 1, '#9D174D');
  } else if (skinId === 'diamond_knight') {
    px(4, 1, 8, 8, '#38BDF8');
    px(5, 1, 6, 1, '#BAE6FD');
    px(5, 4, 6, 2, '#0F172A');
    px(7, 4, 2, 5, '#0F172A');
    px(5, 5, 2, 1, '#67E8F9');
    px(9, 5, 2, 1, '#67E8F9');
  } else if (skinId === 'enderman') {
    px(4, 1, 8, 8, '#111115');
    px(4, 5, 3, 1, '#F5D0FE');
    px(5, 5, 1, 1, '#D946EF');
    px(9, 5, 3, 1, '#F5D0FE');
    px(10, 5, 1, 1, '#D946EF');
  } else {
    // Hair
    px(4, 1, 8, 2, meta.hairColor);
    px(4, 3, 1, 2, meta.hairColor);
    px(11, 3, 1, 2, meta.hairColor);
    if (skinId === 'sweat_hoodie') {
      px(5, 3, 6, 2, meta.hairColor);
    }
    // Eyes
    px(5, 5, 2, 1, '#FFFFFF');
    px(6, 5, 1, 1, meta.eyeColor);
    px(9, 5, 2, 1, '#FFFFFF');
    px(9, 5, 1, 1, meta.eyeColor);
    // Nose / Steve Beard
    if (skinId === 'steve') {
      px(7, 6, 2, 1, '#A86B49');
      px(6, 7, 4, 1, '#6E3F28');
    } else {
      px(7, 7, 2, 1, '#9A5B42');
    }
  }

  // Torso (x=4..12, y=9..15)
  px(4, 9, 8, 6, meta.shirtColor);
  px(4, 9, 2, 2, teamHex);
  px(10, 9, 2, 2, teamHex);
  px(6, 13, 4, 1, '#E5CC22');

  // Left & Right Arms (x=2..4 and x=12..14)
  px(2, 9, 2, 3, meta.shirtColor);
  px(2, 12, 2, 3, meta.skinTone);
  px(12, 9, 2, 3, meta.shirtColor);
  px(12, 12, 2, 3, meta.skinTone);

  // Mini Diamond Sword in Right Hand
  px(13, 6, 1, 5, '#38BDF8');
  px(12, 10, 3, 1, '#0284C7');
  px(13, 11, 1, 2, '#78350F');
}

/**
 * 16x16 Pixel Sprite Matrices for authentic Minecraft 1.8.9 items & 3D extruded viewmodels!
 * Legend: '.' = transparent, single char mapped via palette.
 */
export function getItemPixelGrid(
  itemId: ItemId,
  isShortSword = false,
): { grid: string[]; palette: Record<string, string> } {
  if (itemId.includes('sword')) {
    const bladePal =
      itemId === 'diamond_sword'
        ? { B: '#33EBCB', H: '#A2FFF7', D: '#1EA696', E: '#0F4D47', G: '#195E56', P: '#22B5A5' }
        : itemId === 'iron_sword'
          ? { B: '#D8D8D8', H: '#FFFFFF', D: '#A8A8A8', E: '#4F4F4F', G: '#5C4426', P: '#C2C2C2' }
          : itemId === 'stone_sword'
            ? { B: '#9A9A9A', H: '#C8C8C8', D: '#767676', E: '#3F3F3F', G: '#5C4426', P: '#888888' }
            : { B: '#9F7C40', H: '#C4A161', D: '#7B5E2A', E: '#3D2B0E', G: '#49361C', P: '#6B4F22' };

    // Authentic Minecraft 1.8.9 16x16 Sword Sprite (exact vanilla silhouette: crisp diagonal blade, crossguard, hilt & pommel)
    const grid = isShortSword
      ? [
          '................',
          '................',
          '................',
          '...........EEE..',
          '..........EHBE..',
          '.........EHBDE..',
          '........EHBDE...',
          '....KK.EHBDE....',
          '....KGGEBDE.....',
          '.....KGGGGK.....',
          '.....KSSGGK.....',
          '....KSSK.KK.....',
          '...KSSK.........',
          '..KPPK..........',
          '..KPK...........',
          '..KK............',
        ]
      : [
          '.............EEE',
          '............EHBE',
          '...........EHBDE',
          '..........EHBDE.',
          '.........EHBDE..',
          '........EHBDE...',
          '.......EHBDE....',
          '....KK.EHBDE....',
          '....KGGEBDE.....',
          '.....KGGGGK.....',
          '.....KSSGGK.....',
          '....KSSK.KK.....',
          '...KSSK.........',
          '..KPPK..........',
          '..KPK...........',
          '..KK............',
        ];
    return {
      grid,
      palette: {
        ...bladePal,
        K: '#261B0A',
        S: '#7A5923',
      },
    };
  }

  if (itemId === 'pickaxe') {
    return {
      grid: [
        '................',
        '.......MMMMM....',
        '......MHHHHHM...',
        '.....MM...SHMM..',
        '..........SSHM..',
        '.........SS..M..',
        '........SS......',
        '.......SS.......',
        '......SS........',
        '.....SS.........',
        '....SS..........',
        '...SS...........',
        '..SS............',
        '.SS.............',
        '................',
        '................',
      ],
      palette: { M: '#6B5230', H: '#BC9862', S: '#87673B' },
    };
  }

  if (itemId === 'axe') {
    return {
      grid: [
        '................',
        '........MMMM....',
        '.......MHHHHM...',
        '......MHHHHM....',
        '......MHHSSM....',
        '.......MMSS.....',
        '........SS......',
        '.......SS.......',
        '......SS........',
        '.....SS.........',
        '....SS..........',
        '...SS...........',
        '..SS............',
        '.SS.............',
        '................',
        '................',
      ],
      palette: { M: '#6B5230', H: '#BC9862', S: '#87673B' },
    };
  }

  if (itemId === 'shears') {
    return {
      grid: [
        '................',
        '.........III....',
        '........IWWWI...',
        '.......IWWWI....',
        '......IWWWI.....',
        '.....IWWWI.III..',
        '.....IIII.IWWWI.',
        '....RR...IWWWI..',
        '...RRR..IWWWI...',
        '...RR...IIII....',
        '......RRRR......',
        '.....RRRR.......',
        '......RR........',
        '................',
        '................',
        '................',
      ],
      palette: { I: '#7A7A7A', W: '#E2E2E2', R: '#B02E26' },
    };
  }

  if (itemId === 'kb_stick') {
    return {
      grid: [
        '................',
        '............EE..',
        '...........ETTE.',
        '..........ETTE..',
        '.........SSSE...',
        '........SSS.....',
        '.......SSS......',
        '......SSS.......',
        '.....SSS........',
        '....SSS.........',
        '...SSS..........',
        '..SSS...........',
        '.SSS............',
        '................',
        '................',
        '................',
      ],
      palette: { S: '#87673B', T: '#C49A5C', E: '#B446FF' },
    };
  }

  if (itemId.includes('bow')) {
    return {
      grid: [
        '.......WWWS.....',
        '.....WW...S.....',
        '....W.....S.....',
        '...W......S.....',
        '..W.......S.....',
        '..W.......S.....',
        '.W........S.....',
        '.W........S.....',
        '.W........S.....',
        '..W.......S.....',
        '..W.......S.....',
        '...W......S.....',
        '....W.....S.....',
        '.....WW...S.....',
        '.......WWWS.....',
        '................',
      ],
      palette: { W: '#87673B', S: '#DCDCDC' },
    };
  }

  if (itemId === 'gapple') {
    return {
      grid: [
        '.......SS.......',
        '.......S........',
        '....GGGGGGGG....',
        '...GHHHHHHHHG...',
        '..GHHYYYYYYYG...',
        '..GHYYYYYYYYG...',
        '..GYYYYYYYYYG...',
        '..GYYYYYYYYYG...',
        '..GYYYYYYYYYG...',
        '...GYYYYYYYG....',
        '...GYYYYYYYG....',
        '....GGGGGGG.....',
        '................',
        '................',
        '................',
        '................',
      ],
      palette: { S: '#6B5230', G: '#B87A08', Y: '#F9D824', H: '#FFF9A6' },
    };
  }

  if (itemId === 'fireball') {
    return {
      grid: [
        '................',
        '.....RRRRRR.....',
        '...RROOOOOORR...',
        '..ROOYYYYYYOOR..',
        '.ROYYYYWWYYYYOR.',
        '.ROYYWWWWWWYYOR.',
        '.ROYYWWWWWWYYOR.',
        '.ROYYYYWWYYYYOR.',
        '..ROOYYYYYYOOR..',
        '...RROOOOOORR...',
        '.....RRRRRR.....',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      palette: { R: '#8E2012', O: '#E85C16', Y: '#FACC15', W: '#FFFBEB' },
    };
  }

  if (itemId === 'ender_pearl') {
    return {
      grid: [
        '................',
        '.....DDDDDD.....',
        '...DDTTTTTTDD...',
        '..DTTCCCCCCCTD..',
        '.DTCCWWWWCCCCTD.',
        '.DTCWWCCCCCCCCTD',
        '.DTCCCCCCCCCCCTD',
        '.DTCCCCCCCCCCCTD',
        '..DTTCCCCCCCTD..',
        '...DDTTTTTTDD...',
        '.....DDDDDD.....',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      palette: { D: '#0B3B36', T: '#146E63', C: '#26A695', W: '#A8FFF2' },
    };
  }

  if (itemId === 'water_bucket') {
    return {
      grid: [
        '................',
        '................',
        '....BBBBBBBB....',
        '...BWWWWWWWWB...',
        '..IWWWWWWWWWWI..',
        '..IIIIIIIIIIII..',
        '...ILLLLLLLLLI..',
        '...ILLLLLLLLLI..',
        '....ILLLLLLLI...',
        '....ILLLLLLLI...',
        '.....IIIIIII....',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      palette: { B: '#1D4ED8', W: '#38BDF8', I: '#7A7A7A', L: '#D4D4D4' },
    };
  }

  if (itemId.includes('pot')) {
    const liq =
      itemId === 'speed_pot'
        ? '#58D6FF'
        : itemId === 'jump_pot'
          ? '#4ADE80'
          : '#D4D4D8';
    return {
      grid: [
        '................',
        '......CCCC......',
        '......GGGG......',
        '.......GG.......',
        '.....GGGGGG.....',
        '....GLLLLLLG....',
        '...GLLLLLLLLG...',
        '...GLLLLLLLLG...',
        '...GLLLLLLLLG...',
        '....GLLLLLLG....',
        '.....GGGGGG.....',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      palette: { C: '#A16207', G: '#E2E8F0', L: liq },
    };
  }

  if (itemId === 'sponge') {
    return {
      grid: [
        '................',
        '..YYYYYYYYYYYY..',
        '.YPPPPYYYYPPPPY.',
        '.YPYYPYYYYPYYPY.',
        '.YYYYYPPPPYYYYY.',
        '.YYYYYPYYPYYYYY.',
        '.YPPPYYYYYYPPPY.',
        '.YPYPYYYYYYPYPY.',
        '.YYYYYPPPPYYYYY.',
        '.YYYYYYYYYYYYYY.',
        '..YYYYYYYYYYYY..',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      palette: { Y: '#D8CC4A', P: '#8F8424' },
    };
  }

  if (itemId === 'pop_up_tower') {
    return {
      grid: [
        '................',
        '..CC..CCCC..CC..',
        '..CCCCCCCCCCCC..',
        '...CCCCCCCCCC...',
        '...CCWWWWWWCC...',
        '...CCWDDDDWCC...',
        '...CCWDDDDWCC...',
        '..CCCWDDDDWCCC..',
        '..CCCCCCCCCCCC..',
        '..BBBBBBBBBBBB..',
        '...BBBBBBBBBB...',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      palette: { C: '#94A3B8', W: '#64748B', D: '#1E293B', B: '#87673B' },
    };
  }

  if (itemId === 'bedbug_snowball') {
    return {
      grid: [
        '................',
        '.....SSSSSS.....',
        '...SSWWWWWWSS...',
        '..SWWCCCCCCWWS..',
        '.SWWCCWWWWCCWWS.',
        '.SWWCWWWWWWCWWS.',
        '.SWWCWWWWWWCWWS.',
        '.SWWCCWWWWCCWWS.',
        '..SWWCCCCCCWWS..',
        '...SSWWWWWWSS...',
        '.....SSSSSS.....',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      palette: { S: '#64748B', C: '#CBD5E1', W: '#F8FAFC' },
    };
  }

  // Bridge Egg / Default
  return {
    grid: [
      '................',
      '......EEEE......',
      '....EEWWWWEE....',
      '...EWWWWWWWWE...',
      '..EWWWWWWWWWWE..',
      '..EWWWWWWWWWWE..',
      '..EWWWWWWWWWWE..',
      '...EWWWWWWWWE...',
      '....EEWWWWEE....',
      '......EEEE......',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { E: '#94A3B8', W: '#F8FAFC' },
  };
}

/**
 * Builds an authentic, seamless Minecraft 1.8.9 `ItemRenderer.renderItemIn2D` 3D extruded mesh
 * from a 16x16 pixel sprite grid:
 * - Culls interior faces between adjacent opaque pixels so the blade, guard, and handle
 *   are 100% seamless with zero internal box grid lines or Z-fighting!
 * - Uses directional per-face vertex shading (bright front/back pixel art, crisp highlighted top
 *   bevel, and shaded side/bottom contour edges) so it looks identical to Minecraft 1.8.9 PvP!
 */
export function buildExtrudedPixelItemMesh(
  itemId: ItemId,
  isShortSword = false,
): THREE.Group {
  const { grid, palette } = getItemPixelGrid(itemId, isShortSword);
  const group = new THREE.Group();
  // Authentic Minecraft 1.8.9 thin flat 1-pixel extrusion (crisp blade profile, never chunky paddle)
  const pxSize = 0.031;
  const baseHalfZ = 0.011;

  const isOpaque = (gx: number, gy: number): boolean => {
    if (gx < 0 || gx >= 16 || gy < 0 || gy >= 16) return false;
    const ch = grid[gy]?.[gx];
    return Boolean(ch && ch !== '.');
  };

  const pos: number[] = [];
  const norm: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    nx: number,
    ny: number,
    nz: number,
    r: number,
    g: number,
    b: number,
  ) => {
    const base = pos.length / 3;
    pos.push(...p0, ...p1, ...p2, ...p3);
    for (let i = 0; i < 4; i++) {
      norm.push(nx, ny, nz);
      col.push(r, g, b);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let y = 0; y < 16; y++) {
    const row = grid[y] || '';
    for (let x = 0; x < 16; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const hex = palette[ch] || '#FFFFFF';
      const [rByte, gByte, bByte] = parseHexRgb(hex);
      const r = rByte / 255;
      const g = gByte / 255;
      const b = bByte / 255;

      // Authentic MC 1.8.9 uniform flat pixel thickness across blade, guard & hilt
      const isGuardOrPommel = false;
      const hz = baseHalfZ;

      const x0 = (x - 8) * pxSize;
      const x1 = (x - 7) * pxSize;
      const y0 = (7 - y) * pxSize;
      const y1 = (8 - y) * pxSize;

      // Front face (+Z)
      pushQuad(
        [x0, y0, hz],
        [x1, y0, hz],
        [x1, y1, hz],
        [x0, y1, hz],
        0,
        0,
        1,
        r,
        g,
        b,
      );

      // Back face (-Z)
      pushQuad(
        [x1, y0, -hz],
        [x0, y0, -hz],
        [x0, y1, -hz],
        [x1, y1, -hz],
        0,
        0,
        -1,
        r * 0.94,
        g * 0.94,
        b * 0.94,
      );

      // Top contour edge (+Y) — only if neighbor (x, y - 1) is transparent or guard relief
      if (!isOpaque(x, y - 1) || isGuardOrPommel) {
        const hi = 1.08;
        pushQuad(
          [x0, y1, hz],
          [x1, y1, hz],
          [x1, y1, -hz],
          [x0, y1, -hz],
          0,
          1,
          0,
          Math.min(1, r * hi),
          Math.min(1, g * hi),
          Math.min(1, b * hi),
        );
      }

      // Bottom contour edge (-Y) — only if neighbor (x, y + 1) is transparent or guard relief
      if (!isOpaque(x, y + 1) || isGuardOrPommel) {
        const lo = 0.72;
        pushQuad(
          [x0, y0, -hz],
          [x1, y0, -hz],
          [x1, y0, hz],
          [x0, y0, hz],
          0,
          -1,
          0,
          r * lo,
          g * lo,
          b * lo,
        );
      }

      // Right contour edge (+X) — only if neighbor (x + 1, y) is transparent or guard relief
      if (!isOpaque(x + 1, y) || isGuardOrPommel) {
        const sd = 0.84;
        pushQuad(
          [x1, y0, hz],
          [x1, y0, -hz],
          [x1, y1, -hz],
          [x1, y1, hz],
          1,
          0,
          0,
          r * sd,
          g * sd,
          b * sd,
        );
      }

      // Left contour edge (-X) — only if neighbor (x - 1, y) is transparent or guard relief
      if (!isOpaque(x - 1, y) || isGuardOrPommel) {
        const sd = 0.88;
        pushQuad(
          [x0, y0, -hz],
          [x0, y0, hz],
          [x0, y1, hz],
          [x0, y1, -hz],
          -1,
          0,
          0,
          r * sd,
          g * sd,
          b * sd,
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  group.add(mesh);
  return group;
}

/**
 * Generates the iconic Minecraft 1.8.9 16x16 square pixel Sun with warm golden halo.
 */
export function createMinecraftSunTexture(): THREE.CanvasTexture {
  return createPixelTexture((ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    // Soft golden pixel glow halo
    ctx.fillStyle = 'rgba(255, 240, 150, 0.28)';
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillStyle = 'rgba(255, 246, 185, 0.52)';
    ctx.fillRect(2, 2, 12, 12);
    // Crisp golden border
    ctx.fillStyle = '#FFE875';
    ctx.fillRect(3, 3, 10, 10);
    // Blazing bright white-yellow Minecraft sun core
    ctx.fillStyle = '#FFFDE0';
    ctx.fillRect(4, 4, 8, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(5, 5, 6, 6);
  }, 16);
}

/**
 * Generates crisp 16x16 Minecraft 3D armor layer textures (chainmail, iron, diamond)
 * worn over boots, leggings, and chestplate on bots/players.
 */
export function createArmorPieceMaterial(
  tier: ArmorTier,
): THREE.MeshLambertMaterial | null {
  if (tier === 'leather') return null;
  const tex = createPixelTexture((ctx) => {
    if (tier === 'chainmail') {
      ctx.clearRect(0, 0, 16, 16);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const isLink = (x + y) % 2 === 0;
          ctx.fillStyle = isLink ? '#AEB7C2' : '#4E555E';
          ctx.fillRect(x, y, 1, 1);
        }
      }
      return;
    }
    const base = tier === 'diamond' ? '#3DE0D2' : '#D8DEE6';
    const hi = tier === 'diamond' ? '#A8FFF7' : '#FFFFFF';
    const lo = tier === 'diamond' ? '#199E96' : '#8E99A8';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = hi;
    ctx.fillRect(0, 0, 16, 2);
    ctx.fillRect(0, 0, 2, 16);
    ctx.fillRect(4, 3, 2, 6);
    ctx.fillStyle = lo;
    ctx.fillRect(0, 14, 16, 2);
    ctx.fillRect(14, 0, 2, 16);
    ctx.fillRect(10, 4, 2, 8);
  });
  return new THREE.MeshLambertMaterial({ map: tex });
}
