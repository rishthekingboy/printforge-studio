import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireRole } from '@/lib/auth';
import { sendOrderNotification } from '@/lib/notifications';

const StatusSchema = z.object({
  status: z.enum(['QUOTE', 'ORDER', 'ARTWORK', 'PROOF', 'PRODUCTION', 'COMPLETED']),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await requireRole(['admin']);
    const body = await req.json();
    const parsed = StatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid pipeline status' }, { status: 400 });
    }

    const db = getSupabaseAdmin();
    const { data: order, error } = await db
      .from('orders')
      .update({ status: parsed.data.status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('*, customer:profiles(email)')
      .single();

    if (error || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (order.customer?.email) {
      await sendOrderNotification({
        orderId: order.id,
        recipientEmail: order.customer.email,
        eventType: 'STATUS_UPDATED',
        subject: `Order ${order.order_number} moved to ${parsed.data.status}`,
        bodyPreview: `Your print job ${order.order_number} has advanced to stage: ${parsed.data.status}.`,
      });
    }

    return NextResponse.json({ order });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Status update failed';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
