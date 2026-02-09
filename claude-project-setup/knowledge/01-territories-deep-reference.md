# The 11 Territories — Deep Reference Guide

## Overview

The 11 Territories framework ensures complete intent capture. Every feature must be explored across all 11 dimensions. Missing even one territory creates gaps that lead to incorrect software.

---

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

---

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

---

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

---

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

---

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

---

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

---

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

---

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

---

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

---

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

---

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

---

## Territory Coverage Checklist

Use this to track progress for each feature:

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
