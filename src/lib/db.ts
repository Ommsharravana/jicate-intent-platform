// Database service layer using Supabase

import { createServerClient } from './supabase';
import { calculateApiCost } from './ai-costs';
import type { Solution, Session, Capability, Question, PRD, QuestionOption, Agency, SolutionTemplate, BuildReport, PlatformRole, InstitutionConfig, NotificationLog, NotificationCounts, BuildJob, BuildJobStatus, ComplianceReport, ComplianceItem, ClientReview, ClientReviewItem, InterviewLearning, WorkerHeartbeat } from '@/types/database';

// Create client per-request to ensure fresh connection in serverless environment
function getSupabase() {
  return createServerClient();
}

// Validate institution_config JSONB data at runtime
function validateInstitutionConfig(data: unknown): InstitutionConfig | null {
  if (!data || typeof data !== 'object') return null;

  const config = data as Record<string, unknown>;

  // Check required fields
  if (
    typeof config.institutionName !== 'string' ||
    typeof config.location !== 'string' ||
    typeof config.institutionType !== 'string' ||
    typeof config.institutionSize !== 'string' ||
    typeof config.existingSystems !== 'string' ||
    !Array.isArray(config.roleHierarchy) ||
    typeof config.terminology !== 'object' ||
    typeof config.techPreferences !== 'string' ||
    typeof config.languageRequirements !== 'string' ||
    typeof config.qualityConstraints !== 'string'
  ) {
    console.warn('Invalid institution_config shape:', config);
    return null;
  }

  return config as unknown as InstitutionConfig;
}

// Sanitize user input to prevent XSS
// Strips HTML tags instead of encoding them to avoid double-encoding in React (which auto-escapes)
function sanitizeText(text: string): string {
  return text
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .trim();
}

// Territory-based question templates
const territoryQuestions: Record<string, (capName: string) => { question: string; options: QuestionOption[] }[]> = {
  true_goal: (cap) => [{
    question: `What specific problem does "${cap}" solve?`,
    options: [
      { label: 'Time savings', description: 'Reduces time spent on manual tasks' },
      { label: 'Cost reduction', description: 'Saves money compared to current approach' },
      { label: 'Error prevention', description: 'Reduces mistakes and rework' },
      { label: 'Something else...', description: 'Let me explain' },
    ],
  }],
  who_when: (cap) => [{
    question: `Who will use "${cap}" most often?`,
    options: [
      { label: 'End users', description: 'Regular customers or beneficiaries' },
      { label: 'Staff members', description: 'Employees or team members' },
      { label: 'Administrators', description: 'People who manage the system' },
      { label: 'Something else...', description: 'Let me explain' },
    ],
  }],
  happy_path: (cap) => [{
    question: `What's the first thing someone does when using "${cap}"?`,
    options: [
      { label: 'Click a button', description: 'Start with a clear action' },
      { label: 'Fill out a form', description: 'Enter information first' },
      { label: 'Select from options', description: 'Choose from existing items' },
      { label: 'Something else...', description: 'Let me explain' },
    ],
  }],
  sad_path: (cap) => [{
    question: `What should happen if "${cap}" fails or can't complete?`,
    options: [
      { label: 'Show error message', description: 'Tell them what went wrong' },
      { label: 'Save progress', description: "Don't lose their work" },
      { label: 'Suggest alternatives', description: 'Help them find another way' },
      { label: 'Something else...', description: 'Let me explain' },
    ],
  }],
  who_can_do_what: (cap) => [{
    question: `Who should be allowed to use "${cap}"?`,
    options: [
      { label: 'Anyone', description: 'No restrictions needed' },
      { label: 'Logged in users only', description: 'Must have an account' },
      { label: 'Specific roles only', description: 'Only certain user types' },
      { label: 'Something else...', description: 'Let me explain' },
    ],
  }],
};

// =====================================================
// SOLUTION FUNCTIONS
// =====================================================

export async function getSolutionBySlug(slug: string): Promise<Solution | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_solutions')
    .select(`
      *,
      agency:intent_agencies(*)
    `)
    .eq('slug', slug)
    .single();

  if (error || !data) return null;

  return {
    id: data.id,
    agency_id: data.agency_id,
    name: data.name,
    slug: data.slug,
    client_name: data.client_name,
    client_email: data.client_email,
    client_phone: data.client_phone || null,
    client_user_id: data.client_user_id || null,
    template: data.template || 'generic',
    status: data.status,
    build_report: data.build_report || null,
    validation_report: data.validation_report || null,
    spec_amendments: data.spec_amendments || null,
    validation_state: data.validation_state || null,
    deep_dive_questions: data.deep_dive_questions || null,
    builder_user_id: data.builder_user_id || null,
    institution_config: validateInstitutionConfig(data.institution_config),
    force_agentic: data.force_agentic ?? false,
    repository_url: data.repository_url || null,
    client_website: data.client_website || null,
    client_company_context: data.client_company_context || null,
    build_analysis: data.build_analysis || null,
    pricing_estimate: data.pricing_estimate || null,
    created_at: data.created_at,
    agency: data.agency,
    // Service-specific fields
    service_type: data.service_type || 'software',
    estimated_questions_min: data.estimated_questions_min || 60,
    estimated_questions_max: data.estimated_questions_max || 100,
  };
}

// =====================================================
// SESSION FUNCTIONS
// =====================================================

export async function getSessionBySolutionId(solutionId: string): Promise<Session | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_sessions')
    .select('*')
    .eq('solution_id', solutionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) return null;
  return data as Session;
}

// Get session by solution and user - for returning users
export async function getSessionBySolutionAndUser(solutionId: string, userId: string): Promise<Session | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_sessions')
    .select('*')
    .eq('solution_id', solutionId)
    .eq('visitor_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) return null;
  return data as Session;
}

export async function getOrCreateSession(solutionId: string, userId?: string, round: number = 1): Promise<Session & { session_token: string }> {
  const supabase = getSupabase();

  // If user ID provided, look for their existing session first (for returning users)
  if (userId) {
    const { data: userSession, error: userSessionError } = await supabase
      .from('intent_sessions')
      .select('*')
      .eq('solution_id', solutionId)
      .eq('visitor_id', userId)
      .eq('interview_round', round)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (!userSessionError && userSession) {
      // Backfill session_token for legacy sessions created before the migration
      if (!userSession.session_token) {
        const backfilledToken = crypto.randomUUID();
        await updateSession(userSession.id, { session_token: backfilledToken } as Partial<Session>);
        return { ...userSession, session_token: backfilledToken } as Session & { session_token: string };
      }
      return userSession as Session & { session_token: string };
    }
  }

  // Fallback to any existing session for the solution and round (legacy behavior)
  const { data: existing, error: existingError } = await supabase
    .from('intent_sessions')
    .select('*')
    .eq('solution_id', solutionId)
    .eq('interview_round', round)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (!existingError && existing) {
    // Backfill session_token for legacy sessions created before the migration
    if (!existing.session_token) {
      const backfilledToken = crypto.randomUUID();
      await updateSession(existing.id, { session_token: backfilledToken } as Partial<Session>);
      return { ...existing, session_token: backfilledToken } as Session & { session_token: string };
    }
    return existing as Session & { session_token: string };
  }

  const sessionToken = crypto.randomUUID();
  const resolvedUserId = userId || `visitor-${Date.now()}`;

  const { data: newSession, error: insertError } = await supabase
    .from('intent_sessions')
    .insert({
      solution_id: solutionId,
      visitor_id: resolvedUserId,
      status: 'not_started',
      session_token: sessionToken,
      interview_round: round,
    })
    .select()
    .single();

  // Handle unique constraint violation — another request created the session concurrently
  if (insertError?.code === '23505') {
    const { data: existingSession } = await supabase
      .from('intent_sessions')
      .select('*')
      .eq('solution_id', solutionId)
      .eq('visitor_id', resolvedUserId)
      .eq('interview_round', round)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (existingSession) {
      return { ...existingSession, session_token: existingSession.session_token } as Session & { session_token: string };
    }
  }

  if (insertError) throw new Error(`Failed to create session: ${insertError.message}`);
  return newSession as Session & { session_token: string };
}

