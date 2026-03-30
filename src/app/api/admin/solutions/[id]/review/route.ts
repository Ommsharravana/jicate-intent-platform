// Create client review — admin approves build for client preview
import { NextResponse } from 'next/server';
import { getSolutionById, createClientReview, getLatestBuild } from '@/lib/db';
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

    // Get structured spec to create review items per feature
    const agentState = solution.session?.agent_state as { specs?: { features?: Record<string, { name: string }> } } | null;
    const features = agentState?.specs?.features;
    if (!features || Object.keys(features).length === 0) {
      return NextResponse.json({ error: 'No features found in spec. Complete interview first.' }, { status: 400 });
    }

    // Get preview URL from latest build or request body
    const body = await request.json().catch(() => ({}));
    const latestBuild = await getLatestBuild(id);
    const previewUrl = body.previewUrl || latestBuild?.preview_url;

    // Create review items from features (exclude system_integration and follow_up_cycle_*)
    const featureItems = Object.entries(features)
      .filter(([key]) => !key.startsWith('follow_up_cycle_') && key !== 'system_integration')
      .map(([key, feature]) => ({
        feature_key: key,
        feature_name: feature.name || key,
        spec_summary: '', // Will be AI-generated at review time (per spec decision #25)
      }));

    const review = await createClientReview({
      solution_id: id,
      preview_url: previewUrl,
      items: featureItems,
    });

    if (!review) {
      return NextResponse.json({ error: 'Failed to create review' }, { status: 500 });
    }

    // Notify client (uses JICATE team language, no AI mentions)
    notify('preview_ready', {
      solutionName: solution.name,
      solutionId: id,
      clientName: solution.client_name,
      clientEmail: solution.client_email,
      clientPhone: (solution as unknown as { client_phone?: string }).client_phone || undefined,
      slug: solution.slug,
      previewUrl,
    });

    return NextResponse.json({
      review,
      message: `Review created with ${featureItems.length} features. Client has been notified.`,
    });
  } catch (error) {
    console.error('Review create error:', error);
    return NextResponse.json({ error: 'Failed to create review' }, { status: 500 });
  }
}
