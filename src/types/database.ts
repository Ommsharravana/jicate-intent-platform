// Database types for Intent Interview Platform

export type SessionStatus =
  | 'not_started'
  | 'brief_submitted'
  | 'capabilities_confirmed'
  | 'interviewing'
  | 'completed'
  | 'prd_generated'
  | 'submitted'
  | 'expired';

export type Territory =
  | 'true_goal'
  | 'who_when'
  | 'current_state'
  | 'happy_path'
  | 'sad_path'
  | 'recovery'
  | 'edge_cases'
  | 'who_can_do_what'
  | 'what_they_see'
  | 'connections'
  | 'success';

export type SolutionTemplate =
  | 'generic'
  // MyJKKN Platform (JKKN Institutions)
  | 'myjkkn-module'
  | 'myjkkn-module-ai-assisted'
  | 'myjkkn-module-agentic'
  | 'myjkkn-standalone'
  | 'myjkkn-standalone-ai-assisted'
  | 'myjkkn-standalone-agentic'
  | 'myjkkn-child-app'
  | 'myjkkn-child-app-ai-assisted'
  | 'myjkkn-child-app-agentic'
  // Edu-ERP (Any Educational Institution)
  | 'edu-erp-module'
  | 'edu-erp-module-ai-assisted'
  | 'edu-erp-module-agentic'
  | 'edu-erp-standalone'
  | 'edu-erp-standalone-ai-assisted'
  | 'edu-erp-standalone-agentic'
  | 'edu-erp-child-app'
  | 'edu-erp-child-app-ai-assisted'
  | 'edu-erp-child-app-agentic'
  // JICATE Services
  | 'service-software'
  | 'service-training'
  | 'service-content';

// Service types for JICATE Services Hub
export type ServiceType = 'software' | 'training' | 'content';

// Partner status for discount pricing
export type PartnerStatus = 'standard' | 'yi' | 'alumni' | 'mou' | 'referral';

// Training program types
export type TrainingType =
  | 'assessment'
  | 'phase1_champion'
  | 'phase2_implementation'
  | 'phase3_training'
  | 'workshop'
  | 'full_journey';

// Training track (community vs corporate)
export type TrainingTrack = 'track_a' | 'track_b';

// Content order types
export type ContentOrderType =
  | 'video'
  | 'social_media'
  | 'presentation'
  | 'writing'
  | 'branding'
  | 'podcast'
  | 'package';

// AI readiness level for training
export type AIReadinessLevel = 'beginner' | 'intermediate' | 'advanced';

// Training details captured during interview
export interface TrainingDetails {
  type: TrainingType;
  track: TrainingTrack;
  participant_count: number;
  location_preference: 'on_site' | 'remote' | 'hybrid';
  scheduled_dates?: string[];
  industry_context?: string;
  ai_readiness_level: AIReadinessLevel;
  outcomes?: string[];
  special_requirements?: string;
}

// Content order details captured during interview
export interface ContentDetails {
  order_type: ContentOrderType;
  quantity: number;
  style_references?: string[];
  brand_guidelines_url?: string;
  deadline?: string;
  revision_rounds: number;
  target_audience?: string;
  distribution_channels?: string[];
  style_preference?: 'professional' | 'casual' | 'bold' | 'educational';
  language?: 'english' | 'tamil' | 'both';
}

// Institution configuration for edu-erp-* templates
export interface InstitutionConfig {
  institutionName: string;
  location: string;
  institutionType: 'university' | 'college' | 'school' | 'group' | 'other';
  institutionSize: string;
  existingSystems: string;
  roleHierarchy: string[];
  terminology: Record<string, string>;
  techPreferences: string;
  languageRequirements: string;
  qualityConstraints: string;
}

// Interview depth configuration by service type
export interface InterviewDepthConfig {
  minQuestionsPerCapability: number;
  maxQuestionsPerCapability: number;
  territories: Territory[];
  focusAreas: string[];
}

