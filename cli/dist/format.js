"use strict";
// Output formatting utilities
Object.defineProperty(exports, "__esModule", { value: true });
exports.bold = bold;
exports.green = green;
exports.red = red;
exports.yellow = yellow;
exports.blue = blue;
exports.cyan = cyan;
exports.dim = dim;
exports.magenta = magenta;
exports.table = table;
exports.statusBadge = statusBadge;
exports.scoreBar = scoreBar;
const COLORS = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    gray: '\x1b[90m',
};
function bold(text) { return `${COLORS.bold}${text}${COLORS.reset}`; }
function green(text) { return `${COLORS.green}${text}${COLORS.reset}`; }
function red(text) { return `${COLORS.red}${text}${COLORS.reset}`; }
function yellow(text) { return `${COLORS.yellow}${text}${COLORS.reset}`; }
function blue(text) { return `${COLORS.blue}${text}${COLORS.reset}`; }
function cyan(text) { return `${COLORS.cyan}${text}${COLORS.reset}`; }
function dim(text) { return `${COLORS.dim}${text}${COLORS.reset}`; }
function magenta(text) { return `${COLORS.magenta}${text}${COLORS.reset}`; }
function table(rows, headers) {
    const allRows = headers ? [headers, ...rows] : rows;
    const colWidths = allRows[0].map((_, i) => Math.max(...allRows.map(row => (row[i] || '').replace(/\x1b\[[0-9;]*m/g, '').length)));
    const lines = [];
    if (headers) {
        lines.push(headers.map((h, i) => bold(h.padEnd(colWidths[i]))).join('  '));
        lines.push(colWidths.map(w => '─'.repeat(w)).join('──'));
    }
    for (const row of (headers ? rows : allRows)) {
        lines.push(row.map((cell, i) => {
            const visible = cell.replace(/\x1b\[[0-9;]*m/g, '');
            const padding = colWidths[i] - visible.length;
            return cell + ' '.repeat(Math.max(0, padding));
        }).join('  '));
    }
    return lines.join('\n');
}
function statusBadge(status) {
    switch (status) {
        case 'completed':
        case 'submitted':
        case 'match': return green(`● ${status}`);
        case 'interviewing':
        case 'building':
        case 'partial': return yellow(`◐ ${status}`);
        case 'failed':
        case 'missing':
        case 'cancelled': return red(`✗ ${status}`);
        case 'pending':
        case 'not_started': return dim(`○ ${status}`);
        case 'active': return green(`✓ ${status}`);
        case 'dismissed': return dim(`✗ ${status}`);
        default: return status;
    }
}
function scoreBar(score) {
    const width = 20;
    const filled = Math.round((score / 100) * width);
    const bar = '█'.repeat(filled) + '░'.repeat(width - filled);
    const color = score >= 90 ? green : score >= 70 ? yellow : red;
    return `${color(bar)} ${bold(score.toFixed(0) + '%')}`;
}
