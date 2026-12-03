import { collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc } from 'firebase/firestore';
import { db } from './config';

export interface DemandRow {
  sku: string;
  carts: number;
  orders: number;
  score: number;
}

export async function bumpCartDemand(sku: string): Promise<void> {
  const id = sku.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (!id) return;
  const ref = doc(db, 'demandStats', id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { sku, carts: 1, orders: 0, score: 1 });
      return;
    }
    const data = snap.data();
    const carts = Math.max(0, Number(data.carts) || 0) + 1;
    const orders = Math.max(0, Number(data.orders) || 0);
    await setDoc(ref, { sku, carts, orders, score: orders * 1000 + carts });
  } catch {
    /* Recommendations are optional. A missing rules publish must not block the cart. */
  }
}

export async function bumpOrderDemand(sku: string): Promise<void> {
  const id = sku.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (!id) return;
  const ref = doc(db, 'demandStats', id);
  try {
    const snap = await getDoc(ref);
    const carts = snap.exists() ? Math.max(0, Number(snap.data().carts) || 0) : 0;
    const orders = (snap.exists() ? Math.max(0, Number(snap.data().orders) || 0) : 0) + 1;
    await setDoc(ref, { sku, carts, orders, score: orders * 1000 + carts });
  } catch {
    /* ignore */
  }
}

export async function topDemand(max = 8): Promise<DemandRow[]> {
  try {
    const snap = await getDocs(query(collection(db, 'demandStats'), orderBy('score', 'desc'), limit(max)));
    return snap.docs.map((entry) => {
      const data = entry.data();
      return {
        sku: String(data.sku || entry.id),
        carts: Number(data.carts) || 0,
        orders: Number(data.orders) || 0,
        score: Number(data.score) || 0,
      };
    });
  } catch {
    return [];
  }
}
