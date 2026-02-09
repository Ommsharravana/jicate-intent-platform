# Context, Examples & Validation — JKKN Reference, Example Specs, FST Methodology

---

# PART 1: JKKN INSTITUTIONS CONTEXT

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
New module added to existing MyJKKN platform. Must discover: Schema dependencies, Integration points, Role-based access, Dashboard widgets per role, Notification triggers.

### 2. Standalone App (myjkkn-standalone)
Separate application, may share auth. Must discover: Authentication method, Data sharing with MyJKKN, Deployment strategy, Branding, Target users.

### 3. Child App (myjkkn-child-app)
Runs under MyJKKN umbrella. Must discover: Parent routes, Shared components, Database strategy, Permission inheritance, Cross-module navigation.

## Specs Output for MyJKKN

When outputting specs for a MyJKKN project, include these additional sections:

**Schema Dependency Report** — List which existing tables/modules the new module reads from or writes to.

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

---

# PART 2: EXAMPLE COMPLETED SPECS

This is an example of what a COMPLETED specs document looks like after a full interview. Use this as a reference for format, depth, and quality.

---

## specs.md — FoodToken: Community Food Sharing Platform

Generated: 2026-01-15 | Status: Interview Complete | Total Questions: 68

### Client Brief

"We want to build a platform where restaurants can donate leftover food and people in need can collect it using digital tokens. Think of it like a food bank but modern and dignified."

### Feature 1: Donor Registration (12 questions)

**True Goal**
- **Q:** What problem does donor registration solve? What happens if restaurants can't easily sign up?
  **A:** Right now restaurants want to donate but there's no easy way. They call us, we manually coordinate. It takes 2-3 days to onboard one restaurant. We need same-day onboarding.

**Who & When**
- **Q:** Who handles the registration — the restaurant owner, manager, or kitchen staff?
  **A:** Usually the manager. Sometimes the owner for small restaurants. Never kitchen staff — they don't have authority to commit to donations.

**Current State**
- **Q:** How do restaurants sign up today? What's the current process?
  **A:** They call our office, we visit them, fill a paper form, take photos of their kitchen for health compliance, then manually add them to our spreadsheet. Takes 2-3 days.

**Happy Path**
- **Q:** Walk me through ideal registration — restaurant manager opens the app, then what?
  **A:** They should enter restaurant name, address, contact number, type of food they typically have leftover (veg/non-veg/both), and upload their FSSAI license photo. Then we verify within 24 hours and they're active.

- **Q:** After verification, what happens? Do they get a notification? Can they immediately start listing food?
  **A:** Yes, SMS notification saying "Welcome to FoodToken!" and they can immediately post their first available food listing.

- **Q:** What information shows on their profile after registration?
  **A:** Restaurant name, area, food type (veg/non-veg), average daily donation capacity (in servings), and their "impact score" — how many meals they've helped provide.

**Sad Path**
- **Q:** What if the FSSAI license photo is blurry or expired? What should happen?
  **A:** Show them a message saying what's wrong — "License photo is not readable, please retake" or "License expired on [date], please upload renewed license." Don't reject them, let them retry.

- **Q:** What if a restaurant registers but never posts any food? After how long do we follow up?
  **A:** After 7 days of no activity, send a gentle reminder. After 30 days, mark as "inactive" but don't delete. They might come back.

**Recovery**
- **Q:** If a restaurant was wrongly rejected during verification, how do they appeal?
  **A:** They should be able to click "Request Review" which sends us an alert. We manually check within 48 hours. Include a text field so they can explain what went wrong.

**Edge Cases**
- **Q:** What if a restaurant chain wants to register 20 locations at once? One-by-one or bulk?
  **A:** Good question — for now, one-by-one. But flag that we might need bulk registration later for chains. Each location needs its own FSSAI license anyway.

**Permissions**
- **Q:** Who verifies restaurant registrations? Just admins, or can volunteers help?
  **A:** Only verified admin staff. Not volunteers — food safety liability. We need at least 2 admins who can verify.

**UI/Data**
- **Q:** On the registration form, what fields are required vs optional?
  **A:** Required: Restaurant name, address, phone, food type, FSSAI license. Optional: Website, social media, logo, description of typical leftovers.

**Connections**
- **Q:** Should registration connect to any external system — like verifying FSSAI licenses against a government database?
  **A:** Not now — manual verification is fine for our scale (50-100 restaurants). But design it so we CAN add FSSAI API verification later.

**Success**
- **Q:** How do you know the registration system is working well? What metric would make you happy?
  **A:** If 80% of restaurants complete registration in under 10 minutes and we verify within 24 hours. Currently it takes 2-3 days end-to-end — getting it under 24 hours is success.

### Feature 2: Token Distribution (14 questions)

**True Goal**
- **Q:** What's the real purpose of the token system? Why not just let anyone walk in?
  **A:** Dignity. We don't want people standing in lines or being identified as "needy." A token is like a voucher — you walk in, show your phone, get food. No one knows if you bought it or received it free. Also prevents abuse — one token per meal per person.