// Validate session token for authenticated requests
export async function validateSessionToken(sessionId: string, token: string): Promise<Session | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_sessions')
    .select('*')
    .eq('id', sessionId)
    .eq('session_token', token)
    .single();

  if (error || !data) return null;
  return data as Session;
}

// Get session by solution ID with token validation
export async function getSessionBySolutionIdWithToken(solutionId: string, token: string): Promise<Session | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_sessions')
    .select('*')
    .eq('solution_id', solutionId)
    .eq('session_token', token)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) return null;
  return data as Session;
}

export async function updateSession(sessionId: string, updates: Partial<Session>): Promise<Session | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_sessions')
    .update({ ...updates, last_active_at: new Date().toISOString() })
    .eq('id', sessionId)
    .select()
    .single();

  if (error) {
    console.error('Failed to update session:', error);
    return null;
  }
  return data as Session;
}

// =====================================================
// CAPABILITY FUNCTIONS
// =====================================================

// Service-type specific question depths
const SERVICE_QUESTION_DEPTHS: Record<string, number> = {
  'service-software': 5,   // 60-100 questions (default deep interview)
  'service-training': 3,   // 20-30 questions (training programs)
  'service-content': 2,    // 10-15 questions (content orders)
  'generic': 5,            // Default
};

export async function analyzeAndCreateCapabilities(
  sessionId: string,
  brief: string,
  template?: string
): Promise<{ capabilities: Capability[]; estimatedQuestions: number }> {
  const supabase = getSupabase();

  // Determine questions per capability based on template
  const questionsPerCapability = SERVICE_QUESTION_DEPTHS[template || 'generic'] || 5;

  // Check if capabilities already exist for this session
  const existingCaps = await getCapabilities(sessionId);
  if (existingCaps.length > 0) {
    return {
      capabilities: existingCaps,
      estimatedQuestions: existingCaps.length * questionsPerCapability,
    };
  }

  // Simple capability extraction based on keywords
  const capabilityTemplates = [
    { name: 'User Registration', keywords: ['sign up', 'register', 'account', 'user'], userType: 'End User', description: 'Allow users to create accounts' },
    { name: 'Login & Authentication', keywords: ['login', 'sign in', 'auth', 'password'], userType: 'All Users', description: 'Secure access to the system' },
    { name: 'Dashboard', keywords: ['dashboard', 'overview', 'home', 'view'], userType: 'All Users', description: 'Central hub for information' },
    { name: 'Data Entry', keywords: ['add', 'create', 'enter', 'submit', 'form'], userType: 'Staff', description: 'Input new information' },
    { name: 'Search & Filter', keywords: ['search', 'find', 'filter', 'query'], userType: 'All Users', description: 'Find specific items' },
    { name: 'Reports', keywords: ['report', 'analytics', 'stats', 'export'], userType: 'Admin', description: 'Generate insights' },
    { name: 'Notifications', keywords: ['notify', 'alert', 'email', 'sms'], userType: 'All Users', description: 'Keep users informed' },
    { name: 'Payment Processing', keywords: ['pay', 'donate', 'token', 'money', 'transaction'], userType: 'Donor/Buyer', description: 'Handle financial transactions' },
    { name: 'Admin Management', keywords: ['admin', 'manage', 'settings', 'configure'], userType: 'Admin', description: 'System administration' },
  ];

  const briefLower = brief.toLowerCase();
  const detectedCapabilities: Array<{
    session_id: string;
    name: string;
    description: string;
    user_type: string;
    order_index: number;
    status: string;
    question_count: number;
    answered_count: number;
  }> = [];

  capabilityTemplates.forEach((capTemplate) => {
    if (capTemplate.keywords.some(kw => briefLower.includes(kw))) {
      detectedCapabilities.push({
        session_id: sessionId,
        name: capTemplate.name,
        description: capTemplate.description,
        user_type: capTemplate.userType,
        order_index: detectedCapabilities.length,
        status: 'pending',
        question_count: questionsPerCapability,
        answered_count: 0,
      });
    }
  });

  // Ensure at least 3 capabilities
  if (detectedCapabilities.length < 3) {
    const defaults = [
      { name: 'Core Functionality', description: 'Main feature of the application', userType: 'End User' },
      { name: 'User Management', description: 'Manage user accounts', userType: 'Admin' },
      { name: 'Settings & Configuration', description: 'Customize the system', userType: 'Admin' },
    ];
    defaults.slice(0, 3 - detectedCapabilities.length).forEach((def) => {
      detectedCapabilities.push({
        session_id: sessionId,
        name: def.name,
        description: def.description,
        user_type: def.userType,
        order_index: detectedCapabilities.length,
        status: 'pending',
        question_count: questionsPerCapability,
        answered_count: 0,
      });
    });
  }

  const { data: capabilities, error } = await supabase
    .from('intent_capabilities')
    .insert(detectedCapabilities)
    .select();

  if (error) throw new Error(`Failed to create capabilities: ${error.message}`);

  return {
    capabilities: capabilities as Capability[],
    estimatedQuestions: capabilities.length * questionsPerCapability,
  };
}

export async function getCapabilities(sessionId: string): Promise<Capability[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_capabilities')
    .select('*')
    .eq('session_id', sessionId)
    .order('order_index');

  if (error) {
    console.error('Failed to get capabilities:', error);
    return [];
  }
  return data as Capability[];
}

// =====================================================
// QUESTION FUNCTIONS
// =====================================================

function generateQuestionsForCapability(
  sessionId: string,
  capability: Capability,
  startIndex: number
): Array<{
  session_id: string;
  capability_id: string;
  territory: string;
  question_text: string;
  options: QuestionOption[];
  order_index: number;
}> {
  const generatedQuestions: Array<{
    session_id: string;
    capability_id: string;
    territory: string;
    question_text: string;
    options: QuestionOption[];
    order_index: number;
  }> = [];

  const territories = Object.keys(territoryQuestions);

  territories.forEach((territory, tIdx) => {
    const questionTemplates = territoryQuestions[territory](capability.name);
    questionTemplates.forEach((template, qIdx) => {
      generatedQuestions.push({
        session_id: sessionId,
        capability_id: capability.id,
        territory: territory,
        question_text: template.question,
        options: template.options,
        order_index: startIndex + tIdx * questionTemplates.length + qIdx,
      });
    });
  });

  return generatedQuestions;
}

