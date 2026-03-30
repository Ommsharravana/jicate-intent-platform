# Intent Interview Platform - Claude Instructions

## What This Project Is

AI-powered deep interview platform that captures 100% user intent through structured questioning across 11 territories, with iterative validation cycles.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 16.2, React, TypeScript |
| Backend | Next.js API Routes |
| Database | Supabase (PostgreSQL) |
| Styling | Tailwind CSS, shadcn/ui |
| AI | Anthropic Claude API |
| Deployment | Vercel |

## URLs

| Environment | URL |
|-------------|-----|
| Production | https://intent-interview-platform.vercel.app |
| Admin Panel | https://intent-interview-platform.vercel.app/admin |

## Test Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | director@jkkn.ac.in | testing123 |

## Project-Specific Rules

1. Interview questions use 11 territories (true_goal, who_when, happy_path, etc.)
2. All cycles (initial + follow-up) use multiple choice format with options
3. Multi-select supported when `allowMultiSelect: true`
4. Validation runs FST (First Principles + Systems Thinking) analysis

## File Structure

```
src/
├── app/                    # Next.js App Router
│   ├── admin/              # Admin dashboard
│   ├── api/                # API routes
│   │   ├── admin/          # Admin-only endpoints
│   │   └── client/         # Client-facing endpoints
│   └── s/[slug]/           # Client interview pages
├── components/
│   └── interview/          # Interview UI components
├── lib/
│   ├── interview-agent.ts  # Claude interview logic
│   └── db.ts               # Database helpers
└── types/
    └── database.ts         # TypeScript types
```

## Common Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run lint` | Run linter |

## Key Flows

1. **Initial Interview (Cycle 1)**: Client answers 60-100+ questions across 11 territories
2. **Validation**: Admin runs FST analysis, generates follow-up questions for gaps
3. **Follow-up Cycles**: Client answers multiple choice questions until 100% score
4. **Deep Dive**: Optional deeper clarification on specific gaps
