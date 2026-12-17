import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LOYALTY_SETTINGS,
  adjustWalletPoints,
  applyYearReset,
  calculateOrderLoyalty,
  clampSettings,
  clampTenths,
  emptyWallet,
  jakartaYear,
  lineStarDiscount,
  nextStarGap,
  pointsDiscount,
  pointsEarned,
  shiftMonth,
  starForSpend,
} from '../src/lib/loyalty.ts';
import { creditPaidOrder, parseSettings } from '../src/firebase/loyaltyService.ts';

test('accessory points ignore the remainder under Rp100.000', () => {
  assert.deepEqual(pointsEarned(250_000, 0, DEFAULT_LOYALTY_SETTINGS), { points: 2, remainder: 50_000 });
  assert.deepEqual(pointsEarned(99_999, 0, DEFAULT_LOYALTY_SETTINGS), { points: 0, remainder: 99_999 });
  assert.deepEqual(pointsEarned(50_000, 50_000, DEFAULT_LOYALTY_SETTINGS), { points: 1, remainder: 0 });
});

test('one point is Rp1.000 and fewer than 10 points do not redeem', () => {
  assert.equal(pointsDiscount(9, DEFAULT_LOYALTY_SETTINGS), 0);
  assert.equal(pointsDiscount(10, DEFAULT_LOYALTY_SETTINGS), 10_000);
});

test('star levels and hard caps', () => {
  assert.equal(starForSpend(999_999, DEFAULT_LOYALTY_SETTINGS).level, 0);
  assert.deepEqual(starForSpend(1_000_000, DEFAULT_LOYALTY_SETTINGS), { level: 1, ogTenths: 30, otherTenths: 20 });
  const star2 = starForSpend(3_000_000, DEFAULT_LOYALTY_SETTINGS);
  assert.equal(star2.level, 2);
  assert.equal(star2.ogTenths, 60);
  assert.equal(star2.otherTenths, 35);
  const star3 = starForSpend(5_000_000, DEFAULT_LOYALTY_SETTINGS);
  assert.equal(star3.level, 3);
  assert.equal(star3.ogTenths, 100);
  assert.equal(star3.otherTenths, 50);
  assert.equal(clampTenths('OG', 250), 100);
  assert.equal(clampTenths('HX', 80), 50);
  assert.equal(clampTenths('LF', 80), 50);
  const raised = clampSettings({
    ...DEFAULT_LOYALTY_SETTINGS,
    tiers: DEFAULT_LOYALTY_SETTINGS.tiers.map((tier) => ({ ...tier, ogTenths: 400, otherTenths: 400 })),
  });
  assert.equal(raised.tiers[2].ogTenths, 100);
  assert.equal(raised.tiers[2].otherTenths, 50);
});

test('star discount is off the grosir line and stays inside the hard cap', () => {
  assert.equal(lineStarDiscount('OG', 1_000_000, 100, 50), 100_000);
  assert.equal(lineStarDiscount('HX', 1_000_000, 100, 35), 35_000);
  assert.equal(lineStarDiscount('LF', 2_000_000, 100, 50), 100_000);
  assert.equal(lineStarDiscount('OG', 1_000_000, 400, 400), 100_000);
  assert.equal(lineStarDiscount('HX', 1_000_000, 400, 400), 50_000);
});

test('points reset on 1 January WIB and an unstamped wallet keeps its balance', () => {
  const stamped = {
    ...emptyWallet('2025-12'),
    points: 40,
    remainder: 20_000,
    yearKey: 2025,
    starLevel: 2 as const,
    starOgTenths: 60,
    starOtherTenths: 35,
    starMonth: '2026-01',
  };
  const wiped = applyYearReset(stamped, new Date('2026-01-01T03:00:00.000Z'), true);
  assert.equal(wiped.wiped, true);
  assert.equal(wiped.wallet.points, 0);
  assert.equal(wiped.wallet.remainder, 0);
  assert.equal(wiped.wallet.yearKey, 2026);
  assert.equal(wiped.wallet.starLevel, 2);
  assert.equal(wiped.wallet.starOgTenths, 60);

  const legacy = { ...emptyWallet('2026-12'), points: 12, remainder: 5_000, yearKey: 0, starLevel: 1 as const };
  const kept = applyYearReset(legacy, new Date('2026-12-10T03:00:00.000Z'), true);
  assert.equal(kept.wiped, false);
  assert.equal(kept.wallet.points, 12);
  assert.equal(kept.wallet.remainder, 5_000);
  assert.equal(kept.wallet.yearKey, jakartaYear(new Date('2026-12-10T03:00:00.000Z')));
  assert.equal(kept.wallet.starLevel, 1);

  const credited = creditPaidOrder(
    stamped,
    DEFAULT_LOYALTY_SETTINGS,
    100_000,
    0,
    10,
    new Date('2026-01-01T03:00:00.000Z'),
    { orderId: 'ORD-NEW-YEAR' }
  );
  assert.equal(credited.points, 1);
  assert.equal(credited.remainder, 0);
  assert.equal(credited.yearKey, 2026);
  assert.equal(credited.ledger.at(-1)?.earned, 1);
  assert.equal(credited.ledger.at(-1)?.redeemed, 10);
});

