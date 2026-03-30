'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ROLE_DISPLAY_NAMES, SUPER_ADMIN_EMAIL, type NotificationLog, type NotificationCounts, type ComplianceItem } from '@/types/database';
import { detectProjectDomain, getDomainPromptFragment, detectOperationalNeeds, buildOperationalDefaultsSection } from '@/lib/build-prompt-utils';
import BuildValidatePanel from '@/components/admin/BuildValidatePanel';
import BuildProgress from '@/components/admin/BuildProgress';
import ComplianceReport from '@/components/admin/ComplianceReport';
import AmendmentEditor from '@/components/admin/AmendmentEditor';
import ClientReviewStatus from '@/components/admin/ClientReviewStatus';
import LearningDashboard from '@/components/admin/LearningDashboard';

// Compose template string from picker parts
function composeTemplate(platform: string, architecture: string, aiLevel: string): string {
  if (['generic', 'service-software', 'service-training', 'service-content'].includes(platform)) {
    return platform;
  }
  const base = `${platform}-${architecture}`;
  if (aiLevel === 'standard') return base;
  return `${base}-${aiLevel}`;
}

// Decompose template string back into picker parts (for edit modal)
function decomposeTemplate(template: string): { platform: string; architecture: string; aiLevel: string } {
  if (['generic', 'service-software', 'service-training', 'service-content'].includes(template)) {
    return { platform: template, architecture: 'module', aiLevel: 'agentic' };
  }
  const prefix = template.startsWith('edu-erp-') ? 'edu-erp' : template.startsWith('myjkkn-') ? 'myjkkn' : 'generic';
  const rest = template.slice(prefix.length + 1);
  if (rest.endsWith('-agentic')) return { platform: prefix, architecture: rest.replace(/-agentic$/, ''), aiLevel: 'agentic' };
  if (rest.endsWith('-ai-assisted')) return { platform: prefix, architecture: rest.replace(/-ai-assisted$/, ''), aiLevel: 'ai-assisted' };
  return { platform: prefix, architecture: rest, aiLevel: 'standard' };
}

// Platform descriptions for the picker
const PLATFORM_DESCRIPTIONS: Record<string, string> = {
  'generic': 'Standard interview for any solution',
  'service-software': 'Full deep interview for custom software (60-100 questions)',
  'service-training': 'Focused interview for AI training programs (20-30 questions)',
  'service-content': 'Quick interview for content/media orders (10-15 questions)',
  'myjkkn': 'Interview for a MyJKKN platform solution. Uses JKKN terminology, roles, and module context.',
  'edu-erp': 'Interview for an AI agentic ERP at any institution. Cross-references our module catalog.',
};

interface Agency {
  id: string;
  name: string;
  slug: string;
}

interface PlatformUser {
  id: string;
  email: string;
  role: 'superadmin' | 'jicate_admin' | 'admin' | 'builder';
}

interface Builder {
  id: string;
  email: string;
  role: 'superadmin' | 'jicate_admin' | 'admin' | 'builder';
  created_at: string;
  last_sign_in_at: string | null;
  assigned_solutions: number;
}

// Role hierarchy: superadmin > jicate_admin > admin > builder
// - superadmin: Full platform access (only director@jkkn.ac.in)
// - jicate_admin: JICATE Admin - like superadmin but no Dashboard tab
// - admin: Admin - can edit/manage assigned solutions
// - builder: Assigned Only - can only view assigned solutions
type UserRole = 'superadmin' | 'jicate_admin' | 'admin' | 'builder';
type AdminTab = 'solutions' | 'builders' | 'dashboard' | 'learning';

// Helper to check if user is Super Admin
const isSuperAdmin = (role: UserRole) => role === 'superadmin';
// Helper to check if user is JICATE Admin or Super Admin (can manage builders, create clients)
const isJicateAdminOrAbove = (role: UserRole) => role === 'superadmin' || role === 'jicate_admin';
// Helper to check if user sees all solutions (not just assigned)
const seesAllSolutions = (role: UserRole) => role === 'superadmin' || role === 'jicate_admin';
// Helper to check if user has Admin access (admin, jicate_admin, or superadmin)
const hasFullAccess = (role: UserRole) => role === 'superadmin' || role === 'jicate_admin' || role === 'admin';

interface SolutionSpecs {
  totalQuestions: number;
  status: string;
  featuresCount: number;
  coveragePercent: number;
  hasFakeFeatures: boolean;
}

interface Session {
  id: string;
  status: string;
  brief: string | null;
  answered_questions: number;
  total_questions: number;
  started_at: string | null;
  completed_at: string | null;
}

interface ApiCost {
  inputTokens: number;
  outputTokens: number;
  totalCost: number;
}

// Validation cycle tracking
interface ValidationCycle {
  cycleNumber: number;
  score: number;
  gaps: string[];
  questions: { id: string; answer?: string }[];
  createdAt: string;
  answersSubmittedAt: string | null;
}

interface ValidationState {
  currentScore: number;
  lastEvaluatedAt: string;
  cycles: ValidationCycle[];
}

interface Solution {
  id: string;
  name: string;
  slug: string;
  client_name: string | null;
  client_email: string | null;
  client_phone: string | null;
  status: string;
  template?: string;
  created_at: string;
  agency?: Agency;
  session?: Session | null;
  specs?: SolutionSpecs | null;
  apiCost?: ApiCost | null;
  validationCost?: ApiCost | null; // Cost from FST validation
  validation_state?: ValidationState | null; // Iterative validation cycles
  build_report?: Record<string, unknown> | null;
  validation_report?: string | null;
  spec_amendments?: string | null;
  builder_user_id?: string | null; // Legacy single builder
  builder_user_ids?: string[]; // Multiple builders (many-to-many)
  institution_config?: {
    institutionName: string;
    location: string;
    institutionType: string;
    institutionSize: string;
    existingSystems: string;
    roleHierarchy: string[];
    terminology: Record<string, string>;
    techPreferences: string;
    languageRequirements: string;
    qualityConstraints: string;
  } | null;
  force_agentic?: boolean;
  repository_url?: string | null;
  client_website?: string | null;
  client_company_context?: string | null;
  pricing_estimate?: {
    aiDevCost: number;
    aiDevCostSource: 'build_analysis' | 'specs_estimate';
    costBreakdown?: {
      interviewCost: number;
      validationCost: number;
      buildAnalysisCost: number;
      devEstimateCost: number;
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
  } | null;
  build_analysis?: {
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
      specifiedNotBuilt: Array<{ featureKey: string; featureName: string; severity: string; details: string }>;
      builtNotSpecified: Array<{ filePath: string; description: string; suggestedFeature: string }>;
      partialImplementations: Array<{ featureKey: string; featureName: string; implemented: string; missing: string; completionEstimate: number }>;
      clarifyingQuestions: Array<{ featureKey: string; question: string; reason: string }>;
      techStackMatch: { specImplied: string[]; actualFound: string[]; mismatches: string[] };
    };
  } | null;
  build_learnings?: {
    submittedAt: string;
    learnings: Array<{ id: string; assumption: string; category: string; explanation: string; suggestedImprovement?: string }>;
    summary: { interviewGaps: number; inferenceGaps: number; irreducible: number };
  } | null;
}

type ModalMode = 'create' | 'edit' | 'view' | 'delete' | 'credentials' | 'validate' | 'build' | 'validation' | 'assign_builder' | 'create_builder' | 'delete_builder' | 'builder_credentials' | 'manage_builder_clients' | 'learnings' | 'comms' | 'build-validate' | 'build-progress' | 'compliance' | 'amendment-editor' | 'review-status' | null;

interface BuildPromptGap {
  id: string;
  category: 'ambiguity' | 'missing_decision' | 'assumption' | 'contradiction';
  title: string;
  detail: string;
  suggestedDefault: string;
  severity: 'critical' | 'important' | 'minor';
}

interface ClientCredentials {
  email: string;
  password: string;
  loginUrl: string;
}

interface TerritoryCoverage {
  covered: number;
  total: number;
  percentage: number;
}

interface ValidationResult {
  coverage: {
    overall: number;
    byTerritory: Record<string, TerritoryCoverage>;
    byFeature: Record<string, { covered: string[]; missing: string[] }>;
    gaps: string[];
  };
  validation?: {
    intentCaptureScore: number;
    verdict: 'READY' | 'NEEDS_WORK' | 'INSUFFICIENT';
    verdictReason: string;
    territoryAnalysis?: Record<string, { status: string; notes: string }>;
    criticalGaps?: string[];
    ambiguityRisks?: string[];
    recommendations?: string[];
    strengthAreas?: string[];
  };
}

// Per-feature territories (11) — used in heatmap and coverage scoring
const TERRITORY_NAMES: Record<string, string> = {
  true_goal: 'True Goal',
  who_when: 'Who & When',
  current_state: 'Current State',
  happy_path: 'Happy Path',
  sad_path: 'Sad Path',
  recovery: 'Recovery',
  edge_cases: 'Edge Cases',
  who_can_do_what: 'Permissions',
  what_they_see: 'UI/Data',
  connections: 'Connections',
  success: 'Success Criteria',
};


// --- Tech Decision Extraction & Smart Defaults ---

interface TechDecisions {
  techStack: string;
  paymentProvider: string;
  authMethod: string;
  hosting: string;
  expectedScale: string;
  thirdPartyServices: string[];
  compliance: string;
  buildApproach: string;
}

function extractTechDecisions(specsJson: string): Partial<TechDecisions> {
  try {
    const specs = JSON.parse(specsJson);
    const systemIntegration = specs.features?.system_integration;
    if (!systemIntegration?.territories?.tech_decisions?.questions) return {};

    const decisions: Partial<TechDecisions> = {};
    for (const qa of systemIntegration.territories.tech_decisions.questions) {
      const q = (qa.question || qa.q || '').toLowerCase();
      const a = qa.answer || qa.a || '';

      if (q.includes('technology') || q.includes('tech stack') || q.includes('preferred technology'))
        decisions.techStack = a;
      else if (q.includes('payment'))
        decisions.paymentProvider = a;
      else if (q.includes('log in') || q.includes('authentication') || q.includes('login'))
        decisions.authMethod = a;
      else if (q.includes('hosted') || q.includes('hosting') || q.includes('data location'))
        decisions.hosting = a;
      else if (q.includes('how many') || q.includes('scale') || q.includes('people will use'))
        decisions.expectedScale = a;
      else if (q.includes('external services') || q.includes('third-party') || q.includes('connect with'))
        decisions.thirdPartyServices = a.split(',').map((s: string) => s.trim());
      else if (q.includes('compliance') || q.includes('security') || q.includes('data rules'))
        decisions.compliance = a;
      else if (q.includes('priority') || q.includes('first version') || q.includes('build approach'))
        decisions.buildApproach = a;
    }
    return decisions;
  } catch {
    return {};
  }
}

function getSmartDefaults(template: string, brief: string): TechDecisions {
  const isIndia = /india|₹|rupee|inr|upi|aadhaar|tamil|hindi|jkkn|chennai|mumbai|delhi|bangalore|kolkata/i.test(brief);
  const hasPayments = /payment|billing|purchase|token|wallet|subscription|fee|donate|checkout|cart|order/i.test(brief);
  const hasBiometrics = /biometric|face|aadhaar|fingerprint|iris|facial/i.test(brief);
  const hasMessaging = /whatsapp|sms|notification|alert|message/i.test(brief);

  return {
    techStack: 'Next.js 16.2 (App Router), TypeScript, Tailwind CSS, shadcn/ui',
    paymentProvider: !hasPayments ? 'None needed'
      : isIndia ? 'Razorpay (UPI, cards, net banking — India-optimized)'
      : 'Stripe (global payments)',
    authMethod: hasBiometrics ? 'Phone OTP + biometric verification'
      : isIndia ? 'Phone OTP (primary) + email/password (fallback)'
      : 'Email/password + Google social login',
    hosting: template.startsWith('edu-erp-') ? 'Vercel + Supabase (cloud-managed, auto-scaling)'
      : 'Vercel + Supabase (cloud-managed)',
    expectedScale: 'Medium (500-5,000 users)',
    thirdPartyServices: [
      ...(hasMessaging && isIndia ? ['MSG91 for SMS'] : hasMessaging ? ['Twilio for SMS'] : []),
      ...(hasMessaging && /whatsapp/i.test(brief) ? ['WhatsApp Business API'] : []),
    ],
    compliance: 'Standard security (SSL, encrypted passwords, RLS)',
    buildApproach: 'Working prototype first, polish in subsequent iterations',
  };
}

function resolveTechDecisions(specsJson: string, template: string, brief: string): TechDecisions {
  const extracted = extractTechDecisions(specsJson);
  const defaults = getSmartDefaults(template, brief);
  return {
    techStack: extracted.techStack || defaults.techStack,
    paymentProvider: extracted.paymentProvider || defaults.paymentProvider,
    authMethod: extracted.authMethod || defaults.authMethod,
    hosting: extracted.hosting || defaults.hosting,
    expectedScale: extracted.expectedScale || defaults.expectedScale,
    thirdPartyServices: extracted.thirdPartyServices?.length ? extracted.thirdPartyServices : defaults.thirdPartyServices,
    compliance: extracted.compliance || defaults.compliance,
    buildApproach: extracted.buildApproach || defaults.buildApproach,
  };
}

function buildTechDecisionsSection(resolved: TechDecisions, hasClientInput: boolean): string {
  return `\n## TECH DECISIONS${hasClientInput ? '' : ' (Smart Defaults — client did not specify)'}

These implementation decisions were ${hasClientInput ? 'captured during the interview' : 'auto-determined based on the project brief'}. ${!hasClientInput ? 'Override any that don\'t fit in ASSUMPTIONS.md.' : ''}

| Decision | Value |
|----------|-------|
| Tech Stack | ${resolved.techStack} |
| Payment Provider | ${resolved.paymentProvider} |
| Authentication | ${resolved.authMethod} |
| Hosting | ${resolved.hosting} |
| Expected Scale | ${resolved.expectedScale} |
| Third-Party Services | ${resolved.thirdPartyServices.length > 0 ? resolved.thirdPartyServices.join(', ') : 'None specified'} |
| Compliance | ${resolved.compliance} |
| Build Approach | ${resolved.buildApproach} |
`;
}

// --- Integration Strategy: detect third-party services from spec and add production integration instructions ---

interface DetectedIntegration {
  service: string;
  category: string;
  envVars: { key: string; description: string }[];
  instructions: string;
}

const INTEGRATION_PATTERNS: {
  pattern: RegExp;
  service: string;
  category: string;
  envVars: { key: string; description: string }[];
  instructions: string;
}[] = [
  // Payments
  { pattern: /razorpay/i, service: 'Razorpay', category: 'Payments',
    envVars: [{ key: 'RAZORPAY_KEY_ID', description: 'Razorpay API Key ID' }, { key: 'RAZORPAY_KEY_SECRET', description: 'Razorpay API Secret' }, { key: 'RAZORPAY_WEBHOOK_SECRET', description: 'Razorpay webhook signature verification secret' }],
    instructions: 'Use Razorpay Node SDK (@razorpay/razorpay). Create PaymentService with: createOrder(), verifyPayment(), handleWebhook(), refund(). Implement webhook endpoint for payment.captured, payment.failed, refund.processed events. Use test mode keys for development. Handle UPI, cards, net banking, wallets.' },
  { pattern: /stripe/i, service: 'Stripe', category: 'Payments',
    envVars: [{ key: 'STRIPE_SECRET_KEY', description: 'Stripe secret key' }, { key: 'STRIPE_PUBLISHABLE_KEY', description: 'Stripe publishable key (client-side)' }, { key: 'STRIPE_WEBHOOK_SECRET', description: 'Stripe webhook endpoint secret' }],
    instructions: 'Use Stripe Node SDK (stripe). Create PaymentService with: createPaymentIntent(), createCheckoutSession(), handleWebhook(), refund(). Implement webhook endpoint for checkout.session.completed, payment_intent.succeeded, payment_intent.payment_failed. Use test mode keys for development.' },
  { pattern: /\bupi\b/i, service: 'UPI Payments', category: 'Payments',
    envVars: [{ key: 'UPI_GATEWAY_KEY', description: 'UPI payment gateway API key (via Razorpay/PhonePe/Paytm)' }],
    instructions: 'UPI is typically handled through Razorpay, PhonePe, or Paytm payment gateways. Create UPI-specific payment flow: generate UPI intent link, QR code display, payment status polling. Handle UPI collect request and VPA validation.' },
  // SMS & Messaging
  { pattern: /msg91/i, service: 'MSG91', category: 'SMS/OTP',
    envVars: [{ key: 'MSG91_AUTH_KEY', description: 'MSG91 authentication key' }, { key: 'MSG91_SENDER_ID', description: 'MSG91 sender ID (6 chars)' }, { key: 'MSG91_TEMPLATE_ID', description: 'MSG91 DLT-approved template ID' }],
    instructions: 'Use MSG91 REST API for OTP and transactional SMS. Create SMSService with: sendOTP(), verifyOTP(), sendTransactional(). India requires DLT registration — templates must be pre-approved. Use MSG91 SendOTP widget for frontend OTP flows.' },
  { pattern: /twilio/i, service: 'Twilio', category: 'SMS/OTP',
    envVars: [{ key: 'TWILIO_ACCOUNT_SID', description: 'Twilio Account SID' }, { key: 'TWILIO_AUTH_TOKEN', description: 'Twilio Auth Token' }, { key: 'TWILIO_PHONE_NUMBER', description: 'Twilio phone number for sending' }],
    instructions: 'Use Twilio Node SDK (twilio). Create SMSService with: sendSMS(), sendOTP() via Twilio Verify API, verifyOTP(). Handle delivery status callbacks.' },
  { pattern: /whatsapp/i, service: 'WhatsApp Business API', category: 'Messaging',
    envVars: [{ key: 'WHATSAPP_API_TOKEN', description: 'WhatsApp Business API token' }, { key: 'WHATSAPP_PHONE_NUMBER_ID', description: 'WhatsApp Business phone number ID' }, { key: 'WHATSAPP_WEBHOOK_VERIFY_TOKEN', description: 'Webhook verification token' }],
    instructions: 'Use WhatsApp Cloud API (Meta Business Platform). Create WhatsAppService with: sendTemplate(), sendText(), sendMedia(), handleWebhook(). Templates must be pre-approved by Meta. Implement webhook for incoming messages and delivery receipts. Use test phone number for development.' },
  // Identity & KYC
  { pattern: /aadhaar|uidai/i, service: 'Aadhaar/UIDAI', category: 'Identity Verification',
    envVars: [{ key: 'UIDAI_API_KEY', description: 'UIDAI/DigiLocker API key for Aadhaar verification' }, { key: 'UIDAI_API_SECRET', description: 'UIDAI API secret' }],
    instructions: 'Use UIDAI Sandbox API for development, production API for live. Create AadhaarService with: initiateVerification(), verifyOTP(), fetchDemographics(). Use DigiLocker API for document-based verification. NEVER store raw Aadhaar numbers — store only last 4 digits + verification status. Comply with UIDAI guidelines on data retention.' },
  { pattern: /face.?match|facial.?recognition|face.?verif/i, service: 'Face Match/Recognition', category: 'Biometrics',
    envVars: [{ key: 'FACE_MATCH_API_KEY', description: 'Face match API key (e.g., AWS Rekognition, Azure Face, or IDfy)' }, { key: 'FACE_MATCH_ENDPOINT', description: 'Face match API endpoint URL' }],
    instructions: 'Create FaceMatchService with: captureImage() (via browser camera API), compareFaces(), livenessCheck(). Use cloud provider (AWS Rekognition, Azure Face API) or India-specific (IDfy, HyperVerge). Implement liveness detection to prevent photo spoofing. Store face embeddings, not raw images. Handle poor lighting, camera permission denial gracefully.' },
  { pattern: /fingerprint|biometric(?!.*face)/i, service: 'Fingerprint/Biometric', category: 'Biometrics',
    envVars: [{ key: 'BIOMETRIC_DEVICE_SDK', description: 'Biometric device SDK endpoint (e.g., MorphoSmart, Suprema)' }],
    instructions: 'Fingerprint capture requires hardware SDK integration. Create BiometricService with: initDevice(), captureFingerprint(), matchFingerprint(). For web: use WebAuthn API for passkey-based biometrics. For hardware scanners: integrate via device-specific SDK. Store templates (not raw prints).' },
  // Location
  { pattern: /geofenc|geo.?fenc/i, service: 'Geofencing', category: 'Location',
    envVars: [{ key: 'GOOGLE_MAPS_API_KEY', description: 'Google Maps API key for geofencing/geocoding' }],
    instructions: 'Use browser Geolocation API for position capture. Create GeofenceService with: getCurrentPosition(), isWithinFence(), calculateDistance(). Define geofences as center point + radius in database. Use Haversine formula for distance calculation. Handle GPS permission denial, low accuracy, and indoor positioning limitations.' },
  { pattern: /google.?maps|maps.?api|geocod/i, service: 'Google Maps', category: 'Location',
    envVars: [{ key: 'GOOGLE_MAPS_API_KEY', description: 'Google Maps Platform API key' }],
    instructions: 'Use @googlemaps/js-api-loader for frontend maps. Create LocationService with: geocode(), reverseGeocode(), calculateRoute(), displayMap(). Enable only needed APIs (Maps JavaScript, Geocoding, Directions) to minimize cost. Restrict API key to your domains.' },
  // Email
  { pattern: /sendgrid/i, service: 'SendGrid', category: 'Email',
    envVars: [{ key: 'SENDGRID_API_KEY', description: 'SendGrid API key' }, { key: 'SENDGRID_FROM_EMAIL', description: 'Verified sender email address' }],
    instructions: 'Use @sendgrid/mail SDK. Create EmailService with: sendTransactional(), sendTemplate(), sendBulk(). Set up email templates in SendGrid dashboard. Implement bounce/complaint webhook handlers. Use dynamic templates for personalized emails.' },
  { pattern: /mailgun/i, service: 'Mailgun', category: 'Email',
    envVars: [{ key: 'MAILGUN_API_KEY', description: 'Mailgun API key' }, { key: 'MAILGUN_DOMAIN', description: 'Mailgun sending domain' }],
    instructions: 'Use mailgun.js SDK. Create EmailService with: sendTransactional(), sendTemplate(), sendBulk(). Configure sending domain DNS records. Handle webhooks for delivery events.' },
  // Storage
  { pattern: /\bs3\b|aws.?s3|amazon.?s3/i, service: 'AWS S3', category: 'Storage',
    envVars: [{ key: 'AWS_ACCESS_KEY_ID', description: 'AWS access key' }, { key: 'AWS_SECRET_ACCESS_KEY', description: 'AWS secret key' }, { key: 'AWS_S3_BUCKET', description: 'S3 bucket name' }, { key: 'AWS_REGION', description: 'AWS region (e.g., ap-south-1)' }],
    instructions: 'Use @aws-sdk/client-s3 + @aws-sdk/s3-request-presigner. Create StorageService with: uploadFile() via presigned URLs (never proxy through server), getSignedUrl(), deleteFile(), listFiles(). Set CORS on bucket. Use presigned URLs for both upload and download.' },
  { pattern: /cloudinary/i, service: 'Cloudinary', category: 'Storage/Media',
    envVars: [{ key: 'CLOUDINARY_CLOUD_NAME', description: 'Cloudinary cloud name' }, { key: 'CLOUDINARY_API_KEY', description: 'Cloudinary API key' }, { key: 'CLOUDINARY_API_SECRET', description: 'Cloudinary API secret' }],
    instructions: 'Use cloudinary SDK. Create MediaService with: uploadImage(), uploadVideo(), transform(), getOptimizedUrl(). Use upload presets for client-side uploads. Leverage automatic format/quality optimization.' },
  // Push Notifications
  { pattern: /push.?notif|firebase.?cloud|fcm/i, service: 'Firebase Cloud Messaging', category: 'Push Notifications',
    envVars: [{ key: 'FIREBASE_PROJECT_ID', description: 'Firebase project ID' }, { key: 'FIREBASE_SERVICE_ACCOUNT', description: 'Firebase service account JSON (base64 encoded)' }],
    instructions: 'Use firebase-admin SDK. Create PushNotificationService with: sendToDevice(), sendToTopic(), subscribeToTopic(). Register service worker for web push. Store FCM tokens per user device. Handle token refresh.' },
  // Video
  { pattern: /zoom/i, service: 'Zoom', category: 'Video Conferencing',
    envVars: [{ key: 'ZOOM_CLIENT_ID', description: 'Zoom OAuth app client ID' }, { key: 'ZOOM_CLIENT_SECRET', description: 'Zoom OAuth app client secret' }, { key: 'ZOOM_WEBHOOK_SECRET', description: 'Zoom webhook secret token' }],
    instructions: 'Use Zoom Server-to-Server OAuth API. Create MeetingService with: createMeeting(), getMeeting(), listRecordings(). Implement webhook for meeting.started, meeting.ended, recording.completed events. Use Zoom SDK for embedded meeting experience.' },
  { pattern: /webrtc|video.?call|live.?stream/i, service: 'WebRTC/Video', category: 'Video',
    envVars: [{ key: 'TURN_SERVER_URL', description: 'TURN server URL for WebRTC relay' }, { key: 'TURN_SERVER_USERNAME', description: 'TURN server username' }, { key: 'TURN_SERVER_CREDENTIAL', description: 'TURN server credential' }],
    instructions: 'Use WebRTC API with a signaling server (WebSocket). Create VideoService with: initiateCall(), joinRoom(), shareScreen(), toggleMedia(). Use Twilio Video, Daily.co, or LiveKit for managed infrastructure. Implement STUN/TURN for NAT traversal.' },
  // PDF/Export
  { pattern: /pdf.?generat|generate.?pdf|export.?pdf/i, service: 'PDF Generation', category: 'Document Export',
    envVars: [],
    instructions: 'Use @react-pdf/renderer for React-based PDF generation or puppeteer for HTML-to-PDF. Create DocumentService with: generatePDF(), generateInvoice(), generateReport(). For server-side: use puppeteer with headless Chrome. For client-side: use jsPDF or react-pdf.' },
  // Search
  { pattern: /algolia/i, service: 'Algolia', category: 'Search',
    envVars: [{ key: 'ALGOLIA_APP_ID', description: 'Algolia application ID' }, { key: 'ALGOLIA_ADMIN_KEY', description: 'Algolia admin API key (server-side only)' }, { key: 'ALGOLIA_SEARCH_KEY', description: 'Algolia search-only key (client-side)' }],
    instructions: 'Use algoliasearch SDK. Create SearchService with: indexRecord(), searchRecords(), deleteRecord(). Sync database records to Algolia index via webhooks or cron. Use InstantSearch React components for frontend.' },
  { pattern: /elasticsearch|elastic.?search/i, service: 'Elasticsearch', category: 'Search',
    envVars: [{ key: 'ELASTICSEARCH_URL', description: 'Elasticsearch cluster URL' }, { key: 'ELASTICSEARCH_API_KEY', description: 'Elasticsearch API key' }],
    instructions: 'Use @elastic/elasticsearch SDK. Create SearchService with: indexDocument(), search(), suggest(). Define index mappings for each searchable entity. Implement search-as-you-type with completion suggesters.' },
  // AI/ML
  { pattern: /openai|gpt|chatgpt/i, service: 'OpenAI', category: 'AI/ML',
    envVars: [{ key: 'OPENAI_API_KEY', description: 'OpenAI API key' }],
    instructions: 'Use openai SDK. Create AIService with: generateCompletion(), generateEmbedding(), moderateContent(). Implement retry logic with exponential backoff. Set max_tokens and temperature per use case. Handle rate limits gracefully.' },
  { pattern: /claude|anthropic/i, service: 'Anthropic Claude', category: 'AI/ML',
    envVars: [{ key: 'ANTHROPIC_API_KEY', description: 'Anthropic API key' }],
    instructions: 'Use @anthropic-ai/sdk. Create AIService with: generateResponse(), analyzeDocument(), summarize(). Use streaming for long responses. Implement system prompts per use case. Handle rate limits with retry logic.' },
  // Calendar
  { pattern: /google.?calendar/i, service: 'Google Calendar', category: 'Calendar',
    envVars: [{ key: 'GOOGLE_CLIENT_ID', description: 'Google OAuth client ID' }, { key: 'GOOGLE_CLIENT_SECRET', description: 'Google OAuth client secret' }],
    instructions: 'Use googleapis SDK with OAuth2. Create CalendarService with: createEvent(), listEvents(), updateEvent(), deleteEvent(). Implement OAuth2 flow for user consent. Handle token refresh automatically. Support recurring events.' },
  // OTP (when spec mentions OTP but not a specific provider)
  { pattern: /\botp\b|one.?time.?password|phone.?verification|mobile.?verification/i, service: 'OTP/SMS Service', category: 'SMS/OTP',
    envVars: [{ key: 'SMS_API_KEY', description: 'SMS/OTP service API key' }, { key: 'SMS_SENDER_ID', description: 'SMS sender ID' }],
    instructions: 'Use MSG91 (India) or Twilio (global) for OTP. Create OTPService with: sendOTP(), verifyOTP(), resendOTP(). Implement rate limiting (max 3 resends per session). OTP validity: 5 minutes. Use numeric 6-digit codes. Handle delivery failures with retry and alternate channel fallback.' },
  // Social Login
  { pattern: /google.?login|google.?auth|google.?oauth|sign.?in.?with.?google/i, service: 'Google OAuth', category: 'Authentication',
    envVars: [{ key: 'GOOGLE_CLIENT_ID', description: 'Google OAuth client ID' }, { key: 'GOOGLE_CLIENT_SECRET', description: 'Google OAuth client secret' }],
    instructions: 'Use Supabase Auth with Google provider or next-auth. Configure OAuth consent screen in Google Cloud Console. Request minimal scopes (email, profile). Handle account linking for existing email users.' },
];

