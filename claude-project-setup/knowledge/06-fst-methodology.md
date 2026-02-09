# FST Methodology — First Principles + Systems Thinking

## What is FST?

FST (First Principles + Systems Thinking) is a validation framework that catches gaps, assumptions, and risks in software specifications. It combines two powerful mental models:

1. **First Principles** — Break everything down to fundamental truths. Question every assumption.
2. **Systems Thinking** — See how parts connect, influence each other, and create emergent behavior.

---

## When to Apply FST

Apply FST validation AFTER the interview is complete, when the user requests:
- "Validate my specs"
- "Run FST analysis"
- "Check for gaps"
- "Is this complete?"

---

## First Principles Check (Per Feature)

For each feature in the specs, verify:

### 1. Problem Clarity
- Is the TRUE problem clearly defined? (not a symptom, not a solution)
- Would solving this problem actually help the user?
- Is this the ROOT cause or a downstream effect?

**Red Flag:** "We need a dashboard" — that's a solution, not a problem. The problem might be "managers can't see daily performance at a glance."

### 2. Solution Simplicity
- Is this the SIMPLEST solution that works?
- Are we over-engineering? (features they didn't ask for)
- Could this be solved with existing tools instead of custom software?

**Red Flag:** Building a custom notification system when email alerts would suffice.

### 3. User Completeness
- Are ALL user types accounted for?
- Does each user type have a clear journey?
- Who's missing? (admins, auditors, support staff, the person who fixes things at 2am)

**Red Flag:** Only one user type mentioned for a multi-stakeholder process.

### 4. Specification Precision
- Is every step from "user intent" to "computer action" specified?
- No ambiguous words? ("simple," "intuitive," "easy," "fast")
- Numbers instead of adjectives? ("loads in 2 seconds" not "loads quickly")

**Red Flag:** "The system should be user-friendly" — means nothing without specifics.

---

## Systems Thinking Check (Across Features)

### 1. Connections
- How do features CONNECT to each other?
- Are there missing integration points?
- Does data flow correctly between features?

**Example:** Registration creates a user → Token distribution needs that user → Are they linked?

### 2. Feedback Loops
- What FEEDBACK LOOPS exist?
- Are they complete? (action → result → learning → better action)
- Are there dangerous positive feedback loops? (more X causes more X causes more X...)

**Example:** More donations → more tokens → more beneficiaries → more restaurants want to join → more donations. Is the system designed to handle this growth?

### 3. Boundaries
- What's IN scope vs OUT of scope?
- Are boundaries clearly defined?
- What happens at the boundary? (data coming in, going out)

**Example:** "We handle food safety" — do we verify it, or just trust the FSSAI license?

### 4. Scale Effects
- What happens at 10x users? 10x data? 10x transactions?
- Which parts break first?
- Are there bottlenecks?

**Example:** Manual verification works for 50 restaurants. What about 500? 5,000?

### 5. Second-Order Effects
- If we build Feature X, what ELSE changes?
- Unintended consequences?
- Who's affected that we didn't consider?

**Example:** If we add restaurant ratings, restaurants might refuse difficult beneficiaries to maintain high scores.

### 6. Time Dependencies
- What changes over time?
- Seasonal patterns?
- What if requirements change mid-build?

**Example:** Food donation patterns change during festivals, monsoon, exam season.

---

## FST Validation Output Format

```markdown
# FST Validation Report — [Solution Name]

## Intent Capture Score: [0-100]%

### Scoring Breakdown
| Category | Score | Notes |
|----------|-------|-------|
| Problem Clarity | /25 | [notes] |
| User Coverage | /25 | [notes] |
| Flow Completeness | /25 | [notes] |
| System Integration | /25 | [notes] |

---

## Critical Gaps (Must Fix Before Building)

1. **[Gap Name]**
   - What's missing: [description]
   - Why it matters: [impact if not addressed]
   - Suggested fix: [what to add to specs]

---

## Ambiguity Risks (Could Be Misinterpreted)

1. **[Risk Name]**
   - The ambiguous statement: "[quote from specs]"
   - Interpretation A: [one way to read it]
   - Interpretation B: [another way to read it]
   - Recommendation: [how to clarify]

---

## Assumptions Made

1. **[Assumption]** — [Why we assumed this, and what changes if wrong]

---

## Recommendations

### High Priority
1. [recommendation]

### Medium Priority
1. [recommendation]

### Nice to Have
1. [recommendation]
```

---

## Scoring Guide

| Score | Meaning | Action |
|-------|---------|--------|
| 90-100% | Excellent — ready to build | Minor polish only |
| 75-89% | Good — small gaps | Address critical gaps, then build |
| 50-74% | Incomplete — significant gaps | More interview questions needed |
| Below 50% | Major gaps — re-interview | Go back and cover missing territories |

### Category Scoring Detail

**Problem Clarity (0-25):**
- 25: Every feature has a clear, specific problem statement with measurable impact
- 15-24: Most features clear, some vague
- 5-14: Problems described as solutions
- 0-4: No clear problem statements

**User Coverage (0-25):**
- 25: All user types identified with roles, permissions, and journeys
- 15-24: Primary users covered, some secondary users vague
- 5-14: Only one user type considered
- 0-4: Users not specified

**Flow Completeness (0-25):**
- 25: Every step from trigger to completion mapped, including errors and recovery
- 15-24: Happy path complete, some sad paths missing
- 5-14: High-level flow only, missing details
- 0-4: No step-by-step flows

**System Integration (0-25):**
- 25: All connections mapped, feedback loops identified, scale considered
- 15-24: Main connections identified, some missing
- 5-14: Features treated as isolated
- 0-4: No integration thinking
