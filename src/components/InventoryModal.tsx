import React, { useEffect, useRef, useState } from 'react';
import { SHOP_ITEMS, TEAM_META } from '../game/bedwars';
import { drawSkinAvatarCanvas } from '../game/textures';
import {
  ArmorTier,
  CurrencyBag,
  InventorySlot,
  ItemId,
  SKIN_CATALOG,
  SkinId,
  TeamColor,
  ToolTier,
} from '../game/types';
import { CurrencyIcon, ItemIcon } from './ItemIcon';

export function InventoryModal({
  inventory,
  hotbarIndex,
  playerTeam,
  playerSkin,
  armorTier,
  pickaxeTier,
  axeTier,
  hasShears,
  bag,
  onSwapSlots,
  onSelectHotbar,
  onDropSlot,
  onClose,
}: {
  inventory: InventorySlot[];
  hotbarIndex: number;
  playerTeam: TeamColor;
  playerSkin: SkinId;
  armorTier: ArmorTier;
  pickaxeTier: ToolTier;
  axeTier: ToolTier;
  hasShears: boolean;
  bag: CurrencyBag;
  onSwapSlots: (fromIdx: number, toIdx: number) => void;
  onSelectHotbar: (idx: number) => void;
  onDropSlot: (slotIdx: number) => void;
  onClose: () => void;
}) {
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const selectedSlotRef = useRef<number | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [dragFromSlot, setDragFromSlot] = useState<number | null>(null);
  const skinCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const updateSelectedSlot = (val: number | null) => {
    selectedSlotRef.current = val;
    setSelectedSlot(val);
  };

  useEffect(() => {
    if (skinCanvasRef.current) {
      drawSkinAvatarCanvas(
        skinCanvasRef.current,
        playerSkin,
        TEAM_META[playerTeam].hex,
      );
    }
  }, [playerSkin, playerTeam]);

  // Minecraft 1.8.9 Hotkey Number Swap (1-9 while hovering any slot swaps with Hotbar 0..8)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code.startsWith('Digit')) {
        const digit = Number(e.code.replace('Digit', ''));
        if (digit >= 1 && digit <= 9) {
          const targetHotbar = digit - 1;
          const sourceSlot = hoveredSlot ?? selectedSlotRef.current;
          if (sourceSlot !== null && sourceSlot !== targetHotbar) {
            e.preventDefault();
            onSwapSlots(sourceSlot, targetHotbar);
            updateSelectedSlot(null);
          }
        }
      } else if (e.code === 'KeyQ') {
        const target = hoveredSlot ?? selectedSlotRef.current ?? hotbarIndex;
        if (target !== null) {
          e.preventDefault();
          onDropSlot(target);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hoveredSlot, hotbarIndex, onSwapSlots, onDropSlot]);

  const handleSlotClick = (slotIdx: number) => {
    const currentSelected = selectedSlotRef.current;
    if (currentSelected === null) {
      if (inventory[slotIdx]?.itemId) {
        updateSelectedSlot(slotIdx);
      } else if (slotIdx < 9) {
        onSelectHotbar(slotIdx);
      }
      return;
    }

    if (currentSelected === slotIdx) {
      updateSelectedSlot(null);
      return;
    }

    onSwapSlots(currentSelected, slotIdx);
    updateSelectedSlot(null);
  };

  const inspectSlotIdx = hoveredSlot ?? selectedSlot ?? hotbarIndex;
  const inspectedSlot = inventory[inspectSlotIdx];
  const inspectedDef = inspectedSlot?.itemId
    ? SHOP_ITEMS[inspectedSlot.itemId]
    : null;

  const lowerArmorItem: ItemId =
    armorTier === 'diamond'
      ? 'diamond_armor'
      : armorTier === 'iron'
        ? 'iron_armor'
        : armorTier === 'chainmail'
          ? 'chainmail_armor'
          : 'wool';

  const skinMeta =
    SKIN_CATALOG.find((s) => s.id === playerSkin) ?? SKIN_CATALOG[0];

  const renderSlotButton = (slotIdx: number, isHotbar: boolean) => {
    const slot = inventory[slotIdx] ?? { itemId: null, count: 0 };
    const isSelected = selectedSlot === slotIdx;
    const isActiveHotbar = isHotbar && hotbarIndex === slotIdx;

    return (
      <button
        key={slotIdx}
        type="button"
        data-testid={`inv-slot-${slotIdx}`}
        aria-label={`${isHotbar ? `Hotbar Slot ${slotIdx + 1}` : `Inventory Slot ${slotIdx}`}${
          slot.itemId ? `: ${SHOP_ITEMS[slot.itemId]?.name ?? slot.itemId}` : ' (Empty)'
        }`}
        draggable={Boolean(slot.itemId)}
        onDragStart={() => setDragFromSlot(slotIdx)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => {
          if (dragFromSlot !== null && dragFromSlot !== slotIdx) {
            onSwapSlots(dragFromSlot, slotIdx);
          }
          setDragFromSlot(null);
          setSelectedSlot(null);
        }}
        onMouseEnter={() => setHoveredSlot(slotIdx)}
        onMouseLeave={() => setHoveredSlot((prev) => (prev === slotIdx ? null : prev))}
        onClick={() => handleSlotClick(slotIdx)}
        className={`aspect-square relative flex items-center justify-center focus:outline-none ${
          isSelected
            ? 'mc-gui-slot-selected ring-2 ring-[#FFFF55]'
            : isActiveHotbar
              ? 'mc-gui-slot-selected'
              : 'mc-gui-slot'
        }`}
      >
        {isHotbar && (
          <span className="absolute top-0.5 left-1 text-[8px] text-[#373737] leading-none">
            {slotIdx + 1}
          </span>
        )}
        {slot.itemId && (
          <>
            <ItemIcon itemId={slot.itemId} teamColor={playerTeam} size={26} />
            {slot.count > 1 && (
              <span className="absolute bottom-0.5 right-1 text-[10px] text-white pixel-shadow leading-none">
                {slot.count}
              </span>
            )}
          </>
        )}
      </button>
    );
  };

  return (
    <div
      data-testid="inventory-modal"
      className="absolute inset-0 z-40 flex items-center justify-center p-2 sm:p-4 select-none"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.72)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => e.preventDefault()}
      role="dialog"
      aria-label="Player Inventory"
    >
      <div className="mc-gui-window w-full max-w-[520px] p-3 sm:p-4 flex flex-col gap-2.5 font-pixel">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#8b8b8b] pb-1.5">
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm text-[#3f3f3f]">
              Crafting &amp; Player Inventory
            </span>
            <span className="text-[9px] text-[#555555]">
              (Click or Drag slots to move items • Shop via Villager NPC only)
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Inventory"
            className="mc-btn px-2 py-1 text-[10px]"
          >
            X
          </button>
        </div>

        {/* Top Half: Armor Column + 2D Skin Preview + Resources & Permanent Tools */}
        <div className="grid grid-cols-12 gap-2.5 items-stretch">
          {/* 4 Armor Slots */}
          <div className="col-span-2 flex flex-col justify-between bg-[#8b8b8b] p-1 border-2 border-t-[#373737] border-l-[#373737] border-r-white border-b-white gap-1">
            {[
              { label: 'Helmet', tier: 'Team Leather', icon: 'wool' as ItemId },
              { label: 'Chestplate', tier: 'Team Tunic', icon: 'wool' as ItemId },
              {
                label: 'Leggings',
                tier: `${armorTier.toUpperCase()}`,
                icon: lowerArmorItem,
              },
              {
                label: 'Boots',
                tier: `${armorTier.toUpperCase()}`,
                icon: lowerArmorItem,
              },
            ].map((piece) => (
              <div
                key={piece.label}
                title={`${piece.label}: ${piece.tier}`}
                className="mc-gui-slot aspect-square flex flex-col items-center justify-center relative"
              >
                <ItemIcon itemId={piece.icon} teamColor={playerTeam} size={22} />
                <span className="text-[6px] text-white pixel-shadow leading-none mt-0.5">
                  {piece.label.slice(0, 4)}
                </span>
              </div>
            ))}
          </div>

          {/* 2D Minecraft Character Preview Box */}
          <div className="col-span-4 bg-black border-2 border-t-[#373737] border-l-[#373737] border-r-white border-b-white flex flex-col items-center justify-center p-2 relative">
            <canvas
              ref={skinCanvasRef}
              width={64}
              height={64}
              className="w-20 h-20"
              style={{ imageRendering: 'pixelated' }}
            />
            <div className="text-[9px] text-[#FFFF55] mt-1">{skinMeta.name}</div>
            <div
              className="text-[8px] uppercase"
              style={{ color: TEAM_META[playerTeam].hex }}
            >
              {TEAM_META[playerTeam].name} Team
            </div>
          </div>

          {/* Right Panel: Resources & Equipment Status */}
          <div className="col-span-6 flex flex-col justify-between bg-[#8b8b8b] p-2 border-2 border-t-[#373737] border-l-[#373737] border-r-white border-b-white text-[10px]">
            <div>
              <div className="text-[#3f3f3f] text-[9px] mb-1">
                GENERATOR RESOURCES
              </div>
              <div className="grid grid-cols-2 gap-1 mc-scoreboard p-1.5">
                <span className="flex items-center gap-1 text-white">
                  <CurrencyIcon type="iron" size={12} /> {Math.floor(bag.iron)} Iron
                </span>
                <span className="flex items-center gap-1 text-[#FFFF55]">
                  <CurrencyIcon type="gold" size={12} /> {Math.floor(bag.gold)} Gold
                </span>
                <span className="flex items-center gap-1 text-[#55FFFF]">
                  <CurrencyIcon type="diamond" size={12} /> {Math.floor(bag.diamond)} Dia
                </span>
                <span className="flex items-center gap-1 text-[#55FF55]">
                  <CurrencyIcon type="emerald" size={12} /> {Math.floor(bag.emerald)} Em
                </span>
              </div>
            </div>

            <div className="space-y-1 pt-1">
              <div className="text-[#3f3f3f] text-[9px]">EQUIPMENT TIERS</div>
              <div className="mc-scoreboard p-1.5 space-y-0.5 text-[9px] text-white">
                <div className="flex justify-between">
                  <span className="text-[#AAAAAA]">Armor:</span>
                  <span className="text-[#55FFFF] uppercase">{armorTier}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#AAAAAA]">Pickaxe / Axe:</span>
                  <span className="text-[#FFFF55]">
                    T{pickaxeTier} / T{axeTier}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#AAAAAA]">Shears:</span>
                  <span className={hasShears ? 'text-[#55FF55]' : 'text-[#777777]'}>
                    {hasShears ? 'UNLOCKED' : 'NONE'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 27-Slot Main Backpack Inventory (Slots 9..35, 3 rows x 9 cols) */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-[#3f3f3f] mb-1">
            <span>Inventory (27 Slots)</span>
            {selectedSlot !== null ? (
              <span className="text-[#1f6b1f] font-bold">
                Moving Slot #{selectedSlot + 1} — Click destination slot
              </span>
            ) : (
              <span className="text-[#555555]">Click two slots or drag to move</span>
            )}
          </div>
          <div className="grid grid-cols-9 gap-1 bg-[#8b8b8b] p-1 border-2 border-t-[#373737] border-l-[#373737] border-r-white border-b-white">
            {Array.from({ length: 27 }, (_, i) => renderSlotButton(i + 9, false))}
          </div>
        </div>

        {/* 9-Slot Hotbar (Slots 0..8, 1 row x 9 cols) */}
        <div>
          <div className="flex items-center justify-between text-[10px] text-[#3f3f3f] mb-1">
            <span>Hotbar (Slots 1–9 • Press 1–9 while hovering to quick-assign)</span>
            <button
              type="button"
              onClick={() => {
                const target = selectedSlot ?? hoveredSlot ?? hotbarIndex;
                onDropSlot(target);
              }}
              className="mc-btn px-2 py-0.5 text-[9px]"
            >
              Drop Item [Q]
            </button>
          </div>
          <div className="grid grid-cols-9 gap-1 bg-[#8b8b8b] p-1 border-2 border-t-[#373737] border-l-[#373737] border-r-white border-b-white">
            {Array.from({ length: 9 }, (_, i) => renderSlotButton(i, true))}
          </div>
        </div>

        {/* Bottom Item Tooltip */}
        <div className="mc-tooltip p-2 flex items-center justify-between text-[10px]">
          {inspectedDef && inspectedSlot?.itemId ? (
            <div>
              <span className="text-[#FFFF55] font-bold">
                {inspectedDef.name}
                {inspectedSlot.count > 1 ? ` (x${inspectedSlot.count})` : ''}
              </span>
              <span className="text-[#AAAAAA] ml-2">{inspectedDef.description}</span>
            </div>
          ) : (
            <span className="text-[#AAAAAA]">
              Select or drag any item to rearrange your Hotbar and Inventory. Visit the
              Villager NPC at base to open the Item Shop.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
