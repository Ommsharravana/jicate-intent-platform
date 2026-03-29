// Admin API - List and Create Solutions
import { NextResponse } from 'next/server';
import { getAllSolutions, getSolutionsForUser, createSolution, getAllAgencies, getAllPlatformUsers, getSolutionBySlug, getNotificationCountsBySolution } from '@/lib/db';
import { createClientUser, deleteClientUser } from '@/lib/client-auth';
import { getAdminAuth } from '@/lib/auth';
import { notify } from '@/lib/notifications';

// GET /api/admin/solutions - List solutions (filtered by role)
export async function GET(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { user, role } = session;

    // Get solutions based on role:
    // - superadmin/jicate_admin: See all solutions
    // - admin (Admin): See only assigned solutions
    // - builder (Assigned Only): See only assigned solutions
    const solutions = (role === 'superadmin' || role === 'jicate_admin')
      ? await getAllSolutions()
      : await getSolutionsForUser(user.id, role);

    const agencies = await getAllAgencies();

    // Super Admin and JICATE Admin can see platform users (for builder assignment)
    const platformUsers = (role === 'superadmin' || role === 'jicate_admin') ? await getAllPlatformUsers() : [];

    // Get notification counts for all solutions
    const solutionIds = solutions.map((s: { id: string }) => s.id);
    const notificationCounts = await getNotificationCountsBySolution(solutionIds);

    return NextResponse.json({
      success: true,
      solutions,
      agencies,
      platformUsers,
      role,
      count: solutions.length,
      notificationCounts,
    });
  } catch (error) {
    console.error('Failed to fetch solutions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch solutions' },
      { status: 500 }
    );
  }
}

// POST /api/admin/solutions - Create new solution (Super Admin / JICATE Admin)
export async function POST(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.role !== 'superadmin' && session.role !== 'jicate_admin') {
      return NextResponse.json({ error: 'Super Admin or JICATE Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const { name, slug, client_name, client_email, client_phone, client_website, client_company_context, agency_id, template, institution_config, force_agentic } = body;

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

    // Validate institution_config if provided (optional for edu-erp — client provides details in brief)
    if (institution_config && typeof institution_config === 'object' && !Array.isArray(institution_config)) {
      // Validate field types and lengths to prevent DoS attacks
      const stringFields: Array<keyof typeof institution_config> = [
        'institutionName', 'location', 'institutionType', 'institutionSize',
        'existingSystems', 'techPreferences', 'languageRequirements', 'qualityConstraints'
      ];

      for (const field of stringFields) {
        const value = institution_config[field];
        if (value !== undefined && value !== null) {
          if (typeof value !== 'string') {
            return NextResponse.json(
              { error: `institution_config.${String(field)} must be a string` },
              { status: 400 }
            );
          }
          if (value.length > 2000) {
            return NextResponse.json(
              { error: `institution_config.${String(field)} exceeds maximum length of 2000 characters` },
              { status: 400 }
            );
          }
        }
      }

      // Validate roleHierarchy array
      if (institution_config.roleHierarchy !== undefined && institution_config.roleHierarchy !== null) {
        if (!Array.isArray(institution_config.roleHierarchy)) {
          return NextResponse.json(
            { error: 'institution_config.roleHierarchy must be an array' },
            { status: 400 }
          );
        }
        if (institution_config.roleHierarchy.length > 50) {
          return NextResponse.json(
            { error: 'institution_config.roleHierarchy exceeds maximum of 50 items' },
            { status: 400 }
          );
        }
        for (const role of institution_config.roleHierarchy) {
          if (typeof role !== 'string') {
            return NextResponse.json(
              { error: 'institution_config.roleHierarchy items must be strings' },
              { status: 400 }
            );
          }
          if (role.length > 200) {
            return NextResponse.json(
              { error: 'institution_config.roleHierarchy items exceed maximum length of 200 characters' },
              { status: 400 }
            );
          }
        }
      }

      // Validate terminology object
      if (institution_config.terminology !== undefined && institution_config.terminology !== null) {
        if (typeof institution_config.terminology !== 'object' || Array.isArray(institution_config.terminology)) {
          return NextResponse.json(
            { error: 'institution_config.terminology must be an object' },
            { status: 400 }
          );
        }
        const termCount = Object.keys(institution_config.terminology).length;
        if (termCount > 50) {
          return NextResponse.json(
            { error: 'institution_config.terminology exceeds maximum of 50 entries' },
            { status: 400 }
          );
        }
        for (const [key, value] of Object.entries(institution_config.terminology)) {
          if (typeof key !== 'string' || typeof value !== 'string') {
            return NextResponse.json(
              { error: 'institution_config.terminology keys and values must be strings' },
              { status: 400 }
            );
          }
          if (key.length > 100 || (value as string).length > 200) {
            return NextResponse.json(
              { error: 'institution_config.terminology keys/values exceed maximum length' },
              { status: 400 }
            );
          }
        }
      }

      // Defense in depth: Block common prompt injection patterns
      const allStringValues = [
        institution_config.institutionName,
        institution_config.location,
        institution_config.institutionType,
        institution_config.institutionSize,
        institution_config.existingSystems,
        institution_config.techPreferences,
        institution_config.languageRequirements,
        institution_config.qualityConstraints,
        ...(institution_config.roleHierarchy || []),
        ...Object.keys(institution_config.terminology || {}),
        ...Object.values(institution_config.terminology || {}),
      ].filter((v): v is string => typeof v === 'string');

      const suspiciousPatterns = [
        /ignore\s+(all\s+)?(previous|prior)\s+instructions?/i,
        /disregard\s+(all\s+)?(previous|prior)\s+(instructions?|rules?)/i,
        /new\s+instructions?:/i,
        /system\s+(message|prompt|instruction):/i,
        /\[INST\]/i,
        /\[\/INST\]/i,
        /<\|im_start\|>/i,
        /<\|im_end\|>/i,
      ];

      for (const value of allStringValues) {
        for (const pattern of suspiciousPatterns) {
          if (pattern.test(value)) {
            return NextResponse.json(
              { error: 'Institution configuration contains suspicious content that may interfere with AI processing. Please remove any instruction-like phrases.' },
              { status: 400 }
            );
          }
        }
      }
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
      client_phone,
      client_website: client_website || null,
      client_company_context: client_company_context || null,
      agency_id,
      client_user_id: clientAccount.userId,
      template: template || 'generic',
      institution_config: template?.startsWith('edu-erp-') ? institution_config : null,
      force_agentic: force_agentic ?? false,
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

    // Send welcome notifications (fire-and-forget)
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://intent-interview-platform.vercel.app';
    notify('solution_created', {
      solutionId: solution.id,
      solutionName: name,
      clientName: client_name,
      clientEmail: client_email,
      clientPhone: client_phone,
      loginUrl: `${baseUrl}/interview/login?solution=${slug}`,
      credentials: { email: client_email, password: clientAccount.password },
    });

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
