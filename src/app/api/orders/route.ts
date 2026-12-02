import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireRole } from '@/lib/auth';
import {
  buildXeroInvoicePayload,
  calculatePricing,
  normalizeConfiguration,
} from '@/lib/pricing-engine';
import { clampElementToPrintArea } from '@/lib/fitting-engine';
import { sendOrderNotification } from '@/lib/notifications';
import type { CanvasElement, Product } from '@/lib/types';

export async function GET(req: Request) {
  try {
    const session = await requireRole(['customer', 'admin']);
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get('scope');
    const statusFilter = searchParams.get('status');
    const search = searchParams.get('q')?.toLowerCase().trim() ?? '';

    const db = getSupabaseAdmin();
    let query = db
      .from('orders')
      .select(
        '*, product:products(*, division:divisions(*)), customer:profiles(full_name, email, company_name), proofs:proof_revisions(*), csv_batch:variable_data_batches(id, csv_filename, row_count, headers_json)'
      )
      .order('created_at', { ascending: false });

    if (session.role !== 'admin' || scope !== 'all') {
      query = query.eq('user_id', session.userId);
    }
    if (statusFilter && statusFilter !== 'ALL') {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;
    if (error) throw error;

    let orders = data ?? [];
    if (search) {
      orders = orders.filter(
        (o) =>
          o.order_number.toLowerCase().includes(search) ||
          o.product?.name?.toLowerCase().includes(search) ||
          o.customer?.full_name?.toLowerCase().includes(search) ||
          o.customer?.email?.toLowerCase().includes(search)
      );
    }

    return NextResponse.json({ orders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch orders';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

const CreateOrderSchema = z.object({
  productId: z.string().uuid(),
  config: z.record(z.string(), z.unknown()),
  canvasElements: z.array(z.record(z.string(), z.unknown())).default([]),
  uploadedFileName: z.string().nullable().optional(),
  uploadedFileData: z.string().nullable().optional(),
  saveDesignName: z.string().optional(),
  paymentToken: z.string().min(4),
  approveImmediately: z.boolean().default(false),
  csvMerge: z
    .object({
      filename: z.string(),
      headers: z.array(z.string()),
      rows: z.array(z.record(z.string(), z.string())),
    })
    .optional(),
});

export async function POST(req: Request) {
  try {
    const session = await requireRole(['customer', 'admin']);
    const body = await req.json();
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid order request' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();
    const { data: prodRow, error: prodErr } = await db
      .from('products')
      .select('*, division:divisions(*)')
      .eq('id', parsed.data.productId)
      .single();

    if (prodErr || !prodRow) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const product = prodRow as unknown as Product;
    const config = normalizeConfiguration(product, parsed.data.config);
    const pricing = calculatePricing(product, config);

    const clampedElements = (parsed.data.canvasElements as unknown as CanvasElement[]).map(
      (el) =>
        clampElementToPrintArea(
          el,
          config.widthMm,
          config.heightMm,
          product.print_zone_json
        )
    );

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

    let sourceDesignId: string | null = null;
    if (parsed.data.saveDesignName) {
      const { data: savedDesign } = await db
        .from('saved_designs')
        .insert({
          user_id: session.userId,
          product_id: product.id,
          name: parsed.data.saveDesignName,
          config_json: config,
          canvas_json: clampedElements,
          uploaded_file_name: parsed.data.uploadedFileName ?? null,
          uploaded_file_data: parsed.data.uploadedFileData ?? null,
        })
        .select('id')
        .single();
      sourceDesignId = savedDesign?.id ?? null;
    }

    const initialStatus = parsed.data.approveImmediately ? 'PRODUCTION' : 'PROOF';

    const { data: order, error: orderErr } = await db
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: session.userId,
        product_id: product.id,
        status: initialStatus,
        config_json: config,
        pricing_json: pricing,
        xero_payload_json: xeroPayload,
        payment_status: 'PAID',
        payment_ref: `ch_sim_${parsed.data.paymentToken.slice(-8)}`,
        source_design_id: sourceDesignId,
      })
      .select('*')
      .single();

    if (orderErr || !order) throw orderErr;

    await db.from('proof_revisions').insert({
      order_id: order.id,
      version_number: 1,
      canvas_json: clampedElements,
      uploaded_file_name: parsed.data.uploadedFileName ?? null,
      uploaded_file_data: parsed.data.uploadedFileData ?? null,
      status: parsed.data.approveImmediately ? 'APPROVED' : 'PENDING',
      approved_by: parsed.data.approveImmediately ? session.userId : null,
      approved_at: parsed.data.approveImmediately ? new Date().toISOString() : null,
    });

    if (parsed.data.csvMerge && parsed.data.csvMerge.rows.length > 0) {
      await db.from('variable_data_batches').insert({
        order_id: order.id,
        csv_filename: parsed.data.csvMerge.filename,
        row_count: parsed.data.csvMerge.rows.length,
        headers_json: parsed.data.csvMerge.headers,
        rows_json: parsed.data.csvMerge.rows,
      });
    }

    await sendOrderNotification({
      orderId: order.id,
      recipientEmail: session.email,
      eventType: 'ORDER_CREATED',
      subject: `Order ${orderNumber} Confirmed — Proof v1 Ready`,
      bodyPreview: `Your order for ${config.quantity}x ${product.name} (${pricing.totalIncVat.toFixed(
        2
      )} GBP inc. VAT) is captured. Proof v1 is ${
        parsed.data.approveImmediately ? 'approved for production' : 'awaiting your approval'
      }.`,
    });

    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Order creation failed';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
