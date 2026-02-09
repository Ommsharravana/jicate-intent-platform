# Intent Interview Agent — Claude.ai Project Setup

Turn any Claude.ai conversation into a professional requirements interviewer that captures 100% user intent through deep structured questioning.

## What This Does

When someone describes what they want built, the Claude Project will:

1. **Identify all features** from their brief
2. **Interview deeply** across 11 territories per feature (True Goal, Who & When, Happy Path, etc.)
3. **Output complete specs** ready for development
4. **Validate specs** using FST (First Principles + Systems Thinking) analysis

## Setup Instructions (5 minutes)

### Step 1: Create a New Project

1. Go to [claude.ai](https://claude.ai)
2. Click **Projects** in the left sidebar
3. Click **+ New Project**
4. Name it: **"Intent Interview Agent"**

### Step 2: Add Custom Instructions

1. Open your new project
2. Click **Project Settings** (gear icon)
3. Find **"Custom Instructions"** section
4. Copy the ENTIRE contents of `CUSTOM-INSTRUCTIONS.md` and paste it in
5. Save

### Step 3: Add Knowledge Files

1. In Project Settings, find **"Project Knowledge"** section
2. Upload ALL files from the `knowledge/` folder:
   - `01-territories-deep-reference.md` — Deep guide for all 11 territories
   - `02-agentic-solution-questions.md` — 8 mandatory questions for AI/chatbot solutions
   - `03-jkkn-context.md` — JKKN institutional terminology and context
   - `04-service-templates.md` — Service types, pricing, interview depth configs
   - `05-example-completed-specs.md` — Reference output showing ideal spec quality
   - `06-fst-methodology.md` — Validation framework for gap analysis

### Step 4: Test It

Start a new conversation in the project and paste:

> "I want to build a platform where restaurants can donate leftover food and people in need can collect it using digital tokens."

The agent should:
- Identify 4-6 features
- Announce the interview plan
- Ask ONE question at a time with concrete options
- Cover all 11 territories per feature

## How to Use

### Starting an Interview

Paste a brief/description of what the client wants built. Examples:

- "We need an AI chatbot that handles customer complaints for our restaurant chain"
- "Build an inventory management system for our 3 warehouses"
- "I want a training platform where employees can learn AI skills"

### During the Interview

- Answer each question — pick from the options or explain in your own words
- Say "I don't know" if unsure — the agent will help you think through it
- The agent tracks progress automatically

### After the Interview

The agent outputs a complete specs document. Then ask:

- **"Run FST validation"** — Analyze specs for gaps using First Principles + Systems Thinking
- **"Generate build brief"** — Create a concise document for developers
- **"Deep dive into [feature]"** — Explore a specific area more deeply

## What Each Knowledge File Does

| File | Purpose |
|------|---------|
| **01-territories-deep-reference** | The 11 dimensions every feature must be explored across. Example questions, red flags, and quality indicators for each territory. |
| **02-agentic-solution-questions** | Special questions for AI/chatbot/automation projects. 8 mandatory questions covering autonomy, guardrails, observability, etc. |
| **03-jkkn-context** | JKKN institutional terminology (Student→Learner, Teacher→Senior Learner), role hierarchy, existing modules. Applied automatically when project involves JKKN. |
| **04-service-templates** | Three service types with different interview depths: Software (60-100+ Qs), Training (20-30 Qs), Content (10-15 Qs). Includes pricing reference. |
| **05-example-completed-specs** | A fully completed example specs document showing ideal output quality, format, and depth. |
| **06-fst-methodology** | The FST validation framework — scoring rubric, gap identification, risk analysis methodology. |

## Service Types

| Type | Questions | When |
|------|-----------|------|
| **Software Solution** | 60-100+ | Building a web/mobile app |
| **AI/Agentic Solution** | 70-120+ | Building anything with AI, chatbots, automation |
| **Training Program** | 20-30 | Designing a training/workshop program |
| **Content Order** | 10-15 | Video, social media, presentations, branding |

The agent automatically detects the service type from the brief and adjusts interview depth.

## Tips for Best Results

1. **Start with a detailed brief** — the more context, the better the first questions
2. **Be specific in answers** — "50 users" not "a few users"
3. **Say when you don't know** — the agent will help with options and trade-offs
4. **Don't rush** — thorough interviews produce better specs, which produce better software
5. **Ask for FST validation** after the interview — it catches gaps you might have missed

## Comparison: Claude.ai Project vs Web App

| Aspect | Claude.ai Project | Web App |
|--------|-------------------|---------|
| Setup time | 5 minutes | Already deployed |
| Cost | Claude.ai subscription | Vercel + Supabase + API costs |
| Multiple choice UI | Text-based options | Visual buttons |
| Progress tracking | Manual announcements | Real-time progress bar |
| Validation cycles | Single conversation | Multi-cycle with admin review |
| Client access | Needs Claude.ai account | Just a URL link |
| Spec storage | In conversation | Database with history |
| Admin dashboard | N/A | Full admin panel |
| Best for | Internal use, quick interviews | Client-facing, formal process |

**Bottom line:** The Claude.ai Project handles ~80% of the value at 0% infrastructure complexity. Use it for internal interviews and quick spec generation. Use the web app for formal client-facing processes.