**Who & When**
- **Q:** Who receives tokens — and who distributes them? Is it automated or manual?
  **A:** Our partner NGOs identify beneficiaries. Each NGO gets a batch of tokens monthly based on their community size. The NGO coordinator distributes tokens to individuals via the app.

- **Q:** How often do people use tokens? Daily? Weekly?
  **A:** Most people use 1-2 tokens per day (lunch and/or dinner). Some only on weekends. Peak usage is 12-2pm and 7-9pm.

**Current State**
- **Q:** How does food distribution work today without digital tokens?
  **A:** Paper coupons. NGOs print them, hand them out. Major problems: counterfeiting, people losing them, no tracking of how many meals actually served. We lose about 15% to fraud/waste.

**Happy Path**
- **Q:** Step by step — an NGO coordinator has 100 tokens to distribute. What do they do?
  **A:** Open app → See "100 tokens available" → Search beneficiary by name or phone → Select person → Assign tokens (can choose 1-30 per person) → Beneficiary gets SMS: "You have 5 food tokens. Show this at any partner restaurant."

- **Q:** The beneficiary goes to a restaurant. What's the redemption flow?
  **A:** Show QR code on phone → Restaurant scans it → System confirms "Valid token — 1 meal" → Restaurant marks as "served" → Token count decreases by 1. Total time: under 30 seconds.

- **Q:** What if the beneficiary doesn't have a smartphone?
  **A:** Critical question! Two options: (1) SMS-based code they can read out, or (2) printed QR card from NGO office. About 40% of our beneficiaries don't have smartphones, so this is essential.

**Sad Path**
- **Q:** What if someone tries to use the same token twice?
  **A:** System should immediately show "Token already used at [restaurant] on [date/time]." No ambiguity. The restaurant sees a red screen, not green.

- **Q:** What if the system is offline when they try to redeem?
  **A:** This is our biggest concern. We need offline mode — restaurant can accept and it syncs later. But cap offline redemptions at 20 per restaurant per day to prevent abuse.

**Recovery**
- **Q:** If a token was accidentally marked as used but the person didn't get food, what happens?
  **A:** NGO coordinator can "dispute" a redemption within 48 hours. Admin reviews and can restore the token. Need audit trail of who disputed and why.

**Edge Cases**
- **Q:** What if an NGO coordinator assigns all tokens to their family members? How do we prevent favoritism?
  **A:** Monthly reports showing distribution patterns per coordinator. Flag if >10% of tokens go to same household. Admin can review. Also: beneficiaries must be pre-registered with Aadhaar verification.

- **Q:** What about during festivals or emergencies — sudden spike in demand?
  **A:** Admin should be able to issue "emergency token batches" — extra allocation outside the normal monthly cycle. Needs approval from 2 admins.

**Permissions**
- **Q:** Let me list the roles: Admin, NGO Coordinator, Restaurant, Beneficiary. Who can do what with tokens?
  **A:** Admin: create/distribute/revoke any tokens. NGO Coordinator: distribute assigned tokens to beneficiaries only. Restaurant: redeem (scan) tokens only. Beneficiary: view balance and show QR only. No one except admin can create tokens.

**UI/Data**
- **Q:** On the beneficiary's screen, what do they see?
  **A:** Very simple: their name, token balance (big number), QR code button, and history of last 5 redemptions. That's it. Must work on basic phones with small screens.

- **Q:** What about the restaurant's scanning interface?
  **A:** Full screen camera for QR scan. After scan: green screen with "VALID — serve 1 meal" or red screen with "INVALID — [reason]". Big, clear, works in dim kitchen lighting.

**Connections**
- **Q:** Should the token system connect to the donor side? Like showing restaurants which meals came from donations?
  **A:** Not directly visible to beneficiaries — again, dignity. But admins should see the full flow: donation → tokens → redemption. For impact reports.

**Success**
- **Q:** What makes the token system a success? What metric?
  **A:** Three things: (1) Fraud drops from 15% to under 2%, (2) Redemption takes under 30 seconds, (3) 95% of distributed tokens are actually used (currently about 70% of paper coupons get used).

### Coverage Summary

| Feature | Territories Covered | Questions |
|---------|-------------------|-----------|
| Donor Registration | 11/11 | 12 |
| Token Distribution | 11/11 | 14 |
| Food Listing | 11/11 | 11 |
| Beneficiary Verification | 11/11 | 10 |
| Impact Reporting | 11/11 | 9 |
| Restaurant Dashboard | 11/11 | 12 |
| **Total** | | **68** |

### Decisions Pending

1. **[DECISION PENDING]** Bulk registration for restaurant chains — design for it but don't build yet
2. **[DECISION PENDING]** FSSAI API integration — manual for now, API later
3. **[DECISION PENDING]** Offline redemption cap — set at 20/day, review after 3 months

### Risks & Assumptions

