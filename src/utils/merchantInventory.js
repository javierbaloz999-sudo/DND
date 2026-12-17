import { generateId } from './index.jsx';
import { parseCopperPrice, formatCopperReadable } from './haggleUtils.js';
import { buildCreatureWeaponFromResource } from './generalResourcesStore.js';

/**
 * Converts a price string (e.g. "5 po", "25 pp") into a numeric gold value
 * suitable for creature.items[].value.
 */
export function priceStringToGold(priceStr) {
  if (typeof priceStr === 'number' && Number.isFinite(priceStr)) {
    return Math.max(0, Math.round(priceStr * 100) / 100);
  }
  const cp = parseCopperPrice(priceStr);
  if (cp > 0) return Math.round((cp / 100) * 100) / 100;
  const num = parseFloat(String(priceStr || '').replace(',', '.'));
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

/**
 * Formats an item's display price (prefers explicit item.price string, falls back to item.value in po).
 */
export function formatItemPrice(item) {
  if (!item) return '';
  if (item.price && String(item.price).trim()) return String(item.price).trim();
  const val = Number(item.value);
  if (Number.isFinite(val) && val > 0) {
    const cp = Math.round(val * 100);
    return formatCopperReadable(cp) || `${val} po`;
  }
  return '';
}

/**
 * Converts a legacy creature.merchantItems entry into a unified creature.items entry.
 */
export function legacyMerchantItemToInventoryItem(mItem) {
  const priceStr = mItem.price && String(mItem.price).trim() ? String(mItem.price).trim() : '1 po';
  return {
    id: mItem.id || generateId(),
    name: mItem.title || mItem.name || 'Objeto',
    quantity: Math.max(1, Number(mItem.quantity ?? mItem.qty ?? 1) || 1),
    value: priceStringToGold(priceStr),
    price: priceStr,
    weight: Number(mItem.weight) || 0,
    description: mItem.content || mItem.description || '',
    category: mItem.itemCategory || mItem.category || 'Equipo',
    itemCategory: mItem.itemCategory || mItem.category || 'Equipo',
    rarity: mItem.rarity || '',
    icon: mItem.icon || '',
    forSale: true,
  };
}

/**
 * Merges creature.items with any legacy creature.merchantItems (without duplicates).
 * Returns a clean unified items array where legacy merchant items are marked forSale: true.
 */
export function getUnifiedCreatureItems(creature) {
  const baseItems = Array.isArray(creature?.items) ? creature.items : [];
  const legacyItems = Array.isArray(creature?.merchantItems) ? creature.merchantItems : [];
  if (legacyItems.length === 0) return baseItems;

  const existingIds = new Set(baseItems.map((it) => it.id));
  const merged = [...baseItems];
  for (const mItem of legacyItems) {
    if (!mItem || existingIds.has(mItem.id)) continue;
    merged.push(legacyMerchantItemToInventoryItem(mItem));
    existingIds.add(mItem.id);
  }
  return merged;
}

/**
 * Returns all items currently for sale by a creature (unified items with forSale: true
 * + any unmigrated legacy merchantItems), normalized so both `name` and `title`,
 * `description` and `content`, `price` and `quantity` are present.
 */
export function getCreatureForSaleItems(creature) {
  if (!creature) return [];
  const unified = getUnifiedCreatureItems(creature);
  return unified
    .filter((it) => it && it.forSale && (Number(it.quantity ?? 1) || 0) > 0)
    .map((it) => {
      const price = formatItemPrice(it) || '1 po';
      return {
        ...it,
        name: it.name || it.title || 'Objeto',
        title: it.name || it.title || 'Objeto',
        description: it.description || it.content || '',
        content: it.description || it.content || '',
        price,
        quantity: Math.max(1, Number(it.quantity ?? 1) || 1),
      };
    });
}

/**
 * Builds an update patch `{ items, merchantItems: [] }` after applying `updater(unifiedItems)`.
 * Automatically migrates legacy merchantItems into creature.items on first write.
 */
export function buildUnifiedItemsPatch(creature, updater) {
  const unified = getUnifiedCreatureItems(creature);
  const nextItems = updater(unified);
  return {
    items: nextItems,
    merchantItems: [],
  };
}

/**
 * Decrements stock of a sold item from a merchant creature's unified inventory.
 * If quantity drops to 0, removes the item from the merchant's inventory.
 */
export function buildDecrementStockPatch(creature, itemId, qtySold = 1) {
  if (!creature || !itemId) return null;
  const amount = Math.max(1, Number(qtySold) || 1);
  const unified = getUnifiedCreatureItems(creature);
  const idx = unified.findIndex((it) => it.id === itemId);
  if (idx === -1) return null;

  const target = unified[idx];
  const currentQty = Math.max(1, Number(target.quantity ?? 1) || 1);
  const remaining = currentQty - amount;

  const nextItems = remaining > 0
    ? unified.map((it, i) => (i === idx ? { ...it, quantity: remaining } : it))
    : unified.filter((_, i) => i !== idx);

  return {
    items: nextItems,
    merchantItems: [],
  };
}

/**
 * Checks whether an inventory item is currently equipped in creature.weapons.
 */
export function isItemEquippedAsWeapon(creature, item) {
  if (!creature || !item) return false;
  const weapons = Array.isArray(creature.weapons) ? creature.weapons : [];
  const lowerName = String(item.name || item.title || '').trim().toLowerCase();
  if (!lowerName) return false;
  return weapons.some(
    (w) => (item.id && w?.sourceItemId === item.id) || String(w?.name || '').trim().toLowerCase() === lowerName
  );
}

/**
 * Toggles equipping/unequipping an inventory weapon in creature.weapons.
 * Returns a `{ weapons }` patch ready for onUpdateCreature.
 */
export function buildToggleWeaponEquipPatch(creature, item) {
  if (!creature || !item) return null;
  const weapons = Array.isArray(creature.weapons) ? creature.weapons : [];
  const lowerName = String(item.name || item.title || '').trim().toLowerCase();
  if (!lowerName) return null;

  const alreadyEquipped = isItemEquippedAsWeapon(creature, item);
  if (alreadyEquipped) {
    const nextWeapons = weapons.filter(
      (w) => !( (item.id && w?.sourceItemId === item.id) || String(w?.name || '').trim().toLowerCase() === lowerName )
    );
    return { weapons: nextWeapons };
  }

  const built = buildCreatureWeaponFromResource({
    ...item,
    title: item.name || item.title || 'Arma',
    content: item.description || item.content || '',
    itemCategory: item.itemCategory || item.category || 'Arma',
    isWeapon: true,
  });

  if (!built) return null;
  const weaponEntry = {
    ...built,
    id: generateId(),
    sourceItemId: item.id || null,
  };
  return { weapons: [...weapons, weaponEntry] };
}
