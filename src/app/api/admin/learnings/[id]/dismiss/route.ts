// Dismiss a learning pattern
import { NextResponse } from 'next/server';
import { updateLearningStatus } from '@/lib/db';
import { getAdminAuth } from '@/lib/auth';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminAuth(request);
    if (!session || session.role !== 'superadmin') {
      return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
    }

    const { id } = await params;
    const learning = await updateLearningStatus(id, 'dismissed');
    if (!learning) {
      return NextResponse.json({ error: 'Learning not found' }, { status: 404 });
    }

    return NextResponse.json({ learning, message: 'Learning dismissed.' });
  } catch (error) {
    console.error('Dismiss learning error:', error);
    return NextResponse.json({ error: 'Failed to dismiss learning' }, { status: 500 });
  }
}
