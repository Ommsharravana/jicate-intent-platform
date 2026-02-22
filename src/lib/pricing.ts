// Customer pricing calculator — estimates what to charge based on total AI costs
import type { PricingEstimate, SolutionTemplate, PartnerStatus } from '@/types/database';

// Category multipliers based on template type
// Lower = more reuse from existing platform, Higher = more custom work
const CATEGORY_CONFIG: Record<string, { multiplier: number; name: string }> = {
  // MyJKKN Platform — reuses existing architecture
  'myjkkn-module': { multiplier: 10, name: 'Platform Module' },
  'myjkkn-module-ai-assisted': { multiplier: 10, name: 'Platform Module (AI)' },
  'myjkkn-module-agentic': { multiplier: 10, name: 'Platform Module (Agentic)' },
  'myjkkn-child-app': { multiplier: 15, name: 'Child App' },
  'myjkkn-child-app-ai-assisted': { multiplier: 15, name: 'Child App (AI)' },
  'myjkkn-child-app-agentic': { multiplier: 15, name: 'Child App (Agentic)' },
  'myjkkn-standalone': { multiplier: 25, name: 'Standalone App' },
  'myjkkn-standalone-ai-assisted': { multiplier: 25, name: 'Standalone App (AI)' },
  'myjkkn-standalone-agentic': { multiplier: 25, name: 'Standalone App (Agentic)' },
  // Edu-ERP — similar structure but needs institution config
  'edu-erp-module': { multiplier: 12, name: 'ERP Module' },
  'edu-erp-module-ai-assisted': { multiplier: 12, name: 'ERP Module (AI)' },
  'edu-erp-module-agentic': { multiplier: 12, name: 'ERP Module (Agentic)' },
  'edu-erp-child-app': { multiplier: 18, name: 'ERP Child App' },
  'edu-erp-child-app-ai-assisted': { multiplier: 18, name: 'ERP Child App (AI)' },
  'edu-erp-child-app-agentic': { multiplier: 18, name: 'ERP Child App (Agentic)' },
  'edu-erp-standalone': { multiplier: 30, name: 'ERP Standalone' },
  'edu-erp-standalone-ai-assisted': { multiplier: 30, name: 'ERP Standalone (AI)' },
  'edu-erp-standalone-agentic': { multiplier: 30, name: 'ERP Standalone (Agentic)' },
  // JICATE Services
  'service-software': { multiplier: 35, name: 'Software Service' },
  'service-training': { multiplier: 8, name: 'Training Package' },
  'service-content': { multiplier: 5, name: 'Content Package' },
  // Generic / Greenfield
  'generic': { multiplier: 40, name: 'Greenfield Application' },
};

// Partner discount rates
const PARTNER_DISCOUNTS: Record<PartnerStatus, number> = {
  standard: 0,
  yi: 50,
  alumni: 50,
  mou: 50,
  referral: 50,
};

interface SpecsData {
  totalQuestions?: number;
  features?: Record<string, {
    name: string;
    territories?: Record<string, unknown>;
    questionCount?: number;
  }>;
  buildSections?: {
    roles?: string[];
    newTablesRequired?: string[];
  };
}

interface DevCostEstimate {
  estimatedCost: number;
  totalFiles: number;
  totalLines: number;
}

// All known API costs for this solution
interface ApiCosts {
  interviewCost: number;       // Cost of running the interview (from agent_state tokens)
  validationCost: number;      // Cost of FST validation cycles
  buildAnalysisCost: number;   // Cost of analyzing GitHub repo
}

