/** Loyalty math. Percents are stored in tenths: 35 = 3.5%, 100 = 10%. */
export const HARD_OG_TENTHS = 100;
export const HARD_OTHER_TENTHS = 50;

export interface StarTierSetting {
  level: 1 | 2 | 3;
  minSpend: number;
  ogTenths: number;
  otherTenths: number;
}

export interface LoyaltySettings {
  pointRupiah: number;
  pointValue: number;
  redeemMin: number;
  /** Kept so older documents still parse. The live switch is annualReset. */
  expiryEnabled: boolean;
  expiryMonths: number;
  /** Points and the carried remainder reset on 1 January WIB. Star is not reset. */
  annualReset: boolean;
  starApplyNextMonth: boolean;
  tiers: StarTierSetting[];
  /** Custom fixed points earned per unit for promo SKUs (Grosir/Customer only). */
  promoSkuPoints?: Record<string, number>;
}

export interface LoyaltyLedgerEntry {
  orderId: string;
  at: string;
  earned: number;
  redeemed: number;
  remainder: number;
  accessoryPaid: number;
  batteryOg: number;
  batteryOther: number;
}

export interface LoyaltyWallet {
  points: number;
  remainder: number;
  starLevel: 0 | 1 | 2 | 3;
  starOgTenths: number;
  starOtherTenths: number;
  /** YYYY-MM the stored star percents apply to. */
  starMonth: string;
  monthKey: string;
  monthBatterySpend: number;
  monthOgSpend: number;
  monthOtherSpend: number;
  /** 0 means the document has no yearKey yet. Treat that as the current year. */
  yearKey: number;
  ledger: LoyaltyLedgerEntry[];
}

export const DEFAULT_LOYALTY_SETTINGS: LoyaltySettings = {
  pointRupiah: 100_000,
  pointValue: 1_000,
  redeemMin: 10,
  expiryEnabled: false,
  expiryMonths: 12,
  annualReset: true,
  starApplyNextMonth: true,
  tiers: [
    { level: 1, minSpend: 1_000_000, ogTenths: 30, otherTenths: 20 },
    { level: 2, minSpend: 3_000_000, ogTenths: 60, otherTenths: 35 },
    { level: 3, minSpend: 5_000_000, ogTenths: 100, otherTenths: 50 },
  ],
  promoSkuPoints: {},
};

export function emptyWallet(monthKey = ''): LoyaltyWallet {
  return {
    points: 0,
    remainder: 0,
    starLevel: 0,
    starOgTenths: 0,
    starOtherTenths: 0,
    starMonth: '',
    monthKey,
    monthBatterySpend: 0,
    monthOgSpend: 0,
    monthOtherSpend: 0,
    yearKey: 0,
    ledger: [],
  };
}

export function clampTenths(brand: string, tenths: number): number {
  const hard = brand === 'OG' ? HARD_OG_TENTHS : HARD_OTHER_TENTHS;
  const value = Math.floor(Number(tenths) || 0);
  if (value < 0) return 0;
  return Math.min(value, hard);
}

export function normalizePromoSkuPoints(input: unknown): Record<string, number> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const normalized: Record<string, number> = {};
  for (const [rawKey, rawValue] of Object.entries(input)) {
    const sku = String(rawKey || '').trim();
    if (!sku) continue;
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) continue;
    normalized[sku] = Math.max(0, Math.floor(parsed));
  }
  return normalized;
}

export function promoSkuPointsFor(sku: string, settings: LoyaltySettings): number | null {
  const map = settings.promoSkuPoints;
  if (!map) return null;
  const wanted = String(sku || '').trim();
  if (!wanted) return null;
  if (Object.prototype.hasOwnProperty.call(map, wanted)) {
    const parsed = Number(map[wanted]);
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : null;
  }
  const lower = wanted.toLowerCase();
  for (const [key, rawValue] of Object.entries(map)) {
    if (key.trim().toLowerCase() === lower) {
      const parsed = Number(rawValue);
      return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : null;
    }
  }
  return null;
}

