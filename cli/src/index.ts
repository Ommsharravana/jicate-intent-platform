#!/usr/bin/env node
// Intent Interview Platform CLI
// Usage: intent <command> [options]

import { Command } from 'commander';
import * as api from './api';
import { bold, green, red, yellow, blue, cyan, dim, magenta, table, statusBadge, scoreBar } from './format';

const program = new Command();

program
  .name('intent')
  .description('CLI for the Intent Interview Platform')
  .version('1.0.0');

// === LOGIN ===
program
  .command('login')
  .description('Save your API key')
  .argument('<api-key>', 'Your iip_* API key (get from admin panel)')
  .option('--url <url>', 'Platform URL (default: production)')
  .action((apiKey: string, opts: { url?: string }) => {
    if (!apiKey.startsWith('iip_')) {
      console.error(red('API key must start with iip_'));
      process.exit(1);
    }
    api.saveConfig({ apiKey, ...(opts.url ? { baseUrl: opts.url } : {}) });
    console.log(green('Logged in successfully.'));
    console.log(dim(`Key saved to ~/.intent-cli/config.json`));
  });

// === WHOAMI ===
program
  .command('whoami')
  .description('Check current login status')
  .action(() => {
    const key = api.getApiKey();
    if (!key) {
      console.log(red('Not logged in. Run: intent login <api-key>'));
    } else {
      console.log(`Logged in to ${blue(api.getBaseUrl())}`);
      console.log(`API Key: ${dim(key.slice(0, 8) + '...' + key.slice(-4))}`);
    }
  });

