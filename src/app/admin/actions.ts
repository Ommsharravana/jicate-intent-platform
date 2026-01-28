'use server';

import { signOut, type AuthResult } from '@/lib/auth';

/**
 * Server Action for signing out the current user.
 */
export async function signOutAction(): Promise<AuthResult> {
  return signOut();
}