export function calculatePricing(
  template: SolutionTemplate,
  specs: SpecsData | null,
  partnerStatus: PartnerStatus,
  devCostEstimate: DevCostEstimate | null,
  apiCosts: ApiCosts,
): PricingEstimate {
  // 1. Determine development cost estimate
  let devEstimateCost: number;
  let aiDevCostSource: 'build_analysis' | 'specs_estimate';

  if (devCostEstimate) {
    devEstimateCost = devCostEstimate.estimatedCost;
    aiDevCostSource = 'build_analysis';
  } else {
    // Estimate from specs: totalQuestions * 500 tokens output estimate
    // Uses Opus 4.6 pricing: $15/M input, $75/M output
    const totalQ = specs?.totalQuestions || 50;
    const estOutputTokens = totalQ * 500 * 2.5; // questions * tokens * iterations
    const estInputTokens = estOutputTokens * 4;
    devEstimateCost = (estInputTokens * 15 / 1_000_000) + (estOutputTokens * 75 / 1_000_000);
    aiDevCostSource = 'specs_estimate';
  }

  // 2. Total AI Dev Cost = all actual costs + development estimate
  const costBreakdown = {
    interviewCost: Math.round(apiCosts.interviewCost * 100) / 100,
    validationCost: Math.round(apiCosts.validationCost * 100) / 100,
    buildAnalysisCost: Math.round(apiCosts.buildAnalysisCost * 100) / 100,
    devEstimateCost: Math.round(devEstimateCost * 100) / 100,
  };

  const aiDevCost = Math.max(
    costBreakdown.interviewCost + costBreakdown.validationCost +
    costBreakdown.buildAnalysisCost + costBreakdown.devEstimateCost,
    1, // Floor at $1
  );

  // 3. Category multiplier
  const categoryConfig = CATEGORY_CONFIG[template] || CATEGORY_CONFIG['generic'];
  const categoryMultiplier = categoryConfig.multiplier;
  const categoryName = categoryConfig.name;

  // 4. Complexity multiplier
  let complexityMultiplier = 1.0;
  const complexityFactors: string[] = [];

  if (specs) {
    const featureCount = specs.features
      ? Object.keys(specs.features).filter(k => !k.startsWith('follow_up_cycle_')).length
      : 0;

    if (featureCount > 8) {
      const extra = featureCount - 8;
      complexityMultiplier += extra * 0.1;
      complexityFactors.push(`${featureCount} features (+${(extra * 0.1).toFixed(1)})`);
    }

    if ((specs.totalQuestions || 0) > 100) {
      complexityMultiplier += 0.2;
      complexityFactors.push(`${specs.totalQuestions} questions (+0.2)`);
    }

    if (template.endsWith('-agentic')) {
      complexityMultiplier += 0.5;
      complexityFactors.push('Agentic AI (+0.5)');
    } else if (template.endsWith('-ai-assisted')) {
      complexityMultiplier += 0.3;
      complexityFactors.push('AI-Assisted (+0.3)');
    }

    const roles = specs.buildSections?.roles || [];
    if (roles.length > 5) {
      complexityMultiplier += 0.2;
      complexityFactors.push(`${roles.length} roles (+0.2)`);
    }

    const tables = specs.buildSections?.newTablesRequired || [];
    if (tables.length > 10) {
      complexityMultiplier += 0.3;
      complexityFactors.push(`${tables.length} DB tables (+0.3)`);
    }
  }

  // Cap complexity multiplier
  complexityMultiplier = Math.min(complexityMultiplier, 2.5);
  complexityMultiplier = Math.round(complexityMultiplier * 10) / 10;

  if (complexityFactors.length === 0) {
    complexityFactors.push('Base complexity (1.0)');
  }

  // 5. Calculate subtotal
  const subtotal = Math.round(aiDevCost * categoryMultiplier * complexityMultiplier * 100) / 100;

  // 6. Partner discount
  const partnerDiscount = PARTNER_DISCOUNTS[partnerStatus] || 0;
  const discountAmount = Math.round(subtotal * partnerDiscount / 100 * 100) / 100;
  const finalPrice = Math.round((subtotal - discountAmount) * 100) / 100;

  return {
    aiDevCost: Math.round(aiDevCost * 100) / 100,
    aiDevCostSource,
    costBreakdown,
    categoryMultiplier,
    categoryName,
    complexityMultiplier,
    complexityFactors,
    subtotal,
    partnerStatus,
    partnerDiscount,
    discountAmount,
    finalPrice,
    calculatedAt: new Date().toISOString(),
  };
}
