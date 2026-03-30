# Closed-Loop Intent-to-Application Lifecycle — Requirements Spec

> Interview conducted 2026-03-29/30 | 28 decisions captured across 7 rounds

---

## Problem Statement

The Intent Interview Platform captures client requirements with exceptional depth (11 territories, 60-100+ questions, multiple validation cycles). But after generating a build prompt, **the connection between spec and code is severed**. The build prompt is copy-pasted into Claude Code, and what happens next is opaque. There's no automated way to verify what was built matches what was specified, no structured way for clients to review the output, and no mechanism for the system to learn from build failures.

**The core risk:** If AI consistently builds things that don't match specs, the validator catches too many issues, and the loop never converges. The entire JICATE business model depends on the spec-to-code gap being small and manageable.

---

## Key Decisions from Interview

| # | Decision | Choice | Rationale |
|---|----------|--------|-----------|
| 1 | Trust gate before client sees build | Always human review | Admin must approve every build before client preview |
| 2 | Worker infrastructure | Mac now, dedicated server later | Start simple, scale when validated |
| 3 | AI trust chain protection | Human review + client preview + amendment loop | Three layers of verification |
| 4 | Cross-project learning | Build now | Even 10 projects yield useful patterns. Compound early. |
| 5 | Client review location | Same link, new phase | /s/raagamexports extends from interview to review |
| 6 | Review context | Side-by-side (spec vs build) | Client sees what they said next to what was built |
| 7 | Build failure handling | Auto-retry up to 3 times | Full → simplified → feature-by-feature, then escalate |
| 8 | Preview deployment | Auto-deploy after build passes | Fastest feedback loop |
| 9 | Review tone | Product demo walkthrough | Warm, personal — "Here's what we've built for you!" |
| 10 | Feedback routing | Existing follow-up question system | Client feedback creates targeted multiple-choice questions |
| 11 | IP ownership | JICATE owns everything | Spec, code, and process are JICATE's delivery assets |
| 12 | Scale target | 10+ concurrent clients | Parallel workers needed from the start |
| 13 | Build priority | Parallel workers | Each client gets their own worker instance |
| 14 | Demo format | Live preview URL | Auto-deploy, client clicks around the real app |
| 15 | Delivery model | JICATE hosts and maintains | Ongoing relationship, recurring revenue |
| 16 | Client transparency | No AI mentions | Client sees JICATE development team, never AI |

### Round 5-7 Decisions (2026-03-30 Deep Dive)

**Validator Decisions:**

| # | Decision | Choice | Rationale |
|---|----------|--------|-----------|
| 17 | Match definition | Spec is literal | If spec says phone OTP and code has email+password, that's "missing". Spec is the contract. |
| 18 | Validation depth | Territory-level | Check each feature AND each territory within it. Deep but catches real gaps. |
| 19 | Code reading strategy | Read everything | Clone entire repo, read all source files. Most thorough. |
| 20 | Amendment question authoring | AI generates from context | AI sees gap + original spec + what IS built. Generates targeted questions with structure. |

**Build Worker Decisions:**

| # | Decision | Choice | Rationale |
|---|----------|--------|-----------|
| 21 | New build starting point | Starter template per type | Pre-made templates (Next.js + Supabase for software, etc.). Claude Code customizes from there. |
| 22 | Build strategy | Full prompt with checkpoints | Send complete build prompt. Instruct Claude Code to commit after each feature. |
| 23 | Retry approach | Change instructions, not spec | Retry 1: "focus on working build, skip polish." Retry 2: "minimum viable version." Spec stays complete. |
| 24 | Git push strategy | Push to main | Direct push. Admin already reviews in platform before client sees it. |

**Client Review Decisions:**

| # | Decision | Choice | Rationale |
|---|----------|--------|-----------|
| 25 | Spec-to-English translation | AI generates at review time | Fresh summary per feature from raw Q&A. Contextual. |
| 26 | Auth-gated preview pages | Bypass auth in preview mode | Preview deployment disables auth. Client sees all pages without login. |
| 27 | New requirements vs fixes | Separate new requirements | AI detects new features vs fixes. New features flagged for admin scope decision. |
| 28 | Post-delivery link | Permanent, always accessible | /s/slug shows "Your app is live" + "Request changes". Ongoing relationship. |

---

## User Roles

