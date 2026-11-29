import React from 'react';
import { SHOP_ITEMS } from '../game/bedwars';
import {
  ChestStorageState,
  CurrencyBag,
  CurrencyType,
  InventorySlot,
  TeamColor,
} from '../game/types';
import { CurrencyIcon, ItemIcon } from './ItemIcon';

const CURRENCIES: {
  key: CurrencyType;
  label: string;
  color: string;
  border: string;
}[] = [
  { key: 'gold', label: 'Gold', color: '#FFFF55', border: '#AA8800' },
  { key: 'iron', label: 'Iron', color: '#FFFFFF', border: '#888888' },
  { key: 'diamond', label: 'Diamond', color: '#55FFFF', border: '#0099AA' },
  { key: 'emerald', label: 'Emerald', color: '#55FF55', border: '#009944' },
];

const NON_STORABLE_ITEMS = new Set([
  'wood_sword',
  'wood_pickaxe',
  'iron_pickaxe',
  'gold_pickaxe',
  'diamond_pickaxe',
  'wood_axe',
  'stone_axe',
  'iron_axe',
  'diamond_axe',
  'shears',
]);

export function ChestModal({
  kind,
  chest,
  bag,
  inventory,
  playerTeam,
  onDepositCurrency,
  onWithdrawCurrency,
  onDepositSlot,
  onWithdrawSlot,
  onClose,
}: {
  kind: 'team' | 'ender';
  chest: ChestStorageState;
  bag: CurrencyBag;
  inventory: InventorySlot[];
  playerTeam: TeamColor;
  onDepositCurrency: (currency: CurrencyType, amount: number) => void;
  onWithdrawCurrency: (currency: CurrencyType, amount: number) => void;
  onDepositSlot: (invIdx: number) => void;
  onWithdrawSlot: (chestIdx: number) => void;
  onClose: () => void;
}) {
  const isEnder = kind === 'ender';
  const title = isEnder ? 'Ender Chest' : 'Team Chest';
  const subtitle = isEnder
    ? 'Private Safe Vault — Only you can access these resources & items'
    : 'Shared Base Storage — Teammates can deposit & withdraw Gold and items';

  // Display main 27 inventory slots (9..35) then 9 hotbar slots (0..8) like Minecraft 1.8.9 Chest GUI
  const backpackIndices = Array.from({ length: 27 }, (_, i) => i + 9);
  const hotbarIndices = Array.from({ length: 9 }, (_, i) => i);

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-2 sm:p-4 font-pixel select-none"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.72)' }}
      role="dialog"
      aria-label={title}
      data-testid="chest-modal"
      data-chest-kind={kind}
    >
      <div
        className="w-full max-w-[600px] max-h-[94vh] overflow-y-auto p-2.5 sm:p-3 border-4 shadow-2xl pointer-events-auto"
        style={{
          backgroundColor: '#C6C6C6',
          borderTopColor: '#FFFFFF',
          borderLeftColor: '#FFFFFF',
          borderRightColor: '#555555',
          borderBottomColor: '#555555',
          color: '#3F3F3F',
        }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-2 border-b-2 border-[#8B8B8B]">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="inline-block w-3 h-3 border border-black"
                style={{ backgroundColor: isEnder ? '#2DD4BF' : '#B46924' }}
              />
              <h2 className="text-sm sm:text-base font-bold text-[#222222]">
                {title}
              </h2>
            </div>
            <p className="text-[9px] sm:text-[10px] text-[#4A4A4A] mt-0.5">
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Chest"
            className="mc-btn px-2.5 py-1 text-xs text-white"
          >
            X
          </button>
        </div>

        {/* Gold & Currency Storage Vault */}
        <div className="mt-2.5 bg-[#2A2A2A] border-2 border-[#555555] p-2.5 text-white space-y-2">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[#FFFF55] font-bold">
              GOLD &amp; CURRENCY STORAGE VAULT
            </span>
            <span className="text-[#AAAAAA] text-[9px]">
              Keep Gold &amp; Emeralds safe before rushing!
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {CURRENCIES.map((c) => {
              const bagCount = Math.floor(bag[c.key] || 0);
              const chestCount = Math.floor(chest.bag[c.key] || 0);
              const halfBag = Math.max(1, Math.ceil(bagCount / 2));

              return (
                <div
                  key={c.key}
                  className="bg-black/75 border-2 p-2 flex flex-col gap-1.5"
                  style={{ borderColor: c.border }}
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="flex items-center gap-1.5 font-bold" style={{ color: c.color }}>
                      <CurrencyIcon type={c.key} size={14} />
                      {c.label}
                    </span>
                    <span className="text-[9.5px] text-[#CCCCCC]">
                      Bag:{' '}
                      <strong
                        data-testid={`bag-${c.key}-count`}
                        style={{ color: c.color }}
                      >
                        {bagCount}
                      </strong>{' '}
                      · Chest:{' '}
                      <strong
                        data-testid={`chest-${c.key}-count`}
                        style={{ color: c.color }}
                      >
                        {chestCount}
                      </strong>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={bagCount <= 0}
                        data-testid={`chest-deposit-${c.key}-1`}
                        onClick={() => onDepositCurrency(c.key, 1)}
                        className="mc-btn px-1.5 py-0.5 text-[9px] text-[#55FF55] disabled:opacity-40"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        disabled={bagCount <= 0}
                        data-testid={`chest-deposit-${c.key}-half`}
                        onClick={() => onDepositCurrency(c.key, halfBag)}
                        className="mc-btn px-1.5 py-0.5 text-[9px] text-[#55FF55] disabled:opacity-40"
                      >
                        +Half
                      </button>
                      <button
                        type="button"
                        disabled={bagCount <= 0}
                        data-testid={`chest-deposit-${c.key}-all`}
                        onClick={() => onDepositCurrency(c.key, bagCount)}
                        className="mc-btn px-1.5 py-0.5 text-[9px] text-[#FFFF55] disabled:opacity-40"
                      >
                        Store All
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={chestCount <= 0}
                        data-testid={`chest-withdraw-${c.key}-1`}
                        onClick={() => onWithdrawCurrency(c.key, 1)}
                        className="mc-btn px-1.5 py-0.5 text-[9px] text-[#55FFFF] disabled:opacity-40"
                      >
                        -1
                      </button>
                      <button
                        type="button"
                        disabled={chestCount <= 0}
                        data-testid={`chest-withdraw-${c.key}-all`}
                        onClick={() => onWithdrawCurrency(c.key, chestCount)}
                        className="mc-btn px-1.5 py-0.5 text-[9px] text-[#55FFFF] disabled:opacity-40"
                      >
                        Take All
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 27-Slot Minecraft Chest Grid (3 x 9) */}
        <div className="mt-2.5">
          <div className="flex items-center justify-between text-[10px] mb-1">
            <span className="font-bold text-[#333333]">{title} Slots (Click to Withdraw)</span>
            <span className="text-[9px] text-[#555555]">27 Slots</span>
          </div>
          <div className="grid grid-cols-9 gap-1 bg-[#8B8B8B] p-1 border-2 border-[#373737]">
            {chest.slots.slice(0, 27).map((slot, idx) => {
              const label = slot.itemId ? SHOP_ITEMS[slot.itemId]?.name ?? slot.itemId : 'Empty';
              return (
                <button
                  key={`chest-${idx}`}
                  type="button"
                  data-testid={`chest-slot-${idx}`}
                  disabled={!slot.itemId}
                  onClick={() => onWithdrawSlot(idx)}
                  title={slot.itemId ? `Take ${label} (${slot.count})` : 'Empty Chest Slot'}
                  aria-label={slot.itemId ? `Withdraw ${label}` : `Empty chest slot ${idx + 1}`}
                  className="relative aspect-square mc-slot flex items-center justify-center hover:brightness-110 disabled:hover:brightness-100"
                >
                  {slot.itemId && (
                    <ItemIcon itemId={slot.itemId} teamColor={playerTeam} size={26} />
                  )}
                  {slot.itemId && slot.count > 1 && (
                    <span className="absolute bottom-0 right-0.5 text-[10px] text-white pixel-shadow">
                      {slot.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Player Inventory (Click item to Deposit) */}
        <div className="mt-2.5">
          <div className="flex items-center justify-between text-[10px] mb-1">
            <span className="font-bold text-[#333333]">Your Inventory (Click Item to Store)</span>
            <span className="text-[9px] text-[#555555]">Starter tools stay locked</span>
          </div>

          <div className="grid grid-cols-9 gap-1 bg-[#8B8B8B] p-1 border-2 border-[#373737]">
            {backpackIndices.map((invIdx) => {
              const slot = inventory[invIdx] || { itemId: null, count: 0 };
              const locked = Boolean(slot.itemId && NON_STORABLE_ITEMS.has(slot.itemId));
              const label = slot.itemId ? SHOP_ITEMS[slot.itemId]?.name ?? slot.itemId : 'Empty';
              return (
                <button
                  key={`inv-${invIdx}`}
                  type="button"
                  data-testid={`chest-inv-slot-${invIdx}`}
                  disabled={!slot.itemId || locked}
                  onClick={() => onDepositSlot(invIdx)}
                  title={
                    !slot.itemId
                      ? 'Empty Slot'
                      : locked
                        ? `${label} (Starter tool cannot be stored)`
                        : `Store ${label} (${slot.count})`
                  }
                  aria-label={slot.itemId ? `Store ${label}` : `Empty inventory slot ${invIdx + 1}`}
                  className={`relative aspect-square mc-slot flex items-center justify-center ${
                    locked ? 'opacity-65 cursor-not-allowed' : 'hover:brightness-110'
                  }`}
                >
                  {slot.itemId && (
                    <ItemIcon itemId={slot.itemId} teamColor={playerTeam} size={26} />
                  )}
                  {slot.itemId && slot.count > 1 && (
                    <span className="absolute bottom-0 right-0.5 text-[10px] text-white pixel-shadow">
                      {slot.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-9 gap-1 bg-[#8B8B8B] p-1 border-2 border-[#373737] mt-1.5">
            {hotbarIndices.map((invIdx) => {
              const slot = inventory[invIdx] || { itemId: null, count: 0 };
              const locked = Boolean(slot.itemId && NON_STORABLE_ITEMS.has(slot.itemId));
              const label = slot.itemId ? SHOP_ITEMS[slot.itemId]?.name ?? slot.itemId : 'Empty';
              return (
                <button
                  key={`hotbar-${invIdx}`}
                  type="button"
                  data-testid={`chest-hotbar-slot-${invIdx}`}
                  disabled={!slot.itemId || locked}
                  onClick={() => onDepositSlot(invIdx)}
                  title={
                    !slot.itemId
                      ? `Hotbar ${invIdx + 1}`
                      : locked
                        ? `${label} (Starter tool cannot be stored)`
                        : `Store ${label} (${slot.count})`
                  }
                  aria-label={slot.itemId ? `Store ${label}` : `Empty hotbar slot ${invIdx + 1}`}
                  className={`relative aspect-square mc-slot flex items-center justify-center ${
                    locked ? 'opacity-65 cursor-not-allowed' : 'hover:brightness-110'
                  }`}
                >
                  <span className="absolute top-0 left-0.5 text-[8px] text-[#AAAAAA]">
                    {invIdx + 1}
                  </span>
                  {slot.itemId && (
                    <ItemIcon itemId={slot.itemId} teamColor={playerTeam} size={26} />
                  )}
                  {slot.itemId && slot.count > 1 && (
                    <span className="absolute bottom-0 right-0.5 text-[10px] text-white pixel-shadow">
                      {slot.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-2.5 flex justify-between items-center text-[9.5px] text-[#444444]">
          <span>Press E or Esc to close chest</span>
          <button
            type="button"
            onClick={onClose}
            className="mc-btn px-4 py-1.5 text-xs text-[#FFFF55]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
