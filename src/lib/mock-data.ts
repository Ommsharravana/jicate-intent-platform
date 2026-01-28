// Mock data store for MVP demo
// In production, replace with Supabase queries

import type { Project, Session, Capability, Question, PRD, QuestionOption } from '@/types/database';

// In-memory storage (resets on server restart)
const projects: Map<string, Project> = new Map();
const sessions: Map<string, Session> = new Map();
const capabilities: Map<string, Capability[]> = new Map();
const questions: Map<string, Question[]> = new Map();
const prds: Map<string, PRD> = new Map();

// Initialize with demo project
const demoAgency = {
  id: 'agency-1',
  name: 'JICATE Solutions',
  slug: 'jicate',
  logo_url: null,
  primary_color: '#0b6d41',
  created_at: new Date().toISOString(),
};

const demoProject: Project = {
  id: 'project-1',
  agency_id: 'agency-1',
  name: 'pApAmA - Food Token Platform',
  client_name: 'Ramesh Bafna',
  client_email: 'ramesh@example.com',
  slug: 'papama',
  status: 'active',
  created_at: new Date().toISOString(),
  agency: demoAgency,
};

projects.set('papama', demoProject);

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
      { label: 'Save progress', description: 'Don\'t lose their work' },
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

// Helper to generate questions for a capability
function generateQuestionsForCapability(
  sessionId: string,
  capability: Capability,
  startIndex: number
): Question[] {
  const generatedQuestions: Question[] = [];
  const territories = Object.keys(territoryQuestions) as Array<keyof typeof territoryQuestions>;

  territories.forEach((territory, tIdx) => {
    const questionTemplates = territoryQuestions[territory](capability.name);
    questionTemplates.forEach((template, qIdx) => {
      generatedQuestions.push({
        id: `q-${sessionId}-${capability.id}-${tIdx}-${qIdx}`,
        session_id: sessionId,
        capability_id: capability.id,
        territory: territory as Question['territory'],
        question_text: template.question,
        options: template.options,
        answer: null,
        answer_type: null,
        custom_text: null,
        order_index: startIndex + tIdx * questionTemplates.length + qIdx,
        created_at: new Date().toISOString(),
        answered_at: null,
      });
    });
  });

  return generatedQuestions;
}

// API Functions
export function getProjectBySlug(slug: string): Project | null {
  return projects.get(slug) || null;
}

export function getOrCreateSession(projectId: string): Session {
  // Check if session exists for this project
  for (const [, session] of sessions) {
    if (session.project_id === projectId) {
      return session;
    }
  }

  // Create new session
  const session: Session = {
    id: `session-${Date.now()}`,
    project_id: projectId,
    status: 'not_started',
    brief: null,
    brief_word_count: null,
    current_capability_id: null,
    current_question_index: 0,
    total_questions: 0,
    answered_questions: 0,
    agent_state: {},
    started_at: null,
    completed_at: null,
    submitted_at: null,
    last_active_at: new Date().toISOString(),
  };

  sessions.set(session.id, session);
  return session;
}

export function getSession(sessionId: string): Session | null {
  return sessions.get(sessionId) || null;
}

export function updateSession(sessionId: string, updates: Partial<Session>): Session | null {
  const session = sessions.get(sessionId);
  if (!session) return null;

  const updated = { ...session, ...updates, last_active_at: new Date().toISOString() };
  sessions.set(sessionId, updated);
  return updated;
}

