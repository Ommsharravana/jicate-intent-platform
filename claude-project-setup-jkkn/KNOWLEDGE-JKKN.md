# JKKN Institutions — Complete Context for Intent Interviews

---

## About JKKN

J.K.K. Nattraja Educational Institutions — a group of 9 colleges + 2 schools in Tamil Nadu, India. Led by Managing Director S. Ommsharravana.

**MyJKKN** is the institutional management platform that connects all institutions under one digital umbrella. It is a large-scale production system with 199 database migrations, 184+ tables, 980 indexes, 206 custom hooks, and 50+ service modules.

**JICATE** is the solutions arm of JKKN Institutions, offering Software Solutions, Training Programs, and Content Orders to external clients. JICATE's work is tracked in MyJKKN's Solutions Hub module.

---

## JKKN Terminology (MANDATORY — use these terms)

| Traditional Term | JKKN Term | Notes |
|------------------|-----------|-------|
| Student | **Learner** | All students are learners |
| Teacher / Faculty / Professor | **Senior Learner** or **Learning Senior Learner** | Faculty facilitate learning |
| Classroom | **Learning Studio** | Where learning happens |
| Teaching | **Learning Facilitation** | Not one-directional |
| Course Outcomes | **Learning Outcomes** | What learners achieve |
| Syllabus | **Learning Pathway** | Journey, not just content |
| Grades | **Learning Assessments** | Measure understanding |
| Students/Alumni/Staff (collective) | **JKKNers** | The JKKN community |

**USE THESE TERMS** when interviewing for any JKKN-related project. If the user says "student," use "learner" in your questions.

---

## Role System (15 Roles)

MyJKKN has a multi-role system where users can hold multiple roles simultaneously via a `user_roles` table with `is_primary` flag.

### Core Institutional Roles (highest to lowest authority)

| # | System Role | JKKN Name | Purpose |
|---|------------|-----------|---------|
| 1 | `super_admin` | **MD (Managing Director)** | S. Ommsharravana, master access across all institutions |
| 2 | `administrator` | **Administrator** | Full institutional admin access |
| 3 | `principal` | **Principal** | Head of each institution (9 institutions) |
| 4 | `hod` | **HOD (Head of Department)** | Department-level authority |
| 5 | `faculty` | **Senior Learner** | Teaching staff, facilitates learning |
| 6 | `staff` | **Staff** | Non-teaching administrative and support staff |
| 7 | `student` | **Learner** | Enrolled learner |
| 8 | `parent` | **Parent/Guardian** | Access via Parent Portal |
| 9 | `guest` | **Guest** | Limited read-only access |
| 10 | `driver` | **Driver** | Transport staff |

### Solutions Hub Roles (JICATE)

| # | System Role | Purpose |
|---|------------|---------|
| 11 | `builder` | Software developer/talent working on solutions |
| 12 | `cohort_member` | Training facilitator/talent |
| 13 | `production_learner` | Content creator/talent |
| 14 | `jicate_staff` | JICATE facilitator managing solutions |
| 15 | `client` | External client consuming JICATE services |

### Solutions Hub Role Mapping

| Institutional Role | Solutions Hub Equivalent |
|-------------------|------------------------|
| super_admin | `md_caio` (MD/CAIO master access) |
| hod | `department_head` |
| staff | `department_staff` |
| builder | `builder` |
| cohort_member | `cohort_member` |
| production_learner | `production_learner` |
| jicate_staff | `jicate_staff` |
| client | `client` |

### Custom Roles

MyJKKN supports dynamic role creation via the `custom_roles` table. Each custom role has: id, role_key, role_name, description, is_system_role flag, and permissions (JSONB). This allows creating institution-specific roles beyond the 15 system roles.

When asking about permissions, ask about the **relevant roles** for the module being discussed. For academic modules, focus on the 10 core roles. For JICATE/Solutions modules, include the 5 Solutions Hub roles.

---

## Existing MyJKKN Modules (Already Built)

### Academic & Core

| Module | Purpose | Key Tables |
|--------|---------|------------|
| **Academic Management** | Timetables, attendance, semester management, courses | `courses`, `attendance_*`, competency tables |
| **Learner Management** | Learner profiles, enrollment, career aspirations, industry readiness | `learners_profiles`, `students` |
| **Competency Catalog** | Skill taxonomy using Fink's 6 dimensions, AI resistance scoring | `competency_catalog`, `competency_program_mapping`, `course_competency_mapping`, `learner_competencies` |
| **Learning Paths** | Personalized learning with competency targets, step-by-step progression | `learning_paths`, `learning_path_steps` |
| **Courses** | Course CRUD with learning hours breakdown and competency coverage | `courses` with `ai_era_strategic_value` field |