export async function confirmAndGenerateQuestions(
  sessionId: string,
  confirmedCaps: Array<{ id: string; name: string; included: boolean }>
): Promise<{ capabilities: Capability[]; firstQuestion: Question | null; totalQuestions: number }> {
  const supabase = getSupabase();

  // Check if questions already exist (idempotency)
  const existingQuestions = await getQuestions(sessionId);
  if (existingQuestions.length > 0) {
    const caps = await getCapabilities(sessionId);
    return {
      capabilities: caps,
      firstQuestion: existingQuestions.find(q => !q.answered_at) || existingQuestions[0],
      totalQuestions: existingQuestions.length,
    };
  }

  // Get current capabilities
  const caps = await getCapabilities(sessionId);
  const includedCaps = caps.filter(cap =>
    confirmedCaps.find(c => c.id === cap.id && c.included)
  );

  // Delete excluded capabilities
  const excludedIds = caps
    .filter(cap => !confirmedCaps.find(c => c.id === cap.id && c.included))
    .map(c => c.id);

  if (excludedIds.length > 0) {
    const { error: deleteError } = await supabase
      .from('intent_capabilities')
      .delete()
      .in('id', excludedIds);

    if (deleteError) {
      console.error('Failed to delete excluded capabilities:', deleteError);
    }
  }

  // Generate questions for each capability
  const allQuestions: Array<{
    session_id: string;
    capability_id: string;
    territory: string;
    question_text: string;
    options: QuestionOption[];
    order_index: number;
  }> = [];
  let questionIndex = 0;

  for (const cap of includedCaps) {
    const capQuestions = generateQuestionsForCapability(sessionId, cap, questionIndex);
    allQuestions.push(...capQuestions);
    questionIndex += capQuestions.length;

    // Update capability question count
    await supabase
      .from('intent_capabilities')
      .update({ question_count: capQuestions.length, status: 'pending' })
      .eq('id', cap.id);
  }

  // Insert all questions
  const { data: questions, error } = await supabase
    .from('intent_questions')
    .insert(allQuestions)
    .select();

  if (error) throw new Error(`Failed to create questions: ${error.message}`);

  // Update session
  await updateSession(sessionId, {
    status: 'interviewing',
    current_capability_id: includedCaps[0]?.id || null,
    current_question_index: 0,
    total_questions: questions.length,
    answered_questions: 0,
  });

  // Get updated capabilities
  const updatedCaps = await getCapabilities(sessionId);

  return {
    capabilities: updatedCaps,
    firstQuestion: questions[0] as Question || null,
    totalQuestions: questions.length,
  };
}

export async function getQuestions(sessionId: string): Promise<Question[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_questions')
    .select('*')
    .eq('session_id', sessionId)
    .order('order_index');

  if (error) {
    console.error('Failed to get questions:', error);
    return [];
  }
  return data as Question[];
}

export async function answerQuestion(
  sessionId: string,
  questionId: string,
  answer: string,
  answerType: string,
  customText?: string
): Promise<{ nextQuestion: Question | null; progress: number; complete: boolean }> {
  const supabase = getSupabase();

  // Sanitize user input
  const sanitizedAnswer = sanitizeText(answer);
  const sanitizedCustomText = customText ? sanitizeText(customText) : null;

  // Update the question - include session_id in WHERE clause for security
  const { data: answeredQ, error: answerError } = await supabase
    .from('intent_questions')
    .update({
      answer: sanitizedAnswer,
      answer_type: answerType,
      custom_text: sanitizedCustomText,
      answered_at: new Date().toISOString(),
    })
    .eq('id', questionId)
    .eq('session_id', sessionId)  // Verify question belongs to session
    .select()
    .single();

  if (answerError) throw new Error(`Failed to save answer: ${answerError.message}`);

  // Update capability answered_count
  // Note: This is not atomic but acceptable for single-user sessions
  const { data: cap } = await supabase
    .from('intent_capabilities')
    .select('answered_count, question_count')
    .eq('id', answeredQ.capability_id)
    .single();

  if (cap) {
    const newCount = (cap.answered_count || 0) + 1;
    await supabase
      .from('intent_capabilities')
      .update({
        answered_count: newCount,
        status: newCount >= cap.question_count ? 'completed' : 'in_progress',
      })
      .eq('id', answeredQ.capability_id);
  }

  // Get all questions for progress calculation
  const questions = await getQuestions(sessionId);
  const answered = questions.filter(q => q.answered_at).length;
  const total = questions.length;
  const progress = total > 0 ? Math.round((answered / total) * 100) : 0;

  // Update session progress
  const nextUnansweredIndex = questions.findIndex(q => !q.answered_at);
  await updateSession(sessionId, {
    answered_questions: answered,
    current_question_index: nextUnansweredIndex >= 0 ? nextUnansweredIndex : total,
  });

  // Get next unanswered question
  const nextQuestion = questions.find(q => !q.answered_at) || null;
  const complete = !nextQuestion;

  if (complete) {
    await updateSession(sessionId, {
      status: 'completed',
      completed_at: new Date().toISOString(),
    });
  }

  return {
    nextQuestion,
    progress,
    complete,
  };
}

// =====================================================
// PRD FUNCTIONS
// =====================================================

