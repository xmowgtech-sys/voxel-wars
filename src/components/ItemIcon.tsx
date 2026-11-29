import React from 'react';
import { TEAM_META } from '../game/bedwars';
import { getItemPixelGrid } from '../game/textures';
import { CurrencyType, ItemId, TeamColor } from '../game/types';

function renderGridRects(grid: string[], palette: Record<string, string>) {
  const rects: React.ReactNode[] = [];
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) {
        x++;
        continue;
      }
      let span = 1;
      while (x + span < row.length && row[x + span] === ch) {
        span++;
      }
      rects.push(
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width={span}
          height={1}
          fill={palette[ch]}
        />,
      );
      x += span;
    }
  }
  return rects;
}

export function CurrencyIcon({
  type,
  size = 16,
}: {
  type: CurrencyType;
  size?: number;
}) {
  if (type === 'iron' || type === 'gold') {
    const pal =
      type === 'iron'
        ? { B: '#555555', M: '#C8C8C8', H: '#FFFFFF', S: '#8E8E8E' }
        : { B: '#5A3A00', M: '#E8B81A', H: '#FFF588', S: '#B87E08' };
    const grid = [
      '................',
      '................',
      '......BBBBBB....',
      '....BBHHHHHHBB..',
      '...BHHMMMMMMHHB.',
      '..BHMMMMMMMMMHB.',
      '..BMMMMMMSSSSB..',
      '..BSSSSSSBBBB...',
      '...BBBBBB.......',
      '................',
    ];
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 12"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        {renderGridRects(grid, pal)}
      </svg>
    );
  }

  if (type === 'diamond') {
    const grid = [
      '.....BBBBBB.....',
      '...BBHHHHHHBB...',
      '..BHHMMMMMMHHB..',
      '.BHMMHHHHHHMMHB.',
      '.BMMHMMMMMMHMMB.',
      '.BMMMMMMMMMMMMB.',
      '..BMMMMMMMMMMB..',
      '...BMMMMMMMMB...',
      '....BBMMMMBB....',
      '......BBBB......',
    ];
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 10"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        {renderGridRects(grid, {
          B: '#125E5A',
          M: '#2CE5DC',
          H: '#A8FFF9',
        })}
      </svg>
    );
  }

  const grid = [
    '.....BBBBBB.....',
    '...BBHHHHHHBB...',
    '..BHMMMMMMMMHB..',
    '..BMMHHHHHHMMB..',
    '..BMMHMMMMHMMB..',
    '..BMMHMMMMHMMB..',
    '..BMMHHHHHHMMB..',
    '..BHMMMMMMMMHB..',
    '...BBMMMMMMBB...',
    '.....BBBBBB.....',
  ];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {renderGridRects(grid, {
        B: '#095224',
        M: '#17D659',
        H: '#8EFFB2',
      })}
    </svg>
  );
}

/**
 * Authentic 9x9 Pixel-Art Minecraft 1.8.9 Heart Icon
 */
export function HeartIcon({
  state,
  absorption = false,
}: {
  state: 'full' | 'half' | 'empty';
  absorption?: boolean;
}) {
  const fill = absorption ? '#F8C620' : '#E01E1E';
  const dark = absorption ? '#B48208' : '#9B1111';
  const hi = '#FFFFFF';
  const grid =
    state === 'full'
      ? [
          '.BB...BB.',
          'BHHB.BFFB',
          'BHFFBFFFB',
          'BFFFFFFFB',
          'BFFFFFFDB',
          '.BFFFFDB.',
          '..BFFDB..',
          '...BDB...',
          '....B....',
        ]
      : state === 'half'
        ? [
            '.BB...BB.',
            'BHHB.B..B',
            'BHFFB...B',
            'BFFFF...B',
            'BFFFF...B',
            '.BFFF..B.',
            '..BFF.B..',
            '...BDB...',
            '....B....',
          ]
        : [
            '.BB...BB.',
            'B..B.B..B',
            'B...B...B',
            'B.......B',
            'B.......B',
            '.B.....B.',
            '..B...B..',
            '...B.B...',
            '....B....',
          ];

  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 9 9"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {renderGridRects(grid, {
        B: '#000000',
        F: fill,
        D: dark,
        H: hi,
        '.': '',
      })}
    </svg>
  );
}

/**
 * Authentic 9x9 Pixel-Art Minecraft 1.8.9 Armor Chestplate Icon
 */
export function ArmorIcon({ filled }: { filled: boolean }) {
  const grid = [
    'BBB...BBB',
    'BHHB.BHHB',
    'BHHBBBHHB',
    '.BMMMMMB.',
    '.BMMMMMB.',
    '.BMMMMMB.',
    '.BMMMMMB.',
    '..BMMMB..',
    '...BBB...',
  ];
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 9 9"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {renderGridRects(grid, {
        B: '#000000',
        H: filled ? '#FFFFFF' : '#3A3A3A',
        M: filled ? '#B8BFC8' : '#242424',
      })}
    </svg>
  );
}

