// Fetch and extract company context from a website URL or summarize provided text
import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { getAdminAuth } from '@/lib/auth';

const anthropic = new Anthropic();

// Simple HTML to text extraction (strips tags, scripts, styles)
function htmlToText(html: string): string {
  return html
    // Remove scripts and styles
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    // Remove HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Decode HTML entities
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // Clean whitespace
    .replace(/\s+/g, ' ')
    .trim();
}

export async function POST(request: Request) {
  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { url, text } = body as { url?: string; text?: string };

    if (!url && !text) {
      return NextResponse.json(
        { error: 'Either url or text is required' },
        { status: 400 }
      );
    }

    let sourceContent = '';

    // If URL provided, fetch and extract text
    if (url) {
      // Validate URL format
      if (!/^https?:\/\/.+/.test(url)) {
        return NextResponse.json(
          { error: 'Invalid URL. Must start with http:// or https://' },
          { status: 400 }
        );
      }

      try {
        const response = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; IntentInterviewBot/1.0)',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
          signal: AbortSignal.timeout(15000), // 15s timeout
        });

        if (!response.ok) {
          return NextResponse.json(
            { error: `Failed to fetch website: HTTP ${response.status}` },
            { status: 422 }
          );
        }

        const html = await response.text();
        sourceContent = htmlToText(html);

        // Truncate to prevent excessive token usage
        if (sourceContent.length > 15000) {
          sourceContent = sourceContent.slice(0, 15000) + '... [truncated]';
        }

        if (sourceContent.length < 50) {
          return NextResponse.json(
            { error: 'Could not extract meaningful content from the website. The site may use JavaScript rendering. Try pasting company info as text instead.' },
            { status: 422 }
          );
        }
      } catch (fetchError) {
        const errMsg = fetchError instanceof Error ? fetchError.message : 'Unknown error';
        return NextResponse.json(
          { error: `Failed to fetch website: ${errMsg}. Try pasting company info as text instead.` },
          { status: 422 }
        );
      }
    } else if (text) {
      sourceContent = text.trim();
      if (sourceContent.length < 20) {
        return NextResponse.json(
          { error: 'Text must be at least 20 characters' },
          { status: 400 }
        );
      }
      // Truncate
      if (sourceContent.length > 15000) {
        sourceContent = sourceContent.slice(0, 15000) + '... [truncated]';
      }
    }

    // Use Claude to extract structured company context
    const extractionResponse = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: `Extract a concise company profile from the following ${url ? 'website content' : 'company description'}. Format it as a brief context block that an AI interviewer can use to customize questions.

Include ONLY what's clearly stated or strongly implied:
- Company name
- Industry / domain
- Products or services offered
- Target customers / market
- Company size (if mentioned)
- Location / region
- Any notable tech, processes, or specializations

Keep it under 300 words. Use bullet points. Skip anything not clearly indicated.

---
SOURCE:
${sourceContent}`,
        },
      ],
    });

    const contextBlock = extractionResponse.content[0];
    if (contextBlock.type !== 'text') {
      return NextResponse.json(
        { error: 'Failed to extract company context' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      companyContext: contextBlock.text,
      source: url ? 'website' : 'text',
      tokensUsed: {
        input: extractionResponse.usage.input_tokens,
        output: extractionResponse.usage.output_tokens,
      },
    });
  } catch (error) {
    console.error('Failed to fetch company context:', error);
    return NextResponse.json(
      { error: 'Failed to process company context' },
      { status: 500 }
    );
  }
}
