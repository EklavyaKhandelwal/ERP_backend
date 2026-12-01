import { createTransport, type Transporter } from 'nodemailer';
import { env } from './env.js';

export interface SmtpConnectionConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
}

export interface EmailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSendInfo {
  accepted: readonly unknown[];
  rejected: readonly unknown[];
  messageId: string;
}

export type SendEmailMessage = (message: EmailMessage) => Promise<EmailSendInfo>;

export function smtpTransportOptions(config: SmtpConnectionConfig) {
  return {
    host: config.host,
    port: config.port,
    secure: false,
    requireTLS: true,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
    tls: { minVersion: 'TLSv1.2' as const },
  };
}

export function createTransactionalEmailService(fromEmail: string, sendMail: SendEmailMessage) {
  const send = async (message: Omit<EmailMessage, 'from'>) => {
    const result = await sendMail({ ...message, from: fromEmail });
    if (result.accepted.length === 0 || result.rejected.length > 0) {
      throw new Error('SMTP server did not accept the email recipient.');
    }
    return { accepted: true as const, messageId: result.messageId };
  };

  return {
    sendEmployeeAccessEmail: (
      to: string,
      accessUrl: string,
      purpose: 'setup' | 'reset',
    ) => {
      const isSetup = purpose === 'setup';
      const action = isSetup ? 'Set up your account' : 'Reset your password';
      const instruction = isSetup
        ? 'You have been invited to the AAVIL ERP employee workspace. Use this one-time link to set your password and complete onboarding.'
        : 'Use this one-time link to reset your AAVIL ERP password. You do not need to submit your onboarding details again.';
      return send({
        to,
        subject: isSetup ? 'Set up your AAVIL ERP employee account' : 'Reset your AAVIL ERP password',
        text: `${instruction} The link expires in 24 hours:\n\n${accessUrl}\n\nIf you were not expecting this email, you can ignore it.`,
        html: `<p>${instruction} The link expires in 24 hours:</p><p><a href="${accessUrl}">${action}</a></p><p>If you were not expecting this email, you can ignore it.</p>`,
      });
    },
    sendPasswordResetEmail: (to: string, resetUrl: string) => send({
      to,
      subject: 'Reset your AAVIL ERP password',
      text: `Use this one-time link to reset your AAVIL ERP password. It expires in 60 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
      html: `<p>Use this one-time link to reset your AAVIL ERP password. It expires in 60 minutes:</p><p><a href="${resetUrl}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`,
    }),
  };
}

function smtpConfigured(): boolean {
  return Boolean(env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM_EMAIL);
}

let transporter: Transporter | undefined;

function getTransporter(): Transporter {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM_EMAIL } = env;
  if (!SMTP_USER || !SMTP_PASS || !SMTP_FROM_EMAIL) {
    throw new Error('SMTP email settings are incomplete.');
  }

  if (!transporter) {
    transporter = createTransport(smtpTransportOptions({
      host: SMTP_HOST,
      port: SMTP_PORT,
      user: SMTP_USER,
      pass: SMTP_PASS,
    }));
  }
  return transporter;
}

async function sendMail(message: EmailMessage): Promise<EmailSendInfo> {
  const result = await getTransporter().sendMail(message);
  return {
    accepted: result.accepted ?? [],
    rejected: result.rejected ?? [],
    messageId: result.messageId,
  };
}

function getEmailService() {
  if (!env.SMTP_FROM_EMAIL) {
    throw new Error('SMTP_FROM_EMAIL is not configured.');
  }
  return createTransactionalEmailService(env.SMTP_FROM_EMAIL, sendMail);
}

export function isPasswordResetEmailConfigured(): boolean {
  return Boolean(smtpConfigured() && env.APP_BASE_URL);
}

export function isEmployeeAccessEmailConfigured(): boolean {
  return Boolean(smtpConfigured() && env.APP_BASE_URL);
}

export async function sendEmployeeAccessEmail(
  to: string,
  accessUrl: string,
  purpose: 'setup' | 'reset',
) {
  return getEmailService().sendEmployeeAccessEmail(to, accessUrl, purpose);
}

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  return getEmailService().sendPasswordResetEmail(to, resetUrl);
}
