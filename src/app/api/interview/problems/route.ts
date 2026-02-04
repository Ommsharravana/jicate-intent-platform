// API to generate AI-adaptive problems based on user context
import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic();

interface TrainingContext {
  type: 'training';
  participant_count: string;
  format: string;
  ai_readiness: string;
}

interface ContentContext {
  type: 'content';
  content_type: string;
  quantity: string;
  timeline: string;
}

type UserContext = TrainingContext | ContentContext;

// Generate training problems based on context
async function generateTrainingProblems(context: TrainingContext): Promise<{ id: string; label: string; desc: string }[]> {
  const readinessDescriptions: Record<string, string> = {
    'never_used': 'completely new to AI, have never used tools like ChatGPT',
    'basic': 'have used ChatGPT a few times casually',
    'familiar': 'regularly use AI tools in their work',
    'advanced': 'building or integrating AI systems, very technical',
  };

  const formatDescriptions: Record<string, string> = {
    'in_person': 'in-person, face-to-face training sessions',
    'online_live': 'live online/virtual training sessions',
    'self_paced': 'self-paced learning modules',
    'hybrid': 'a mix of in-person and online formats',
  };

  const sizeDescriptions: Record<string, string> = {
    '1_10': '1-10 people (small group or individuals)',
    '10_50': '10-50 people (team or department)',
    '50_200': '50-200 people (large group or multiple teams)',
    '200_plus': '200+ people (organization-wide)',
  };

  // Values are validated before this function is called, so we can safely use the maps
  const prompt = `You are helping design an AI training program. Based on the following context about the learners, generate 8-10 SPECIFIC problems or challenges they likely face that AI training could help solve.

LEARNER CONTEXT:
- Team size: ${sizeDescriptions[context.participant_count]}
- Preferred format: ${formatDescriptions[context.format]}
- AI readiness: ${readinessDescriptions[context.ai_readiness]}

IMPORTANT GUIDELINES:
1. Tailor problems to their AI readiness level:
   - "never_used": Focus on basic awareness, fear of AI, simple use cases
   - "basic": Focus on practical applications, prompt writing, common mistakes
   - "familiar": Focus on advanced techniques, workflow integration, efficiency
   - "advanced": Focus on technical challenges, architecture, fine-tuning, agents

2. Consider their team size for scalability concerns
3. Make problems SPECIFIC and relatable, not generic
4. Include at least one problem about concerns/fears appropriate to their level

Return a JSON array of objects with this exact format:
[
  {"id": "unique_id", "label": "Short problem title (5-7 words)", "desc": "One sentence description"},
  ...
]

Return ONLY the JSON array, no other text.`;

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 1024,
    messages: [{ role: 'user', content: prompt }],
  });

  // Check response has content
  if (!response.content || response.content.length === 0) {
    console.error('Empty response from Claude');
    return getStaticTrainingProblems(context.ai_readiness);
  }

  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type');
  }

  try {
    const problems = JSON.parse(content.text);

    // Validate response structure
    if (!Array.isArray(problems)) {
      throw new Error('Response is not an array');
    }

    // Validate each problem has required fields and filter out malformed entries
    // Also filter out any AI-generated items with reserved 'other' ID to prevent collision
    const validProblems = problems.filter((p: unknown) =>
      p && typeof p === 'object' &&
      typeof (p as Record<string, unknown>).id === 'string' &&
      (p as Record<string, unknown>).id !== 'other' && // Reserved ID
      typeof (p as Record<string, unknown>).label === 'string' &&
      typeof (p as Record<string, unknown>).desc === 'string'
    ) as { id: string; label: string; desc: string }[];

    // If too few valid problems, fall back to static
    if (validProblems.length < 3) {
      console.error('Too few valid problems in AI response, falling back to static');
      return getStaticTrainingProblems(context.ai_readiness);
    }

    // Always add "Something else" option
    validProblems.push({ id: 'other', label: 'Something else', desc: 'Tell us in the brief' });
    return validProblems;
  } catch (parseError) {
    console.error('Failed to parse AI response:', parseError);
    // Return fallback static problems
    return getStaticTrainingProblems(context.ai_readiness);
  }
}