### Admin (JICATE Staff)
- Triggers builds from admin panel
- Reviews built apps before client sees them
- Sends preview links to clients
- Reads compliance reports and resolves gaps
- Manages learning patterns
- Deploys and maintains client apps

### Client
- Completes interview (existing)
- Reviews built app via guided walkthrough (NEW)
- Provides structured feedback per feature (NEW)
- Approves final delivery (NEW)
- Never sees admin panel, build process, or AI tooling

---

## User Stories

### Build Dispatch
- **As an admin**, I can click "Build App" on any completed solution and Claude Code builds it autonomously using my Max subscription (zero API cost).
- **As an admin**, I can see real-time build progress (files created, current phase, time elapsed).
- **As an admin**, I can cancel a build mid-progress.
- **As an admin**, if a build fails, the system auto-retries up to 3 times with progressively simpler approaches before escalating to me.
- **As an admin**, I can trigger builds for multiple clients simultaneously (parallel workers).

### Spec-to-Code Validation
- **As an admin**, after a build completes, I can run validation that compares the structured spec against the actual codebase.
- **As an admin**, I see a compliance report showing: which features match, which are partial, which are missing, which are extra.
- **As an admin**, I can mark items as "won't fix" (intentional deviations).
- **As an admin**, the system auto-generates amendment questions from gaps that feed into the existing follow-up cycle.

### Client Review Walkthrough (NEW)
- **As a client**, after JICATE "completes development" (admin approves the build), I return to my original link (/s/slug) and see a new "Review" phase.
- **As a client**, I see a guided walkthrough: "Here's what we've built for you!"
- **As a client**, for each feature, I see side-by-side: a plain-English summary of what I asked for + a live preview of what was built.
- **As a client**, I can rate each feature (Looks good / Needs changes) and add comments.
- **As a client**, my feedback creates targeted follow-up questions that I answer to clarify what needs changing.
- **As a client**, when I approve all features, the app moves to "delivered" status.
- **As a client**, I never see the words "AI", "automated", "Claude", or "generated". Everything feels like a human development team built this for me.

### Cross-Project Learning
- **As a super admin**, I can see patterns extracted from compliance reports across all projects.
- **As a super admin**, I can activate a learning (injects question into future interviews for the relevant template).
- **As a super admin**, I can dismiss irrelevant learnings.
- **As a super admin**, I see which learnings have been most impactful (gaps prevented in subsequent projects).

### Ongoing Hosting & Maintenance
- **As an admin**, after client approves, I deploy the app to production.
- **As an admin**, I can track which apps are "live" and who's maintaining them.
- **As a client**, I can return to my link anytime to request changes (triggers new amendment cycle).

---

## Requirements

### Must-Have (v1)

| # | Requirement | Acceptance Criteria |
|---|------------|-------------------|
| M1 | Build dispatch via Claude Code CLI | Admin clicks "Build App" → worker picks up job → Claude Code runs → code pushed to GitHub |
| M2 | Parallel worker support | Multiple Claude Code instances can run simultaneously on different machines |
| M3 | Real-time build progress | Admin sees live progress updates as build runs |
| M4 | Auto-retry on failure (3 attempts) | Build fails → retries with simplified spec → retries feature-by-feature → escalates |
| M5 | Spec-to-code validator | Compares structured spec JSON against codebase, produces compliance report with score |
| M6 | Compliance report with item-level detail | Each feature classified as match/partial/missing/extra with explanations |
| M7 | Auto-generate amendment questions from gaps | Partial/missing items create follow-up questions using existing cycle mechanism |
| M8 | Auto-deploy to preview URL | Build passes → deploy to Vercel preview → URL ready for admin review |
| M9 | Client review walkthrough | Same client link (/s/slug), new phase: guided feature-by-feature review |
| M10 | Side-by-side display | Each feature shows: plain-English spec summary + live preview/screenshot |
| M11 | Client feedback → follow-up questions | Client's "Needs changes" + comment creates targeted multiple-choice questions |
| M12 | No AI language in client-facing UI | All text presented as JICATE team work. No "AI-powered", "generated", "automated" |
| M13 | Cross-project learning table | Store gap patterns, extract from compliance reports, inject into future interviews |
| M14 | Admin human review gate | Build completes → admin reviews → admin sends to client. Never automatic to client. |
| M15 | Build history per solution | Track all builds: status, duration, retry count, log |
| M16 | Spec is literal (validation contract) | If spec says phone OTP and code has email+password, validator reports "missing" not "partial" |
| M17 | Territory-level validation | Validator checks each territory within each feature, not just feature existence |
| M18 | Full codebase reading | Validator reads ALL source files in repo, not just heuristic file selection |
| M19 | Starter templates per type | New builds start from pre-made templates (Next.js+Supabase for software, etc.) |
| M20 | Full prompt with checkpoints | Build sends complete spec, Claude Code commits after each feature for traceability |
| M21 | Retry changes instructions not spec | Retries adjust build guidance ("skip polish", "minimum viable") while keeping spec intact |
| M22 | AI-generated spec summaries for review | Each feature gets a fresh plain-English summary from raw Q&A at review time |
| M23 | Auth bypass in preview mode | Preview deployments disable auth so client sees all pages without login |
| M24 | Separate new requirements from fixes | AI detects new features vs spec-compliance fixes. New features flagged for admin scope decision |
| M25 | Permanent client link | /s/slug stays accessible forever. Post-delivery: shows "live" + "request changes" |
| M26 | Remote MCP Server endpoint | Platform exposes `/api/mcp` with 12 tools, accessible from Claude.ai custom connector and Claude Code |
| M27 | OAuth authentication for MCP | Staff authenticates via Supabase OAuth when connecting from Claude.ai |
| M28 | Dual access: Claude.ai MCP + Claude Code CLI | Both access paths work simultaneously, same data, same auth, same tools |
| M29 | Role-filtered MCP tools | Builders see only assigned solutions, admins see all — same RBAC as web panel |

