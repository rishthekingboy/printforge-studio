'use client';

import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  Lock,
  Search,
  Upload,
} from 'lucide-react';
import type { OrderRecord, OrderStatus } from '@/lib/types';

const PIPELINE_STAGES: OrderStatus[] = [
  'QUOTE',
  'ORDER',
  'ARTWORK',
  'PROOF',
  'PRODUCTION',
  'COMPLETED',
];

interface AnalyticsData {
  totalOrders: number;
  totalRevenueIncVat: number;
  byStatus: Record<string, number>;
  byDivision: Record<string, { count: number; revenue: number }>;
}

export default function AdminProductionDashboardPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [selectedXero, setSelectedXero] = useState<OrderRecord | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      // Fast role check before querying orders/analytics
      const meRes = await fetch('/api/auth/me', { cache: 'no-store' });
      const meData = await meRes.json();
      if (!meData.user || meData.user.role !== 'admin') {
        setError('Admin access required. Please sign in with the Demo Admin account.');
        setAuthChecked(true);
        setLoading(false);
        return;
      }

      const params = new URLSearchParams({ scope: 'all' });
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());

      const [ordRes, anaRes] = await Promise.all([
        fetch(`/api/orders?${params.toString()}`, { cache: 'no-store' }),
        fetch('/api/admin/analytics', { cache: 'no-store' }),
      ]);

      if (
        ordRes.status === 401 ||
        ordRes.status === 403 ||
        anaRes.status === 401 ||
        anaRes.status === 403
      ) {
        setError('Admin access required. Please sign in with the Demo Admin account.');
        setAuthChecked(true);
        setLoading(false);
        return;
      }

      const ordData = await ordRes.json();
      const anaData = await anaRes.json();
      setOrders(ordData.orders ?? []);
      setAnalytics(anaData);
      setAuthChecked(true);
    } catch {
      setError('Failed to load production console.');
      setAuthChecked(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleStageChange = async (orderId: string, status: OrderStatus) => {
    const res = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) loadData();
  };

  const handleUploadNewProof = async (orderId: string) => {
    const res = await fetch(`/api/orders/${orderId}/proofs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'UPLOAD_REVISION',
        changeNotes: 'Updated pre-press proof uploaded by production team.',
      }),
    });
    if (res.ok) loadData();
  };

  if (!authChecked) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 font-mono text-sm">
        Verifying production access...
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-3">
        <Lock className="w-10 h-10 mx-auto text-copper-500" />
        <h1 className="font-display text-2xl font-bold">Production Console Restricted</h1>
        <p className="text-sm text-stone-800/75">{error}</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-forest-600">
            § 11 · Internal Production Console
          </span>
          <h1 className="font-display text-3xl font-bold">
            One Queue, Quote to Done
          </h1>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs">
          {PIPELINE_STAGES.map((s) => (
            <span
              key={s}
              className="hidden lg:inline-block px-2 py-1 rounded bg-white border border-stone-300"
            >
              {s}: {analytics?.byStatus?.[s] ?? 0}
            </span>
          ))}
        </div>
      </div>

      {/* Reports & Analytics */}
      {analytics && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-white border border-stone-300">
            <div className="font-mono text-xs text-stone-800/60 uppercase">
              Total Orders
            </div>
            <div className="font-display text-3xl font-bold mt-1">
              {analytics.totalOrders}
            </div>
          </div>
          <div className="p-4 rounded-lg bg-white border border-stone-300">
            <div className="font-mono text-xs text-stone-800/60 uppercase">
              Total Revenue (inc. VAT)
            </div>
            <div className="font-display text-3xl font-bold text-copper-600 mt-1">
              £{analytics.totalRevenueIncVat.toFixed(2)}
            </div>
          </div>
          <div className="p-4 rounded-lg bg-white border border-stone-300">
            <div className="font-mono text-xs text-stone-800/60 uppercase">
              In Production
            </div>
            <div className="font-display text-3xl font-bold text-forest-600 mt-1">
              {analytics.byStatus?.PRODUCTION ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-lg bg-white border border-stone-300">
            <div className="flex items-center gap-1.5 font-mono text-xs text-stone-800/60 uppercase">
              <BarChart3 className="w-3.5 h-3.5" />
              Active Divisions
            </div>
            <div className="font-display text-3xl font-bold mt-1">
              {Object.keys(analytics.byDivision).length}
            </div>
          </div>
        </div>
      )}

      {/* Searchable Job Database Filters */}
      <div className="p-4 rounded-lg bg-white border border-stone-300 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex items-center gap-2 flex-1">
          <Search className="w-4 h-4 text-stone-500" />
          <input
            type="text"
            placeholder="Search by order #, customer name, email, or product..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            className="w-full text-sm outline-none"
          />
          <button
            onClick={loadData}
            className="px-3 py-1.5 rounded bg-stone-900 text-white text-xs font-semibold"
          >
            Search
          </button>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded border border-stone-300 text-xs font-mono bg-stone-50"
        >
          <option value="ALL">All Pipeline Stages</option>
          {PIPELINE_STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Job Pipeline Table */}
      <div className="bg-white border border-stone-300 rounded-lg overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center font-mono text-sm">Loading job queue...</div>
        ) : orders.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-800/70">
            No matching jobs found.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-100 border-b border-stone-300 font-mono uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Product &amp; Specs</th>
                <th className="px-4 py-3">Approval Gate</th>
                <th className="px-4 py-3">Pipeline Stage</th>
                <th className="px-4 py-3">Production Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {orders.map((order) => {
                const proofs = [...(order.proofs ?? [])].sort(
                  (a, b) => b.version_number - a.version_number
                );
                const approvedProof = proofs.find((p) => p.status === 'APPROVED');
                const latestProof = proofs[0];
                const csvBatch = Array.isArray(order.csv_batch)
                  ? order.csv_batch[0]
                  : order.csv_batch;

                return (
                  <tr key={order.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 font-mono">
                      <div className="font-bold text-stone-900">{order.order_number}</div>
                      <div className="text-[11px] text-stone-800/60">
                        £{order.pricing_json.totalIncVat.toFixed(2)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{order.customer?.full_name}</div>
                      <div className="text-[11px] text-stone-800/70">
                        {order.customer?.email}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{order.product?.name}</div>
                      <div className="font-mono text-[11px] text-stone-800/70">
                        {order.config_json.widthMm}×{order.config_json.heightMm}mm ·{' '}
                        {order.config_json.quantity}u
                        {csvBatch && csvBatch.row_count > 0
                          ? ` · CSV(${csvBatch.row_count})`
                          : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {approvedProof ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3 h-3" />
                          Unlocked (v{approvedProof.version_number})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                          <Lock className="w-3 h-3" />
                          Locked ({latestProof?.status ?? 'PENDING'})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={order.status}
                        onChange={(e) =>
                          handleStageChange(order.id, e.target.value as OrderStatus)
                        }
                        className="px-2 py-1 rounded border border-stone-300 font-mono text-xs bg-white"
                      >
                        {PIPELINE_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {approvedProof ? (
                          <a
                            href={`/api/admin/orders/${order.id}/print-pack`}
                            className="px-2.5 py-1.5 rounded bg-forest-600 hover:bg-forest-700 text-white font-semibold inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            Print ZIP
                          </a>
                        ) : (
                          <button
                            onClick={() => handleUploadNewProof(order.id)}
                            className="px-2.5 py-1.5 rounded border border-stone-300 bg-white hover:border-stone-900 font-semibold inline-flex items-center gap-1"
                          >
                            <Upload className="w-3 h-3" />
                            New Proof
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedXero(order)}
                          className="px-2.5 py-1.5 rounded border border-stone-300 bg-white hover:border-copper-500 font-mono"
                        >
                          Xero JSON
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Xero Payload Modal */}
      {selectedXero && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-stone-900 text-stone-100 border border-stone-700 rounded-lg max-w-xl w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold">
                Xero-Ready Accounting Payload ({selectedXero.order_number})
              </h3>
              <button
                onClick={() => setSelectedXero(null)}
                className="text-xs font-mono px-2 py-1 rounded bg-stone-800"
              >
                Close
              </button>
            </div>
            <pre className="p-3 rounded bg-black/50 text-[11px] font-mono overflow-auto max-h-80">
              {JSON.stringify(selectedXero.xero_payload_json, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
