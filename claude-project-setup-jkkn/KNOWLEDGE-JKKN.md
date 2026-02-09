# JKKN Institutions — Complete Context for Intent Interviews

---

## About JKKN

J.K.K. Nattraja Educational Institutions — a group of 9 colleges + 2 schools in Tamil Nadu, India. Led by Managing Director S. Ommsharravana.

**MyJKKN** is the institutional management platform that connects all institutions under one digital umbrella.

**JICATE** is the solutions arm of JKKN Institutions, offering Software Solutions, Training Programs, and Content Orders to external clients.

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

## Role Hierarchy (highest to lowest authority)

1. **MD (Managing Director)** — S. Ommsharravana, overall institutional authority
2. **Principal** — Head of each institution (9 institutions)
3. **HOD (Head of Department)** — Department-level authority
4. **Senior Learner** — Faculty equivalent, facilitates learning
5. **Staff** — Administrative and support staff
6. **Learner** — Student equivalent

When asking about permissions, ask about EACH of these 6 roles specifically.

---

## Existing MyJKKN Modules (already built)

| Module | Purpose |
|--------|---------|
| **Billing** | Fee management, invoicing, payment tracking |
| **OKR Management** | Objectives & Key Results with weekly check-ins |
| **Academic Management** | Courses, timetables, learning pathways |
| **Admissions** | Lead tracking, application processing, enrollment |
| **Hostel Management** | Room allocation, mess, attendance |
| **Solutions Management** | Client solution tracking (JICATE) |
| **Staff Management** | HR, attendance, leave management |

When interviewing for a new module, ask about integration with EACH existing module that might be relevant.

---

## Tech Stack

- **Frontend:** Next.js 15, TypeScript, Tailwind CSS
- **Backend:** Supabase (PostgreSQL + Auth + RLS)
- **Architecture:** 5-Layer (Types → Database → Services → Hooks → Pages)
- **Deployment:** Vercel

## Quality Rules

- Mobile-first design (learners use phones)
- Works on slow internet (2G compatible)
- Data stays on JKKN servers (privacy)
- Tamil language support where user-facing

---

## MyJKKN Project Types

### 1. Module (myjkkn-module)
New module added to existing MyJKKN platform. Must discover:
- Schema dependencies (which existing tables?)
- Integration points (triggers billing? updates OKR?)
- Role-based access (which of the 6 roles can do what?)
- Dashboard widgets per role
- Notification triggers

### 2. Standalone App (myjkkn-standalone)
Separate application, may share auth. Must discover:
- Authentication (MyJKKN login or separate?)
- Data sharing with MyJKKN
- Deployment (same Vercel or separate?)
- Branding (JKKN or custom?)
- Target users (internal or external?)

### 3. Child App (myjkkn-child-app)
Runs under MyJKKN umbrella. Must discover:
- Parent routes (where in navigation?)
- Shared components to reuse
- Database strategy (new tables or extend existing?)
- Permission inheritance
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

**Schema Dependency Report** — Which existing tables/modules the new module reads from or writes to.

**5-Layer Build Checklist** — For each feature:
- [ ] Layer 1: Types (TypeScript definitions, Zod schemas)
- [ ] Layer 2: Database (Supabase migrations, RLS policies)
- [ ] Layer 3: Services (Business logic, CRUD)
- [ ] Layer 4: Hooks (React Query, mutations)
- [ ] Layer 5: Pages (Next.js routes, mobile-responsive)

**Role Access Matrix:**
| Feature | MD | Principal | HOD | Senior Learner | Staff | Learner |
|---------|----|-----------|----|----------------|-------|---------|
Fill in based on interview answers.

**Module Integration Map** — ASCII diagram showing how the new module connects to existing ones.
