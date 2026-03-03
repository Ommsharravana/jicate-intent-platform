// Shared territory validation utilities
// Single source of truth for the 11 standard territories

export const STANDARD_TERRITORIES = [
  'true_goal', 'who_when', 'current_state', 'happy_path', 'sad_path',
  'recovery', 'edge_cases', 'who_can_do_what', 'what_they_see', 'connections', 'success', 'tech_decisions'
] as const;

// The original 11 functional territories (used for per-feature coverage scoring)
export const FUNCTIONAL_TERRITORIES = [
  'true_goal', 'who_when', 'current_state', 'happy_path', 'sad_path',
  'recovery', 'edge_cases', 'who_can_do_what', 'what_they_see', 'connections', 'success'
] as const;

export type Territory = typeof STANDARD_TERRITORIES[number];

export const STANDARD_TERRITORY_SET = new Set<string>(STANDARD_TERRITORIES);

// Maps non-standard territory names to standard ones
export const TERRITORY_NORM_MAP: Record<string, Territory> = {
  permissions: 'who_can_do_what', permission: 'who_can_do_what',
  ui_design: 'what_they_see', user_interface: 'what_they_see', user_experience: 'what_they_see',
  error_handling: 'sad_path', fraud_detection: 'sad_path',
  recovery_procedures: 'recovery', conflict_resolution: 'recovery',
  offline_sync: 'recovery', offline_functionality: 'recovery', data_migration: 'recovery',
  workflow: 'happy_path', fulfillment: 'happy_path', business_logic: 'happy_path',
  business_rules: 'happy_path', feature_scope: 'happy_path', scope: 'happy_path',
  moderation: 'happy_path', verification: 'happy_path', verification_flow: 'happy_path',
  success_criteria: 'success', success_metrics: 'success',
  technical_integration: 'connections', technical_requirements: 'connections',
  technical_architecture: 'connections', system_boundaries: 'connections',
  system_monitoring: 'connections',
  tech_stack: 'tech_decisions', technology_stack: 'tech_decisions',
  deployment: 'tech_decisions', hosting: 'tech_decisions',
  infrastructure: 'tech_decisions', devops: 'tech_decisions',
  payment_gateway: 'tech_decisions', compliance: 'tech_decisions',
  scale: 'tech_decisions', performance_requirements: 'tech_decisions',
  batch_tracking: 'edge_cases', data_management: 'edge_cases',
  notifications: 'edge_cases', analytics: 'edge_cases',
  vendor_management: 'edge_cases', clarifications: 'current_state',
};

export function normalizeTerritory(territory: string): Territory {
  if (STANDARD_TERRITORY_SET.has(territory)) return territory as Territory;
  const mapped = TERRITORY_NORM_MAP[territory];
  if (mapped) return mapped;
  console.warn(`Unknown territory "${territory}", defaulting to "current_state"`);
  return 'current_state';
}

export function isStandardTerritory(territory: string): boolean {
  return STANDARD_TERRITORY_SET.has(territory);
}

// Human-readable territory names
export const TERRITORY_DISPLAY_NAMES: Record<string, string> = {
  true_goal: 'True Goal',
  who_when: 'Who & When',
  current_state: 'Current State',
  happy_path: 'Happy Path',
  sad_path: 'Sad Path (Errors)',
  recovery: 'Recovery',
  edge_cases: 'Edge Cases',
  who_can_do_what: 'Permissions',
  what_they_see: 'UI/Data Display',
  connections: 'External Connections',
  success: 'Success Criteria',
  tech_decisions: 'Tech Decisions',
};
