// Learning patterns API — list all cross-project learnings
import { NextResponse } from 'next/server';
import { getLearnings } from '@/lib/db';
import { getAdminAuth } from '@/lib/auth';

export async function GET(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session || session.role !== 'superadmin') {
      return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
    }

    const url = new URL(request.url);
    const status = url.searchParams.get('status') || undefined;
    const template = url.searchParams.get('template') || undefined;

    const learnings = await getLearnings({ status, template });

    return NextResponse.json({ learnings });
  } catch (error) {
    console.error('Learnings GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch learnings' }, { status: 500 });
  }
}