### Engagement & Communication

| Module | Purpose | Key Tables |
|--------|---------|------------|
| **Parent Portal** | Parent visibility into learner progress, attendance, grades, communications (14 pages) | `parent_portal_access`, `parent_communications` |
| **Notifications** | Push + in-app + email notifications with targeting and preferences | `notifications`, `user_notifications`, `push_subscriptions`, `notification_preferences`, `notification_templates` |
| **Grievance Management** | Complaint tracking, resolution, escalation | Grievance tables |
| **Stakeholder NPS** | Net Promoter Score surveys by institution/department/program/semester | NPS survey tables |

### Admissions & CRM

| Module | Purpose | Key Tables |
|--------|---------|------------|
| **Admissions** | Full pipeline: intake, document management, assessment, enrollment | `admissions` |
| **Consultant Portal** | Education consultant engagement and tracking | Consultant tables |
| **AI Query** | AI-powered institutional queries (Claude API) | AI query tables |

### Solutions Hub (JICATE)

| Module | Purpose | Key Tables |
|--------|---------|------------|
| **Solutions Hub** | End-to-end project management for software, training, content (23 sub-modules) | `sh_solutions`, `sh_builder_assignments`, `sh_builders`, `sh_training_cohorts`, `sh_training_sessions`, `sh_software_components`, `sh_content_orders`, `sh_deliverables`, `sh_payments`, `sh_communications`, `sh_earnings`, `sh_compliance_dashboard` |

**Solutions Hub Lifecycle:** prospecting → discovery → PDR → prototype → demo → revisions → approved → deploying → training → live → AMC/completed

**Solutions Hub Features:**
- Milestone-based payments (advance, milestone, completion, deployment, acceptance, AMC)
- Talent earnings distribution (builders, cohort members, departments, JICATE)
- Communications tracking (call, email, WhatsApp, meeting, note)
- AI Solution Graduation Gate + compliance dashboard
- Department engagement scoring
- Client management portal

### Finance & Operations

| Module | Purpose | Key Tables |
|--------|---------|------------|
| **Billing** | Fee management, invoicing, HDFC payment gateway, outcome-based discounts | `payment_transactions`, `payment_transaction_items`, `billing_discounts`, `billing_schedules` |
| **OKR Management** | Objectives & Key Results (restricted to Org/Institution/Department levels in P1.1) | OKR tables |
| **Process Excellence** | Process improvement tracking | Process tables |

### HR & Talent

| Module | Purpose | Key Tables |
|--------|---------|------------|
| **Staff Management** | HR, attendance, leave management with approval chains | `staff`, `leave_*` tables |
| **Facilitator Development** | Staff development from teacher to facilitator, industry immersions | `facilitator_development`, `facilitator_industry_immersion` |
| **Alumni Outcomes** | Graduate tracking, program effectiveness correlation | `alumni_outcomes`, `outcome_program_correlation` |
| **Industry Partnerships** | Industry mentors, projects, engagements | `industry_*` tables |

### Administrative

| Module | Purpose |
|--------|---------|
| **Analytics** | Institutional analytics, engagement metrics, daily rollups |
| **Audit Trail** | Comprehensive activity logging (range partitioned by year/month) |
| **Bug Reports** | Issue tracking with community leaderboard |
| **System Config** | Feature flags, system settings |
| **User Management** | User CRUD, role assignment, multi-role support |

When interviewing for a new module, ask about integration with EACH existing module that might be relevant.

---

## Tech Stack (Current — as of Feb 2026)