export function clampSettings(input: LoyaltySettings): LoyaltySettings {
  const tiers = [1, 2, 3].map((level) => {
    const found = input.tiers.find((tier) => tier.level === level);
    return {
      level: level as 1 | 2 | 3,
      minSpend: Math.max(0, Math.floor(found?.minSpend ?? 0)),
      ogTenths: clampTenths('OG', found?.ogTenths ?? 0),
      otherTenths: clampTenths('HX', found?.otherTenths ?? 0),
    };
  });
  return {
    pointRupiah: Math.max(1, Math.floor(input.pointRupiah || DEFAULT_LOYALTY_SETTINGS.pointRupiah)),
    pointValue: Math.max(0, Math.floor(input.pointValue ?? DEFAULT_LOYALTY_SETTINGS.pointValue)),
    redeemMin: Math.max(0, Math.floor(input.redeemMin ?? DEFAULT_LOYALTY_SETTINGS.redeemMin)),
    expiryEnabled: Boolean(input.expiryEnabled),
    expiryMonths: Math.max(1, Math.floor(input.expiryMonths || 12)),
    annualReset: input.annualReset !== false,
    starApplyNextMonth: input.starApplyNextMonth !== false,
    tiers,
    promoSkuPoints: normalizePromoSkuPoints(input.promoSkuPoints),
  };
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function wibDate(date = new Date()): Date {
  return new Date(date.getTime() + WIB_OFFSET_MS);
}

export function jakartaYear(date = new Date()): number {
  return wibDate(date).getUTCFullYear();
}

export function jakartaMonth(date = new Date()): string {
  const shifted = wibDate(date);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${month}`;
}

/** Approved grosir only. Sales and End User accounts do not earn or redeem. */
export function earnsLoyalty(role: string | null | undefined): boolean {
  return role === 'grosir' || role === 'customer';
}

export interface YearResetResult {
  wallet: LoyaltyWallet;
  changed: boolean;
  wiped: boolean;
}

/**
 * Missing yearKey (0) is the current year: stamp it and keep the balance.
 * A stored year that is not the current WIB year clears points and remainder.
 * Star fields are copied through unchanged.
 */
export function applyYearReset(wallet: LoyaltyWallet, now = new Date(), annualReset = true): YearResetResult {
  const year = jakartaYear(now);
  if (!wallet.yearKey) {
    return { wallet: { ...wallet, yearKey: year }, changed: true, wiped: false };
  }
  if (!annualReset || wallet.yearKey === year) {
    return { wallet, changed: false, wiped: false };
  }
  return {
    wallet: { ...wallet, points: 0, remainder: 0, yearKey: year },
    changed: true,
    wiped: true,
  };
}

export function rollBatteryMonth(wallet: LoyaltyWallet, now = new Date()): LoyaltyWallet {
  const month = jakartaMonth(now);
  if (wallet.monthKey === month) return wallet;
  return {
    ...wallet,
    monthKey: month,
    monthBatterySpend: 0,
    monthOgSpend: 0,
    monthOtherSpend: 0,
  };
}

export function presentWallet(wallet: LoyaltyWallet, annualReset = true, now = new Date()): LoyaltyWallet {
  return rollBatteryMonth(applyYearReset(wallet, now, annualReset).wallet, now);
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const index = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

export function pointsEarned(accessoryPaid: number, remainder: number, settings: LoyaltySettings): { points: number; remainder: number } {
  const step = Math.max(1, settings.pointRupiah);
  const total = Math.max(0, Math.floor(accessoryPaid)) + Math.max(0, Math.floor(remainder));
  return { points: Math.floor(total / step), remainder: total % step };
}

export interface LoyaltyOrderLine {
  productId?: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  category?: string;
  brand?: string;
}

export interface OrderLoyaltyBreakdown {
  points: number;
  regularPoints: number;
  promoPoints: number;
  remainder: number;
  accessoryPaid: number;
  batteryOg: number;
  batteryOther: number;
  batteryPaid: number;
}

export function calculateOrderLoyalty(
  lines: LoyaltyOrderLine[],
  catalog: Array<{ id?: string; sku: string; category: string; brand: string }>,
  remainder: number,
  settings: LoyaltySettings,
  role?: string | null
): OrderLoyaltyBreakdown {
  const safeRemainder = Math.max(0, Math.floor(remainder));
  if (role !== undefined && !earnsLoyalty(role)) {
    return {
      points: 0,
      regularPoints: 0,
      promoPoints: 0,
      remainder: safeRemainder,
      accessoryPaid: 0,
      batteryOg: 0,
      batteryOther: 0,
      batteryPaid: 0,
    };
  }

  let accessoryPaid = 0;
  let batteryOg = 0;
  let batteryOther = 0;
  let promoPoints = 0;

  for (const line of lines) {
    const product = catalog.find(
      (entry) => (line.productId && (entry.id || entry.sku) === line.productId) || entry.sku === line.sku
    );
    const category = line.category ?? product?.category ?? '';
    const brand = line.brand ?? product?.brand ?? '';
    const sku = String(line.sku || product?.sku || '').trim();
    const qty = Math.max(0, Math.floor(line.quantity || 0));
    const gross = Math.max(0, Math.floor((line.unitPrice || 0) * qty));
    const customPts = promoSkuPointsFor(sku, settings);

    if (category === 'Baterai') {
      if (brand === 'OG') batteryOg += gross;
      else batteryOther += gross;
    } else if (customPts === null) {
      accessoryPaid += gross;
    }

    if (customPts !== null) {
      promoPoints += customPts * qty;
    }
  }

  const earned = pointsEarned(accessoryPaid, safeRemainder, settings);
  return {
    points: earned.points + promoPoints,
    regularPoints: earned.points,
    promoPoints,
    remainder: earned.remainder,
    accessoryPaid,
    batteryOg,
    batteryOther,
    batteryPaid: batteryOg + batteryOther,
  };
}

export function adjustWalletPoints(
  wallet: LoyaltyWallet,
  delta: number,
  now = new Date(),
  annualReset = true,
  note = 'Penyesuaian admin'
): LoyaltyWallet {
  const change = Math.trunc(Number(delta));
  if (!Number.isFinite(change) || change === 0) {
    throw new Error('Jumlah perubahan poin harus berupa angka selain 0');
  }
  const reset = applyYearReset(wallet, now, annualReset).wallet;
  const nextPoints = reset.points + change;
  if (nextPoints < 0) {
    throw new Error('Poin customer tidak boleh negatif');
  }
  const year = jakartaYear(now);
  const entry: LoyaltyLedgerEntry = {
    orderId: note.trim() || 'Penyesuaian admin',
    at: now.toISOString(),
    earned: change > 0 ? change : 0,
    redeemed: change < 0 ? Math.abs(change) : 0,
    remainder: reset.remainder,
    accessoryPaid: 0,
    batteryOg: 0,
    batteryOther: 0,
  };
  return {
    ...reset,
    points: nextPoints,
    yearKey: year,
    ledger: [...reset.ledger, entry].slice(-60),
  };
}

export function starForSpend(spend: number, settings: LoyaltySettings): { level: 0 | 1 | 2 | 3; ogTenths: number; otherTenths: number } {
  const ranked = [...settings.tiers].sort((a, b) => b.minSpend - a.minSpend);
  for (const tier of ranked) {
    if (spend >= tier.minSpend) {
      return {
        level: tier.level,
        ogTenths: clampTenths('OG', tier.ogTenths),
        otherTenths: clampTenths('HX', tier.otherTenths),
      };
    }
  }
  return { level: 0, ogTenths: 0, otherTenths: 0 };
}

export function lineStarDiscount(brand: string, gross: number, ogTenths: number, otherTenths: number): number {
  const tenths = clampTenths(brand, brand === 'OG' ? ogTenths : otherTenths);
  const base = Math.max(0, Math.floor(gross));
  return Math.floor((base * tenths) / 1000);
}

export function pointsDiscount(points: number, settings: LoyaltySettings): number {
  const qty = Math.max(0, Math.floor(points));
  if (qty < settings.redeemMin) return 0;
  return qty * Math.max(0, settings.pointValue);
}

export function nextStarGap(spend: number, settings: LoyaltySettings): { next: number; target: number } | null {
  const upcoming = [...settings.tiers].sort((a, b) => a.minSpend - b.minSpend).find((tier) => spend < tier.minSpend);
  if (!upcoming) return null;
  return { next: upcoming.level, target: upcoming.minSpend };
}
