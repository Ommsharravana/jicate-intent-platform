// Database service layer using Supabase

import { createServerClient } from './supabase';
import type { Project, Session, Capability, Question, PRD, QuestionOption } from '@/types/database';

// Create client per-request to ensure fresh connection in serverless environment
function getSupabase() {
  return createServerClient();
}

// Sanitize user input to prevent XSS
function sanitizeText(text: string): string {
  return text
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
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
  permissions: (cap) => [{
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
// PROJECT FUNCTIONS
// =====================================================

export async function getProjectBySlug(slug: string): Promise<Project | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_projects')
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
    status: data.status,
    created_at: data.created_at,
    agency: data.agency,
  };
}

// =====================================================
// SESSION FUNCTIONS
// =====================================================

export async function getSessionByProjectId(projectId: string): Promise<Session | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('intent_sessions')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) return null;
  return data as Session;
}

export async function getOrCreateSession(projectId: string, visitorId?: string): Promise<Session> {
  const existing = await getSessionByProjectId(projectId);
  if (existing) {
    return existing;
  }

  const supabase = getSupabase();
  const { data: newSession, error } = await supabase
    .from('intent_sessions')
    .insert({
      project_id: projectId,
      visitor_id: visitorId || `visitor-${Date.now()}`,
      status: 'not_started',
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to create session: ${error.message}`);
  return newSession as Session;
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

export async function analyzeAndCreateCapabilities(
  sessionId: string,
  brief: string
): Promise<{ capabilities: Capability[]; estimatedQuestions: number }> {
  const supabase = getSupabase();

  // Check if capabilities already exist for this session
  const existingCaps = await getCapabilities(sessionId);
  if (existingCaps.length > 0) {
    return {
      capabilities: existingCaps,
      estimatedQuestions: existingCaps.length * 5,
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

  capabilityTemplates.forEach((template) => {
    if (template.keywords.some(kw => briefLower.includes(kw))) {
      detectedCapabilities.push({
        session_id: sessionId,
        name: template.name,
        description: template.description,
        user_type: template.userType,
        order_index: detectedCapabilities.length,
        status: 'pending',
        question_count: 5,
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
        question_count: 5,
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
    estimatedQuestions: capabilities.length * 5,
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
    .select('*, project:intent_projects(*)')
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

  const prdContent = `# Project Requirements Document

## Project: ${session?.project?.name || 'Untitled Project'}

**Client:** ${session?.project?.client_name || 'Unknown'}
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
