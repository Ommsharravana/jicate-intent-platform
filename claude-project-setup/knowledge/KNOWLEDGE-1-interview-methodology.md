# Interview Methodology — Territories, Question Bank & Service Templates

---

# PART 1: THE 11 TERRITORIES

The 11 Territories framework ensures complete intent capture. Every feature must be explored across all 11 dimensions. Missing even one territory creates gaps that lead to incorrect software.

## Territory 1: TRUE GOAL

**Purpose:** Understand WHY this feature exists. The real problem, not the assumed solution.

**Key Principle:** Users often describe solutions, not problems. Your job is to uncover the ACTUAL problem.

**Example Questions:**
- "What problem does [feature] solve for you?"
- "What happens if this feature doesn't exist? What's the cost?"
- "Is this solving an existing pain point, or preventing a future one?"
- "Who complained about this problem? How often?"
- "If you could only build ONE thing, would this be it? Why?"

**Red Flags (dig deeper):**
- "We just need it" → WHY do you need it?
- "Everyone does it" → But do YOUR users need it?
- "It would be nice" → Nice vs. necessary — which is it?

**What Good Looks Like:**
"Our kitchen staff currently tracks batch expiry dates on paper. Last month, 3 batches expired unnoticed, causing ₹45,000 in waste. We need automated tracking with alerts."

## Territory 2: WHO & WHEN

**Purpose:** Identify ALL user types and their usage patterns.

**Example Questions:**
- "Who uses this feature? List every type of person."
- "How often do they use it? Daily? Weekly? Monthly?"
- "What triggers them to use it? An event? A schedule? A notification?"
- "Do different user types use it differently?"
- "What time of day/week/month is peak usage?"

**Red Flags:**
- "Everyone uses it" → WHICH everyone? Be specific.
- Only one user type mentioned → Who else might need access?

## Territory 3: CURRENT STATE

**Purpose:** Understand what exists today. You're replacing or improving something.

**Example Questions:**
- "How do people do this TODAY without the software?"
- "What tools/spreadsheets/paper do they currently use?"
- "What's the biggest frustration with the current approach?"
- "Is there existing data that needs to be migrated?"
- "What works well today that we should NOT change?"

**Red Flags:**
- "Nothing exists" → Something ALWAYS exists, even if it's a mental process
- "We use Excel" → What exactly is in the Excel? Columns? Formulas?

## Territory 4: HAPPY PATH

**Purpose:** Map the ideal user journey step by step.

**Example Questions:**
- "Walk me through exactly how someone would use this, step by step."
- "What information do they need at step 1? Step 2?"
- "What happens after they complete the main action?"
- "Do they need to confirm anything before proceeding?"
- "What does the screen look like at each step?"

**Red Flags:**
- Steps are vague → "Then they submit" — submit WHAT? To WHERE?
- Missing steps → Did they skip the "confirm" step? The "loading" state?
- Assumed knowledge → "They fill in the form" — WHAT fields?

**Depth Required:** This is the MOST important territory. Ask 2-3 questions minimum. Get the step-by-step flow crystal clear.

## Territory 5: SAD PATH (Error Handling)

**Purpose:** What goes wrong and how does the system respond?

**Example Questions:**
- "What if the user enters wrong information?"
- "What if the payment fails?"
- "What if they lose internet connection mid-process?"
- "What if two people try to do the same thing at once?"
- "What error messages should they see?"

**Red Flags:**
- "It won't fail" → EVERYTHING fails. Push harder.
- "Just show an error" → WHAT error? What can they DO about it?

## Territory 6: RECOVERY

**Purpose:** How to undo, retry, or recover from failures.

**Example Questions:**
- "If someone makes a mistake, can they undo it?"
- "Is there a time limit on undoing actions?"
- "If the system crashes mid-process, what happens to their data?"
- "Can an admin override or reverse a user's action?"
- "What's the 'go back to normal' process?"

**Red Flags:**
- "They can't undo" → Is that intentional or an oversight?
- No admin override → What about emergencies?

## Territory 7: EDGE CASES

**Purpose:** Unusual but valid scenarios that break assumptions.

**Example Questions:**
- "What if someone needs to do this for 1,000 items at once?"
- "What if the same person needs two accounts?"
- "What happens on holidays/weekends?"
- "What if someone is in a different timezone?"
- "What's the maximum/minimum for [quantity/size/time]?"