// === LIST ===
program
  .command('list')
  .alias('ls')
  .description('List all client solutions')
  .action(async () => {
    try {
      const data = await api.listSolutions() as { solutions: Array<{
        id: string; name: string; slug: string; template: string;
        session?: { status: string };
        specs?: { totalQuestions: number };
        coveragePercent?: number;
      }> };
      const solutions = data.solutions || [];

      if (solutions.length === 0) {
        console.log(dim('No solutions found.'));
        return;
      }

      console.log(bold(`\n${solutions.length} Solutions\n`));
      const rows = solutions.map(s => [
        bold(s.name),
        dim(`/s/${s.slug}`),
        s.template || 'generic',
        statusBadge(s.session?.status || 'not_started'),
        `${s.specs?.totalQuestions || 0}q`,
        s.coveragePercent !== undefined ? scoreBar(s.coveragePercent) : dim('—'),
      ]);
      console.log(table(rows, ['Name', 'Slug', 'Template', 'Status', 'Questions', 'Coverage']));
      console.log('');
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

// === STATUS ===
program
  .command('status')
  .description('Health dashboard for a solution')
  .argument('<name-or-id>', 'Solution name or ID')
  .action(async (nameOrId: string) => {
    try {
      const data = await findSolution(nameOrId);
      if (!data) return;
      const s = data as Record<string, unknown>;

      console.log(`\n${bold(s.name as string)}`);
      console.log(`${dim('Slug:')} /s/${s.slug}`);
      console.log(`${dim('Template:')} ${s.template || 'generic'}`);
      console.log(`${dim('Status:')} ${statusBadge((s.session as Record<string, string>)?.status || 'not_started')}`);
      console.log(`${dim('Email:')} ${s.client_email || '—'}`);
      console.log(`${dim('Repo:')} ${s.repository_url || red('not set')}`);
      console.log('');
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

// === BUILD ===
const buildCmd = program.command('build').description('Build operations');

buildCmd
  .command('start')
  .description('Trigger a new build')
  .argument('<name-or-id>', 'Solution name or ID')
  .action(async (nameOrId: string) => {
    try {
      const solution = await findSolution(nameOrId);
      if (!solution) return;
      const s = solution as Record<string, unknown>;

      console.log(`Triggering build for ${bold(s.name as string)}...`);
      const result = await api.triggerBuild(s.id as string) as Record<string, unknown>;
      console.log(green(`Build job created: ${(result.job as Record<string, string>)?.id || 'unknown'}`));
      console.log(dim('Worker will pick it up when available.'));
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

buildCmd
  .command('status')
  .description('Check build status')
  .argument('<name-or-id>', 'Solution name or ID')
  .action(async (nameOrId: string) => {
    try {
      const solution = await findSolution(nameOrId);
      if (!solution) return;
      const s = solution as Record<string, unknown>;

      const data = await api.getBuildStatus(s.id as string) as { builds: Array<Record<string, unknown>>; workers: number };
      console.log(`\n${bold('Build History')} — ${s.name as string}`);
      console.log(`${dim('Workers online:')} ${data.workers || 0}\n`);

      if (!data.builds?.length) {
        console.log(dim('No builds yet.'));
        return;
      }

      const rows = data.builds.slice(0, 10).map((b: Record<string, unknown>) => [
        (b.id as string).slice(0, 8),
        statusBadge(b.status as string),
        `retry ${b.retry_count || 0}`,
        b.preview_url ? blue(b.preview_url as string) : dim('—'),
        b.created_at ? new Date(b.created_at as string).toLocaleDateString() : '',
      ]);
      console.log(table(rows, ['ID', 'Status', 'Retries', 'Preview', 'Date']));
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

buildCmd
  .command('cancel')
  .description('Cancel an in-progress build')
  .argument('<name-or-id>', 'Solution name or ID')
  .argument('<job-id>', 'Build job ID')
  .action(async (nameOrId: string, jobId: string) => {
    try {
      const solution = await findSolution(nameOrId);
      if (!solution) return;
      const s = solution as Record<string, unknown>;

      await api.cancelBuild(s.id as string, jobId);
      console.log(green('Build cancelled.'));
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

// === VALIDATE ===
program
  .command('validate')
  .description('Run spec-to-code validation')
  .argument('<name-or-id>', 'Solution name or ID')
  .option('--repo <url>', 'Repository URL (uses solution repo if not set)')
  .action(async (nameOrId: string, opts: { repo?: string }) => {
    try {
      const solution = await findSolution(nameOrId);
      if (!solution) return;
      const s = solution as Record<string, unknown>;

      console.log(`Validating ${bold(s.name as string)}...`);
      console.log(dim('This may take 1-2 minutes (reading repo + comparing against spec).\n'));

      const result = await api.validateCode(s.id as string, opts.repo) as {
        report: { score: number; total: number; matched: number; partial: number; missing: number; extra: number };
        amendmentQuestions: number;
      };

      const r = result.report;
      console.log(bold('Compliance Report'));
      console.log(scoreBar(r.score));
      console.log('');
      console.log(`  ${green(`${r.matched} matched`)}  ${yellow(`${r.partial} partial`)}  ${red(`${r.missing} missing`)}  ${cyan(`${r.extra} extra`)}`);
      console.log(`  ${dim(`${result.amendmentQuestions} amendment questions generated`)}`);
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

// === COMPLIANCE ===
program
  .command('compliance')
  .description('View latest compliance report')
  .argument('<name-or-id>', 'Solution name or ID')
  .action(async (nameOrId: string) => {
    try {
      const solution = await findSolution(nameOrId);
      if (!solution) return;
      const s = solution as Record<string, unknown>;

      const data = await api.getCompliance(s.id as string) as {
        report: { score: number } | null;
        items: Array<{ feature_name: string; status: string; territory: string | null; details: string | null }>;
      };

      if (!data.report) {
        console.log(dim('No compliance report yet. Run: intent validate "' + (s.name as string) + '"'));
        return;
      }

      console.log(`\n${bold('Compliance Report')} — ${s.name as string}`);
      console.log(scoreBar(data.report.score));
      console.log('');

      const rows = data.items.map(item => [
        item.feature_name,
        statusBadge(item.status),
        item.territory || '',
        (item.details || '').slice(0, 50) + ((item.details || '').length > 50 ? '...' : ''),
      ]);
      console.log(table(rows, ['Feature', 'Status', 'Territory', 'Details']));
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

// === REVIEW ===
const reviewCmd = program.command('review').description('Client review operations');

reviewCmd
  .command('send')
  .description('Send preview to client for review')
  .argument('<name-or-id>', 'Solution name or ID')
  .option('--url <preview-url>', 'Preview URL to send')
  .action(async (nameOrId: string, opts: { url?: string }) => {
    try {
      const solution = await findSolution(nameOrId);
      if (!solution) return;
      const s = solution as Record<string, unknown>;

      console.log(`Sending preview to client for ${bold(s.name as string)}...`);
      const result = await api.createReview(s.id as string, opts.url) as { message: string };
      console.log(green(result.message));
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

reviewCmd
  .command('amendments')
  .description('Send amendment questions to client')
  .argument('<name-or-id>', 'Solution name or ID')
  .action(async (nameOrId: string) => {
    try {
      const solution = await findSolution(nameOrId);
      if (!solution) return;
      const s = solution as Record<string, unknown>;

      const result = await api.sendAmendments(s.id as string) as { message: string };
      console.log(green(result.message));
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

// === LEARNINGS ===
program
  .command('learnings')
  .description('View cross-project learning patterns')
  .option('--status <status>', 'Filter by status: pending, active, dismissed')
  .action(async (opts: { status?: string }) => {
    try {
      const data = await api.getLearnings(opts.status) as { learnings: Array<{
        id: string; pattern: string; category: string; template: string | null;
        territory: string | null; occurrences: number; status: string;
        suggested_question: string | null;
      }> };

      const learnings = data.learnings || [];
      if (learnings.length === 0) {
        console.log(dim('No learning patterns found.'));
        return;
      }

      console.log(bold(`\n${learnings.length} Learning Patterns\n`));
      const rows = learnings.map(l => [
        l.pattern.slice(0, 40) + (l.pattern.length > 40 ? '...' : ''),
        statusBadge(l.status),
        l.category.replace('_', ' '),
        l.template || 'all',
        `${l.occurrences}x`,
      ]);
      console.log(table(rows, ['Pattern', 'Status', 'Category', 'Template', 'Hits']));
      console.log(`\n${dim('Activate: intent learnings activate <id>')}`);
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

program
  .command('learnings:activate')
  .description('Activate a learning pattern')
  .argument('<id>', 'Learning ID')
  .action(async (id: string) => {
    try {
      const result = await api.activateLearning(id) as { message: string };
      console.log(green(result.message));
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

program
  .command('learnings:extract')
  .description('Extract learnings from a compliance report')
  .argument('<name-or-id>', 'Solution name or ID')
  .action(async (nameOrId: string) => {
    try {
      const solution = await findSolution(nameOrId);
      if (!solution) return;
      const s = solution as Record<string, unknown>;

      console.log(`Extracting learnings from ${bold(s.name as string)}...`);
      const result = await api.extractLearnings(s.id as string) as { extracted: number; message: string };
      console.log(green(result.message));
    } catch (e: unknown) {
      console.error(red(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
  });

// === HELPER: Find solution by name or ID ===
async function findSolution(nameOrId: string): Promise<Record<string, unknown> | null> {
  // Try direct ID first (UUID format)
  if (nameOrId.match(/^[0-9a-f-]{36}$/i)) {
    try {
      const data = await api.getSolution(nameOrId) as Record<string, unknown>;
      return data;
    } catch {
      // Not a valid ID, try name search
    }
  }

  // Search by name
  const data = await api.listSolutions() as { solutions: Array<Record<string, unknown>> };
  const match = (data.solutions || []).find(s =>
    (s.name as string || '').toLowerCase().includes(nameOrId.toLowerCase()) ||
    (s.slug as string || '').toLowerCase().includes(nameOrId.toLowerCase())
  );

  if (!match) {
    console.error(red(`No solution found matching "${nameOrId}"`));
    console.error(dim('Run: intent list'));
    return null;
  }

  return match;
}

program.parse();