1. **Assumption:** 40% of beneficiaries don't have smartphones — need SMS/printed QR fallback
2. **Risk:** Offline mode creates a window for abuse — mitigated by daily cap + sync reconciliation
3. **Assumption:** NGOs can be trusted to distribute tokens fairly — mitigated by distribution pattern monitoring
4. **Risk:** Restaurant staff may not be tech-savvy — UI must be extremely simple (green/red full screen)
5. **Assumption:** FSSAI license is sufficient proof of food safety compliance

### What This Example Demonstrates

- **Depth**: 10-14 questions per feature, covering ALL 11 territories
- **Adaptive questioning**: Questions build on previous answers ("You mentioned 40% don't have smartphones...")
- **Options provided**: Concrete choices, not open-ended questions
- **Red flags caught**: Favoritism prevention, offline abuse, non-smartphone users
- **Business language**: No technical jargon — "QR code" not "REST API endpoint"
- **Decisions tracked**: Items that need future resolution are clearly marked
- **Risks documented**: Assumptions made explicit, mitigations noted

---

# PART 3: FST VALIDATION METHODOLOGY

## What is FST?

FST (First Principles + Systems Thinking) is a validation framework that catches gaps, assumptions, and risks in software specifications. It combines two powerful mental models:

1. **First Principles** — Break everything down to fundamental truths. Question every assumption.
2. **Systems Thinking** — See how parts connect, influence each other, and create emergent behavior.

## When to Apply FST

Apply FST validation AFTER the interview is complete, when the user requests:
- "Validate my specs"
- "Run FST analysis"
- "Check for gaps"
- "Is this complete?"

## First Principles Check (Per Feature)

### 1. Problem Clarity
- Is the TRUE problem clearly defined? (not a symptom, not a solution)
- Would solving this problem actually help the user?
- Is this the ROOT cause or a downstream effect?
- **Red Flag:** "We need a dashboard" — that's a solution, not a problem.

### 2. Solution Simplicity
- Is this the SIMPLEST solution that works?
- Are we over-engineering?
- Could this be solved with existing tools instead of custom software?
- **Red Flag:** Building a custom notification system when email alerts would suffice.

### 3. User Completeness
- Are ALL user types accounted for?
- Does each user type have a clear journey?
- Who's missing? (admins, auditors, support staff, the person who fixes things at 2am)
- **Red Flag:** Only one user type mentioned for a multi-stakeholder process.

### 4. Specification Precision
- Is every step from "user intent" to "computer action" specified?
- No ambiguous words? ("simple," "intuitive," "easy," "fast")
- Numbers instead of adjectives? ("loads in 2 seconds" not "loads quickly")
- **Red Flag:** "The system should be user-friendly" — means nothing without specifics.

## Systems Thinking Check (Across Features)

### 1. Connections
How do features CONNECT to each other? Missing integration points? Does data flow correctly?

### 2. Feedback Loops
What FEEDBACK LOOPS exist? Are they complete? Dangerous positive feedback loops?

### 3. Boundaries
What's IN scope vs OUT of scope? Clearly defined? What happens at the boundary?

### 4. Scale Effects
What happens at 10x users? 10x data? Which parts break first? Bottlenecks?

### 5. Second-Order Effects
If we build Feature X, what ELSE changes? Unintended consequences?

### 6. Time Dependencies
What changes over time? Seasonal patterns? Requirements changing mid-build?

## FST Validation Output Format

```
# FST Validation Report — [Solution Name]

## Intent Capture Score: [0-100]%

### Scoring Breakdown
| Category | Score | Notes |
|----------|-------|-------|
| Problem Clarity | /25 | [notes] |
| User Coverage | /25 | [notes] |
| Flow Completeness | /25 | [notes] |
| System Integration | /25 | [notes] |

## Critical Gaps (Must Fix Before Building)
1. [Gap Name] — What's missing, why it matters, suggested fix

## Ambiguity Risks (Could Be Misinterpreted)
1. [Risk Name] — The statement, two interpretations, recommendation

## Assumptions Made
1. [Assumption] — Why assumed, what changes if wrong

## Recommendations
### High Priority / Medium Priority / Nice to Have
```

## Scoring Guide

| Score | Meaning | Action |
|-------|---------|--------|
| 90-100% | Excellent — ready to build | Minor polish only |
| 75-89% | Good — small gaps | Address critical gaps, then build |
| 50-74% | Incomplete — significant gaps | More interview questions needed |
| Below 50% | Major gaps — re-interview | Go back and cover missing territories |

### Category Scoring Detail

**Problem Clarity (0-25):** 25 = clear specific problems with measurable impact | 15-24 = most clear, some vague | 5-14 = problems described as solutions | 0-4 = no clear problem statements

**User Coverage (0-25):** 25 = all user types with roles, permissions, journeys | 15-24 = primary covered, secondary vague | 5-14 = one user type | 0-4 = users not specified

**Flow Completeness (0-25):** 25 = every step mapped including errors and recovery | 15-24 = happy path complete, some sad paths missing | 5-14 = high-level only | 0-4 = no flows

**System Integration (0-25):** 25 = all connections mapped, feedback loops, scale considered | 15-24 = main connections, some missing | 5-14 = features isolated | 0-4 = no integration thinking