function detectIntegrations(specsJson: string, brief: string, resolvedTechDecisions?: TechDecisions): DetectedIntegration[] {
  const detected: DetectedIntegration[] = [];
  const seenServices = new Set<string>();

  // Combine brief + all Q&A text for scanning
  let allText = brief + ' ';
  try {
    const specs = JSON.parse(specsJson);
    if (specs.features) {
      for (const feature of Object.values(specs.features) as Record<string, unknown>[]) {
        const territories = feature.territories as Record<string, { questions?: { question?: string; q?: string; answer?: string; a?: string }[] }> | undefined;
        if (territories) {
          for (const territory of Object.values(territories)) {
            if (territory.questions) {
              for (const qa of territory.questions) {
                allText += (qa.question || qa.q || '') + ' ' + (qa.answer || qa.a || '') + ' ';
              }
            }
          }
        }
      }
    }
  } catch { /* ignore parse errors */ }

  // Pattern-based detection from spec text
  for (const pat of INTEGRATION_PATTERNS) {
    if (pat.pattern.test(allText) && !seenServices.has(pat.service)) {
      seenServices.add(pat.service);
      detected.push({
        service: pat.service,
        category: pat.category,
        envVars: pat.envVars,
        instructions: pat.instructions,
      });
    }
  }

  // Also inject integrations from resolved tech decisions (smart defaults)
  // This catches cases where spec says "payment" but not "Razorpay" specifically
  if (resolvedTechDecisions) {
    const paymentVal = resolvedTechDecisions.paymentProvider.toLowerCase();
    if (paymentVal.includes('razorpay') && !seenServices.has('Razorpay')) {
      const razorpay = INTEGRATION_PATTERNS.find(p => p.service === 'Razorpay');
      if (razorpay) { seenServices.add('Razorpay'); detected.unshift({ service: razorpay.service, category: razorpay.category, envVars: razorpay.envVars, instructions: razorpay.instructions }); }
    }
    if (paymentVal.includes('stripe') && !seenServices.has('Stripe')) {
      const stripe = INTEGRATION_PATTERNS.find(p => p.service === 'Stripe');
      if (stripe) { seenServices.add('Stripe'); detected.unshift({ service: stripe.service, category: stripe.category, envVars: stripe.envVars, instructions: stripe.instructions }); }
    }
    // If OTP auth is resolved but no SMS provider detected, add the appropriate one
    if (resolvedTechDecisions.authMethod.toLowerCase().includes('otp') && !seenServices.has('MSG91') && !seenServices.has('Twilio')) {
      const isIndia = /india|₹|rupee|inr|upi|aadhaar|tamil|hindi|jkkn/i.test(brief);
      const smsProvider = isIndia
        ? INTEGRATION_PATTERNS.find(p => p.service === 'MSG91')
        : INTEGRATION_PATTERNS.find(p => p.service === 'Twilio');
      if (smsProvider) { seenServices.add(smsProvider.service); detected.push({ service: smsProvider.service, category: smsProvider.category, envVars: smsProvider.envVars, instructions: smsProvider.instructions }); }
    }
  }

  return detected;
}

function buildIntegrationStrategySection(integrations: DetectedIntegration[]): string {
  if (integrations.length === 0) return '';

  let section = `\n## INTEGRATION STRATEGY

The following third-party integrations were detected from the spec. Build production-grade implementations for each:

`;
  for (const integration of integrations) {
    section += `### ${integration.service} (${integration.category})
${integration.instructions}

`;
  }

  section += `**General integration rules:**
- Create a dedicated service file for each integration (e.g., \`services/payment.ts\`, \`services/sms.ts\`)
- Define TypeScript interfaces for all external API responses
- Implement proper error handling with typed errors and user-friendly messages
- Add retry logic with exponential backoff for transient failures
- Use environment variables for ALL API keys and secrets — never hardcode
- Log API calls for debugging (redact sensitive data)
- Handle rate limits gracefully with queuing where needed
`;

  return section;
}

function buildEnvironmentSetupSection(integrations: DetectedIntegration[], template: string): string {
  // Collect all env vars from detected integrations + base stack
  const envVars: { key: string; description: string }[] = [
    // Base stack (always needed)
    { key: 'NEXT_PUBLIC_SUPABASE_URL', description: 'Supabase project URL' },
    { key: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', description: 'Supabase anonymous/public key' },
    { key: 'SUPABASE_SERVICE_ROLE_KEY', description: 'Supabase service role key (server-side only, NEVER expose to client)' },
  ];

  if (template.startsWith('edu-erp-') || template.startsWith('myjkkn-')) {
    envVars.push({ key: 'NEXT_PUBLIC_APP_URL', description: 'Application base URL' });
  }

  // Add integration-specific env vars
  const seenKeys = new Set(envVars.map(v => v.key));
  for (const integration of integrations) {
    for (const envVar of integration.envVars) {
      if (!seenKeys.has(envVar.key)) {
        seenKeys.add(envVar.key);
        envVars.push(envVar);
      }
    }
  }

  if (envVars.length <= 3 && integrations.length === 0) return ''; // Only base stack, not worth a section

  let section = `\n## ENVIRONMENT SETUP

Create a \`.env.example\` file in the project root with ALL required environment variables.
The builder MUST set up these credentials before the app will function.

\`\`\`env
# === Base Stack ===
${envVars.filter(v => v.key.includes('SUPABASE') || v.key.includes('APP_URL')).map(v => `${v.key}=            # ${v.description}`).join('\n')}
`;

  // Group remaining by integration category
  const grouped: Record<string, typeof envVars> = {};
  for (const integration of integrations) {
    for (const envVar of integration.envVars) {
      const cat = integration.category;
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(envVar);
    }
  }

  for (const [category, vars] of Object.entries(grouped)) {
    section += `\n# === ${category} ===\n`;
    for (const v of vars) {
      section += `${v.key}=            # ${v.description}\n`;
    }
  }

  section += `\`\`\`

**Setup instructions:**
1. Copy \`.env.example\` to \`.env.local\`
2. Fill in all required values (get API keys from each service's dashboard)
3. For development, use test/sandbox keys where available
4. NEVER commit \`.env.local\` to git — it's already in \`.gitignore\`
`;

  return section;
}

// --- Adaptive Tech Inference: scan all Q&A for technology mentions not captured by TD1-TD8 ---

interface TechInference {
  mention: string;
  context: string;
  recommendation: string;
}

const TECH_INFERENCE_PATTERNS: {
  pattern: RegExp;
  mention: string;
  recommendation: string;
}[] = [
  // Data patterns
  { pattern: /real.?time|live.?update|instant.?notif|live.?feed|real.?time.?sync/i,
    mention: 'Real-time updates',
    recommendation: 'Use Supabase Realtime (WebSocket subscriptions) for live data. Subscribe to relevant table changes. Implement optimistic UI updates with rollback on failure.' },
  { pattern: /offline|no.?internet|without.?network|works.?offline/i,
    mention: 'Offline support',
    recommendation: 'Implement service worker with Workbox for offline caching. Use IndexedDB for local data storage. Queue mutations when offline, sync when connection restores. Show clear offline/online indicators.' },
  { pattern: /bulk.?upload|csv.?import|excel.?import|batch.?import|mass.?upload/i,
    mention: 'Bulk data import',
    recommendation: 'Create import service with: parseCSV/parseExcel (use papaparse or xlsx library), validateRows(), batchInsert(). Process in chunks of 100-500 rows. Show progress bar. Handle partial failures with error report.' },
  { pattern: /export.?csv|export.?excel|download.?report|export.?data/i,
    mention: 'Data export',
    recommendation: 'Create ExportService with: toCSV(), toExcel() (use xlsx library), toPDF(). Generate on server for large datasets. Use streaming for files >5MB. Add to relevant list/table views as download button.' },
  { pattern: /cron|scheduled|recurring.?task|background.?job|periodic/i,
    mention: 'Scheduled tasks',
    recommendation: 'Use Vercel Cron Jobs (vercel.json cron config) or Supabase pg_cron for scheduled tasks. Create /api/cron/* endpoints. Implement idempotent job handlers. Log execution results.' },
  { pattern: /multi.?language|multilingual|i18n|internationali|locali[sz]|translation/i,
    mention: 'Multi-language/i18n',
    recommendation: 'Use next-intl or next-i18next for internationalization. Create translation JSON files per locale. Implement language switcher in UI. Store user language preference. Handle RTL layouts if needed.' },
  { pattern: /dark.?mode|theme.?switch|light.?dark|color.?theme/i,
    mention: 'Dark mode/theming',
    recommendation: 'Use next-themes with Tailwind dark mode (class strategy). Store preference in localStorage. Respect system preference as default. Apply dark: variants throughout UI.' },
  { pattern: /qr.?code|scan.?qr|generate.?qr/i,
    mention: 'QR code',
    recommendation: 'Use qrcode library for generation, html5-qrcode for scanning via camera. Create QRService with: generate(), scan(). Handle camera permissions and fallback to manual entry.' },
  { pattern: /barcode|scan.?barcode/i,
    mention: 'Barcode scanning',
    recommendation: 'Use html5-qrcode (supports barcodes too) or quagga2. Create BarcodeService with: scan(), decode(). Handle multiple barcode formats (Code128, EAN, UPC). Provide manual entry fallback.' },
  { pattern: /two.?factor|2fa|mfa|multi.?factor|totp/i,
    mention: 'Two-factor authentication',
    recommendation: 'Use Supabase Auth MFA with TOTP. Create MFAService with: enrollFactor(), verifyFactor(), unenrollFactor(). Show QR code for authenticator app setup. Provide backup codes.' },
  { pattern: /rate.?limit|throttl|brute.?force.?protect/i,
    mention: 'Rate limiting',
    recommendation: 'Use upstash/ratelimit with Redis or implement token bucket in Supabase. Apply to: auth endpoints (strict), API endpoints (moderate), public endpoints (lenient). Return 429 with Retry-After header.' },
  { pattern: /audit.?log|audit.?trail|activity.?log|change.?log|history.?track/i,
    mention: 'Audit logging',
    recommendation: 'Create audit_logs table (id, user_id, action, entity_type, entity_id, old_value, new_value, ip_address, timestamp). Create AuditService with: log(), getHistory(). Trigger via Supabase database triggers or service-layer middleware.' },
  { pattern: /role.?based|rbac|permission.?system|access.?control/i,
    mention: 'Role-based access control',
    recommendation: 'Implement RBAC with Supabase RLS policies. Define roles in database. Create middleware for route-level checks. Use RLS policies for row-level data access. Create permission matrix (role × resource × action).' },
  { pattern: /file.?upload|image.?upload|document.?upload|attachment/i,
    mention: 'File uploads',
    recommendation: 'Use Supabase Storage with presigned URLs. Create UploadService with: getUploadUrl(), upload(), getPublicUrl(), delete(). Validate file type and size on both client and server. Generate thumbnails for images. Set max file size (10MB default).' },
  { pattern: /email.?notif|send.?email|email.?alert|transactional.?email/i,
    mention: 'Email notifications',
    recommendation: 'Use Resend (resend.com) or Supabase Edge Functions with a mail provider. Create EmailService with: sendTransactional(), sendBulk(). Use React Email for templates. Queue bulk sends to avoid rate limits.' },
  { pattern: /dashboard|analytics.?dashboard|admin.?dashboard|reporting/i,
    mention: 'Analytics dashboard',
    recommendation: 'Use Recharts or Chart.js for data visualization. Create dashboard API endpoints that return aggregated data. Use Supabase views or materialized views for complex aggregations. Implement date range filters.' },
  { pattern: /pagination|infinite.?scroll|load.?more/i,
    mention: 'Pagination',
    recommendation: 'Use cursor-based pagination for large datasets (Supabase .range()). Implement both traditional pagination and infinite scroll options. Cache page results. Show total count where needed.' },
  { pattern: /search|full.?text.?search|fuzzy.?search/i,
    mention: 'Full-text search',
    recommendation: 'Use Supabase full-text search (tsvector/tsquery) for database search. Create SearchService with: search(), suggest(). Add GIN indexes on searchable columns. Implement debounced search-as-you-type.' },
];

function inferTechFromSpec(specsJson: string, brief: string): TechInference[] {
  const inferences: TechInference[] = [];
  const seenMentions = new Set<string>();

  // Scan all text
  let allText = brief + ' ';
  try {
    const specs = JSON.parse(specsJson);
    if (specs.features) {
      for (const [featureKey, feature] of Object.entries(specs.features) as [string, Record<string, unknown>][]) {
        const territories = feature.territories as Record<string, { questions?: { question?: string; q?: string; answer?: string; a?: string }[] }> | undefined;
        if (territories) {
          for (const territory of Object.values(territories)) {
            if (territory.questions) {
              for (const qa of territory.questions) {
                const q = qa.question || qa.q || '';
                const a = qa.answer || qa.a || '';
                // Check each pattern against Q&A context
                for (const pat of TECH_INFERENCE_PATTERNS) {
                  const text = q + ' ' + a;
                  if (pat.pattern.test(text) && !seenMentions.has(pat.mention)) {
                    seenMentions.add(pat.mention);
                    // Use the question text for context (cleaner than answer which can be huge pasted docs)
                    const contextSource = q.length > 10 ? q : a;
                    const contextPreview = contextSource.substring(0, 120).replace(/\n/g, ' ');
                    inferences.push({
                      mention: pat.mention,
                      context: `Feature "${featureKey}" — "${contextPreview}${contextSource.length > 120 ? '...' : ''}"`,
                      recommendation: pat.recommendation,
                    });
                  }
                }
              }
            }
          }
        }
      }
    }
  } catch { /* ignore parse errors */ }

  // Also check brief for patterns not yet found
  for (const pat of TECH_INFERENCE_PATTERNS) {
    if (pat.pattern.test(allText) && !seenMentions.has(pat.mention)) {
      seenMentions.add(pat.mention);
      inferences.push({
        mention: pat.mention,
        context: 'Detected in project brief',
        recommendation: pat.recommendation,
      });
    }
  }

  return inferences;
}

function buildTechInferenceSection(inferences: TechInference[]): string {
  if (inferences.length === 0) return '';

  let section = `\n## IMPLEMENTATION GUIDANCE (Auto-Inferred from Spec)

The following technical patterns were detected in the functional requirements.
Implement these with production-grade code:

`;
  for (const inf of inferences) {
    section += `### ${inf.mention}
> ${inf.context}

${inf.recommendation}

`;
  }

  return section;
}

// --- Post-Interview Synthesizers: auto-generate structured build guidance from existing spec data ---

function synthesizePageInventory(specsJson: string): string {
  try {
    const specs = JSON.parse(specsJson);
    if (!specs.features || !specs.buildSections?.roleAccessMatrix) return '';

    const roles: string[] = specs.buildSections.roles || [];
    const ram = specs.buildSections.roleAccessMatrix || {};
    const pages: string[] = [];

    // Generate pages per feature based on role access patterns
    for (const [featureKey, feature] of Object.entries(specs.features) as [string, { name?: string }][]) {
      const featureName = feature.name || featureKey;
      const slug = featureKey.replace(/_/g, '-');
      const access = ram[featureKey] || {};

      // Determine page types needed from role access patterns
      const hasApprover = Object.values(access).some((v) => (v as string) === 'Approve');
      const hasOwn = Object.values(access).some((v) => (v as string) === 'Own');
      const hasCrud = Object.values(access).some((v) => (v as string).includes('C'));

      pages.push(`### ${featureName} (\`/${slug}/\`)`);
      pages.push(`- **List view** — \`/${slug}\` — Filterable table/list of all records`);
      if (hasCrud) pages.push(`- **Create** — \`/${slug}/new\` — Form to create new record`);
      pages.push(`- **Detail view** — \`/${slug}/[id]\` — Single record with full details`);
      if (hasCrud) pages.push(`- **Edit** — \`/${slug}/[id]/edit\` — Edit existing record`);
      if (hasApprover) pages.push(`- **Approval queue** — \`/${slug}/approvals\` — Pending items requiring approval`);
      if (hasOwn) pages.push(`- **My items** — \`/${slug}/mine\` — Current user's own records`);

      // Role visibility
      const viewers = Object.entries(access)
        .filter(([, v]) => v !== 'None')
        .map(([role, perm]) => `${role} (${perm})`);
      if (viewers.length > 0) pages.push(`- **Visible to:** ${viewers.join(', ')}`);
      pages.push('');
    }

    // Add shared pages
    pages.push(`### Shared Pages`);
    pages.push(`- **Dashboard** — \`/dashboard\` — Role-specific home with summary widgets`);
    pages.push(`- **Login** — \`/login\` — Authentication flow`);
    pages.push(`- **Profile** — \`/profile\` — User profile and settings`);
    if (roles.some(r => r.toLowerCase().includes('admin'))) {
      pages.push(`- **Admin settings** — \`/admin/settings\` — System configuration`);
      pages.push(`- **User management** — \`/admin/users\` — Manage accounts and roles`);
    }

    return `\n## PAGE INVENTORY (Auto-Generated)

Build these pages. Each feature maps to a route group with role-based visibility.

${pages.join('\n')}

**Navigation:** Build a sidebar with feature sections. Show/hide sections based on the current user's role using the role access matrix above.
**Dashboard widgets:** Each role sees summary cards relevant to their permissions (e.g., approval count for approvers, recent activity for viewers).
`;
  } catch { return ''; }
}

function synthesizeEntityLifecycles(specsJson: string): string {
  try {
    const specs = JSON.parse(specsJson);
    if (!specs.features) return '';

    const lifecycles: string[] = [];

    for (const [featureKey, feature] of Object.entries(specs.features) as [string, { name?: string; territories?: Record<string, { questions?: { question?: string; q?: string; answer?: string; a?: string }[] }> }][]) {
      const featureName = feature.name || featureKey;
      const territories = feature.territories || {};

      // Collect state-related text from key territories
      const happyText: string[] = [];
      const sadText: string[] = [];
      const recoveryText: string[] = [];
      const edgeText: string[] = [];

      for (const qa of territories.happy_path?.questions || []) {
        happyText.push((qa.answer || qa.a || '').toLowerCase());
      }
      for (const qa of territories.sad_path?.questions || []) {
        sadText.push((qa.answer || qa.a || '').toLowerCase());
      }
      for (const qa of territories.recovery?.questions || []) {
        recoveryText.push((qa.answer || qa.a || '').toLowerCase());
      }
      for (const qa of territories.edge_cases?.questions || []) {
        edgeText.push((qa.answer || qa.a || '').toLowerCase());
      }

      const allText = [...happyText, ...sadText, ...recoveryText, ...edgeText].join(' ');

      // Detect entity states from common patterns
      const states = new Set<string>();
      const statePatterns: [RegExp, string][] = [
        [/\b(draft|pending|new|created|initiated|submitted)\b/i, 'PENDING'],
        [/\b(approv|approved|authorize|authorised|authorized|accepted)\b/i, 'APPROVED'],
        [/\b(reject|rejected|denied|declined|refused)\b/i, 'REJECTED'],
        [/\b(in.?progress|processing|ongoing|active|in.?process)\b/i, 'IN_PROGRESS'],
        [/\b(complet|completed|done|finished|fulfilled|delivered)\b/i, 'COMPLETED'],
        [/\b(cancel|cancelled|canceled|withdrawn|aborted)\b/i, 'CANCELLED'],
        [/\b(partial|partially)\b/i, 'PARTIALLY_FULFILLED'],
        [/\b(suspend|suspended|blocked|frozen|disabled)\b/i, 'SUSPENDED'],
        [/\b(expired|expir)\b/i, 'EXPIRED'],
        [/\b(refund|refunded|reversed|return)\b/i, 'REFUNDED'],
        [/\b(issued|dispatched|sent|distributed)\b/i, 'ISSUED'],
        [/\b(received|confirmed|acknowledged)\b/i, 'RECEIVED'],
        [/\b(escalat|escalated)\b/i, 'ESCALATED'],
        [/\b(verified|verify|validated)\b/i, 'VERIFIED'],
        [/\b(settled|paid|payment.?complete)\b/i, 'SETTLED'],
        [/\b(redeem|redeemed)\b/i, 'REDEEMED'],
      ];

      for (const [pattern, state] of statePatterns) {
        if (pattern.test(allText)) states.add(state);
      }

      if (states.size < 2) continue; // Not enough states to generate a lifecycle

      // Build lifecycle
      const stateList = Array.from(states);

      // Try to infer logical ordering
      const orderedStates: string[] = [];
      const ordering = ['PENDING', 'VERIFIED', 'APPROVED', 'REJECTED', 'IN_PROGRESS', 'ISSUED', 'PARTIALLY_FULFILLED', 'DISTRIBUTED', 'REDEEMED', 'RECEIVED', 'COMPLETED', 'SETTLED', 'CANCELLED', 'EXPIRED', 'REFUNDED', 'SUSPENDED', 'ESCALATED'];
      for (const s of ordering) {
        if (stateList.includes(s)) orderedStates.push(s);
      }
      // Add any states not in our ordering
      for (const s of stateList) {
        if (!orderedStates.includes(s)) orderedStates.push(s);
      }

      // Determine transitions
      const transitions: string[] = [];
      const mainFlow = orderedStates.filter(s => !['REJECTED', 'CANCELLED', 'EXPIRED', 'REFUNDED', 'SUSPENDED', 'ESCALATED'].includes(s));
      const exitStates = orderedStates.filter(s => ['REJECTED', 'CANCELLED', 'EXPIRED', 'REFUNDED', 'SUSPENDED', 'ESCALATED'].includes(s));

      if (mainFlow.length > 1) {
        transitions.push(`**Main flow:** ${mainFlow.join(' → ')}`);
      }
      for (const exit of exitStates) {
        if (exit === 'REJECTED' && states.has('PENDING')) transitions.push(`**Rejection:** PENDING → REJECTED`);
        else if (exit === 'CANCELLED') transitions.push(`**Cancellation:** Any active state → CANCELLED`);
        else if (exit === 'EXPIRED') transitions.push(`**Expiry:** Time-based → EXPIRED`);
        else if (exit === 'REFUNDED') transitions.push(`**Refund:** COMPLETED/SETTLED → REFUNDED`);
        else if (exit === 'SUSPENDED') transitions.push(`**Suspension:** Any active state → SUSPENDED (reversible)`);
        else if (exit === 'ESCALATED') transitions.push(`**Escalation:** PENDING/IN_PROGRESS → ESCALATED`);
      }

      lifecycles.push(`### ${featureName}
**States:** \`${orderedStates.join('` → `')}\`
${transitions.join('\n')}
`);
    }

    if (lifecycles.length === 0) return '';

    return `\n## ENTITY LIFECYCLES (Auto-Detected)

The following entity state machines were detected from the happy path, sad path, recovery, and edge case answers. Implement these as a \`status\` enum column on the corresponding database table. Add database constraints or application-level guards to enforce valid transitions.

${lifecycles.join('\n')}
**Implementation:** Add a \`status\` column (enum/text) to each entity's main table. Create a \`validateTransition(currentStatus, newStatus)\` helper. Log every status change to the audit table with timestamp, user, and reason.
`;
  } catch { return ''; }
}

