// Create client review — admin approves build for client preview
import { NextResponse } from 'next/server';
import { getSolutionById, createClientReview, getLatestBuild } from '@/lib/db';
import { getAdminAuth, hasFullAccess } from '@/lib/auth';
import { notify } from '@/lib/notifications';
import Anthropic from '@anthropic-ai/sdk';
import type { FeatureSpec } from '@/lib/interview-agent';

const anthropic = new Anthropic();

// Generate a plain-English 2-3 sentence summary from a feature's Q&A
async function generateSpecSummary(featureName: string, territories: Record<string, { questions: Array<{ q: string; a: string }> }>): Promise<string> {
  const qaText = Object.entries(territories)
    .map(([, data]) => data.questions.map(q => `Q: ${q.q}\nA: ${q.a}`).join('\n'))
    .join('\n');

  if (!qaText.trim()) return `Requirements for ${featureName}`;

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-5-20250514',
      max_tokens: 200,
      messages: [{
        role: 'user',
        content: `Summarize these requirements in 2-3 plain English sentences that a non-technical business person would understand. No jargon. No mention of AI, code, or technical terms.\n\nFeature: ${featureName}\n\n${qaText.slice(0, 3000)}`,
      }],
    });
    const text = response.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('');
    return text.trim() || `Requirements for ${featureName}`;
  } catch (err) {
    console.error(`generateSpecSummary failed for "${featureName}":`, err);
    return `Requirements for ${featureName}`;
  }
}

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
    const agentState = solution.session?.agent_state as { specs?: { features?: Record<string, FeatureSpec> } } | null;
    const features = agentState?.specs?.features;
    if (!features || Object.keys(features).length === 0) {
      return NextResponse.json({ error: 'No features found in spec. Complete interview first.' }, { status: 400 });
    }

    // Get preview URL from latest build or request body
    const body = await request.json().catch(() => ({}));
    const latestBuild = await getLatestBuild(id);
    const previewUrl = body.previewUrl || latestBuild?.preview_url;

    // Filter features (exclude system_integration and follow_up_cycle_*)
    const filteredFeatures = Object.entries(features)
      .filter(([key]) => !key.startsWith('follow_up_cycle_') && key !== 'system_integration');

    // Generate AI summaries sequentially to avoid API throttling
    const featureItems: Array<{ feature_key: string; feature_name: string; spec_summary: string }> = [];
    for (const [key, feature] of filteredFeatures) {
      const summary = await generateSpecSummary(feature.name || key, feature.territories || {});
      featureItems.push({
        feature_key: key,
        feature_name: feature.name || key,
        spec_summary: summary,
      });
    }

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
