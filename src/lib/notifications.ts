import { sendEmail, welcomeEmailHtml, interviewSubmittedEmailHtml, followUpReadyEmailHtml, followUpAnsweredEmailHtml } from './email';
import { sendWhatsAppMessage } from './whatsapp';
import { logNotifications, type NotificationLogEntry } from './db';

// Admin notification recipients from env
const ADMIN_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL || 'director@jkkn.ac.in';
const ADMIN_PHONE = process.env.ADMIN_NOTIFICATION_PHONE;

export type NotificationEvent =
  | 'solution_created'
  | 'interview_submitted'
  | 'followup_ready'
  | 'followup_answered'
  | 'build_started'
  | 'build_completed'
  | 'build_failed'
  | 'preview_ready'
  | 'review_submitted'
  | 'amendments_ready';

export interface NotificationData {
  solutionName: string;
  solutionId?: string;
  clientName?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  slug?: string;
  loginUrl?: string;
  interviewUrl?: string;
  credentials?: { email: string; password: string };
  questionCount?: number;
  answerCount?: number;
  cycleNumber?: number;
  currentScore?: number;
  buildStatus?: string;
  previewUrl?: string;
  complianceScore?: number;
  approvedCount?: number;
  needsChangesCount?: number;
}

// Tagged task: carries metadata for logging
interface TaggedTask {
  promise: Promise<{ success: boolean; messageId?: string; error?: string }>;
  channel: 'email' | 'whatsapp';
  recipientType: 'client' | 'admin';
  recipient: string;
  subject?: string;
  messagePreview: string;
}

/**
 * Fire-and-forget notification dispatcher.
 * Sends email + WhatsApp in parallel, logs all results. Never throws, never blocks.
 */
export function notify(event: NotificationEvent, data: NotificationData): void {
  void _dispatch(event, data).catch(err => {
    console.error('[notify] Dispatch error:', err);
  });
}