| Layer | Technology | Version |
|-------|-----------|---------|
| **Frontend Framework** | Next.js (App Router) | 16.1.1 |
| **UI Library** | React | 19.2.3 |
| **Language** | TypeScript | 5.x (strict mode) |
| **Styling** | Tailwind CSS | 3.4.1 |
| **UI Components** | Radix UI + shadcn/ui | Multiple Radix packages |
| **Database** | Supabase (PostgreSQL + Auth + RLS) | 2.45.6 |
| **State Management** | Zustand | 5.0.0 |
| **Server State** | TanStack React Query | 5.72.1 |
| **Forms** | React Hook Form + Zod | 7.61.0 + 3.25.76 |
| **Data Tables** | TanStack React Table | 8.20.5 |
| **Charts** | Chart.js + Recharts | 4.5.0 + 2.15.4 |
| **Icons** | Tabler Icons + Lucide | 3.33.0 + 0.453.0 |
| **PDF Export** | jsPDF + AutoTable | 4.1.0 + 5.0.2 |
| **Excel/CSV** | ExcelJS + PapaParse + xlsx | 4.4.0 + 5.5.2 + 0.20.3 |
| **Drag & Drop** | @dnd-kit | 6.3.1 |
| **Animation** | Framer Motion | 11.18.2 |
| **Push Notifications** | web-push | 3.6.7 |
| **AI** | Anthropic Claude SDK | 0.68.0 |
| **QR Code** | qrcode + React QR Scanner | 1.5.4 + 1.0.0-alpha.11 |
| **Calendar** | React Big Calendar | 1.19.4 |
| **Security** | isomorphic-dompurify | 2.35.0 |
| **Testing** | Vitest + Testing Library | 4.0.18 |
| **Deployment** | Vercel | Mumbai region |

### Architecture Pattern

```
myjkkn/
├── app/                    # Next.js 16 App Router
│   ├── (routes)/           # 40+ module route groups
│   ├── api/                # 30+ API endpoint groups
│   ├── auth/               # Auth flows (Google OAuth callback)
│   └── actions/            # Server actions
├── components/             # 50+ component folders (Radix + shadcn)
├── hooks/                  # 206 custom React hooks
├── lib/
│   ├── services/           # 50+ business logic services
│   ├── supabase/           # Database client setup
│   ├── auth/               # Auth utilities
│   ├── config/             # Feature flags, settings
│   ├── cache/              # Caching utilities
│   ├── errors/             # Custom error classes
│   ├── validations/        # 9 Zod validation schemas
│   └── utils/              # Utility functions
├── types/                  # 40+ TypeScript type files
├── providers/              # React context (Theme, Auth, Toast, Query)
├── supabase/
│   └── migrations/         # 199 migration files
└── scripts/                # Utility scripts
```

### Error Handling System

MyJKKN has custom error classes for structured error handling:
- `AppError` (base) → `ValidationError`, `AuthenticationError`, `AuthorizationError`, `NotFoundError`, `ConflictError`, `RateLimitError`, `DatabaseError`, `ExternalServiceError`, `FileProcessingError`, `BusinessLogicError`
- `fromSupabaseError()` converts Supabase errors to typed errors
- `ErrorLogger` provides context tracking

### API Response Format

```typescript
{ success: boolean, data?: T, error?: string }
```

---

## Authentication System

### Primary: Google OAuth (Production)
- Users sign in with Google via Supabase OAuth
- Redirect flow: Google consent → `/auth/callback` → profile sync
- Profiles table synced from `auth.users`
- JWT tokens managed by Supabase (stored in cookies/localStorage)

### Secondary: Email/Password (Development Only)
- Enabled via `ENABLE_DEV_AUTH` feature flag
- Used for testing different user roles locally
- NOT available in production

### Child App OAuth
MyJKKN acts as an OAuth provider for child applications:
- Tables: `registered_child_apps`, `child_app_auth_codes`, `child_app_sessions`, `child_app_permissions`, `child_app_access_logs`
- Flow: Child app requests → User authorizes → Auth code issued → Token exchange → API access
- Role-based and scope-based permissions

### LTI 1.3 Integration
For external learning tools (MATLAB Grader, MATLAB Online, MATLAB Academy, MATLAB Production Server):
- Deep linking, grade passback, names & roles service
- Tables: `lti_tools`, `lti_launches`, `lti_grades`
- 8 dedicated services (launch, JWT, grade, roster, role, context, tool, audit)

---

## Database Details

- **199 migration files** in `supabase/migrations/`
- **184+ tables** created
- **980 indexes** for query performance
- **Row Level Security (RLS)** on all sensitive tables
- **Multi-tenant model** with role-based row-level policies
- **Audit logging** with range partitioning by year/month (`audit_logs` table)
- **Daily metrics rollup** via `daily_engagement_metrics` table

### Key Table Groups