function synthesizeAuthFlows(specsJson: string, resolvedTech: TechDecisions): string {
  try {
    const specs = JSON.parse(specsJson);
    const roles: string[] = specs.buildSections?.roles || [];
    if (roles.length === 0) return '';

    const ram = specs.buildSections?.roleAccessMatrix || {};
    const authMethod = resolvedTech.authMethod;

    // Scan who_when and who_can_do_what for registration hints per feature
    const roleRegistrationHints: Record<string, string[]> = {};
    if (specs.features) {
      for (const [, feature] of Object.entries(specs.features) as [string, { territories?: Record<string, { questions?: { question?: string; q?: string; answer?: string; a?: string }[] }> }][]) {
        const territories = feature.territories || {};
        for (const terr of ['who_when', 'who_can_do_what']) {
          for (const qa of territories[terr]?.questions || []) {
            const answer = (qa.answer || qa.a || '').toLowerCase();
            for (const role of roles) {
              if (answer.includes(role.toLowerCase())) {
                if (!roleRegistrationHints[role]) roleRegistrationHints[role] = [];
                roleRegistrationHints[role].push(qa.answer || qa.a || '');
              }
            }
          }
        }
      }
    }

    // Classify roles into categories
    const adminLike = roles.filter(r => /admin|manage|super|compliance/i.test(r));
    const staffLike = roles.filter(r => /staff|keeper|volunteer|manager/i.test(r) && !adminLike.includes(r));
    const endUser = roles.filter(r => !adminLike.includes(r) && !staffLike.includes(r));

    const flows: string[] = [];

    for (const role of roles) {
      const isAdmin = adminLike.includes(role);
      const isStaff = staffLike.includes(role);
      const isEnd = endUser.includes(role);
      const hasFeatureAccess = Object.values(ram).some((featureMap: unknown) => {
        const fm = featureMap as Record<string, string>;
        return fm[role] && fm[role] !== 'None';
      });

      if (!hasFeatureAccess) continue;

      // Determine registration method
      let registration: string;
      if (isAdmin) registration = 'Admin invite only — created by superadmin with pre-set credentials';
      else if (isStaff) registration = 'Admin invite — admin creates account, staff receives email/SMS with login link';
      else registration = 'Self-registration — sign up via app with verification';

      // Determine auth steps
      let authSteps: string;
      if (authMethod.toLowerCase().includes('biometric') && isEnd) {
        authSteps = 'Phone OTP → Face/fingerprint verification on first use → OTP on subsequent logins (biometric for sensitive actions)';
      } else if (authMethod.toLowerCase().includes('otp')) {
        authSteps = 'Phone number → OTP verification → Session created';
      } else {
        authSteps = 'Email/password → Optional 2FA → Session created';
      }

      // Session duration
      const sessionDuration = isAdmin ? '4 hours (re-auth for sensitive actions)' :
                              isStaff ? '8 hours (shift-based)' :
                              '30 days (remember me) or session-based';

      flows.push(`**${role}**
- Registration: ${registration}
- Login: ${authSteps}
- Session: ${sessionDuration}`);
    }

    if (flows.length === 0) return '';

    return `\n## AUTH FLOWS PER ROLE (Auto-Generated)

Each role has a different registration and authentication path. Implement these using Supabase Auth with role metadata stored in user profiles.

${flows.join('\n\n')}

**Implementation:**
- Store role in \`user_profiles.role\` column
- Use Supabase Auth for session management
- Middleware checks role on every protected route
- Re-authentication required for: role changes, financial operations, deletion
`;
  } catch { return ''; }
}

function synthesizeNotificationMap(specsJson: string): string {
  try {
    const specs = JSON.parse(specsJson);
    if (!specs.features) return '';

    const events: { event: string; feature: string; channels: string[]; recipients: string[] }[] = [];
    const seenEvents = new Set<string>();

    // Scan for notification-related Q&A across all features
    for (const [featureKey, feature] of Object.entries(specs.features) as [string, { name?: string; territories?: Record<string, { questions?: { question?: string; q?: string; answer?: string; a?: string }[] }> }][]) {
      const featureName = feature.name || featureKey;
      const territories = feature.territories || {};

      for (const [, territory] of Object.entries(territories)) {
        for (const qa of territory.questions || []) {
          const q = (qa.question || qa.q || '').toLowerCase();
          const a = (qa.answer || qa.a || '').toLowerCase();
          const text = q + ' ' + a;

          // Detect notification events
          const eventPatterns: [RegExp, string, string[]][] = [
            [/approv|approved/i, `${featureName}: Approved`, ['in-app', 'email']],
            [/reject|denied/i, `${featureName}: Rejected`, ['in-app', 'email']],
            [/low.?stock|minimum.?level|reorder/i, `${featureName}: Low stock alert`, ['in-app', 'email', 'dashboard']],
            [/expir|about.?to.?expire/i, `${featureName}: Expiry warning`, ['in-app', 'email', 'dashboard']],
            [/payment.?fail|payment.?error/i, `${featureName}: Payment failed`, ['in-app', 'sms']],
            [/payment.?success|settled|paid/i, `${featureName}: Payment successful`, ['in-app', 'sms']],
            [/fraud|suspicious/i, `${featureName}: Fraud alert`, ['in-app', 'email', 'sms']],
            [/overdue|unfulfilled|delay/i, `${featureName}: Overdue/delayed`, ['in-app', 'email']],
            [/emergency|urgent/i, `${featureName}: Emergency/urgent`, ['in-app', 'sms', 'email']],
            [/new.?request|submitted|created/i, `${featureName}: New request`, ['in-app']],
            [/complet|delivered|fulfilled/i, `${featureName}: Completed`, ['in-app']],
          ];

          for (const [pattern, event, channels] of eventPatterns) {
            if (pattern.test(text) && !seenEvents.has(event)) {
              seenEvents.add(event);

              // Detect specific channels mentioned in answers
              const detectedChannels = [...channels];
              if (/email/i.test(a) && !detectedChannels.includes('email')) detectedChannels.push('email');
              if (/sms|text/i.test(a) && !detectedChannels.includes('sms')) detectedChannels.push('sms');
              if (/whatsapp/i.test(a) && !detectedChannels.includes('whatsapp')) detectedChannels.push('whatsapp');
              if (/push|pop.?up|screen/i.test(a) && !detectedChannels.includes('in-app')) detectedChannels.push('in-app');
              if (/dashboard/i.test(a) && !detectedChannels.includes('dashboard')) detectedChannels.push('dashboard');

              // Detect recipients
              const recipients: string[] = [];
              const roleKeywords = ['admin', 'manager', 'staff', 'keeper', 'hod', 'director', 'principal', 'donor', 'volunteer', 'vendor', 'learner', 'student', 'beneficiary'];
              for (const rk of roleKeywords) {
                if (a.includes(rk)) recipients.push(rk);
              }

              events.push({
                event,
                feature: featureName,
                channels: [...new Set(detectedChannels)],
                recipients: recipients.length > 0 ? recipients : ['relevant role'],
              });
            }
          }
        }
      }
    }

    if (events.length === 0) return '';

    let section = `\n## NOTIFICATION MAP (Auto-Detected)

The following notification events were detected from the spec. Implement a NotificationService with channel adapters.

| Event | Channels | Recipients |
|-------|----------|------------|
`;
    for (const evt of events) {
      section += `| ${evt.event} | ${evt.channels.join(', ')} | ${evt.recipients.join(', ')} |\n`;
    }

    section += `
**Implementation:**
- Create \`notification_queue\` table (or use existing if in schema) with: event_type, recipient_id, channel, payload, status, sent_at
- Create \`NotificationService\` with: \`notify(event, recipientId, data)\` — routes to correct channel adapter
- Channel adapters: \`InAppAdapter\` (Supabase Realtime), \`EmailAdapter\` (Resend/SendGrid), \`SMSAdapter\` (MSG91/Twilio)
- Queue-based delivery: insert into notification_queue → background worker processes and sends
- User preferences: let users configure which channels they receive per event type
`;

    return section;
  } catch { return ''; }
}

// --- Build Prompt Generators (aligned with FST Gap-Closure Playbook) ---

function generateSingleAppPrompt(specsJson: string, solution: Solution): string {
  const brief = solution.session?.brief || '';
  const template = solution.template || 'generic';
  const resolved = resolveTechDecisions(specsJson, template, brief);
  const hasClientInput = Object.keys(extractTechDecisions(specsJson)).length > 0;
  const techSection = buildTechDecisionsSection(resolved, hasClientInput);
  const integrations = detectIntegrations(specsJson, brief, resolved);
  const integrationSection = buildIntegrationStrategySection(integrations);
  const envSection = buildEnvironmentSetupSection(integrations, template);
  const inferences = inferTechFromSpec(specsJson, brief);
  const inferenceSection = buildTechInferenceSection(inferences);
  const pageInventory = synthesizePageInventory(specsJson);
  const entityLifecycles = synthesizeEntityLifecycles(specsJson);
  const authFlows = synthesizeAuthFlows(specsJson, resolved);
  const notificationMap = synthesizeNotificationMap(specsJson);
  const domain = detectProjectDomain(specsJson, brief);
  const domainFragment = getDomainPromptFragment(domain.domain);
  const operationalNeeds = detectOperationalNeeds(specsJson, brief, domain.domain, integrations.length);
  const operationalDefaults = buildOperationalDefaultsSection(operationalNeeds);
  return `# Build Prompt: ${solution.name}

Read the following specs.json. This is a structured requirements specification
generated from a deep user intent interview covering 11 territories + tech decisions.

\`\`\`json
${specsJson}
\`\`\`

## JSON STRUCTURE

- solution.name — what we're building
- solution.template — the interview type used
- solution.brief — the client's original description of what they want
- solution.status — "complete" or "interviewing"
- solution.forceAgentic — true if AI/agentic mode was explicitly enabled
- features.{key}.name — human-readable feature name
- features.{key}.territories.{territory}.questions[] — array of { question, answer, imageUrl }
- validation — { currentScore, cyclesCompleted, lastValidated } (if available)
- versions — spec amendment history (if any)
- buildSections — AI-synthesized build guidance: role matrix, DB tables (if available)

Build this solution as a SINGLE APPLICATION. Follow these rules:

## RULES

1. specs.json is the source of truth. Every Q&A pair is a requirement.
2. When the spec says something explicitly, implement it exactly.
3. When the spec is SILENT, use default stack and log in ASSUMPTIONS.md.
4. When the spec is AMBIGUOUS, implement simplest version, flag as [AMBIGUOUS] in ASSUMPTIONS.md.
5. When the spec CONTRADICTS itself, implement the more specific answer, flag as [CONFLICT] in ASSUMPTIONS.md.
${solution.spec_amendments?.trim() ? `6. SPEC AMENDMENTS were made after the interview. They override older Q&A answers:\n${solution.spec_amendments.trim()}\n` : ''}
## AI DETECTION

First check solution.forceAgentic — if true, AI mode is confirmed.
Otherwise check if the solution involves AI/chatbot/automation (look in solution.brief
and in edge_cases/connections territories for AI-related Q&A). If yes:
- The interview asked 8 AI questions (MQ1-MQ8). Find them in:
  who_can_do_what (MQ1 Autonomy, MQ2 Escalation)
  sad_path (MQ4 Learning, MQ5 Transparency)
  edge_cases (MQ3 Guardrails)
  connections (MQ6 Tool Access, MQ7 Cross-Module, MQ8 Override)
- Implement AI behaviors as first-class features, not afterthoughts.

${techSection}${integrationSection}${inferenceSection}${envSection}${pageInventory}${entityLifecycles}${authFlows}${notificationMap}${operationalDefaults}${domainFragment ? `\n${domainFragment}` : ''}
## PRIORITY ORDER

Answers may be prefixed with confidence labels: [MUST HAVE], [NICE TO HAVE], or [NOT SURE].
1. **MUST HAVE** requirements first (non-negotiable)
2. **NICE TO HAVE** requirements second
3. **NOT SURE** items — implement basic version, flag for review
4. Answers without a prefix — treat as MUST HAVE

## BUILD ORDER

1. Database schema  2. TypeScript types  3. Services  4. API routes
5. Components  6. Pages  7. Auth/middleware  8. Polish

If buildSections is present in the JSON, use it to inform your database schema (newTablesRequired)
and role-based access control (roleAccessMatrix). If absent, derive these from the Q&A answers.

## DELIVERABLES (in project root)

- ASSUMPTIONS.md (every decision not in specs — aim for 10+ entries)
- BUILD_REPORT.md (what was built, feature list, deployment URL)
- TESTING_CHECKLIST.md (manual test scenarios per feature)
`;
}

function generateMyJKKNPrompt(specsJson: string, solution: Solution): string {
  const brief = solution.session?.brief || '';
  const template = solution.template || 'myjkkn-module';
  const resolved = resolveTechDecisions(specsJson, template, brief);
  const hasClientInput = Object.keys(extractTechDecisions(specsJson)).length > 0;
  const techSection = buildTechDecisionsSection(resolved, hasClientInput);
  const integrations = detectIntegrations(specsJson, brief, resolved);
  const integrationSection = buildIntegrationStrategySection(integrations);
  const envSection = buildEnvironmentSetupSection(integrations, template);
  const inferences = inferTechFromSpec(specsJson, brief);
  const inferenceSection = buildTechInferenceSection(inferences);
  const pageInventory = synthesizePageInventory(specsJson);
  const entityLifecycles = synthesizeEntityLifecycles(specsJson);
  const authFlows = synthesizeAuthFlows(specsJson, resolved);
  const notificationMap = synthesizeNotificationMap(specsJson);
  const domain = detectProjectDomain(specsJson, brief);
  const domainFragment = getDomainPromptFragment(domain.domain);
  const operationalNeeds = detectOperationalNeeds(specsJson, brief, domain.domain, integrations.length);
  const operationalDefaults = buildOperationalDefaultsSection(operationalNeeds);
  const isAgentic = solution.template?.includes('-agentic');
  const isAiAssisted = solution.template?.includes('-ai-assisted');
  const archType = solution.template?.includes('-standalone') ? 'standalone' :
                   solution.template?.includes('-child-app') ? 'child-app' : 'module';

  return `# Build Prompt: ${solution.name}

Read the following specs.json. This is a structured requirements specification
for a MODULE on the MyJKKN platform — an AI agentic institutional ERP for
JKKN Institutions (9 colleges + 2 schools in Tamil Nadu, India).

\`\`\`json
${specsJson}
\`\`\`

## JSON STRUCTURE

- solution.name — the module being built
- solution.template — "${solution.template}" (${archType}${isAgentic ? ', agentic' : isAiAssisted ? ', AI-assisted' : ''})
- solution.brief — the client's original description
- solution.status — "complete" or "interviewing"
- solution.forceAgentic — true if AI/agentic mode was explicitly enabled
- features.{key}.name — human-readable feature name
- features.{key}.territories.{territory}.questions[] — array of { question, answer, imageUrl }
- validation — { currentScore, cyclesCompleted, lastValidated } (if available)
- versions — spec amendment history (if any)
- buildSections — AI-synthesized build guidance: role matrix, DB tables (if available)

THIS IS A MODULE, NOT A STANDALONE APP. It integrates into the existing MyJKKN platform.

## PLATFORM RULES

1. specs.json is the source of truth. Every Q&A pair is a requirement.
2. Follow MyJKKN's 5-layer architecture: Types → Database → Services → Hooks → Pages
3. Use JKKN terminology (Director not Principal, Institution not College, Learner not Student, Senior Learner not Teacher, Learning Studio not Classroom)
4. Role hierarchy: Management → Director → HOD → Faculty → Staff → Student
5. Integrate with MyJKKN's existing auth, navigation, and shared services.
6. When the spec is SILENT, use MyJKKN conventions and log in ASSUMPTIONS.md.
7. When the spec is AMBIGUOUS, implement simplest version, flag as [AMBIGUOUS].
8. When the spec CONTRADICTS itself, implement the more specific answer, flag as [CONFLICT] in ASSUMPTIONS.md.
${solution.spec_amendments?.trim() ? `9. SPEC AMENDMENTS were made after the interview. They override older Q&A answers:\n${solution.spec_amendments.trim()}\n` : ''}
## ARCHITECTURE

Architecture type: **${archType}**
${archType === 'module' ? '- Embedded module inside MyJKKN (shared layout, DB, auth)' :
  archType === 'standalone' ? '- Separate app with own deployment but shares MyJKKN auth' :
  '- Sub-application under MyJKKN umbrella (own routes, shared shell)'}

${isAgentic ? `## AI AGENTIC RULES

The interview asked 8 MyJKKN-specific AI questions (MQ1-MQ8) for this module.
These define how AI operates WITHIN the institutional role hierarchy:
- MQ1 (Autonomy): What AI does alone vs. needs Director/HOD approval
- MQ2 (Escalation): How AI routes decisions UP the JKKN hierarchy
- MQ3 (Guardrails): Hard limits — what AI CANNOT do (e.g., modify grades, approve fees)
- MQ4 (Learning): What patterns AI should learn from institutional data
- MQ5 (Transparency): How Directors/HODs see what AI decided and why
- MQ6 (Tool Access): Which other MyJKKN modules AI can read/write
- MQ7 (Cross-Module): How this module's AI coordinates with other modules' AI
- MQ8 (Override): How faculty/staff override AI with audit trail
Build these as FIRST-CLASS features with actual middleware and service logic.
` : isAiAssisted ? `## AI-ASSISTED RULES

Lighter AI: focus on MQ1, MQ4, MQ7, MQ8 only. AI suggests, humans decide.
` : ''}${techSection}${integrationSection}${inferenceSection}${envSection}${pageInventory}${entityLifecycles}${authFlows}${notificationMap}${operationalDefaults}${domainFragment ? `\n${domainFragment}` : ''}
## BUILD ORDER

1. Database schema (prefix tables with module name)
2. TypeScript types  3. Services  4. API routes
5. Components (use MyJKKN shared components where possible)
6. Pages (under /app/[module-name]/)
7. Auth/middleware (extend MyJKKN RLS policies)
${isAgentic ? '8. AI behaviors (MQ1-MQ8 implementation)\n9. Polish + integration testing with MyJKKN shell' : '8. Polish + integration testing'}

If buildSections is present in the JSON, use it to inform your database schema (newTablesRequired)
and role-based access control (roleAccessMatrix). If absent, derive these from the Q&A answers.

Answers may be prefixed with confidence labels: [MUST HAVE], [NICE TO HAVE], or [NOT SURE].
Prioritize MUST HAVE first, NICE TO HAVE second, NOT SURE last. No prefix = MUST HAVE.

## DELIVERABLES (in project root)

- ASSUMPTIONS.md (every decision not in specs)
- BUILD_REPORT.md (what was built, how it integrates with MyJKKN, deployment URL)
- TESTING_CHECKLIST.md (manual test scenarios including cross-module tests)
${isAgentic ? '- AI_BEHAVIORS.md (MQ1-MQ8 implementation map for this module)\n' : ''}`;
}

function generateEduErpPrompt(specsJson: string, solution: Solution): string {
  const brief = solution.session?.brief || '';
  const template = solution.template || 'edu-erp';
  const resolved = resolveTechDecisions(specsJson, template, brief);
  const hasClientInput = Object.keys(extractTechDecisions(specsJson)).length > 0;
  const techSection = buildTechDecisionsSection(resolved, hasClientInput);
  const integrations = detectIntegrations(specsJson, brief, resolved);
  const integrationSection = buildIntegrationStrategySection(integrations);
  const envSection = buildEnvironmentSetupSection(integrations, template);
  const inferences = inferTechFromSpec(specsJson, brief);
  const inferenceSection = buildTechInferenceSection(inferences);
  const pageInventory = synthesizePageInventory(specsJson);
  const entityLifecycles = synthesizeEntityLifecycles(specsJson);
  const authFlows = synthesizeAuthFlows(specsJson, resolved);
  const notificationMap = synthesizeNotificationMap(specsJson);
  const domain = detectProjectDomain(specsJson, brief);
  const domainFragment = getDomainPromptFragment(domain.domain);
  const operationalNeeds = detectOperationalNeeds(specsJson, brief, domain.domain, integrations.length);
  const operationalDefaults = buildOperationalDefaultsSection(operationalNeeds);
  const config = solution.institution_config;

  return `# Build Prompt: ${solution.name}

Read the following specs.json. This is a structured requirements specification
for a COMPLETE AI AGENTIC ERP PLATFORM — multiple modules, one institution.

\`\`\`json
${specsJson}
\`\`\`

## JSON STRUCTURE

- solution.name — the platform being built
- solution.template — "${solution.template}"
- solution.brief — the client's description of their institution and needs
- solution.status — "complete" or "interviewing"
- solution.forceAgentic — true (always true for edu-erp)
- features.{key} — EACH KEY IS A SEPARATE MODULE (e.g. "admissions", "billing", "academic_management")
- features.{key}.name — human-readable module name
- features.{key}.territories.{territory}.questions[] — array of { question, answer, imageUrl }
- validation — { currentScore, cyclesCompleted, lastValidated } (if available)
- versions — spec amendment history (if any)
- buildSections — AI-synthesized build guidance: role matrix, DB tables (if available)

THIS IS A FULL PLATFORM BUILD. NOT A SINGLE APP.
Each feature key = a separate module with its own routes, pages, services, and DB tables.

## INSTITUTION CONTEXT

- Institution: ${config?.institutionName || 'Educational Institution'}
${config?.location ? `- Location: ${config.location}\n` : ''}\
${config?.institutionType ? `- Type: ${config.institutionType}\n` : ''}\
${config?.institutionSize ? `- Size: ${config.institutionSize}\n` : ''}\
${config?.roleHierarchy?.length ? `- Roles: ${config.roleHierarchy.join(' > ')}\n` : ''}\
${config?.languageRequirements ? `- Language: ${config.languageRequirements}\n` : ''}\
${config?.qualityConstraints ? `- Quality: ${config.qualityConstraints}\n` : ''}\
${config?.techPreferences ? `- Tech: ${config.techPreferences}\n` : ''}\

## PLATFORM RULES

1. specs.json is the source of truth. Every Q&A pair is a requirement.
2. solution.brief contains the institution context. Extract this FIRST.
3. Each feature key in specs.json is a SEPARATE MODULE. Build them as distinct
   route groups: /app/(modules)/admissions/, /app/(modules)/billing/, etc.
4. Shared infrastructure: auth, dashboard, navigation, notification center, AI event bus.
5. When the spec is SILENT, use default patterns and log in ASSUMPTIONS.md.
6. When the spec is AMBIGUOUS, implement simplest version, flag as [AMBIGUOUS].
7. When the spec CONTRADICTS itself, implement the more specific answer, flag as [CONFLICT] in ASSUMPTIONS.md.
${solution.spec_amendments?.trim() ? `8. SPEC AMENDMENTS were made after the interview. They override older Q&A answers:\n${solution.spec_amendments.trim()}\n` : ''}
## CROSS-REFERENCE AWARENESS

The interview cross-referenced the client's needs against our module catalog.
- Features tagged [REF:module_name] in Q&A → follow reference implementation patterns
- Features tagged [NOVEL] → institution-specific, no reference exists, build from scratch
- If a Q&A mentions "like [reference module]" → check our catalog patterns

## AI AGENTIC RULES (MANDATORY — edu-erp is always agentic)

The interview asked 8 AI questions (MQ1-MQ8) for EACH MODULE separately.
Find them in each feature's who_can_do_what, sad_path, edge_cases, connections territories:
- MQ1 (Autonomy): What AI does alone vs. needs human approval — PER MODULE
- MQ2 (Escalation): How AI routes decisions up the institution's role hierarchy
- MQ3 (Guardrails): Hard limits per module (e.g., AI cannot approve admissions, modify grades)
- MQ4 (Learning): What patterns AI learns from each module's data
- MQ5 (Transparency): How each role sees AI decisions (dashboards, logs, alerts)
- MQ6 (Tool Access): Which OTHER modules' AI can read/write this module's data
- MQ7 (Cross-Module AI): How AI in one module coordinates with AI in others
- MQ8 (Override): How humans override AI per module with audit trail

## CRITICAL — CROSS-MODULE AI COORDINATION

MQ7 answers define how modules talk to each other. Implement a shared AI event bus:
- Module A publishes event → Module B subscribes and reacts
- Example: Attendance AI marks student absent → Billing AI holds fee reminder
- Example: Academic AI flags at-risk student → Parent Portal AI notifies guardian
Build this as a real message queue or event system, not hardcoded function calls.

${techSection}${integrationSection}${inferenceSection}${envSection}${pageInventory}${entityLifecycles}${authFlows}${notificationMap}${operationalDefaults}${domainFragment ? `\n${domainFragment}` : ''}
## BUILD ORDER

1. Shared infrastructure (auth, DB schema, navigation shell, AI event bus)
2. TypeScript types (shared + per-module)
3. Module-by-module build (database → services → API → components → pages)
   Build modules in dependency order — core modules first (users, org), then dependent ones
4. Cross-module integration (data flows, permission cascades, unified dashboard)
5. AI behaviors per module (MQ1-MQ8 implementation)
6. Cross-module AI coordination (event bus wiring)
7. Role-based dashboards (each role sees different modules and AI insights)
8. Polish + end-to-end integration testing

If buildSections is present in the JSON, use it to inform your database schema (newTablesRequired)
and role-based access control (roleAccessMatrix). If absent, derive these from the Q&A answers.

Answers may be prefixed with confidence labels: [MUST HAVE], [NICE TO HAVE], or [NOT SURE].
Prioritize MUST HAVE first, NICE TO HAVE second, NOT SURE last. No prefix = MUST HAVE.

## DELIVERABLES (in project root)

- ASSUMPTIONS.md (every decision not in specs, organized by module)
- BUILD_REPORT.md (modules built, integration status, deployment URL)
- TESTING_CHECKLIST.md (per-module tests + cross-module integration tests)
- AI_BEHAVIORS.md (MQ1-MQ8 implementation map for EVERY module)
- ARCHITECTURE.md (module dependency graph, data flow diagram, AI event bus topology)
`;
}

