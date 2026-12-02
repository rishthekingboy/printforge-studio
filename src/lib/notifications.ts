import { getSupabaseAdmin } from './supabase';

export async function sendOrderNotification(params: {
  orderId: string;
  recipientEmail: string;
  eventType:
    | 'ORDER_CREATED'
    | 'PROOF_UPLOADED'
    | 'PROOF_APPROVED'
    | 'CHANGES_REQUESTED'
    | 'STATUS_UPDATED';
  subject: string;
  bodyPreview: string;
}): Promise<void> {
  try {
    const db = getSupabaseAdmin();
    await db.from('notification_logs').insert({
      order_id: params.orderId,
      recipient_email: params.recipientEmail,
      event_type: params.eventType,
      subject: params.subject,
      body_preview: params.bodyPreview,
    });

    // Optional live email delivery via Resend if configured in environment
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || 'orders@printforge.local',
          to: [params.recipientEmail],
          subject: params.subject,
          text: params.bodyPreview,
        }),
      });
    }
  } catch (err) {
    console.error('Notification dispatch error:', err);
  }
}
