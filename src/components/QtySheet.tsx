import React, { useState } from 'react';
import { Product } from '../types/product';

export const QtySheet: React.FC<{
  product: Product;
  suggestions: Product[];
  onClose: () => void;
  onConfirm: (quantity: number) => void;
}> = ({ product, suggestions, onClose, onConfirm }) => {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const choose = (value: number) => setQty(Math.max(1, Math.min(99, Math.floor(value) || 1)));

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-4 space-y-3 shadow-2xl">
        <p className="text-sm font-black">{product.name}</p>
        <p className="text-xs text-slate-500">Pilih jumlah sebelum masuk keranjang</p>
        <div className="flex gap-2">
          {[1, 5, 10].map((pick) => (
            <button key={pick} type="button" onClick={() => choose(pick)} className={`px-3 py-1.5 rounded-full text-xs font-bold ${qty === pick ? 'bg-[#0B1B3A] text-white' : 'bg-slate-100'}`}>
              {pick}
            </button>
          ))}
          <input
            type="number"
            min={1}
            max={99}
            value={qty}
            aria-label="Jumlah"
            onChange={(event) => choose(Number(event.target.value))}
            className="w-20 border border-slate-200 rounded-xl px-2 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            onConfirm(qty);
            setAdded(true);
          }}
          className="w-full py-2.5 rounded-xl bg-[#0B1B3A] text-white text-sm font-bold"
        >
          {added ? 'Ditambahkan' : `Masukkan ${qty} pcs`}
        </button>
        {added && suggestions.length > 0 && (
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase text-slate-400">Sering dibeli bersama</p>
            {suggestions.slice(0, 3).map((item) => (
              <p key={item.sku} className="text-xs text-slate-700">{item.name}</p>
            ))}
          </div>
        )}
        <button type="button" onClick={onClose} className="w-full text-xs font-semibold text-slate-500">Tutup</button>
      </div>
    </div>
  );
};
