import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { db } from './config';
import { configuredWhatsAppNumber } from '../config/app';
import {
  SalesRep,
  defaultSalesReps,
  normalizeSalesCode,
  normalizeWaNumber,
} from '../lib/salesRep';

const COLLECTION = 'salesReps';

function parseRep(id: string, data: Record<string, unknown> | undefined): SalesRep | null {
  if (!data) return null;
  const code = normalizeSalesCode(String(data.code || id));
  const name = String(data.name || '').trim().slice(0, 80);
  if (!code || !name) return null;
  return {
    code,
    name,
    waNumber: normalizeWaNumber(String(data.waNumber || '')),
    active: data.active !== false,
  };
}

export async function readSalesRep(code: string): Promise<SalesRep | null> {
  const id = normalizeSalesCode(code);
  if (!id) return null;
  try {
    const snap = await getDoc(doc(db, COLLECTION, id));
    return snap.exists() ? parseRep(id, snap.data() as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function listSalesReps(): Promise<SalesRep[]> {
  const snap = await getDocs(collection(db, COLLECTION));
  return snap.docs
    .map((entry) => parseRep(entry.id, entry.data() as Record<string, unknown>))
    .filter((rep): rep is SalesRep => Boolean(rep))
    .sort((left, right) => left.name.localeCompare(right.name, 'id'));
}

export async function saveSalesRep(rep: SalesRep): Promise<void> {
  const code = normalizeSalesCode(rep.code);
  if (!code) throw new Error('Kode sales tidak valid');
  await setDoc(doc(db, COLLECTION, code), {
    code,
    name: rep.name.trim().slice(0, 80),
    waNumber: normalizeWaNumber(rep.waNumber),
    active: rep.active,
  });
}

/** Creates the owner and Ketut only when their documents are missing. */
export async function ensureDefaultSalesReps(): Promise<void> {
  for (const rep of defaultSalesReps(configuredWhatsAppNumber())) {
    const ref = doc(db, COLLECTION, rep.code);
    const snap = await getDoc(ref);
    if (!snap.exists()) await setDoc(ref, rep);
  }
}
