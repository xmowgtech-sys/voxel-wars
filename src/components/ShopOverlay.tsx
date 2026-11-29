import React, { useState } from 'react';
import {
  canAfford,
  DEFAULT_QUICK_BUY,
  getToolCostAndTier,
  SHOP_ITEMS,
  TEAM_UPGRADES,
} from '../game/bedwars';
import {
  CurrencyBag,
  InventorySlot,
  ItemCategory,
  ItemId,
  TeamColor,
  TeamUpgradesState,
  ToolTier,
  UpgradeId,
} from '../game/types';
import { CurrencyIcon, ItemIcon } from './ItemIcon';

const CATEGORIES: { id: ItemCategory; label: string; icon: ItemId }[] = [
  { id: 'quick_buy', label: 'Quick Buy', icon: 'gapple' },
  { id: 'blocks', label: 'Blocks', icon: 'terracotta' },
  { id: 'melee', label: 'Melee', icon: 'iron_sword' },
  { id: 'armor', label: 'Armor', icon: 'chainmail_armor' },
  { id: 'tools', label: 'Tools', icon: 'pickaxe' },
  { id: 'ranged', label: 'Ranged', icon: 'bow' },
  { id: 'potions', label: 'Potions', icon: 'speed_pot' },
  { id: 'utility', label: 'Utility', icon: 'tnt' },
];

const QUICK_BUY_STORAGE = 'voxelwars_quickbuy_v1';

