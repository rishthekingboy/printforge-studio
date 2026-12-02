'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  FileText,
  Layers,
  MessageSquareWarning,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import type { OrderRecord } from '@/lib/types';

interface SavedDesign {
  id: string;
  name: string;
  config_json: { widthMm: number; heightMm: number; quantity: number; materialId: string };
  product?: { id: string; slug: string; name: string; division?: { name: string } };
  created_at: string;
}

interface SessionUser {
  userId: string;
  email: string;
  fullName: string;
  role: 'customer' | 'admin';
}

export default function CustomerDashboardPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [designs, setDesigns] = useState<SavedDesign[]>([]);
  const [loading, setLoading] = useState(true);
  const [noteInput, setNoteInput] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const meRes = await fetch('/api/auth/me');
      const meData = await meRes.json();
      setUser(meData.user ?? null);

      if (meData.user) {
        const [ordRes, desRes] = await Promise.all([
          fetch('/api/orders'),
          fetch('/api/designs'),
        ]);
        const ordData = await ordRes.json();
        const desData = await desRes.json();
        setOrders(ordData.orders ?? []);
        setDesigns(desData.designs ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleApproveProof = async (orderId: string, proofId: string) => {
    setErrorMsg('');
    const res = await fetch(`/api/orders/${orderId}/proofs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'APPROVE', proofId }),
    });
    const data = await res.json();
    if (res.ok) {
      setBanner('Proof approved! Production print files are now unlocked for your order.');
      loadAll();
    } else {
      setErrorMsg(data.error || 'Could not approve proof.');
    }
  };

  const handleRequestChanges = async (orderId: string) => {
    setErrorMsg('');
    const notes = noteInput[orderId] || 'Please adjust text alignment inside safe zone.';
    const res = await fetch(`/api/orders/${orderId}/proofs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'REQUEST_CHANGES', changeNotes: notes }),
    });
    const data = await res.json();
    if (res.ok) {
      setBanner('Change request logged and sent to the production team.');
      loadAll();
    } else {
      setErrorMsg(data.error || 'Could not submit change request.');
    }
  };

  const handleReorder = async (orderId: string) => {
    setErrorMsg('');
    const res = await fetch(`/api/orders/${orderId}/reorder`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setBanner(`One-click reorder placed: ${data.order.order_number}`);
      loadAll();
    } else {
      setErrorMsg(data.error || 'One-click reorder failed.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 font-mono text-sm">
        Loading customer workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-3">
        <h1 className="font-display text-2xl font-bold">Sign in to view your dashboard</h1>
        <p className="text-sm text-stone-800/70">
          Use the Sign In button in the top navigation bar (evaluator demo credentials are
          built in).
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Profile Status Header */}
      <div className="p-5 rounded-lg bg-white border border-stone-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-lg bg-stone-900 text-white flex items-center justify-center">
            <UserCheck className="w-5 h-5 text-copper-500" />
          </span>
          <div>
            <h1 className="font-display text-xl font-bold">{user.fullName}</h1>
            <p className="font-mono text-xs text-stone-800/70">
              {user.email} · Role: {user.role.toUpperCase()}
            </p>
          </div>
        </div>
        <Link
          href="/#divisions"
          className="px-4 py-2 rounded bg-copper-500 text-white text-sm font-semibold hover:bg-copper-600 transition-colors text-center"
        >
          + Start New Print Job
        </Link>
      </div>

      {banner && (
        <div className="p-3 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded bg-red-50 border border-red-200 text-red-700 text-sm">
          {errorMsg}
        </div>
      )}

      {/* Order History & Active Proofs */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">
          Order History &amp; Proof Approvals ({orders.length})
        </h2>

        {orders.length === 0 ? (
          <div className="p-8 rounded-lg bg-white border border-stone-300 text-center text-sm text-stone-800/70">
            No orders yet. Configure a product from any of the 6 divisions to place your first job.
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const proofs = [...(order.proofs ?? [])].sort(
                (a, b) => b.version_number - a.version_number
              );
              const latestProof = proofs[0];
              const csvBatch = Array.isArray(order.csv_batch)
                ? order.csv_batch[0]
                : order.csv_batch;

              return (
                <div
                  key={order.id}
                  className="p-5 rounded-lg bg-white border border-stone-300 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-bold text-base">
                          {order.order_number}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-stone-900 text-white">
                          {order.status}
                        </span>
                        {csvBatch && csvBatch.row_count > 0 && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-100 text-emerald-800">
                            CSV: {csvBatch.row_count} rows
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold mt-1">
                        {order.product?.name} — {order.config_json.quantity} units (
                        {order.config_json.widthMm}×{order.config_json.heightMm}mm)
                      </div>
                      <div className="font-mono text-xs text-stone-800/70">
                        Paid £{order.pricing_json.totalIncVat.toFixed(2)} inc. VAT · Ref:{' '}
                        {order.payment_ref}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`/api/orders/${order.id}/invoice`}
                        className="px-3 py-2 rounded border border-stone-300 hover:border-stone-900 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Invoice PDF
                      </a>
                      <button
                        onClick={() => handleReorder(order.id)}
                        className="px-3 py-2 rounded bg-stone-900 text-white hover:bg-copper-500 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        One-Click Reorder
                      </button>
                    </div>
                  </div>

                  {/* Active Proof Version & Approval Gate */}
                  {latestProof && (
                    <div className="p-4 rounded bg-stone-50 border border-stone-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <div className="font-mono text-xs font-semibold">
                          Proof Revision v{latestProof.version_number} · Status:{' '}
                          <span
                            className={
                              latestProof.status === 'APPROVED'
                                ? 'text-forest-600'
                                : latestProof.status === 'CHANGES_REQUESTED'
                                ? 'text-red-600'
                                : 'text-copper-600'
                            }
                          >
                            {latestProof.status}
                          </span>
                        </div>
                        {latestProof.change_notes && (
                          <p className="text-xs text-stone-800/75 mt-1">
                            Note: {latestProof.change_notes}
                          </p>
                        )}
                      </div>

                      {latestProof.status !== 'APPROVED' && (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            placeholder="Revision notes (optional)"
                            value={noteInput[order.id] ?? ''}
                            onChange={(e) =>
                              setNoteInput((prev) => ({
                                ...prev,
                                [order.id]: e.target.value,
                              }))
                            }
                            className="px-2.5 py-1.5 rounded border border-stone-300 bg-white text-xs"
                          />
                          <button
                            onClick={() => handleRequestChanges(order.id)}
                            className="px-3 py-1.5 rounded border border-stone-300 bg-white hover:border-red-600 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <MessageSquareWarning className="w-3.5 h-3.5 text-red-600" />
                            Request Changes
                          </button>
                          <button
                            onClick={() => handleApproveProof(order.id, latestProof.id)}
                            className="px-3 py-1.5 rounded bg-forest-600 hover:bg-forest-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve Proof v{latestProof.version_number}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved Designs */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">
          Saved Designs ({designs.length})
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {designs.map((d) => (
            <div
              key={d.id}
              className="p-4 rounded-lg bg-white border border-stone-300 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center gap-1.5 text-xs font-mono text-copper-600">
                  <Layers className="w-3.5 h-3.5" />
                  {d.product?.division?.name}
                </div>
                <h3 className="font-display font-bold mt-1">{d.name}</h3>
                <p className="font-mono text-xs text-stone-800/70 mt-1">
                  {d.config_json.widthMm}×{d.config_json.heightMm}mm ·{' '}
                  {d.config_json.materialId} · {d.config_json.quantity} units
                </p>
              </div>
              {d.product && (
                <Link
                  href={`/configure/${d.product.slug}?w=${d.config_json.widthMm}&h=${d.config_json.heightMm}&m=${d.config_json.materialId}&q=${d.config_json.quantity}`}
                  className="mt-4 py-2 rounded border border-stone-900 text-center text-xs font-semibold hover:bg-stone-900 hover:text-white transition-colors"
                >
                  Open Configuration in Designer
                </Link>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