// Generate content capabilities based on context
async function generateContentCapabilities(context: ContentContext): Promise<{ id: string; label: string; desc: string }[]> {
  const typeDescriptions: Record<string, string> = {
    'educational': 'educational content (courses, tutorials, guides)',
    'marketing': 'marketing content (ads, social media, campaigns)',
    'technical': 'technical content (documentation, specs, manuals)',
    'creative': 'creative content (videos, graphics, branding)',
  };

  const quantityDescriptions: Record<string, string> = {
    'single': 'a single piece of content',
    'campaign': 'a campaign or series of related pieces',
    'ongoing': 'ongoing/regular content production',
  };

  const timelineDescriptions: Record<string, string> = {
    'asap': 'needed as soon as possible',
    'within_month': 'needed within a month',
    'flexible': 'flexible timeline, quality over speed',
  };

  // Values are validated before this function is called, so we can safely use the maps
  const prompt = `You are helping understand content creation needs. Based on the following context, generate 8-10 SPECIFIC types of content or deliverables they might need.

CONTENT CONTEXT:
- Primary content type: ${typeDescriptions[context.content_type]}
- Volume needed: ${quantityDescriptions[context.quantity]}
- Timeline: ${timelineDescriptions[context.timeline]}

IMPORTANT GUIDELINES:
1. Tailor suggestions to their content type:
   - "educational": courses, tutorials, quizzes, certificates, learning paths
   - "marketing": social posts, ads, landing pages, email sequences, testimonials
   - "technical": API docs, user guides, release notes, troubleshooting guides
   - "creative": video scripts, storyboards, brand assets, animations

2. Consider their volume - if "ongoing", suggest content systems/templates
3. Consider their timeline - if "asap", focus on quick-win content types
4. Be specific about formats and platforms where relevant

Return a JSON array of objects with this exact format:
[
  {"id": "unique_id", "label": "Short content type (5-7 words)", "desc": "One sentence description"},
  ...
]

Return ONLY the JSON array, no other text.`;

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 1024,
    messages: [{ role: 'user', content: prompt }],
  });

  // Check response has content
  if (!response.content || response.content.length === 0) {
    console.error('Empty response from Claude');
    return getStaticContentCapabilities(context.content_type);
  }

  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type');
  }

  try {
    const capabilities = JSON.parse(content.text);

    // Validate response structure
    if (!Array.isArray(capabilities)) {
      throw new Error('Response is not an array');
    }

    // Validate each capability has required fields and filter out malformed entries
    // Also filter out any AI-generated items with reserved 'other' ID to prevent collision
    const validCapabilities = capabilities.filter((c: unknown) =>
      c && typeof c === 'object' &&
      typeof (c as Record<string, unknown>).id === 'string' &&
      (c as Record<string, unknown>).id !== 'other' && // Reserved ID
      typeof (c as Record<string, unknown>).label === 'string' &&
      typeof (c as Record<string, unknown>).desc === 'string'
    ) as { id: string; label: string; desc: string }[];

    // If too few valid capabilities, fall back to static
    if (validCapabilities.length < 3) {
      console.error('Too few valid capabilities in AI response, falling back to static');
      return getStaticContentCapabilities(context.content_type);
    }

    // Always add "Something else" option
    validCapabilities.push({ id: 'other', label: 'Something else', desc: 'Tell us in the brief' });
    return validCapabilities;
  } catch (parseError) {
    console.error('Failed to parse AI response:', parseError);
    // Return fallback static capabilities
    return getStaticContentCapabilities(context.content_type);
  }
}

// Fallback static problems for training (used if AI fails)
function getStaticTrainingProblems(aiReadiness: string): { id: string; label: string; desc: string }[] {
  const baseProblems = [
    { id: 'writing', label: 'Writing takes too long', desc: 'Emails, reports, documentation, proposals' },
    { id: 'data_analysis', label: 'Data analysis is slow', desc: 'Spreadsheets, reports, insights from data' },
    { id: 'repetitive_tasks', label: 'Repetitive tasks waste time', desc: 'Copy-paste, formatting, routine work' },
    { id: 'customer_responses', label: 'Customer responses are slow', desc: 'Support tickets, inquiries, FAQs' },
  ];

  if (aiReadiness === 'never_used' || aiReadiness === 'basic') {
    baseProblems.push(
      { id: 'ai_fear', label: 'Staff are worried about AI', desc: 'Job security concerns, resistance to change' },
      { id: 'dont_know_start', label: "Don't know where to start", desc: 'Overwhelmed by AI options and tools' },
      { id: 'ai_quality', label: 'Concerned about AI accuracy', desc: 'Hallucinations, fact-checking, reliability' },
    );
  } else {
    baseProblems.push(
      { id: 'workflow_integration', label: 'Integrating AI into workflows', desc: 'Making AI part of daily processes' },
      { id: 'prompt_engineering', label: 'Advanced prompt techniques', desc: 'Getting consistent, high-quality outputs' },
      { id: 'custom_solutions', label: 'Building custom AI solutions', desc: 'RAG, fine-tuning, agents, APIs' },
    );
  }

  baseProblems.push({ id: 'other', label: 'Something else', desc: 'Tell us in the brief' });
  return baseProblems;
}