export const SERVICE_INTERVIEW_DEPTHS: Record<ServiceType, InterviewDepthConfig> = {
  software: {
    minQuestionsPerCapability: 14,
    maxQuestionsPerCapability: 20,
    territories: [
      'true_goal', 'who_when', 'current_state', 'happy_path', 'sad_path',
      'recovery', 'edge_cases', 'who_can_do_what', 'what_they_see', 'connections', 'success'
    ],
    focusAreas: ['architecture', 'security', 'integration', 'performance', 'scalability']
  },
  training: {
    minQuestionsPerCapability: 5,
    maxQuestionsPerCapability: 8,
    territories: [
      'true_goal', 'who_when', 'current_state', 'happy_path', 'sad_path',
      'recovery', 'edge_cases', 'who_can_do_what', 'what_they_see', 'connections', 'success'
    ],
    focusAreas: ['learning_outcomes', 'participant_profile', 'delivery_format', 'assessment', 'follow_up']
  },
  content: {
    minQuestionsPerCapability: 3,
    maxQuestionsPerCapability: 5,
    territories: [
      'true_goal', 'who_when', 'what_they_see', 'who_can_do_what', 'connections', 'success'
    ],
    focusAreas: ['audience', 'style', 'distribution', 'quality', 'timeline']
  }
};

export type AnswerType = 'selected' | 'custom' | 'multi_select';

// Platform user roles (stored in Supabase user_metadata.role)
// - superadmin: Full access (auto-detected for director@jkkn.ac.in)
// - jicate_admin: JICATE Admin - same as superadmin but no Dashboard tab
// - admin: Admin - can edit/manage assigned solutions
// - builder: Assigned Only - can only view assigned solutions
export type PlatformRole = 'superadmin' | 'jicate_admin' | 'admin' | 'builder';

// Super Admin email - configurable via env var, falls back to default
// Can be changed without redeploying by updating SUPER_ADMIN_EMAIL env var
export const SUPER_ADMIN_EMAIL = (process.env.SUPER_ADMIN_EMAIL || 'director@jkkn.ac.in').toLowerCase();

// Support multiple superadmin emails via comma-separated SUPER_ADMIN_EMAILS env var
const SUPER_ADMIN_EMAILS: string[] = process.env.SUPER_ADMIN_EMAILS
  ? process.env.SUPER_ADMIN_EMAILS.split(',').map(e => e.trim().toLowerCase())
  : [SUPER_ADMIN_EMAIL];

// Display names for roles
export const ROLE_DISPLAY_NAMES: Record<PlatformRole, string> = {
  superadmin: 'Super Admin',
  jicate_admin: 'JICATE Admin',
  admin: 'Admin',
  builder: 'Assigned Only',
};

// Check if email is Super Admin
export function isSuperAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  return SUPER_ADMIN_EMAILS.includes(email.toLowerCase());
}

// Get effective role (checks email for Super Admin first)
export function getEffectiveRole(email: string | undefined | null, storedRole: PlatformRole | undefined): PlatformRole {
  if (isSuperAdminEmail(email)) {
    return 'superadmin';
  }
  return storedRole || 'builder'; // Default to most restrictive
}

export interface QuestionOption {
  label: string;
  description: string;
}

export interface Agency {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  primary_color: string;
  created_at: string;
}

// Build report structure (admin-entered: what was actually built)
export interface BuildReport {
  deployment_url: string | null;
  feature_list: string;
  claude_code_output: string;
  notes: string | null;
  submitted_at: string;
}

// Validation cost tracking (FST analysis API calls)
export interface ValidationCost {
  inputTokens: number;
  outputTokens: number;
  totalCost: number;
  validatedAt: string;
}

// Follow-up question option (same format as interview)
export interface FollowUpQuestionOption {
  label: string;
  description: string;
}

// Follow-up question for validation cycle
export interface FollowUpQuestion {
  id: string;
  featureKey?: string;  // Links to original feature in specs.features (for routing answers back)
  gap: string;
  question: string;
  context: string;
  territory: string;
  options: FollowUpQuestionOption[];  // Multiple choice options like cycle 1
  allowMultiSelect?: boolean;  // True if user can select multiple options
  answer?: string;
  answeredAt?: string;
}

// Validation cycle - one round of evaluate → questions → answers
export interface ValidationCycle {
  cycleNumber: number;
  score: number;
  gaps: string[];
  questions: FollowUpQuestion[];
  createdAt: string;
  answersSubmittedAt: string | null;
}

