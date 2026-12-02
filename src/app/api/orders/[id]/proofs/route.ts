import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireRole } from '@/lib/auth';
import { sendOrderNotification } from '@/lib/notifications';

const ProofActionSchema = z.object({
  action: z.enum(['APPROVE', 'REQUEST_CHANGES', 'UPLOAD_REVISION']),
  proofId: z.string().uuid().optional(),
  changeNotes: z.string().optional(),
  canvasElements: z.array(z.record(z.string(), z.unknown())).optional(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await requireRole(['customer', 'admin']);
    const body = await req.json();
    const parsed = ProofActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid proof action' }, { status: 400 });
    }

    const db = getSupabaseAdmin();
    const { data: order, error } = await db
      .from('orders')
      .select('*, customer:profiles(email), proofs:proof_revisions(*)')
      .eq('id', id)
      .single();

    if (error || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (order.user_id !== session.userId && session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const sortedProofs = [...(order.proofs ?? [])].sort(
      (a, b) => b.version_number - a.version_number
    );
    const latest = sortedProofs[0];

    if (parsed.data.action === 'APPROVE') {
      const targetId = parsed.data.proofId ?? latest?.id;
      if (!targetId) {
        return NextResponse.json({ error: 'No proof revision found' }, { status: 400 });
      }
      await db
        .from('proof_revisions')
        .update({
          status: 'APPROVED',
          approved_by: session.userId,
          approved_at: new Date().toISOString(),
        })
        .eq('id', targetId);

      await db
        .from('orders')
        .update({ status: 'PRODUCTION', updated_at: new Date().toISOString() })
        .eq('id', order.id);

      await sendOrderNotification({
        orderId: order.id,
        recipientEmail: order.customer?.email ?? session.email,
        eventType: 'PROOF_APPROVED',
        subject: `Proof Approved for ${order.order_number}`,
        bodyPreview: `Proof v${latest?.version_number ?? 1} was approved. Production print files are now unlocked.`,
      });

      return NextResponse.json({ ok: true, status: 'APPROVED' });
    }

    if (parsed.data.action === 'REQUEST_CHANGES') {
      if (!latest) {
        return NextResponse.json({ error: 'No proof revision found' }, { status: 400 });
      }
      await db
        .from('proof_revisions')
        .update({
          status: 'CHANGES_REQUESTED',
          change_notes: parsed.data.changeNotes || 'Customer requested revisions.',
        })
        .eq('id', latest.id);

      await db
        .from('orders')
        .update({ status: 'ARTWORK', updated_at: new Date().toISOString() })
        .eq('id', order.id);

      await sendOrderNotification({
        orderId: order.id,
        recipientEmail: order.customer?.email ?? session.email,
        eventType: 'CHANGES_REQUESTED',
        subject: `Revision Requested for ${order.order_number}`,
        bodyPreview: parsed.data.changeNotes || 'Customer requested artwork changes.',
      });

      return NextResponse.json({ ok: true, status: 'CHANGES_REQUESTED' });
    }

    const nextVersion = (latest?.version_number ?? 0) + 1;
    const { data: newProof, error: insErr } = await db
      .from('proof_revisions')
      .insert({
        order_id: order.id,
        version_number: nextVersion,
        canvas_json: parsed.data.canvasElements ?? latest?.canvas_json ?? [],
        uploaded_file_name: latest?.uploaded_file_name ?? null,
        uploaded_file_data: latest?.uploaded_file_data ?? null,
        status: 'PENDING',
        change_notes: parsed.data.changeNotes || `Revision v${nextVersion}`,
      })
      .select('*')
      .single();

    if (insErr) throw insErr;

    await db
      .from('orders')
      .update({ status: 'PROOF', updated_at: new Date().toISOString() })
      .eq('id', order.id);

    await sendOrderNotification({
      orderId: order.id,
      recipientEmail: order.customer?.email ?? session.email,
      eventType: 'PROOF_UPLOADED',
      subject: `New Proof v${nextVersion} Ready for ${order.order_number}`,
      bodyPreview: `Proof v${nextVersion} has been uploaded and is ready for your review.`,
    });

    return NextResponse.json({ proof: newProof }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Proof update failed';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