// Fallback static capabilities for content (used if AI fails)
function getStaticContentCapabilities(contentType: string): { id: string; label: string; desc: string }[] {
  const capabilities: { id: string; label: string; desc: string }[] = [];

  if (contentType === 'marketing') {
    capabilities.push(
      { id: 'social_media', label: 'Social media content', desc: 'Posts, captions, hashtags for various platforms' },
      { id: 'ad_copy', label: 'Ad copy', desc: 'Google ads, Facebook ads, landing pages' },
      { id: 'email_sequences', label: 'Email campaigns', desc: 'Newsletters, drip sequences, announcements' },
    );
  } else if (contentType === 'educational') {
    capabilities.push(
      { id: 'course_content', label: 'Course modules', desc: 'Lessons, quizzes, assignments' },
      { id: 'tutorials', label: 'Tutorials & guides', desc: 'Step-by-step how-to content' },
      { id: 'assessments', label: 'Assessments', desc: 'Quizzes, tests, certifications' },
    );
  } else if (contentType === 'technical') {
    capabilities.push(
      { id: 'documentation', label: 'Documentation', desc: 'User guides, API docs, manuals' },
      { id: 'release_notes', label: 'Release notes', desc: 'Changelogs, update announcements' },
      { id: 'troubleshooting', label: 'Troubleshooting guides', desc: 'FAQs, known issues, solutions' },
    );
  } else {
    capabilities.push(
      { id: 'video_scripts', label: 'Video scripts', desc: 'YouTube, reels, explainer videos' },
      { id: 'brand_content', label: 'Brand content', desc: 'Taglines, brand voice, messaging' },
      { id: 'visual_concepts', label: 'Visual concepts', desc: 'Storyboards, mood boards, briefs' },
    );
  }

  capabilities.push({ id: 'other', label: 'Something else', desc: 'Tell us in the brief' });
  return capabilities;
}

// Allowed values for validation (prevents prompt injection)
const VALID_PARTICIPANT_COUNTS = ['1_10', '10_50', '50_200', '200_plus'];
const VALID_FORMATS = ['in_person', 'online_live', 'self_paced', 'hybrid'];
const VALID_AI_READINESS = ['never_used', 'basic', 'familiar', 'advanced'];
const VALID_CONTENT_TYPES = ['educational', 'marketing', 'technical', 'creative'];
const VALID_QUANTITIES = ['single', 'campaign', 'ongoing'];
const VALID_TIMELINES = ['asap', 'within_month', 'flexible'];

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Basic type validation
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const { template, context } = body as { template: string; context: UserContext };

    if (!template || typeof template !== 'string') {
      return NextResponse.json({ error: 'template is required and must be a string' }, { status: 400 });
    }

    if (!context || typeof context !== 'object' || context === null) {
      return NextResponse.json({ error: 'context is required and must be an object' }, { status: 400 });
    }

    // Validate context.type exists and is valid
    if (!context.type || (context.type !== 'training' && context.type !== 'content')) {
      return NextResponse.json({ error: 'context.type must be "training" or "content"' }, { status: 400 });
    }

    let problems: { id: string; label: string; desc: string }[];

    if (template === 'service-training' && context.type === 'training') {
      // Validate training context fields to prevent prompt injection
      const trainingContext = context as TrainingContext;
      if (!VALID_PARTICIPANT_COUNTS.includes(trainingContext.participant_count)) {
        return NextResponse.json({ error: 'Invalid participant_count value' }, { status: 400 });
      }
      if (!VALID_FORMATS.includes(trainingContext.format)) {
        return NextResponse.json({ error: 'Invalid format value' }, { status: 400 });
      }
      if (!VALID_AI_READINESS.includes(trainingContext.ai_readiness)) {
        return NextResponse.json({ error: 'Invalid ai_readiness value' }, { status: 400 });
      }
      problems = await generateTrainingProblems(trainingContext);
    } else if (template === 'service-content' && context.type === 'content') {
      // Validate content context fields to prevent prompt injection
      const contentContext = context as ContentContext;
      if (!VALID_CONTENT_TYPES.includes(contentContext.content_type)) {
        return NextResponse.json({ error: 'Invalid content_type value' }, { status: 400 });
      }
      if (!VALID_QUANTITIES.includes(contentContext.quantity)) {
        return NextResponse.json({ error: 'Invalid quantity value' }, { status: 400 });
      }
      if (!VALID_TIMELINES.includes(contentContext.timeline)) {
        return NextResponse.json({ error: 'Invalid timeline value' }, { status: 400 });
      }
      problems = await generateContentCapabilities(contentContext);
    } else {
      return NextResponse.json(
        { error: 'Invalid template or context type' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      problems,
    });
  } catch (error) {
    console.error('Failed to generate problems:', error);
    return NextResponse.json(
      { error: 'Failed to generate problems' },
      { status: 500 }
    );
  }
}
