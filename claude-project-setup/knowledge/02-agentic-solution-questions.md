# Agentic Solution Questions — AI/Chatbot/Automation Adaptations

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

## How to Integrate

1. Ask all 8 agentic questions during the interview
2. Weave them into the relevant territory (as indicated above)
3. You may slightly rephrase for conversational flow, but keep all 4 options
4. Use multi-select for Q3 (Guardrails) and Q6 (Tool Access)
5. If the user seems confused, explain WHY the question matters for AI solutions

## Recording in Specs

Map agentic answers to territories:
- Autonomy → `Permissions` section
- AI Mistakes, Confidence → `Sad Path` section
- Guardrails → `Edge Cases` section
- Observability → `UI/Data` section
- Human Escalation → `Recovery` section
- Tool Access → `Connections` section
- Memory → `Success` section
