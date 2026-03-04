// Admin API - API Key Management (B2A)
import { NextResponse } from 'next/server';
import { getAdminAuth, generateApiKey } from '@/lib/auth';
import { createApiKey, listApiKeys, revokeApiKey } from '@/lib/db';

// GET /api/admin/api-keys - List caller's API keys
export async function GET(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const keys = await listApiKeys(session.user.id);

    return NextResponse.json({
      success: true,
      keys,
      count: keys.length,
    });
  } catch (error) {
    console.error('Failed to list API keys:', error);
    return NextResponse.json({ error: 'Failed to list API keys' }, { status: 500 });
  }
}

// POST /api/admin/api-keys - Create new API key
export async function POST(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { name, expiresAt } = body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return NextResponse.json({ error: 'Key name is required' }, { status: 400 });
    }

    if (name.trim().length > 100) {
      return NextResponse.json({ error: 'Key name must be 100 characters or less' }, { status: 400 });
    }

    // Limit active keys per user
    const existingKeys = await listApiKeys(session.user.id);
    const activeKeyCount = existingKeys.filter(k => k.is_active).length;
    if (activeKeyCount >= 20) {
      return NextResponse.json({ error: 'Maximum 20 active API keys per user. Revoke unused keys first.' }, { status: 400 });
    }

    // Validate expiresAt if provided
    if (expiresAt) {
      const expDate = new Date(expiresAt);
      if (isNaN(expDate.getTime()) || expDate <= new Date()) {
        return NextResponse.json({ error: 'Expiry date must be in the future' }, { status: 400 });
      }
    }

    // Sanitize name (strip HTML to prevent stored XSS)
    const sanitizedName = name.trim().replace(/<[^>]*>/g, '');

    const { rawKey, keyHash, keyPrefix } = generateApiKey();

    const result = await createApiKey({
      userId: session.user.id,
      name: sanitizedName,
      role: session.role,
      keyHash,
      keyPrefix,
      expiresAt,
    });

    if (!result) {
      return NextResponse.json({ error: 'Failed to create API key' }, { status: 500 });
    }

    // Return the raw key ONCE — it cannot be retrieved again
    return NextResponse.json({
      success: true,
      key: {
        id: result.id,
        rawKey,
        prefix: keyPrefix,
        name: sanitizedName,
        role: session.role,
      },
    });
  } catch (error) {
    console.error('Failed to create API key:', error);
    return NextResponse.json({ error: 'Failed to create API key' }, { status: 500 });
  }
}

// DELETE /api/admin/api-keys - Revoke an API key
export async function DELETE(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const keyId = searchParams.get('id');

    if (!keyId) {
      return NextResponse.json({ error: 'Key ID is required (?id=...)' }, { status: 400 });
    }

    const success = await revokeApiKey(keyId, session.user.id);
    if (!success) {
      return NextResponse.json({ error: 'Failed to revoke API key' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: 'API key revoked' });
  } catch (error) {
    console.error('Failed to revoke API key:', error);
    return NextResponse.json({ error: 'Failed to revoke API key' }, { status: 500 });
  }
}