async function _dispatch(event: NotificationEvent, data: NotificationData): Promise<void> {
  const tasks: TaggedTask[] = [];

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
        tasks.push({
          promise: sendEmail(data.clientEmail, subject, html),
          channel: 'email',
          recipientType: 'client',
          recipient: data.clientEmail,
          subject,
          messagePreview: `Welcome email with login credentials for "${data.solutionName}"`,
        });
      }
      // WhatsApp client: welcome message
      if (data.clientPhone && data.loginUrl) {
        const name = data.clientName ? `Vanakkam ${data.clientName}` : 'Vanakkam';
        const msg = `${name}! Your intent interview for "${data.solutionName}" is ready.\n\nLogin: ${data.loginUrl}\nEmail: ${data.credentials?.email || ''}\nPassword: ${data.credentials?.password || ''}\n\nPlease save your login credentials and start the interview when ready.`;
        tasks.push({
          promise: sendWhatsAppMessage(data.clientPhone, msg),
          channel: 'whatsapp',
          recipientType: 'client',
          recipient: data.clientPhone,
          messagePreview: msg.slice(0, 200),
        });
      }
      // WhatsApp admin: alert
      if (ADMIN_PHONE) {
        const msg = `New solution created: "${data.solutionName}" for ${data.clientName || data.clientEmail || 'unknown client'}`;
        tasks.push({
          promise: sendWhatsAppMessage(ADMIN_PHONE, msg),
          channel: 'whatsapp',
          recipientType: 'admin',
          recipient: ADMIN_PHONE,
          messagePreview: msg.slice(0, 200),
        });
      }
      break;
    }

    case 'interview_submitted': {
      // Email admin
      const { subject, html } = interviewSubmittedEmailHtml({
        solutionName: data.solutionName,
        clientName: data.clientName || undefined,
      });
      tasks.push({
        promise: sendEmail(ADMIN_EMAIL, subject, html),
        channel: 'email',
        recipientType: 'admin',
        recipient: ADMIN_EMAIL,
        subject,
        messagePreview: `Interview submitted for "${data.solutionName}" by ${data.clientName || 'client'}`,
      });
      // WhatsApp admin
      if (ADMIN_PHONE) {
        const msg = `Interview submitted for "${data.solutionName}" by ${data.clientName || 'client'}. Ready for validation.`;
        tasks.push({
          promise: sendWhatsAppMessage(ADMIN_PHONE, msg),
          channel: 'whatsapp',
          recipientType: 'admin',
          recipient: ADMIN_PHONE,
          messagePreview: msg.slice(0, 200),
        });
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
        tasks.push({
          promise: sendEmail(data.clientEmail, subject, html),
          channel: 'email',
          recipientType: 'client',
          recipient: data.clientEmail,
          subject,
          messagePreview: `Follow-up questions ready for "${data.solutionName}" — ${data.questionCount || 0} questions`,
        });
      }
      // WhatsApp client
      if (data.clientPhone && data.interviewUrl) {
        const name = data.clientName ? `Vanakkam ${data.clientName}` : 'Vanakkam';
        const msg = `${name}! We have ${data.questionCount || 'a few'} follow-up question${(data.questionCount || 0) > 1 ? 's' : ''} for "${data.solutionName}". Quick multiple-choice — takes 2-3 minutes.\n\n${data.interviewUrl}`;
        tasks.push({
          promise: sendWhatsAppMessage(data.clientPhone, msg),
          channel: 'whatsapp',
          recipientType: 'client',
          recipient: data.clientPhone,
          messagePreview: msg.slice(0, 200),
        });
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
      tasks.push({
        promise: sendEmail(ADMIN_EMAIL, fa.subject, fa.html),
        channel: 'email',
        recipientType: 'admin',
        recipient: ADMIN_EMAIL,
        subject: fa.subject,
        messagePreview: `Follow-up answers received for "${data.solutionName}" — ${data.answerCount || 0} questions answered`,
      });
      // WhatsApp admin
      if (ADMIN_PHONE) {
        const msg = `Follow-up answers received for "${data.solutionName}" — ${data.answerCount || 0} questions answered (Cycle ${data.cycleNumber || '?'}).`;
        tasks.push({
          promise: sendWhatsAppMessage(ADMIN_PHONE, msg),
          channel: 'whatsapp',
          recipientType: 'admin',
          recipient: ADMIN_PHONE,
          messagePreview: msg.slice(0, 200),
        });
      }
      // WhatsApp client: thank you
      if (data.clientPhone) {
        const msg = `Thank you for answering the follow-up questions for "${data.solutionName}"! Our team will review and get back to you.`;
        tasks.push({
          promise: sendWhatsAppMessage(data.clientPhone, msg),
          channel: 'whatsapp',
          recipientType: 'client',
          recipient: data.clientPhone,
          messagePreview: msg.slice(0, 200),
        });
      }
      break;
    }

    // === Build lifecycle events (admin-only notifications) ===

    case 'build_started': {
      if (ADMIN_PHONE) {
        const msg = `Build started for "${data.solutionName}". Worker is building the app...`;
        tasks.push({ promise: sendWhatsAppMessage(ADMIN_PHONE, msg), channel: 'whatsapp', recipientType: 'admin', recipient: ADMIN_PHONE, messagePreview: msg });
      }
      break;
    }

    case 'build_completed': {
      const buildMsg = `Build completed for "${data.solutionName}"! Preview: ${data.previewUrl || 'pending deploy'}`;
      tasks.push({ promise: sendEmail(ADMIN_EMAIL, `Build Complete: ${data.solutionName}`, `<p>${buildMsg}</p>`), channel: 'email', recipientType: 'admin', recipient: ADMIN_EMAIL, subject: `Build Complete: ${data.solutionName}`, messagePreview: buildMsg });
      if (ADMIN_PHONE) {
        tasks.push({ promise: sendWhatsAppMessage(ADMIN_PHONE, buildMsg), channel: 'whatsapp', recipientType: 'admin', recipient: ADMIN_PHONE, messagePreview: buildMsg });
      }
      break;
    }

    case 'build_failed': {
      const failMsg = `Build FAILED for "${data.solutionName}" after ${data.buildStatus || 'unknown'} retries. Check admin panel for details.`;
      tasks.push({ promise: sendEmail(ADMIN_EMAIL, `Build Failed: ${data.solutionName}`, `<p>${failMsg}</p>`), channel: 'email', recipientType: 'admin', recipient: ADMIN_EMAIL, subject: `Build Failed: ${data.solutionName}`, messagePreview: failMsg });
      if (ADMIN_PHONE) {
        tasks.push({ promise: sendWhatsAppMessage(ADMIN_PHONE, failMsg), channel: 'whatsapp', recipientType: 'admin', recipient: ADMIN_PHONE, messagePreview: failMsg });
      }
      break;
    }

    case 'preview_ready': {
      // Notify CLIENT that "our team has finished building" (no AI language)
      if (data.clientEmail && data.slug) {
        const reviewUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'https://intent-interview-platform.vercel.app'}/s/${data.slug}`;
        const clientHtml = `<p>Hi${data.clientName ? ` ${data.clientName}` : ''},</p><p>Our team has completed the first build of your application "<strong>${data.solutionName}</strong>".</p><p>Please take a few minutes to review what we've built:</p><p><a href="${reviewUrl}">Review Your Application</a></p><p>Best regards,<br/>JICATE Solutions Team</p>`;
        tasks.push({ promise: sendEmail(data.clientEmail, `Your application is ready for review: ${data.solutionName}`, clientHtml), channel: 'email', recipientType: 'client', recipient: data.clientEmail, subject: `Your application is ready for review`, messagePreview: `Preview ready for ${data.solutionName}` });
      }
      if (data.clientPhone) {
        const msg = `Hi! Our team has completed the first build of "${data.solutionName}". Please review it at your interview link. We'd love your feedback!`;
        tasks.push({ promise: sendWhatsAppMessage(data.clientPhone, msg), channel: 'whatsapp', recipientType: 'client', recipient: data.clientPhone, messagePreview: msg });
      }
      break;
    }

    case 'review_submitted': {
      const reviewMsg = `Client review submitted for "${data.solutionName}": ${data.approvedCount || 0} approved, ${data.needsChangesCount || 0} need changes.`;
      tasks.push({ promise: sendEmail(ADMIN_EMAIL, `Review Submitted: ${data.solutionName}`, `<p>${reviewMsg}</p>`), channel: 'email', recipientType: 'admin', recipient: ADMIN_EMAIL, subject: `Review Submitted: ${data.solutionName}`, messagePreview: reviewMsg });
      if (ADMIN_PHONE) {
        tasks.push({ promise: sendWhatsAppMessage(ADMIN_PHONE, reviewMsg), channel: 'whatsapp', recipientType: 'admin', recipient: ADMIN_PHONE, messagePreview: reviewMsg });
      }
      break;
    }

    case 'amendments_ready': {
      // Notify client about follow-up questions from compliance gaps (no AI language)
      if (data.clientEmail && data.slug) {
        const amendUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'https://intent-interview-platform.vercel.app'}/s/${data.slug}`;
        const amendHtml = `<p>Hi${data.clientName ? ` ${data.clientName}` : ''},</p><p>We have a few follow-up questions to refine the details of "<strong>${data.solutionName}</strong>".</p><p><a href="${amendUrl}">Answer Follow-up Questions</a></p><p>Best regards,<br/>JICATE Solutions Team</p>`;
        tasks.push({ promise: sendEmail(data.clientEmail, `Follow-up questions for ${data.solutionName}`, amendHtml), channel: 'email', recipientType: 'client', recipient: data.clientEmail, subject: `Follow-up questions for ${data.solutionName}`, messagePreview: `Amendment questions for ${data.solutionName}` });
      }
      if (data.clientPhone) {
        const msg = `Hi! We have a few follow-up questions to refine "${data.solutionName}". Please check your interview link when you get a chance.`;
        tasks.push({ promise: sendWhatsAppMessage(data.clientPhone, msg), channel: 'whatsapp', recipientType: 'client', recipient: data.clientPhone, messagePreview: msg });
      }
      break;
    }
  }

  if (tasks.length > 0) {
    const results = await Promise.allSettled(tasks.map(t => t.promise));
    const failures = results.filter(r => r.status === 'rejected');
    if (failures.length > 0) {
      console.error(`[notify] ${failures.length}/${results.length} notification(s) failed for ${event}`);
    }

    // Build log entries from results + metadata
    if (data.solutionId) {
      const logEntries: NotificationLogEntry[] = results.map((result, i) => {
        const task = tasks[i];
        let status: 'sent' | 'failed' | 'skipped' = 'failed';
        let errorMessage: string | undefined;
        let externalId: string | undefined;

        if (result.status === 'fulfilled') {
          const val = result.value;
          if (val.success) {
            status = 'sent';
            externalId = val.messageId;
          } else if (val.error?.includes('not configured')) {
            status = 'skipped';
            errorMessage = val.error;
          } else {
            status = 'failed';
            errorMessage = val.error;
          }
        } else {
          errorMessage = result.reason?.message || 'Promise rejected';
        }

        return {
          solution_id: data.solutionId!,
          event,
          channel: task.channel,
          recipient_type: task.recipientType,
          recipient: task.recipient,
          status,
          subject: task.subject || null,
          message_preview: task.messagePreview || null,
          external_id: externalId || null,
          error_message: errorMessage || null,
        };
      });

      // Fire-and-forget DB write
      void logNotifications(logEntries).catch(err => {
        console.error('[notify] Failed to log notifications:', err);
      });
    }
  }
}
