// Compliance Report API — get latest compliance report + items for a solution
import { NextResponse } from 'next/server';
import { getLatestCompliance } from '@/lib/db';
import { getAdminAuth } from '@/lib/auth';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const result = await getLatestCompliance(id);

    if (!result) {
      return NextResponse.json({ report: null, items: [], message: 'No compliance report yet. Run validation first.' });
    }

    return NextResponse.json({
      report: result.report,
      items: result.items,
    });
  } catch (error) {
    console.error('Compliance GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch compliance report' }, { status: 500 });
  }
}
