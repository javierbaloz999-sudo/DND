/**
 * Persistent recent sales log shared between ShopModal (Tienda general)
 * and MerchantShopModal (Tienda de mercaderes PNJ).
 * Helps the DM remember what items were sold recently and at what price
 * (especially consumables, ammo, oils, improvised prices, etc.).
 */

export const SHOP_SALES_LOG_KEY = 'dndTracker_ShopSalesLog';
const MAX_SALES_ENTRIES = 80;

export function loadShopSalesLog() {
  try {
    const raw = localStorage.getItem(SHOP_SALES_LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveShopSalesLog(list) {
  try {
    localStorage.setItem(SHOP_SALES_LOG_KEY, JSON.stringify(list.slice(0, MAX_SALES_ENTRIES)));
  } catch {
    // ignore quota errors
  }
}

/**
 * Records a completed sale and returns the updated list.
 * @param {object} entry
 * @param {string} entry.itemName
 * @param {number} [entry.qty=1]
 * @param {number} entry.totalCp
 * @param {number} [entry.unitCp]
 * @param {string} [entry.buyerName]
 * @param {string} [entry.merchantName]
 * @param {string} [entry.category]
 * @param {boolean} [entry.isFree=false]
 * @param {boolean} [entry.isCustomPrice=false]
 * @param {'shop'|'merchant'} [entry.source='shop']
 */
export function recordShopSale(entry) {
  const qty = Math.max(1, Number(entry?.qty) || 1);
  const totalCp = Math.max(0, Math.round(Number(entry?.totalCp) || 0));
  const unitCp = entry?.unitCp != null
    ? Math.max(0, Math.round(Number(entry.unitCp) || 0))
    : Math.round(totalCp / qty);

  const item = {
    id: `sale_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ts: Date.now(),
    itemName: String(entry?.itemName || 'Objeto').trim(),
    qty,
    unitCp,
    totalCp,
    buyerName: String(entry?.buyerName || '').trim(),
    merchantName: String(entry?.merchantName || '').trim(),
    category: String(entry?.category || '').trim(),
    isFree: Boolean(entry?.isFree || totalCp === 0),
    isCustomPrice: Boolean(entry?.isCustomPrice),
    source: entry?.source || 'shop',
  };

  const next = [item, ...loadShopSalesLog()].slice(0, MAX_SALES_ENTRIES);
  saveShopSalesLog(next);
  return next;
}

export function removeShopSale(id) {
  const next = loadShopSalesLog().filter(s => s.id !== id);
  saveShopSalesLog(next);
  return next;
}

export function clearShopSalesLog() {
  saveShopSalesLog([]);
  return [];
}

/**
 * Finds the most recent non-free sale for an item name (case-insensitive).
 */
export function getLastSaleForItem(salesLog, itemName) {
  const norm = String(itemName || '').trim().toLowerCase();
  if (!norm || !Array.isArray(salesLog)) return null;
  return salesLog.find(s => !s.isFree && String(s.itemName || '').trim().toLowerCase() === norm) || null;
}

export function formatSaleTime(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    const hhmm = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    if (sameDay) return `Hoy ${hhmm}`;
    const ddmm = d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
    return `${ddmm} ${hhmm}`;
  } catch {
    return '';
  }
}
