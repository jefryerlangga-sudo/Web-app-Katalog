import React, { useEffect, useState } from 'react';
import { configuredWhatsAppNumber } from '../config/app';
import { ensureDefaultSalesReps, listSalesReps, saveSalesRep } from '../firebase/salesReps';
import { SalesRep, defaultSalesReps, normalizeSalesCode, normalizeWaNumber, shareLinks } from '../lib/salesRep';

export const SalesRepAdmin: React.FC = () => {
  const [reps, setReps] = useState<SalesRep[]>([]);
  const [draft, setDraft] = useState<SalesRep>({ code: '', name: '', waNumber: '', active: true });
  const [message, setMessage] = useState('');

  const load = () => listSalesReps().then(setReps).catch(() => setReps([]));

  useEffect(() => {
    ensureDefaultSalesReps().then(load).catch(() => load());
  }, []);

  const save = async () => {
    const code = normalizeSalesCode(draft.code);
    if (!code || !draft.name.trim()) {
      setMessage('Isi kode dan nama sales.');
      return;
    }
    await saveSalesRep({ ...draft, code, waNumber: normalizeWaNumber(draft.waNumber) });
    setDraft({ code: '', name: '', waNumber: '', active: true });
    setMessage('Sales disimpan.');
    await load();
  };

  return (
    <section className="bg-slate-800/90 border border-sky-500/30 p-4 rounded-3xl space-y-3">
      <h2 className="text-sm font-black text-white">Sales</h2>
      <p className="text-[11px] text-slate-400">
        Tautan /s/kode menempel ke akun saat daftar pertama. Admin yang memindahkan pelanggan.
        Nomor Jefry mengikuti WhatsApp checkout ({configuredWhatsAppNumber() || 'belum diisi saat build'}).
      </p>
      <ul className="space-y-2">
        {reps.map((rep) => {
          const links = shareLinks(rep.code);
          return (
            <li key={rep.code} className="rounded-2xl border border-slate-700 bg-slate-900/70 p-3 space-y-1">
              <p className="text-sm font-bold text-white">{rep.name} · {rep.code}{rep.active ? '' : ' · nonaktif'}</p>
              <p className="text-[11px] text-slate-400">WA {rep.waNumber || 'kosong, pakai nomor toko'}</p>
              <p className="text-[11px] text-sky-200 break-all">{links.home}</p>
              <button
                type="button"
                onClick={() => setDraft(rep)}
                className="text-[11px] font-bold text-sky-300"
              >
                Ubah
              </button>
            </li>
          );
        })}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} placeholder="kode" className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white" />
        <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Nama" className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white" />
        <input value={draft.waNumber} onChange={(event) => setDraft({ ...draft, waNumber: event.target.value })} placeholder="628…" className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white" />
        <label className="flex items-center gap-2 text-xs text-slate-200">
          <input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />
          Aktif
        </label>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => void save()} className="px-3 py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-black">Simpan sales</button>
        <button
          type="button"
          onClick={() => {
            const [owner] = defaultSalesReps(configuredWhatsAppNumber());
            setDraft(owner);
          }}
          className="px-3 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold"
        >
          Isi Jefry
        </button>
      </div>
      {message && <p className="text-xs text-emerald-300">{message}</p>}
    </section>
  );
};
