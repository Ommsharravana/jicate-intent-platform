import { notFound, redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { getSolutionBySlug, getOrCreateSession } from '@/lib/db';
import { AgentInterviewFlow } from '@/components/interview/AgentInterviewFlow';
import { LogoutButton } from '@/components/interview/LogoutButton';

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

  // If no user or user's solution doesn't match, redirect to login
  if (!user) {
    redirect(`/interview/login?solution=${slug}`);
  }

  // Verify user is authorized for this solution
  const userSolutionSlug = user.user_metadata?.solution_slug;
  const userRole = user.user_metadata?.role;

  // Allow admins or users with matching solution slug
  if (userRole !== 'admin' && userSolutionSlug !== slug) {
    redirect(`/interview/login?solution=${slug}`);
  }

  // Create session for tracking (pass user ID for persistence)
  const session = await getOrCreateSession(solution.id, user.id, round);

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
                {solution.agency?.name || 'Agency'} — AI-Powered Requirements Interview
              </p>
            </>
          )}
          {session.status !== 'not_started' && session.answered_questions > 0 && (
            <p className="text-sm text-green-600 mt-2">
              Welcome back! Continuing from question {session.answered_questions + 1}
            </p>
          )}
        </header>

        <AgentInterviewFlow
          solutionSlug={slug}
          solutionName={solution.name}
          agencyName={solution.agency?.name || 'Agency'}
          round={round}
          initialSession={{
            status: session.status,
            brief: session.brief,
            answeredQuestions: session.answered_questions,
            sessionToken: session.session_token,
          }}
        />
      </div>
    </main>
  );
}

