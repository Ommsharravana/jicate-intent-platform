import { notFound, redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { getSolutionBySlug, getOrCreateSession, getSessionByRound, isUserAssignedToSolution, getClientReview } from '@/lib/db';
import { AgentInterviewFlow } from '@/components/interview/AgentInterviewFlow';
import { FollowUpFlow } from '@/components/interview/FollowUpFlow';
import { LogoutButton } from '@/components/interview/LogoutButton';
import { ReviewWalkthrough } from '@/components/review/ReviewWalkthrough';
import Link from 'next/link';
import type { ValidationState, PlatformRole } from '@/types/database';
import { ROLE_DISPLAY_NAMES, getEffectiveRole } from '@/types/database';

// Component to show role-based access message for staff (non-client users)
function RoleAccessMessage({
  role,
  solutionName,
  slug
}: {
  role: PlatformRole;
  solutionName: string;
  slug: string;
}) {
  const isSuperAdmin = role === 'superadmin';
  const isJicateAdmin = role === 'jicate_admin';
  const isFullAccess = role === 'admin';
  const isAssignedOnly = role === 'builder';
  const displayName = ROLE_DISPLAY_NAMES[role] || role;

  return (
    <main className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-lg shadow-md p-8">
          <div className="text-center mb-6">
            <div className={`inline-flex items-center justify-center w-16 h-16 rounded-full mb-4 ${
              isSuperAdmin ? 'bg-purple-100' : isJicateAdmin ? 'bg-teal-100' : isFullAccess ? 'bg-blue-100' : 'bg-gray-100'
            }`}>
              <svg className={`w-8 h-8 ${
                isSuperAdmin ? 'text-purple-600' : isJicateAdmin ? 'text-teal-600' : isFullAccess ? 'text-blue-600' : 'text-gray-600'
              }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900">
              {displayName} Access
            </h1>
            <p className="text-gray-600 mt-2">
              You&apos;re viewing the interview page for <strong>{solutionName}</strong>
            </p>
          </div>

          <div className={`border rounded-lg p-4 mb-6 ${
            isSuperAdmin ? 'bg-purple-50 border-purple-200' : isJicateAdmin ? 'bg-teal-50 border-teal-200' : isFullAccess ? 'bg-blue-50 border-blue-200' : 'bg-gray-50 border-gray-200'
          }`}>
            <h2 className={`font-semibold mb-2 ${
              isSuperAdmin ? 'text-purple-900' : isJicateAdmin ? 'text-teal-900' : isFullAccess ? 'text-blue-900' : 'text-gray-900'
            }`}>
              Your {displayName} Rights:
            </h2>
            <ul className={`text-sm space-y-1 ${
              isSuperAdmin ? 'text-purple-800' : isJicateAdmin ? 'text-teal-800' : isFullAccess ? 'text-blue-800' : 'text-gray-800'
            }`}>
              {isSuperAdmin ? (
                <>
                  <li>• View and manage ALL client solutions</li>
                  <li>• Create new clients and staff</li>
                  <li>• Assign staff to clients</li>
                  <li>• Run FST validation on any solution</li>
                  <li>• Full platform administration</li>
                </>
              ) : isJicateAdmin ? (
                <>
                  <li>• View and manage ALL client solutions</li>
                  <li>• Create new clients and manage staff</li>
                  <li>• Assign staff to clients</li>
                  <li>• Run FST validation on any solution</li>
                </>
              ) : isFullAccess ? (
                <>
                  <li>• View and edit assigned solutions</li>
                  <li>• Run FST validation on assigned solutions</li>
                  <li>• Generate PRDs for assigned clients</li>
                  <li>• Reset and delete assigned clients</li>
                </>
              ) : isAssignedOnly ? (
                <>
                  <li>• View assigned solutions (read-only)</li>
                  <li>• See interview progress</li>
                  <li>• Cannot edit or run validation</li>
                </>
              ) : (
                <>
                  <li>• Access depends on your assigned role</li>
                </>
              )}
            </ul>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
            <h2 className="font-semibold text-amber-900 mb-2">This Interview Page</h2>
            <p className="text-amber-800 text-sm">
              This page is for <strong>clients</strong> to complete their requirements interview.
              As {displayName}, you can view {isAssignedOnly ? 'progress' : 'and manage responses'} from the admin panel.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href="/admin"
              className={`flex-1 inline-flex justify-center items-center px-4 py-2 text-white rounded-md transition-colors ${
                isSuperAdmin ? 'bg-purple-600 hover:bg-purple-700' : isJicateAdmin ? 'bg-teal-600 hover:bg-teal-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              Go to Admin Panel
            </Link>
            {!isAssignedOnly && (
              <Link
                href={`/admin/solutions/${slug}`}
                className="flex-1 inline-flex justify-center items-center px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors"
              >
                View Solution Details
              </Link>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

export default async function InterviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ round?: string }>;
}) {
  const { slug } = await params;
  const { round: roundParam } = await searchParams;
  const round = roundParam === '2' ? 2 : 1;
  const solution = await getSolutionBySlug(slug);

  if (!solution || solution.status !== 'active') {
    notFound();
  }

  // Check client authentication
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // setAll is called during token refresh; setting cookies in
            // Server Components is not supported. Middleware handles the
            // refresh on subsequent requests.
          }
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  // If no user, redirect to login
  if (!user) {
    redirect(`/interview/login?solution=${slug}`);
  }

  // Get user's effective role (checks for Super Admin email first)
  const userSolutionSlug = user.user_metadata?.solution_slug;
  const storedRole = user.user_metadata?.role as PlatformRole | undefined;
  const effectiveRole = getEffectiveRole(user.email, storedRole);
  const isStaff = effectiveRole === 'superadmin' || effectiveRole === 'jicate_admin' || effectiveRole === 'admin' || effectiveRole === 'builder';
  const isClientForThisSolution = userSolutionSlug === slug;

  // ACCESS CONTROL:
  // 1. Super Admin / JICATE Admin can view ANY interview
  // 2. Admin/Builder can view interviews for ASSIGNED solutions only
  // 3. Client can view their own interview
  // 4. Others redirect to login

  if (isStaff && !isClientForThisSolution) {
    // Super Admin / JICATE Admin can view ANY interview - proceed to show interview
    if (effectiveRole === 'superadmin' || effectiveRole === 'jicate_admin') {
      // Continue to show interview below
    } else {
      // Admin/Builder - check if assigned to this solution
      const isAssigned = await isUserAssignedToSolution(user.id, solution.id);
      if (!isAssigned) {
        // Not assigned - show role access message
        return (
          <RoleAccessMessage
            role={effectiveRole}
            solutionName={solution.name}
            slug={slug}
          />
        );
      }
      // Assigned - continue to show interview below
    }
  } else if (!isStaff && !isClientForThisSolution) {
    // Not staff and not client for this solution - redirect to login
    redirect(`/interview/login?solution=${slug}`);
  }

  // ── Review phase detection ───────────────────────────────────────────────
  // If an active client_review exists for this solution (and user is the client
  // for this solution), show the review walkthrough instead of the interview.
  // Staff/admin users bypass this and see the normal interview view.
  if (!isStaff || isClientForThisSolution) {
    const reviewData = await getClientReview(solution.id);
    if (reviewData) {
      return (
        <main className="min-h-screen bg-gray-50 py-12 px-4">
          <div className="max-w-4xl mx-auto">
            <header className="mb-8">
              <div className="flex justify-end mb-4">
                <LogoutButton />
              </div>
              <div className="text-center">
                <h1 className="text-2xl font-bold text-gray-900">{solution.name}</h1>
                <p className="text-gray-500 text-sm mt-1">
                  {solution.agency?.name || 'JICATE'} — Application Review
                </p>
              </div>
            </header>

            <ReviewWalkthrough
              solutionId={solution.id}
              solutionName={solution.name}
              review={reviewData.review}
              items={reviewData.items}
            />
          </div>
        </main>
      );
    }
  }

  // Create session for tracking (pass user ID for persistence)
  const session = await getOrCreateSession(solution.id, user.id, round);

  // Get the accurate answered questions count
  // specs.totalQuestions includes both initial interview AND follow-up cycle answers
  // answeredCount only tracks initial interview — so use totalQuestions for the full picture
  const agentState = session.agent_state as {
    answeredCount?: number;
    specs?: { totalQuestions?: number };
  } | null;
  const rawCount = agentState?.specs?.totalQuestions ?? agentState?.answeredCount ?? session.answered_questions;
  // Ensure we have a valid non-negative number
  const actualAnsweredCount = typeof rawCount === 'number' && rawCount >= 0 && Number.isFinite(rawCount) ? rawCount : 0;

  // Check validation state for follow-up questions
  const validationState = solution.validation_state as ValidationState | null;
  const interviewComplete = session.status === 'completed' || session.status === 'prd_generated';

  // Check if round 2 validation is available for completed round 1 interviews
  let round2Available = false;
  if (round === 1 && interviewComplete) {
    const round2Session = await getSessionByRound(solution.id, 2);
    if (round2Session && round2Session.status !== 'completed' && round2Session.status !== 'prd_generated') {
      round2Available = true;
    }
  }

  // Check if there are pending follow-up questions
  // Extract cycles first to avoid null reference error with optional chaining
  const cycles = validationState?.cycles;
  const latestCycle = cycles?.[cycles.length - 1];
  const hasPendingFollowUp = latestCycle &&
    (latestCycle.questions || []).some(q => !q.answer) &&
    !latestCycle.answersSubmittedAt;

  return (
    <main className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <header className="text-center mb-8">
          <div className="flex justify-end mb-4">
            <LogoutButton />
          </div>
          {round === 2 ? (
            <>
              <h1 className="text-3xl font-bold text-gray-900">Validation Interview</h1>
              <p className="text-gray-600 mt-2">
                {solution.name} — Checking if what was built matches what was intended
              </p>
            </>
          ) : (
            <>
              <h1 className="text-3xl font-bold text-gray-900">{solution.name}</h1>
              <p className="text-gray-600 mt-2">
                {solution.agency?.name || 'Agency'} — Requirements Interview
              </p>
            </>
          )}
          {session.status !== 'not_started' && actualAnsweredCount > 0 && (
            <p className="text-sm text-green-600 mt-2">
              Welcome back! Continuing from question {actualAnsweredCount + 1}
            </p>
          )}
        </header>

        <AgentInterviewFlow
          solutionSlug={slug}
          solutionName={solution.name}
          agencyName={solution.agency?.name || 'Agency'}
          template={solution.template || 'generic'}
          round={round}
          initialSession={{
            status: session.status,
            brief: session.brief,
            answeredQuestions: actualAnsweredCount,
            sessionToken: session.session_token,
          }}
        />

        {/* Round 2 validation available banner */}
        {round2Available && (
          <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-6 text-center">
            <h3 className="text-lg font-semibold text-blue-900 mb-2">
              Validation Interview Ready
            </h3>
            <p className="text-blue-700 text-sm mb-4">
              Your software has been built. Please verify it matches what you described. (~10-15 minutes)
            </p>
            <Link
              href={`/s/${slug}?round=2`}
              className="inline-flex items-center px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors"
            >
              Start Validation Interview
            </Link>
          </div>
        )}

        {/* Follow-up Questions - shown inline when interview is complete and follow-up questions exist */}
        {interviewComplete && hasPendingFollowUp && (
          <div className="mt-8">
            <div className="text-center mb-4">
              <h3 className="text-lg font-semibold text-orange-800">
                Additional Clarifications Needed
              </h3>
              <p className="text-orange-700 text-sm">
                Our team identified {(latestCycle?.questions || []).filter(q => !q.answer).length} questions to clarify your requirements.
              </p>
            </div>
            <FollowUpFlow
              solutionId={solution.id}
              solutionName={solution.name}
            />
          </div>
        )}

      </div>
    </main>
  );
}

