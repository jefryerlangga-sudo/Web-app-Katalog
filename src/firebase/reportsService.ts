/**
 * Admin report reads. One query returns at most 200 user-day documents.
 * Order history is a separate capped query. Account roles come from the
 * directory the admin screen already listens to, so this read does not list users again.
 */
import { collection, doc, getDoc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { MAX_ORDERS_PER_REPORT } from '../lib/analyticsAggregate.ts';
import { db, handleFirestoreError, OperationType } from './config';

export interface DayDocument {
  id: string;
  fields: Record<string, unknown>;
}

export async function listAnalyticsDays(start: string, end: string, salesCode?: string): Promise<DayDocument[]> {
  try {
    const days = salesCode
      ? query(
          collection(db, 'analyticsHits'),
          where('salesRepCode', '==', salesCode),
          where('date', '>=', start),
          where('date', '<=', end),
          limit(MAX_ORDERS_PER_REPORT)
        )
      : query(
          collection(db, 'analyticsHits'),
          where('date', '>=', start),
          where('date', '<=', end),
          limit(MAX_ORDERS_PER_REPORT)
        );
    const snap = await getDocs(days);
    return snap.docs.map((entry) => ({
      id: entry.id,
      fields: entry.data() as Record<string, unknown>,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'analyticsHits');
  }
}

export async function readSalesTarget(): Promise<number> {
  try {
    const snap = await getDoc(doc(db, 'reportSettings', 'config'));
    const value = Number(snap.data()?.monthlyTarget);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

export async function saveSalesTarget(monthlyTarget: number): Promise<void> {
  await setDoc(doc(db, 'reportSettings', 'config'), {
    monthlyTarget: Math.max(0, Math.floor(monthlyTarget)),
  });
}