export async function generatePRDContent(sessionId: string): Promise<PRD> {
  const supabase = getSupabase();
  const startTime = Date.now();

  // Check if PRD already exists
  const existingPrd = await getPRD(sessionId);
  if (existingPrd) {
    return existingPrd;
  }

  // Get session data
  const { data: session, error: sessionError } = await supabase
    .from('intent_sessions')
    .select('*, solution:intent_solutions(*)')
    .eq('id', sessionId)
    .single();

  if (sessionError) throw new Error(`Failed to get session: ${sessionError.message}`);

  const capabilities = await getCapabilities(sessionId);
  const questions = await getQuestions(sessionId);

  // Generate PRD content from answers
  const capabilitySections = capabilities.map(cap => {
    const capQuestions = questions.filter(q => q.capability_id === cap.id && q.answered_at);
    const qaSection = capQuestions.map(q =>
      `**Q:** ${q.question_text}\n**A:** ${q.answer}${q.custom_text ? ` - ${q.custom_text}` : ''}`
    ).join('\n\n');

    return `### ${cap.name}
${cap.description || ''}

${qaSection}
`;
  }).join('\n\n---\n\n');

  const prdContent = `# Solution Requirements Document

## Solution: ${session?.solution?.name || 'Untitled Solution'}

**Client:** ${session?.solution?.client_name || 'Unknown'}
**Generated:** ${new Date().toISOString()}
**Questions Answered:** ${questions.filter(q => q.answered_at).length}

---

## Brief

${session?.brief || 'No brief provided'}

---

## Capabilities

${capabilitySections}

---

## Summary

This document was generated from ${questions.filter(q => q.answered_at).length} interview questions across ${capabilities.length} capabilities.

---

*Generated by IntentCapture - AI-Powered Requirements Gathering*
`;

  const generationTime = Date.now() - startTime;

  // Insert PRD
  const { data: prd, error } = await supabase
    .from('intent_prds')
    .insert({
      session_id: sessionId,
      content: prdContent,
      version: 1,
      generation_time_ms: generationTime,
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to create PRD: ${error.message}`);

  // Update session status
  await updateSession(sessionId, { status: 'prd_generated' });

  return prd as PRD;
}

export async function getPRD(sessionId: string): Promise<PRD | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_prds')
    .select('*')
    .eq('session_id', sessionId)
    .order('version', { ascending: false })
    .limit(1)
    .single();

  if (error) return null;
  return data as PRD;
}

// =====================================================
// COVERAGE CALCULATION
// =====================================================

const ALL_TERRITORIES = [
  'true_goal', 'who_when', 'current_state', 'happy_path', 'sad_path',
  'recovery', 'edge_cases', 'who_can_do_what', 'what_they_see', 'connections', 'success'
];

/**
 * Calculate territory coverage: % of (real features * 11 territories) with at least 1 Q&A.
 * Excludes follow_up_cycle_* features from the count.
 */
function calculateCoveragePercent(features: Record<string, { territories?: Record<string, { questions?: unknown[] }> }>): number {
  const realFeatures = Object.entries(features).filter(([key]) => !key.startsWith('follow_up_cycle_'));
  if (realFeatures.length === 0) return 0;

  const totalSlots = realFeatures.length * ALL_TERRITORIES.length;
  let coveredSlots = 0;

  for (const [, feature] of realFeatures) {
    if (!feature.territories) continue;
    for (const territory of ALL_TERRITORIES) {
      const t = feature.territories[territory];
      if (t && Array.isArray(t.questions) && t.questions.length > 0) {
        coveredSlots++;
      }
    }
  }

  return totalSlots > 0 ? Math.round((coveredSlots / totalSlots) * 100) : 0;
}

// =====================================================
// ADMIN FUNCTIONS
// =====================================================

export interface SolutionWithSession extends Solution {
  session?: Session | null;
  specs?: {
    totalQuestions: number;
    status: string;
    featuresCount: number;
    coveragePercent: number; // % of (features * 11 territories) with at least 1 Q&A
    hasFakeFeatures: boolean; // true if follow_up_cycle_* features exist (need repair)
  } | null;
  apiCost?: {
    inputTokens: number;
    outputTokens: number;
    totalCost: number; // USD
  } | null;
  validationCost?: {
    inputTokens: number;
    outputTokens: number;
    totalCost: number; // USD
  } | null;
  validationStatus?: 'none' | 'in_progress' | 'complete';
}

// Shared helper: enrich raw solutions with sessions, specs, costs, and builder assignments
// Used by both getAllSolutions() and getSolutionsForUser() to avoid duplication
async function enrichSolutionsWithSessions(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  solutions: any[]
): Promise<SolutionWithSession[]> {
  if (solutions.length === 0) return [];

  const supabase = getSupabase();

  // Fetch all sessions for these solutions in ONE query (fixes N+1)
  const solutionIds = solutions.map(p => p.id);
  const { data: sessions, error: sessionsError } = await supabase
    .from('intent_sessions')
    .select('*')
    .in('solution_id', solutionIds)
    .order('created_at', { ascending: false });

  if (sessionsError) {
    console.error('Failed to get sessions:', sessionsError);
  }

  // Create a map of solution_id -> most recent round 1 session
  const sessionsBySolutionId = new Map<string, Session>();
  // Track round 2 sessions separately
  const round2SessionsBySolutionId = new Map<string, Session>();
  if (sessions) {
    for (const session of sessions) {
      const typedSession = session as Session;
      if (typedSession.interview_round === 2) {
        if (!round2SessionsBySolutionId.has(session.solution_id)) {
          round2SessionsBySolutionId.set(session.solution_id, typedSession);
        }
      } else {
        // Round 1 (or legacy sessions without round)
        if (!sessionsBySolutionId.has(session.solution_id)) {
          sessionsBySolutionId.set(session.solution_id, typedSession);
        }
      }
    }
  }

  // Fetch builder assignments for all solutions
  const builderAssignments = await getBuilderAssignments(solutionIds);

  // Build result with sessions and specs
  return solutions.map(solution => {
    const session = sessionsBySolutionId.get(solution.id) || null;

    // Extract specs info from agent_state if available
    let specs = null;
    let apiCost = null;
    if (session?.agent_state) {
      const agentState = session.agent_state as {
        specs?: { totalQuestions?: number; status?: string; features?: Record<string, { territories?: Record<string, { questions?: unknown[] }> }> };
        totalInputTokens?: number;
        totalOutputTokens?: number;
      };
      if (agentState.specs) {
        const features = agentState.specs.features || {};
        const featureKeys = Object.keys(features);
        specs = {
          totalQuestions: agentState.specs.totalQuestions || 0,
          status: agentState.specs.status || 'unknown',
          featuresCount: featureKeys.filter(k => !k.startsWith('follow_up_cycle_')).length,
          coveragePercent: calculateCoveragePercent(features),
          hasFakeFeatures: featureKeys.some(k => k.startsWith('follow_up_cycle_')),
        };
      }
      // Calculate API cost from token usage using centralized pricing
      const inputTokens = agentState.totalInputTokens || 0;
      const outputTokens = agentState.totalOutputTokens || 0;
      if (inputTokens > 0 || outputTokens > 0) {
        apiCost = {
          inputTokens,
          outputTokens,
          totalCost: calculateApiCost('claude-sonnet-4-6', inputTokens, outputTokens),
        };
      }
    }

    // Determine validation status
    let validationStatus: 'none' | 'in_progress' | 'complete' = 'none';
    if (solution.validation_report) {
      validationStatus = 'complete';
    } else if (round2SessionsBySolutionId.has(solution.id)) {
      validationStatus = 'in_progress';
    }

    // Extract validation cost if present
    const validationCost = solution.validation_cost as { inputTokens: number; outputTokens: number; totalCost: number } | null;

    return {
      ...solution,
      builder_user_id: solution.builder_user_id || null,
      builder_user_ids: builderAssignments[solution.id] || [],
      session,
      specs,
      apiCost,
      validationCost,
      validationStatus,
    };
  });
}

export async function getAllSolutions(): Promise<SolutionWithSession[]> {
  const supabase = getSupabase();

  // Fetch solutions with their agencies
  const { data: solutions, error } = await supabase
    .from('intent_solutions')
    .select(`
      *,
      agency:intent_agencies(*)
    `)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to get solutions:', error);
    return [];
  }

  return enrichSolutionsWithSessions(solutions);
}

export async function createSolution(data: {
  name: string;
  slug: string;
  client_name?: string;
  client_email?: string;
  client_phone?: string;
  agency_id: string;
  client_user_id?: string;
  template?: SolutionTemplate;
  institution_config?: InstitutionConfig | null;
  force_agentic?: boolean;
  client_website?: string;
  client_company_context?: string;
}): Promise<{ solution: Solution } | { error: string }> {
  const supabase = getSupabase();

  const { data: solution, error } = await supabase
    .from('intent_solutions')
    .insert({
      name: data.name,
      slug: data.slug,
      client_name: data.client_name || null,
      client_email: data.client_email || null,
      client_phone: data.client_phone || null,
      agency_id: data.agency_id,
      client_user_id: data.client_user_id || null,
      template: data.template || 'generic',
      institution_config: data.institution_config || null,
      force_agentic: data.force_agentic ?? false,
      client_website: data.client_website || null,
      client_company_context: data.client_company_context || null,
      status: 'active',
    })
    .select(`
      *,
      agency:intent_agencies(*)
    `)
    .single();

  if (error) {
    console.error('Failed to create solution:', error);
    return { error: error.message || 'Database error' };
  }

  return { solution: solution as Solution };
}

export async function updateSolution(
  solutionId: string,
  updates: Partial<Pick<Solution, 'name' | 'client_name' | 'client_email' | 'client_phone' | 'status' | 'template' | 'institution_config' | 'force_agentic' | 'repository_url' | 'client_website' | 'client_company_context'>>
): Promise<Solution | null> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('intent_solutions')
    .update(updates)
    .eq('id', solutionId)
    .select(`
      *,
      agency:intent_agencies(*)
    `)
    .single();

  if (error) {
    console.error('Failed to update solution:', error);
    return null;
  }

  return data as Solution;
}

// Update a single field on a solution (for spec_versions, validation_state, etc.)
// Restrict to known safe fields to prevent mass-assignment vulnerabilities
type UpdatableSolutionField = 'pricing_estimate' | 'build_analysis' | 'build_learnings' | 'spec_amendments' | 'spec_versions' | 'validation_report' | 'validation_cost' | 'repository_url' | 'deep_dive_questions';

export async function updateSolutionField(
  solutionId: string,
  field: UpdatableSolutionField,
  value: unknown
): Promise<boolean> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('intent_solutions')
    .update({ [field]: value })
    .eq('id', solutionId);

  if (error) {
    console.error(`Failed to update solution field ${field}:`, error);
    return false;
  }
  return true;
}

// Save validation cost for a solution (FST analysis)
// Accumulates costs if validation is run multiple times
// NOTE: Uses an RPC call for atomic increment to prevent race conditions
// when multiple admin operations (analyze-build, synthesize, deep-dive) run concurrently.
// Falls back to read-modify-write if the RPC doesn't exist (non-atomic but functional).
export async function saveValidationCost(
  solutionId: string,
  cost: { inputTokens: number; outputTokens: number; totalCost: number; validatedAt: string }
): Promise<boolean> {
  const supabase = getSupabase();

  // Try atomic accumulation via RPC first
  const { error: rpcError } = await supabase.rpc('accumulate_validation_cost', {
    p_solution_id: solutionId,
    p_input_tokens: cost.inputTokens,
    p_output_tokens: cost.outputTokens,
    p_total_cost: cost.totalCost,
    p_validated_at: cost.validatedAt,
  });

  if (!rpcError) return true;

  // Fallback: read-modify-write (not atomic — concurrent calls may lose updates)
  const { data: existing } = await supabase
    .from('intent_solutions')
    .select('validation_cost')
    .eq('id', solutionId)
    .single();

  const existingCost = existing?.validation_cost as { inputTokens: number; outputTokens: number; totalCost: number } | null;

  const accumulatedCost = existingCost ? {
    inputTokens: existingCost.inputTokens + cost.inputTokens,
    outputTokens: existingCost.outputTokens + cost.outputTokens,
    totalCost: existingCost.totalCost + cost.totalCost,
    validatedAt: cost.validatedAt,
  } : cost;

  const { error } = await supabase
    .from('intent_solutions')
    .update({ validation_cost: accumulatedCost })
    .eq('id', solutionId);

  if (error) {
    console.error('Failed to save validation cost:', error);
    return false;
  }

  return true;
}

export async function saveBuildAnalysis(
  solutionId: string,
  analysis: Record<string, unknown>
): Promise<boolean> {
  const supabase = getSupabase();

  const { error } = await supabase
    .from('intent_solutions')
    .update({ build_analysis: analysis })
    .eq('id', solutionId);

  if (error) {
    console.error('Failed to save build analysis:', error);
    return false;
  }

  return true;
}

export async function deleteSolution(solutionId: string): Promise<boolean> {
  const supabase = getSupabase();

  // ON DELETE CASCADE on FK constraints handles related records
  // (sessions, capabilities, questions, PRDs, builder assignments)
  const { error } = await supabase
    .from('intent_solutions')
    .delete()
    .eq('id', solutionId);

  if (error) {
    console.error('Failed to delete solution:', error);
    return false;
  }

  return true;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getSolutionById(solutionId: string): Promise<SolutionWithSession | null> {
  if (!UUID_REGEX.test(solutionId)) return null;

  const supabase = getSupabase();

  const { data: solution, error } = await supabase
    .from('intent_solutions')
    .select(`
      *,
      agency:intent_agencies(*)
    `)
    .eq('id', solutionId)
    .single();

  if (error || !solution) return null;

  // Always fetch round 1 session for specs (round 2 is validation and may have no specs)
  // Fall back to any session for legacy data without interview_round
  const session = await getSessionByRound(solution.id, 1) ?? await getSessionBySolutionId(solution.id);

  let specs = null;
  if (session?.agent_state) {
    const agentState = session.agent_state as { specs?: { totalQuestions?: number; status?: string; features?: Record<string, { territories?: Record<string, { questions?: unknown[] }> }> } };
    if (agentState.specs) {
      const features = agentState.specs.features || {};
      const featureKeys = Object.keys(features);
      specs = {
        totalQuestions: agentState.specs.totalQuestions || 0,
        status: agentState.specs.status || 'unknown',
        featuresCount: featureKeys.filter(k => !k.startsWith('follow_up_cycle_')).length,
        coveragePercent: calculateCoveragePercent(features),
        hasFakeFeatures: featureKeys.some(k => k.startsWith('follow_up_cycle_')),
      };
    }
  }

  return {
    ...solution,
    session,
    specs,
  };
}

export async function getAllAgencies(): Promise<Agency[]> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('intent_agencies')
    .select('*')
    .order('name');

  if (error) {
    console.error('Failed to get agencies:', error);
    return [];
  }

  return data as Agency[];
}

export async function resetSolutionSession(solutionId: string, round?: number): Promise<boolean> {
  const supabase = getSupabase();

  if (round === 2) {
    // Only delete round 2 sessions and clear validation_report
    const { error: sessionError } = await supabase
      .from('intent_sessions')
      .delete()
      .eq('solution_id', solutionId)
      .eq('interview_round', 2);

    if (sessionError) {
      console.error('Failed to reset round 2 sessions:', sessionError);
      return false;
    }

    const { error: updateError } = await supabase
      .from('intent_solutions')
      .update({ validation_report: null })
      .eq('id', solutionId);

    if (updateError) {
      console.error('Failed to clear validation_report:', updateError);
      return false;
    }

    return true;
  }

  // Default: delete ALL sessions (both rounds) and clear build_report + validation_report
  const { error: sessionError } = await supabase
    .from('intent_sessions')
    .delete()
    .eq('solution_id', solutionId);

  if (sessionError) {
    console.error('Failed to reset sessions:', sessionError);
    return false;
  }

  const { error: updateError } = await supabase
    .from('intent_solutions')
    .update({ build_report: null, validation_report: null })
    .eq('id', solutionId);

  if (updateError) {
    console.error('Failed to clear reports:', updateError);
    return false;
  }

  return true;
}

// =====================================================
// BUILD REPORT & VALIDATION FUNCTIONS
// =====================================================

export async function saveBuildReport(solutionId: string, report: BuildReport): Promise<boolean> {
  const supabase = getSupabase();

  const { error } = await supabase
    .from('intent_solutions')
    .update({ build_report: report })
    .eq('id', solutionId);

  if (error) {
    console.error('Failed to save build report:', error);
    return false;
  }

  return true;
}

export async function createValidationSession(solutionId: string, userId: string): Promise<Session & { session_token: string }> {
  const supabase = getSupabase();
  const sessionToken = crypto.randomUUID();

  const { data: newSession, error } = await supabase
    .from('intent_sessions')
    .insert({
      solution_id: solutionId,
      visitor_id: userId,
      status: 'not_started',
      session_token: sessionToken,
      interview_round: 2,
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to create validation session: ${error.message}`);
  return newSession as Session & { session_token: string };
}

export async function getSessionByRound(solutionId: string, round: number): Promise<Session | null> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('intent_sessions')
    .select('*')
    .eq('solution_id', solutionId)
    .eq('interview_round', round)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) return null;
  return data as Session;
}

