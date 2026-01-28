import { createClient } from '@supabase/supabase-js';

// Validate and extract environment variables
function getEnvVar(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

// Validated environment variables (throws at module load if missing)
const SUPABASE_URL = getEnvVar('NEXT_PUBLIC_SUPABASE_URL');
const SUPABASE_ANON_KEY = getEnvVar('NEXT_PUBLIC_SUPABASE_ANON_KEY');

// Client-side Supabase client
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Server-side Supabase client with service role (for API routes)
export function createServerClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    // Fall back to anon key if service role not available
    return supabase;
  }
  return createClient(SUPABASE_URL, serviceRoleKey);
}
