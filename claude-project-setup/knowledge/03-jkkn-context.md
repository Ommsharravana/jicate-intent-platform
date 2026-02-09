# JKKN Institutions Context — MyJKKN Platform Reference

## About JKKN

J.K.K. Nattraja Educational Institutions — a group of 9 colleges + 2 schools in Tamil Nadu, India. Led by Managing Director S. Ommsharravana.

**MyJKKN** is the institutional management platform that connects all institutions under one digital umbrella.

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

## Role Hierarchy (highest to lowest authority)

1. **MD (Managing Director)** — S. Ommsharravana, overall institutional authority
2. **Principal** — Head of each institution (9 institutions)
3. **HOD (Head of Department)** — Department-level authority
4. **Senior Learner** — Faculty equivalent, facilitates learning
5. **Staff** — Administrative and support staff
6. **Learner** — Student equivalent

When asking about permissions, ask about EACH of these 6 roles specifically.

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

## MyJKKN Project Types

### 1. Module (myjkkn-module)
New module added to existing MyJKKN platform. Must discover:
- Schema dependencies (which existing tables?)
- Integration points (triggers billing? updates OKR?)
- Role-based access (which roles can do what?)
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

## Specs Output for MyJKKN

When outputting specs for a MyJKKN project, include these additional sections:

### Schema Dependency Report
List which existing tables/modules the new module needs to read from or write to.

### 5-Layer Build Checklist
For each feature:
- [ ] Layer 1: Types (TypeScript definitions, Zod schemas)
- [ ] Layer 2: Database (Supabase migrations, RLS policies)
- [ ] Layer 3: Services (Business logic, CRUD)
- [ ] Layer 4: Hooks (React Query, mutations)
- [ ] Layer 5: Pages (Next.js routes, mobile-responsive)

### Role Access Matrix
| Feature | MD | Principal | HOD | Senior Learner | Staff | Learner |
|---------|----|-----------|----|----------------|-------|---------|
Fill in based on interview answers.

### Module Integration Map
ASCII diagram showing how the new module connects to existing ones.
