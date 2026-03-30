/**
 * Client Review API
 *
 * PATCH /api/client/solutions/[id]/review
 *   Save a single feature rating (verdict + comment).
 *   Body: { itemId, verdict: 'approved' | 'needs_changes', comment }
 *
 * POST /api/client/solutions/[id]/review
 *   Submit the completed review (marks as done, fires notification).
 *   Body: { reviewId }
 */

import { NextResponse } from 'next/server';
import { createServerClient as createSupabaseServerClient } from '@supabase/ssr';
import { createServerClient } from '@/lib/supabase';
import { cookies } from 'next/headers';
import { getEffectiveRole } from '@/types/database';
import { updateReviewItem, completeClientReview } from '@/lib/db';
import { notify } from '@/lib/notifications';
import type { ReviewVerdict } from '@/types/database';

// ─── Auth helper ────────────────────────────────────────────────────────────

async function getAuthenticatedUser() {
  const cookieStore = await cookies();
  const supabaseAuth = createSupabaseServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch { /* ignore */ }
        },
      },
    }
  );
  const { data: { user } } = await supabaseAuth.auth.getUser();
  return user;
}

// Verify the user has access to this solution (client or admin)
async function verifyAccess(userId: string, userEmail: string | undefined | null, userRole: string, solutionId: string, solutionSlug: string) {
  const userSolutionSlug = (await (async () => {
    // We've already fetched the user; we need their solution_slug from metadata
    const cookieStore = await cookies();
    const supabaseAuth = createSupabaseServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() { return cookieStore.getAll(); },
          setAll() {},
        },
      }
    );
    const { data: { user } } = await supabaseAuth.auth.getUser();
    return user?.user_metadata?.solution_slug;
  })());

  const isAdmin = ['superadmin', 'jicate_admin', 'admin'].includes(userRole);
  const isClientForSolution = userSolutionSlug === solutionSlug;

  return isAdmin || isClientForSolution;
}

// ─── PATCH — save individual feature verdict ─────────────────────────────────

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const role = getEffectiveRole(user.email, user.user_metadata?.role);

    // Fetch solution for access check
    const supabase = createServerClient();
    const { data: solution } = await supabase
      .from('intent_solutions')
      .select('id, slug, name, client_email, client_phone')
      .eq('id', id)
      .single();

    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const hasAccess = await verifyAccess(user.id, user.email, role, id, solution.slug);
    if (!hasAccess) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const body = await request.json();
    const { itemId, verdict, comment } = body as {
      itemId: string;
      verdict: ReviewVerdict;
      comment: string;
    };

    if (!itemId || !verdict) {
      return NextResponse.json({ error: 'itemId and verdict are required' }, { status: 400 });
    }

    if (!['approved', 'needs_changes'].includes(verdict)) {
      return NextResponse.json({ error: 'verdict must be approved or needs_changes' }, { status: 400 });
    }

    // Detect feedback type: if there's a comment and it's "needs_changes" → always a fix for now
    // (The spec says the server can distinguish new requirements from fixes,
    //  but that classification happens at submit time via a secondary AI call, not on each PATCH)
    const feedbackType = verdict === 'needs_changes' ? 'fix' : null;

    const updated = await updateReviewItem(itemId, {
      verdict,
      feedback_type: feedbackType,
      comment: comment?.trim() || null,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Failed to save rating' }, { status: 500 });
    }

    return NextResponse.json({ success: true, item: updated });
  } catch (err) {
    console.error('[PATCH /review] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// ─── POST — submit completed review ──────────────────────────────────────────

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const role = getEffectiveRole(user.email, user.user_metadata?.role);

    // Fetch solution
    const supabase = createServerClient();
    const { data: solution } = await supabase
      .from('intent_solutions')
      .select('id, slug, name, client_email, client_phone')
      .eq('id', id)
      .single();

    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const hasAccess = await verifyAccess(user.id, user.email, role, id, solution.slug);
    if (!hasAccess) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const body = await request.json();
    const { reviewId } = body as { reviewId: string };

    if (!reviewId) {
      return NextResponse.json({ error: 'reviewId is required' }, { status: 400 });
    }

    // Verify the review belongs to this solution
    const { data: review } = await supabase
      .from('client_reviews')
      .select('id, solution_id, status')
      .eq('id', reviewId)
      .eq('solution_id', id)
      .single();

    if (!review) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    if (review.status === 'completed') {
      return NextResponse.json({ error: 'Review already completed' }, { status: 409 });
    }

    // Check all items have a verdict
    const { data: items } = await supabase
      .from('client_review_items')
      .select('id, verdict')
      .eq('review_id', reviewId);

    const unrated = (items ?? []).filter(i => i.verdict === null);
    if (unrated.length > 0) {
      return NextResponse.json(
        { error: `${unrated.length} feature(s) still need a rating before submitting` },
        { status: 422 }
      );
    }

    // Complete the review — updates counts and sets status = 'completed'
    const completed = await completeClientReview(reviewId);
    if (!completed) {
      return NextResponse.json({ error: 'Failed to complete review' }, { status: 500 });
    }

    // Fire notification (fire-and-forget, never blocks response)
    notify('review_submitted', {
      solutionName: solution.name,
      solutionId: id,
      clientEmail: solution.client_email,
      clientPhone: solution.client_phone,
      approvedCount: completed.approved_count,
      needsChangesCount: completed.needs_changes_count,
    });

    return NextResponse.json({
      success: true,
      review: completed,
    });
  } catch (err) {
    console.error('[POST /review] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
