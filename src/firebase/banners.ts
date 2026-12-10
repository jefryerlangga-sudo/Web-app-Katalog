import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from './config';

export interface PromoBanner {
  id: string;
  url: string;
  path: string;
}

const DOC = doc(db, 'promoBanners', 'live');

export function parseBanners(data: Record<string, unknown> | undefined): PromoBanner[] {
  const items = Array.isArray(data?.items) ? data.items : [];
  return items
    .map((item) => {
      const row = item as Partial<PromoBanner>;
      const id = String(row.id || '').trim();
      const url = String(row.url || '').trim();
      const path = String(row.path || '').trim();
      if (!id || !url) return null;
      return { id, url, path };
    })
    .filter((item): item is PromoBanner => item != null)
    .slice(0, 12);
}

export function subscribeBanners(
  onData: (banners: PromoBanner[]) => void,
  onError: () => void
): () => void {
  return onSnapshot(DOC, (snap) => onData(parseBanners(snap.data() as Record<string, unknown> | undefined)), onError);
}

export async function saveBanners(items: PromoBanner[]): Promise<void> {
  await setDoc(DOC, { items: items.slice(0, 12) });
}

export async function uploadBanner(file: File): Promise<PromoBanner> {
  const id = `b${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').slice(-24) || 'banner.jpg';
  const path = `promoBanners/${id}-${safe}`;
  const stored = ref(storage, path);
  await uploadBytes(stored, file, { contentType: file.type || 'image/jpeg' });
  const url = await getDownloadURL(stored);
  return { id, url, path };
}

export async function deleteBannerFile(path: string): Promise<void> {
  if (!path.startsWith('promoBanners/')) return;
  await deleteObject(ref(storage, path)).catch(() => undefined);
}