### Nice-to-Have (v2)

| # | Requirement | Notes |
|---|------------|-------|
| N1 | Video walkthrough generation | AI-recorded screen walkthrough of the built app |
| N2 | Annotated screenshot feedback | Client draws on screenshots to show issues |
| N3 | Learning impact tracking | Show which learnings prevented gaps in subsequent projects |
| N4 | Client change request portal | Client can request changes anytime post-delivery |
| N5 | Multi-template build (partial) | Build only changed features, not full rebuild |
| N6 | Build cost analytics | Track time/resources per build for pricing optimization |
| N7 | Deployment monitoring | Track which client apps are live, uptime, errors |

---

## Client Journey (End-to-End)

```
CLIENT SEES                          SYSTEM DOES (invisible to client)
─────────────                        ──────────────────────────────────

1. "Welcome to JICATE Solutions"     Platform creates solution
   Enter email, start interview

2. Interview: 60-100+ questions      AI interviewer captures intent
   Multiple choice, image upload     across 11 territories

3. "Thank you! Our team is           Build dispatched to worker
    analyzing your requirements."     Claude Code builds the app

4. [waiting period]                  Admin reviews build
                                     Validator runs compliance check
                                     Auto-deploy to preview URL
                                     Admin approves for client preview

5. "Your app is ready for review!"   Client review phase activates
   Email/WhatsApp notification       on same /s/slug link

6. Guided walkthrough:               For each feature:
   "Here's what we built..."         - Spec summary (what they said)
   Feature-by-feature review         - Live preview (what was built)
   "Looks good" / "Needs changes"    - Client rates + comments

7. [If changes needed]               Feedback → follow-up questions
   "We have a few questions to       Client answers multiple choice
    make sure we get it right."      Spec updates → rebuild → re-validate

8. "Everything approved? Great!"     App deployed to production
   "Your app is now live."           JICATE hosts and maintains

9. [Ongoing]                         Client can request changes
   "Need changes? Let us know."     New amendment cycle anytime
```

**At no point does the client see:** build logs, compliance reports, AI mentions, spec JSON, worker status, or technical details. They see a professional development team delivering their product.

---

## Edge Cases & Error Handling

### Build Failures
| Scenario | Handling |
|----------|---------|
| Claude Code can't parse the spec | Retry with simplified prompt (features split into smaller chunks) |
| Build passes but tests fail | Retry with test error context added to prompt |
| 3 retries all fail | Mark as "needs manual intervention", notify admin with full error log |
| Worker crashes mid-build | Job stays as "building" for 5 min, then auto-marks as "failed", repo reset to pre-build state |
| Repo has merge conflicts | Worker creates a fresh branch, builds there, admin merges manually |

