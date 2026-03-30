// Send amendment questions to client — creates follow-up cycle from compliance gaps
import { NextResponse } from 'next/server';
import { getLatestCompliance, getSolutionById } from '@/lib/db';
import { getAdminAuth, hasFullAccess } from '@/lib/auth';
import { notify } from '@/lib/notifications';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminAuth(request);
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const compliance = await getLatestCompliance(id);
    if (!compliance) {
      return NextResponse.json({ error: 'No compliance report found. Run validation first.' }, { status: 400 });
    }

    // Get items with amendment questions
    const amendments = compliance.items.filter(i =>
      i.amendment_question && (i.status === 'partial' || i.status === 'missing')
    );

    if (amendments.length === 0) {
      return NextResponse.json({ error: 'No amendment questions to send. All items match or have been marked won\'t fix.' }, { status: 400 });
    }

    // Notify client
    notify('amendments_ready', {
      solutionName: solution.name,
      solutionId: id,
      clientName: solution.client_name,
      clientEmail: solution.client_email,
      clientPhone: (solution as unknown as { client_phone?: string }).client_phone || undefined,
      slug: solution.slug,
    });

    return NextResponse.json({
      sent: amendments.length,
      message: `${amendments.length} amendment questions sent to client.`,
    });
  } catch (error) {
    console.error('Send-amendments error:', error);
    return NextResponse.json({ error: 'Failed to send amendments' }, { status: 500 });
  }
}
