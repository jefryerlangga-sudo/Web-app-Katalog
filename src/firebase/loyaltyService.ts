import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './config';
import { bumpOrderDemand } from './demandStats';
import { getUserProfile } from './usersService';
import type { Order, Product } from '../types/product';
import {
  DEFAULT_LOYALTY_SETTINGS,
  LoyaltySettings,
  LoyaltyWallet,
  adjustWalletPoints,
  applyYearReset,
  calculateOrderLoyalty,
  clampSettings,
  earnsLoyalty,
  emptyWallet,
  jakartaMonth,
  jakartaYear,
  normalizePromoSkuPoints,
  pointsEarned,
  presentWallet,
  rollBatteryMonth,
  shiftMonth,
  starForSpend,
  type LoyaltyLedgerEntry,
  type StarTierSetting,
} from '../lib/loyalty';

const SETTINGS = 'loyaltySettings';
const WALLETS = 'loyaltyWallets';

function num(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseSettings(data: Record<string, unknown> | undefined): LoyaltySettings {
  if (!data) return DEFAULT_LOYALTY_SETTINGS;
  const tiers = Array.isArray(data.tiers) ? data.tiers : [];
  return clampSettings({
    pointRupiah: num(data.pointRupiah, DEFAULT_LOYALTY_SETTINGS.pointRupiah),
    pointValue: num(data.pointValue, DEFAULT_LOYALTY_SETTINGS.pointValue),
    redeemMin: num(data.redeemMin, DEFAULT_LOYALTY_SETTINGS.redeemMin),
    expiryEnabled: Boolean(data.expiryEnabled),
    expiryMonths: num(data.expiryMonths, 12),
    annualReset: data.annualReset !== false,
    starApplyNextMonth: data.starApplyNextMonth !== false,
    tiers: tiers.map((tier) => {
      const row = tier as Partial<StarTierSetting>;
      return {
        level: (row.level === 2 || row.level === 3 ? row.level : 1) as 1 | 2 | 3,
        minSpend: num(row.minSpend),
        ogTenths: num(row.ogTenths),
        otherTenths: num(row.otherTenths),
      };
    }),
    promoSkuPoints: normalizePromoSkuPoints(data.promoSkuPoints),
  });
}

function parseLedger(value: unknown): LoyaltyLedgerEntry[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-60).map((entry) => {
    const row = entry as Partial<LoyaltyLedgerEntry>;
    return {
      orderId: String(row.orderId || ''),
      at: String(row.at || ''),
      earned: Math.max(0, Math.floor(num(row.earned))),
      redeemed: Math.max(0, Math.floor(num(row.redeemed))),
      remainder: Math.max(0, Math.floor(num(row.remainder))),
      accessoryPaid: Math.max(0, Math.floor(num(row.accessoryPaid))),
      batteryOg: Math.max(0, Math.floor(num(row.batteryOg))),
      batteryOther: Math.max(0, Math.floor(num(row.batteryOther))),
    };
  });
}

export function parseWallet(data: Record<string, unknown> | undefined, month = jakartaMonth()): LoyaltyWallet {
  if (!data) return emptyWallet(month);
  const level = num(data.starLevel);
  const yearKey = Math.floor(num(data.yearKey));
  return {
    points: Math.max(0, Math.floor(num(data.points))),
    remainder: Math.max(0, Math.floor(num(data.remainder))),
    starLevel: level === 1 || level === 2 || level === 3 ? level : 0,
    starOgTenths: Math.max(0, Math.floor(num(data.starOgTenths))),
    starOtherTenths: Math.max(0, Math.floor(num(data.starOtherTenths))),
    starMonth: typeof data.starMonth === 'string' ? data.starMonth : '',
    monthKey: typeof data.monthKey === 'string' ? data.monthKey : month,
    monthBatterySpend: Math.max(0, Math.floor(num(data.monthBatterySpend))),
    monthOgSpend: Math.max(0, Math.floor(num(data.monthOgSpend))),
    monthOtherSpend: Math.max(0, Math.floor(num(data.monthOtherSpend))),
    yearKey: yearKey > 0 ? yearKey : 0,
    ledger: parseLedger(data.ledger),
  };
}

export async function readLoyaltySettings(): Promise<LoyaltySettings> {
  try {
    const snap = await getDoc(doc(db, SETTINGS, 'config'));
    return parseSettings(snap.exists() ? (snap.data() as Record<string, unknown>) : undefined);
  } catch {
    return DEFAULT_LOYALTY_SETTINGS;
  }
}

export async function saveLoyaltySettings(settings: LoyaltySettings): Promise<void> {
  await setDoc(doc(db, SETTINGS, 'config'), clampSettings(settings));
}

export async function savePromoSkuPoints(promoSkuPoints: Record<string, number>): Promise<LoyaltySettings> {
  const latest = await readLoyaltySettings();
  const next = clampSettings({
    ...latest,
    promoSkuPoints: normalizePromoSkuPoints(promoSkuPoints),
  });
  await setDoc(doc(db, SETTINGS, 'config'), next);
  return next;
}

