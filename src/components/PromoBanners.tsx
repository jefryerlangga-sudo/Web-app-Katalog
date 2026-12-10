import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Trash2 } from 'lucide-react';
import {
  deleteBannerFile,
  PromoBanner,
  saveBanners,
  subscribeBanners,
  uploadBanner,
} from '../firebase/banners';

const SAMPLE_BANNERS: PromoBanner[] = [
  { id: 'sample-1', url: '/categories/charger.webp', path: '' },
  { id: 'sample-2', url: '/categories/cable.webp', path: '' },
  { id: 'sample-3', url: '/baterai/og.webp', path: '' },
];

function previewMode(): boolean {
  return import.meta.env.DEV && new URLSearchParams(window.location.search).get('contoh-cari') === '1';
}

export function usePromoBanners(): PromoBanner[] {
  const [banners, setBanners] = useState<PromoBanner[]>(() => (previewMode() ? SAMPLE_BANNERS : []));

  useEffect(() => {
    if (previewMode()) {
      setBanners(SAMPLE_BANNERS);
      return;
    }
    return subscribeBanners(setBanners, () => setBanners([]));
  }, []);

  return banners;
}

export const BannerCarousel: React.FC<{ banners: PromoBanner[] }> = ({ banners }) => {
  const [index, setIndex] = useState(0);
  if (banners.length === 0) return null;

  return (
    <div className="space-y-2">
      <div
        className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar rounded-2xl"
        onScroll={(event) => {
          const width = event.currentTarget.clientWidth || 1;
          setIndex(Math.round(event.currentTarget.scrollLeft / width));
        }}
      >
        {banners.map((banner) => (
          <img
            key={banner.id}
            src={banner.url}
            alt="Promo"
            className="snap-center shrink-0 w-full aspect-[2/1] object-cover bg-white"
          />
        ))}
      </div>
      {banners.length > 1 && (
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {banners.map((banner, dot) => (
            <span
              key={banner.id}
              className={`h-2 rounded-full ${dot === index ? 'w-5 bg-[#0B1B3A]' : 'w-2 bg-slate-300'}`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const BannerStack: React.FC<{ banners: PromoBanner[] }> = ({ banners }) => {
  if (banners.length === 0) return null;
  return (
    <div className="space-y-2">
      {banners.map((banner) => (
        <img key={banner.id} src={banner.url} alt="Promo" className="w-full rounded-2xl object-cover bg-white" />
      ))}
    </div>
  );
};

export const PromoBannerAdmin: React.FC = () => {
  const [items, setItems] = useState<PromoBanner[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => subscribeBanners(setItems, () => setItems([])), []);

  const persist = async (next: PromoBanner[]) => {
    setItems(next);
    await saveBanners(next);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setNote('');
    try {
      const banner = await uploadBanner(file);
      await persist([...items, banner].slice(0, 12));
      setNote('Gambar promo tersimpan.');
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Gagal mengunggah gambar.');
    } finally {
      setBusy(false);
    }
  };

  const move = async (index: number, delta: number) => {
    const next = items.slice();
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const [row] = next.splice(index, 1);
    next.splice(target, 0, row);
    await persist(next);
  };

  const remove = async (banner: PromoBanner) => {
    await deleteBannerFile(banner.path);
    await persist(items.filter((item) => item.id !== banner.id));
  };

  return (
    <section className="bg-slate-800/90 border border-sky-500/30 p-4 rounded-3xl space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-white">Tambah Gambar</h2>
          <p className="text-[11px] text-slate-400">Banner promo di Beranda dan halaman Promo. Pelanggan tidak bisa mengubahnya.</p>
        </div>
        <label className={`px-3 py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-black inline-flex items-center gap-1 ${busy ? 'opacity-60' : ''}`}>
          <ImagePlus className="w-4 h-4" />
          Tambah Gambar
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy || items.length >= 12}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void onFile(file);
            }}
          />
        </label>
      </div>
      {items.length === 0 && <p className="text-xs text-slate-400">Belum ada gambar. Carousel di Beranda disembunyikan sampai ada.</p>}
      <ul className="space-y-2">
        {items.map((banner, index) => (
          <li key={banner.id} className="flex items-center gap-2 bg-slate-900 rounded-2xl p-2">
            <img src={banner.url} alt="" className="w-20 h-12 rounded-lg object-cover bg-white" />
            <span className="text-[11px] text-slate-400 flex-1">Urutan {index + 1}</span>
            <button type="button" aria-label="Naikkan" onClick={() => void move(index, -1)} className="w-8 h-8 rounded-lg bg-slate-800 text-white flex items-center justify-center">
              <ChevronLeft className="w-4 h-4 rotate-90" />
            </button>
            <button type="button" aria-label="Turunkan" onClick={() => void move(index, 1)} className="w-8 h-8 rounded-lg bg-slate-800 text-white flex items-center justify-center">
              <ChevronRight className="w-4 h-4 rotate-90" />
            </button>
            <button type="button" aria-label="Hapus gambar" onClick={() => void remove(banner)} className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-200 flex items-center justify-center">
              <Trash2 className="w-4 h-4" />
            </button>
          </li>
        ))}
      </ul>
      {note && <p className="text-xs text-sky-200">{note}</p>}
    </section>
  );
};

