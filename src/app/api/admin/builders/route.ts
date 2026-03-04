// Admin API - Builder Management (CRUD)
import { NextResponse } from 'next/server';
import { getAdminAuth } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase';
import type { PlatformRole } from '@/types/database';

// GET /api/admin/builders - List all platform users (Super Admin / JICATE Admin)
export async function GET(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session || (session.role !== 'superadmin' && session.role !== 'jicate_admin')) {
      return NextResponse.json({ error: 'Super Admin or JICATE Admin access required' }, { status: 403 });
    }

    const supabase = createServerClient();

    // Get all users via admin API
    const { data: authData, error: authError } = await supabase.auth.admin.listUsers();
    if (authError) {
      console.error('Failed to list users:', authError);
      return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
    }

    // Get solution assignments count per builder from junction table
    const { data: assignments } = await supabase
      .from('solution_builder_assignments')
      .select('builder_user_id');

    const assignmentCounts: Record<string, number> = {};
    assignments?.forEach(a => {
      if (a.builder_user_id) {
        assignmentCounts[a.builder_user_id] = (assignmentCounts[a.builder_user_id] || 0) + 1;
      }
    });

    // Also get client_user_ids from solutions to filter out interview client accounts
    // (covers both metadata-tagged and legacy accounts)
    const { data: clientLinks } = await supabase
      .from('intent_solutions')
      .select('client_user_id')
      .not('client_user_id', 'is', null);

    const clientUserIds = new Set(
      (clientLinks || []).map(s => s.client_user_id).filter(Boolean)
    );

    // Filter out client accounts — check both metadata role and solution linkage
    const platformUsers = authData.users.filter(user =>
      user.user_metadata?.role !== 'client' && !clientUserIds.has(user.id)
    );

    const builders = platformUsers.map(user => ({
      id: user.id,
      email: user.email || 'No email',
      role: (user.user_metadata?.role as PlatformRole) || 'builder',
      created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at,
      assigned_solutions: assignmentCounts[user.id] || 0,
    }));

    return NextResponse.json({
      success: true,
      builders,
      count: builders.length,
    });
  } catch (error) {
    console.error('Failed to fetch builders:', error);
    return NextResponse.json({ error: 'Failed to fetch builders' }, { status: 500 });
  }
}

// POST /api/admin/builders - Create new builder (Super Admin / JICATE Admin)
export async function POST(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session || (session.role !== 'superadmin' && session.role !== 'jicate_admin')) {
      return NextResponse.json({ error: 'Super Admin or JICATE Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const { email, password, role = 'builder' } = body as {
      email: string;
      password?: string;
      role?: PlatformRole;
    };

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Validate role - cannot create superadmin users (that's email-based)
    const allowedRoles: PlatformRole[] = ['jicate_admin', 'admin', 'builder'];
    if (!allowedRoles.includes(role)) {
      return NextResponse.json({ error: 'Invalid role. Must be "jicate_admin", "admin", or "builder"' }, { status: 400 });
    }

    // Only Super Admin can create JICATE Admin users
    if (role === 'jicate_admin' && session.role !== 'superadmin') {
      return NextResponse.json({ error: 'Only Super Admin can create JICATE Admin users' }, { status: 403 });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    // Generate password if not provided
    const userPassword = password || generateSecurePassword();

    const supabase = createServerClient();

    // Create user via admin API
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password: userPassword,
      email_confirm: true, // Auto-confirm email
      user_metadata: { role },
    });

    if (error) {
      console.error('Failed to create user:', error);
      if (error.message.includes('already been registered')) {
        return NextResponse.json({ error: 'User with this email already exists' }, { status: 400 });
      }
      return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      builder: {
        id: data.user.id,
        email: data.user.email,
        role,
      },
      // Only return password once for admin to share with builder
      credentials: {
        email,
        password: userPassword,
      },
    });
  } catch (error) {
    console.error('Failed to create builder:', error);
    return NextResponse.json({ error: 'Failed to create builder' }, { status: 500 });
  }
}

function generateSecurePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';
  const randomValues = new Uint32Array(12);
  crypto.getRandomValues(randomValues);
  let password = '';
  for (let i = 0; i < 12; i++) {
    password += chars.charAt(randomValues[i] % chars.length);
  }
  return password;
}