export function analyzeAndCreateCapabilities(
  sessionId: string,
  brief: string
): { capabilities: Capability[]; estimatedQuestions: number } {
  // Simple capability extraction based on keywords
  const capabilityTemplates: Array<{ name: string; keywords: string[]; userType: string; description: string }> = [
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
  const detectedCapabilities: Capability[] = [];

  capabilityTemplates.forEach((template, index) => {
    if (template.keywords.some(kw => briefLower.includes(kw))) {
      detectedCapabilities.push({
        id: `cap-${sessionId}-${index}`,
        session_id: sessionId,
        name: template.name,
        description: template.description,
        user_type: template.userType,
        order_index: detectedCapabilities.length,
        status: 'pending',
        question_count: 5, // 5 questions per capability in MVP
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
    defaults.slice(0, 3 - detectedCapabilities.length).forEach((def, idx) => {
      detectedCapabilities.push({
        id: `cap-${sessionId}-default-${idx}`,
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

  capabilities.set(sessionId, detectedCapabilities);

  return {
    capabilities: detectedCapabilities,
    estimatedQuestions: detectedCapabilities.length * 5,
  };
}

export function getCapabilities(sessionId: string): Capability[] {
  return capabilities.get(sessionId) || [];
}

export function confirmAndGenerateQuestions(
  sessionId: string,
  confirmedCaps: Array<{ id: string; name: string; included: boolean }>
): { capabilities: Capability[]; firstQuestion: Question | null; totalQuestions: number } {
  const caps = capabilities.get(sessionId) || [];
  const includedCaps = caps.filter(cap =>
    confirmedCaps.find(c => c.id === cap.id && c.included)
  );

  // Generate questions for each capability
  const allQuestions: Question[] = [];
  let questionIndex = 0;

  includedCaps.forEach(cap => {
    const capQuestions = generateQuestionsForCapability(sessionId, cap, questionIndex);
    allQuestions.push(...capQuestions);
    questionIndex += capQuestions.length;
    cap.question_count = capQuestions.length;
    cap.status = 'pending';
  });

  questions.set(sessionId, allQuestions);
  capabilities.set(sessionId, includedCaps);

  // Update session
  updateSession(sessionId, {
    status: 'interviewing',
    current_capability_id: includedCaps[0]?.id || null,
    current_question_index: 0,
    total_questions: allQuestions.length,
    answered_questions: 0,
  });

  return {
    capabilities: includedCaps,
    firstQuestion: allQuestions[0] || null,
    totalQuestions: allQuestions.length,
  };
}

export function getQuestions(sessionId: string): Question[] {
  return questions.get(sessionId) || [];
}

export function getCurrentQuestion(sessionId: string): Question | null {
  const session = sessions.get(sessionId);
  if (!session) return null;

  const qs = questions.get(sessionId) || [];
  return qs.find(q => !q.answered_at) || null;
}

export function answerQuestion(
  sessionId: string,
  questionId: string,
  answer: string,
  answerType: string,
  customText?: string
): { nextQuestion: Question | null; progress: number; complete: boolean } {
  const qs = questions.get(sessionId) || [];
  const questionIndex = qs.findIndex(q => q.id === questionId);

  if (questionIndex === -1) {
    throw new Error('Question not found');
  }

  const answeredQuestion = qs[questionIndex];

  // Update the question
  qs[questionIndex] = {
    ...answeredQuestion,
    answer,
    answer_type: answerType as Question['answer_type'],
    custom_text: customText || null,
    answered_at: new Date().toISOString(),
  };

  questions.set(sessionId, qs);

  // Update capability answered_count
  const caps = capabilities.get(sessionId) || [];
  const capIndex = caps.findIndex(c => c.id === answeredQuestion.capability_id);
  if (capIndex !== -1) {
    caps[capIndex] = {
      ...caps[capIndex],
      answered_count: caps[capIndex].answered_count + 1,
      status: caps[capIndex].answered_count + 1 >= caps[capIndex].question_count ? 'completed' : 'in_progress',
    };
    capabilities.set(sessionId, caps);
  }

  // Update session progress
  const answered = qs.filter(q => q.answered_at).length;
  const total = qs.length;
  const progress = Math.round((answered / total) * 100);

  const session = sessions.get(sessionId);
  if (session) {
    session.answered_questions = answered;
    session.current_question_index = questionIndex + 1;
    sessions.set(sessionId, session);
  }

  // Get next unanswered question
  const nextQuestion = qs.find(q => !q.answered_at) || null;
  const complete = !nextQuestion;

  if (complete && session) {
    session.status = 'completed';
    session.completed_at = new Date().toISOString();
    sessions.set(sessionId, session);
  }

  return {
    nextQuestion,
    progress,
    complete,
  };
}

export function generatePRDContent(sessionId: string): PRD {
  const session = sessions.get(sessionId);
  const caps = capabilities.get(sessionId) || [];
  const qs = questions.get(sessionId) || [];
  const project = session ? projects.get(
    Array.from(projects.values()).find(p => p.id === session.project_id)?.slug || ''
  ) : null;

  // Generate PRD content from answers
  const capabilitySections = caps.map(cap => {
    const capQuestions = qs.filter(q => q.capability_id === cap.id && q.answered_at);
    const qaSection = capQuestions.map(q =>
      `**Q:** ${q.question_text}\n**A:** ${q.answer}${q.custom_text ? ` - ${q.custom_text}` : ''}`
    ).join('\n\n');

    return `### ${cap.name}
${cap.description || ''}

${qaSection}
`;
  }).join('\n\n---\n\n');

  const prdContent = `# Project Requirements Document

## Project: ${project?.name || 'Untitled Project'}

**Client:** ${project?.client_name || 'Unknown'}
**Generated:** ${new Date().toISOString()}
**Questions Answered:** ${qs.filter(q => q.answered_at).length}

---

## Brief

${session?.brief || 'No brief provided'}

---

## Capabilities

${capabilitySections}

---

## Summary

This document was generated from ${qs.filter(q => q.answered_at).length} interview questions across ${caps.length} capabilities.

---

*Generated by IntentCapture - AI-Powered Requirements Gathering*
`;

  const prd: PRD = {
    id: `prd-${sessionId}`,
    session_id: sessionId,
    content: prdContent,
    version: 1,
    generation_time_ms: 1000,
    generated_at: new Date().toISOString(),
    submitted_at: null,
  };

  prds.set(sessionId, prd);

  if (session) {
    session.status = 'prd_generated';
    sessions.set(sessionId, session);
  }

  return prd;
}

export function getPRD(sessionId: string): PRD | null {
  return prds.get(sessionId) || null;
}
