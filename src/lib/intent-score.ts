// Intent Score Calculator
// Measures how well user intent has been captured for buildable action

import type { Session, Capability, Question, Territory } from '@/types/database';

// Territory weights for capture completeness
const TERRITORY_WEIGHTS: Record<Territory, number> = {
  true_goal: 15,
  who_when: 15,
  happy_path: 20,
  sad_path: 15,
  permissions: 10,
  data_needs: 10,
  success_metrics: 15,
  // Additional territories (if used)
  current_state: 0,
  recovery: 0,
  edge_cases: 0,
  connections: 0,
};

// Validation checkpoints
const VALIDATION_CHECKPOINTS = [
  { id: 'brief_reviewed', label: 'Brief provided', weight: 20 },
  { id: 'capabilities_confirmed', label: 'Features confirmed', weight: 25 },
  { id: 'questions_completed', label: 'All questions answered', weight: 30 },
  { id: 'custom_answers', label: 'Detailed custom answers', weight: 15 },
  { id: 'no_skipped', label: 'No skipped questions', weight: 10 },
];

// Buildability factors
const BUILDABILITY_FACTORS = [
  { id: 'user_types_defined', label: 'User types defined', weight: 20 },
  { id: 'happy_paths_clear', label: 'Core flows documented', weight: 25 },
  { id: 'error_handling', label: 'Error handling specified', weight: 20 },
  { id: 'permissions_clear', label: 'Access rules defined', weight: 15 },
  { id: 'success_criteria', label: 'Success metrics set', weight: 20 },
];

export interface TerritoryScore {
  territory: Territory;
  label: string;
  weight: number;
  answered: number;
  total: number;
  score: number;
  status: 'complete' | 'partial' | 'missing';
}

export interface ValidationCheckpoint {
  id: string;
  label: string;
  weight: number;
  passed: boolean;
}

export interface BuildabilityFactor {
  id: string;
  label: string;
  weight: number;
  score: number;
  gaps: string[];
}

export interface IntentScore {
  // Level 1: Capture Completeness
  captureScore: number;
  territories: TerritoryScore[];

  // Level 2: Validation Quality
  validationScore: number;
  checkpoints: ValidationCheckpoint[];

  // Level 3: Buildability
  buildabilityScore: number;
  factors: BuildabilityFactor[];
  remainingQuestions: string[];

  // Overall
  overallScore: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  readiness: 'ready' | 'needs_work' | 'not_ready';
  summary: string;
}

const TERRITORY_LABELS: Record<Territory, string> = {
  true_goal: 'True Goal',
  who_when: 'Who & When',
  current_state: 'Current State',
  happy_path: 'Happy Path',
  sad_path: 'Error Handling',
  recovery: 'Recovery',
  edge_cases: 'Edge Cases',
  permissions: 'Permissions',
  data_needs: 'Data Needs',
  connections: 'Connections',
  success_metrics: 'Success Metrics',
};

