import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LOYALTY_SETTINGS,
  applyYearReset,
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
import { creditPaidOrder } from '../src/firebase/loyaltyService.ts';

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