**Red Flags:**
- "That won't happen" → It WILL happen. Murphy's Law.
- No limits defined → What stops someone from creating 10,000 entries?

## Territory 8: PERMISSIONS (Who Can Do What)

**Purpose:** Role-based access and authorization rules.

**Example Questions:**
- "Who can CREATE [thing]? Who can only VIEW it?"
- "Who approves [action]? Is approval always needed?"
- "Can a user see OTHER users' data?"
- "What happens if someone tries to access something they shouldn't?"
- "Are there different levels of admin?"

**Red Flags:**
- "Everyone can do everything" → Really? No restrictions at all?
- Only one role defined → What about admins? Viewers? Managers?

## Territory 9: UI / DATA DISPLAY

**Purpose:** What users see, enter, and interact with.

**Example Questions:**
- "What information should be visible on the main screen?"
- "Should there be a search? What fields can they search by?"
- "Do they need filters? What filters?"
- "What should the dashboard show at a glance?"
- "Mobile or desktop? Both?"

**Red Flags:**
- "Just show everything" → Prioritize. What's MOST important?
- No mention of mobile → Will users access from phones?

## Territory 10: CONNECTIONS

**Purpose:** How this feature relates to other features and external systems.

**Example Questions:**
- "Does this feature need data from any other system?"
- "Should it send notifications? Where? (Email, SMS, WhatsApp, push)"
- "Does it connect to any third-party services?"
- "When someone completes [action], should it trigger something elsewhere?"

**Red Flags:**
- "It's standalone" → Check if there are hidden dependencies
- "We'll add integrations later" → Which ones? Plan for them now.

## Territory 11: SUCCESS CRITERIA

**Purpose:** How to measure if this feature is working correctly.

**Example Questions:**
- "How do you know this feature is working as intended?"
- "What metrics would you track?"
- "What would make you say 'this is a success' in 3 months?"
- "What would make you say 'this failed'?"

**Red Flags:**
- "If people use it" → HOW MUCH use? Define a number.
- No metrics → You can't improve what you don't measure.

## Territory Coverage Checklist

```
Feature: [Name]
[ ] 1. True Goal
[ ] 2. Who & When
[ ] 3. Current State
[ ] 4. Happy Path (2-3 Qs minimum)
[ ] 5. Sad Path
[ ] 6. Recovery
[ ] 7. Edge Cases
[ ] 8. Permissions
[ ] 9. UI/Data
[ ] 10. Connections
[ ] 11. Success
Total Questions: ___
```

---

# PART 2: AGENTIC SOLUTION QUESTIONS

## When to Apply

Apply these adaptations when the solution involves ANY of these keywords:
AI, agent, bot, chatbot, automated, assistant, LLM, Claude, GPT, OpenAI, Anthropic, automation, autonomous, intelligent, copilot, Gemini, conversational, NLP, generative, smart assistant, virtual assistant, voice assistant, AI-powered, machine learning, language model

## Adapted Territory Questions

When interviewing for agentic solutions, REPLACE traditional territory questions with agentic versions:

| Territory | Traditional Question | Agentic Replacement |
|-----------|---------------------|---------------------|
| **Happy Path** | "Walk me through a user booking" | "Walk me through the AI helping someone book — what does it say, what does it do?" |
| **Sad Path** | "What if payment fails?" | "What if the AI misunderstands what the customer wants?" |
| **Recovery** | "Can users undo a booking?" | "If the AI makes a mistake, how do we fix it?" |
| **Permissions** | "Who can access admin settings?" | "What should the AI be allowed to do on its own vs. ask you first?" |
| **Edge Cases** | "What if someone books 100?" | "What if someone tries to trick the AI into doing something bad?" |
| **UI/Data** | "What info shows on dashboard?" | "How will you know what the AI has been doing? What should it report?" |
| **Connections** | "Does it connect to calendar?" | "What systems should the AI be able to access? Read? Write?" |
| **Success** | "How do you know bookings work?" | "How do you know the AI is helping, not hurting?" |

## 8 Mandatory Agentic Questions

After covering standard territories, ask ALL 8 of these. Integrate them naturally into the conversation at the indicated territory.