export function ItemIcon({
  itemId,
  teamColor = 'red',
  size = 28,
}: {
  itemId: ItemId;
  teamColor?: TeamColor;
  size?: number;
}) {
  const teamHex = TEAM_META[teamColor].hex;

  // 1. Isometric 3D Pixel Block Icon for Blocks & TNT
  if (
    itemId === 'wool' ||
    itemId === 'terracotta' ||
    itemId === 'end_stone' ||
    itemId === 'oak_planks' ||
    itemId === 'obsidian' ||
    itemId === 'glass' ||
    itemId === 'tnt'
  ) {
    if (itemId === 'tnt') {
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
          <rect x="2" y="2" width="12" height="12" fill="#D92B2B" stroke="#111" strokeWidth="1" />
          <rect x="2" y="6" width="12" height="4" fill="#F2F2F2" />
          <rect x="3" y="7" width="3" height="1" fill="#111" />
          <rect x="4" y="8" width="1" height="2" fill="#111" />
          <rect x="7" y="7" width="2" height="3" fill="#111" />
          <rect x="10" y="7" width="3" height="1" fill="#111" />
          <rect x="11" y="8" width="1" height="2" fill="#111" />
        </svg>
      );
    }

    const col =
      itemId === 'wool'
        ? teamHex
        : itemId === 'terracotta'
          ? '#A8654C'
          : itemId === 'end_stone'
            ? '#DCD89E'
            : itemId === 'oak_planks'
              ? '#B4884E'
              : itemId === 'obsidian'
                ? '#221836'
                : '#BCE8FF';

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
      >
        <polygon
          points="12,2 21,6.8 12,11.6 3,6.8"
          fill={col}
          stroke="#111111"
          strokeWidth="1.4"
        />
        <polygon
          points="3,6.8 12,11.6 12,21.5 3,16.7"
          fill={col}
          fillOpacity="0.82"
          stroke="#111111"
          strokeWidth="1.4"
        />
        <polygon
          points="21,6.8 12,11.6 12,21.5 21,16.7"
          fill={col}
          fillOpacity="0.62"
          stroke="#111111"
          strokeWidth="1.4"
        />
      </svg>
    );
  }

  if (itemId.includes('armor')) {
    const col =
      itemId === 'diamond_armor'
        ? { B: '#125E5A', M: '#33EBDC', H: '#9BFFF7' }
        : itemId === 'iron_armor'
          ? { B: '#444444', M: '#D8D8D8', H: '#FFFFFF' }
          : { B: '#3A3A3A', M: '#8E8E8E', H: '#C4C4C4' };
    const grid = [
      '................',
      '..BBBB....BBBB..',
      '.BHHHHB..BHHHHB.',
      '.BHMMHBBBBHMMHB.',
      '.BMMMMMMMMMMMMB.',
      '..BMMMMMMMMMMB..',
      '..BMMMMMMMMMMB..',
      '..BMMMMMMMMMMB..',
      '..BMMMMMMMMMMB..',
      '..BMMMMMMMMMMB..',
      '..BMMMMMMMMMMB..',
      '...BBBBBBBBBB...',
      '................',
      '................',
      '................',
      '................',
    ];
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        {renderGridRects(grid, col)}
      </svg>
    );
  }

  if (itemId === 'ladder') {
    const grid = [
      '..BB........BB..',
      '..BH........HB..',
      '.BBBBBBBBBBBBBB.',
      '.BHHHHHHHHHHHHB.',
      '..BH........HB..',
      '..BH........HB..',
      '.BBBBBBBBBBBBBB.',
      '.BHHHHHHHHHHHHB.',
      '..BH........HB..',
      '..BH........HB..',
      '.BBBBBBBBBBBBBB.',
      '.BHHHHHHHHHHHHB.',
      '..BH........HB..',
      '..BH........HB..',
      '.BBBBBBBBBBBBBB.',
      '..BB........BB..',
    ];
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        {renderGridRects(grid, { B: '#5E4224', H: '#AC8654' })}
      </svg>
    );
  }

  if (itemId === 'arrow') {
    const grid = [
      '............III.',
      '...........IIII.',
      '..........SSII..',
      '.........SS.I...',
      '........SS......',
      '.......SS.......',
      '......SS........',
      '.....SS.........',
      '....SS..........',
      '...SS...........',
      '..FF............',
      '.FFF............',
      '.FF.............',
      '................',
      '................',
      '................',
    ];
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        {renderGridRects(grid, { I: '#D8D8D8', S: '#87673B', F: '#FFFFFF' })}
      </svg>
    );
  }

  const { grid, palette } = getItemPixelGrid(itemId, false);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {renderGridRects(grid, palette)}
    </svg>
  );
}