export function calculateIntentScore(
  session: Session,
  capabilities: Capability[],
  questions: Question[]
): IntentScore {
  // ===== LEVEL 1: CAPTURE COMPLETENESS =====
  const territories = calculateTerritoryScores(questions);
  const totalTerritoryWeight = territories.reduce((sum, t) => sum + t.weight, 0);
  const captureScore = totalTerritoryWeight > 0
    ? territories.reduce((sum, t) => sum + (t.score * t.weight), 0) / totalTerritoryWeight
    : 0;

  // ===== LEVEL 2: VALIDATION QUALITY =====
  const checkpoints = calculateValidationCheckpoints(session, capabilities, questions);
  const totalCheckpointWeight = checkpoints.reduce((sum, c) => sum + c.weight, 0);
  const validationScore = totalCheckpointWeight > 0
    ? (checkpoints.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0) / totalCheckpointWeight) * 100
    : 0;

  // ===== LEVEL 3: BUILDABILITY =====
  const { factors, remainingQuestions } = calculateBuildability(capabilities, questions);
  const totalFactorWeight = factors.reduce((sum, f) => sum + f.weight, 0);
  const buildabilityScore = totalFactorWeight > 0
    ? factors.reduce((sum, f) => sum + (f.score * f.weight), 0) / totalFactorWeight
    : 0;

  // ===== OVERALL SCORE =====
  // Weighted: Capture 40%, Validation 30%, Buildability 30%
  const overallScore = Math.round(
    (captureScore * 0.4) + (validationScore * 0.3) + (buildabilityScore * 0.3)
  );

  // Determine grade and readiness
  const grade = getGrade(overallScore);
  const readiness = getReadiness(overallScore);
  const summary = getSummary(overallScore, remainingQuestions.length);

  return {
    captureScore: Math.round(captureScore),
    territories,
    validationScore: Math.round(validationScore),
    checkpoints,
    buildabilityScore: Math.round(buildabilityScore),
    factors,
    remainingQuestions,
    overallScore,
    grade,
    readiness,
    summary,
  };
}

function calculateTerritoryScores(questions: Question[]): TerritoryScore[] {
  const territoryCounts: Record<string, { answered: number; total: number }> = {};

  // Count questions per territory
  questions.forEach(q => {
    if (!territoryCounts[q.territory]) {
      territoryCounts[q.territory] = { answered: 0, total: 0 };
    }
    territoryCounts[q.territory].total++;
    if (q.answered_at) {
      territoryCounts[q.territory].answered++;
    }
  });

  // Calculate scores for each territory
  return Object.entries(territoryCounts).map(([territory, counts]) => {
    const t = territory as Territory;
    const weight = TERRITORY_WEIGHTS[t] || 10;
    const score = counts.total > 0 ? (counts.answered / counts.total) * 100 : 0;

    let status: 'complete' | 'partial' | 'missing' = 'missing';
    if (score === 100) status = 'complete';
    else if (score > 0) status = 'partial';

    return {
      territory: t,
      label: TERRITORY_LABELS[t] || territory,
      weight,
      answered: counts.answered,
      total: counts.total,
      score,
      status,
    };
  });
}

function calculateValidationCheckpoints(
  session: Session,
  capabilities: Capability[],
  questions: Question[]
): ValidationCheckpoint[] {
  const answeredQuestions = questions.filter(q => q.answered_at);
  const customAnswers = questions.filter(q => q.answer_type === 'custom' || q.custom_text);

  // Check if capabilities have been confirmed (questions exist means they were confirmed)
  const capabilitiesConfirmed = capabilities.length > 0 && questions.length > 0;

  return [
    {
      id: 'brief_reviewed',
      label: 'Brief provided',
      weight: 20,
      passed: !!session.brief && session.brief.length >= 50,
    },
    {
      id: 'capabilities_confirmed',
      label: 'Features confirmed',
      weight: 25,
      passed: capabilitiesConfirmed,
    },
    {
      id: 'questions_completed',
      label: 'All questions answered',
      weight: 30,
      passed: answeredQuestions.length === questions.length && questions.length > 0,
    },
    {
      id: 'custom_answers',
      label: 'Detailed custom answers',
      weight: 15,
      // Need at least 20% custom answers, but only if there are questions
      passed: questions.length > 0 && customAnswers.length >= Math.floor(questions.length * 0.2),
    },
    {
      id: 'no_skipped',
      label: 'No skipped questions',
      weight: 10,
      // Only passes if there are questions AND all are answered
      passed: questions.length > 0 && answeredQuestions.length === questions.length,
    },
  ];
}