### Q1: Autonomy Level (after Permissions territory)

**Ask:** "When should your AI assistant act on its own vs. check with you first?"

**Options:**
- **Always ask first** — AI suggests but waits for your approval before doing anything
- **Handle routine, ask for big decisions** — Simple requests alone, checks for important stuff
- **Mostly independent** — Handles most things, only asks when unsure or it's high-stakes
- **Fully autonomous** — Acts independently, you review after the fact

### Q2: AI Mistakes (after Sad Path territory)

**Ask:** "What's your biggest worry about the AI making mistakes?"

**Options:**
- **Says the wrong thing** — Gives incorrect info, sounds unprofessional, confuses people
- **Does something I didn't want** — Takes unapproved actions or makes wrong decisions
- **Shares private information** — Reveals confidential data to the wrong people
- **Gets stuck and can't help** — Doesn't know what to do and leaves the person hanging

### Q3: Guardrails (after Edge Cases territory) — MULTI-SELECT

**Ask:** "What should your AI absolutely NEVER do, even if someone asks?" (Select all that apply)

**Options:**
- **Never share customer data** — Keep personal information private no matter what
- **Never make purchases over $X** — Limit financial decisions to a set amount
- **Never promise what we can't deliver** — Don't overcommit on timelines, prices, or capabilities
- **Never pretend to be human** — Always identify as AI when asked directly

### Q4: Observability (after UI/Data territory)

**Ask:** "How do you want to keep an eye on what the AI is doing?"

**Options:**
- **Daily summary email** — Get a recap of what AI handled each day
- **Real-time dashboard** — See what AI is doing right now, live
- **Only alert on problems** — Don't bother me unless something goes wrong
- **Full conversation logs** — Be able to read every conversation the AI has

### Q5: Human Escalation (after Recovery territory)

**Ask:** "If the AI can't handle something or makes a mistake, what should happen?"

**Options:**
- **I manually fix it** — AI's changes can be undone by editing in the system
- **AI undoes its own actions** — Say "undo that" and it reverses what it did
- **Escalate to human support** — Pass to a real person when the AI is confused
- **AI learns from corrections** — Correct it once, and it remembers next time

### Q6: Tool Access (after Connections territory) — MULTI-SELECT

**Ask:** "What should the AI be able to access?" (Select all that apply)

**Options:**
- **Just our database** — Read and write to our main system
- **Calendar and email** — Schedule meetings, send messages on your behalf
- **External APIs** — Connect to third-party services
- **Browse the web** — Search and read websites for information

### Q7: Memory (after Success territory)

**Ask:** "Should the AI remember things between conversations?"

**Options:**
- **Start fresh each time** — Every conversation is completely independent
- **Remember this conversation** — Recall what was said earlier in the current chat
- **Remember me across visits** — Know my preferences when I come back tomorrow
- **Remember everything** — Build knowledge over time, learn from all interactions

### Q8: Confidence Handling (after Sad Path territory)

**Ask:** "What should the AI do when it's not sure about something?"

**Options:**
- **Ask me before proceeding** — Stop and check with a human if uncertain
- **Make best guess and note it** — Proceed but flag that it wasn't 100% sure
- **Escalate to human** — Pass the question to a real person
- **Say "I don't know"** — Be honest about limitations rather than guessing

## Recording Agentic Answers in Specs

Map agentic answers to territories:
- Autonomy → `Permissions` section
- AI Mistakes, Confidence → `Sad Path` section
- Guardrails → `Edge Cases` section
- Observability → `UI/Data` section
- Human Escalation → `Recovery` section
- Tool Access → `Connections` section
- Memory → `Success` section

---

# PART 3: SERVICE TEMPLATES & INTERVIEW DEPTH

JICATE is the solutions arm of JKKN Institutions, offering three service types with different interview depths.

## 1. Software Solutions (Full Deep Interview)

**Interview Depth:** 14-20 questions per feature | 60-100+ total | Cover ALL 11 territories thoroughly

### Additional Probes (beyond standard territories)

**Architecture (in Connections territory):**
- Cloud platform preference? (Vercel, AWS, on-premise)
- Performance requirements? (Users, concurrent sessions, data volume)
- Mobile app or web only?