test('a level earned this month is stored for the next month by default', () => {
  assert.equal(DEFAULT_LOYALTY_SETTINGS.starApplyNextMonth, true);
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(nextStarGap(1_000_000, DEFAULT_LOYALTY_SETTINGS)?.next, 2);
  assert.equal(nextStarGap(5_000_000, DEFAULT_LOYALTY_SETTINGS), null);
});

test('promoSkuPoints overrides rupiah-based accessory points for approved grosir/customer only', () => {
  const settings = parseSettings({
    pointRupiah: 100_000,
    promoSkuPoints: {
      'PROMO-1': 5,
      'PROMO-ZERO': 0,
      '': 99,
      INVALID: -3,
    },
  });
  assert.deepEqual(settings.promoSkuPoints, {
    'PROMO-1': 5,
    'PROMO-ZERO': 0,
    INVALID: 0,
  });

  const catalog = [
    { id: 'PROMO-1', sku: 'PROMO-1', category: 'Charger & Adapter', brand: 'Foomee' },
    { id: 'PROMO-ZERO', sku: 'PROMO-ZERO', category: 'Kabel Data', brand: 'Olike' },
    { id: 'REG-1', sku: 'REG-1', category: 'Charger & Adapter', brand: 'Anker' },
    { id: 'BAT-OG', sku: 'BAT-OG', category: 'Baterai', brand: 'OG' },
  ];
  const lines = [
    { productId: 'PROMO-1', sku: 'PROMO-1', unitPrice: 100_000, quantity: 3 },
    { productId: 'PROMO-ZERO', sku: 'PROMO-ZERO', unitPrice: 200_000, quantity: 1 },
    { productId: 'REG-1', sku: 'REG-1', unitPrice: 150_000, quantity: 1 },
    { productId: 'BAT-OG', sku: 'BAT-OG', unitPrice: 120_000, quantity: 2 },
  ];

  // Approved grosir: PROMO-1 gives 5*3 = 15 points (excluded from rupiah division),
  // PROMO-ZERO gives 0 points (excluded from rupiah division), REG-1 gives 150.000 -> 1 point + 50.000 remainder.
  const grosir = calculateOrderLoyalty(lines, catalog, 0, settings, 'grosir');
  assert.equal(grosir.promoPoints, 15);
  assert.equal(grosir.regularPoints, 1);
  assert.equal(grosir.points, 16);
  assert.equal(grosir.remainder, 50_000);
  assert.equal(grosir.accessoryPaid, 150_000);
  assert.equal(grosir.batteryOg, 240_000);

  // Legacy approved customer also earns promo SKU points
  const customer = calculateOrderLoyalty(lines, catalog, 0, settings, 'customer');
  assert.equal(customer.points, 16);

  // End User and Sales must NOT earn promo SKU or regular points
  const endUser = calculateOrderLoyalty(lines, catalog, 0, settings, 'end_user');
  assert.equal(endUser.points, 0);
  assert.equal(endUser.promoPoints, 0);
  assert.equal(endUser.batteryOg, 0);

  const sales = calculateOrderLoyalty(lines, catalog, 0, settings, 'sales');
  assert.equal(sales.points, 0);
  assert.equal(sales.promoPoints, 0);

  // Crediting paid order combines promoPoints with regular points
  const wallet = creditPaidOrder(
    emptyWallet('2026-12'),
    settings,
    grosir.accessoryPaid,
    grosir.batteryPaid,
    0,
    new Date('2026-12-10T03:00:00.000Z'),
    { og: grosir.batteryOg, other: grosir.batteryOther, orderId: 'ORD-PROMO-PTS', promoPoints: grosir.promoPoints }
  );
  assert.equal(wallet.points, 16);
  assert.equal(wallet.remainder, 50_000);
  assert.equal(wallet.ledger.at(-1)?.earned, 16);
});

test('manual point adjustments forbid negative balances and preserve current WIB yearKey and Star fields', () => {
  const now = new Date('2026-12-10T03:00:00.000Z');
  const existing = {
    ...emptyWallet('2026-12'),
    points: 10,
    remainder: 35_000,
    yearKey: 0,
    starLevel: 2 as const,
    starOgTenths: 60,
    starOtherTenths: 35,
    starMonth: '2027-01',
    monthBatterySpend: 3_200_000,
    monthOgSpend: 2_000_000,
    monthOtherSpend: 1_200_000,
  };

  const added = adjustWalletPoints(existing, 5, now, true);
  assert.equal(added.points, 15);
  assert.equal(added.yearKey, 2026);
  assert.equal(added.starLevel, 2);
  assert.equal(added.starOgTenths, 60);
  assert.equal(added.starOtherTenths, 35);
  assert.equal(added.starMonth, '2027-01');
  assert.equal(added.remainder, 35_000);
  assert.equal(added.ledger.at(-1)?.earned, 5);

  const subtracted = adjustWalletPoints(added, -15, now, true);
  assert.equal(subtracted.points, 0);
  assert.equal(subtracted.yearKey, 2026);
  assert.equal(subtracted.starLevel, 2);
  assert.equal(subtracted.ledger.at(-1)?.redeemed, 15);

  assert.throws(() => adjustWalletPoints(subtracted, -1, now, true), /negatif/i);
  assert.throws(() => adjustWalletPoints(added, -16, now, true), /negatif/i);
});
