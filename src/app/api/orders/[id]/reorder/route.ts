import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireRole } from '@/lib/auth';
import { buildXeroInvoicePayload, calculatePricing } from '@/lib/pricing-engine';
import { sendOrderNotification } from '@/lib/notifications';
import type { Product, ProductConfiguration } from '@/lib/types';

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await requireRole(['customer', 'admin']);
    const db = getSupabaseAdmin();

    const { data: sourceOrder, error } = await db
      .from('orders')
      .select('*, product:products(*, division:divisions(*)), proofs:proof_revisions(*)')
      .eq('id', id)
      .single();

    if (error || !sourceOrder) {
      return NextResponse.json({ error: 'Source order not found' }, { status: 404 });
    }
    if (sourceOrder.user_id !== session.userId && session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const product = sourceOrder.product as unknown as Product;
    const config = sourceOrder.config_json as ProductConfiguration;
    const pricing = calculatePricing(product, config);
    const orderNumber = `PF-${new Date().getFullYear()}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    const xeroPayload = buildXeroInvoicePayload({
      orderNumber,
      customerName: session.fullName || session.email,
      customerEmail: session.email,
      productName: product.name,
      config,
      pricing,
    });

    const latestProof = [...(sourceOrder.proofs ?? [])].sort(
      (a, b) => b.version_number - a.version_number
    )[0];

    const { data: newOrder, error: createErr } = await db
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: session.userId,
        product_id: product.id,
        status: 'PRODUCTION',
        config_json: config,
        pricing_json: pricing,
        xero_payload_json: xeroPayload,
        payment_status: 'PAID',
        payment_ref: `ch_reorder_${Date.now().toString().slice(-6)}`,
        source_design_id: sourceOrder.source_design_id,
      })
      .select('*')
      .single();

    if (createErr || !newOrder) throw createErr;

    await db.from('proof_revisions').insert({
      order_id: newOrder.id,
      version_number: 1,
      canvas_json: latestProof?.canvas_json ?? [],
      uploaded_file_name: latestProof?.uploaded_file_name ?? null,
      uploaded_file_data: latestProof?.uploaded_file_data ?? null,
      status: 'APPROVED',
      change_notes: `One-click reorder from ${sourceOrder.order_number}`,
      approved_by: session.userId,
      approved_at: new Date().toISOString(),
    });

    await sendOrderNotification({
      orderId: newOrder.id,
      recipientEmail: session.email,
      eventType: 'ORDER_CREATED',
      subject: `Reorder ${orderNumber} Confirmed`,
      bodyPreview: `One-click reorder from ${sourceOrder.order_number} placed and unlocked for production.`,
    });

    return NextResponse.json({ order: newOrder }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Reorder failed';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