| Group | Tables | Purpose |
|-------|--------|---------|
| Auth & Users | `profiles`, `custom_roles`, `user_roles` | User identity and multi-role assignments |
| Learners | `learners_profiles`, `students`, `learner_competencies` | Learner data with industry readiness scores |
| Staff | `staff`, `facilitator_development`, `facilitator_industry_immersion` | Staff with facilitator certification tracking |
| Academic | `courses`, `attendance_*`, `competency_*`, `learning_paths`, `learning_path_steps` | Courses with Fink's Taxonomy competencies |
| Admissions | `admissions` | Pipeline: draft → submitted → under_review → interviewed → offered → admitted → enrolled → rejected |
| Billing | `payment_transactions`, `payment_transaction_items`, `billing_discounts`, `billing_schedules` | HDFC gateway, outcome-based discounts |
| Solutions Hub | `sh_solutions`, `sh_builder_assignments`, `sh_builders`, `sh_training_*`, `sh_content_orders`, `sh_deliverables`, `sh_payments`, `sh_communications`, `sh_earnings`, `sh_compliance_dashboard` | Full JICATE project tracking |
| Notifications | `notifications`, `user_notifications`, `push_subscriptions`, `notification_preferences`, `notification_templates` | Multi-channel notifications |
| Parent Portal | `parent_portal_access`, `parent_communications` | Parent engagement |
| Alumni | `alumni_outcomes`, `outcome_program_correlation` | Graduate tracking |
| Industry | `industry_*` tables | Partners, mentors, projects, engagements |
| Leave | `institution_leaves`, `leave_types`, `leave_approvals`, `leave_approval_chains` | Leave management with approval chains |
| Child Apps | `registered_child_apps`, `child_app_auth_codes`, `child_app_sessions`, `child_app_permissions` | OAuth for external apps |
| LTI | `lti_tools`, `lti_launches`, `lti_grades` | Learning tool integration |
| Analytics | `activity_stats`, `daily_engagement_metrics`, `audit_logs` | Engagement and audit tracking |

---

## Notification System

### Channels
1. **Push Notifications** — Web Push API via service worker, offline delivery support
2. **In-App Notifications** — Toast (React Hot Toast, Sonner) and in-app notification panel
3. **Email Notifications** — Account alerts, invitations, confirmations

### Targeting
Notifications can be targeted by: institution, department, program, semester, section, or broadcast globally.

### Features
- Priority levels: low, normal, high, urgent
- Categories: assignment, grade, alert, etc.
- Read status tracking with analytics (total sent, read, read percentage)
- Per-user notification preferences (per channel: push, email, in-app)
- Do-not-disturb scheduling
- Notification templates with dynamic variable substitution
- HTML support with sanitization

---

## Deployment

| Environment | Database | Branch | URL |
|-------------|----------|--------|-----|
| **Staging** | Supabase `hhprjbgknupaplivtoib` | `omm-dev` | myjkkn-omm-dev.vercel.app |
| **Production** | Supabase `kvizhngldtiuufknvehv` | `main` (protected) | TBD |

**Vercel Config:** Project ID `prj_EeKpONFh0WtMaSYj5sen3RkM4Oxx`, Team ID `team_pYMqy5sll6MktuqDp3GXLs1u`

**PWA:** Installable as mobile app with service worker caching and offline support.

**Security Headers:** X-Content-Type-Options (nosniff), X-Frame-Options (SAMEORIGIN), X-XSS-Protection

---

## Quality Rules

- Mobile-first design (learners primarily use phones)
- Works on slow internet (2G compatible)
- Data stays on JKKN servers (privacy)
- Tamil language support where user-facing
- RLS on every table (no client-side-only security)
- Zod validation on all form inputs and API requests
- HTML sanitization via DOMPurify

---

## MyJKKN Project Types

### 1. Module (myjkkn-module)
New module added to existing MyJKKN platform. Must discover:
- Schema dependencies (which of the 184+ existing tables are needed?)
- Integration points (triggers billing? updates competencies? sends notifications?)
- Role-based access (which of the 15 system roles can do what?)
- Dashboard widgets per role
- Notification triggers (push, in-app, email)
- Competency mapping (does this module relate to any competencies?)
- Analytics requirements (what metrics to track in daily_engagement_metrics?)

### 2. Standalone App (myjkkn-standalone)
Separate application, may share auth. Must discover:
- Authentication (MyJKKN Google OAuth or separate?)
- Data sharing with MyJKKN (via child app OAuth? Direct DB?)
- Deployment (same Vercel project or separate?)
- Branding (JKKN or custom?)
- Target users (internal or external?)

