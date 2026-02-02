'use client';

import { useState, useEffect, Suspense, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

// Loading timeout in milliseconds (8 seconds)
const LOADING_TIMEOUT_MS = 8000;

// Wrapper component to handle Suspense for useSearchParams
function ClientLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const solutionSlug = searchParams.get('solution');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loadingTimedOut, setLoadingTimedOut] = useState(false);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  // Check if already logged in
  const checkAuth = useCallback(async () => {
    setCheckingAuth(true);
    setLoadingTimedOut(false);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        // Check if user has a solution_slug in metadata
        const userSolutionSlug = session.user.user_metadata?.solution_slug;
        if (userSolutionSlug) {
          router.push(`/s/${userSolutionSlug}`);
          return;
        }
        // If no solution slug but has a solution param, redirect there
        if (solutionSlug) {
          router.push(`/s/${solutionSlug}`);
          return;
        }
      }
      setCheckingAuth(false);
    } catch (err) {
      console.error('Auth check error:', err);
      setCheckingAuth(false);
    }
  }, [supabase, router, solutionSlug]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Timeout for loading state
  useEffect(() => {
    if (!checkingAuth) return;

    const timeout = setTimeout(() => {
      if (checkingAuth) {
        setLoadingTimedOut(true);
      }
    }, LOADING_TIMEOUT_MS);

    return () => clearTimeout(timeout);
  }, [checkingAuth]);

  const handleRetry = () => {
    setLoadingTimedOut(false);
    checkAuth();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        setError(signInError.message);
        setLoading(false);
        return;
      }

      if (data.user) {
        // Get solution slug from user metadata or URL param
        const userSolutionSlug = data.user.user_metadata?.solution_slug || solutionSlug;
        if (userSolutionSlug) {
          router.push(`/s/${userSolutionSlug}`);
        } else {
          setError('No solution associated with this account. Please contact support.');
          setLoading(false);
        }
      }
    } catch (err) {
      console.error('Login error:', err);
      setError('An unexpected error occurred. Please try again.');
      setLoading(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4">
        {loadingTimedOut ? (
          <div className="text-center space-y-4">
            <div className="text-gray-600">Taking longer than expected...</div>
            <p className="text-sm text-gray-500">
              This might be due to a slow connection. Please try again.
            </p>
            <Button onClick={handleRetry} variant="outline">
              Retry
            </Button>
          </div>
        ) : (
          <div className="text-center space-y-2">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mx-auto"></div>
            <div className="text-gray-500">Loading...</div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Interview Login</CardTitle>
          <CardDescription>
            Enter your credentials to continue your interview
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                required
                disabled={loading}
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                Password
              </label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                disabled={loading}
              />
            </div>
            {error && (
              <div className="text-sm text-red-600 bg-red-50 p-3 rounded-md">
                {error}
              </div>
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-gray-500">
            Don&apos;t have credentials? Contact the agency that sent you the interview link.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

// Loading fallback for Suspense
function LoginLoading() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
      <div className="text-center space-y-2">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mx-auto"></div>
        <div className="text-gray-500">Loading...</div>
      </div>
    </div>
  );
}

// Default export with Suspense boundary
export default function ClientLoginPage() {
  return (
    <Suspense fallback={<LoginLoading />}>
      <ClientLoginContent />
    </Suspense>
  );
}
