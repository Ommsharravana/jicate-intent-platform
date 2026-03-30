#!/usr/bin/env node
"use strict";
// Intent Interview Platform CLI
// Usage: intent <command> [options]
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const api = __importStar(require("./api"));
const format_1 = require("./format");
const program = new commander_1.Command();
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
    .action((apiKey, opts) => {
    if (!apiKey.startsWith('iip_')) {
        console.error((0, format_1.red)('API key must start with iip_'));
        process.exit(1);
    }
    api.saveConfig({ apiKey, ...(opts.url ? { baseUrl: opts.url } : {}) });
    console.log((0, format_1.green)('Logged in successfully.'));
    console.log((0, format_1.dim)(`Key saved to ~/.intent-cli/config.json`));
});
// === WHOAMI ===
program
    .command('whoami')
    .description('Check current login status')
    .action(() => {
    const key = api.getApiKey();
    if (!key) {
        console.log((0, format_1.red)('Not logged in. Run: intent login <api-key>'));
    }
    else {
        console.log(`Logged in to ${(0, format_1.blue)(api.getBaseUrl())}`);
        console.log(`API Key: ${(0, format_1.dim)(key.slice(0, 8) + '...' + key.slice(-4))}`);
    }
});
// === LIST ===
program
    .command('list')
    .alias('ls')
    .description('List all client solutions')
    .action(async () => {
    try {
        const data = await api.listSolutions();
        const solutions = data.solutions || [];
        if (solutions.length === 0) {
            console.log((0, format_1.dim)('No solutions found.'));
            return;
        }
        console.log((0, format_1.bold)(`\n${solutions.length} Solutions\n`));
        const rows = solutions.map(s => [
            (0, format_1.bold)(s.name),
            (0, format_1.dim)(`/s/${s.slug}`),
            s.template || 'generic',
            (0, format_1.statusBadge)(s.session?.status || 'not_started'),
            `${s.specs?.totalQuestions || 0}q`,
            s.coveragePercent !== undefined ? (0, format_1.scoreBar)(s.coveragePercent) : (0, format_1.dim)('—'),
        ]);
        console.log((0, format_1.table)(rows, ['Name', 'Slug', 'Template', 'Status', 'Questions', 'Coverage']));
        console.log('');
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
// === STATUS ===
program
    .command('status')
    .description('Health dashboard for a solution')
    .argument('<name-or-id>', 'Solution name or ID')
    .action(async (nameOrId) => {
    try {
        const data = await findSolution(nameOrId);
        if (!data)
            return;
        const s = data;
        console.log(`\n${(0, format_1.bold)(s.name)}`);
        console.log(`${(0, format_1.dim)('Slug:')} /s/${s.slug}`);
        console.log(`${(0, format_1.dim)('Template:')} ${s.template || 'generic'}`);
        console.log(`${(0, format_1.dim)('Status:')} ${(0, format_1.statusBadge)(s.session?.status || 'not_started')}`);
        console.log(`${(0, format_1.dim)('Email:')} ${s.client_email || '—'}`);
        console.log(`${(0, format_1.dim)('Repo:')} ${s.repository_url || (0, format_1.red)('not set')}`);
        console.log('');
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
// === BUILD ===
const buildCmd = program.command('build').description('Build operations');
buildCmd
    .command('start')
    .description('Trigger a new build')
    .argument('<name-or-id>', 'Solution name or ID')
    .action(async (nameOrId) => {
    try {
        const solution = await findSolution(nameOrId);
        if (!solution)
            return;
        const s = solution;
        console.log(`Triggering build for ${(0, format_1.bold)(s.name)}...`);
        const result = await api.triggerBuild(s.id);
        console.log((0, format_1.green)(`Build job created: ${result.job?.id || 'unknown'}`));
        console.log((0, format_1.dim)('Worker will pick it up when available.'));
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
buildCmd
    .command('status')
    .description('Check build status')
    .argument('<name-or-id>', 'Solution name or ID')
    .action(async (nameOrId) => {
    try {
        const solution = await findSolution(nameOrId);
        if (!solution)
            return;
        const s = solution;
        const data = await api.getBuildStatus(s.id);
        console.log(`\n${(0, format_1.bold)('Build History')} — ${s.name}`);
        console.log(`${(0, format_1.dim)('Workers online:')} ${data.workers || 0}\n`);
        if (!data.builds?.length) {
            console.log((0, format_1.dim)('No builds yet.'));
            return;
        }
        const rows = data.builds.slice(0, 10).map((b) => [
            b.id.slice(0, 8),
            (0, format_1.statusBadge)(b.status),
            `retry ${b.retry_count || 0}`,
            b.preview_url ? (0, format_1.blue)(b.preview_url) : (0, format_1.dim)('—'),
            b.created_at ? new Date(b.created_at).toLocaleDateString() : '',
        ]);
        console.log((0, format_1.table)(rows, ['ID', 'Status', 'Retries', 'Preview', 'Date']));
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
buildCmd
    .command('cancel')
    .description('Cancel an in-progress build')
    .argument('<name-or-id>', 'Solution name or ID')
    .argument('<job-id>', 'Build job ID')
    .action(async (nameOrId, jobId) => {
    try {
        const solution = await findSolution(nameOrId);
        if (!solution)
            return;
        const s = solution;
        await api.cancelBuild(s.id, jobId);
        console.log((0, format_1.green)('Build cancelled.'));
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
// === VALIDATE ===
program
    .command('validate')
    .description('Run spec-to-code validation')
    .argument('<name-or-id>', 'Solution name or ID')
    .option('--repo <url>', 'Repository URL (uses solution repo if not set)')
    .action(async (nameOrId, opts) => {
    try {
        const solution = await findSolution(nameOrId);
        if (!solution)
            return;
        const s = solution;
        console.log(`Validating ${(0, format_1.bold)(s.name)}...`);
        console.log((0, format_1.dim)('This may take 1-2 minutes (reading repo + comparing against spec).\n'));
        const result = await api.validateCode(s.id, opts.repo);
        const r = result.report;
        console.log((0, format_1.bold)('Compliance Report'));
        console.log((0, format_1.scoreBar)(r.score));
        console.log('');
        console.log(`  ${(0, format_1.green)(`${r.matched} matched`)}  ${(0, format_1.yellow)(`${r.partial} partial`)}  ${(0, format_1.red)(`${r.missing} missing`)}  ${(0, format_1.cyan)(`${r.extra} extra`)}`);
        console.log(`  ${(0, format_1.dim)(`${result.amendmentQuestions} amendment questions generated`)}`);
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
// === COMPLIANCE ===
program
    .command('compliance')
    .description('View latest compliance report')
    .argument('<name-or-id>', 'Solution name or ID')
    .action(async (nameOrId) => {
    try {
        const solution = await findSolution(nameOrId);
        if (!solution)
            return;
        const s = solution;
        const data = await api.getCompliance(s.id);
        if (!data.report) {
            console.log((0, format_1.dim)('No compliance report yet. Run: intent validate "' + s.name + '"'));
            return;
        }
        console.log(`\n${(0, format_1.bold)('Compliance Report')} — ${s.name}`);
        console.log((0, format_1.scoreBar)(data.report.score));
        console.log('');
        const rows = data.items.map(item => [
            item.feature_name,
            (0, format_1.statusBadge)(item.status),
            item.territory || '',
            (item.details || '').slice(0, 50) + ((item.details || '').length > 50 ? '...' : ''),
        ]);
        console.log((0, format_1.table)(rows, ['Feature', 'Status', 'Territory', 'Details']));
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
// === REVIEW ===
const reviewCmd = program.command('review').description('Client review operations');
reviewCmd
    .command('send')
    .description('Send preview to client for review')
    .argument('<name-or-id>', 'Solution name or ID')
    .option('--url <preview-url>', 'Preview URL to send')
    .action(async (nameOrId, opts) => {
    try {
        const solution = await findSolution(nameOrId);
        if (!solution)
            return;
        const s = solution;
        console.log(`Sending preview to client for ${(0, format_1.bold)(s.name)}...`);
        const result = await api.createReview(s.id, opts.url);
        console.log((0, format_1.green)(result.message));
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
reviewCmd
    .command('amendments')
    .description('Send amendment questions to client')
    .argument('<name-or-id>', 'Solution name or ID')
    .action(async (nameOrId) => {
    try {
        const solution = await findSolution(nameOrId);
        if (!solution)
            return;
        const s = solution;
        const result = await api.sendAmendments(s.id);
        console.log((0, format_1.green)(result.message));
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
// === LEARNINGS ===
program
    .command('learnings')
    .description('View cross-project learning patterns')
    .option('--status <status>', 'Filter by status: pending, active, dismissed')
    .action(async (opts) => {
    try {
        const data = await api.getLearnings(opts.status);
        const learnings = data.learnings || [];
        if (learnings.length === 0) {
            console.log((0, format_1.dim)('No learning patterns found.'));
            return;
        }
        console.log((0, format_1.bold)(`\n${learnings.length} Learning Patterns\n`));
        const rows = learnings.map(l => [
            l.pattern.slice(0, 40) + (l.pattern.length > 40 ? '...' : ''),
            (0, format_1.statusBadge)(l.status),
            l.category.replace('_', ' '),
            l.template || 'all',
            `${l.occurrences}x`,
        ]);
        console.log((0, format_1.table)(rows, ['Pattern', 'Status', 'Category', 'Template', 'Hits']));
        console.log(`\n${(0, format_1.dim)('Activate: intent learnings activate <id>')}`);
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
program
    .command('learnings:activate')
    .description('Activate a learning pattern')
    .argument('<id>', 'Learning ID')
    .action(async (id) => {
    try {
        const result = await api.activateLearning(id);
        console.log((0, format_1.green)(result.message));
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
program
    .command('learnings:extract')
    .description('Extract learnings from a compliance report')
    .argument('<name-or-id>', 'Solution name or ID')
    .action(async (nameOrId) => {
    try {
        const solution = await findSolution(nameOrId);
        if (!solution)
            return;
        const s = solution;
        console.log(`Extracting learnings from ${(0, format_1.bold)(s.name)}...`);
        const result = await api.extractLearnings(s.id);
        console.log((0, format_1.green)(result.message));
    }
    catch (e) {
        console.error((0, format_1.red)(`Error: ${e instanceof Error ? e.message : String(e)}`));
    }
});
// === HELPER: Find solution by name or ID ===
async function findSolution(nameOrId) {
    // Try direct ID first (UUID format)
    if (nameOrId.match(/^[0-9a-f-]{36}$/i)) {
        try {
            const data = await api.getSolution(nameOrId);
            return data;
        }
        catch {
            // Not a valid ID, try name search
        }
    }
    // Search by name
    const data = await api.listSolutions();
    const match = (data.solutions || []).find(s => (s.name || '').toLowerCase().includes(nameOrId.toLowerCase()) ||
        (s.slug || '').toLowerCase().includes(nameOrId.toLowerCase()));
    if (!match) {
        console.error((0, format_1.red)(`No solution found matching "${nameOrId}"`));
        console.error((0, format_1.dim)('Run: intent list'));
        return null;
    }
    return match;
}
program.parse();
