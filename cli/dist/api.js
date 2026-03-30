"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.saveConfig = saveConfig;
exports.getApiKey = getApiKey;
exports.getBaseUrl = getBaseUrl;
exports.listSolutions = listSolutions;
exports.getSolution = getSolution;
exports.triggerBuild = triggerBuild;
exports.getBuildStatus = getBuildStatus;
exports.cancelBuild = cancelBuild;
exports.validateCode = validateCode;
exports.getCompliance = getCompliance;
exports.sendAmendments = sendAmendments;
exports.createReview = createReview;
exports.getLearnings = getLearnings;
exports.activateLearning = activateLearning;
exports.extractLearnings = extractLearnings;
// API client for Intent Interview Platform
const fs_1 = require("fs");
const os_1 = require("os");
const path_1 = require("path");
const CONFIG_DIR = (0, path_1.join)((0, os_1.homedir)(), '.intent-cli');
const CONFIG_FILE = (0, path_1.join)(CONFIG_DIR, 'config.json');
const DEFAULT_BASE_URL = 'https://intent-interview-platform.vercel.app';
function loadConfig() {
    if (!(0, fs_1.existsSync)(CONFIG_FILE)) {
        return { baseUrl: DEFAULT_BASE_URL };
    }
    return JSON.parse((0, fs_1.readFileSync)(CONFIG_FILE, 'utf-8'));
}
function saveConfig(config) {
    if (!(0, fs_1.existsSync)(CONFIG_DIR))
        (0, fs_1.mkdirSync)(CONFIG_DIR, { recursive: true });
    const existing = loadConfig();
    (0, fs_1.writeFileSync)(CONFIG_FILE, JSON.stringify({ ...existing, ...config }, null, 2));
}
function getApiKey() {
    const config = loadConfig();
    return config.apiKey || null;
}
function getBaseUrl() {
    return loadConfig().baseUrl;
}
async function api(path, options = {}) {
    const config = loadConfig();
    const apiKey = config.apiKey;
    if (!apiKey) {
        console.error('\x1b[31mNot logged in. Run: intent login\x1b[0m');
        process.exit(1);
    }
    const url = `${config.baseUrl}${path}`;
    const headers = {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
    };
    const res = await fetch(url, {
        method: options.method || 'GET',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
    });
    if (!res.ok) {
        const error = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(`${res.status}: ${error.error || res.statusText}`);
    }
    return res.json();
}
// === API Methods ===
async function listSolutions() {
    return api('/api/admin/solutions');
}
async function getSolution(id) {
    return api(`/api/admin/solutions/${id}`);
}
async function triggerBuild(id, buildSpec) {
    return api(`/api/admin/solutions/${id}/build`, {
        method: 'POST',
        body: buildSpec ? { buildSpec } : {},
    });
}
async function getBuildStatus(id) {
    return api(`/api/admin/solutions/${id}/build`);
}
async function cancelBuild(id, jobId) {
    return api(`/api/admin/solutions/${id}/build/cancel`, {
        method: 'POST',
        body: { jobId },
    });
}
async function validateCode(id, repoUrl) {
    return api(`/api/admin/solutions/${id}/validate-code`, {
        method: 'POST',
        body: repoUrl ? { repoUrl } : {},
    });
}
async function getCompliance(id) {
    return api(`/api/admin/solutions/${id}/compliance`);
}
async function sendAmendments(id) {
    return api(`/api/admin/solutions/${id}/compliance/send-amendments`, { method: 'POST' });
}
async function createReview(id, previewUrl) {
    return api(`/api/admin/solutions/${id}/review`, {
        method: 'POST',
        body: previewUrl ? { previewUrl } : {},
    });
}
async function getLearnings(status) {
    const params = status ? `?status=${status}` : '';
    return api(`/api/admin/learnings${params}`);
}
async function activateLearning(id) {
    return api(`/api/admin/learnings/${id}/activate`, { method: 'POST' });
}
async function extractLearnings(solutionId) {
    return api('/api/admin/learnings/extract', {
        method: 'POST',
        body: { solutionId },
    });
}
