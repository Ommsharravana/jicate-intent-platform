import { sendEmail, welcomeEmailHtml, interviewSubmittedEmailHtml, followUpReadyEmailHtml, followUpAnsweredEmailHtml } from './email';
import { sendWhatsAppMessage } from './whatsapp';

// Admin notification recipients from env
const ADMIN_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL || 'director@jkkn.ac.in';
const ADMIN_PHONE = process.env.ADMIN_NOTIFICATION_PHONE;

export type NotificationEvent = 'solution_created' | 'interview_submitted' | 'followup_ready' | 'followup_answered';

export interface NotificationData {
  solutionName: string;
  clientName?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  solutionId?: string;
  slug?: string;
  loginUrl?: string;
  interviewUrl?: string;
  credentials?: { email: string; password: string };
  questionCount?: number;
  answerCount?: number;
  cycleNumber?: number;
  currentScore?: number;
}

/**
 * Fire-and-forget notification dispatcher.
 * Sends email + WhatsApp in parallel. Never throws, never blocks.
 */
export function notify(event: NotificationEvent, data: NotificationData): void {
  void _dispatch(event, data).catch(err => {
    console.error('[notify] Dispatch error:', err);
  });
}

async function _dispatch(event: NotificationEvent, data: NotificationData): Promise<void> {
  const tasks: Promise<unknown>[] = [];

  switch (event) {
    case 'solution_created': {
      // Email client: welcome with credentials
      if (data.clientEmail && data.credentials && data.loginUrl) {
        const { subject, html } = welcomeEmailHtml({
          clientName: data.clientName || undefined,
          solutionName: data.solutionName,
          loginUrl: data.loginUrl,
          email: data.credentials.email,
          password: data.credentials.password,
        });
        tasks.push(sendEmail(data.clientEmail, subject, html));
      }
      // WhatsApp client: welcome message
      if (data.clientPhone && data.loginUrl) {
        const name = data.clientName ? `Vanakkam ${data.clientName}` : 'Vanakkam';
        const msg = `${name}! Your intent interview for "${data.solutionName}" is ready.\n\nLogin: ${data.loginUrl}\nEmail: ${data.credentials?.email || ''}\nPassword: ${data.credentials?.password || ''}\n\nPlease save your login credentials and start the interview when ready.`;
        tasks.push(sendWhatsAppMessage(data.clientPhone, msg));
      }
      // WhatsApp admin: alert
      if (ADMIN_PHONE) {
        tasks.push(sendWhatsAppMessage(ADMIN_PHONE, `New solution created: "${data.solutionName}" for ${data.clientName || data.clientEmail || 'unknown client'}`));
      }
      break;
    }

    case 'interview_submitted': {
      // Email admin
      const { subject, html } = interviewSubmittedEmailHtml({
        solutionName: data.solutionName,
        clientName: data.clientName || undefined,
      });
      tasks.push(sendEmail(ADMIN_EMAIL, subject, html));
      // WhatsApp admin
      if (ADMIN_PHONE) {
        tasks.push(sendWhatsAppMessage(ADMIN_PHONE, `Interview submitted for "${data.solutionName}" by ${data.clientName || 'client'}. Ready for validation.`));
      }
      break;
    }

    case 'followup_ready': {
      // Email client
      if (data.clientEmail && data.interviewUrl) {
        const { subject, html } = followUpReadyEmailHtml({
          clientName: data.clientName || undefined,
          solutionName: data.solutionName,
          questionCount: data.questionCount || 0,
          interviewUrl: data.interviewUrl,
        });
        tasks.push(sendEmail(data.clientEmail, subject, html));
      }
      // WhatsApp client
      if (data.clientPhone && data.interviewUrl) {
        const name = data.clientName ? `Vanakkam ${data.clientName}` : 'Vanakkam';
        const msg = `${name}! We have ${data.questionCount || 'a few'} follow-up question${(data.questionCount || 0) > 1 ? 's' : ''} for "${data.solutionName}". Quick multiple-choice — takes 2-3 minutes.\n\n${data.interviewUrl}`;
        tasks.push(sendWhatsAppMessage(data.clientPhone, msg));
      }
      break;
    }

    case 'followup_answered': {
      // Email admin
      const fa = followUpAnsweredEmailHtml({
        solutionName: data.solutionName,
        clientName: data.clientName || undefined,
        answerCount: data.answerCount || 0,
      });
      tasks.push(sendEmail(ADMIN_EMAIL, fa.subject, fa.html));
      // WhatsApp admin
      if (ADMIN_PHONE) {
        tasks.push(sendWhatsAppMessage(ADMIN_PHONE, `Follow-up answers received for "${data.solutionName}" — ${data.answerCount || 0} questions answered (Cycle ${data.cycleNumber || '?'}).`));
      }
      // WhatsApp client: thank you
      if (data.clientPhone) {
        tasks.push(sendWhatsAppMessage(data.clientPhone, `Thank you for answering the follow-up questions for "${data.solutionName}"! Our team will review and get back to you.`));
      }
      break;
    }
  }

  if (tasks.length > 0) {
    const results = await Promise.allSettled(tasks);
    const failures = results.filter(r => r.status === 'rejected');
    if (failures.length > 0) {
      console.error(`[notify] ${failures.length}/${results.length} notification(s) failed for ${event}`);
    }
  }
}