function generateBuildPrompt(specsJson: string, solution: Solution): string {
  const template = solution.template || 'generic';

  if (template.startsWith('myjkkn-')) {
    return generateMyJKKNPrompt(specsJson, solution);
  } else if (template.startsWith('edu-erp-')) {
    return generateEduErpPrompt(specsJson, solution);
  } else {
    return generateSingleAppPrompt(specsJson, solution);
  }
}

export default function AdminDashboard() {
  const [solutions, setSolutions] = useState<Solution[]>([]);
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [platformUsers, setPlatformUsers] = useState<PlatformUser[]>([]);
  const [userRole, setUserRole] = useState<UserRole>('builder');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBuilderIds, setSelectedBuilderIds] = useState<string[]>([]);
  const [assigningBuilderId, setAssigningBuilderId] = useState<string | null>(null);
  const [fetchingCompanyContext, setFetchingCompanyContext] = useState(false);

  // Tabs and Builders state
  const [activeTab, setActiveTab] = useState<AdminTab>('solutions');
  const [builders, setBuilders] = useState<Builder[]>([]);
  const [buildersLoading, setBuildersLoading] = useState(false);
  const [buildersFetched, setBuildersFetched] = useState(false);
  // Pagination state for solutions list
  const SOLUTIONS_PER_PAGE = 20;
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBuilder, setSelectedBuilder] = useState<Builder | null>(null);
  const [newBuilderData, setNewBuilderData] = useState({ email: '', role: 'builder' as UserRole });
  const [newBuilderCredentials, setNewBuilderCredentials] = useState<{ email: string; password: string } | null>(null);
  const [builderSaving, setBuilderSaving] = useState(false);
  const [roleUpdatingId, setRoleUpdatingId] = useState<string | null>(null);
  const [assigningClientId, setAssigningClientId] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [selectedSolution, setSelectedSolution] = useState<Solution | null>(null);
  const [specsContent, setSpecsContent] = useState<string | null>(null);
  const [specsLoading, setSpecsLoading] = useState(false);
  const [specsError, setSpecsError] = useState<string | null>(null);
  const [clientCredentials, setClientCredentials] = useState<ClientCredentials | null>(null);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [validationLoading, setValidationLoading] = useState(false);
  const [buildPrompt, setBuildPrompt] = useState<string | null>(null);
  const [buildCopied, setBuildCopied] = useState(false);
  const [buildGaps, setBuildGaps] = useState<BuildPromptGap[] | null>(null);
  const [buildGapsLoading, setBuildGapsLoading] = useState(false);
  const [gapResolutions, setGapResolutions] = useState<Record<string, { type: 'default' | 'custom' | 'acceptable'; value: string }>>({});
  const [learningsInput, setLearningsInput] = useState('');
  const [learningsLoading, setLearningsLoading] = useState(false);
  const [learningsResult, setLearningsResult] = useState<{ submittedAt: string; learnings: Array<{ id: string; assumption: string; category: string; explanation: string; suggestedImprovement?: string }>; summary: { interviewGaps: number; inferenceGaps: number; irreducible: number } } | null>(null);
  const [validationStatus, setValidationStatus] = useState<'none' | 'in_progress' | 'complete'>('none');
  const [validationReportContent, setValidationReportContent] = useState<string | null>(null);
  const [specAmendments, setSpecAmendments] = useState<string>('');
  const [amendmentsSaving, setAmendmentsSaving] = useState(false);

  // Phase 9 — Build & Validate Panel state
  const [activeBuildJobId, setActiveBuildJobId] = useState<string | null>(null);
  const [complianceItems, setComplianceItems] = useState<ComplianceItem[]>([]);

  // Repair state
  const [repairLoading, setRepairLoading] = useState(false);
  const [repairResult, setRepairResult] = useState<{
    success: boolean;
    message: string;
    migratedQuestions: number;
    normalizedTerritories: number;
    coverageBefore?: number;
    coverageAfter?: number;
    details?: string[];
  } | null>(null);

  // Synthesize build sections state
  const [synthesizeLoading, setSynthesizeLoading] = useState(false);
  const [synthesizeResult, setSynthesizeResult] = useState<{
    success: boolean;
    message: string;
    cost?: { inputTokens: number; outputTokens: number; totalCost: number };
  } | null>(null);

  // Build analysis state (GitHub repo vs spec comparison)
  const [buildAnalysisLoading, setBuildAnalysisLoading] = useState(false);
  const [buildAnalysisResult, setBuildAnalysisResult] = useState<{
    success: boolean;
    message?: string;
    analysis?: {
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
        specifiedNotBuilt: Array<{ featureKey: string; featureName: string; severity: string; details: string }>;
        builtNotSpecified: Array<{ filePath: string; description: string; suggestedFeature: string }>;
        partialImplementations: Array<{ featureKey: string; featureName: string; implemented: string; missing: string; completionEstimate: number }>;
        clarifyingQuestions: Array<{ featureKey: string; question: string; reason: string }>;
        techStackMatch: { specImplied: string[]; actualFound: string[]; mismatches: string[] };
      };
    };
  } | null>(null);

  // Pricing estimate state
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingEstimate, setPricingEstimate] = useState<{
    aiDevCost: number;
    aiDevCostSource: 'build_analysis' | 'specs_estimate';
    costBreakdown?: {
      interviewCost: number;
      validationCost: number;
      buildAnalysisCost: number;
      devEstimateCost: number;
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
  } | null>(null);

  // Data health state (territory grid for view modal)
  const [dataHealthLoading, setDataHealthLoading] = useState(false);
  const [dataHealth, setDataHealth] = useState<{
    coveragePercent: number;
    features: { name: string; key: string; territories: Record<string, boolean> }[];
  } | null>(null);

  // Notification / comms state
  const [notificationLogs, setNotificationLogs] = useState<NotificationLog[]>([]);
  const [notificationCounts, setNotificationCounts] = useState<Record<string, NotificationCounts>>({});
  const [commsLoading, setCommsLoading] = useState(false);

  // Validation state (iterative validation with follow-up questions)
  const [validationStateData, setValidationStateData] = useState<{
    currentScore: number;
    cycleNumber: number;
    pendingQuestions: number;
    totalCycles: number;
  } | null>(null);

  // Form state
  const defaultInstitutionConfig = {
    institutionName: '',
    location: '',
    institutionType: 'college',
    institutionSize: '',
    existingSystems: '',
    roleHierarchy: [] as string[],
    terminology: {} as Record<string, string>,
    techPreferences: '',
    languageRequirements: '',
    qualityConstraints: '',
  };

  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    client_name: '',
    client_email: '',
    client_phone: '',
    agency_id: '',
    platform: 'generic',
    architecture: 'module',
    aiLevel: 'agentic',
    institution_config: null as typeof defaultInstitutionConfig | null,
    force_agentic: false,
    repository_url: '',
    client_website: '',
    client_company_context: '',
  });
  const [showAdvancedTemplate, setShowAdvancedTemplate] = useState(false);

  const fetchSolutions = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/admin/solutions');
      const data = await res.json();
      if (data.success) {
        setSolutions(data.solutions);
        setAgencies(data.agencies);
        setPlatformUsers(data.platformUsers || []);
        setUserRole(data.role || 'builder');
        if (data.notificationCounts) {
          setNotificationCounts(data.notificationCounts);
        }
      } else {
        setError(data.error || 'Failed to fetch solutions');
      }
    } catch (err) {
      console.error('Failed to fetch solutions:', err);
      setError('Failed to connect to server. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBuilders = useCallback(async () => {
    if (!isJicateAdminOrAbove(userRole)) return;
    try {
      setBuildersLoading(true);
      const res = await fetch('/api/admin/builders');
      const data = await res.json();
      if (data.success) {
        setBuilders(data.builders);
      }
    } catch (err) {
      console.error('Failed to fetch builders:', err);
    } finally {
      setBuildersLoading(false);
      setBuildersFetched(true);
    }
  }, [userRole]);

  useEffect(() => {
    fetchSolutions();
  }, [fetchSolutions]);

  useEffect(() => {
    if ((activeTab === 'builders' || activeTab === 'dashboard') && isJicateAdminOrAbove(userRole)) {
      fetchBuilders();
    }
  }, [activeTab, userRole, fetchBuilders]);

  const handleCreate = async () => {
    // Client-side validation
    if (!formData.name.trim()) {
      alert('Solution name is required');
      return;
    }
    if (!formData.slug.trim()) {
      alert('URL slug is required');
      return;
    }
    if (!formData.agency_id) {
      alert('Please select an agency');
      return;
    }
    if (!formData.client_email.trim()) {
      alert('Client email is required for interview access');
      return;
    }

    try {
      const template = composeTemplate(formData.platform, formData.architecture, formData.aiLevel);
      const { platform: _p, architecture: _a, aiLevel: _ai, ...rest } = formData;
      const res = await fetch('/api/admin/solutions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...rest, template }),
      });
      const data = await res.json();
      if (data.success) {
        // Show credentials modal if client account was created
        if (data.clientCredentials) {
          setClientCredentials(data.clientCredentials);
          setModalMode('credentials');
        } else {
          setModalMode(null);
        }
        setFormData({ name: '', slug: '', client_name: '', client_email: '', client_phone: '', client_website: '', client_company_context: '', agency_id: '', platform: 'generic', architecture: 'module', aiLevel: 'agentic', institution_config: null, force_agentic: false, repository_url: '' });
        fetchSolutions();
      } else {
        alert(data.error || 'Failed to create solution');
      }
    } catch (err) {
      console.error('Failed to create solution:', err);
      alert('Failed to connect to server. Please try again.');
    }
  };

  const handleUpdate = async () => {
    if (!selectedSolution) return;

    // Client-side validation
    if (!formData.name.trim()) {
      alert('Solution name is required');
      return;
    }

    try {
      const res = await fetch(`/api/admin/solutions/${selectedSolution.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          client_name: formData.client_name,
          client_email: formData.client_email,
          client_phone: formData.client_phone,
          client_website: formData.client_website || null,
          client_company_context: formData.client_company_context || null,
          force_agentic: formData.force_agentic,
          repository_url: formData.repository_url || null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setModalMode(null);
        fetchSolutions();
      } else {
        alert(data.error || 'Failed to update solution');
      }
    } catch (err) {
      console.error('Failed to update solution:', err);
      alert('Failed to connect to server. Please try again.');
    }
  };

  const handleDelete = async () => {
    if (!selectedSolution) return;
    try {
      const res = await fetch(`/api/admin/solutions/${selectedSolution.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setModalMode(null);
        setSelectedSolution(null);
        fetchSolutions();
      } else {
        alert(data.error || 'Failed to delete solution');
      }
    } catch (err) {
      console.error('Failed to delete solution:', err);
      alert('Failed to connect to server. Please try again.');
    }
  };

  const handleResetSession = async (solutionId: string) => {
    if (!confirm('Reset this interview? All progress will be lost.')) return;
    try {
      const res = await fetch(`/api/admin/solutions/${solutionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset' }),
      });
      const data = await res.json();
      if (data.success) {
        fetchSolutions();
      } else {
        alert(data.error || 'Failed to reset session');
      }
    } catch (err) {
      console.error('Failed to reset session:', err);
      alert('Failed to connect to server. Please try again.');
    }
  };

  const handleViewSpecs = async (solution: Solution) => {
    setSelectedSolution(solution);
    setSpecsContent(null);
    setSpecsError(null);
    setSpecsLoading(true);
    setRepairResult(null);
    setSynthesizeResult(null);
    // Load previous build analysis if exists
    if (solution.build_analysis) {
      setBuildAnalysisResult({ success: true, analysis: solution.build_analysis });
    } else {
      setBuildAnalysisResult(null);
    }
    setDataHealth(null);
    setModalMode('view');

    // Load data health in parallel
    loadDataHealth(solution.id);

    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}`);
      const data = await res.json();
      if (!data.success) {
        setSpecsError(data.error || 'Failed to load solution data.');
      } else if (data.specsMarkdown) {
        setSpecsContent(data.specsMarkdown);
      } else {
        setSpecsError('No specs available — the client interview needs to be completed first.');
      }
    } catch (err) {
      console.error('Failed to fetch specs:', err);
      setSpecsError('Failed to load specs. Please try again.');
    } finally {
      setSpecsLoading(false);
    }
  };

  const openEditModal = (solution: Solution) => {
    setSelectedSolution(solution);
    const { platform, architecture, aiLevel } = decomposeTemplate(solution.template || 'generic');
    setFormData({
      name: solution.name,
      slug: solution.slug,
      client_name: solution.client_name || '',
      client_email: solution.client_email || '',
      client_phone: solution.client_phone || '',
      agency_id: solution.agency?.id || '',
      platform,
      architecture,
      aiLevel,
      institution_config: (solution.institution_config as typeof defaultInstitutionConfig) || null,
      force_agentic: solution.force_agentic ?? false,
      repository_url: solution.repository_url || '',
      client_website: solution.client_website || '',
      client_company_context: solution.client_company_context || '',
    });
    setShowAdvancedTemplate(aiLevel !== 'agentic' || architecture !== 'module');
    setModalMode('edit');
  };

  const openCreateModal = () => {
    setSelectedSolution(null);
    setFormData({
      name: '',
      slug: '',
      client_name: '',
      client_email: '',
      client_phone: '',
      agency_id: agencies[0]?.id || '',
      platform: 'generic',
      architecture: 'module',
      aiLevel: 'agentic',
      institution_config: null,
      force_agentic: false,
      repository_url: '',
      client_website: '',
      client_company_context: '',
    });
    setShowAdvancedTemplate(false);
    setModalMode('create');
  };

  const handleValidate = async (solution: Solution, runFullValidation: boolean = false) => {
    setSelectedSolution(solution);
    setValidationResult(null);
    setValidationLoading(true);
    setValidationStateData(null);
    setModalMode('validate');

    try {
      const validationRes = await fetch(`/api/admin/solutions/${solution.id}/validate`, {
        method: runFullValidation ? 'POST' : 'GET',
      });
      const data = await validationRes.json();
      if (data.success) {
        setValidationResult(data);
        // Set validation state data if available (from POST response)
        if (data.validationState) {
          setValidationStateData(data.validationState);
        }
      } else {
        alert(data.error || 'Failed to validate solution');
        setModalMode(null);
      }
    } catch (err) {
      console.error('Validation error:', err);
      alert('Failed to run validation');
      setModalMode(null);
    } finally {
      setValidationLoading(false);
    }
  };

  const handleBuildPrompt = async (solution: Solution) => {
    setSelectedSolution(solution);
    setBuildPrompt(null);
    setBuildCopied(false);
    setBuildGaps(null);
    setGapResolutions({});
    setSpecsLoading(true);
    setModalMode('build');

    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/specs?format=structured`);
      const data = await res.json();
      if (data.success && data.features) {
        const { success: _, ...specsData } = data;
        const specsJson = JSON.stringify(specsData, null, 2);
        setBuildPrompt(generateBuildPrompt(specsJson, solution));
      } else {
        setBuildPrompt('No specs available. Complete the interview first.');
      }
    } catch {
      setBuildPrompt('Failed to load specs.');
    } finally {
      setSpecsLoading(false);
    }
  };

  // Pre-Build Validation handlers
  const handleValidateBuildPrompt = async () => {
    if (!buildPrompt || !selectedSolution) return;
    setBuildGapsLoading(true);
    setBuildGaps(null);
    setGapResolutions({});
    try {
      const res = await fetch(`/api/admin/solutions/${selectedSolution.id}/validate-build-prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buildPrompt }),
      });
      const data = await res.json();
      if (data.success && data.gaps) {
        setBuildGaps(data.gaps);
      } else {
        alert(data.error || 'Validation failed');
      }
    } catch (err) {
      console.error('Validate build prompt error:', err);
      alert('Failed to validate build prompt');
    } finally {
      setBuildGapsLoading(false);
    }
  };

  const handleResolveGap = (gapId: string, type: 'default' | 'custom' | 'acceptable', value: string) => {
    setGapResolutions(prev => ({ ...prev, [gapId]: { type, value } }));
  };

  const getEnhancedBuildPrompt = (): string => {
    if (!buildPrompt) return '';
    const resolvedGaps = buildGaps?.filter(g => gapResolutions[g.id]);
    if (!resolvedGaps || resolvedGaps.length === 0) return buildPrompt;

    let additions = '\n\n## ADDITIONAL DECISIONS (from pre-build validation)\n\n';
    for (const gap of resolvedGaps) {
      const resolution = gapResolutions[gap.id];
      if (resolution.type === 'acceptable') {
        additions += `- **${gap.title}**: Accept as assumption — use your best judgment\n`;
      } else if (resolution.type === 'default') {
        additions += `- **${gap.title}**: ${gap.suggestedDefault}\n`;
      } else {
        additions += `- **${gap.title}**: ${resolution.value}\n`;
      }
    }
    return buildPrompt + additions;
  };

  // Build Learnings handlers
  const handleOpenLearnings = async (solution: Solution) => {
    setSelectedSolution(solution);
    setLearningsInput('');
    setLearningsResult(null);
    setLearningsLoading(false);
    // Load existing learnings
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/build-learnings`);
      const data = await res.json();
      if (data.success && data.learnings) {
        setLearningsResult(data.learnings);
        setLearningsInput(data.learnings.assumptionsMd || '');
      }
    } catch (err) {
      console.error('Failed to load learnings:', err);
    }
    setModalMode('learnings');
  };

  const handleSubmitLearnings = async () => {
    if (!selectedSolution || !learningsInput.trim()) return;
    setLearningsLoading(true);
    try {
      const res = await fetch(`/api/admin/solutions/${selectedSolution.id}/build-learnings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assumptionsMd: learningsInput }),
      });
      const data = await res.json();
      if (data.success) {
        setLearningsResult({
          submittedAt: data.submittedAt,
          learnings: data.learnings,
          summary: data.summary,
        });
      } else {
        alert(data.error || 'Analysis failed');
      }
    } catch (err) {
      console.error('Submit learnings error:', err);
      alert('Failed to analyze ASSUMPTIONS.md');
    } finally {
      setLearningsLoading(false);
    }
  };

  const handleOpenValidation = async (solution: Solution) => {
    setSelectedSolution(solution);
    setValidationStatus('none');
    setValidationReportContent(null);
    setSpecAmendments(solution.spec_amendments || '');

    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/validation`);
      const data = await res.json();
      if (data.status) {
        setValidationStatus(data.status);
      }
      if (data.report) {
        setValidationReportContent(data.report);
      }
    } catch (err) {
      console.error('Failed to fetch validation status:', err);
    }

    setModalMode('validation');
  };

  const handleOpenComms = async (solution: Solution) => {
    setSelectedSolution(solution);
    setModalMode('comms');
    setCommsLoading(true);
    try {
      const response = await fetch(`/api/admin/solutions/${solution.id}/notifications`);
      const data = await response.json();
      if (data.success) {
        setNotificationLogs(data.logs);
      }
    } catch (error) {
      console.error('Failed to fetch notification logs:', error);
    } finally {
      setCommsLoading(false);
    }
  };

  // Phase 9 handlers
  const handleOpenBuildValidate = (solution: Solution) => {
    setSelectedSolution(solution);
    setActiveBuildJobId(null);
    setModalMode('build-validate');
  };

  const handleOpenBuildProgress = (solution: Solution, jobId?: string) => {
    setSelectedSolution(solution);
    if (jobId) setActiveBuildJobId(jobId);
    setModalMode('build-progress');
  };

  const handleOpenCompliance = (solution: Solution) => {
    setSelectedSolution(solution);
    setModalMode('compliance');
  };

  const handleOpenAmendmentEditor = (solution: Solution, items: ComplianceItem[]) => {
    setSelectedSolution(solution);
    setComplianceItems(items);
    setModalMode('amendment-editor');
  };

  const handleOpenReviewStatus = (solution: Solution) => {
    setSelectedSolution(solution);
    setModalMode('review-status');
  };

  const handleSaveAmendments = async () => {
    if (!selectedSolution) return;

    try {
      setAmendmentsSaving(true);
      const res = await fetch(`/api/admin/solutions/${selectedSolution.id}/amendments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amendments: specAmendments }),
      });
      const data = await res.json();
      if (!data.success) {
        alert(data.error || 'Failed to save amendments');
        return false;
      }
      return true;
    } catch (err) {
      console.error('Failed to save amendments:', err);
      alert('Failed to connect to server. Please try again.');
      return false;
    } finally {
      setAmendmentsSaving(false);
    }
  };

  const handleRepairSpecs = async (solution: Solution) => {
    setRepairLoading(true);
    setRepairResult(null);
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/repair`, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success !== undefined) {
        setRepairResult(data);
        // Refresh solutions list if repairs were made
        if (data.migratedQuestions > 0 || data.normalizedTerritories > 0) {
          fetchSolutions();
          // Reload data health
          loadDataHealth(solution.id);
        }
      } else {
        setRepairResult({ success: false, message: data.error || 'Repair failed', migratedQuestions: 0, normalizedTerritories: 0 });
      }
    } catch (err) {
      console.error('Repair error:', err);
      setRepairResult({ success: false, message: 'Failed to connect to server', migratedQuestions: 0, normalizedTerritories: 0 });
    } finally {
      setRepairLoading(false);
    }
  };

  const handleSynthesizeBuildSections = async (solution: Solution) => {
    setSynthesizeLoading(true);
    setSynthesizeResult(null);
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/synthesize`, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success) {
        setSynthesizeResult(data);
        fetchSolutions();
      } else {
        setSynthesizeResult({ success: false, message: data.error || 'Synthesis failed' });
      }
    } catch (err) {
      console.error('Synthesize error:', err);
      setSynthesizeResult({ success: false, message: 'Failed to connect to server' });
    } finally {
      setSynthesizeLoading(false);
    }
  };

  const handleAnalyzeBuild = async (solution: Solution) => {
    setBuildAnalysisLoading(true);
    setBuildAnalysisResult(null);
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/analyze-build`, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success) {
        setBuildAnalysisResult({ success: true, analysis: data.analysis });
        fetchSolutions();
      } else {
        setBuildAnalysisResult({ success: false, message: data.error || 'Analysis failed' });
      }
    } catch (err) {
      console.error('Build analysis error:', err);
      setBuildAnalysisResult({ success: false, message: 'Failed to connect to server' });
    } finally {
      setBuildAnalysisLoading(false);
    }
  };

  const handleCalculatePricing = async (solution: Solution) => {
    setPricingLoading(true);
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/pricing`, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success) {
        setPricingEstimate(data.estimate);
        fetchSolutions();
      } else {
        alert(data.error || 'Pricing calculation failed');
      }
    } catch (err) {
      console.error('Pricing calculation error:', err);
      alert('Failed to connect to server');
    } finally {
      setPricingLoading(false);
    }
  };

  const loadDataHealth = async (solutionId: string) => {
    setDataHealthLoading(true);
    try {
      const res = await fetch(`/api/admin/solutions/${solutionId}`);
      const data = await res.json();
      if (data.success && data.solution?.session?.agent_state?.specs?.features) {
        const features = data.solution.session.agent_state.specs.features as Record<string, { name: string; territories?: Record<string, { questions?: unknown[] }> }>;
        const territoryNames = ['true_goal', 'who_when', 'current_state', 'happy_path', 'sad_path', 'recovery', 'edge_cases', 'who_can_do_what', 'what_they_see', 'connections', 'success'];

        const realFeatures = Object.entries(features)
          .filter(([key]) => !key.startsWith('follow_up_cycle_') && key !== 'system_integration')
          .map(([key, feature]) => {
            const territories: Record<string, boolean> = {};
            for (const t of territoryNames) {
              const td = feature.territories?.[t];
              territories[t] = !!(td && Array.isArray((td as { questions?: unknown[] }).questions) && (td as { questions: unknown[] }).questions.length > 0);
            }
            return { name: feature.name || key, key, territories };
          });

        const totalSlots = realFeatures.length * territoryNames.length;
        const covered = realFeatures.reduce((sum, f) => sum + Object.values(f.territories).filter(Boolean).length, 0);
        const coveragePercent = totalSlots > 0 ? Math.round((covered / totalSlots) * 100) : 0;

        setDataHealth({ coveragePercent, features: realFeatures });
      }
    } catch (err) {
      console.error('Failed to load data health:', err);
    } finally {
      setDataHealthLoading(false);
    }
  };

  const handleStartValidation = async () => {
    if (!selectedSolution) return;

    // Save amendments first if any were entered
    if (specAmendments.trim()) {
      const saved = await handleSaveAmendments();
      if (!saved) return;
    }

    try {
      const res = await fetch(`/api/admin/solutions/${selectedSolution.id}/validation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (data.success) {
        setValidationStatus('in_progress');
      } else {
        alert(data.error || 'Failed to start validation');
      }
    } catch (err) {
      console.error('Failed to start validation:', err);
      alert('Failed to connect to server. Please try again.');
    }
  };

  const handleOpenAssignBuilder = (solution: Solution) => {
    setSelectedSolution(solution);
    setSelectedBuilderIds(solution.builder_user_ids || []);
    setModalMode('assign_builder');
  };

  const handleToggleBuilderForSolution = async (builderId: string) => {
    if (!selectedSolution) return;
    if (assigningBuilderId) return; // Prevent concurrent assignments

    const isCurrentlyAssigned = selectedBuilderIds.includes(builderId);
    const action = isCurrentlyAssigned ? 'remove' : 'add';
    setAssigningBuilderId(builderId);

    try {
      const res = await fetch(`/api/admin/solutions/${selectedSolution.id}/builder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ builder_user_id: builderId, action }),
      });
      const data = await res.json();
      if (data.success) {
        // Update local state immediately for responsiveness
        if (isCurrentlyAssigned) {
          setSelectedBuilderIds(prev => prev.filter(id => id !== builderId));
        } else {
          setSelectedBuilderIds(prev => [...prev, builderId]);
        }
        fetchSolutions();
        fetchBuilders();
      } else {
        alert(data.error || 'Failed to update assignment');
      }
    } catch (err) {
      console.error('Failed to update assignment:', err);
      alert('Failed to connect to server. Please try again.');
    } finally {
      setAssigningBuilderId(null);
    }
  };

  // Helper to get builder email by ID
  const getBuilderEmail = (builderId: string | null | undefined): string | null => {
    if (!builderId) return null;
    const user = platformUsers.find(u => u.id === builderId);
    return user?.email || null;
  };

  // Builder CRUD handlers
  const handleCreateBuilder = async () => {
    if (!newBuilderData.email.trim()) {
      alert('Email is required');
      return;
    }
    setBuilderSaving(true);
    try {
      const res = await fetch('/api/admin/builders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newBuilderData),
      });
      const data = await res.json();
      if (data.success) {
        setNewBuilderCredentials(data.credentials);
        setModalMode('builder_credentials');
        setNewBuilderData({ email: '', role: 'builder' });
        fetchBuilders();
        fetchSolutions(); // Refresh platform users list
      } else {
        alert(data.error || 'Failed to create builder');
      }
    } catch (err) {
      console.error('Failed to create builder:', err);
      alert('Failed to connect to server');
    } finally {
      setBuilderSaving(false);
    }
  };

  const handleUpdateBuilderRole = async (builderId: string, newRole: UserRole) => {
    setRoleUpdatingId(builderId);
    try {
      const res = await fetch(`/api/admin/builders/${builderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });
      const data = await res.json();
      if (data.success) {
        fetchBuilders();
        fetchSolutions(); // Refresh platform users
      } else {
        alert(data.error || 'Failed to update role');
      }
    } catch (err) {
      console.error('Failed to update role:', err);
      alert('Failed to connect to server');
    } finally {
      setRoleUpdatingId(null);
    }
  };

  const handleDeleteBuilder = async () => {
    if (!selectedBuilder) return;
    setBuilderSaving(true);
    try {
      const res = await fetch(`/api/admin/builders/${selectedBuilder.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setModalMode(null);
        setSelectedBuilder(null);
        fetchBuilders();
        fetchSolutions(); // Refresh assignments
      } else {
        alert(data.error || 'Failed to delete user');
      }
    } catch (err) {
      console.error('Failed to delete user:', err);
      alert('Failed to connect to server');
    } finally {
      setBuilderSaving(false);
    }
  };

  const handleOpenBuilderClients = (builder: Builder) => {
    setSelectedBuilder(builder);
    setModalMode('manage_builder_clients');
  };

  const handleToggleClientAssignment = async (solutionId: string, builderUserIds: string[] | undefined) => {
    if (!selectedBuilder) return;
    if (assigningClientId) return; // Prevent concurrent assignments

    const isCurrentlyAssigned = builderUserIds?.includes(selectedBuilder.id) || false;
    const action = isCurrentlyAssigned ? 'remove' : 'add';
    setAssigningClientId(solutionId);

    try {
      const res = await fetch(`/api/admin/solutions/${solutionId}/builder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ builder_user_id: selectedBuilder.id, action }),
      });
      const data = await res.json();
      if (data.success) {
        fetchSolutions();
        fetchBuilders();
      } else {
        alert(data.error || 'Failed to update assignment');
      }
    } catch (err) {
      console.error('Failed to update assignment:', err);
      alert('Failed to connect to server');
    } finally {
      setAssigningClientId(null);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
      case 'prd_generated':
        return 'bg-green-100 text-green-800';
      case 'interviewing':
        return 'bg-blue-100 text-blue-800';
      case 'not_started':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-yellow-100 text-yellow-800';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <div className="text-red-500">{error}</div>
        <Button onClick={fetchSolutions}>Try Again</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Tabs */}
      <div className="flex justify-between items-center">
        <div>
          {isJicateAdminOrAbove(userRole) ? (
            <div className="flex items-center gap-4">
              <button
                onClick={() => setActiveTab('solutions')}
                className={`text-2xl font-bold ${activeTab === 'solutions' ? 'text-gray-900' : 'text-gray-400 hover:text-gray-600'}`}
              >
                Clients
              </button>
              <span className="text-gray-300">|</span>
              <button
                onClick={() => setActiveTab('builders')}
                className={`text-2xl font-bold ${activeTab === 'builders' ? 'text-gray-900' : 'text-gray-400 hover:text-gray-600'}`}
              >
                Builders
              </button>
              {isSuperAdmin(userRole) && (
                <>
                  <span className="text-gray-300">|</span>
                  <button
                    onClick={() => setActiveTab('dashboard')}
                    className={`text-2xl font-bold ${activeTab === 'dashboard' ? 'text-gray-900' : 'text-gray-400 hover:text-gray-600'}`}
                  >
                    Dashboard
                  </button>
                  <span className="text-gray-300">|</span>
                  <button
                    onClick={() => setActiveTab('learning')}
                    className={`text-2xl font-bold ${activeTab === 'learning' ? 'text-gray-900' : 'text-gray-400 hover:text-gray-600'}`}
                  >
                    Learning
                  </button>
                </>
              )}
            </div>
          ) : (
            <h1 className="text-2xl font-bold text-gray-900">Solutions</h1>
          )}
          <p className="text-sm text-gray-500">
            {activeTab === 'solutions' ? (
              <>
                {solutions.length} {!seesAllSolutions(userRole) ? 'assigned ' : ''}client{solutions.length !== 1 ? 's' : ''}
                {!isSuperAdmin(userRole) && (
                  <span className={`ml-2 text-xs px-2 py-0.5 rounded ${
                    userRole === 'jicate_admin' ? 'bg-teal-100 text-teal-700' :
                    hasFullAccess(userRole) ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                  }`}>
                    {ROLE_DISPLAY_NAMES[userRole]}
                  </span>
                )}
              </>
            ) : activeTab === 'builders' ? (
              <>{builders.length} builder{builders.length !== 1 ? 's' : ''}</>
            ) : (
              <>Platform overview and pricing</>
            )}
          </p>
        </div>
        {isJicateAdminOrAbove(userRole) && activeTab === 'solutions' && (
          <Button onClick={openCreateModal}>+ New Client</Button>
        )}
        {isJicateAdminOrAbove(userRole) && activeTab === 'builders' && (
          <Button onClick={() => {
            setNewBuilderData({ email: '', role: 'builder' });
            setModalMode('create_builder');
          }}>+ New Builder</Button>
        )}
      </div>

      {/* Solutions Tab Content */}
      {activeTab === 'solutions' && (
        <>
          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold">{solutions.length}</div>
                <div className="text-sm text-gray-500">Total Clients</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold text-blue-600">
                  {solutions.filter(p => p.session?.status === 'interviewing').length}
                </div>
                <div className="text-sm text-gray-500">In Progress</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold text-green-600">
                  {solutions.filter(p => p.specs?.status === 'complete').length}
                </div>
                <div className="text-sm text-gray-500">Completed</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold text-gray-600">
                  {solutions.reduce((sum, p) => sum + (p.specs?.totalQuestions || 0), 0)}
                </div>
                <div className="text-sm text-gray-500">Total Questions</div>
              </CardContent>
            </Card>
          </div>

      {/* Solutions Table */}
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>All Clients</CardTitle>
            <input
              type="text"
              placeholder="Search clients..."
              value={searchQuery}
              onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              className="px-3 py-1.5 text-sm border rounded-md w-64"
            />
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Client</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Contact</th>
                  {seesAllSolutions(userRole) && (
                    <th className="text-left py-3 px-4 font-medium text-gray-600">Builder</th>
                  )}
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Status</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Progress</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Validation</th>
                  <th className="text-right py-3 px-4 font-medium text-gray-600">API Cost</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  // Filter solutions by search query
                  const filtered = searchQuery.trim()
                    ? solutions.filter(s =>
                        s.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        s.slug?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        s.client_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        s.client_email?.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                    : solutions;
                  const totalPages = Math.ceil(filtered.length / SOLUTIONS_PER_PAGE);
                  const paginated = filtered.slice((currentPage - 1) * SOLUTIONS_PER_PAGE, currentPage * SOLUTIONS_PER_PAGE);

                  if (filtered.length === 0) return (
                    <tr>
                      <td colSpan={seesAllSolutions(userRole) ? 8 : 7} className="py-8 text-center text-gray-500">
                        {searchQuery ? `No clients matching "${searchQuery}"` :
                          isJicateAdminOrAbove(userRole)
                            ? 'No clients yet. Click "+ New Client" to add your first client.'
                            : 'No clients assigned to you yet.'}
                      </td>
                    </tr>
                  );

                  return (<>
                    {paginated.map(solution => (
                  <tr key={solution.id} className="border-b hover:bg-gray-50">
                    <td className="py-3 px-4">
                      <div className="font-medium">{solution.name}</div>
                      <div className="text-sm text-gray-500">
                        <a
                          href={`/s/${solution.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline"
                        >
                          /s/{solution.slug}
                        </a>
                      </div>
                      {solution.template && solution.template !== 'generic' && (
                        <span className="inline-block px-1.5 py-0.5 bg-purple-100 text-purple-700 text-xs rounded mt-1">
                          {solution.template?.startsWith('myjkkn-module') ? (solution.template.endsWith('-agentic') ? 'Module (Agentic)' : solution.template.endsWith('-ai-assisted') ? 'Module (AI)' : 'Module') :
                           solution.template?.startsWith('myjkkn-standalone') ? (solution.template.endsWith('-agentic') ? 'Standalone (Agentic)' : solution.template.endsWith('-ai-assisted') ? 'Standalone (AI)' : 'Standalone') :
                           solution.template?.startsWith('myjkkn-child-app') ? (solution.template.endsWith('-agentic') ? 'Child App (Agentic)' : solution.template.endsWith('-ai-assisted') ? 'Child App (AI)' : 'Child App') :
                           solution.template?.startsWith('edu-erp-module') ? (solution.template.endsWith('-agentic') ? 'ERP Module (Agentic)' : solution.template.endsWith('-ai-assisted') ? 'ERP Module (AI)' : 'ERP Module') :
                           solution.template?.startsWith('edu-erp-standalone') ? (solution.template.endsWith('-agentic') ? 'ERP Standalone (Agentic)' : solution.template.endsWith('-ai-assisted') ? 'ERP Standalone (AI)' : 'ERP Standalone') :
                           solution.template?.startsWith('edu-erp-child-app') ? (solution.template.endsWith('-agentic') ? 'ERP Child App (Agentic)' : solution.template.endsWith('-ai-assisted') ? 'ERP Child App (AI)' : 'ERP Child App') :
                           solution.template === 'service-software' ? 'Software' :
                           solution.template === 'service-training' ? 'Training' :
                           solution.template === 'service-content' ? 'Content' : solution.template}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div>{solution.client_name || '-'}</div>
                      <div className="text-sm text-gray-500">{solution.client_email || ''}</div>
                      {notificationCounts[solution.id] && notificationCounts[solution.id].total > 0 && (
                        <div className="flex gap-1 mt-1">
                          {notificationCounts[solution.id].email_sent > 0 && (
                            <span className="text-xs px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700">
                              E {notificationCounts[solution.id].email_sent}
                            </span>
                          )}
                          {notificationCounts[solution.id].email_failed > 0 && (
                            <span className="text-xs px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">
                              E! {notificationCounts[solution.id].email_failed}
                            </span>
                          )}
                          {notificationCounts[solution.id].whatsapp_sent > 0 && (
                            <span className="text-xs px-1.5 py-0.5 rounded-full bg-green-100 text-green-700">
                              WA {notificationCounts[solution.id].whatsapp_sent}
                            </span>
                          )}
                          {notificationCounts[solution.id].whatsapp_failed > 0 && (
                            <span className="text-xs px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">
                              WA! {notificationCounts[solution.id].whatsapp_failed}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    {seesAllSolutions(userRole) && (
                      <td className="py-3 px-4">
                        {(solution.builder_user_ids?.length || 0) > 0 ? (
                          <div className="text-sm">
                            <span className="text-gray-700">
                              {solution.builder_user_ids?.map(id => getBuilderEmail(id)?.split('@')[0]).filter(Boolean).join(', ') || '-'}
                            </span>
                            <button
                              onClick={() => handleOpenAssignBuilder(solution)}
                              className="ml-2 text-blue-600 hover:underline text-xs"
                            >
                              edit
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleOpenAssignBuilder(solution)}
                            className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded hover:bg-gray-200"
                          >
                            Assign
                          </button>
                        )}
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <div className="space-y-1">
                        <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(solution.session?.status || 'not_started')}`}>
                          {solution.session?.status || 'Not Started'}
                        </span>
                        {solution.build_report && !solution.validation_report && (
                          <span className="ml-1 text-xs px-1.5 py-0.5 rounded bg-blue-100 text-blue-600">
                            Reported
                          </span>
                        )}
                        {solution.validation_report && (
                          <span className="ml-1 text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-600">
                            Loop Closed
                          </span>
                        )}
                        {/* Show validation status if there are pending questions */}
                        {(() => {
                          const vs = solution.validation_state;
                          if (!vs || !vs.cycles || vs.cycles.length === 0) return null;
                          const latestCycle = vs.cycles[vs.cycles.length - 1];
                          const pendingCount = (latestCycle?.questions || []).filter(q => !q.answer).length;
                          if (pendingCount > 0) {
                            return (
                              <div className="mt-1">
                                <span className="text-xs px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 font-medium">
                                  ⏳ Awaiting Client ({pendingCount})
                                </span>
                              </div>
                            );
                          }
                          // All validation cycles answered - show if score < 100
                          const score = typeof vs.currentScore === 'number' ? vs.currentScore : 0;
                          if (score < 100) {
                            return (
                              <div className="mt-1">
                                <span className="text-xs px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">
                                  Ready to re-validate
                                </span>
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      {solution.specs ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-gray-200 rounded-full h-2 w-24">
                              <div
                                className={`h-2 rounded-full ${
                                  solution.specs.status === 'complete' ? 'bg-green-500' : 'bg-blue-500'
                                }`}
                                style={{ width: `${Math.min(100, (solution.specs.totalQuestions / 60) * 100)}%` }}
                              />
                            </div>
                            <span className="text-xs text-gray-500">
                              {solution.specs.totalQuestions}q
                            </span>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs text-gray-500">
                              {solution.specs.featuresCount} features
                            </span>
                            <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${
                              solution.specs.coveragePercent >= 90 ? 'bg-green-100 text-green-700' :
                              solution.specs.coveragePercent >= 75 ? 'bg-yellow-100 text-yellow-700' :
                              solution.specs.coveragePercent > 0 ? 'bg-red-100 text-red-700' :
                              'bg-gray-100 text-gray-500'
                            }`} title="Data Completeness: % of feature×territory slots that have at least 1 question. Measures breadth of coverage, not answer quality. Run AI Analysis for a quality-based Intent Score.">
                              {solution.specs.coveragePercent}% data
                            </span>
                            {solution.specs.hasFakeFeatures && (
                              <span className="text-xs px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 font-medium" title="Misrouted follow-up data detected — use Repair Specs to fix">
                                Needs repair
                              </span>
                            )}
                            {solution.build_analysis && (
                              <span className="text-xs px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-medium" title={`Repo analyzed: ${solution.build_analysis.repositoryName || solution.build_analysis.repositoryUrl || ''}`}>
                                Analyzed
                              </span>
                            )}
                            {solution.validation_report && (
                              <span className="text-xs px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 font-medium" title="Compliance report available">
                                Complied
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    {/* Validation Cycles Column */}
                    <td className="py-3 px-4">
                      {solution.validation_state && solution.validation_state.cycles?.length > 0 ? (
                        <div className="space-y-1">
                          {/* Current Score */}
                          <div className="flex items-center gap-2">
                            {(() => {
                              const score = typeof solution.validation_state.currentScore === 'number'
                                ? solution.validation_state.currentScore
                                : 0;
                              return (
                                <div className={`text-sm font-bold ${
                                  score >= 100 ? 'text-green-600' :
                                  score >= 80 ? 'text-blue-600' :
                                  score >= 50 ? 'text-orange-600' : 'text-red-600'
                                }`}>
                                  {score}%
                                </div>
                              );
                            })()}
                            <span className="text-xs text-gray-400" title="Intent Score: AI judges whether the answers are detailed enough to actually build the software. Different from Data Completeness which only counts slots filled.">intent</span>
                          </div>
                          {/* Cycle Progress */}
                          <div className="flex gap-1">
                            {solution.validation_state.cycles.map((cycle, idx) => {
                              // Use truthy check - answersSubmittedAt could be null OR undefined
                              const hasAnswers = !!cycle.answersSubmittedAt;
                              const pendingCount = (cycle.questions || []).filter(q => !q.answer).length;
                              const cycleScore = typeof cycle.score === 'number' ? cycle.score : 0;
                              return (
                                <div
                                  key={idx}
                                  className={`w-5 h-5 rounded text-xs flex items-center justify-center font-medium ${
                                    hasAnswers
                                      ? 'bg-green-100 text-green-700'
                                      : pendingCount > 0
                                      ? 'bg-orange-100 text-orange-700'
                                      : 'bg-gray-100 text-gray-500'
                                  }`}
                                  title={`Cycle ${cycle.cycleNumber}: ${cycleScore}% - ${hasAnswers ? 'Answered' : `${pendingCount} pending`}`}
                                >
                                  {cycle.cycleNumber}
                                </div>
                              );
                            })}
                          </div>
                          {/* Pending Questions */}
                          {(() => {
                            const latestCycle = solution.validation_state.cycles[solution.validation_state.cycles.length - 1];
                            const pending = (latestCycle?.questions || []).filter(q => !q.answer).length;
                            return pending > 0 ? (
                              <div className="text-xs text-orange-600">
                                {pending} pending
                              </div>
                            ) : null;
                          })()}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {solution.apiCost || solution.validationCost ? (
                        <div className="text-sm space-y-1">
                          {solution.apiCost && (
                            <div>
                              <span className="font-medium">${solution.apiCost.totalCost.toFixed(2)}</span>
                              <span className="text-xs text-gray-400 ml-1">int</span>
                            </div>
                          )}
                          {solution.validationCost && (
                            <div>
                              <span className="font-medium text-purple-600">+${solution.validationCost.totalCost.toFixed(2)}</span>
                              <span className="text-xs text-gray-400 ml-1">val</span>
                            </div>
                          )}
                          <div className="text-xs text-gray-400">
                            {((solution.apiCost?.inputTokens || 0) + (solution.validationCost?.inputTokens || 0)) / 1000 > 0 && (
                              <>{(((solution.apiCost?.inputTokens || 0) + (solution.validationCost?.inputTokens || 0)) / 1000).toFixed(0)}k in / {(((solution.apiCost?.outputTokens || 0) + (solution.validationCost?.outputTokens || 0)) / 1000).toFixed(0)}k out</>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-2">
                        {/* Assigned Only (builder) can only view - no action buttons */}
                        {!hasFullAccess(userRole) ? (
                          <span className="text-xs text-gray-400">View only</span>
                        ) : (
                          <>
                            {/* Admin and Super Admin can see action buttons */}
                            {solution.specs && solution.specs.totalQuestions > 0 && (
                              <>
                                <button
                                  onClick={() => handleViewSpecs(solution)}
                                  className="text-sm text-blue-600 hover:underline"
                                >
                                  Specs
                                </button>
                                <button
                                  onClick={() => handleValidate(solution, false)}
                                  className="text-sm text-purple-600 hover:underline font-medium"
                                >
                                  Validate
                                </button>
                                {solution.specs?.status === 'complete' && (
                                  <button
                                    onClick={() => handleBuildPrompt(solution)}
                                    className="text-sm text-green-600 hover:underline font-medium"
                                  >
                                    Build
                                  </button>
                                )}
                                {solution.specs?.status === 'complete' && (
                                  <button
                                    onClick={() => handleOpenValidation(solution)}
                                    title={!solution.validation_report && !solution.build_analysis
                                      ? 'No build analysis yet — run Analyze Build first for best results'
                                      : undefined}
                                    className={`text-xs px-2 py-1 rounded ${
                                      solution.validation_report
                                        ? 'bg-green-50 text-green-600 hover:bg-green-100'
                                        : solution.build_analysis
                                          ? 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                                          : 'bg-gray-50 text-gray-400 hover:bg-gray-100'
                                    }`}
                                  >
                                    {solution.validation_report ? 'Report' : 'Loop'}
                                  </button>
                                )}
                                {solution.specs?.status === 'complete' && (
                                  <button
                                    onClick={() => handleOpenLearnings(solution)}
                                    className={`text-xs px-2 py-1 rounded ${
                                      solution.build_learnings
                                        ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                                        : 'bg-gray-50 text-gray-400 hover:bg-gray-100'
                                    }`}
                                  >
                                    Learnings
                                  </button>
                                )}
                                {/* Phase 9 — Build & Validate */}
                                {solution.specs?.status === 'complete' && (
                                  <button
                                    onClick={() => handleOpenBuildValidate(solution)}
                                    className="text-xs px-2 py-1 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                                  >
                                    Build &amp; Validate
                                  </button>
                                )}
                                {solution.specs?.status === 'complete' && (
                                  <button
                                    onClick={() => handleOpenCompliance(solution)}
                                    className="text-xs px-2 py-1 rounded bg-violet-50 text-violet-700 hover:bg-violet-100"
                                  >
                                    Compliance
                                  </button>
                                )}
                                {solution.specs?.status === 'complete' && (
                                  <button
                                    onClick={() => handleOpenReviewStatus(solution)}
                                    className="text-xs px-2 py-1 rounded bg-teal-50 text-teal-700 hover:bg-teal-100"
                                  >
                                    Review
                                  </button>
                                )}
                              </>
                            )}
                            <button
                              onClick={() => handleOpenComms(solution)}
                              className={`text-xs px-2 py-1 rounded ${
                                notificationCounts[solution.id]?.total
                                  ? 'bg-purple-50 text-purple-700 hover:bg-purple-100'
                                  : 'bg-gray-50 text-gray-400 hover:bg-gray-100'
                              }`}
                            >
                              Comms{notificationCounts[solution.id]?.total ? ` (${notificationCounts[solution.id].total})` : ''}
                            </button>
                            <button
                              onClick={() => openEditModal(solution)}
                              className="text-sm text-gray-600 hover:underline"
                            >
                              Edit
                            </button>
                            {solution.session && (
                              <button
                                onClick={() => handleResetSession(solution.id)}
                                className="text-sm text-orange-600 hover:underline"
                              >
                                Reset
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setSelectedSolution(solution);
                                setModalMode('delete');
                              }}
                              className="text-sm text-red-600 hover:underline"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                    {/* Pagination controls */}
                    {totalPages > 1 && (
                      <tr>
                        <td colSpan={seesAllSolutions(userRole) ? 8 : 7} className="py-3 px-4">
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-gray-500">
                              Showing {(currentPage - 1) * SOLUTIONS_PER_PAGE + 1}-{Math.min(currentPage * SOLUTIONS_PER_PAGE, filtered.length)} of {filtered.length}
                            </span>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="px-3 py-1 text-sm border rounded disabled:opacity-40"
                              >
                                Previous
                              </button>
                              <span className="px-3 py-1 text-sm">
                                Page {currentPage} of {totalPages}
                              </span>
                              <button
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                className="px-3 py-1 text-sm border rounded disabled:opacity-40"
                              >
                                Next
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>);
                })()}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
        </>
      )}

      {/* Builders Tab Content - Super Admin / JICATE Admin */}
      {activeTab === 'builders' && isJicateAdminOrAbove(userRole) && (
        <Card>
          <CardHeader>
            <CardTitle>Builders</CardTitle>
          </CardHeader>
          <CardContent>
            {/* Role guide */}
            <div className="mb-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <div className="font-semibold text-amber-800 mb-1">Super Admin</div>
                <p className="text-amber-700">Full platform control. Dashboard, create &amp; delete clients, manage builders, run validation.</p>
              </div>
              <div className="rounded-lg border border-teal-200 bg-teal-50 p-3">
                <div className="font-semibold text-teal-800 mb-1">JICATE Admin</div>
                <p className="text-teal-700">All clients visible. Create clients, manage builders, run validation, export specs.</p>
              </div>
              <div className="rounded-lg border border-purple-200 bg-purple-50 p-3">
                <div className="font-semibold text-purple-800 mb-1">Admin</div>
                <p className="text-purple-700">Edit assigned clients, run validation, export specs. Cannot create or delete clients.</p>
              </div>
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
                <div className="font-semibold text-blue-800 mb-1">Assigned Only</div>
                <p className="text-blue-700">View-only access to assigned clients. Can see interview progress and specs but cannot edit.</p>
              </div>
            </div>
            {buildersLoading || !buildersFetched ? (
              <div className="py-8 text-center text-gray-500">Loading...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-4 font-medium text-gray-600">Email</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">Role</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">Assigned</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">Last Login</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {builders.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-gray-500">
                          No users yet. Click &quot;+ New Builder&quot; to add a builder.
                        </td>
                      </tr>
                    )}
                    {builders.map(builder => {
                      const isSelf = builder.email?.toLowerCase() === SUPER_ADMIN_EMAIL;
                      return (
                      <tr key={builder.id} className="border-b hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <div className="font-medium">{builder.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          {isSelf ? (
                            <span className="text-xs px-2 py-1 rounded bg-amber-50 text-amber-700 border border-amber-200 font-medium">
                              Super Admin
                            </span>
                          ) : builder.role === 'jicate_admin' && !isSuperAdmin(userRole) ? (
                            <span className="text-xs px-2 py-1 rounded bg-teal-50 text-teal-700 border border-teal-200 font-medium">
                              JICATE Admin
                            </span>
                          ) : (
                            <select
                              value={builder.role}
                              onChange={(e) => handleUpdateBuilderRole(builder.id, e.target.value as UserRole)}
                              disabled={roleUpdatingId === builder.id}
                              className={`text-xs px-2 py-1 rounded border ${
                                roleUpdatingId === builder.id
                                  ? 'opacity-50 cursor-wait'
                                  : builder.role === 'jicate_admin'
                                  ? 'bg-teal-50 text-teal-700 border-teal-200'
                                  : builder.role === 'admin'
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}
                            >
                              {isSuperAdmin(userRole) && (
                                <option value="jicate_admin">JICATE Admin</option>
                              )}
                              <option value="admin">Admin</option>
                              <option value="builder">Assigned Only</option>
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {isSelf ? (
                            <span className="text-sm text-gray-400">All</span>
                          ) : (
                            <button
                              onClick={() => handleOpenBuilderClients(builder)}
                              className={`text-sm hover:underline ${
                                builder.assigned_solutions > 0 ? 'text-blue-600' : 'text-blue-500'
                              }`}
                            >
                              {builder.assigned_solutions > 0 ? (
                                <>{builder.assigned_solutions} client{builder.assigned_solutions > 1 ? 's' : ''}</>
                              ) : (
                                <>+ Assign</>
                              )}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-500">
                          {builder.last_sign_in_at
                            ? new Date(builder.last_sign_in_at).toLocaleDateString()
                            : 'Never'}
                        </td>
                        <td className="py-3 px-4">
                          {!isSelf && !(builder.role === 'jicate_admin' && !isSuperAdmin(userRole)) && (
                            <button
                              onClick={() => {
                                setSelectedBuilder(builder);
                                setModalMode('delete_builder');
                              }}
                              className="text-sm text-red-600 hover:underline"
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Dashboard Tab Content */}
      {activeTab === 'dashboard' && isSuperAdmin(userRole) && (() => {
        // Helper: relative time
        const timeAgo = (date: string) => {
          const diff = Date.now() - new Date(date).getTime();
          if (diff < 0) return 'just now';
          const mins = Math.floor(diff / 60000);
          if (mins < 1) return 'just now';
          if (mins < 60) return `${mins}m ago`;
          const hours = Math.floor(mins / 60);
          if (hours < 24) return `${hours}h ago`;
          const days = Math.floor(hours / 24);
          if (days === 1) return 'yesterday';
          if (days < 30) return `${days}d ago`;
          return `${Math.floor(days / 30)}mo ago`;
        };

        // Business overview calculations
        const totalRevenue = solutions.reduce((sum, s) => sum + (s.pricing_estimate?.finalPrice || 0), 0);
        const totalAiCost = solutions.reduce((sum, s) => sum + (s.pricing_estimate?.aiDevCost || 0), 0);
        const margin = totalRevenue > 0 ? ((totalRevenue - totalAiCost) / totalRevenue * 100) : 0;
        const pricedCount = solutions.filter(s => s.pricing_estimate).length;

        // Pipeline funnel counts — each solution goes into exactly one stage
        // Priority: built > validated > interviewDone > interviewing > notStarted (catch-all)
        const built = solutions.filter(s => s.build_analysis).length;
        const validated = solutions.filter(s => !s.build_analysis && s.validation_report).length;
        const interviewDone = solutions.filter(s => !s.build_analysis && !s.validation_report && (s.session?.status === 'completed' || s.session?.status === 'prd_generated' || s.session?.status === 'submitted')).length;
        const interviewing = solutions.filter(s => !s.build_analysis && !s.validation_report && (s.session?.status === 'interviewing' || s.session?.status === 'brief_submitted' || s.session?.status === 'capabilities_confirmed')).length;
        const notStarted = solutions.length - built - validated - interviewDone - interviewing;
        const pipeline = { built, validated, interviewDone, interviewing, notStarted };
        const pipelineTotal = Math.max(solutions.length, 1);

        // Activity feed
        const activityFeed = solutions.flatMap(s => {
          const events: { date: string; text: string; color: string }[] = [];
          if (s.created_at) events.push({ date: s.created_at, text: `New client: ${s.name}`, color: 'text-blue-600' });
          if (s.session?.started_at) events.push({ date: s.session.started_at, text: `${s.name} started interview`, color: 'text-indigo-600' });
          if (s.session?.completed_at) events.push({ date: s.session.completed_at, text: `${s.name} completed interview (${s.session.total_questions} questions)`, color: 'text-green-600' });
          if (s.validation_state?.cycles) {
            s.validation_state.cycles.forEach(c => {
              events.push({ date: c.createdAt, text: `${s.name} validation cycle ${c.cycleNumber} (score: ${c.score}%)`, color: 'text-amber-600' });
            });
          }
          if (s.build_analysis?.analyzedAt) events.push({ date: s.build_analysis.analyzedAt, text: `${s.name} build analyzed`, color: 'text-purple-600' });
          if (s.pricing_estimate?.calculatedAt) events.push({ date: s.pricing_estimate.calculatedAt, text: `${s.name} priced at $${s.pricing_estimate.finalPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: 'text-emerald-600' });
          return events;
        }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 10);

        return (
        <>
          {/* Section 1: Business Overview */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <Card>
              <CardContent className="pt-4 pb-3">
                <p className="text-xs text-gray-500 mb-1">Total Revenue</p>
                <p className="text-2xl font-bold text-emerald-700">
                  ${totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-3">
                <p className="text-xs text-gray-500 mb-1">Total AI Costs</p>
                <p className="text-2xl font-bold text-indigo-700">
                  ${totalAiCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-3">
                <p className="text-xs text-gray-500 mb-1">Profit Margin</p>
                <p className={`text-2xl font-bold ${pricedCount === 0 ? 'text-gray-400' : margin > 80 ? 'text-green-700' : margin > 50 ? 'text-yellow-600' : 'text-red-600'}`}>
                  {pricedCount === 0 ? '-' : `${margin.toFixed(1)}%`}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-3">
                <p className="text-xs text-gray-500 mb-1">Clients Priced</p>
                <p className="text-2xl font-bold text-gray-700">
                  {pricedCount} / {solutions.length}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Section 2: Pipeline Funnel */}
          <Card className="mb-6">
            <CardContent className="pt-4 pb-4">
              <h3 className="text-sm font-medium text-gray-700 mb-3">Pipeline Funnel</h3>
              <div className="flex items-center gap-1 text-xs mb-2">
                {[
                  { label: 'Not Started', count: pipeline.notStarted, color: 'bg-gray-400' },
                  { label: 'Interviewing', count: pipeline.interviewing, color: 'bg-blue-500' },
                  { label: 'Interview Done', count: pipeline.interviewDone, color: 'bg-indigo-500' },
                  { label: 'Validated', count: pipeline.validated, color: 'bg-amber-500' },
                  { label: 'Built', count: pipeline.built, color: 'bg-emerald-500' },
                ].map((stage, i) => (
                  <div key={i} className="flex-1 text-center">
                    <div className="font-medium text-gray-700">{stage.count}</div>
                    <div className="text-gray-500">{stage.label}</div>
                  </div>
                ))}
              </div>
              <div className="flex h-3 rounded-full overflow-hidden bg-gray-100">
                {[
                  { count: pipeline.notStarted, color: 'bg-gray-300' },
                  { count: pipeline.interviewing, color: 'bg-blue-400' },
                  { count: pipeline.interviewDone, color: 'bg-indigo-400' },
                  { count: pipeline.validated, color: 'bg-amber-400' },
                  { count: pipeline.built, color: 'bg-emerald-400' },
                ].map((stage, i) => (
                  stage.count > 0 ? (
                    <div
                      key={i}
                      className={`${stage.color} transition-all`}
                      style={{ width: `${(stage.count / pipelineTotal) * 100}%` }}
                    />
                  ) : null
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Section 3: Builder Workload + Recent Activity side by side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            {/* Builder Workload */}
            <Card>
              <CardContent className="pt-4 pb-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">Builder Workload</h3>
                {buildersLoading || !buildersFetched ? (
                  <p className="text-xs text-gray-400 italic">Loading builders...</p>
                ) : builders.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">No builders registered</p>
                ) : (() => {
                  const maxAssigned = Math.max(...builders.map(b => b.assigned_solutions), 1);
                  return (
                  <div className="space-y-2">
                    {builders.map(builder => {
                      const barWidth = (builder.assigned_solutions / maxAssigned) * 100;
                      return (
                        <div key={builder.id} className="flex items-center gap-3 text-xs">
                          <div className="w-32 truncate text-gray-700 font-medium" title={builder.email}>
                            {builder.email.split('@')[0]}
                          </div>
                          <div className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
                            <div
                              className="h-full bg-blue-400 rounded-full transition-all"
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          <div className="w-6 text-center text-gray-600 font-medium">
                            {builder.assigned_solutions}
                          </div>
                          <div className="w-16 text-right text-gray-400">
                            {builder.last_sign_in_at ? timeAgo(builder.last_sign_in_at) : 'never'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  );
                })()}
              </CardContent>
            </Card>

            {/* Recent Activity */}
            <Card>
              <CardContent className="pt-4 pb-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">Recent Activity</h3>
                {activityFeed.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">No activity yet</p>
                ) : (
                  <div className="space-y-2">
                    {activityFeed.map((event, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs">
                        <div className="w-1.5 h-1.5 mt-1.5 rounded-full bg-gray-300 flex-shrink-0" />
                        <div className="flex-1">
                          <span className={event.color}>{event.text}</span>
                        </div>
                        <div className="text-gray-400 flex-shrink-0 w-16 text-right">
                          {timeAgo(event.date)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Section 4: Pricing Table */}
          <h3 className="text-sm font-medium text-gray-700 mb-3">Pricing</h3>
          <Card>
            <CardContent className="p-0">
              <table className="w-full">
                <thead>
                  <tr className="border-b bg-gray-50 text-xs text-gray-500">
                    <th className="text-left py-3 px-4 font-medium">Client</th>
                    <th className="text-left py-3 px-2 font-medium">Template</th>
                    <th className="text-right py-3 px-2 font-medium">AI Dev Cost</th>
                    <th className="text-center py-3 px-2 font-medium">Category</th>
                    <th className="text-center py-3 px-2 font-medium">Complexity</th>
                    <th className="text-right py-3 px-2 font-medium">Subtotal</th>
                    <th className="text-center py-3 px-2 font-medium">Discount</th>
                    <th className="text-right py-3 px-2 font-medium">Final Price</th>
                    <th className="text-center py-3 px-4 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {solutions.map(solution => {
                    const pe = solution.pricing_estimate;
                    return (
                      <tr key={solution.id} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <div className="font-medium text-sm text-gray-900">{solution.name}</div>
                          {solution.client_name && (
                            <div className="text-xs text-gray-500">{solution.client_name}</div>
                          )}
                        </td>
                        <td className="py-3 px-2">
                          <span className="inline-block px-1.5 py-0.5 bg-purple-100 text-purple-700 text-xs rounded">
                            {pe?.categoryName || solution.template || 'generic'}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-right text-sm">
                          {pe ? (
                            <div>
                              <span className="font-medium">${pe.aiDevCost.toFixed(2)}</span>
                              <div className="text-xs text-gray-400">
                                {pe.aiDevCostSource === 'build_analysis' ? 'from build' : 'from specs'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-gray-300">-</span>
                          )}
                        </td>
                        <td className="py-3 px-2 text-center text-sm">
                          {pe ? (
                            <span className="font-medium text-gray-700">&times;{pe.categoryMultiplier}</span>
                          ) : (
                            <span className="text-gray-300">-</span>
                          )}
                        </td>
                        <td className="py-3 px-2 text-center text-sm">
                          {pe ? (
                            <span className="font-medium text-gray-700" title={pe.complexityFactors.join(', ')}>
                              &times;{pe.complexityMultiplier}
                            </span>
                          ) : (
                            <span className="text-gray-300">-</span>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right text-sm font-medium text-gray-700">
                          {pe ? `$${pe.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}
                        </td>
                        <td className="py-3 px-2 text-center text-sm">
                          {pe && pe.partnerDiscount > 0 ? (
                            <span className="text-red-600 font-medium">
                              -{pe.partnerDiscount}%
                              <span className="block text-xs text-red-400">{pe.partnerStatus.toUpperCase()}</span>
                            </span>
                          ) : pe ? (
                            <span className="text-gray-300">0%</span>
                          ) : (
                            <span className="text-gray-300">-</span>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right">
                          {pe ? (
                            <span className="text-lg font-bold text-emerald-700">
                              ${pe.finalPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          ) : (
                            <span className="text-gray-300 text-sm">Not calculated</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => handleCalculatePricing(solution)}
                            disabled={pricingLoading}
                            className="text-xs px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-md disabled:opacity-50 transition-colors"
                          >
                            {pricingLoading ? '...' : pe ? 'Recalculate' : 'Calculate'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Expanded pricing detail for selected solution */}
          {pricingEstimate && (
            <Card className="mt-4">
              <CardContent className="pt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">Last Calculated Breakdown</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Cost Breakdown */}
                  <div className="rounded-lg p-4 bg-indigo-50 border border-indigo-200">
                    <h4 className="text-sm font-medium text-indigo-800 mb-2">Total AI Dev Cost: ${pricingEstimate.aiDevCost.toFixed(2)}</h4>
                    <div className="space-y-1.5 text-xs">
                      {pricingEstimate.costBreakdown && (
                        <>
                          <div className="flex justify-between">
                            <span className="text-indigo-600">Interview API</span>
                            <span className="font-medium text-indigo-800">${pricingEstimate.costBreakdown.interviewCost.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-indigo-600">Validation API</span>
                            <span className="font-medium text-indigo-800">${pricingEstimate.costBreakdown.validationCost.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-indigo-600">Build Analysis API</span>
                            <span className="font-medium text-indigo-800">${pricingEstimate.costBreakdown.buildAnalysisCost.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-indigo-600">
                              Development {pricingEstimate.aiDevCostSource === 'specs_estimate' ? '(estimated)' : '(from code)'}
                            </span>
                            <span className="font-medium text-indigo-800">${pricingEstimate.costBreakdown.devEstimateCost.toFixed(2)}</span>
                          </div>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-indigo-400 mt-2 italic">Opus 4.6 pricing ($15/$75 per M tokens)</p>
                  </div>

                  {/* Price Calculation */}
                  <div className="rounded-lg p-4 bg-emerald-50 border border-emerald-200">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium text-emerald-800">Customer Price</h4>
                      <span className="text-xl font-bold text-emerald-900">
                        ${pricingEstimate.finalPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-emerald-700">AI Dev Cost</span>
                        <span className="font-medium text-emerald-800">${pricingEstimate.aiDevCost.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-emerald-700">&times; Category: {pricingEstimate.categoryName}</span>
                        <span className="font-medium text-emerald-800">&times;{pricingEstimate.categoryMultiplier}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-emerald-700">&times; Complexity</span>
                        <span className="font-medium text-emerald-800">&times;{pricingEstimate.complexityMultiplier}</span>
                      </div>
                      <div className="border-t border-emerald-200 my-1" />
                      <div className="flex justify-between">
                        <span className="text-emerald-700">Subtotal</span>
                        <span className="font-medium text-emerald-800">
                          ${pricingEstimate.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                      {pricingEstimate.partnerDiscount > 0 && (
                        <div className="flex justify-between text-red-600">
                          <span>Discount ({pricingEstimate.partnerStatus.toUpperCase()}: {pricingEstimate.partnerDiscount}%)</span>
                          <span className="font-medium">
                            -${pricingEstimate.discountAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Complexity Factors */}
                  <div className="rounded-lg p-4 bg-gray-50 border border-gray-200">
                    <h4 className="text-sm font-medium text-gray-700 mb-2">Complexity Factors</h4>
                    <div className="space-y-1">
                      {pricingEstimate.complexityFactors.map((factor, i) => (
                        <div key={i} className="text-xs text-gray-600 flex items-center gap-2">
                          <span className="w-1.5 h-1.5 bg-gray-400 rounded-full" />
                          {factor}
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-gray-400 mt-3 italic">
                      Calculated {new Date(pricingEstimate.calculatedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </>
        );
      })()}

      {/* Learning Tab */}
      {activeTab === 'learning' && isSuperAdmin(userRole) && (
        <LearningDashboard />
      )}

      {/* Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={() => setModalMode(null)}
        >
          <div
            className={`bg-white rounded-lg p-6 w-full mx-4 max-h-[90vh] overflow-y-auto ${
              modalMode === 'view' || modalMode === 'validate' || modalMode === 'comms' || modalMode === 'build-validate' || modalMode === 'build-progress' || modalMode === 'compliance' || modalMode === 'amendment-editor' || modalMode === 'review-status' ? 'max-w-4xl' : 'max-w-2xl'
            }`}
            onClick={e => e.stopPropagation()}
          >
            {/* Create/Edit Modal */}
            {(modalMode === 'create' || modalMode === 'edit') && (
              <>
                <h2 className="text-xl font-bold mb-4">
                  {modalMode === 'create' ? 'Add New Client' : 'Edit Client'}
                </h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Client / Project Name *
                    </label>
                    <Input
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      placeholder="My Awesome Solution"
                    />
                  </div>
                  {modalMode === 'create' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          URL Slug * (lowercase, no spaces)
                        </label>
                        <Input
                          value={formData.slug}
                          onChange={e => setFormData({
                            ...formData,
                            slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                          })}
                          placeholder="my-awesome-solution"
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          Interview URL: /s/{formData.slug || 'your-slug'}
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Agency *
                        </label>
                        <select
                          value={formData.agency_id}
                          onChange={e => setFormData({ ...formData, agency_id: e.target.value })}
                          className="w-full border rounded-md px-3 py-2"
                        >
                          <option value="">Select Agency</option>
                          {agencies.map(agency => (
                            <option key={agency.id} value={agency.id}>
                              {agency.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Project Type
                        </label>
                        <select
                          value={formData.platform}
                          onChange={e => setFormData({ ...formData, platform: e.target.value, institution_config: null, force_agentic: ['generic', 'service-software', 'service-training', 'service-content'].includes(e.target.value) ? formData.force_agentic : false })}
                          className="w-full border rounded-md px-3 py-2"
                        >
                          <option value="generic">Generic Solution</option>
                          <option value="service-software">JICATE — Software Solution (60-100 questions)</option>
                          <option value="service-training">JICATE — Training Program (20-30 questions)</option>
                          <option value="service-content">JICATE — Content Order (10-15 questions)</option>
                          <option value="myjkkn">MyJKKN Platform</option>
                          <option value="edu-erp">AI Agentic ERP (Any Institution)</option>
                        </select>
                        <p className="text-xs text-gray-500 mt-1">
                          {PLATFORM_DESCRIPTIONS[formData.platform]}
                        </p>
                      </div>

                      {/* AI-Powered toggle — only for generic and service templates */}
                      {['generic', 'service-software', 'service-training', 'service-content'].includes(formData.platform) && (
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={formData.force_agentic}
                            onChange={e => setFormData({ ...formData, force_agentic: e.target.checked })}
                            className="rounded border-gray-300"
                          />
                          <span className="font-medium text-gray-700">AI-Powered Solution</span>
                          <span className="text-xs text-gray-500">— Forces 8 additional AI/agentic questions during interview</span>
                        </label>
                      )}

                      {/* Advanced options: Architecture + AI Level — only for myjkkn */}
                      {formData.platform === 'myjkkn' && (
                        <div>
                          <button
                            type="button"
                            onClick={() => setShowAdvancedTemplate(!showAdvancedTemplate)}
                            className="text-xs text-blue-600 hover:text-blue-800 underline"
                          >
                            {showAdvancedTemplate ? 'Hide advanced options' : 'Advanced options'} (defaults: Module + Fully Agentic)
                          </button>
                          {showAdvancedTemplate && (
                            <div className="mt-2 grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Architecture</label>
                                <select
                                  value={formData.architecture}
                                  onChange={e => setFormData({ ...formData, architecture: e.target.value })}
                                  className="w-full border rounded-md px-3 py-2 text-sm"
                                >
                                  <option value="module">Module (integrates into ERP)</option>
                                  <option value="standalone">Standalone App (separate)</option>
                                  <option value="child-app">Child App (under ERP umbrella)</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">AI Level</label>
                                <select
                                  value={formData.aiLevel}
                                  onChange={e => setFormData({ ...formData, aiLevel: e.target.value })}
                                  className="w-full border rounded-md px-3 py-2 text-sm"
                                >
                                  <option value="agentic">Fully Agentic (recommended)</option>
                                  <option value="ai-assisted">AI-Assisted (recommendations only)</option>
                                  <option value="standard">Standard (no special AI)</option>
                                </select>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {/* Edu-ERP hint — institution details come from the brief */}
                  {formData.platform === 'edu-erp' && (
                    <p className="text-xs text-blue-600 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                      The client will describe their institution in the interview brief. The AI will discover all modules needed, role hierarchy, existing systems, and constraints automatically.
                    </p>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Client Name
                    </label>
                    <Input
                      value={formData.client_name}
                      onChange={e => setFormData({ ...formData, client_name: e.target.value })}
                      placeholder="John Doe"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Client Email * {modalMode === 'create' && <span className="text-gray-400 font-normal">(for interview login)</span>}
                    </label>
                    <Input
                      type="email"
                      value={formData.client_email}
                      onChange={e => setFormData({ ...formData, client_email: e.target.value })}
                      placeholder="john@example.com"
                      required={modalMode === 'create'}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Client WhatsApp Number <span className="text-gray-400 font-normal">(optional)</span>
                    </label>
                    <Input
                      type="tel"
                      value={formData.client_phone}
                      onChange={(e) => setFormData({ ...formData, client_phone: e.target.value })}
                      placeholder="+91 98765 43210"
                    />
                    <p className="text-xs text-gray-500 mt-1">Indian mobile number for WhatsApp notifications</p>
                  </div>

                  {/* Company Context Section */}
                  <div className="border-t pt-4 mt-2">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Company Context <span className="text-gray-400 font-normal normal-case">(enriches interview questions)</span></p>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Client Website <span className="text-gray-400 font-normal">(optional)</span>
                      </label>
                      <div className="flex gap-2">
                        <Input
                          value={formData.client_website}
                          onChange={e => setFormData({ ...formData, client_website: e.target.value })}
                          placeholder="https://example.com"
                          className="flex-1"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          disabled={!formData.client_website.trim() || fetchingCompanyContext}
                          onClick={async () => {
                            setFetchingCompanyContext(true);
                            try {
                              const res = await fetch('/api/admin/fetch-company-context', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ url: formData.client_website }),
                              });
                              const data = await res.json();
                              if (data.success) {
                                setFormData(prev => ({ ...prev, client_company_context: data.companyContext }));
                              } else {
                                alert(data.error || 'Failed to fetch company context');
                              }
                            } catch {
                              alert('Failed to fetch website');
                            } finally {
                              setFetchingCompanyContext(false);
                            }
                          }}
                        >
                          {fetchingCompanyContext ? 'Fetching...' : 'Fetch'}
                        </Button>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">We&apos;ll extract company info to customize interview questions</p>
                    </div>
                    <div className="mt-3">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Company Context <span className="text-gray-400 font-normal">(auto-filled from website, or type manually)</span>
                      </label>
                      <textarea
                        value={formData.client_company_context}
                        onChange={e => setFormData({ ...formData, client_company_context: e.target.value })}
                        placeholder="Industry, products, team size, domain expertise... This context helps the AI interviewer ask smarter, more relevant questions."
                        className="w-full min-h-[100px] rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        rows={4}
                      />
                      {formData.client_company_context && (
                        <p className="text-xs text-green-600 mt-1">Context ready — interview questions will be customized for this client</p>
                      )}
                    </div>
                  </div>

                  {modalMode === 'edit' && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        GitHub Repository URL <span className="text-gray-400 font-normal">(for build analysis)</span>
                      </label>
                      <Input
                        value={formData.repository_url}
                        onChange={e => setFormData({ ...formData, repository_url: e.target.value })}
                        placeholder="https://github.com/owner/repo"
                      />
                      <p className="text-xs text-gray-500 mt-1">Paste the GitHub repo URL to compare built code against interview spec</p>
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-3 mt-6">
                  <Button variant="outline" onClick={() => setModalMode(null)}>
                    Cancel
                  </Button>
                  <Button onClick={modalMode === 'create' ? handleCreate : handleUpdate}>
                    {modalMode === 'create' ? 'Add Client' : 'Save Changes'}
                  </Button>
                </div>
              </>
            )}

            {/* View Specs Modal */}
            {modalMode === 'view' && selectedSolution && (
              <>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h2 className="text-xl font-bold">{selectedSolution.name}</h2>
                    <p className="text-sm text-gray-500">specs.md</p>
                  </div>
                  <div className="flex gap-2">
                    {specsContent && (
                      <>
                        <Button
                          variant="outline"
                          onClick={() => {
                            const blob = new Blob([specsContent], { type: 'text/markdown' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `specs-${selectedSolution.slug}.md`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                        >
                          Markdown
                        </Button>
                        <Button
                          variant="outline"
                          onClick={async () => {
                            try {
                              const res = await fetch(`/api/admin/solutions/${selectedSolution.id}/specs?format=client`);
                              if (!res.ok) throw new Error('Failed to fetch');
                              const data = await res.json();
                              if (!data.document) throw new Error('No document returned');
                              const blob = new Blob([data.document], { type: 'text/markdown' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `requirements-${selectedSolution.slug}.md`;
                              a.click();
                              URL.revokeObjectURL(url);
                            } catch {
                              alert('Failed to download client document');
                            }
                          }}
                        >
                          Client Doc
                        </Button>
                        <Button
                          variant="outline"
                          onClick={async () => {
                            try {
                              const res = await fetch(`/api/admin/solutions/${selectedSolution.id}/specs?format=structured`);
                              if (!res.ok) throw new Error('Failed to fetch');
                              const data = await res.json();
                              const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `specs-${selectedSolution.slug}.json`;
                              a.click();
                              URL.revokeObjectURL(url);
                            } catch {
                              alert('Failed to download JSON specs');
                            }
                          }}
                        >
                          JSON
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {/* Admin Tools with helper descriptions */}
                {hasFullAccess(userRole) && selectedSolution.specs && (
                  <div className="mb-4 space-y-3">
                    {/* Repair Specs */}
                    {!(selectedSolution.specs.coveragePercent >= 100 && !selectedSolution.specs.hasFakeFeatures) && (
                      <div className="flex items-start gap-3 p-3 rounded-lg border border-orange-100 bg-orange-50/50">
                        <Button
                          variant="outline"
                          onClick={() => handleRepairSpecs(selectedSolution)}
                          disabled={repairLoading || synthesizeLoading || buildAnalysisLoading}
                          className="text-orange-600 border-orange-200 hover:bg-orange-50 shrink-0"
                        >
                          {repairLoading ? (
                            <span className="flex items-center gap-2">
                              <span className="animate-spin inline-block w-3 h-3 border-2 border-orange-400 border-t-transparent rounded-full" />
                              Repairing...
                            </span>
                          ) : (
                            <span className="flex items-center gap-1">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                              Repair Specs
                            </span>
                          )}
                        </Button>
                        <div className="text-xs text-orange-700 leading-relaxed">
                          <span className="font-medium">When to use:</span> Data completeness is below 100%, or the heatmap shows red dots. Fixes misrouted follow-up answers and normalizes territory names. Safe to run multiple times — skips if data is already clean.
                        </div>
                      </div>
                    )}

                    {/* Synthesize Build Sections */}
                    <div className="flex items-start gap-3 p-3 rounded-lg border border-purple-100 bg-purple-50/50">
                      <Button
                        variant="outline"
                        onClick={() => handleSynthesizeBuildSections(selectedSolution)}
                        disabled={synthesizeLoading || repairLoading || buildAnalysisLoading}
                        className="text-purple-600 border-purple-200 hover:bg-purple-50 shrink-0"
                      >
                        {synthesizeLoading ? (
                          <span className="flex items-center gap-2">
                            <span className="animate-spin inline-block w-3 h-3 border-2 border-purple-400 border-t-transparent rounded-full" />
                            Synthesizing...
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>
                            Synthesize Build Sections
                          </span>
                        )}
                      </Button>
                      <div className="text-xs text-purple-700 leading-relaxed">
                        <span className="font-medium">When to use:</span> The downloaded spec shows &quot;TBD&quot; in the Role Access Matrix or &quot;To be determined&quot; in New Tables. Uses AI to read the interview answers and generate the Role Access Matrix, database tables, and build checklist. Run after the interview is complete. Re-run anytime to refresh.
                      </div>
                    </div>

                    {/* Analyze Build (only when repo URL is set) */}
                    {selectedSolution.repository_url && (
                      <div className="flex items-start gap-3 p-3 rounded-lg border border-teal-100 bg-teal-50/50">
                        <Button
                          variant="outline"
                          onClick={() => handleAnalyzeBuild(selectedSolution)}
                          disabled={buildAnalysisLoading || synthesizeLoading || repairLoading}
                          className="text-teal-600 border-teal-200 hover:bg-teal-50 shrink-0"
                        >
                          {buildAnalysisLoading ? (
                            <span className="flex items-center gap-2">
                              <span className="animate-spin inline-block w-3 h-3 border-2 border-teal-400 border-t-transparent rounded-full" />
                              Analyzing...
                            </span>
                          ) : (
                            <span className="flex items-center gap-1">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
                              Analyze Build
                            </span>
                          )}
                        </Button>
                        <div className="text-xs text-teal-700 leading-relaxed">
                          <span className="font-medium">When to use:</span> After the code is built and pushed to GitHub. Reads the repo and compares against the interview spec to find gaps: features not built, partial implementations, and things built but not specified.
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Synthesize Result Banner */}
                {synthesizeResult && (
                  <div className={`mb-4 rounded-lg p-3 text-sm ${
                    synthesizeResult.success
                      ? 'bg-purple-50 border border-purple-200 text-purple-700'
                      : 'bg-red-50 border border-red-200 text-red-700'
                  }`}>
                    <div className="font-medium">{synthesizeResult.message}</div>
                    {synthesizeResult.cost && (
                      <div className="mt-1 text-xs opacity-80">
                        Cost: ${synthesizeResult.cost.totalCost.toFixed(4)} ({synthesizeResult.cost.inputTokens} in / {synthesizeResult.cost.outputTokens} out tokens)
                      </div>
                    )}
                  </div>
                )}

                {/* Repair Result Banner */}
                {repairResult && (
                  <div className={`mb-4 rounded-lg p-3 text-sm ${
                    repairResult.migratedQuestions === 0 && repairResult.normalizedTerritories === 0
                      ? 'bg-blue-50 border border-blue-200 text-blue-700'
                      : repairResult.success
                      ? 'bg-green-50 border border-green-200 text-green-700'
                      : 'bg-red-50 border border-red-200 text-red-700'
                  }`}>
                    <div className="font-medium">{repairResult.message}</div>
                    {repairResult.migratedQuestions > 0 && (
                      <div className="mt-1">
                        {repairResult.migratedQuestions} question{repairResult.migratedQuestions !== 1 ? 's' : ''} migrated
                        {repairResult.normalizedTerritories > 0 && `, ${repairResult.normalizedTerritories} territor${repairResult.normalizedTerritories !== 1 ? 'ies' : 'y'} normalized`}
                        {repairResult.coverageBefore !== undefined && repairResult.coverageAfter !== undefined && (
                          <span className="ml-2 font-medium">
                            Coverage: {repairResult.coverageBefore}% → {repairResult.coverageAfter}%
                          </span>
                        )}
                      </div>
                    )}
                    {repairResult.details && repairResult.details.length > 0 && repairResult.details.length <= 10 && (
                      <ul className="mt-2 text-xs space-y-0.5 opacity-80">
                        {repairResult.details.map((d, i) => <li key={i}>{d}</li>)}
                      </ul>
                    )}
                    {repairResult.details && repairResult.details.length > 10 && (
                      <p className="mt-1 text-xs opacity-80">{repairResult.details.length} changes made. Check console for full details.</p>
                    )}
                  </div>
                )}

                {/* Build Analysis Results */}
                {buildAnalysisResult && (
                  <div className="mb-4">
                    {!buildAnalysisResult.success ? (
                      <div className="rounded-lg p-3 text-sm bg-red-50 border border-red-200 text-red-700">
                        <div className="font-medium">{buildAnalysisResult.message}</div>
                      </div>
                    ) : buildAnalysisResult.analysis && (
                      <div className="space-y-3">
                        {/* Summary */}
                        <div className="rounded-lg p-3 bg-teal-50 border border-teal-200">
                          <div className="flex items-center justify-between mb-2">
                            <h3 className="text-sm font-medium text-teal-800">Build Analysis Report</h3>
                            <span className="text-xs text-teal-600">
                              {buildAnalysisResult.analysis.filesRead} files read &middot; ${buildAnalysisResult.analysis.tokensUsed.cost.toFixed(4)}
                            </span>
                          </div>
                          <p className="text-sm text-teal-700">{buildAnalysisResult.analysis.report.summary}</p>
                        </div>

                        {/* Missing Features (red) */}
                        {buildAnalysisResult.analysis.report.specifiedNotBuilt.length > 0 && (
                          <div className="rounded-lg p-3 bg-red-50 border border-red-200">
                            <h4 className="text-sm font-medium text-red-800 mb-2">Specified but Not Built ({buildAnalysisResult.analysis.report.specifiedNotBuilt.length})</h4>
                            <div className="space-y-2">
                              {buildAnalysisResult.analysis.report.specifiedNotBuilt.map((item, i) => (
                                <div key={i} className="text-sm">
                                  <div className="flex items-center gap-2">
                                    <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${
                                      item.severity === 'critical' ? 'bg-red-200 text-red-800' :
                                      item.severity === 'major' ? 'bg-orange-200 text-orange-800' :
                                      'bg-yellow-200 text-yellow-800'
                                    }`}>{item.severity}</span>
                                    <span className="font-medium text-red-700">{item.featureName}</span>
                                  </div>
                                  <p className="text-red-600 text-xs mt-0.5 ml-16">{item.details}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Partial Implementations (orange with % bars) */}
                        {buildAnalysisResult.analysis.report.partialImplementations.length > 0 && (
                          <div className="rounded-lg p-3 bg-orange-50 border border-orange-200">
                            <h4 className="text-sm font-medium text-orange-800 mb-2">Partial Implementations ({buildAnalysisResult.analysis.report.partialImplementations.length})</h4>
                            <div className="space-y-3">
                              {buildAnalysisResult.analysis.report.partialImplementations.map((item, i) => (
                                <div key={i} className="text-sm">
                                  <div className="flex items-center justify-between">
                                    <span className="font-medium text-orange-700">{item.featureName}</span>
                                    <span className="text-xs text-orange-600">{Math.round(item.completionEstimate * 100)}%</span>
                                  </div>
                                  <div className="w-full bg-orange-200 rounded-full h-1.5 mt-1">
                                    <div className="bg-orange-500 h-1.5 rounded-full" style={{ width: `${Math.round(item.completionEstimate * 100)}%` }} />
                                  </div>
                                  <p className="text-orange-600 text-xs mt-1">Built: {item.implemented}</p>
                                  <p className="text-orange-600 text-xs">Missing: {item.missing}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Built but Not Specified (yellow) */}
                        {buildAnalysisResult.analysis.report.builtNotSpecified.length > 0 && (
                          <div className="rounded-lg p-3 bg-yellow-50 border border-yellow-200">
                            <h4 className="text-sm font-medium text-yellow-800 mb-2">Built but Not Specified ({buildAnalysisResult.analysis.report.builtNotSpecified.length})</h4>
                            <div className="space-y-1">
                              {buildAnalysisResult.analysis.report.builtNotSpecified.map((item, i) => (
                                <div key={i} className="text-sm">
                                  <span className="font-mono text-xs text-yellow-700">{item.filePath}</span>
                                  <span className="text-yellow-600 text-xs ml-2">{item.description}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Clarifying Questions (blue) */}
                        {buildAnalysisResult.analysis.report.clarifyingQuestions.length > 0 && (
                          <div className="rounded-lg p-3 bg-blue-50 border border-blue-200">
                            <h4 className="text-sm font-medium text-blue-800 mb-2">Clarifying Questions ({buildAnalysisResult.analysis.report.clarifyingQuestions.length})</h4>
                            <div className="space-y-2">
                              {buildAnalysisResult.analysis.report.clarifyingQuestions.map((item, i) => (
                                <div key={i} className="text-sm">
                                  <p className="text-blue-700 font-medium">{item.question}</p>
                                  <p className="text-blue-600 text-xs">{item.reason}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Tech Stack Match */}
                        {buildAnalysisResult.analysis.report.techStackMatch.mismatches.length > 0 && (
                          <div className="rounded-lg p-3 bg-gray-50 border border-gray-200">
                            <h4 className="text-sm font-medium text-gray-800 mb-2">Tech Stack Mismatches</h4>
                            <div className="text-xs text-gray-600 space-y-1">
                              {buildAnalysisResult.analysis.report.techStackMatch.mismatches.map((m, i) => (
                                <p key={i}>{m}</p>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Dev Cost Estimate */}
                        {buildAnalysisResult.analysis.devCostEstimate && (
                          <div className="rounded-lg p-3 bg-indigo-50 border border-indigo-200">
                            <div className="flex items-center justify-between mb-2">
                              <h4 className="text-sm font-medium text-indigo-800">Estimated Claude Code Dev Cost</h4>
                              <span className="text-lg font-bold text-indigo-900">
                                ${buildAnalysisResult.analysis.devCostEstimate.estimatedCost.toFixed(2)}
                              </span>
                            </div>
                            <div className="text-xs text-indigo-700 mb-2">
                              {buildAnalysisResult.analysis.devCostEstimate.totalFiles} files &middot; {buildAnalysisResult.analysis.devCostEstimate.totalLines.toLocaleString()} lines of code
                            </div>
                            <div className="space-y-1 mb-2">
                              {buildAnalysisResult.analysis.devCostEstimate.breakdown.map((item, i) => (
                                <div key={i} className="flex justify-between text-xs">
                                  <span className="text-indigo-600">{item.category} ({item.files} files, {item.lines.toLocaleString()} lines)</span>
                                  <span className="font-medium text-indigo-800">${item.cost.toFixed(2)}</span>
                                </div>
                              ))}
                            </div>
                            <p className="text-xs text-indigo-500 italic">
                              {buildAnalysisResult.analysis.devCostEstimate.assumptions}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Data Health Section */}
                {dataHealth && (
                  <div className="mb-4">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-sm font-medium text-gray-700">Data Completeness</h3>
                      <span className={`text-sm font-bold px-2 py-0.5 rounded ${
                        dataHealth.coveragePercent >= 90 ? 'bg-green-100 text-green-700' :
                        dataHealth.coveragePercent >= 75 ? 'bg-yellow-100 text-yellow-700' :
                        'bg-red-100 text-red-700'
                      }`} title="% of feature×territory grid with at least 1 question">
                        {dataHealth.coveragePercent}%
                      </span>
                    </div>
                    <div className="overflow-x-auto border rounded-lg">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-gray-50 border-b">
                            <th className="text-left py-1.5 px-2 font-medium text-gray-600 sticky left-0 bg-gray-50">Feature</th>
                            {Object.entries(TERRITORY_NAMES).map(([key, name]) => (
                              <th key={key} className="py-1.5 px-1 font-medium text-gray-500 text-center" title={name}>
                                {name.length > 6 ? name.substring(0, 5) + '.' : name}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {dataHealth.features.map((feature) => (
                            <tr key={feature.key} className="border-b last:border-b-0 hover:bg-gray-50">
                              <td className="py-1 px-2 text-gray-700 truncate max-w-[150px] sticky left-0 bg-white" title={feature.name}>
                                {feature.name}
                              </td>
                              {Object.keys(TERRITORY_NAMES).map((territory) => (
                                <td key={territory} className="py-1 px-1 text-center">
                                  {feature.territories[territory] ? (
                                    <span className="inline-block w-3 h-3 rounded-full bg-green-500" title="Covered" />
                                  ) : (
                                    <span className="inline-block w-3 h-3 rounded-full bg-red-200" title="Missing" />
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {dataHealthLoading && !dataHealth && (
                  <div className="mb-4 text-xs text-gray-400 animate-pulse">Loading coverage data...</div>
                )}

                <div className="bg-gray-50 rounded-lg p-4 max-h-[40vh] overflow-y-auto">
                  {specsLoading && (
                    <div className="text-gray-500 animate-pulse">Loading specs...</div>
                  )}
                  {specsError && (
                    <div className="text-red-500">{specsError}</div>
                  )}
                  {specsContent && !specsLoading && (
                    <pre className="whitespace-pre-wrap text-sm font-mono">{specsContent}</pre>
                  )}
                </div>
                <div className="flex justify-end mt-4">
                  <Button onClick={() => setModalMode(null)}>Close</Button>
                </div>
              </>
            )}

            {/* Delete Confirmation Modal */}
            {modalMode === 'delete' && selectedSolution && (
              <>
                <h2 className="text-xl font-bold text-red-600 mb-4">Delete Client</h2>
                <p className="text-gray-600 mb-4">
                  Are you sure you want to delete <strong>{selectedSolution.name}</strong>?
                  This will permanently remove:
                </p>
                <ul className="list-disc list-inside text-gray-600 mb-4">
                  <li>The client configuration</li>
                  <li>All interview sessions and progress</li>
                  <li>All collected specs and data</li>
                </ul>
                <p className="text-red-600 font-medium mb-4">This action cannot be undone.</p>
                <div className="flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setModalMode(null)}>
                    Cancel
                  </Button>
                  <Button
                    className="bg-red-600 hover:bg-red-700"
                    onClick={handleDelete}
                  >
                    Delete Client
                  </Button>
                </div>
              </>
            )}

            {/* Client Credentials Modal */}
            {modalMode === 'credentials' && clientCredentials && (() => {
              const loginUrl = (typeof window !== 'undefined' ? window.location.origin : '') + clientCredentials.loginUrl;
              const allCredentials = `Login URL: ${loginUrl}\nEmail: ${clientCredentials.email}\nPassword: ${clientCredentials.password}`;
              return (
              <>
                <h2 className="text-xl font-bold text-green-600 mb-4">Client Created Successfully!</h2>
                <p className="text-gray-600 mb-4">
                  Share these credentials with your client so they can complete the interview at their convenience.
                </p>
                <div className="bg-gray-50 rounded-lg p-4 space-y-2 mb-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-500 w-20 shrink-0">Email</span>
                    <code className="flex-1 bg-white px-3 py-1.5 rounded border text-sm truncate">{clientCredentials.email}</code>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-500 w-20 shrink-0">Password</span>
                    <code className="flex-1 bg-white px-3 py-1.5 rounded border text-sm font-mono truncate">{clientCredentials.password}</code>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-500 w-20 shrink-0">Login URL</span>
                    <code className="flex-1 bg-white px-3 py-1.5 rounded border text-sm break-all">{loginUrl}</code>
                  </div>
                </div>
                <Button
                  className="w-full mb-4"
                  onClick={(e) => {
                    navigator.clipboard.writeText(allCredentials);
                    const btn = e.currentTarget;
                    btn.textContent = 'Copied!';
                    setTimeout(() => { btn.textContent = 'Copy All Credentials'; }, 2000);
                  }}
                >
                  Copy All Credentials
                </Button>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4">
                  <p className="text-sm text-yellow-800">
                    <strong>Important:</strong> Save these credentials now. The password will not be shown again.
                  </p>
                </div>
                <div className="flex justify-end">
                  <Button variant="outline" onClick={() => {
                    setModalMode(null);
                    setClientCredentials(null);
                  }}>
                    Done
                  </Button>
                </div>
              </>
              );
            })()}

            {/* Validation Modal */}
            {modalMode === 'validate' && selectedSolution && (
              <>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h2 className="text-xl font-bold">{selectedSolution.name}</h2>
                    <p className="text-sm text-gray-500">Intent Capture Validation</p>
                  </div>
                </div>

                {validationLoading && (
                  <div className="py-12 text-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-4" />
                    <div className="text-gray-600">Analyzing intent capture coverage...</div>
                  </div>
                )}

                {!validationLoading && validationResult && (
                  <div className="space-y-6">
                    {/* Overall Score */}
                    <div className={`p-4 rounded-lg border-2 ${
                      validationResult.coverage.overall >= 80 ? 'bg-green-50 border-green-200' :
                      validationResult.coverage.overall >= 50 ? 'bg-yellow-50 border-yellow-200' :
                      'bg-red-50 border-red-200'
                    }`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-end gap-6">
                          {/* Primary: Intent Score (AI-judged) */}
                          <div>
                            <div className="text-3xl font-bold">
                              {validationResult.validation?.intentCaptureScore ?? validationResult.coverage.overall}%
                            </div>
                            <div className="text-sm text-gray-600">Intent Score <span className="text-xs text-gray-400">(AI-judged build readiness)</span></div>
                          </div>
                          {/* Secondary: Data Completeness (math) */}
                          <div className="text-right">
                            <div className="text-lg font-semibold text-gray-500">
                              {validationResult.coverage.overall}%
                            </div>
                            <div className="text-xs text-gray-400">Data Completeness</div>
                          </div>
                        </div>
                        {validationResult.validation?.verdict && (
                          <div className={`px-3 py-1 rounded-full text-sm font-medium ${
                            validationResult.validation.verdict === 'READY' ? 'bg-green-200 text-green-800' :
                            validationResult.validation.verdict === 'NEEDS_WORK' ? 'bg-yellow-200 text-yellow-800' :
                            'bg-red-200 text-red-800'
                          }`}>
                            {validationResult.validation.verdict}
                          </div>
                        )}
                      </div>
                      {validationResult.validation?.verdictReason && (
                        <p className="mt-2 text-sm text-gray-700">{validationResult.validation.verdictReason}</p>
                      )}
                    </div>

                    {/* Score Explanation Card */}
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs text-gray-600 leading-relaxed space-y-2">
                      <div className="flex gap-3">
                        <div className="shrink-0 w-5 h-5 rounded-full bg-gray-300 text-white flex items-center justify-center text-[10px] font-bold mt-0.5">?</div>
                        <div className="space-y-2">
                          <div>
                            <span className="font-semibold text-gray-700">Intent Score</span> — AI reads every answer and judges: &quot;Could a developer actually build this from what we have?&quot; It considers answer quality, depth, clarity, and whether critical details are missing. A territory with vague answers scores lower than one with specific, actionable answers.
                          </div>
                          <div>
                            <span className="font-semibold text-gray-700">Data Completeness</span> — Simple math: what % of (features x 11 territories) have at least 1 question answered. It only checks &quot;did we ask about it?&quot; — not whether the answer is good enough to build from.
                          </div>
                          <div className="text-gray-500 italic">
                            Why they differ: You can have 100% Data Completeness (asked about everything) but a lower Intent Score (answers were too vague to build from). Or 80% Data Completeness but a high Intent Score (the answers you do have are extremely detailed and clear).
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Territory Coverage */}
                    <div>
                      <h3 className="font-medium mb-3">Territory Coverage <span className="text-xs font-normal text-gray-400">(% of features with data per territory)</span></h3>
                      <div className="grid grid-cols-2 gap-2">
                        {Object.entries(TERRITORY_NAMES).map(([key, name]) => {
                          const coverage = validationResult.coverage.byTerritory[key];
                          const status = validationResult.validation?.territoryAnalysis?.[key]?.status;
                          return (
                            <div key={key} className="flex items-center gap-2">
                              <div className={`w-3 h-3 rounded-full ${
                                status === 'complete' || (coverage?.percentage ?? 0) >= 80 ? 'bg-green-500' :
                                status === 'partial' || (coverage?.percentage ?? 0) >= 40 ? 'bg-yellow-500' :
                                'bg-red-500'
                              }`} />
                              <span className="text-sm flex-1">{name}</span>
                              <span className="text-xs text-gray-500">{coverage?.percentage ?? 0}%</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Critical Gaps */}
                    {(validationResult.validation?.criticalGaps?.length || validationResult.coverage.gaps.length > 0) && (
                      <div>
                        <h3 className="font-medium mb-2 text-red-700">Critical Gaps</h3>
                        <ul className="list-disc list-inside text-sm text-red-600 space-y-1">
                          {(validationResult.validation?.criticalGaps || validationResult.coverage.gaps).map((gap, i) => (
                            <li key={i}>{gap}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Recommendations */}
                    {validationResult.validation?.recommendations && validationResult.validation.recommendations.length > 0 && (
                      <div>
                        <h3 className="font-medium mb-2 text-blue-700">Recommendations</h3>
                        <ul className="list-disc list-inside text-sm text-blue-600 space-y-1">
                          {validationResult.validation.recommendations.map((rec, i) => (
                            <li key={i}>{rec}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Strength Areas */}
                    {validationResult.validation?.strengthAreas && validationResult.validation.strengthAreas.length > 0 && (
                      <div>
                        <h3 className="font-medium mb-2 text-green-700">Strengths</h3>
                        <ul className="list-disc list-inside text-sm text-green-600 space-y-1">
                          {validationResult.validation.strengthAreas.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Validation Cycle Status Section */}
                    {validationResult.validation && (
                      <div className="mt-4 border-t pt-4">
                        <h3 className="font-medium mb-1">Iterative Validation</h3>
                        <p className="text-xs text-gray-400 mb-3">Each cycle generates follow-up questions for gaps. The Intent Score rises as the client answers them, until it reaches 100%.</p>

                        {/* Show validation state info after running evaluation */}
                        {validationStateData && (
                          <div className={`rounded-lg p-4 ${
                            validationStateData.currentScore >= 100
                              ? 'bg-green-50 border border-green-200'
                              : validationStateData.pendingQuestions > 0
                              ? 'bg-blue-50 border border-blue-200'
                              : 'bg-orange-50 border border-orange-200'
                          }`}>
                            <div className="flex items-center gap-2 mb-2">
                              <span className={`text-2xl font-bold ${
                                validationStateData.currentScore >= 100 ? 'text-green-700' :
                                validationStateData.currentScore >= 80 ? 'text-blue-700' :
                                validationStateData.currentScore >= 50 ? 'text-orange-700' : 'text-red-700'
                              }`}>
                                {validationStateData.currentScore}%
                              </span>
                              <span className="text-sm text-gray-600">
                                Intent Capture Score
                              </span>
                              {validationStateData.totalCycles > 1 && (
                                <span className="text-xs text-gray-500">
                                  (Cycle {validationStateData.cycleNumber})
                                </span>
                              )}
                            </div>

                            {validationStateData.currentScore >= 100 ? (
                              <p className="text-sm text-green-600">
                                Specs are complete! Ready for PRD generation.
                              </p>
                            ) : validationStateData.pendingQuestions > 0 ? (
                              <>
                                <p className="text-sm text-blue-700 mb-2">
                                  {validationStateData.pendingQuestions} follow-up questions generated for the client.
                                  They will see these questions at their interview page.
                                </p>
                                <a
                                  href={`/s/${selectedSolution.slug}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-sm text-blue-700 hover:underline"
                                >
                                  View client interview page →
                                </a>
                              </>
                            ) : (
                              <p className="text-sm text-orange-700">
                                Run &quot;Full AI Validation&quot; to generate follow-up questions for gaps.
                              </p>
                            )}
                          </div>
                        )}

                        {/* If no validation state yet, show prompt to run full validation */}
                        {!validationStateData && (
                          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                            <p className="text-sm text-gray-600">
                              Run &quot;Full AI Validation&quot; to analyze specs and generate targeted follow-up questions for the client.
                              The process will iterate until specs reach 100% completion.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex justify-between mt-6">
                  <div className="flex gap-2">
                    {!validationLoading && validationResult && !validationResult.validation && (
                      <div className="flex items-center gap-3">
                        <Button
                          variant="outline"
                          onClick={() => handleValidate(selectedSolution, true)}
                          className="text-purple-600 border-purple-200 hover:bg-purple-50"
                        >
                          Run Full AI Analysis
                        </Button>
                        <span className="text-xs text-gray-400 max-w-xs">AI reads all answers to generate the Intent Score, find gaps, and create follow-up questions for the client.</span>
                      </div>
                    )}
                  </div>
                  <Button onClick={() => {
                    setModalMode(null);
                    setValidationResult(null);
                    setValidationStateData(null);
                  }}>
                    Close
                  </Button>
                </div>
              </>
            )}

            {/* Build Prompt Modal */}
            {modalMode === 'build' && selectedSolution && (
              <>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h2 className="text-xl font-bold">{selectedSolution.name}</h2>
                    <p className="text-sm text-gray-500">Claude Code Build Prompt</p>
                  </div>
                  <div className="flex gap-2">
                    {buildPrompt && !specsLoading && (
                      <>
                        <Button
                          variant="outline"
                          className="border-amber-300 text-amber-700 hover:bg-amber-50"
                          onClick={handleValidateBuildPrompt}
                          disabled={buildGapsLoading}
                        >
                          {buildGapsLoading ? 'Validating...' : 'Validate Before Build'}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            const prompt = getEnhancedBuildPrompt();
                            navigator.clipboard.writeText(prompt);
                            setBuildCopied(true);
                            setTimeout(() => setBuildCopied(false), 2000);
                          }}
                        >
                          {buildCopied ? 'Copied!' : 'Copy to Clipboard'}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-sm text-gray-600 mb-4">
                  Copy this prompt and paste it into Claude Code to build the solution.
                  {buildGaps && buildGaps.length > 0 && (
                    <span className="text-amber-600 ml-1">
                      {Object.keys(gapResolutions).length}/{buildGaps.length} gaps resolved — resolved gaps are appended to the copied prompt.
                    </span>
                  )}
                </p>

                {/* Gaps Checklist */}
                {buildGaps && buildGaps.length > 0 && (
                  <div className="mb-4 border border-amber-200 rounded-lg bg-amber-50 p-4 max-h-[35vh] overflow-y-auto">
                    <h3 className="font-semibold text-amber-800 mb-3">
                      Pre-Build Gaps ({buildGaps.length} found)
                    </h3>
                    <div className="space-y-3">
                      {buildGaps.map((gap) => {
                        const resolved = gapResolutions[gap.id];
                        return (
                          <div
                            key={gap.id}
                            className={`p-3 rounded border ${resolved ? 'bg-green-50 border-green-200' : 'bg-white border-gray-200'}`}
                          >
                            <div className="flex items-start gap-2">
                              <span className={`inline-block px-1.5 py-0.5 text-xs rounded font-medium ${
                                gap.severity === 'critical' ? 'bg-red-100 text-red-700' :
                                gap.severity === 'important' ? 'bg-amber-100 text-amber-700' :
                                'bg-gray-100 text-gray-600'
                              }`}>
                                {gap.severity}
                              </span>
                              <span className="text-xs text-gray-400 uppercase">{gap.category.replace(/_/g, ' ')}</span>
                            </div>
                            <p className="font-medium text-sm mt-1">{gap.title}</p>
                            <p className="text-xs text-gray-600 mt-1">{gap.detail}</p>
                            {resolved ? (
                              <p className="text-xs text-green-700 mt-2 font-medium">
                                Resolved: {resolved.type === 'acceptable' ? 'Accept as assumption' : resolved.value}
                              </p>
                            ) : (
                              <div className="flex gap-2 mt-2">
                                <button
                                  className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
                                  onClick={() => handleResolveGap(gap.id, 'default', gap.suggestedDefault)}
                                >
                                  Use Default: {gap.suggestedDefault.substring(0, 40)}{gap.suggestedDefault.length > 40 ? '...' : ''}
                                </button>
                                <button
                                  className="text-xs px-2 py-1 bg-purple-100 text-purple-700 rounded hover:bg-purple-200"
                                  onClick={() => {
                                    const answer = window.prompt(`Custom answer for: ${gap.title}`, gap.suggestedDefault);
                                    if (answer) handleResolveGap(gap.id, 'custom', answer);
                                  }}
                                >
                                  Custom
                                </button>
                                <button
                                  className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded hover:bg-gray-200"
                                  onClick={() => handleResolveGap(gap.id, 'acceptable', '')}
                                >
                                  Accept as Assumption
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="bg-gray-50 rounded-lg p-4 max-h-[60vh] overflow-y-auto">
                  {specsLoading && (
                    <div className="text-gray-500 animate-pulse">Generating build prompt...</div>
                  )}
                  {buildPrompt && !specsLoading && (
                    <pre className="whitespace-pre-wrap text-sm font-mono">{getEnhancedBuildPrompt()}</pre>
                  )}
                </div>
                <div className="flex justify-end mt-4 gap-3">
                  {buildPrompt && !specsLoading && (
                    <Button
                      className="bg-green-600 hover:bg-green-700 text-white"
                      onClick={() => {
                        const prompt = getEnhancedBuildPrompt();
                        navigator.clipboard.writeText(prompt);
                        setBuildCopied(true);
                        setTimeout(() => setBuildCopied(false), 2000);
                      }}
                    >
                      {buildCopied ? 'Copied!' : 'Copy & Build'}
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => {
                    setModalMode(null);
                    setBuildGaps(null);
                    setGapResolutions({});
                  }}>
                    Close
                  </Button>
                </div>
              </>
            )}

            {/* Learnings Modal */}
            {modalMode === 'learnings' && selectedSolution && (
              <>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h2 className="text-xl font-bold">{selectedSolution.name}</h2>
                    <p className="text-sm text-gray-500">Build Learnings — ASSUMPTIONS.md Analysis</p>
                  </div>
                  <Button variant="outline" onClick={() => setModalMode(null)}>Close</Button>
                </div>

                {!learningsResult && (
                  <div className="space-y-4">
                    <p className="text-sm text-gray-600">
                      Paste the ASSUMPTIONS.md file from a completed Claude Code build. Claude will categorize each assumption as:
                    </p>
                    <div className="flex gap-3 text-xs">
                      <span className="px-2 py-1 bg-red-100 text-red-700 rounded">Interview Gap — should have asked</span>
                      <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded">Inference Gap — could have inferred</span>
                      <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded">Irreducible — builder decides</span>
                    </div>
                    <textarea
                      value={learningsInput}
                      onChange={(e) => setLearningsInput(e.target.value)}
                      placeholder="Paste ASSUMPTIONS.md content here..."
                      className="w-full h-48 p-3 border rounded-lg text-sm font-mono resize-none"
                    />
                    <Button
                      onClick={handleSubmitLearnings}
                      disabled={learningsLoading || !learningsInput.trim()}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      {learningsLoading ? 'Analyzing...' : 'Analyze Assumptions'}
                    </Button>
                  </div>
                )}

                {learningsResult && (
                  <div className="space-y-4">
                    {/* Summary Cards */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-center">
                        <div className="text-2xl font-bold text-red-700">{learningsResult.summary.interviewGaps}</div>
                        <div className="text-xs text-red-600">Interview Gaps</div>
                        <div className="text-xs text-red-400 mt-1">Should have asked</div>
                      </div>
                      <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-center">
                        <div className="text-2xl font-bold text-amber-700">{learningsResult.summary.inferenceGaps}</div>
                        <div className="text-xs text-amber-600">Inference Gaps</div>
                        <div className="text-xs text-amber-400 mt-1">Could have inferred</div>
                      </div>
                      <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-center">
                        <div className="text-2xl font-bold text-gray-700">{learningsResult.summary.irreducible}</div>
                        <div className="text-xs text-gray-600">Irreducible</div>
                        <div className="text-xs text-gray-400 mt-1">Builder decides</div>
                      </div>
                    </div>

                    {/* Learnings List */}
                    <div className="max-h-[45vh] overflow-y-auto space-y-2">
                      {learningsResult.learnings.map((learning) => (
                        <div
                          key={learning.id}
                          className={`p-3 rounded border ${
                            learning.category === 'interview_gap' ? 'bg-red-50 border-red-200' :
                            learning.category === 'inference_gap' ? 'bg-amber-50 border-amber-200' :
                            'bg-gray-50 border-gray-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${
                              learning.category === 'interview_gap' ? 'bg-red-100 text-red-700' :
                              learning.category === 'inference_gap' ? 'bg-amber-100 text-amber-700' :
                              'bg-gray-100 text-gray-600'
                            }`}>
                              {learning.category.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <p className="text-sm font-medium">{learning.assumption}</p>
                          <p className="text-xs text-gray-600 mt-1">{learning.explanation}</p>
                          {learning.suggestedImprovement && (
                            <p className="text-xs text-blue-600 mt-1 font-medium">
                              Improvement: {learning.suggestedImprovement}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Re-analyze */}
                    <div className="flex gap-3">
                      <Button
                        variant="outline"
                        onClick={() => setLearningsResult(null)}
                      >
                        Re-analyze
                      </Button>
                      <span className="text-xs text-gray-400 self-center">
                        Analyzed {(() => { const d = new Date(learningsResult.submittedAt); return isNaN(d.getTime()) ? 'recently' : d.toLocaleDateString(); })()}
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Validation Modal */}
            {modalMode === 'validation' && selectedSolution && (
              <>
                <h2 className="text-xl font-bold mb-1">Close the Loop</h2>
                <p className="text-sm text-gray-500 mb-4">{selectedSolution.name}</p>

                {validationStatus === 'none' && (
                  <div className="space-y-4">
                    {/* Build Analysis Required Warning */}
                    {!selectedSolution.build_analysis && (
                      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                        <p className="font-medium text-red-800 mb-2">
                          {!selectedSolution.repository_url
                            ? 'GitHub Repository Required'
                            : 'Build Analysis Required'}
                        </p>
                        <p className="text-red-700 text-sm">
                          {!selectedSolution.repository_url
                            ? 'Add a GitHub repository URL first (Edit → Repository URL), then run Analyze Build so the validation interview can ask informed questions about actual code gaps.'
                            : 'Run "Analyze Build" first so the validation interview can ask informed questions about actual code gaps instead of generic questions.'}
                        </p>
                        <p className="text-red-600 text-xs mt-2">
                          Without build analysis, the AI has no context about what was actually built and will ask generic questions.
                        </p>
                      </div>
                    )}

                    {/* Spec Amendments Section */}
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                      <p className="font-medium text-amber-800 mb-2">Any Changes Since Original Interview?</p>
                      <p className="text-amber-700 text-sm mb-3">
                        Has the intent evolved? Any new requirements or changed priorities?
                        Note them here — the validation will account for these changes.
                      </p>
                      <textarea
                        value={specAmendments}
                        onChange={(e) => setSpecAmendments(e.target.value)}
                        placeholder="e.g., &quot;We now need mobile support. The reporting feature is lower priority. Add export to PDF.&quot;"
                        className="w-full h-24 p-3 text-sm border rounded resize-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                      />
                      {specAmendments.trim() && (
                        <p className="text-xs text-amber-600 mt-2">
                          These amendments will be included in the validation context.
                        </p>
                      )}
                    </div>

                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm">
                      <p className="font-medium text-blue-800 mb-2">Validation Interview</p>
                      <p className="text-blue-700">
                        The AI agent will know both the original specs and what was built.
                        It asks 15-30 targeted questions to validate if the build matches the intent.
                      </p>
                      <ul className="mt-2 text-blue-600 space-y-1">
                        <li>• First impressions and overall assessment</li>
                        <li>• Feature-by-feature validation</li>
                        <li>• Gap analysis (missing or extra features)</li>
                        <li>• Quality and polish check</li>
                        <li>• Next steps and priorities</li>
                      </ul>
                    </div>
                    <p className="text-xs text-gray-500">
                      The same client who did the original interview should take this validation.
                    </p>
                    <button
                      onClick={handleStartValidation}
                      disabled={amendmentsSaving || !selectedSolution.build_analysis}
                      className="w-full px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 text-sm font-medium disabled:opacity-50"
                    >
                      {amendmentsSaving ? 'Saving amendments...' : !selectedSolution.build_analysis ? 'Run Analyze Build First' : 'Start Validation Interview'}
                    </button>
                  </div>
                )}

                {validationStatus === 'in_progress' && (
                  <div className="space-y-4">
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-sm">
                      <p className="font-medium text-yellow-800">Validation in Progress</p>
                      <p className="text-yellow-700 mt-1">
                        The client needs to complete the validation interview.
                      </p>
                    </div>
                    <a
                      href={`/s/${selectedSolution.slug}?round=2`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm font-medium text-center"
                    >
                      Open Validation Interview
                    </a>
                  </div>
                )}

                {validationStatus === 'complete' && validationReportContent && (
                  <div className="space-y-4">
                    <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm">
                      <span className="font-medium text-green-800">Loop Closed</span>
                      <span className="text-green-600 ml-2">Validation complete</span>
                    </div>
                    <div className="border rounded-lg p-4 bg-gray-50 max-h-[400px] overflow-y-auto">
                      <pre className="whitespace-pre-wrap text-sm font-mono">{validationReportContent}</pre>
                    </div>
                    <button
                      onClick={() => {
                        const blob = new Blob([validationReportContent], { type: 'text/markdown' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `validation-report-${selectedSolution.slug}.md`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="w-full px-4 py-2 border rounded hover:bg-gray-50 text-sm"
                    >
                      Download Validation Report
                    </button>
                  </div>
                )}

                <div className="flex justify-end mt-4">
                  <button
                    onClick={() => setModalMode(null)}
                    className="px-4 py-2 text-sm border rounded hover:bg-gray-50"
                  >
                    Close
                  </button>
                </div>
              </>
            )}

            {/* Assign Builders Modal */}
            {modalMode === 'assign_builder' && selectedSolution && (
              <>
                <h2 className="text-xl font-bold mb-1">Assign Builders</h2>
                <p className="text-sm text-gray-500 mb-4">
                  {selectedSolution.name} — Click to assign/unassign builders
                </p>

                <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                  {platformUsers.length === 0 ? (
                    <p className="text-gray-500 text-center py-4">No builders available</p>
                  ) : (
                    platformUsers.map(user => {
                      const isAssigned = selectedBuilderIds.includes(user.id);

                      return (
                        <div
                          key={user.id}
                          className={`flex items-center justify-between p-3 rounded-lg border ${
                            isAssigned
                              ? 'bg-blue-50 border-blue-200'
                              : 'bg-white border-gray-200 hover:border-blue-300'
                          }`}
                        >
                          <div className="flex-1">
                            <div className="font-medium">{user.email}</div>
                            <div className="text-xs text-gray-500">
                              {ROLE_DISPLAY_NAMES[user.role] || user.role}
                            </div>
                          </div>
                          <button
                            onClick={() => handleToggleBuilderForSolution(user.id)}
                            disabled={assigningBuilderId !== null}
                            className={`px-3 py-1.5 text-sm rounded ${
                              assigningBuilderId === user.id
                                ? 'opacity-50 cursor-wait'
                                : assigningBuilderId !== null
                                ? 'opacity-30 cursor-not-allowed'
                                : isAssigned
                                ? 'bg-blue-600 text-white hover:bg-blue-700'
                                : 'bg-gray-100 text-gray-700 hover:bg-blue-100 hover:text-blue-700'
                            }`}
                          >
                            {assigningBuilderId === user.id ? 'Saving...' : isAssigned ? 'Assigned ✓' : 'Assign'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex justify-end mt-6">
                  <Button onClick={() => setModalMode(null)}>
                    Done
                  </Button>
                </div>
              </>
            )}

            {/* Create Builder Modal */}
            {modalMode === 'create_builder' && (
              <>
                <h2 className="text-xl font-bold mb-4">Add New Builder</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Email *
                    </label>
                    <Input
                      type="email"
                      value={newBuilderData.email}
                      onChange={e => setNewBuilderData({ ...newBuilderData, email: e.target.value })}
                      placeholder="builder@example.com"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Role
                    </label>
                    <select
                      value={newBuilderData.role}
                      onChange={e => setNewBuilderData({ ...newBuilderData, role: e.target.value as UserRole })}
                      className="w-full border rounded-md px-3 py-2"
                    >
                      <option value="builder">Assigned Only (view only)</option>
                      <option value="admin">Admin (can edit assigned)</option>
                      {isSuperAdmin(userRole) && (
                        <option value="jicate_admin">JICATE Admin (all solutions)</option>
                      )}
                    </select>
                  </div>
                  <div className="bg-gray-50 border rounded p-3 text-sm text-gray-600">
                    A secure password will be auto-generated. Share the credentials with the new user.
                  </div>
                </div>
                <div className="flex justify-end gap-3 mt-6">
                  <Button variant="outline" onClick={() => setModalMode(null)}>
                    Cancel
                  </Button>
                  <Button onClick={handleCreateBuilder} disabled={builderSaving}>
                    {builderSaving ? 'Creating...' : 'Create User'}
                  </Button>
                </div>
              </>
            )}

            {/* Builder Credentials Modal */}
            {modalMode === 'builder_credentials' && newBuilderCredentials && (() => {
              const builderLoginUrl = (typeof window !== 'undefined' ? window.location.origin : '') + '/admin/login';
              const allBuilderCredentials = `Login URL: ${builderLoginUrl}\nEmail: ${newBuilderCredentials.email}\nPassword: ${newBuilderCredentials.password}`;
              return (
              <>
                <h2 className="text-xl font-bold text-green-600 mb-4">User Created Successfully!</h2>
                <p className="text-gray-600 mb-4">
                  Share these credentials with the new user. The password will not be shown again.
                </p>
                <div className="bg-gray-50 rounded-lg p-4 space-y-2 mb-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-500 w-20 shrink-0">Email</span>
                    <code className="flex-1 bg-white px-3 py-1.5 rounded border text-sm truncate">{newBuilderCredentials.email}</code>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-500 w-20 shrink-0">Password</span>
                    <code className="flex-1 bg-white px-3 py-1.5 rounded border text-sm font-mono truncate">{newBuilderCredentials.password}</code>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-500 w-20 shrink-0">Login URL</span>
                    <code className="flex-1 bg-white px-3 py-1.5 rounded border text-sm break-all">{builderLoginUrl}</code>
                  </div>
                </div>
                <Button
                  className="w-full mb-4"
                  onClick={(e) => {
                    navigator.clipboard.writeText(allBuilderCredentials);
                    const btn = e.currentTarget;
                    btn.textContent = 'Copied!';
                    setTimeout(() => { btn.textContent = 'Copy All Credentials'; }, 2000);
                  }}
                >
                  Copy All Credentials
                </Button>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4">
                  <p className="text-sm text-yellow-800">
                    <strong>Important:</strong> Save these credentials now. The password will not be shown again.
                  </p>
                </div>
                <div className="flex justify-end">
                  <Button variant="outline" onClick={() => {
                    setModalMode(null);
                    setNewBuilderCredentials(null);
                  }}>
                    Done
                  </Button>
                </div>
              </>
              );
            })()}

            {/* Delete Builder Modal */}
            {modalMode === 'delete_builder' && selectedBuilder && (
              <>
                <h2 className="text-xl font-bold text-red-600 mb-4">Delete User</h2>
                <p className="text-gray-600 mb-4">
                  Are you sure you want to delete <strong>{selectedBuilder.email}</strong>?
                </p>
                {selectedBuilder.assigned_solutions > 0 && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4">
                    <p className="text-sm text-yellow-800">
                      <strong>Note:</strong> This user has {selectedBuilder.assigned_solutions} assigned client(s).
                      These will be unassigned automatically.
                    </p>
                  </div>
                )}
                <p className="text-red-600 font-medium mb-4">This action cannot be undone.</p>
                <div className="flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setModalMode(null)}>
                    Cancel
                  </Button>
                  <Button
                    className="bg-red-600 hover:bg-red-700"
                    onClick={handleDeleteBuilder}
                    disabled={builderSaving}
                  >
                    {builderSaving ? 'Deleting...' : 'Delete User'}
                  </Button>
                </div>
              </>
            )}

            {/* Manage Builder Clients Modal */}
            {modalMode === 'manage_builder_clients' && selectedBuilder && (
              <>
                <h2 className="text-xl font-bold mb-1">Manage Assignments</h2>
                <p className="text-sm text-gray-500 mb-4">
                  {selectedBuilder.email} — Click to assign/unassign clients
                </p>

                <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                  {solutions.length === 0 ? (
                    <p className="text-gray-500 text-center py-4">No clients available</p>
                  ) : (
                    solutions.map(solution => {
                      const builderIds = solution.builder_user_ids || [];
                      const isAssigned = builderIds.includes(selectedBuilder.id);
                      const otherBuilderIds = builderIds.filter(id => id !== selectedBuilder.id);
                      const otherBuilderEmails = otherBuilderIds.map(id => getBuilderEmail(id)).filter(Boolean);

                      return (
                        <div
                          key={solution.id}
                          className={`flex items-center justify-between p-3 rounded-lg border ${
                            isAssigned
                              ? 'bg-blue-50 border-blue-200'
                              : otherBuilderEmails.length > 0
                              ? 'bg-gray-50 border-gray-200'
                              : 'bg-white border-gray-200 hover:border-blue-300'
                          }`}
                        >
                          <div className="flex-1">
                            <div className="font-medium">{solution.name}</div>
                            <div className="text-xs text-gray-500">
                              /s/{solution.slug}
                              {solution.client_email && ` • ${solution.client_email}`}
                            </div>
                            {otherBuilderEmails.length > 0 && (
                              <div className="text-xs text-gray-500 mt-1">
                                Also: {otherBuilderEmails.map(e => (e as string).split('@')[0]).join(', ')}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => handleToggleClientAssignment(solution.id, solution.builder_user_ids)}
                            disabled={assigningClientId !== null}
                            className={`px-3 py-1.5 text-sm rounded ${
                              assigningClientId === solution.id
                                ? 'opacity-50 cursor-wait'
                                : assigningClientId !== null
                                ? 'opacity-30 cursor-not-allowed'
                                : isAssigned
                                ? 'bg-blue-600 text-white hover:bg-blue-700'
                                : 'bg-gray-100 text-gray-700 hover:bg-blue-100 hover:text-blue-700'
                            }`}
                          >
                            {assigningClientId === solution.id ? 'Saving...' : isAssigned ? 'Assigned ✓' : 'Assign'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex justify-end mt-6">
                  <Button onClick={() => {
                    setModalMode(null);
                    setSelectedBuilder(null);
                  }}>
                    Done
                  </Button>
                </div>
              </>
            )}

            {/* Comms Modal */}
            {modalMode === 'comms' && selectedSolution && (
              <>
                <div className="flex justify-between items-center mb-4">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Communications Log</h2>
                    <p className="text-sm text-gray-500 mt-1">{selectedSolution.name}</p>
                  </div>
                  <button
                    onClick={() => setModalMode(null)}
                    className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
                  >
                    &times;
                  </button>
                </div>
                <div className="max-h-[calc(85vh-120px)] overflow-y-auto">
                  {commsLoading ? (
                    <div className="text-center py-12 text-gray-500">Loading communications...</div>
                  ) : notificationLogs.length === 0 ? (
                    <div className="text-center py-12 text-gray-400">
                      <p className="text-lg mb-2">No communications yet</p>
                      <p className="text-sm">Notifications will appear here when emails or WhatsApp messages are sent for this solution.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {notificationLogs.map((log) => (
                        <div key={log.id} className="border rounded-lg p-4 hover:bg-gray-50">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1 flex-wrap">
                                {/* Channel badge */}
                                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                  log.channel === 'email'
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-green-100 text-green-700'
                                }`}>
                                  {log.channel === 'email' ? 'Email' : 'WA'}
                                </span>
                                {/* Status badge */}
                                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                  log.status === 'sent' || log.status === 'delivered'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : log.status === 'failed' || log.status === 'bounced' || log.status === 'complained'
                                    ? 'bg-red-100 text-red-700'
                                    : log.status === 'skipped'
                                    ? 'bg-gray-100 text-gray-500'
                                    : 'bg-yellow-100 text-yellow-700'
                                }`}>
                                  {log.status}
                                </span>
                                {/* Recipient type */}
                                <span className="text-xs text-gray-400">
                                  {log.recipient_type}
                                </span>
                                {/* Event */}
                                <span className="text-xs text-gray-400">
                                  ({log.event.replace(/_/g, ' ')})
                                </span>
                              </div>
                              {/* Recipient */}
                              <p className="text-sm text-gray-700 font-medium">{log.recipient}</p>
                              {/* Subject */}
                              {log.subject && (
                                <p className="text-sm text-gray-600 mt-0.5">{log.subject}</p>
                              )}
                              {/* Message preview */}
                              {log.message_preview && (
                                <p className="text-xs text-gray-400 mt-1 truncate">{log.message_preview}</p>
                              )}
                              {/* Error message */}
                              {log.error_message && (
                                <p className="text-xs text-red-500 mt-1">Error: {log.error_message}</p>
                              )}
                            </div>
                            <div className="text-right text-xs text-gray-400 whitespace-nowrap">
                              <p>{new Date(log.created_at).toLocaleDateString()}</p>
                              <p>{new Date(log.created_at).toLocaleTimeString()}</p>
                              {log.delivered_at && (
                                <p className="text-green-600 mt-1">
                                  Delivered {new Date(log.delivered_at).toLocaleTimeString()}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Phase 9 — Build & Validate Panel */}
            {modalMode === 'build-validate' && selectedSolution && (
              <BuildValidatePanel
                solution={selectedSolution}
                onClose={() => setModalMode(null)}
                onShowProgress={(jobId) => handleOpenBuildProgress(selectedSolution, jobId)}
                onShowCompliance={() => handleOpenCompliance(selectedSolution)}
              />
            )}

            {/* Phase 9 — Build Progress */}
            {modalMode === 'build-progress' && selectedSolution && (
              <BuildProgress
                solution={selectedSolution}
                buildJobId={activeBuildJobId ?? undefined}
                onClose={() => setModalMode(null)}
                onBuildComplete={() => {
                  // After build completes, optionally navigate to compliance
                }}
              />
            )}

            {/* Phase 9 — Compliance Report */}
            {modalMode === 'compliance' && selectedSolution && (
              <ComplianceReport
                solution={selectedSolution}
                onClose={() => setModalMode(null)}
                onSendAmendments={() => setModalMode(null)}
                onEditAmendments={(items) => handleOpenAmendmentEditor(selectedSolution, items)}
              />
            )}

            {/* Phase 9 — Amendment Editor */}
            {modalMode === 'amendment-editor' && selectedSolution && (
              <AmendmentEditor
                solution={selectedSolution}
                items={complianceItems}
                onClose={() => setModalMode('compliance')}
                onSent={() => setModalMode(null)}
              />
            )}

            {/* Phase 9 — Client Review Status */}
            {modalMode === 'review-status' && selectedSolution && (
              <ClientReviewStatus
                solution={selectedSolution}
                onClose={() => setModalMode(null)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