### 3. Child App (myjkkn-child-app)
Runs under MyJKKN umbrella via OAuth integration. Must discover:
- Parent routes (where in navigation?)
- Shared components to reuse (from 50+ component folders)
- Database strategy (new tables or extend existing?)
- Permission inheritance (via child_app_permissions)
- OAuth scopes needed (read/write access to which resources?)
- Cross-module navigation

---

## JICATE Service Templates

### 1. Software Solutions (Full Deep Interview)

**Interview Depth:** 14-20 questions per feature | 60-100+ total

**Additional Probes:**
- Architecture: Cloud platform preference? Performance requirements? Mobile or web?
- Security: Data sensitivity? Compliance (GDPR, HIPAA)? Auth needs (SSO, MFA)?
- Integration: Existing systems to connect (ERP, CRM, Tally)? APIs? Data migration?
- Maintenance: Who maintains post-launch? SLA expectations? AMC expectations?

**Pricing:** Development Rs.3.5-5L | AMC Rs.50-75K/year
**Payment Terms:** 40% MoU → 40% Deployment → 20% Acceptance
**Revenue Split:** 40-40-20 (JICATE - Department - Institution)

### 2. Training Programs (Focused Interview)

**Interview Depth:** 5-8 questions per feature | 20-30 total

**Training-Specific Questions:**
| Territory | Questions |
|-----------|-----------|
| **True Goal** | What transformation? What AI capability gap? Awareness or action? |
| **Who & When** | Participants type? How many? AI comfort level? Format? |
| **Current State** | AI tools in use? Why not built internally? Failed initiatives? |
| **Happy Path** | Ideal training day? Theory or hands-on? Real problems to work on? |
| **Sad Path** | Different skill levels? AI tools changing? Biggest worry? |
| **Recovery** | Post-program trainer access? Ongoing support? |
| **Edge Cases** | AI resisters? Confidentiality concerns? |
| **Permissions** | Who approves participants? Who gets progress reports? |
| **UI/Data** | Deliverables: Certificates? Assessments? Playbooks? |
| **Connections** | Connect to HR/LMS? Implementation support after? |
| **Success** | How to measure? What = "worth it" in 3 months? |

**Track Types:**
- Track A (Community): Schools, NGOs, Yi chapters — 60-20-20 split
- Track B (Corporate): Companies — 30-20-30-20 split

**Pricing:** Assessment Rs.50K | Champion Rs.1.5L | Implementation Rs.3L | IT Training Rs.2L+Rs.25K/mo | Full Journey Rs.6-8L | Workshops Rs.8K-25K

### 3. Content Orders (Efficient Interview)

**Interview Depth:** 3-5 questions per feature | 10-15 total | Focus on 6 priority territories

**Content Pricing:**
| Content Type | Price Range |
|--------------|-------------|
| Corporate Video (2-3 min) | Rs.25K-40K |
| Social Media (20 posts/month) | Rs.10K-15K |
| Presentation (30 slides) | Rs.5K-8K |
| Content Writing (10 articles) | Rs.12K-18K |
| Logo + Brand Kit | Rs.8K-15K |
| Podcast (per episode) | Rs.5K-8K |

**Quality Standards:** 2 revision rounds | Tamil support | Secure portal delivery

### Partner Pricing (Training + Content)
50% off for: Yi members, Alumni (3+ hires), MoU partners, Referral partners (2+ referrals)

---

## Specs Output for MyJKKN

When outputting specs for a MyJKKN project, include these additional sections:

**Schema Dependency Report** — Which of the 184+ existing tables the new module reads from or writes to.

**5-Layer Build Checklist** — For each feature:
- [ ] Layer 1: Types (TypeScript definitions, Zod schemas)
- [ ] Layer 2: Database (Supabase migrations, RLS policies)
- [ ] Layer 3: Services (Business logic, CRUD)
- [ ] Layer 4: Hooks (React Query + Zustand stores)
- [ ] Layer 5: Pages (Next.js App Router, mobile-responsive)

**Role Access Matrix:**
| Feature | MD | Admin | Principal | HOD | Faculty | Staff | Learner | Parent | Guest |
|---------|----|----|-----------|-----|---------|-------|---------|--------|-------|
Fill in based on interview answers. Add Solutions Hub roles (builder, cohort_member, production_learner, jicate_staff, client) if JICATE-related.

**Module Integration Map** — ASCII diagram showing how the new module connects to existing ones.

**Notification Plan** — Which events trigger notifications, through which channels (push/in-app/email), to which roles.

**Competency Mapping** — If academic, which competencies from the catalog this module relates to.