function calculateBuildability(
  capabilities: Capability[],
  questions: Question[]
): { factors: BuildabilityFactor[]; remainingQuestions: string[] } {
  const remainingQuestions: string[] = [];

  // Check user types
  const whoWhenQuestions = questions.filter(q => q.territory === 'who_when');
  const whoWhenAnswered = whoWhenQuestions.filter(q => q.answered_at);
  const userTypeScore = whoWhenQuestions.length > 0
    ? (whoWhenAnswered.length / whoWhenQuestions.length) * 100
    : 0;
  if (userTypeScore < 100) {
    remainingQuestions.push('Who will use each feature?');
  }

  // Check happy paths
  const happyPathQuestions = questions.filter(q => q.territory === 'happy_path');
  const happyPathAnswered = happyPathQuestions.filter(q => q.answered_at);
  const happyPathScore = happyPathQuestions.length > 0
    ? (happyPathAnswered.length / happyPathQuestions.length) * 100
    : 0;
  if (happyPathScore < 100) {
    remainingQuestions.push('What is the main flow for each feature?');
  }

  // Check error handling
  const sadPathQuestions = questions.filter(q => q.territory === 'sad_path');
  const sadPathAnswered = sadPathQuestions.filter(q => q.answered_at);
  const errorScore = sadPathQuestions.length > 0
    ? (sadPathAnswered.length / sadPathQuestions.length) * 100
    : 0;
  if (errorScore < 100) {
    remainingQuestions.push('What happens when something fails?');
  }

  // Check permissions
  const permQuestions = questions.filter(q => q.territory === 'permissions');
  const permAnswered = permQuestions.filter(q => q.answered_at);
  const permScore = permQuestions.length > 0
    ? (permAnswered.length / permQuestions.length) * 100
    : 0;
  if (permScore < 100) {
    remainingQuestions.push('Who can access each feature?');
  }

  // Check success metrics (using true_goal as proxy since success_metrics might not be used)
  const goalQuestions = questions.filter(q => q.territory === 'true_goal' || q.territory === 'success_metrics');
  const goalAnswered = goalQuestions.filter(q => q.answered_at);
  const successScore = goalQuestions.length > 0
    ? (goalAnswered.length / goalQuestions.length) * 100
    : 0;
  if (successScore < 100) {
    remainingQuestions.push('How will you measure success?');
  }

  const factors: BuildabilityFactor[] = [
    {
      id: 'user_types_defined',
      label: 'User types defined',
      weight: 20,
      score: userTypeScore,
      gaps: userTypeScore < 100 ? ['Define who uses each feature'] : [],
    },
    {
      id: 'happy_paths_clear',
      label: 'Core flows documented',
      weight: 25,
      score: happyPathScore,
      gaps: happyPathScore < 100 ? ['Document the main user journey'] : [],
    },
    {
      id: 'error_handling',
      label: 'Error handling specified',
      weight: 20,
      score: errorScore,
      gaps: errorScore < 100 ? ['Specify what happens on failure'] : [],
    },
    {
      id: 'permissions_clear',
      label: 'Access rules defined',
      weight: 15,
      score: permScore,
      gaps: permScore < 100 ? ['Define who can do what'] : [],
    },
    {
      id: 'success_criteria',
      label: 'Success metrics set',
      weight: 20,
      score: successScore,
      gaps: successScore < 100 ? ['Define how success is measured'] : [],
    },
  ];

  return { factors, remainingQuestions };
}

function getGrade(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

function getReadiness(score: number): 'ready' | 'needs_work' | 'not_ready' {
  if (score >= 85) return 'ready';
  if (score >= 60) return 'needs_work';
  return 'not_ready';
}

function getSummary(score: number, remainingQuestions: number): string {
  if (score >= 90) {
    return 'Excellent! This specification is ready for development.';
  }
  if (score >= 80) {
    return 'Good coverage. A developer can start with minor clarifications.';
  }
  if (score >= 70) {
    return `Decent progress. ${remainingQuestions} area${remainingQuestions === 1 ? '' : 's'} need more detail.`;
  }
  if (score >= 60) {
    return 'Basic requirements captured. Needs another round of questions.';
  }
  return 'Too many gaps. Complete the interview before building.';
}
