// Admin API - List and Create Solutions
import { NextResponse } from 'next/server';
import { getAllSolutions, getSolutionsForUser, createSolution, getAllAgencies, getAllPlatformUsers, getSolutionBySlug } from '@/lib/db';
import { createClientUser, deleteClientUser } from '@/lib/client-auth';
import { getServerSession } from '@/lib/auth';

// GET /api/admin/solutions - List solutions (filtered by role)
export async function GET() {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { user, role } = session;

    // Get solutions based on role:
    // - superadmin: See all solutions
    // - admin (Full Access): See only assigned solutions
    // - builder (Assigned Only): See only assigned solutions
    const solutions = role === 'superadmin'
      ? await getAllSolutions()
      : await getSolutionsForUser(user.id, role);

    const agencies = await getAllAgencies();

    // Only Super Admin can see platform users (for builder assignment)
    const platformUsers = role === 'superadmin' ? await getAllPlatformUsers() : [];

    return NextResponse.json({
      success: true,
      solutions,
      agencies,
      platformUsers,
      role,
      count: solutions.length,
    });
  } catch (error) {
    console.error('Failed to fetch solutions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch solutions' },
      { status: 500 }
    );
  }
}

// POST /api/admin/solutions - Create new solution (Super Admin only)
export async function POST(request: Request) {
  try {
    // Only Super Admin can create solutions
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.role !== 'superadmin') {
      return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const { name, slug, client_name, client_email, agency_id, template, institution_config } = body;

    if (!name || !slug || !agency_id) {
      return NextResponse.json(
        { error: 'name, slug, and agency_id are required' },
        { status: 400 }
      );
    }

    // Validate template if provided
    const validTemplates = [
      'generic',
      // MyJKKN Platform
      'myjkkn-module', 'myjkkn-module-ai-assisted', 'myjkkn-module-agentic',
      'myjkkn-standalone', 'myjkkn-standalone-ai-assisted', 'myjkkn-standalone-agentic',
      'myjkkn-child-app', 'myjkkn-child-app-ai-assisted', 'myjkkn-child-app-agentic',
      // Edu-ERP (Any Educational Institution)
      'edu-erp-module', 'edu-erp-module-ai-assisted', 'edu-erp-module-agentic',
      'edu-erp-standalone', 'edu-erp-standalone-ai-assisted', 'edu-erp-standalone-agentic',
      'edu-erp-child-app', 'edu-erp-child-app-ai-assisted', 'edu-erp-child-app-agentic',
      // JICATE Services
      'service-software', 'service-training', 'service-content',
    ];
    if (template && !validTemplates.includes(template)) {
      return NextResponse.json(
        { error: `Invalid template. Must be one of: ${validTemplates.join(', ')}` },
        { status: 400 }
      );
    }

    // Client email is required for creating client access
    if (!client_email) {
      return NextResponse.json(
        { error: 'Client email is required for interview access' },
        { status: 400 }
      );
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(client_email)) {
      return NextResponse.json(
        { error: 'Invalid email format' },
        { status: 400 }
      );
    }

    // Validate slug format
    const slugRegex = /^[a-z0-9-]+$/;
    if (!slugRegex.test(slug)) {
      return NextResponse.json(
        { error: 'Slug must contain only lowercase letters, numbers, and hyphens' },
        { status: 400 }
      );
    }

    // Check if slug already exists BEFORE creating client account
    const existingSolution = await getSolutionBySlug(slug);
    if (existingSolution) {
      return NextResponse.json(
        { error: `Slug "${slug}" already exists. Please choose a different URL slug.` },
        { status: 400 }
      );
    }

    // Create client user account for interview access
    const clientAccount = await createClientUser(client_email, slug);
    if (!clientAccount) {
      return NextResponse.json(
        { error: 'Failed to create client account. Please try again.' },
        { status: 500 }
      );
    }

    const result = await createSolution({
      name,
      slug,
      client_name,
      client_email,
      agency_id,
      client_user_id: clientAccount.userId,
      template: template || 'generic',
      institution_config: template?.startsWith('edu-erp-') ? institution_config : null,
    });

    if ('error' in result) {
      // Clean up orphaned auth user since solution creation failed
      await deleteClientUser(clientAccount.userId);
      return NextResponse.json(
        { error: `Failed to create solution: ${result.error}` },
        { status: 500 }
      );
    }

    const solution = result.solution;

    // Return solution with client credentials (one-time display)
    return NextResponse.json({
      success: true,
      solution,
      clientCredentials: {
        email: client_email,
        password: clientAccount.password,
        loginUrl: `/interview/login?solution=${slug}`,
      },
    });
  } catch (error) {
    console.error('Failed to create solution:', error);
    return NextResponse.json(
      { error: 'Failed to create solution' },
      { status: 500 }
    );
  }
}