// Iterative validation state - replaces deep_dive_questions
export interface ValidationState {
  currentScore: number;  // 0-100
  lastEvaluatedAt: string;
  cycles: ValidationCycle[];
}

// Spec version snapshot - tracks how intent evolves over validation cycles
export interface SpecVersion {
  version: number;
  snapshot: Record<string, unknown>;  // Full SolutionSpecs at this point in time
  trigger: 'initial_complete' | 'validation_cycle' | 'amendment';
  cycleNumber?: number;  // Which validation cycle triggered this snapshot
  createdAt: string;
}

// Legacy: Deep dive questions (for backward compatibility during migration)
export interface DeepDiveQuestionOption {
  label: string;
  description: string;
}

export interface DeepDiveQuestion {
  id: string;
  gap: string;
  question: string;
  context: string;
  territory: string;
  options?: DeepDiveQuestionOption[];  // Multiple choice options
  allowMultiSelect?: boolean;  // True if user can select multiple options
}

export interface DeepDiveData {
  enabled: boolean;
  enabledAt: string;
  enabledBy: string;
  questions: DeepDiveQuestion[];
  completedAt: string | null;
}

// GitHub Build Analysis - gap report comparing spec vs actual code
export interface BuildAnalysis {
  analyzedAt: string;
  repositoryUrl: string;
  repositoryOwner: string;
  repositoryName: string;
  defaultBranch: string;
  filesRead: number;
  tokensUsed: { input: number; output: number; cost: number };
  devCostEstimate?: {
    totalFiles: number;
    totalLines: number;
    estimatedOutputTokens: number;
    estimatedInputTokens: number;
    estimatedCost: number;
    breakdown: Array<{ category: string; files: number; lines: number; cost: number }>;
    assumptions: string;
  };
  report: {
    summary: string;
    specifiedNotBuilt: Array<{
      featureKey: string;
      featureName: string;
      severity: 'critical' | 'major' | 'minor';
      details: string;
    }>;
    builtNotSpecified: Array<{
      filePath: string;
      description: string;
      suggestedFeature: string;
    }>;
    partialImplementations: Array<{
      featureKey: string;
      featureName: string;
      implemented: string;
      missing: string;
      completionEstimate: number;
    }>;
    clarifyingQuestions: Array<{
      featureKey: string;
      question: string;
      reason: string;
    }>;
    techStackMatch: {
      specImplied: string[];
      actualFound: string[];
      mismatches: string[];
    };
  };
}

// Customer pricing estimate calculated from AI dev cost + multipliers
export interface PricingEstimate {
  aiDevCost: number;
  aiDevCostSource: 'build_analysis' | 'specs_estimate';
  costBreakdown: {
    interviewCost: number;       // API cost of running the interview
    validationCost: number;      // API cost of FST validation cycles
    buildAnalysisCost: number;   // API cost of analyzing the GitHub repo
    devEstimateCost: number;     // Estimated cost to develop (from code/specs)
  };
  categoryMultiplier: number;
  categoryName: string;
  complexityMultiplier: number;
  complexityFactors: string[];
  subtotal: number;
  partnerStatus: string;
  partnerDiscount: number;
  discountAmount: number;
  finalPrice: number;
  calculatedAt: string;
}

// Build learnings from ASSUMPTIONS.md analysis
export interface BuildLearning {
  id: string;
  assumption: string;
  category: 'interview_gap' | 'inference_gap' | 'irreducible';
  explanation: string;
  suggestedImprovement?: string;
}

export interface BuildLearnings {
  submittedAt: string;
  assumptionsMd: string;
  learnings: BuildLearning[];
  summary: {
    interviewGaps: number;
    inferenceGaps: number;
    irreducible: number;
  };
  cost?: { inputTokens: number; outputTokens: number; totalCost: number };
}