### Client Review
| Scenario | Handling |
|----------|---------|
| Client never responds to review request | Reminder after 3 days, 7 days. After 14 days, auto-archive with "awaiting review" status |
| Client approves everything immediately | Move to "delivered". No further action needed. |
| Client rejects everything | All feedback → follow-up questions. Treated as a major amendment cycle. |
| Client gives vague feedback ("I don't like it") | Follow-up questions are specific: "Which part of [feature] doesn't match? [Option A / B / C / Tell us more]" |
| Client link accessed after delivery | Shows "Your app is live" with link to the running app + "Request changes" button |

### Validator
| Scenario | Handling |
|----------|---------|
| Spec has 0 features (incomplete interview) | Validator refuses: "Interview not complete enough to validate" |
| Repo is empty | Error: "No code found in repository" |
| Repo uses different tech than spec suggests | Validator checks functionality, not technology. "User registration works" matters more than "uses React" |
| Validator gives false positive (says match but isn't) | Admin human review catches this. This is why human review gate exists. |
| Validator gives false negative (says missing but exists) | Admin can mark as "won't fix" with note. Validator improves over time via learnings. |

### Scale
| Scenario | Handling |
|----------|---------|
| 10 builds triggered simultaneously | Parallel workers. Each picks up one job. If more jobs than workers, FIFO queue. |
| Worker machine runs out of disk space | Worker checks disk before accepting job. Refuses if <5GB free. |
| Multiple workers pick up same job | Optimistic locking via Supabase: first worker that sets status='building' wins. Others skip. |

---

## Scope Boundaries

### In Scope (v1)
- Build dispatch via Claude Code CLI (Max subscription, $0/build)
- Parallel worker architecture (multiple machines)
- Spec-to-code validator (Claude API for comparison)
- Compliance report with feature-level items
- Auto-retry on build failure (up to 3 attempts)
- Auto-deploy to Vercel preview URL
- Client review walkthrough (guided, product demo tone)
- Side-by-side spec vs build display
- Client feedback → follow-up questions
- Cross-project learning (table + extraction + injection)
- Admin human review gate
- Build history tracking
- No AI language in any client-facing surface
- Worker health monitoring

### Out of Scope (v1)
- Runtime monitoring SDK in deployed apps
- Client-initiated change requests (v2)
- Video walkthroughs
- Annotated screenshot feedback
- Build cost analytics (builds are free via Max)
- Automatic production deployment (admin does this manually)
- Multi-cloud deployment (Vercel only for now)
- Mobile app builds (web apps only)
- Client billing/invoicing integration

---

## Language Guidelines (Client-Facing)

**NEVER use:**
- "AI-powered", "AI-generated", "automated", "machine learning"
- "Claude", "GPT", "language model", "agent"
- "Generated automatically", "computed", "synthesized"
- "Bot", "robot", "artificial intelligence"

**ALWAYS use:**
- "Our team", "our developers", "we've built"
- "Based on your requirements", "following your specifications"
- "Our development process", "our methodology"
- "Crafted for you", "tailored to your needs"

**Examples:**
- "Our team has completed the first build of your application." (not "AI has generated your app")
- "We have a few follow-up questions to refine the details." (not "The system detected gaps")
- "Here's what we've built based on your requirements." (not "Here's the AI-generated output")

---

## Open Questions

1. **Preview URL lifecycle**: How long should preview URLs stay active? Indefinitely, or expire after 30 days?
2. **Client authentication for review**: Same email-based auth as interview, or add password for returning clients?
3. **Multiple review rounds**: Is there a limit on how many times a client can request changes before delivery?
4. **Worker deployment**: When moving to dedicated servers, Mac Mini vs cloud VM vs Railway container?
5. **Cross-project anonymization**: When learnings reference source projects, should they be anonymized in the learning dashboard?

---

## Success Metrics

| Metric | Target | How to Measure |
|--------|--------|---------------|
| Spec-to-code compliance (first build) | >80% | Validator score on initial build |
| Compliance after 1 amendment cycle | >95% | Validator score after fix cycle |
| Client approval rate (first review) | >60% | Clients who approve without changes |
| Build success rate (including retries) | >90% | Builds that produce deployable code within 3 attempts |
| Time from interview complete to client preview | <24 hours | Timestamp difference |
| Learning patterns extracted per 10 projects | >5 actionable | Learnings with status='active' |
