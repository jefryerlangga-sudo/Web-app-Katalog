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
  expiryEnabled: boolean;
  expiryMonths: number;
  starApplyNextMonth: boolean;
  tiers: StarTierSetting[];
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
}

export const DEFAULT_LOYALTY_SETTINGS: LoyaltySettings = {
  pointRupiah: 100_000,
  pointValue: 1_000,
  redeemMin: 10,
  expiryEnabled: false,
  expiryMonths: 12,
  starApplyNextMonth: true,
  tiers: [
    { level: 1, minSpend: 1_000_000, ogTenths: 30, otherTenths: 20 },
    { level: 2, minSpend: 3_000_000, ogTenths: 60, otherTenths: 35 },
    { level: 3, minSpend: 5_000_000, ogTenths: 100, otherTenths: 50 },
  ],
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
  };
}

export function clampTenths(brand: string, tenths: number): number {
  const hard = brand === 'OG' ? HARD_OG_TENTHS : HARD_OTHER_TENTHS;
  const value = Math.floor(Number(tenths) || 0);
  if (value < 0) return 0;
  return Math.min(value, hard);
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
    starApplyNextMonth: input.starApplyNextMonth !== false,
    tiers,
  };
}

export function jakartaMonth(date = new Date()): string {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${month}`;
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
