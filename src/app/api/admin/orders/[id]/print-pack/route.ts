import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireRole } from '@/lib/auth';
import { buildOrderPrintPackZip } from '@/lib/print-engine';
import type { CanvasElement, OrderRecord } from '@/lib/types';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await requireRole(['admin']);
    const db = getSupabaseAdmin();

    const { data: order, error } = await db
      .from('orders')
      .select(
        '*, product:products(*, division:divisions(*)), proofs:proof_revisions(*), csv_batch:variable_data_batches(*)'
      )
      .eq('id', id)
      .single();

    if (error || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const proofs = [...(order.proofs ?? [])].sort(
      (a, b) => b.version_number - a.version_number
    );
    const approvedProof = proofs.find((p) => p.status === 'APPROVED');

    if (!approvedProof) {
      return NextResponse.json(
        { error: 'Approval Gate Locked: Customer has not approved a proof revision yet.' },
        { status: 409 }
      );
    }

    const csvBatch = Array.isArray(order.csv_batch)
      ? order.csv_batch[0]
      : order.csv_batch;

    const { filename, buffer } = await buildOrderPrintPackZip({
      order: order as unknown as OrderRecord,
      elements: (approvedProof.canvas_json ?? []) as CanvasElement[],
      csvRows: csvBatch?.rows_json ?? undefined,
      uploadedFileName: approvedProof.uploaded_file_name,
      uploadedFileData: approvedProof.uploaded_file_data,
    });

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Print pack generation failed';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
