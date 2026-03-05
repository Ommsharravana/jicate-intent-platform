// Admin API - Notification Logs per Solution
import { NextResponse } from 'next/server';
import { getNotificationLogs } from '@/lib/db';
import { getAdminAuth, canAccessSolution } from '@/lib/auth';

// GET /api/admin/solutions/[id]/notifications
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!(await canAccessSolution(session, id))) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const logs = await getNotificationLogs(id);

    return NextResponse.json({
      success: true,
      logs,
      count: logs.length,
    });
  } catch (error) {
    console.error('Failed to fetch notification logs:', error);
    return NextResponse.json(
      { error: 'Failed to fetch notification logs' },
      { status: 500 }
    );
  }
}
