import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { listOrdersForSales } from '../firebase/ordersService';
import { useCatalog } from '../context/CatalogContext';
import { shareLinks } from '../lib/salesRep';
import { CustomerPointsPanel } from './CustomerPointsPanel';
import type { Order, UserProfile } from '../types/product';

export const SalesPage: React.FC = () => {
  const { userProfile } = useCatalog();
  const code = userProfile?.salesRepCode || '';
  const [people, setPeople] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const links = code ? shareLinks(code) : null;

  useEffect(() => {
    if (!code) return;
    const rows = query(collection(db, 'users'), where('salesRepCode', '==', code));
    getDocs(rows)
      .then((snap) => {
        setPeople(snap.docs.map((entry) => {
          const data = entry.data() as Partial<UserProfile>;
          return {
            uid: entry.id,
            email: String(data.email || ''),
            displayName: String(data.displayName || ''),
            role: data.role || 'pending',
            salesRepCode: code,
            createdAt: String(data.createdAt || ''),
            updatedAt: String(data.updatedAt || ''),
          };
        }));
      })
      .catch(() => setPeople([]));
    listOrdersForSales(code).then(setOrders).catch(() => setOrders([]));
  }, [code]);

  return (
    <div className="space-y-3 pb-24">
      <section className="rounded-3xl bg-white border border-slate-200 p-4 space-y-2">
        <h1 className="text-base font-black text-slate-900">Pelanggan saya</h1>
        <p className="text-xs text-slate-500">Hanya pelanggan dan pesanan dengan kode {code || '—'}. Harga mengikuti tier akun mereka.</p>
        {links && (
          <div className="text-[11px] text-slate-700 space-y-1">
            <p className="font-bold">Tautan</p>
            <p className="break-all">{links.home}</p>
            <p className="break-all">{links.grosir}</p>
            <p className="break-all">{links.eceran}</p>
          </div>
        )}
      </section>
      <section className="rounded-3xl bg-white border border-slate-200 p-4 space-y-2">
        <h2 className="text-sm font-black">Pelanggan ({people.length})</h2>
        {people.length === 0 && <p className="text-xs text-slate-500">Belum ada pelanggan.</p>}
        {people.map((person) => (
          <p key={person.uid} className="text-xs text-slate-700">{person.displayName || person.email} · {person.email}</p>
        ))}
      </section>
      <CustomerPointsPanel customers={people} />
      <section className="rounded-3xl bg-white border border-slate-200 p-4 space-y-2">
        <h2 className="text-sm font-black">Pesanan ({orders.length})</h2>
        {orders.map((order) => (
          <p key={order.id} className="text-xs text-slate-700">{order.id} · {order.customerName} · Rp {order.total.toLocaleString('id-ID')}</p>
        ))}
      </section>
    </div>
  );
};
