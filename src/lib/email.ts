import { Resend } from 'resend';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'JICATE <noreply@jicate.com>';

let warnedNoKey = false;

export async function sendEmail(to: string, subject: string, html: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
  if (!resend) {
    if (!warnedNoKey) { console.warn('[email] RESEND_API_KEY not set — skipping emails'); warnedNoKey = true; }
    return { success: false, error: 'RESEND_API_KEY not configured' };
  }
  try {
    const { data, error } = await resend.emails.send({ from: FROM_EMAIL, to, subject, html });
    if (error) { console.error('[email] Resend error:', error); return { success: false, error: error.message }; }
    return { success: true, messageId: data?.id };
  } catch (err) {
    console.error('[email] Send failed:', err);
    return { success: false, error: err instanceof Error ? err.message : 'Unknown send error' };
  }
}

// Email template helpers — inline HTML, no React Email dependency
function wrapTemplate(title: string, body: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif"><table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;padding:40px 20px"><tr><td align="center"><table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1)"><tr><td style="background:#1e293b;padding:24px 32px"><h1 style="margin:0;color:#fff;font-size:20px">JICATE Solutions</h1></td></tr><tr><td style="padding:32px">${body}</td></tr><tr><td style="padding:16px 32px;background:#f8fafc;border-top:1px solid #e2e8f0"><p style="margin:0;color:#94a3b8;font-size:12px">This is an automated notification from JICATE Solutions Platform</p></td></tr></table></td></tr></table></body></html>`;
}

function btn(text: string, url: string): string {
  return `<a href="${url}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:500;margin:16px 0">${text}</a>`;
}

export function welcomeEmailHtml(data: { clientName?: string; solutionName: string; loginUrl: string; email: string; password: string }): { subject: string; html: string } {
  const greeting = data.clientName ? `Hello ${data.clientName}` : 'Hello';
  return {
    subject: `Your Interview is Ready — ${data.solutionName}`,
    html: wrapTemplate('Interview Ready', `
      <h2 style="margin:0 0 16px;color:#1e293b">${greeting},</h2>
      <p style="color:#475569;line-height:1.6">Your intent interview for <strong>${data.solutionName}</strong> is ready. Please log in to begin answering questions about your project requirements.</p>
      <p style="color:#475569;line-height:1.6"><strong>Your Login Credentials:</strong></p>
      <table style="background:#f1f5f9;border-radius:6px;padding:16px;width:100%;margin:8px 0"><tr><td>
        <p style="margin:4px 0;color:#334155"><strong>Email:</strong> ${data.email}</p>
        <p style="margin:4px 0;color:#334155"><strong>Password:</strong> ${data.password}</p>
      </td></tr></table>
      <p style="color:#ef4444;font-size:13px">Please save these credentials — they will not be shown again.</p>
      ${btn('Start Interview', data.loginUrl)}
      <p style="color:#94a3b8;font-size:13px;margin-top:24px">If the button doesn't work, copy this URL: ${data.loginUrl}</p>
    `)
  };
}

export function interviewSubmittedEmailHtml(data: { solutionName: string; clientName?: string }): { subject: string; html: string } {
  return {
    subject: `Interview Submitted — ${data.solutionName}`,
    html: wrapTemplate('Interview Submitted', `
      <h2 style="margin:0 0 16px;color:#1e293b">Interview Completed</h2>
      <p style="color:#475569;line-height:1.6">The client${data.clientName ? ` <strong>${data.clientName}</strong>` : ''} has submitted their interview for <strong>${data.solutionName}</strong>.</p>
      <p style="color:#475569;line-height:1.6">You can now:</p>
      <ul style="color:#475569;line-height:1.8">
        <li>Review the captured specifications</li>
        <li>Run validation to check for gaps</li>
        <li>Generate the build prompt</li>
      </ul>
    `)
  };
}

export function followUpReadyEmailHtml(data: { clientName?: string; solutionName: string; questionCount: number; interviewUrl: string }): { subject: string; html: string } {
  const greeting = data.clientName ? `Hello ${data.clientName}` : 'Hello';
  return {
    subject: `Follow-up Questions Ready — ${data.solutionName}`,
    html: wrapTemplate('Follow-up Questions', `
      <h2 style="margin:0 0 16px;color:#1e293b">${greeting},</h2>
      <p style="color:#475569;line-height:1.6">We've reviewed your interview for <strong>${data.solutionName}</strong> and have <strong>${data.questionCount} follow-up question${data.questionCount > 1 ? 's' : ''}</strong> to clarify a few details.</p>
      <p style="color:#475569;line-height:1.6">These are quick multiple-choice questions that will help us build exactly what you need.</p>
      ${btn('Answer Follow-up Questions', data.interviewUrl)}
      <p style="color:#94a3b8;font-size:13px;margin-top:24px">If the button doesn't work, copy this URL: ${data.interviewUrl}</p>
    `)
  };
}

export function followUpAnsweredEmailHtml(data: { solutionName: string; clientName?: string; answerCount: number }): { subject: string; html: string } {
  return {
    subject: `Follow-up Answers Received — ${data.solutionName}`,
    html: wrapTemplate('Follow-up Answers', `
      <h2 style="margin:0 0 16px;color:#1e293b">Follow-up Answers Received</h2>
      <p style="color:#475569;line-height:1.6">The client${data.clientName ? ` <strong>${data.clientName}</strong>` : ''} has answered <strong>${data.answerCount}</strong> follow-up question${data.answerCount > 1 ? 's' : ''} for <strong>${data.solutionName}</strong>.</p>
      <p style="color:#475569;line-height:1.6">You can now run another validation cycle or proceed with the build prompt.</p>
    `)
  };
}