export interface Solution {
  id: string;
  agency_id: string;
  name: string;
  client_name: string | null;
  client_email: string | null;
  client_phone: string | null;
  client_user_id: string | null;
  slug: string;
  template: SolutionTemplate;
  status: 'active' | 'completed' | 'expired' | 'archived';
  build_report: BuildReport | null;
  validation_report: string | null;
  repository_url: string | null;
  client_website: string | null;
  client_company_context: string | null;
  build_analysis: BuildAnalysis | null;
  validation_cost?: ValidationCost | null; // Cost from FST validation analysis
  spec_amendments: string | null; // Changes/additions after initial interview
  validation_state?: ValidationState | null; // Iterative validation state (score, cycles, questions)
  spec_versions?: SpecVersion[]; // History of spec snapshots for tracking intent evolution
  deep_dive_questions?: DeepDiveData | null; // Legacy: deep dive questions (deprecated)
  builder_user_id: string | null; // Legacy: single builder (kept for backward compatibility)
  builder_user_ids?: string[]; // Multiple assigned builders (from junction table)
  builder_emails?: string[]; // Builder emails for display
  institution_config?: InstitutionConfig | null; // For edu-erp-* templates
  force_agentic?: boolean; // Force agentic interview questions for generic/service templates
  pricing_estimate?: PricingEstimate | null; // Customer pricing calculated from AI dev cost
  build_learnings?: BuildLearnings | null; // Learnings from ASSUMPTIONS.md analysis
  created_at: string;
  agency?: Agency;
  // Service type fields
  service_type: ServiceType;
  estimated_questions_min: number;
  estimated_questions_max: number;
}

// Junction table for many-to-many builder assignments
export interface SolutionBuilderAssignment {
  solution_id: string;
  builder_user_id: string;
  assigned_at: string;
}

// User context captured before interview starts
export type TechnicalLevel = 'non_technical' | 'somewhat_technical' | 'developer';
export type UserRole = 'business_owner' | 'manager' | 'end_user' | 'developer';
export type Audience = 'myself' | 'my_team' | 'my_customers';

// Software template context
export interface SoftwareUserContext {
  technical_level: TechnicalLevel;
  role: UserRole;
  audience: Audience;
}

// Training template context
export interface TrainingUserContext {
  participant_count: '1_10' | '10_50' | '50_200' | '200_plus';
  format: 'in_person' | 'online_live' | 'self_paced' | 'hybrid';
  ai_readiness: 'never_used' | 'basic' | 'familiar' | 'advanced';
  selectedProblems?: string[];
}

// Content template context
export interface ContentUserContext {
  content_type: 'educational' | 'marketing' | 'technical' | 'creative';
  quantity: 'single' | 'campaign' | 'ongoing';
  timeline: 'asap' | 'within_month' | 'flexible';
  selectedProblems?: string[];
}

// Union type for all contexts
export type UserContext = SoftwareUserContext | TrainingUserContext | ContentUserContext;

export interface Session {
  id: string;
  solution_id: string;
  visitor_id: string;
  session_token: string | null;
  status: SessionStatus;
  brief: string | null;
  brief_word_count: number | null;
  current_capability_id: string | null;
  current_question_index: number;
  total_questions: number;
  answered_questions: number;
  agent_state: Record<string, unknown>;
  interview_round: number;
  user_context: UserContext | null;
  started_at: string | null;
  completed_at: string | null;
  submitted_at: string | null;
  last_active_at: string;
  solution?: Solution;
  capabilities?: Capability[];
  questions?: Question[];
  // Service-specific fields
  service_type: ServiceType;
  training_details?: TrainingDetails | null;
  content_details?: ContentDetails | null;
  // Partner pricing
  partner_status: PartnerStatus;
  partner_discount: number;
  base_price?: number | null;
  final_price?: number | null;
}

export interface Capability {
  id: string;
  session_id: string;
  name: string;
  description: string | null;
  user_type: string | null;
  order_index: number;
  status: 'pending' | 'in_progress' | 'completed';
  question_count: number;
  answered_count: number;
}

export interface Question {
  id: string;
  session_id: string;
  capability_id: string;
  territory: Territory;
  question_text: string;
  options: QuestionOption[];
  answer: string | null;
  answer_type: AnswerType | null;
  custom_text: string | null;
  order_index: number;
  created_at: string;
  answered_at: string | null;
  capability?: Capability;
}

export interface PRD {
  id: string;
  session_id: string;
  content: string;
  version: number;
  generation_time_ms: number | null;
  generated_at: string;
  submitted_at: string | null;
}
// API Response types
export interface SolutionResponse {
  solution: Solution;
  session: Session | null;
}

