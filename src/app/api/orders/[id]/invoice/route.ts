import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireRole } from '@/lib/auth';
import { generateInvoicePdf } from '@/lib/print-engine';
import type { OrderRecord } from '@/lib/types';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await requireRole(['customer', 'admin']);
    const db = getSupabaseAdmin();

    const { data: order, error } = await db
      .from('orders')
      .select('*, product:products(*, division:divisions(*)), customer:profiles(full_name, email)')
      .eq('id', id)
      .single();

    if (error || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (order.user_id !== session.userId && session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const pdfBytes = await generateInvoicePdf(order as unknown as OrderRecord);
    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${order.order_number}_invoice.pdf"`,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invoice generation failed';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
