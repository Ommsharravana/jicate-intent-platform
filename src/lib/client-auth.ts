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
    // Try to create the user first (avoids listUsers() pagination limits)
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // Auto-confirm email for client accounts
      user_metadata: {
        role: 'client',
        project_slug: projectSlug,
      },
    });

    if (data?.user) {
      return { userId: data.user.id, password };
    }

    // If user already exists, find and update their password
    if (error && error.message?.includes('already been registered')) {
      // Fetch users filtered by email to find the existing one
      const { data: listData } = await adminClient.auth.admin.listUsers({
        perPage: 1,
        page: 1,
      });

      // listUsers doesn't support email filter, so search through pages
      let existingUser = listData?.users?.find(u => u.email === email);

      if (!existingUser) {
        // Search additional pages if needed
        let page = 2;
        while (!existingUser && page <= 20) {
          const { data: pageData } = await adminClient.auth.admin.listUsers({
            perPage: 50,
            page,
          });
          if (!pageData?.users?.length) break;
          existingUser = pageData.users.find(u => u.email === email);
          page++;
        }
      }

      if (existingUser) {
        const { error: updateError } = await adminClient.auth.admin.updateUserById(
          existingUser.id,
          {
            password,
            user_metadata: {
              role: 'client',
              project_slug: projectSlug,
            },
          }
        );

        if (updateError) {
          console.error('Failed to update client password:', updateError);
          return null;
        }

        return { userId: existingUser.id, password };
      }
    }

    console.error('Failed to create client user:', error);
    return null;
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