export interface BriefResponse {
  session_id: string;
  capabilities: Capability[];
  estimated_questions: number;
}

export interface QuestionResponse {
  question: Question;
  progress: {
    capability: string;
    question_number: number;
    total_in_capability: number;
    overall_percent: number;
  };
  prev_question_id: string | null;
}

export interface AnswerResponse {
  saved: boolean;
  next_question: Question | null;
  progress: {
    overall_percent: number;
    capability_complete: boolean;
  };
  interview_complete: boolean;
}

// Notification logging types
export type NotificationChannel = 'email' | 'whatsapp';
export type NotificationRecipientType = 'client' | 'admin';
export type NotificationStatus = 'pending' | 'sent' | 'delivered' | 'bounced' | 'failed' | 'complained' | 'skipped';

export interface NotificationLog {
  id: string;
  solution_id: string;
  event: string;
  channel: NotificationChannel;
  recipient_type: NotificationRecipientType;
  recipient: string;
  status: NotificationStatus;
  subject: string | null;
  message_preview: string | null;
  external_id: string | null;
  error_message: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  delivered_at: string | null;
  updated_at: string;
}

export interface NotificationCounts {
  email_sent: number;
  email_failed: number;
  whatsapp_sent: number;
  whatsapp_failed: number;
  total: number;
}

// === Closed-Loop Lifecycle Types ===

export type BuildJobStatus = 'pending' | 'building' | 'completed' | 'failed' | 'cancelled';

export interface BuildJob {
  id: string;
  solution_id: string;
  status: BuildJobStatus;
  worker_id: string | null;
  repo_url: string | null;
  repo_owner: string;
  repo_name: string | null;
  build_log: string | null;
  build_spec: string | null;
  commit_sha: string | null;
  retry_count: number;
  error: string | null;
  preview_url: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ComplianceStatus = 'match' | 'partial' | 'missing' | 'extra' | 'wont_fix';
export type ComplianceSeverity = 'critical' | 'major' | 'minor';

export interface ComplianceReport {
  id: string;
  solution_id: string;
  build_job_id: string | null;
  repo_url: string;
  repo_commit_sha: string | null;
  score: number | null;
  total_items: number;
  matched_items: number;
  partial_items: number;
  missing_items: number;
  extra_items: number;
  report_data: Record<string, unknown>;
  amendments_sent: boolean;
  created_at: string;
}

export interface ComplianceItem {
  id: string;
  report_id: string;
  feature_key: string;
  feature_name: string;
  territory: string | null;
  spec_summary: string;
  code_summary: string | null;
  status: ComplianceStatus;
  severity: ComplianceSeverity | null;
  amendment_question: string | null;
  amendment_options: Record<string, unknown> | null;
  details: string | null;
  created_at: string;
}

export type ReviewStatus = 'pending' | 'in_progress' | 'completed';
export type ReviewVerdict = 'approved' | 'needs_changes';
export type FeedbackType = 'fix' | 'new_requirement';

export interface ClientReview {
  id: string;
  solution_id: string;
  status: ReviewStatus;
  preview_url: string | null;
  review_data: Record<string, unknown>;
  approved_count: number;
  needs_changes_count: number;
  created_at: string;
  completed_at: string | null;
}

export interface ClientReviewItem {
  id: string;
  review_id: string;
  feature_key: string;
  feature_name: string;
  spec_summary: string;
  verdict: ReviewVerdict | null;
  feedback_type: FeedbackType | null;
  comment: string | null;
  created_at: string;
}

export type LearningCategory = 'interview_gap' | 'inference_gap' | 'pattern';
export type LearningStatus = 'pending' | 'active' | 'dismissed';

export interface InterviewLearning {
  id: string;
  source_solution_id: string | null;
  source_report_id: string | null;
  category: LearningCategory;
  pattern: string;
  template: string | null;
  territory: string | null;
  suggested_question: string | null;
  suggested_options: Record<string, unknown> | null;
  occurrences: number;
  affected_solutions: string[];
  status: LearningStatus;
  created_at: string;
  updated_at: string;
}

export interface WorkerHeartbeat {
  id: string;
  last_seen: string;
  hostname: string | null;
  status: 'idle' | 'building' | 'offline';
}
