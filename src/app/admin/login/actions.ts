'use server';

import { signIn, type AuthResult, type ServerSession } from '@/lib/auth';

/**
 * Server Action for handling login form submission.
 * This runs on the server and properly sets authentication cookies.
 */
export async function loginAction(
  email: string,
  password: string
): Promise<AuthResult<ServerSession>> {
  return signIn(email, password);
}