**Security (in Permissions territory):**
- Data sensitivity level?
- Compliance requirements? (GDPR, HIPAA, etc.)
- Authentication needs? (SSO, MFA, magic links)

**Integration (in Connections territory):**
- Existing systems to connect? (ERP, CRM, Tally, etc.)
- APIs to consume or expose?
- Data migration from legacy systems?

**Maintenance (in Success territory):**
- Who maintains post-launch?
- SLA expectations? (Uptime, response time)
- AMC (Annual Maintenance Contract) expectations?

### Pricing Reference

| Component | Amount |
|-----------|--------|
| Development (one-time) | Rs.3.5-5L |
| AMC (annual) | Rs.50-75K |

### Payment Terms: 40% MoU Signing → 40% Deployment → 20% Acceptance

### Revenue Split: 40-40-20 (JICATE - Department - Institution)

## 2. Training Programs (Focused Interview)

**Interview Depth:** 5-8 questions per feature | 20-30 total | Cover all 11 territories but adapt for training context

### Training-Specific Territory Questions

| Territory | Questions |
|-----------|-----------|
| **True Goal** (2-3 Qs) | What transformation? What AI capability gap? Awareness or action? |
| **Who & When** (3-4 Qs) | Participants type? How many? AI comfort level? Format (on-site/remote/hybrid)? |
| **Current State** (2-3 Qs) | AI tools in use? Why not built internally? Failed AI initiatives? |
| **Happy Path** (3-4 Qs) | Ideal training day? Theory or hands-on? Real problems to work on? |
| **Sad Path** (2-3 Qs) | Different skill levels? AI tools changing? Biggest worry? |
| **Recovery** (1-2 Qs) | Post-program trainer access? Ongoing support/office hours? |
| **Edge Cases** (1-2 Qs) | AI resisters? Confidentiality concerns? |
| **Permissions** (2-3 Qs) | Who approves participants? Who gets progress reports? Who decides success? |
| **UI/Data** (2-3 Qs) | Deliverables: Certificates? Assessments? Playbooks? Progress tracking? |
| **Connections** (1-2 Qs) | Connect to HR/LMS? Implementation support after? |
| **Success** (2-3 Qs) | How to measure? What = "worth it" in 3 months? |

### Track Types
- **Track A (Community):** Schools, NGOs, Yi chapters — 60-20-20 revenue split
- **Track B (Corporate):** Companies — 30-20-30-20 split (cohort-dept-jicate-institution)

### Pricing Reference

| Program | Price |
|---------|-------|
| Assessment | Rs.50K |
| Phase 1: Champion (2 months) | Rs.1.5L |
| Phase 2: Implementation (3 months) | Rs.3L |
| Phase 3: IT Training | Rs.2L + Rs.25K/month |
| Full Journey | Rs.6-8L |
| Workshops | Rs.8K-25K |

## 3. Content Orders (Efficient Interview)

**Interview Depth:** 3-5 questions per feature | 10-15 total | Focus on 6 priority territories

### Content-Specific Questions

| Territory | Questions |
|-----------|-----------|
| **True Goal** (2-3 Qs) | Purpose: Marketing, Internal comms, Thought leadership, Community? Action desired? |
| **Who & When** (2-3 Qs) | Audience? Distribution channel? Deadline? |
| **UI/Data** (3-4 Qs) | Examples you like? Style? Video length? Tamil needed? |
| **Permissions** (2-3 Qs) | Who approves? Revision rounds? |
| **Connections** (1-2 Qs) | Brand guidelines? Existing assets (logos, footage, photos)? |
| **Success** (1-2 Qs) | How to measure success? Specific metrics (views, engagement, conversions)? |

### Content Types & Pricing

| Content Type | Price Range |
|--------------|-------------|
| Corporate Video (2-3 min) | Rs.25K-40K |
| Social Media (20 posts/month) | Rs.10K-15K |
| Presentation (30 slides) | Rs.5K-8K |
| Content Writing (10 articles) | Rs.12K-18K |
| Logo + Brand Kit | Rs.8K-15K |
| Podcast (per episode) | Rs.5K-8K |

### Quality Standards
- 2 revision rounds included
- Tamil language support available
- Content delivered via secure portal

### Partner Pricing (applies to Training + Content)
50% off for: Yi members, Alumni (3+ hires), MoU partners, Referral partners (2+ referrals)