export async function saveValidationReport(solutionId: string, report: string): Promise<boolean> {
  const supabase = getSupabase();

  const { error } = await supabase
    .from('intent_solutions')
    .update({ validation_report: report })
    .eq('id', solutionId);

  if (error) {
    console.error('Failed to save validation report:', error);
    return false;
  }

  return true;
}

// Save spec amendments (changes since original interview)
export async function saveSpecAmendments(solutionId: string, amendments: string): Promise<boolean> {
  const supabase = getSupabase();

  const { error } = await supabase
    .from('intent_solutions')
    .update({ spec_amendments: amendments })
    .eq('id', solutionId);

  if (error) {
    console.error('Failed to save spec amendments:', error);
    return false;
  }

  return true;
}

// =====================================================
// BUILDER ASSIGNMENT FUNCTIONS
// =====================================================

export interface PlatformUser {
  id: string;
  email: string;
  role: PlatformRole;
  created_at: string;
}

// Get user's role from user_metadata
export async function getUserRole(userId: string): Promise<PlatformRole> {
  const supabase = getSupabase();

  const { data, error } = await supabase.auth.admin.getUserById(userId);

  if (error || !data.user) {
    console.error('Failed to get user:', error);
    return 'builder'; // Default to most restrictive role
  }

  const role = data.user.user_metadata?.role as PlatformRole | undefined;
  return role || 'builder'; // Default to builder if no role set
}

