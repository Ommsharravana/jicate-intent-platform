// Admin API - WhatsApp Service Proxy
// Proxies requests to the Railway-hosted BYOW WhatsApp service
import { NextResponse } from 'next/server';
import { getAdminAuth, hasFullAccess } from '@/lib/auth';

const WHATSAPP_SERVICE_URL = process.env.WHATSAPP_SERVICE_URL;
const WHATSAPP_API_KEY = process.env.WHATSAPP_API_KEY;

function serviceHeaders() {
  return {
    'Content-Type': 'application/json',
    'X-API-Key': WHATSAPP_API_KEY || '',
  };
}

// GET /api/admin/whatsapp - Get connection status
export async function GET(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    if (!WHATSAPP_SERVICE_URL) {
      return NextResponse.json({
        status: 'not_configured',
        message: 'WHATSAPP_SERVICE_URL not set',
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const res = await fetch(`${WHATSAPP_SERVICE_URL}/status`, {
      headers: serviceHeaders(),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const data = await res.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('WhatsApp status error:', error);
    return NextResponse.json({
      status: 'error',
      message: 'Cannot reach WhatsApp service',
    });
  }
}

// POST /api/admin/whatsapp - Connect or disconnect
export async function POST(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    if (!WHATSAPP_SERVICE_URL) {
      return NextResponse.json({ error: 'WHATSAPP_SERVICE_URL not configured' }, { status: 500 });
    }

    const body = await request.json();
    const { action } = body;

    if (action === 'connect') {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);

      const res = await fetch(`${WHATSAPP_SERVICE_URL}/connect`, {
        method: 'POST',
        headers: serviceHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const data = await res.json();
      return NextResponse.json(data);
    }

    if (action === 'disconnect') {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      const res = await fetch(`${WHATSAPP_SERVICE_URL}/disconnect`, {
        method: 'POST',
        headers: serviceHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const data = await res.json();
      return NextResponse.json(data);
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('WhatsApp action error:', error);
    return NextResponse.json({ error: 'Failed to reach WhatsApp service' }, { status: 500 });
  }
}
