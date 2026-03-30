// MCP Tool implementations — thin wrappers over existing db.ts + API functions
// Each tool validates inputs via Zod, calls existing CRUD, and returns structured data.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getAllSolutions,
  getSolutionById,
  createSolution as dbCreateSolution,
  getAllAgencies,
  getBuildJobs,
  getLatestBuild,
  createBuildJob,
  getLatestCompliance,
  createClientReview,
  getLearnings,
  updateLearningStatus,
  getActiveWorkers,
} from '@/lib/db';
import {
  specsToStructuredJSON,
  specsToMarkdown,
} from '@/lib/interview-agent';
import type { SolutionSpecs } from '@/lib/interview-agent';
import type { ValidationState, SpecVersion } from '@/types/database';

/**
 * Registers all 12 MCP tools on the given McpServer instance.
 */
export function registerTools(server: McpServer): void {
  // ──────────────────────────────────────────────────────────────
  // 1. list_solutions
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'list_solutions',
    'List all client solutions with status, coverage %, build state, and question count. Returns a summary array.',
    {
      status_filter: z.string().optional().describe('Filter by status: active, completed, expired, archived'),
    },
    async ({ status_filter }) => {
      try {
        const solutions = await getAllSolutions();
        let filtered = solutions;
        if (status_filter) {
          filtered = solutions.filter(s => s.status === status_filter);
        }

        const summaries = filtered.map(s => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
          client_name: s.client_name,
          client_email: s.client_email,
          template: s.template,
          status: s.status,
          created_at: s.created_at,
          specs: s.specs ? {
            totalQuestions: s.specs.totalQuestions,
            featuresCount: s.specs.featuresCount,
            coveragePercent: s.specs.coveragePercent,
            status: s.specs.status,
          } : null,
          validation_status: s.validationStatus,
          repository_url: s.repository_url,
        }));

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ solutions: summaries, total: summaries.length }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to list solutions', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 2. get_solution
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'get_solution',
    'Get full detail for one solution including specs summary, compliance, and build history.',
    {
      solution_id: z.string().uuid().describe('The UUID of the solution to retrieve'),
    },
    async ({ solution_id }) => {
      try {
        const solution = await getSolutionById(solution_id);
        if (!solution) {
          return toolError('Solution not found');
        }

        // Get build history
        const builds = await getBuildJobs(solution_id);
        const latestBuild = builds.length > 0 ? builds[0] : null;

        // Get compliance
        const compliance = await getLatestCompliance(solution_id);

        // Get workers
        const workers = await getActiveWorkers();

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              solution: {
                id: solution.id,
                name: solution.name,
                slug: solution.slug,
                client_name: solution.client_name,
                client_email: solution.client_email,
                template: solution.template,
                status: solution.status,
                repository_url: solution.repository_url,
                created_at: solution.created_at,
                specs: solution.specs,
                validation_status: solution.validationStatus,
              },
              latest_build: latestBuild ? {
                id: latestBuild.id,
                status: latestBuild.status,
                repo_url: latestBuild.repo_url,
                preview_url: latestBuild.preview_url,
                error: latestBuild.error,
                created_at: latestBuild.created_at,
                completed_at: latestBuild.completed_at,
              } : null,
              compliance: compliance ? {
                score: compliance.report.score,
                total_items: compliance.report.total_items,
                matched_items: compliance.report.matched_items,
                partial_items: compliance.report.partial_items,
                missing_items: compliance.report.missing_items,
                extra_items: compliance.report.extra_items,
                created_at: compliance.report.created_at,
              } : null,
              build_history_count: builds.length,
              active_workers: workers.length,
            }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to get solution', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 3. create_solution
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'create_solution',
    'Create a new client solution with name, slug, template, and optional client details.',
    {
      name: z.string().min(1).describe('Solution name (e.g. "Raagam Exports")'),
      slug: z.string().min(1).describe('URL-safe slug (e.g. "raagam-exports")'),
      template: z.string().optional().describe('Template type: generic, myjkkn-module, edu-erp-standalone, service-software, etc.'),
      client_name: z.string().optional().describe('Client contact name'),
      client_email: z.string().email().optional().describe('Client email address'),
    },
    async ({ name, slug, template, client_name, client_email }) => {
      try {
        // Get default agency (first one)
        const agencies = await getAllAgencies();
        if (agencies.length === 0) {
          return toolError('No agencies found. Create an agency first.');
        }

        const result = await dbCreateSolution({
          name,
          slug,
          template: (template as import('@/types/database').SolutionTemplate) || 'generic',
          client_name,
          client_email,
          agency_id: agencies[0].id,
        });

        if ('error' in result) {
          return toolError(result.error);
        }

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              solution: {
                id: result.solution.id,
                name: result.solution.name,
                slug: result.solution.slug,
                template: result.solution.template,
                interview_url: `https://intent-interview-platform.vercel.app/s/${result.solution.slug}`,
              },
              message: `Solution "${name}" created. Interview URL: https://intent-interview-platform.vercel.app/s/${result.solution.slug}`,
            }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to create solution', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 4. get_specs
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'get_specs',
    'Get the structured JSON spec for a solution — the full interview data as structured requirements.',
    {
      solution_id: z.string().uuid().describe('The UUID of the solution'),
      format: z.enum(['structured', 'markdown', 'summary']).optional().describe('Output format: structured (default), markdown, or summary'),
    },
    async ({ solution_id, format }) => {
      try {
        const solution = await getSolutionById(solution_id);
        if (!solution) {
          return toolError('Solution not found');
        }

        const agentState = solution.session?.agent_state as { specs?: SolutionSpecs } | null;
        const specs = agentState?.specs;

        if (!specs || specs.totalQuestions === 0) {
          return toolError('No specs available. Interview may not have started.');
        }

        const outputFormat = format || 'structured';

        if (outputFormat === 'markdown') {
          const markdown = specsToMarkdown(specs);
          return {
            content: [{
              type: 'text' as const,
              text: markdown,
            }],
          };
        }

        // Default: structured JSON
        const validationState = solution.validation_state as ValidationState | null;
        const specVersions = (solution.spec_versions as SpecVersion[] | undefined) || [];
        const structured = specsToStructuredJSON(specs, validationState, specVersions, solution.force_agentic);

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify(structured, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to get specs', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 5. get_build_prompt
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'get_build_prompt',
    'Get the structured spec data needed to generate a build prompt for a solution. Returns the specs in structured JSON format optimized for code generation.',
    {
      solution_id: z.string().uuid().describe('The UUID of the solution'),
    },
    async ({ solution_id }) => {
      try {
        const solution = await getSolutionById(solution_id);
        if (!solution) {
          return toolError('Solution not found');
        }

        const agentState = solution.session?.agent_state as { specs?: SolutionSpecs } | null;
        const specs = agentState?.specs;

        if (!specs || specs.totalQuestions === 0) {
          return toolError('No specs available. Complete the interview first.');
        }

        const validationState = solution.validation_state as ValidationState | null;
        const specVersions = (solution.spec_versions as SpecVersion[] | undefined) || [];
        const structured = specsToStructuredJSON(specs, validationState, specVersions, solution.force_agentic);

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              solution_name: solution.name,
              template: solution.template,
              client_name: solution.client_name,
              spec_amendments: solution.spec_amendments,
              repository_url: solution.repository_url,
              specs: structured,
              message: 'Use these specs with the build prompt template to generate the application. The specs contain all interview data structured by feature and territory.',
            }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to get build prompt data', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 6. trigger_build
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'trigger_build',
    'Create a build job for a solution. A build worker will pick it up and execute the build using Claude Code CLI.',
    {
      solution_id: z.string().uuid().describe('The UUID of the solution to build'),
      repo_url: z.string().url().optional().describe('Existing GitHub repo URL. If not provided, a new repo will be created.'),
    },
    async ({ solution_id, repo_url }) => {
      try {
        const solution = await getSolutionById(solution_id);
        if (!solution) {
          return toolError('Solution not found');
        }

        const agentState = solution.session?.agent_state as { specs?: SolutionSpecs } | null;
        const specs = agentState?.specs;

        if (!specs || specs.totalQuestions === 0) {
          return toolError('No specs available. Complete the interview first.');
        }

        // Check for existing in-progress build
        const latestBuild = await getLatestBuild(solution_id);
        if (latestBuild && (latestBuild.status === 'pending' || latestBuild.status === 'building')) {
          return toolError(`A build is already in progress (status: ${latestBuild.status}). Wait for it to complete or cancel it.`);
        }

        // Check for active workers
        const workers = await getActiveWorkers();

        // Create build job
        const validationState = solution.validation_state as ValidationState | null;
        const specVersions = (solution.spec_versions as SpecVersion[] | undefined) || [];
        const structured = specsToStructuredJSON(specs, validationState, specVersions, solution.force_agentic);

        const job = await createBuildJob({
          solution_id,
          build_spec: JSON.stringify(structured),
          repo_url: repo_url || solution.repository_url || undefined,
          repo_owner: 'Ommsharravana',
          repo_name: solution.slug,
        });

        if (!job) {
          return toolError('Failed to create build job');
        }

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              build_job: {
                id: job.id,
                status: job.status,
                created_at: job.created_at,
              },
              workers_available: workers.length,
              message: workers.length > 0
                ? `Build job created and queued. ${workers.length} worker(s) available to pick it up.`
                : 'Build job created and queued. No workers are currently online. Start a build worker to process this job.',
            }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to trigger build', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 7. get_build_status
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'get_build_status',
    'Get current build status and full build history for a solution.',
    {
      solution_id: z.string().uuid().describe('The UUID of the solution'),
    },
    async ({ solution_id }) => {
      try {
        const builds = await getBuildJobs(solution_id);
        const workers = await getActiveWorkers();
        const latestBuild = builds.length > 0 ? builds[0] : null;

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              current: latestBuild ? {
                id: latestBuild.id,
                status: latestBuild.status,
                repo_url: latestBuild.repo_url,
                preview_url: latestBuild.preview_url,
                commit_sha: latestBuild.commit_sha,
                error: latestBuild.error,
                retry_count: latestBuild.retry_count,
                started_at: latestBuild.started_at,
                completed_at: latestBuild.completed_at,
              } : null,
              history: builds.map(b => ({
                id: b.id,
                status: b.status,
                created_at: b.created_at,
                completed_at: b.completed_at,
              })),
              total_builds: builds.length,
              active_workers: workers.length,
            }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to get build status', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 8. run_validation
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'run_validation',
    'Trigger spec-to-code validation for a solution. Compares the built code against the structured spec.',
    {
      solution_id: z.string().uuid().describe('The UUID of the solution to validate'),
      repo_url: z.string().url().optional().describe('GitHub repo URL to validate. Defaults to solution repository_url.'),
    },
    async ({ solution_id, repo_url }) => {
      try {
        const solution = await getSolutionById(solution_id);
        if (!solution) {
          return toolError('Solution not found');
        }

        const targetRepo = repo_url || solution.repository_url;
        if (!targetRepo) {
          return toolError('No repository URL set. Provide a repo_url or set one on the solution.');
        }

        // Placeholder: validator not yet connected (Phase 4)
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              status: 'pending',
              message: 'Spec-to-code validator is not yet connected. This will be available after Phase 4 (Validator) is complete.',
              solution_id,
              repo_url: targetRepo,
            }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to run validation', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 9. get_compliance
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'get_compliance',
    'Get the latest compliance report for a solution showing how well the built code matches the spec.',
    {
      solution_id: z.string().uuid().describe('The UUID of the solution'),
    },
    async ({ solution_id }) => {
      try {
        const compliance = await getLatestCompliance(solution_id);

        if (!compliance) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                message: 'No compliance report found. Run validation first.',
                solution_id,
              }, null, 2),
            }],
          };
        }

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              report: {
                id: compliance.report.id,
                score: compliance.report.score,
                total_items: compliance.report.total_items,
                matched_items: compliance.report.matched_items,
                partial_items: compliance.report.partial_items,
                missing_items: compliance.report.missing_items,
                extra_items: compliance.report.extra_items,
                amendments_sent: compliance.report.amendments_sent,
                created_at: compliance.report.created_at,
              },
              items: compliance.items.map(item => ({
                id: item.id,
                feature_key: item.feature_key,
                feature_name: item.feature_name,
                territory: item.territory,
                status: item.status,
                severity: item.severity,
                spec_summary: item.spec_summary,
                code_summary: item.code_summary,
                details: item.details,
              })),
            }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to get compliance report', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 10. send_preview
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'send_preview',
    'Send a preview link to the client for review. Creates a client review record and notifies the client.',
    {
      solution_id: z.string().uuid().describe('The UUID of the solution'),
      preview_url: z.string().url().describe('The preview URL to send to the client'),
    },
    async ({ solution_id, preview_url }) => {
      try {
        const solution = await getSolutionById(solution_id);
        if (!solution) {
          return toolError('Solution not found');
        }

        const agentState = solution.session?.agent_state as { specs?: SolutionSpecs } | null;
        const specs = agentState?.specs;

        if (!specs || !specs.features) {
          return toolError('No specs available. Complete the interview first.');
        }

        // Build review items from spec features
        const features = Object.entries(specs.features)
          .filter(([key]) => !key.startsWith('follow_up_cycle_'))
          .filter(([key]) => !key.startsWith('system_integration'));

        const reviewItems = features.map(([key, feature]) => ({
          feature_key: key,
          feature_name: feature.name || key,
          spec_summary: buildFeatureSummary(feature),
        }));

        const review = await createClientReview({
          solution_id,
          preview_url,
          items: reviewItems,
        });

        if (!review) {
          return toolError('Failed to create client review');
        }

        // Notification will be triggered when preview_ready events are wired up
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              review_id: review.id,
              features_count: reviewItems.length,
              preview_url,
              message: `Client review created with ${reviewItems.length} features to review. Preview URL: ${preview_url}`,
            }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to send preview', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 11. get_learnings
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'get_learnings',
    'List cross-project learning patterns. Shows common interview gaps and improvement suggestions.',
    {
      status_filter: z.enum(['pending', 'active', 'dismissed']).optional().describe('Filter by status'),
      template_filter: z.string().optional().describe('Filter by template type'),
    },
    async ({ status_filter, template_filter }) => {
      try {
        const filters: { status?: string; template?: string } = {};
        if (status_filter) filters.status = status_filter;
        if (template_filter) filters.template = template_filter;

        const learnings = await getLearnings(Object.keys(filters).length > 0 ? filters : undefined);

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              learnings: learnings.map(l => ({
                id: l.id,
                category: l.category,
                pattern: l.pattern,
                template: l.template,
                territory: l.territory,
                suggested_question: l.suggested_question,
                occurrences: l.occurrences,
                affected_solutions_count: l.affected_solutions.length,
                status: l.status,
                created_at: l.created_at,
              })),
              total: learnings.length,
              summary: {
                pending: learnings.filter(l => l.status === 'pending').length,
                active: learnings.filter(l => l.status === 'active').length,
                dismissed: learnings.filter(l => l.status === 'dismissed').length,
              },
            }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to get learnings', error);
      }
    }
  );

  // ──────────────────────────────────────────────────────────────
  // 12. activate_learning
  // ──────────────────────────────────────────────────────────────
  server.tool(
    'activate_learning',
    'Activate or dismiss a learning pattern. Active learnings are injected into future interviews as additional questions.',
    {
      learning_id: z.string().uuid().describe('The UUID of the learning to update'),
      action: z.enum(['activate', 'dismiss']).describe('Whether to activate or dismiss the learning'),
    },
    async ({ learning_id, action }) => {
      try {
        const newStatus = action === 'activate' ? 'active' : 'dismissed';
        const updated = await updateLearningStatus(learning_id, newStatus);

        if (!updated) {
          return toolError('Learning not found or update failed');
        }

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              learning: {
                id: updated.id,
                pattern: updated.pattern,
                status: updated.status,
                suggested_question: updated.suggested_question,
              },
              message: action === 'activate'
                ? `Learning activated. The suggested question will be injected into future interviews for ${updated.template || 'all'} templates.`
                : 'Learning dismissed. It will not be used in future interviews.',
            }, null, 2),
          }],
        };
      } catch (error) {
        return toolError('Failed to update learning', error);
      }
    }
  );
}

// ────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────

/**
 * Build a plain-English summary of a feature from its spec data.
 */
function buildFeatureSummary(feature: { name?: string; territories?: Record<string, { questions?: Array<{ q?: string; a?: string }> }> }): string {
  const parts: string[] = [];

  if (feature.territories) {
    // Pull key answers from true_goal and happy_path
    for (const territory of ['true_goal', 'happy_path', 'what_they_see']) {
      const questions = feature.territories[territory]?.questions || [];
      for (const qa of questions.slice(0, 2)) {
        if (qa.a) {
          parts.push(qa.a);
        }
      }
    }
  }

  return parts.length > 0 ? parts.join('. ') : feature.name || 'No description available';
}

/**
 * Standard error response for MCP tools.
 */
function toolError(message: string, error?: unknown) {
  const errorMessage = error instanceof Error ? error.message : (error ? String(error) : message);
  console.error(`[MCP Tool Error] ${message}:`, error || '');
  return {
    content: [{
      type: 'text' as const,
      text: JSON.stringify({ error: message, details: errorMessage }, null, 2),
    }],
    isError: true,
  };
}