// Get solutions filtered by user role
// - superadmin/jicate_admin: called via getAllSolutions() instead, not this function
// - admin (Admin): only assigned solutions
// - builder (Assigned Only): only assigned solutions
export async function getSolutionsForUser(userId: string, _role: PlatformRole): Promise<SolutionWithSession[]> {
  const supabase = getSupabase();

  // Both admin and builder roles only see assigned solutions
  // (superadmin uses getAllSolutions() instead)
  const { data: assignments } = await supabase
    .from('solution_builder_assignments')
    .select('solution_id')
    .eq('builder_user_id', userId);

  const assignedSolutionIds = assignments?.map(a => a.solution_id) || [];
  if (assignedSolutionIds.length === 0) {
    return []; // No assignments, return empty
  }

  // Fetch solutions filtered by assignment
  const { data: solutions, error } = await supabase
    .from('intent_solutions')
    .select(`
      *,
      agency:intent_agencies(*)
    `)
    .in('id', assignedSolutionIds)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to get solutions:', error);
    return [];
  }

  return enrichSolutionsWithSessions(solutions || []);
}

// Add a builder to a solution (many-to-many)
export async function addBuilderToSolution(solutionId: string, builderUserId: string): Promise<boolean> {
  const supabase = getSupabase();

  const { error } = await supabase
    .from('solution_builder_assignments')
    .upsert({
      solution_id: solutionId,
      builder_user_id: builderUserId,
    }, { onConflict: 'solution_id,builder_user_id' });

  if (error) {
    console.error('Failed to add builder:', error);
    return false;
  }

  return true;
}

// Remove a builder from a solution
export async function removeBuilderFromSolution(solutionId: string, builderUserId: string): Promise<boolean> {
  const supabase = getSupabase();

  const { error } = await supabase
    .from('solution_builder_assignments')
    .delete()
    .eq('solution_id', solutionId)
    .eq('builder_user_id', builderUserId);

  if (error) {
    console.error('Failed to remove builder:', error);
    return false;
  }

  return true;
}

// Get all builder assignments for solutions
export async function getBuilderAssignments(solutionIds: string[]): Promise<Record<string, string[]>> {
  if (solutionIds.length === 0) {
    return {}; // Early return for empty array to avoid .in() with empty list
  }

  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('solution_builder_assignments')
    .select('solution_id, builder_user_id')
    .in('solution_id', solutionIds);

  if (error) {
    console.error('Failed to get builder assignments:', error);
    return {};
  }

  // Group by solution_id
  const assignments: Record<string, string[]> = {};
  for (const row of data || []) {
    if (!assignments[row.solution_id]) {
      assignments[row.solution_id] = [];
    }
    assignments[row.solution_id].push(row.builder_user_id);
  }

  return assignments;
}

// Check if a user is assigned to a specific solution
export async function isUserAssignedToSolution(userId: string, solutionId: string): Promise<boolean> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('solution_builder_assignments')
    .select('solution_id')
    .eq('solution_id', solutionId)
    .eq('builder_user_id', userId)
    .maybeSingle();

  if (error) {
    console.error('Failed to check user assignment:', error);
    return false;
  }

  return data !== null;
}

// Legacy: Assign a single builder (for backward compatibility)
export async function assignBuilder(solutionId: string, builderUserId: string | null): Promise<boolean> {
  const supabase = getSupabase();

  // Also update the legacy column for backward compatibility
  const { error } = await supabase
    .from('intent_solutions')
    .update({ builder_user_id: builderUserId })
    .eq('id', solutionId);

  if (error) {
    console.error('Failed to assign builder:', error);
    return false;
  }

  return true;
}

