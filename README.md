# Intent Interview Platform

AI-Powered Requirements Gathering Platform

Transform fuzzy ideas into precise specifications through intelligent interviews.

## Overview

IntentCapture is an AI-powered interview platform that translates user intent to computer action. It:

1. **Identifies capabilities** from a brief description
2. **Asks adaptive questions** covering 11 territories per capability
3. **Generates a complete PRD** ready for development

## Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Open http://localhost:3000
```

## Demo

Visit `/p/papama` to try the demo interview for pApAmA (Food Token Platform).

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 15, React, Tailwind CSS |
| Components | shadcn/ui |
| State | Zustand |
| Backend | Next.js API Routes |
| Database | In-memory (MVP) / Supabase (Production) |
| AI | Claude Agent SDK (planned) |

## Project Structure

```
src/
├── app/
│   ├── page.tsx              # Landing page
│   ├── p/[slug]/page.tsx     # Interview page
│   └── api/                  # API routes
│       └── projects/[slug]/  # Project APIs
├── components/
│   └── interview/            # Interview UI components
├── lib/
│   ├── stores/               # Zustand stores
│   ├── mock-data.ts          # MVP data layer
│   └── supabase.ts           # Supabase client
└── types/
    └── database.ts           # TypeScript types
```

## Features

### MVP (Current)
- [x] Welcome screen with agency branding
- [x] Brief input and capability identification
- [x] Capability review and confirmation
- [x] Question card with multiple choice
- [x] Progress tracking
- [x] PRD generation
- [x] Session persistence (in-memory)

### Planned
- [ ] Supabase integration for real persistence
- [ ] Claude Agent SDK for adaptive questions
- [ ] Email notifications
- [ ] Agency dashboard
- [ ] Team collaboration
- [ ] Export options (PDF, Notion)

## API Routes

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/projects/[slug]` | GET | Get project details |
| `/api/projects/[slug]/session/brief` | POST | Submit brief |
| `/api/projects/[slug]/session/capabilities` | POST | Confirm capabilities |
| `/api/projects/[slug]/session/questions/answer` | POST | Submit answer |
| `/api/projects/[slug]/session/prd` | POST | Generate PRD |

## Environment Variables

Copy `.env.example` to `.env.local` and fill in:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ANTHROPIC_API_KEY=
```

## Documentation

- PRD: `/Users/omm/Vaults/JKKNKB/JICATE-Solutions/Products/Intent-Interview-Platform/PRD.md`
- Technical Architecture: `/Users/omm/Vaults/JKKNKB/JICATE-Solutions/Products/Intent-Interview-Platform/Technical-Architecture.md`

## License

JKKN Institutions / JICATE Solutions

---

*"Humans are Principals, AI are Agents"*
