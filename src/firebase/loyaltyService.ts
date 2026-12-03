import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './config';
import { bumpOrderDemand } from './demandStats';
import { getUserProfile } from './usersService';
import type { Order, Product } from '../types/product';
import {
  DEFAULT_LOYALTY_SETTINGS,
  LoyaltySettings,
  LoyaltyWallet,
  clampSettings,
  emptyWallet,
  jakartaMonth,
  pointsEarned,
  shiftMonth,
  starForSpend,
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
  });
}

export function parseWallet(data: Record<string, unknown> | undefined, month = jakartaMonth()): LoyaltyWallet {
  if (!data) return emptyWallet(month);
  const level = num(data.starLevel);
  return {
    points: Math.max(0, Math.floor(num(data.points))),
    remainder: Math.max(0, Math.floor(num(data.remainder))),
    starLevel: level === 1 || level === 2 || level === 3 ? level : 0,
    starOgTenths: Math.max(0, Math.floor(num(data.starOgTenths))),
    starOtherTenths: Math.max(0, Math.floor(num(data.starOtherTenths))),
    starMonth: typeof data.starMonth === 'string' ? data.starMonth : '',
    monthKey: typeof data.monthKey === 'string' ? data.monthKey : month,
    monthBatterySpend: Math.max(0, Math.floor(num(data.monthBatterySpend))),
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

export async function readWallet(uid: string): Promise<LoyaltyWallet> {
  const month = jakartaMonth();
  try {
    const snap = await getDoc(doc(db, WALLETS, uid));
    return parseWallet(snap.exists() ? (snap.data() as Record<string, unknown>) : undefined, month);
  } catch {
    return emptyWallet(month);
  }
}

export async function saveWallet(uid: string, wallet: LoyaltyWallet): Promise<void> {
  await setDoc(doc(db, WALLETS, uid), wallet);
}

/** Admin confirms a paid order. Accessory points and battery Star spend update here. */
export function creditPaidOrder(
  wallet: LoyaltyWallet,
  settings: LoyaltySettings,
  accessoryPaid: number,
  batteryPaid: number,
  pointsRedeemed: number,
  now = new Date()
): LoyaltyWallet {
  const month = jakartaMonth(now);
  const current = wallet.monthKey === month ? wallet : { ...wallet, monthKey: month, monthBatterySpend: 0 };
  const earned = pointsEarned(accessoryPaid, current.remainder, settings);
  const spend = current.monthBatterySpend + Math.max(0, Math.floor(batteryPaid));
  const star = starForSpend(spend, settings);
  const applyMonth = settings.starApplyNextMonth ? shiftMonth(month, 1) : month;
  const points = Math.max(0, current.points - Math.max(0, Math.floor(pointsRedeemed))) + earned.points;
  return {
    points,
    remainder: earned.remainder,
    starLevel: star.level,
    starOgTenths: star.ogTenths,
    starOtherTenths: star.otherTenths,
    starMonth: applyMonth,
    monthKey: month,
    monthBatterySpend: spend,
  };
}

/** Credits a grosir order once, after admin marks it confirmed or completed. */
export async function creditOrderLoyalty(order: Order, catalog: Product[]): Promise<void> {
  if (!order.id) return;
  const profile = await getUserProfile(order.userId);
  if (!profile || (profile.role !== 'grosir' && profile.role !== 'customer')) return;
  const mark = doc(db, 'loyaltyCredits', order.id);
  const already = await getDoc(mark);
  if (already.exists()) return;
  const settings = await readLoyaltySettings();
  const wallet = await readWallet(order.userId);
  let accessory = 0;
  let battery = 0;
  for (const line of order.items) {
    const product = catalog.find((entry) => (entry.id || entry.sku) === line.productId || entry.sku === line.sku);
    const gross = line.unitPrice * line.quantity;
    if (product?.category === 'Baterai') battery += gross;
    else accessory += gross;
  }
  await saveWallet(order.userId, creditPaidOrder(wallet, settings, accessory, battery, order.pointsRedeemed || 0));
  await setDoc(mark, { orderId: order.id, at: new Date().toISOString() });
  for (const line of order.items) await bumpOrderDemand(line.sku);
}

export function activeStar(wallet: LoyaltyWallet, now = new Date()): { ogTenths: number; otherTenths: number; level: number } {
  const month = jakartaMonth(now);
  if (!wallet.starMonth || wallet.starMonth !== month) return { ogTenths: 0, otherTenths: 0, level: 0 };
  return { ogTenths: wallet.starOgTenths, otherTenths: wallet.starOtherTenths, level: wallet.starLevel };
}
