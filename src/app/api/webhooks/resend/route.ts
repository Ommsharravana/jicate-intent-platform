// Webhook handler for Resend delivery events
import { NextResponse } from 'next/server';
import { updateNotificationByExternalId } from '@/lib/db';

const WEBHOOK_SECRET = process.env.RESEND_WEBHOOK_SECRET;

// Resend webhook event types we care about
type ResendEventType = 'email.delivered' | 'email.bounced' | 'email.complained' | 'email.delivery_delayed';

interface ResendWebhookPayload {
  type: ResendEventType;
  created_at: string;
  data: {
    email_id: string;
    to: string[];
    from: string;
    subject: string;
    created_at: string;
    bounce?: { message: string };
  };
}

// POST /api/webhooks/resend
export async function POST(request: Request) {
  try {
    // Svix signature verification (when webhook secret is configured)
    if (WEBHOOK_SECRET) {
      const svixId = request.headers.get('svix-id');
      const svixTimestamp = request.headers.get('svix-timestamp');
      const svixSignature = request.headers.get('svix-signature');

      if (!svixId || !svixTimestamp || !svixSignature) {
        return NextResponse.json({ error: 'Missing Svix headers' }, { status: 401 });
      }

      // Verify timestamp is within 5 minutes
      const timestamp = parseInt(svixTimestamp);
      const now = Math.floor(Date.now() / 1000);
      if (Math.abs(now - timestamp) > 300) {
        return NextResponse.json({ error: 'Timestamp too old' }, { status: 401 });
      }

      // Verify signature
      const body = await request.text();
      const { createHmac } = await import('crypto');

      // Svix secret is base64-encoded after the "whsec_" prefix
      const secretBytes = Buffer.from(WEBHOOK_SECRET.replace('whsec_', ''), 'base64');
      const toSign = `${svixId}.${svixTimestamp}.${body}`;
      const expectedSignature = createHmac('sha256', secretBytes)
        .update(toSign)
        .digest('base64');

      // Svix sends multiple signatures separated by spaces, each prefixed with "v1,"
      const signatures = svixSignature.split(' ');
      const verified = signatures.some(sig => {
        const sigValue = sig.replace('v1,', '');
        return sigValue === expectedSignature;
      });

      if (!verified) {
        return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
      }

      // Parse the verified body
      const payload: ResendWebhookPayload = JSON.parse(body);
      await handleEvent(payload);
    } else {
      // No secret configured — accept but log warning
      const payload: ResendWebhookPayload = await request.json();
      console.warn('[resend-webhook] No RESEND_WEBHOOK_SECRET set — accepting unverified webhook');
      await handleEvent(payload);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[resend-webhook] Error:', error);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}

async function handleEvent(payload: ResendWebhookPayload): Promise<void> {
  const { type, data } = payload;
  const emailId = data.email_id;

  if (!emailId) {
    console.warn('[resend-webhook] No email_id in payload');
    return;
  }

  const statusMap: Record<string, string> = {
    'email.delivered': 'delivered',
    'email.bounced': 'bounced',
    'email.complained': 'complained',
    'email.delivery_delayed': 'pending',
  };

  const newStatus = statusMap[type];
  if (!newStatus) {
    console.log(`[resend-webhook] Ignoring event type: ${type}`);
    return;
  }

  const updates: { status: string; delivered_at?: string; error_message?: string } = {
    status: newStatus,
  };

  if (type === 'email.delivered') {
    updates.delivered_at = new Date().toISOString();
  }

  if (type === 'email.bounced' && data.bounce?.message) {
    updates.error_message = data.bounce.message;
  }

  const updated = await updateNotificationByExternalId(emailId, updates);
  if (updated) {
    console.log(`[resend-webhook] Updated ${emailId} -> ${newStatus}`);
  } else {
    console.warn(`[resend-webhook] No matching log for ${emailId}`);
  }
}
