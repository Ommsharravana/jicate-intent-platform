// Admin API - Individual Builder Operations
import { NextResponse } from 'next/server';
import { getAdminAuth } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase';
import { type PlatformRole, SUPER_ADMIN_EMAIL } from '@/types/database';

// UUID validation regex
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUUID(id: string): boolean {
  return UUID_REGEX.test(id);
}

// GET /api/admin/builders/[id] - Get single builder with assigned solutions (Super Admin / JICATE Admin)
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminAuth(request);
    if (!session || (session.role !== 'superadmin' && session.role !== 'jicate_admin')) {
      return NextResponse.json({ error: 'Super Admin or JICATE Admin access required' }, { status: 403 });
    }

    const { id } = await params;

    if (!isValidUUID(id)) {
      return NextResponse.json({ error: 'Invalid user ID format' }, { status: 400 });
    }

    const supabase = createServerClient();

    // Get user
    const { data: userData, error: userError } = await supabase.auth.admin.getUserById(id);
    if (userError || !userData.user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Get assigned solutions (both legacy column and junction table)
    const { data: junctionAssignments } = await supabase
      .from('solution_builder_assignments')
      .select('solution_id')
      .eq('builder_user_id', id);

    const junctionIds = (junctionAssignments || []).map(a => a.solution_id);

    // Query both legacy and junction table assignments
    let solutionQuery = supabase
      .from('intent_solutions')
      .select('id, name, slug, status');

    if (junctionIds.length > 0) {
      solutionQuery = solutionQuery.or(`builder_user_id.eq.${id},id.in.(${junctionIds.join(',')})`);
    } else {
      solutionQuery = solutionQuery.eq('builder_user_id', id);
    }

    const { data: solutions } = await solutionQuery;

    return NextResponse.json({
      success: true,
      builder: {
        id: userData.user.id,
        email: userData.user.email,
        role: (userData.user.user_metadata?.role as PlatformRole) || 'builder',
        created_at: userData.user.created_at,
        last_sign_in_at: userData.user.last_sign_in_at,
      },
      assigned_solutions: solutions || [],
    });
  } catch (error) {
    console.error('Failed to fetch builder:', error);
    return NextResponse.json({ error: 'Failed to fetch builder' }, { status: 500 });
  }
}

// PATCH /api/admin/builders/[id] - Update builder role (Super Admin / JICATE Admin)
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminAuth(request);
    if (!session || (session.role !== 'superadmin' && session.role !== 'jicate_admin')) {
      return NextResponse.json({ error: 'Super Admin or JICATE Admin access required' }, { status: 403 });
    }

    const { id } = await params;

    if (!isValidUUID(id)) {
      return NextResponse.json({ error: 'Invalid user ID format' }, { status: 400 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { role } = body as { role: PlatformRole };

    // Only allow changing to jicate_admin, admin, or builder (not superadmin - that's email-based)
    if (!role || !['jicate_admin', 'admin', 'builder'].includes(role)) {
      return NextResponse.json({ error: 'Invalid role. Must be "jicate_admin" (JICATE Admin), "admin" (Admin), or "builder" (Assigned Only)' }, { status: 400 });
    }

    // Prevent self-demotion
    if (id === session.user.id) {
      return NextResponse.json({ error: 'Cannot change your own role' }, { status: 400 });
    }

    const supabase = createServerClient();

    // Prevent modifying a superadmin (only superadmin email-based promotion controls this)
    const { data: targetUser, error: targetError } = await supabase.auth.admin.getUserById(id);
    if (targetError || !targetUser.user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    if (targetUser.user.email?.toLowerCase() === SUPER_ADMIN_EMAIL) {
      return NextResponse.json({ error: 'Cannot modify Super Admin role' }, { status: 403 });
    }

    // Only Super Admin can modify JICATE Admin users
    const targetRole = targetUser.user.user_metadata?.role as string | undefined;
    if (targetRole === 'jicate_admin' && session.role !== 'superadmin') {
      return NextResponse.json({ error: 'Only Super Admin can modify JICATE Admin users' }, { status: 403 });
    }

    // Only Super Admin can promote to JICATE Admin
    if (role === 'jicate_admin' && session.role !== 'superadmin') {
      return NextResponse.json({ error: 'Only Super Admin can assign the JICATE Admin role' }, { status: 403 });
    }

    const { data, error } = await supabase.auth.admin.updateUserById(id, {
      user_metadata: { role },
    });

    if (error) {
      console.error('Failed to update user:', error);
      return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      builder: {
        id: data.user.id,
        email: data.user.email,
        role,
      },
    });
  } catch (error) {
    console.error('Failed to update builder:', error);
    return NextResponse.json({ error: 'Failed to update builder' }, { status: 500 });
  }
}

// DELETE /api/admin/builders/[id] - Delete builder (Super Admin / JICATE Admin)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminAuth(request);
    if (!session || (session.role !== 'superadmin' && session.role !== 'jicate_admin')) {
      return NextResponse.json({ error: 'Super Admin or JICATE Admin access required' }, { status: 403 });
    }

    const { id } = await params;

    if (!isValidUUID(id)) {
      return NextResponse.json({ error: 'Invalid user ID format' }, { status: 400 });
    }

    // Prevent self-deletion
    if (id === session.user.id) {
      return NextResponse.json({ error: 'Cannot delete yourself' }, { status: 400 });
    }

    const supabase = createServerClient();

    // Prevent deleting the superadmin
    const { data: targetUser, error: targetError } = await supabase.auth.admin.getUserById(id);
    if (targetError || !targetUser.user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    if (targetUser.user.email?.toLowerCase() === SUPER_ADMIN_EMAIL) {
      return NextResponse.json({ error: 'Cannot delete Super Admin' }, { status: 403 });
    }

    // Only Super Admin can delete JICATE Admin users
    const targetRole = targetUser.user.user_metadata?.role as string | undefined;
    if (targetRole === 'jicate_admin' && session.role !== 'superadmin') {
      return NextResponse.json({ error: 'Only Super Admin can delete JICATE Admin users' }, { status: 403 });
    }

    // First, remove from junction table (many-to-many assignments)
    const { error: junctionError } = await supabase
      .from('solution_builder_assignments')
      .delete()
      .eq('builder_user_id', id);

    if (junctionError) {
      console.error('Failed to remove from junction table:', junctionError);
      // Continue anyway - user deletion is more important
    }

    // Also clean legacy builder_user_id column
    const { error: unassignError } = await supabase
      .from('intent_solutions')
      .update({ builder_user_id: null })
      .eq('builder_user_id', id);

    if (unassignError) {
      console.error('Failed to unassign solutions:', unassignError);
      // Continue anyway - user deletion is more important
    }

    // Delete user
    const { error } = await supabase.auth.admin.deleteUser(id);

    if (error) {
      console.error('Failed to delete user:', error);
      return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'User deleted successfully',
    });
  } catch (error) {
    console.error('Failed to delete builder:', error);
    return NextResponse.json({ error: 'Failed to delete builder' }, { status: 500 });
  }
}