// Get all platform users (for admin to select builders)
// Uses pagination to handle >1000 users (Supabase auth default page size)
export async function getAllPlatformUsers(): Promise<PlatformUser[]> {
  const supabase = getSupabase();

  // Fetch all users with pagination (Supabase auth default limit is 1000)
  const allUsers: Array<{ id: string; email?: string; user_metadata?: Record<string, unknown>; created_at: string }> = [];
  let page = 1;
  const perPage = 1000;
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });

    if (error || !data.users) {
      if (page === 1) {
        console.error('Failed to list users:', error);
        return [];
      }
      break; // Got some pages already, stop on error
    }

    allUsers.push(...data.users);
    if (data.users.length < perPage) break;
    page++;
  }

  // Filter out client accounts (interview users) by metadata and solution linkage
  const { data: clientLinks } = await supabase
    .from('intent_solutions')
    .select('client_user_id')
    .not('client_user_id', 'is', null);

  const clientUserIds = new Set(
    (clientLinks || []).map(s => s.client_user_id).filter(Boolean)
  );

  return allUsers
    .filter(user => user.user_metadata?.role !== 'client' && !clientUserIds.has(user.id))
    .map(user => ({
      id: user.id,
      email: user.email || 'No email',
      role: (user.user_metadata?.role as PlatformRole) || 'builder',
      created_at: user.created_at,
    }));
}

// Set user role (admin only)
export async function setUserRole(userId: string, role: PlatformRole): Promise<boolean> {
  const supabase = getSupabase();

  const { error } = await supabase.auth.admin.updateUserById(userId, {
    user_metadata: { role },
  });

  if (error) {
    console.error('Failed to set user role:', error);
    return false;
  }

  return true;
}

// =====================================================
// API KEY MANAGEMENT (B2A)
// =====================================================

export interface ApiKeyRecord {
  id: string;
  key_prefix: string;
  name: string;
  role: PlatformRole;
  is_active: boolean;
  created_at: string;
  last_used_at: string | null;
  expires_at: string | null;
}

export async function createApiKey(params: {
  userId: string;
  name: string;
  role: PlatformRole;
  keyHash: string;
  keyPrefix: string;
  expiresAt?: string;
}): Promise<{ id: string } | null> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('admin_api_keys')
    .insert({
      user_id: params.userId,
      name: params.name,
      role: params.role,
      key_hash: params.keyHash,
      key_prefix: params.keyPrefix,
      expires_at: params.expiresAt || null,
    })
    .select('id')
    .single();

  if (error) {
    console.error('Failed to create API key:', error);
    return null;
  }

  return data;
}

export async function listApiKeys(userId: string): Promise<ApiKeyRecord[]> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('admin_api_keys')
    .select('id, key_prefix, name, role, is_active, created_at, last_used_at, expires_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to list API keys:', error);
    return [];
  }

  return (data || []) as ApiKeyRecord[];
}

export async function revokeApiKey(keyId: string, userId: string): Promise<boolean> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('admin_api_keys')
    .update({ is_active: false })
    .eq('id', keyId)
    .eq('user_id', userId)
    .select('id')
    .single();

  if (error || !data) {
    if (error) console.error('Failed to revoke API key:', error);
    return false;
  }

  return true;
}

// ─── Notification Logging ────────────────────────────────

export interface NotificationLogEntry {
  solution_id: string;
  event: string;
  channel: 'email' | 'whatsapp';
  recipient_type: 'client' | 'admin';
  recipient: string;
  status: 'sent' | 'failed' | 'skipped';
  subject?: string | null;
  message_preview?: string | null;
  external_id?: string | null;
  error_message?: string | null;
  metadata?: Record<string, unknown>;
}

/** Batch insert notification log entries. Fire-and-forget — never throws. */
export async function logNotifications(entries: NotificationLogEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const supabase = getSupabase();

  const { error } = await supabase
    .from('notification_logs')
    .insert(entries);

  if (error) {
    console.error('[notify-log] Failed to log notifications:', error);
  }
}

/** Get notification logs for a solution, newest first. */
export async function getNotificationLogs(solutionId: string): Promise<NotificationLog[]> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('notification_logs')
    .select('*')
    .eq('solution_id', solutionId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[notify-log] Failed to get logs:', error);
    return [];
  }

  return (data || []) as NotificationLog[];
}

/** Get notification counts grouped by solution ID. */
export async function getNotificationCountsBySolution(
  solutionIds: string[]
): Promise<Record<string, NotificationCounts>> {
  if (solutionIds.length === 0) return {};
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('notification_logs')
    .select('solution_id, channel, status')
    .in('solution_id', solutionIds);

  if (error) {
    console.error('[notify-log] Failed to get counts:', error);
    return {};
  }

  const counts: Record<string, NotificationCounts> = {};
  for (const row of data || []) {
    if (!counts[row.solution_id]) {
      counts[row.solution_id] = { email_sent: 0, email_failed: 0, whatsapp_sent: 0, whatsapp_failed: 0, total: 0 };
    }
    const c = counts[row.solution_id];
    c.total++;
    if (row.channel === 'email') {
      if (row.status === 'sent' || row.status === 'delivered') c.email_sent++;
      else if (row.status !== 'skipped') c.email_failed++;
    } else if (row.channel === 'whatsapp') {
      if (row.status === 'sent' || row.status === 'delivered') c.whatsapp_sent++;
      else if (row.status !== 'skipped') c.whatsapp_failed++;
    }
  }

  return counts;
}

/** Update a notification log entry by Resend external ID (for webhook delivery tracking). */
export async function updateNotificationByExternalId(
  externalId: string,
  updates: { status: string; delivered_at?: string; error_message?: string }
): Promise<boolean> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('notification_logs')
    .update(updates)
    .eq('external_id', externalId)
    .select('id')
    .maybeSingle();

  if (error) {
    console.error('[notify-log] Failed to update by external ID:', error);
    return false;
  }

  return !!data;
}

// =============================================================================
// BUILD JOBS
// =============================================================================

export async function createBuildJob(data: {
  solution_id: string;
  build_spec: string;
  repo_url?: string;
  repo_owner?: string;
  repo_name?: string;
}): Promise<BuildJob | null> {
  const supabase = getSupabase();
  const { data: job, error } = await supabase
    .from('build_jobs')
    .insert(data)
    .select()
    .single();
  if (error) { console.error('createBuildJob error:', error); return null; }
  return job as BuildJob;
}

export async function updateBuildJob(id: string, updates: Partial<BuildJob>): Promise<BuildJob | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('build_jobs')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) { console.error('updateBuildJob error:', error); return null; }
  return data as BuildJob;
}

export async function getBuildJobs(solutionId: string): Promise<BuildJob[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('build_jobs')
    .select('*')
    .eq('solution_id', solutionId)
    .order('created_at', { ascending: false });
  if (error) { console.error('getBuildJobs error:', error); return []; }
  return (data || []) as BuildJob[];
}

export async function getLatestBuild(solutionId: string): Promise<BuildJob | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('build_jobs')
    .select('*')
    .eq('solution_id', solutionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) { console.error('getLatestBuild error:', error); return null; }
  return data as BuildJob | null;
}

export async function claimBuildJob(jobId: string, workerId: string): Promise<boolean> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('build_jobs')
    .update({
      status: 'building' as BuildJobStatus,
      worker_id: workerId,
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId)
    .eq('status', 'pending')
    .select()
    .single();
  if (error || !data) return false;
  return true;
}

// =============================================================================
// COMPLIANCE REPORTS
// =============================================================================

