import React, { useEffect, useState } from 'react';
import { EditablePromo, PromoTierDoc, emptyPromo, readPromoTier, savePromoTier } from '../firebase/promoSettings';

export const PromoAdmin: React.FC = () => {
  const [tier, setTier] = useState<PromoTierDoc>('grosir');
  const [draft, setDraft] = useState<EditablePromo>(emptyPromo('grosir'));
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setDraft(emptyPromo(tier));
    readPromoTier(tier).then((loaded) => {
      if (active && loaded) setDraft(loaded);
    });
    return () => {
      active = false;
    };
  }, [tier]);

  const save = async () => {
    await savePromoTier(tier, draft);
    setMessage(`Pengumuman ${tier === 'grosir' ? 'Grosir' : 'End User'} disimpan.`);
  };

  return (
    <section className="bg-slate-800/90 border border-orange-500/30 p-4 rounded-3xl space-y-3">
      <h2 className="text-sm font-black text-white">Pengumuman Promo</h2>
      <div className="grid grid-cols-2 gap-2">
        {(['grosir', 'end_user'] as PromoTierDoc[]).map((item) => (
          <button key={item} type="button" onClick={() => setTier(item)} className={`py-2 rounded-xl text-xs font-bold ${tier === item ? 'bg-orange-500 text-slate-950' : 'bg-slate-900 text-slate-300'}`}>
            {item === 'grosir' ? 'Grosir (Customer)' : 'End User'}
          </button>
        ))}
      </div>
      <label className="block text-[11px] text-slate-300">Judul
        <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white" />
      </label>
      <label className="block text-[11px] text-slate-300">Pengumuman
        <textarea value={draft.announcement} onChange={(event) => setDraft({ ...draft, announcement: event.target.value })} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white" rows={2} />
      </label>
      <label className="flex items-center gap-2 text-xs text-slate-200">
        <input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />
        Promo aktif
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11px] text-slate-300">Mulai
          <input type="date" value={draft.startsAt.slice(0, 10)} onChange={(event) => setDraft({ ...draft, startsAt: event.target.value })} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-sm text-white" />
        </label>
        <label className="text-[11px] text-slate-300">Selesai
          <input type="date" value={draft.endsAt.slice(0, 10)} onChange={(event) => setDraft({ ...draft, endsAt: event.target.value })} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-sm text-white" />
        </label>
      </div>
      <label className="block text-[11px] text-slate-300">SKU promo, satu baris: SKU,harga,stok
        <textarea
          value={draft.items.map((item) => `${item.sku},${item.promoPrice},${item.stock}`).join('\n')}
          onChange={(event) => setDraft({
            ...draft,
            items: event.target.value.split('\n').map((line) => {
              const [sku, price, stock] = line.split(',');
              return { sku: (sku || '').trim(), brand: '', promoPrice: Number(price) || 0, stock: Number(stock) || 0 };
            }).filter((item) => item.sku),
          })}
          className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
          rows={5}
        />
      </label>
      <button type="button" onClick={save} className="px-3 py-2 rounded-xl bg-orange-500 text-slate-950 text-xs font-black">Simpan pengumuman</button>
      {message && <p className="text-xs text-emerald-300">{message}</p>}
    </section>
  );
};