export function loadQuickBuy(): ItemId[] {
  try {
    const raw = localStorage.getItem(QUICK_BUY_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return [...DEFAULT_QUICK_BUY];
}

export function ShopOverlay({
  initialTab,
  bag,
  playerTeam,
  pickaxeTier,
  axeTier,
  inventory = [],
  hotbarIndex = 0,
  teamUpgrades,
  onBuyItem,
  onBuyUpgrade,
  onClose,
}: {
  initialTab: 'shop' | 'upgrades';
  bag: CurrencyBag;
  playerTeam: TeamColor;
  pickaxeTier: ToolTier;
  axeTier: ToolTier;
  inventory?: InventorySlot[];
  hotbarIndex?: number;
  teamUpgrades: TeamUpgradesState | null;
  onBuyItem: (itemId: ItemId) => void;
  onBuyUpgrade: (upgradeId: UpgradeId) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'shop' | 'upgrades'>(initialTab);
  const [category, setCategory] = useState<ItemCategory>('quick_buy');
  const [quickBuy, setQuickBuy] = useState<ItemId[]>(loadQuickBuy);
  const [hoveredItem, setHoveredItem] = useState<ItemId>('wool');
  const [hoveredUpgrade, setHoveredUpgrade] = useState<UpgradeId>('sharpness');

  const toggleQuickBuy = (id: ItemId, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const next = quickBuy.includes(id)
      ? quickBuy.filter((x) => x !== id)
      : [...quickBuy, id];
    setQuickBuy(next);
    try {
      localStorage.setItem(QUICK_BUY_STORAGE, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const visibleItems: ItemId[] =
    category === 'quick_buy'
      ? quickBuy
      : (Object.keys(SHOP_ITEMS) as ItemId[]).filter(
          (id) => SHOP_ITEMS[id].category === category && id !== 'wood_sword',
        );

  const inspectId = visibleItems.includes(hoveredItem)
    ? hoveredItem
    : visibleItems[0] || 'wool';
  const inspectDef = SHOP_ITEMS[inspectId];

  const getItemDisplayInfo = (id: ItemId) => {
    const def = SHOP_ITEMS[id];
    let cost = def.cost;
    let currency = def.currency;
    let label = def.name;
    let maxed = false;

    if (id === 'pickaxe' || id === 'axe') {
      const next = getToolCostAndTier(id, id === 'pickaxe' ? pickaxeTier : axeTier);
      if (next) {
        cost = next.cost;
        currency = next.currency;
        label = next.name;
      } else {
        maxed = true;
        label = `Max ${def.name}`;
      }
    }
    const affordable = !maxed && canAfford(bag, cost, currency);
    return { def, cost, currency, label, maxed, affordable };
  };

  const inspectInfo = getItemDisplayInfo(inspectId);
  const activeCatLabel =
    tab === 'upgrades'
      ? 'Upgrades & Traps'
      : CATEGORIES.find((c) => c.id === category)?.label ?? 'Quick Buy';

  // Build 21-slot (3 rows x 7 inner columns) or 27-slot (3x9) Minecraft Chest Grid
  const chestSlots: (ItemId | null)[] = Array.from({ length: 27 }, (_, idx) => {
    const row = Math.floor(idx / 9);
    const col = idx % 9;
    // Leave outer left/right columns (col 0 and col 8) as chest frame padding just like Hypixel 21-slot Quick Buy chest
    if (col === 0 || col === 8) return null;
    const itemIdx = row * 7 + (col - 1);
    return visibleItems[itemIdx] ?? null;
  });

  const inspectedUpgradeDef =
    TEAM_UPGRADES.find((u) => u.id === hoveredUpgrade) ?? TEAM_UPGRADES[0];

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center p-2 sm:p-4 select-none"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.72)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => e.preventDefault()}
      role="dialog"
      aria-label="Bedwars Shop"
    >
      {/* Authentic Minecraft 1.8.9 Chest Container Window (generic_54.png style) */}
      <div className="mc-gui-window w-full max-w-[540px] p-3 sm:p-4 flex flex-col gap-2 font-pixel">
        {/* Container Header Title + Player Currency Wallet + Close Button */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm text-[#3f3f3f] tracking-tight">
              {activeCatLabel}
            </span>
            <button
              type="button"
              onClick={() => setTab('shop')}
              className={`mc-btn px-2 py-0.5 text-[10px] ${
                tab === 'shop' ? 'mc-btn-active' : ''
              }`}
            >
              Item Shop
            </button>
            <button
              type="button"
              onClick={() => setTab('upgrades')}
              className={`mc-btn px-2 py-0.5 text-[10px] ${
                tab === 'upgrades' ? 'mc-btn-active' : ''
              }`}
            >
              Team Upgrades
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="mc-scoreboard px-2 py-1 flex items-center gap-2.5 text-[10px]">
              <span className="flex items-center gap-1 text-white" title="Iron">
                <CurrencyIcon type="iron" size={12} />
                <span>{Math.floor(bag.iron)}</span>
              </span>
              <span className="flex items-center gap-1 text-[#FFFF55]" title="Gold">
                <CurrencyIcon type="gold" size={12} />
                <span>{Math.floor(bag.gold)}</span>
              </span>
              <span className="flex items-center gap-1 text-[#55FFFF]" title="Diamond">
                <CurrencyIcon type="diamond" size={12} />
                <span>{Math.floor(bag.diamond)}</span>
              </span>
              <span className="flex items-center gap-1 text-[#55FF55]" title="Emerald">
                <CurrencyIcon type="emerald" size={12} />
                <span>{Math.floor(bag.emerald)}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Shop"
              title="Close (E or ESC)"
              className="mc-btn px-2 py-1 text-[10px]"
            >
              X
            </button>
          </div>
        </div>

        {/* CHEST ROW 1: 9-Slot Category Bar (8 Item Categories + 9th Diamond Team Upgrades Slot) */}
        <div className="grid grid-cols-9 gap-1 bg-[#8b8b8b] p-1 border-2 border-t-[#373737] border-l-[#373737] border-r-white border-b-white">
          {CATEGORIES.map((cat) => {
            const active = tab === 'shop' && category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                title={cat.label}
                onClick={() => {
                  setTab('shop');
                  setCategory(cat.id);
                }}
                className={`aspect-square flex flex-col items-center justify-center relative ${
                  active ? 'mc-gui-slot-selected' : 'mc-gui-slot'
                }`}
              >
                <ItemIcon itemId={cat.icon} teamColor={playerTeam} size={24} />
                <span className="text-[7px] text-white pixel-shadow truncate max-w-full leading-none mt-0.5">
                  {cat.label.split(' ')[0]}
                </span>
              </button>
            );
          })}
          {/* 9th Slot: Team Upgrades (Diamond Icon) */}
          <button
            type="button"
            title="Team Upgrades (Diamonds)"
            onClick={() => setTab('upgrades')}
            className={`aspect-square flex flex-col items-center justify-center relative ${
              tab === 'upgrades' ? 'mc-gui-slot-selected' : 'mc-gui-slot'
            }`}
          >
            <CurrencyIcon type="diamond" size={22} />
            <span className="text-[7px] text-[#55FFFF] pixel-shadow truncate max-w-full leading-none mt-0.5">
              Upgrades
            </span>
          </button>
        </div>

        {/* CHEST ROW 2: Hypixel Glass Pane Separator Row (9 columns) */}
        <div className="grid grid-cols-9 gap-1 px-1">
          {Array.from({ length: 9 }, (_, idx) => {
            const isSelectedCol =
              (tab === 'shop' && CATEGORIES[idx]?.id === category) ||
              (tab === 'upgrades' && idx === 8);
            return (
              <div
                key={idx}
                className={`h-2.5 border ${
                  isSelectedCol
                    ? 'bg-[#55FF55] border-[#1f6b1f]'
                    : 'bg-[#555555] border-[#373737]'
                }`}
              />
            );
          })}
        </div>

        {/* CHEST ROWS 3-5: Main 9-Column Sunken Chest Slots */}
        {tab === 'shop' ? (
          <>
            <div className="grid grid-cols-9 gap-1 bg-[#8b8b8b] p-1 border-2 border-t-[#373737] border-l-[#373737] border-r-white border-b-white">
              {chestSlots.map((id, slotIdx) => {
                if (!id) {
                  return (
                    <div
                      key={`empty_${slotIdx}`}
                      className="mc-gui-slot aspect-square opacity-75"
                    />
                  );
                }

                const { def, cost, currency, label, maxed, affordable } =
                  getItemDisplayInfo(id);
                const isFav = quickBuy.includes(id);
                const isInspected = inspectId === id;

                const currencyColor =
                  currency === 'iron'
                    ? '#FFFFFF'
                    : currency === 'gold'
                      ? '#FFFF55'
                      : currency === 'emerald'
                        ? '#55FF55'
                        : '#55FFFF';

                return (
                  <div
                    key={`${id}_${slotIdx}`}
                    onMouseEnter={() => setHoveredItem(id)}
                    className={`aspect-square relative flex items-center justify-center ${
                      isInspected ? 'mc-gui-slot-selected' : 'mc-gui-slot'
                    }`}
                  >
                    {/* Quick-buy favorite star toggle in top-left corner */}
                    <button
                      type="button"
                      onClick={(e) => toggleQuickBuy(id, e)}
                      aria-label={
                        isFav
                          ? `Remove ${label} from Quick Buy`
                          : `Add ${label} to Quick Buy`
                      }
                      title="Toggle Quick Buy (★)"
                      className={`absolute top-0 left-0.5 text-[9px] leading-none z-20 ${
                        isFav
                          ? 'text-[#FFFF55] pixel-shadow'
                          : 'text-[#444444] hover:text-white'
                      }`}
                    >
                      ★
                    </button>

                    {/* Affordability corner indicator */}
                    <span
                      className="absolute top-0.5 right-0.5 text-[8px] leading-none px-0.5 pixel-shadow pointer-events-none"
                      style={{ color: maxed ? '#55FFFF' : currencyColor }}
                    >
                      {maxed ? '✓' : cost}
                    </span>

                    {/* Main Chest Slot Click Button */}
                    <button
                      type="button"
                      aria-label={`${label} ${cost} ${currency}`}
                      onClick={(e) => {
                        if (e.shiftKey) {
                          toggleQuickBuy(id, e);
                          return;
                        }
                        onBuyItem(id);
                      }}
                      className="w-full h-full flex items-center justify-center relative focus:outline-none"
                    >
                      <ItemIcon itemId={id} teamColor={playerTeam} size={28} />
                      {def.amount > 1 && (
                        <span className="absolute bottom-0.5 right-1 text-[10px] text-white pixel-shadow leading-none">
                          {def.amount}
                        </span>
                      )}
                      {/* Subtle red tint bar at bottom if unaffordable */}
                      <span
                        className={`absolute bottom-0 left-0 right-0 h-[3px] ${
                          maxed
                            ? 'bg-[#55FFFF]'
                            : affordable
                              ? 'bg-[#55FF55]'
                              : 'bg-[#FF5555]'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Authentic Minecraft Dark-Purple Hover Tooltip Box (#100010 + #5000FF frame) */}
            {inspectDef && (
              <div className="mc-tooltip p-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs ${
                        inspectInfo.maxed
                          ? 'text-[#55FFFF]'
                          : inspectInfo.affordable
                            ? 'text-[#55FF55]'
                            : 'text-[#FF5555]'
                      }`}
                    >
                      {inspectInfo.label}
                      {inspectDef.amount > 1 ? ` x${inspectDef.amount}` : ''}
                    </span>
                    {!inspectInfo.maxed ? (
                      <span className="flex items-center gap-1 text-[11px] text-[#FFFF55]">
                        <span>Cost:</span>
                        <CurrencyIcon type={inspectInfo.currency} size={12} />
                        <span>
                          {inspectInfo.cost} {inspectInfo.currency.toUpperCase()}
                        </span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#55FFFF]">MAX TIER UNLOCKED</span>
                    )}
                  </div>
                  <div className="text-[10px] text-[#AAAAAA] mt-1">
                    {inspectDef.description}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onBuyItem(inspectId)}
                    className={`mc-btn px-3 py-1.5 text-[10px] ${
                      inspectInfo.affordable ? 'text-[#55FF55]' : 'text-[#FF5555]'
                    }`}
                  >
                    Buy
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          /* TEAM UPGRADES CHEST VIEW (9-column chest slots for Upgrades & Base Traps) */
          <>
            <div className="grid grid-cols-9 gap-1 bg-[#8b8b8b] p-1 border-2 border-t-[#373737] border-l-[#373737] border-r-white border-b-white">
              {Array.from({ length: 27 }, (_, slotIdx) => {
                // Place the 8 TEAM_UPGRADES in the middle rows of the 9-col chest
                const upgSlotMap: Record<number, number> = {
                  10: 0, // sharpness
                  11: 1, // protection
                  12: 2, // haste
                  13: 3, // forge
                  14: 4, // heal_pool
                  15: 5, // trap_blind
                  16: 6, // trap_counter
                  20: 7, // trap_alarm
                };
                const upgIndex = upgSlotMap[slotIdx];
                const upg =
                  upgIndex !== undefined ? TEAM_UPGRADES[upgIndex] : undefined;

                if (!upg) {
                  return (
                    <div
                      key={`upg_empty_${slotIdx}`}
                      className="mc-gui-slot aspect-square opacity-75"
                    />
                  );
                }

                let tier = 0;
                if (teamUpgrades) {
                  if (upg.id === 'sharpness') tier = teamUpgrades.sharpness;
                  else if (upg.id === 'protection') tier = teamUpgrades.protection;
                  else if (upg.id === 'haste') tier = teamUpgrades.haste;
                  else if (upg.id === 'forge') tier = teamUpgrades.forge;
                  else if (upg.id === 'heal_pool') tier = teamUpgrades.healPool;
                }
                const trapCount = teamUpgrades?.traps.length ?? 0;
                const isMaxed = upg.isTrap ? trapCount >= 3 : tier >= upg.maxTier;
                const cost = upg.isTrap ? trapCount + 1 : upg.costs[tier] ?? 0;
                const affordable = !isMaxed && bag.diamond >= cost;

                const iconMap: Record<UpgradeId, ItemId> = {
                  sharpness: 'iron_sword',
                  protection: 'diamond_armor',
                  haste: 'pickaxe',
                  forge: 'end_stone',
                  heal_pool: 'gapple',
                  trap_blindness: 'invis_pot',
                  trap_counter: 'speed_pot',
                  trap_alarm: 'tnt',
                };

                return (
                  <button
                    key={upg.id}
                    type="button"
                    aria-label={`${upg.name} ${cost} Diamond`}
                    onMouseEnter={() => setHoveredUpgrade(upg.id)}
                    onClick={() => onBuyUpgrade(upg.id)}
                    className={`aspect-square relative flex items-center justify-center ${
                      hoveredUpgrade === upg.id
                        ? 'mc-gui-slot-selected'
                        : 'mc-gui-slot'
                    }`}
                  >
                    <ItemIcon
                      itemId={iconMap[upg.id]}
                      teamColor={playerTeam}
                      size={26}
                    />
                    <span className="absolute top-0.5 right-0.5 text-[8px] text-[#55FFFF] pixel-shadow leading-none">
                      {isMaxed ? 'MAX' : `${cost}D`}
                    </span>
                    {!upg.isTrap && (
                      <span className="absolute bottom-0.5 right-1 text-[9px] text-[#FFFF55] pixel-shadow leading-none">
                        T{tier}
                      </span>
                    )}
                    <span
                      className={`absolute bottom-0 left-0 right-0 h-[3px] ${
                        isMaxed
                          ? 'bg-[#55FFFF]'
                          : affordable
                            ? 'bg-[#55FF55]'
                            : 'bg-[#FF5555]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Active Trap Queue Row + Upgrade Tooltip */}
            <div className="mc-tooltip p-2.5 flex flex-col gap-1.5">
              {inspectedUpgradeDef && (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#55FFFF]">
                      {inspectedUpgradeDef.name}
                    </div>
                    <div className="text-[10px] text-[#AAAAAA]">
                      {inspectedUpgradeDef.description}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBuyUpgrade(inspectedUpgradeDef.id)}
                    className="mc-btn px-3 py-1 text-[10px] text-[#55FFFF]"
                  >
                    Unlock
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#28007F] text-[10px]">
                <span className="text-[#FFFF55]">
                  Active Trap Queue ({teamUpgrades?.traps.length ?? 0}/3):
                </span>
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2].map((idx) => {
                    const t = teamUpgrades?.traps[idx];
                    return (
                      <span
                        key={idx}
                        className="px-2 py-0.5 bg-[#1a0933] border border-[#5000FF] text-white"
                      >
                        #{idx + 1}:{' '}
                        {t
                          ? t === 'trap_alarm'
                            ? 'Alarm'
                            : t === 'trap_counter'
                              ? 'Counter'
                              : 'Blindness'
                          : 'Empty'}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}

        {/* BOTTOM PLAYER HOTBAR INVENTORY ROW (Just like Minecraft 1.8.9 Chest GUI!) */}
        <div className="pt-1">
          <div className="flex items-center justify-between text-[10px] text-[#3f3f3f] mb-1">
            <span>Hotbar Inventory</span>
            <span>Press E or ESC to close</span>
          </div>
          <div className="grid grid-cols-9 gap-1 bg-[#8b8b8b] p-1 border-2 border-t-[#373737] border-l-[#373737] border-r-white border-b-white">
            {Array.from({ length: 9 }, (_, idx) => {
              const slot = inventory[idx];
              const isHeld = hotbarIndex === idx;
              return (
                <div
                  key={idx}
                  className={`aspect-square relative flex items-center justify-center ${
                    isHeld ? 'mc-gui-slot-selected' : 'mc-gui-slot'
                  }`}
                >
                  <span className="absolute top-0.5 left-1 text-[8px] text-[#373737] leading-none">
                    {idx + 1}
                  </span>
                  {slot?.itemId && (
                    <>
                      <ItemIcon
                        itemId={slot.itemId}
                        teamColor={playerTeam}
                        size={26}
                      />
                      {slot.count > 1 && (
                        <span className="absolute bottom-0.5 right-1 text-[10px] text-white pixel-shadow leading-none">
                          {slot.count}
                        </span>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
