// Admin API - List and Create Solutions
import { NextResponse } from 'next/server';
import { getAllSolutions, createSolution, getAllAgencies } from '@/lib/db';
import { createClientUser, deleteClientUser } from '@/lib/client-auth';

// GET /api/admin/solutions - List all solutions
export async function GET() {
  try {
    const solutions = await getAllSolutions();
    const agencies = await getAllAgencies();

    return NextResponse.json({
      success: true,
      solutions,
      agencies,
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

// POST /api/admin/solutions - Create new solution
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, slug, client_name, client_email, agency_id, template } = body;

    if (!name || !slug || !agency_id) {
      return NextResponse.json(
        { error: 'name, slug, and agency_id are required' },
        { status: 400 }
      );
    }

    // Validate template if provided
    const validTemplates = ['generic', 'myjkkn-module', 'myjkkn-standalone', 'myjkkn-child-app'];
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

    // Create client user account for interview access
    const clientAccount = await createClientUser(client_email, slug);
    if (!clientAccount) {
      return NextResponse.json(
        { error: 'Failed to create client account. Please try again.' },
        { status: 500 }
      );
    }

    const solution = await createSolution({
      name,
      slug,
      client_name,
      client_email,
      agency_id,
      client_user_id: clientAccount.userId,
      template: template || 'generic',
    });

    if (!solution) {
      // Clean up orphaned auth user since solution creation failed
      await deleteClientUser(clientAccount.userId);
      return NextResponse.json(
        { error: 'Failed to create solution. Slug may already exist.' },
        { status: 400 }
      );
    }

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
