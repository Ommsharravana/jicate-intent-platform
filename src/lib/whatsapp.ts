const WHATSAPP_SERVICE_URL = process.env.WHATSAPP_SERVICE_URL;
const WHATSAPP_API_KEY = process.env.WHATSAPP_API_KEY;

let warnedNoUrl = false;

/**
 * Normalize Indian phone numbers to WhatsApp format (919876543210).
 * Handles: 9876543210, 09876543210, 919876543210, +919876543210, +91 98765 43210
 */
export function normalizeIndianPhone(phone: string): string | null {
  const digits = phone.replace(/[\s\-\+\(\)]/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length === 13 && digits.startsWith('091')) return `91${digits.slice(3)}`;
  console.warn(`[whatsapp] Invalid Indian phone: ${phone}`);
  return null;
}

export async function sendWhatsAppMessage(to: string, message: string): Promise<{ success: boolean; error?: string }> {
  if (!WHATSAPP_SERVICE_URL) {
    if (!warnedNoUrl) { console.warn('[whatsapp] WHATSAPP_SERVICE_URL not set — skipping WhatsApp'); warnedNoUrl = true; }
    return { success: false, error: 'WHATSAPP_SERVICE_URL not configured' };
  }
  if (!WHATSAPP_API_KEY) {
    console.warn('[whatsapp] WHATSAPP_API_KEY not set — skipping WhatsApp');
    return { success: false, error: 'WHATSAPP_API_KEY not configured' };
  }

  const normalized = normalizeIndianPhone(to);
  if (!normalized) return { success: false, error: `Invalid phone number: ${to}` };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    const response = await fetch(`${WHATSAPP_SERVICE_URL}/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': WHATSAPP_API_KEY },
      body: JSON.stringify({ to: normalized, message }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Unknown error' }));
      console.error('[whatsapp] Send failed:', err);
      return { success: false, error: err?.error || `HTTP ${response.status}` };
    }
    return { success: true };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      console.error('[whatsapp] Request timed out (10s)');
      return { success: false, error: 'Request timed out (10s)' };
    }
    console.error('[whatsapp] Send error:', err);
    return { success: false, error: err instanceof Error ? err.message : 'Unknown send error' };
  }
}
