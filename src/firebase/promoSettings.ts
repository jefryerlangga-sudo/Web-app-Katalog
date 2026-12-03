import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './config';
import type { StorePromo, StorePromoItem } from '../lib/promo';

export type PromoTierDoc = 'grosir' | 'end_user';

export interface EditablePromo extends StorePromo {
  announcement: string;
  startsAt: string;
  endsAt: string;
}

export function emptyPromo(tier: PromoTierDoc): EditablePromo {
  return {
    id: tier,
    title: tier === 'grosir' ? 'Promo Grosir' : 'Promo End User',
    active: false,
    minPurchase: 0,
    brands: [],
    terms: [''],
    items: [],
    announcement: '',
    startsAt: '',
    endsAt: '',
  };
}

function items(value: unknown): StorePromoItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((row) => {
      const item = row as Partial<StorePromoItem>;
      return {
        sku: String(item.sku || '').trim(),
        brand: String(item.brand || '').trim(),
        promoPrice: Number(item.promoPrice) || 0,
        stock: Math.max(0, Math.floor(Number(item.stock) || 0)),
      };
    })
    .filter((item) => item.sku);
}

export function parsePromo(tier: PromoTierDoc, data: Record<string, unknown> | undefined): EditablePromo {
  const base = emptyPromo(tier);
  if (!data) return base;
  return {
    ...base,
    title: String(data.title || base.title),
    active: Boolean(data.active),
    minPurchase: Math.max(0, Number(data.minPurchase) || 0),
    brands: Array.isArray(data.brands) ? data.brands.map((brand) => String(brand)) : [],
    terms: Array.isArray(data.terms) && data.terms.length ? data.terms.map((term) => String(term)) : [''],
    items: items(data.items),
    announcement: String(data.announcement || ''),
    startsAt: String(data.startsAt || ''),
    endsAt: String(data.endsAt || ''),
  };
}

export function promoIsLive(promo: EditablePromo, now = Date.now()): boolean {
  if (!promo.active) return false;
  if (promo.startsAt && Date.parse(promo.startsAt) > now) return false;
  if (promo.endsAt && Date.parse(promo.endsAt) < now) return false;
  return true;
}

export async function readPromoTier(tier: PromoTierDoc): Promise<EditablePromo | null> {
  try {
    const snap = await getDoc(doc(db, 'promoSettings', tier));
    if (!snap.exists()) return null;
    return parsePromo(tier, snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function savePromoTier(tier: PromoTierDoc, promo: EditablePromo): Promise<void> {
  await setDoc(doc(db, 'promoSettings', tier), { ...promo, id: tier });
}
