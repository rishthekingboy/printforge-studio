import { NextResponse } from 'next/server';
import Papa from 'papaparse';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireRole } from '@/lib/auth';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await requireRole(['customer', 'admin']);
    const body = await req.json();
    const csvText = String(body.csvText ?? '');
    const filename = String(body.filename ?? 'variable_data.csv');

    if (!csvText.trim()) {
      return NextResponse.json({ error: 'CSV content is empty' }, { status: 400 });
    }

    const parsed = Papa.parse<Record<string, string>>(csvText.trim(), {
      header: true,
      skipEmptyLines: true,
    });

    if (!parsed.data.length) {
      return NextResponse.json({ error: 'No data rows found in CSV' }, { status: 400 });
    }

    const db = getSupabaseAdmin();
    const { data: order } = await db
      .from('orders')
      .select('id, user_id')
      .eq('id', id)
      .single();

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (order.user_id !== session.userId && session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const headers = parsed.meta.fields ?? Object.keys(parsed.data[0]);
    const { data: batch, error } = await db
      .from('variable_data_batches')
      .insert({
        order_id: order.id,
        csv_filename: filename,
        row_count: parsed.data.length,
        headers_json: headers,
        rows_json: parsed.data,
      })
      .select('id, csv_filename, row_count, headers_json')
      .single();

    if (error) throw error;
    return NextResponse.json({ batch }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'CSV merge failed';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