export async function readWallet(uid: string, now = new Date()): Promise<LoyaltyWallet> {
  const month = jakartaMonth(now);
  try {
    const [snap, settings] = await Promise.all([getDoc(doc(db, WALLETS, uid)), readLoyaltySettings()]);
    const stored = parseWallet(snap.exists() ? (snap.data() as Record<string, unknown>) : undefined, month);
    const applied = applyYearReset(stored, now, settings.annualReset);
    if (snap.exists() && applied.changed) {
      await updateDoc(doc(db, WALLETS, uid), {
        points: applied.wallet.points,
        remainder: applied.wallet.remainder,
        yearKey: applied.wallet.yearKey,
      }).catch(() => undefined);
    }
    return presentWallet(applied.wallet, settings.annualReset, now);
  } catch {
    return emptyWallet(month);
  }
}

export async function saveWallet(uid: string, wallet: LoyaltyWallet): Promise<void> {
  await setDoc(doc(db, WALLETS, uid), wallet);
}

export async function adjustCustomerWalletPoints(
  uid: string,
  delta: number,
  now = new Date(),
  note = 'Penyesuaian admin'
): Promise<LoyaltyWallet> {
  const [snap, settings] = await Promise.all([getDoc(doc(db, WALLETS, uid)), readLoyaltySettings()]);
  const month = jakartaMonth(now);
  const current = parseWallet(snap.exists() ? (snap.data() as Record<string, unknown>) : undefined, month);
  const updated = adjustWalletPoints(current, delta, now, settings.annualReset, note);
  await saveWallet(uid, updated);
  return presentWallet(updated, settings.annualReset, now);
}

/** Admin confirms a paid order. Accessory points and battery Star spend update here. */
export function creditPaidOrder(
  wallet: LoyaltyWallet,
  settings: LoyaltySettings,
  accessoryPaid: number,
  batteryPaid: number,
  pointsRedeemed: number,
  now = new Date(),
  split?: { og?: number; other?: number; orderId?: string; promoPoints?: number }
): LoyaltyWallet {
  const reset = applyYearReset(wallet, now, settings.annualReset).wallet;
  const current = rollBatteryMonth(reset, now);
  const earned = pointsEarned(accessoryPaid, current.remainder, settings);
  const promoPoints = Math.max(0, Math.floor(split?.promoPoints ?? 0));
  const totalEarned = earned.points + promoPoints;
  const redeemed = Math.max(0, Math.floor(pointsRedeemed));
  const og = Math.max(0, Math.floor(split?.og ?? 0));
  const other = Math.max(0, Math.floor(split?.other ?? Math.max(0, Math.floor(batteryPaid) - og)));
  const battery = og + other;
  const spend = current.monthBatterySpend + battery;
  const star = starForSpend(spend, settings);
  const month = jakartaMonth(now);
  const applyMonth = settings.starApplyNextMonth ? shiftMonth(month, 1) : month;
  const points = Math.max(0, current.points - redeemed) + totalEarned;
  const entry: LoyaltyLedgerEntry = {
    orderId: String(split?.orderId || ''),
    at: now.toISOString(),
    earned: totalEarned,
    redeemed,
    remainder: earned.remainder,
    accessoryPaid: Math.max(0, Math.floor(accessoryPaid)),
    batteryOg: og,
    batteryOther: other,
  };
  return {
    points,
    remainder: earned.remainder,
    starLevel: star.level,
    starOgTenths: star.ogTenths,
    starOtherTenths: star.otherTenths,
    starMonth: applyMonth,
    monthKey: month,
    monthBatterySpend: spend,
    monthOgSpend: current.monthOgSpend + og,
    monthOtherSpend: current.monthOtherSpend + other,
    yearKey: current.yearKey || jakartaYear(now),
    ledger: [...current.ledger, entry].slice(-60),
  };
}

/** Credits a grosir order once, after admin marks it confirmed or completed. */
export async function creditOrderLoyalty(order: Order, catalog: Product[]): Promise<void> {
  if (!order.id) return;
  const profile = await getUserProfile(order.userId);
  if (!profile || !earnsLoyalty(profile.role)) return;
  const mark = doc(db, 'loyaltyCredits', order.id);
  const already = await getDoc(mark);
  if (already.exists()) return;
  const settings = await readLoyaltySettings();
  const snap = await getDoc(doc(db, WALLETS, order.userId));
  const wallet = parseWallet(snap.exists() ? (snap.data() as Record<string, unknown>) : undefined);
  const now = new Date();
  const reset = applyYearReset(wallet, now, settings.annualReset).wallet;
  const summary = calculateOrderLoyalty(order.items, catalog, reset.remainder, settings, profile.role);
  await saveWallet(
    order.userId,
    creditPaidOrder(wallet, settings, summary.accessoryPaid, summary.batteryPaid, order.pointsRedeemed || 0, now, {
      og: summary.batteryOg,
      other: summary.batteryOther,
      orderId: order.id,
      promoPoints: summary.promoPoints,
    })
  );
  await setDoc(mark, { orderId: order.id, at: now.toISOString() });
  for (const line of order.items) await bumpOrderDemand(line.sku);
}

export function activeStar(wallet: LoyaltyWallet, now = new Date()): { ogTenths: number; otherTenths: number; level: number } {
  const month = jakartaMonth(now);
  if (!wallet.starMonth || wallet.starMonth !== month) return { ogTenths: 0, otherTenths: 0, level: 0 };
  return { ogTenths: wallet.starOgTenths, otherTenths: wallet.starOtherTenths, level: wallet.starLevel };
}
