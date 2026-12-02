import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireRole } from '@/lib/auth';

export async function GET() {
  try {
    await requireRole(['admin']);
    const db = getSupabaseAdmin();

    const { data: orders, error } = await db
      .from('orders')
      .select('id, status, pricing_json, product:products(division:divisions(name))');

    if (error) throw error;

    const list = orders ?? [];
    const totalOrders = list.length;
    const totalRevenueIncVat = list.reduce(
      (sum, o) => sum + Number(o.pricing_json?.totalIncVat ?? 0),
      0
    );

    const byStatus: Record<string, number> = {};
    const byDivision: Record<string, { count: number; revenue: number }> = {};

    for (const o of list) {
      byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
      const prod = o.product as unknown as { division?: { name?: string } } | null;
      const divName = prod?.division?.name ?? 'Other';
      if (!byDivision[divName]) byDivision[divName] = { count: 0, revenue: 0 };
      byDivision[divName].count += 1;
      byDivision[divName].revenue += Number(o.pricing_json?.totalIncVat ?? 0);
    }

    return NextResponse.json({
      totalOrders,
      totalRevenueIncVat: Number(totalRevenueIncVat.toFixed(2)),
      byStatus,
      byDivision,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Analytics failed';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
