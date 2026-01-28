// Client authentication helpers
import { createClient } from '@supabase/supabase-js';

// Generate a secure random password
export function generatePassword(length: number = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let password = '';
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  for (let i = 0; i < length; i++) {
    password += chars[array[i] % chars.length];
  }
  return password;
}

// Create a Supabase Admin client for user management
function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing Supabase environment variables for admin client');
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// Create a client user account for interview access
export async function createClientUser(
  email: string,
  projectSlug: string
): Promise<{ userId: string; password: string } | null> {
  const adminClient = getAdminClient();
  const password = generatePassword();

  try {
    // Check if user already exists
    const { data: existingUsers } = await adminClient.auth.admin.listUsers();
    const existingUser = existingUsers?.users?.find(u => u.email === email);

    if (existingUser) {
      // User exists - update their password and return
      const { error: updateError } = await adminClient.auth.admin.updateUserById(
        existingUser.id,
        { password }
      );

      if (updateError) {
        console.error('Failed to update client password:', updateError);
        return null;
      }

      return { userId: existingUser.id, password };
    }

    // Create new user
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // Auto-confirm email for client accounts
      user_metadata: {
        role: 'client',
        project_slug: projectSlug,
      },
    });

    if (error || !data.user) {
      console.error('Failed to create client user:', error);
      return null;
    }

    return { userId: data.user.id, password };
  } catch (error) {
    console.error('Error creating client user:', error);
    return null;
  }
}

// Delete a client user account
export async function deleteClientUser(userId: string): Promise<boolean> {
  const adminClient = getAdminClient();

  try {
    const { error } = await adminClient.auth.admin.deleteUser(userId);
    return !error;
  } catch {
    return false;
  }
}
