# JKKN Intent Interview Agent — Claude.ai Project Setup

Interview agent specifically for **JKKN Institutions** and **JICATE** projects. Includes institutional terminology, role hierarchy, existing module context, and service pricing.

## Setup Instructions (5 minutes)

### Step 1: Create a New Project

1. Go to [claude.ai](https://claude.ai)
2. Click **Projects** in the left sidebar
3. Click **+ New Project**
4. Name it: **"JKKN Intent Interview Agent"**

### Step 2: Add Custom Instructions

1. Open your new project
2. Click **Project Settings** (gear icon)
3. Find **"Custom Instructions"** section
4. Copy the ENTIRE contents of `CUSTOM-INSTRUCTIONS.md` and paste it in
5. Save

### Step 3: Add Knowledge Files

1. In Project Settings, find **"Project Knowledge"** section
2. Upload ALL 3 knowledge files:

   **From this folder (`claude-project-setup-jkkn/`):**
   - `KNOWLEDGE-JKKN.md` — JKKN terminology, role hierarchy, existing modules, service templates, pricing

   **From the generic folder (`../claude-project-setup/knowledge/`):**
   - `KNOWLEDGE-1-interview-methodology.md` — 11 territories, agentic questions
   - `KNOWLEDGE-2-context-examples-validation.md` — Example specs, FST methodology

### Step 4: Test It

Start a new conversation in the project and paste:

> "We want to build a new Learning Pathway module for MyJKKN that lets Senior Learners create and manage course pathways, and Learners can track their progress."

The agent should:
- Use JKKN terminology (Learner, Senior Learner, etc.)
- Ask about all 6 JKKN roles
- Check integration with existing MyJKKN modules
- Output specs with Role Access Matrix and Module Integration Map

## What's Different from the Generic Version

| Aspect | Generic | JKKN |
|--------|---------|------|
| Terminology | Standard (student, teacher) | JKKN (Learner, Senior Learner) |
| Roles | Generic (admin, user) | 6 JKKN roles (MD → Learner) |
| Integration | Generic external systems | Specific MyJKKN modules |
| Specs output | Standard format | + Role Access Matrix, Module Integration Map, 5-Layer Checklist |
| Pricing | No pricing | JICATE service pricing included |
| Project types | Generic | Module / Standalone / Child App |
