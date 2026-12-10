/**
 * End-user markup over today's grosir selling price.
 * One value for the catalog API, promo prices, and Firestore order checks.
 * Firestore rules repeat the derived integers (see endUserPrice).
 */
export const END_USER_MARKUP = 0.3;

/** End-user prices round up to this many rupiah. */
export const END_USER_PRICE_STEP = 500;

export type CatalogTier = 'grosir' | 'end_user';

/**
 * Grosir pays the stored selling price.
 * End user pays that price + 30%, rounded UP to the nearest Rp500.
 *
 * Integer math, same as Firestore rules:
 *   whole = round(base)
 *   steps = (whole * 13 + 4999) // 5000
 *   price = steps * 500
 * 13 is (1 + 0.30) * 10. A price already on a Rp500 boundary stays.
 * Rp87.900 (grosir 67.600) becomes Rp88.000. Rp87.200 (grosir 67.076) becomes Rp87.500.
 */
export function endUserPrice(base: number): number {
  if (!Number.isFinite(base) || base <= 0) return 0;
  const whole = Math.round(base);
  const steps = Math.floor((whole * 13 + 4999) / 5000);
  return steps * END_USER_PRICE_STEP;
}

export function priceForTier(amount: number, tier: CatalogTier): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  if (tier === 'end_user') return endUserPrice(amount);
  return amount;
}

export function promoForTier<T extends { minPurchase: number; items: Array<{ promoPrice: number }> }>(
  promo: T,
  tier: CatalogTier
): T {
  if (tier !== 'end_user') return promo;
  return {
    ...promo,
    minPurchase: priceForTier(promo.minPurchase, tier),
    items: promo.items.map((item) => ({
      ...item,
      promoPrice: priceForTier(item.promoPrice, tier),
    })),
  };
}