export async function createComplianceReport(data: {
  solution_id: string;
  build_job_id?: string;
  repo_url: string;
  repo_commit_sha?: string;
  score?: number;
  total_items?: number;
  matched_items?: number;
  partial_items?: number;
  missing_items?: number;
  extra_items?: number;
  report_data?: Record<string, unknown>;
}): Promise<ComplianceReport | null> {
  const supabase = getSupabase();
  const { data: report, error } = await supabase
    .from('compliance_reports')
    .insert(data)
    .select()
    .single();
  if (error) { console.error('createComplianceReport error:', error); return null; }
  return report as ComplianceReport;
}

export async function addComplianceItems(items: Array<{
  report_id: string;
  feature_key: string;
  feature_name: string;
  territory?: string;
  spec_summary: string;
  code_summary?: string;
  status: string;
  severity?: string;
  amendment_question?: string;
  amendment_options?: Record<string, unknown>;
  details?: string;
}>): Promise<ComplianceItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('compliance_items')
    .insert(items)
    .select();
  if (error) { console.error('addComplianceItems error:', error); return []; }
  return (data || []) as ComplianceItem[];
}

export async function getLatestCompliance(solutionId: string): Promise<{
  report: ComplianceReport;
  items: ComplianceItem[];
} | null> {
  const supabase = getSupabase();
  const { data: report, error } = await supabase
    .from('compliance_reports')
    .select('*')
    .eq('solution_id', solutionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !report) return null;

  const { data: items } = await supabase
    .from('compliance_items')
    .select('*')
    .eq('report_id', report.id)
    .order('created_at', { ascending: true });

  return {
    report: report as ComplianceReport,
    items: (items || []) as ComplianceItem[],
  };
}

export async function updateComplianceItem(
  itemId: string,
  updates: Partial<Pick<ComplianceItem, 'status' | 'amendment_question' | 'amendment_options'>>
): Promise<ComplianceItem | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('compliance_items')
    .update(updates)
    .eq('id', itemId)
    .select()
    .single();
  if (error) { console.error('updateComplianceItem error:', error); return null; }
  return data as ComplianceItem;
}

// =============================================================================
// CLIENT REVIEWS
// =============================================================================

export async function createClientReview(data: {
  solution_id: string;
  preview_url?: string;
  items: Array<{
    feature_key: string;
    feature_name: string;
    spec_summary: string;
  }>;
}): Promise<ClientReview | null> {
  const supabase = getSupabase();
  const { data: review, error } = await supabase
    .from('client_reviews')
    .insert({
      solution_id: data.solution_id,
      preview_url: data.preview_url,
    })
    .select()
    .single();
  if (error || !review) { console.error('createClientReview error:', error); return null; }

  if (data.items.length > 0) {
    await supabase.from('client_review_items').insert(
      data.items.map(item => ({ review_id: review.id, ...item }))
    );
  }

  return review as ClientReview;
}

export async function getClientReview(solutionId: string): Promise<{
  review: ClientReview;
  items: ClientReviewItem[];
} | null> {
  const supabase = getSupabase();
  const { data: review } = await supabase
    .from('client_reviews')
    .select('*')
    .eq('solution_id', solutionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!review) return null;

  const { data: items } = await supabase
    .from('client_review_items')
    .select('*')
    .eq('review_id', review.id)
    .order('created_at', { ascending: true });

  return {
    review: review as ClientReview,
    items: (items || []) as ClientReviewItem[],
  };
}

export async function updateReviewItem(
  itemId: string,
  updates: Partial<Pick<ClientReviewItem, 'verdict' | 'feedback_type' | 'comment'>>
): Promise<ClientReviewItem | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('client_review_items')
    .update(updates)
    .eq('id', itemId)
    .select()
    .single();
  if (error) return null;
  return data as ClientReviewItem;
}

export async function completeClientReview(reviewId: string): Promise<ClientReview | null> {
  const supabase = getSupabase();
  const { data: items } = await supabase
    .from('client_review_items')
    .select('verdict')
    .eq('review_id', reviewId);

  const approved = (items || []).filter(i => i.verdict === 'approved').length;
  const needsChanges = (items || []).filter(i => i.verdict === 'needs_changes').length;

  const { data, error } = await supabase
    .from('client_reviews')
    .update({
      status: 'completed',
      approved_count: approved,
      needs_changes_count: needsChanges,
      completed_at: new Date().toISOString(),
    })
    .eq('id', reviewId)
    .select()
    .single();
  if (error) return null;
  return data as ClientReview;
}

// =============================================================================
// INTERVIEW LEARNINGS
// =============================================================================

export async function createLearning(data: {
  source_solution_id?: string;
  source_report_id?: string;
  category: string;
  pattern: string;
  template?: string;
  territory?: string;
  suggested_question?: string;
  suggested_options?: Record<string, unknown>;
}): Promise<InterviewLearning | null> {
  const supabase = getSupabase();
  const { data: learning, error } = await supabase
    .from('interview_learnings')
    .insert(data)
    .select()
    .single();
  if (error) { console.error('createLearning error:', error); return null; }
  return learning as InterviewLearning;
}

export async function getLearnings(filters?: {
  status?: string;
  template?: string;
}): Promise<InterviewLearning[]> {
  const supabase = getSupabase();
  let query = supabase.from('interview_learnings').select('*');
  if (filters?.status) query = query.eq('status', filters.status);
  if (filters?.template) query = query.eq('template', filters.template);
  const { data, error } = await query.order('occurrences', { ascending: false });
  if (error) return [];
  return (data || []) as InterviewLearning[];
}

export async function getActiveLearnings(template?: string): Promise<InterviewLearning[]> {
  return getLearnings({ status: 'active', template });
}

export async function updateLearningStatus(id: string, status: string): Promise<InterviewLearning | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('interview_learnings')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) return null;
  return data as InterviewLearning;
}

export async function incrementLearningOccurrence(id: string, solutionId: string): Promise<InterviewLearning | null> {
  const supabase = getSupabase();
  const { data: current } = await supabase
    .from('interview_learnings')
    .select('occurrences, affected_solutions')
    .eq('id', id)
    .single();
  if (!current) return null;

  const affected = [...(current.affected_solutions || [])];
  if (!affected.includes(solutionId)) affected.push(solutionId);

  const { data, error } = await supabase
    .from('interview_learnings')
    .update({
      occurrences: (current.occurrences || 0) + 1,
      affected_solutions: affected,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();
  if (error) return null;
  return data as InterviewLearning;
}

// =============================================================================
// WORKER HEARTBEATS
// =============================================================================

export async function updateWorkerHeartbeat(workerId: string, hostname: string, status: string): Promise<void> {
  const supabase = getSupabase();
  await supabase.from('worker_heartbeats').upsert({
    id: workerId,
    last_seen: new Date().toISOString(),
    hostname,
    status,
  });
}

export async function getActiveWorkers(): Promise<WorkerHeartbeat[]> {
  const supabase = getSupabase();
  const cutoff = new Date(Date.now() - 60000).toISOString();
  const { data } = await supabase
    .from('worker_heartbeats')
    .select('*')
    .gt('last_seen', cutoff);
  return (data || []) as WorkerHeartbeat[];
}
