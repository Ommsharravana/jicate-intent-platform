// Update individual compliance item — mark as won't_fix, edit question
import { NextResponse } from 'next/server';
import { updateComplianceItem } from '@/lib/db';
import { getAdminAuth, hasFullAccess } from '@/lib/auth';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  try {
    const session = await getAdminAuth(request);
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { itemId } = await params;
    const body = await request.json();

    const updates: Record<string, unknown> = {};
    if (body.status) updates.status = body.status;
    if (body.amendment_question !== undefined) updates.amendment_question = body.amendment_question;
    if (body.amendment_options !== undefined) updates.amendment_options = body.amendment_options;

    const updated = await updateComplianceItem(itemId, updates);
    if (!updated) {
      return NextResponse.json({ error: 'Item not found or update failed' }, { status: 404 });
    }

    return NextResponse.json({ item: updated });
  } catch (error) {
    console.error('Compliance item PATCH error:', error);
    return NextResponse.json({ error: 'Failed to update item' }, { status: 500 });
  }
}
