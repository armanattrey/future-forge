import dns from 'dns';
import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import {
  EmailNotificationLog,
  GoogleEmailCheckResult,
  MailGatewayStatus
} from '@edusync/shared';
import { postgresService } from '../db/postgres';

interface RuntimeMailConfig {
  smtpUser?: string;
  smtpPass?: string;
  smtpHost?: string;
  smtpPort?: number;
  googleClientId?: string;
}

const MAIL_CONFIG_FILE = path.join(process.cwd(), 'data/mail-config.json');

export class MailService {
  private config: RuntimeMailConfig = {};

  constructor() {
    this.loadConfig();
  }

  private loadConfig(): void {
    const fileConfig: RuntimeMailConfig = {};
    try {
      if (fs.existsSync(MAIL_CONFIG_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(MAIL_CONFIG_FILE, 'utf-8'));
        Object.assign(fileConfig, parsed);
      }
    } catch {
      // Ignore missing/corrupt optional mail config file
    }

    this.config = {
      smtpUser: process.env.GMAIL_SMTP_USER || process.env.SMTP_USER || fileConfig.smtpUser,
      smtpPass: process.env.GMAIL_SMTP_PASS || process.env.SMTP_PASS || fileConfig.smtpPass,
      smtpHost: process.env.SMTP_HOST || fileConfig.smtpHost || 'smtp.gmail.com',
      smtpPort: Number(process.env.SMTP_PORT || fileConfig.smtpPort || 465),
      googleClientId: process.env.GOOGLE_CLIENT_ID || fileConfig.googleClientId
    };
  }

  public updateConfig(updates: RuntimeMailConfig): MailGatewayStatus {
    this.config = {
      smtpUser: updates.smtpUser !== undefined ? updates.smtpUser.trim() : this.config.smtpUser,
      smtpPass: updates.smtpPass !== undefined && updates.smtpPass.trim() ? updates.smtpPass.trim() : this.config.smtpPass,
      smtpHost: updates.smtpHost !== undefined ? updates.smtpHost.trim() || 'smtp.gmail.com' : this.config.smtpHost,
      smtpPort: updates.smtpPort !== undefined ? Number(updates.smtpPort) || 465 : this.config.smtpPort,
      googleClientId:
        updates.googleClientId !== undefined ? updates.googleClientId.trim() : this.config.googleClientId
    };

    try {
      const dir = path.dirname(MAIL_CONFIG_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(MAIL_CONFIG_FILE, JSON.stringify(this.config, null, 2), 'utf-8');
    } catch {
      // Ignore disk write failure in read-only test contexts
    }

    if (postgresService.isConnected()) {
      postgresService.saveStateSnapshot('mail_config', this.config).catch(console.error);
    }

    return this.getStatus();
  }

  public async hydrateFromPostgres(): Promise<void> {
    if (!postgresService.isConnected()) return;
    const saved = await postgresService.loadStateSnapshot<RuntimeMailConfig>('mail_config');
    if (saved) {
      this.config = {
        smtpUser: process.env.GMAIL_SMTP_USER || process.env.SMTP_USER || saved.smtpUser || this.config.smtpUser,
        smtpPass: process.env.GMAIL_SMTP_PASS || process.env.SMTP_PASS || saved.smtpPass || this.config.smtpPass,
        smtpHost: process.env.SMTP_HOST || saved.smtpHost || this.config.smtpHost || 'smtp.gmail.com',
        smtpPort: Number(process.env.SMTP_PORT || saved.smtpPort || this.config.smtpPort || 465),
        googleClientId: process.env.GOOGLE_CLIENT_ID || saved.googleClientId || this.config.googleClientId
      };
    }
  }

  public getStatus(): MailGatewayStatus {
    const hasSmtp = Boolean(this.config.smtpUser && this.config.smtpPass);
    const provider: MailGatewayStatus['provider'] = !hasSmtp
      ? 'SANDBOX_FALLBACK'
      : (this.config.smtpHost || '').includes('gmail')
      ? 'GMAIL_SMTP'
      : 'CUSTOM_SMTP';

    return {
      configured: hasSmtp,
      provider,
      fromEmail: this.config.smtpUser,
      googleClientIdConfigured: Boolean(this.config.googleClientId)
    };
  }

  public getGoogleClientId(): string | undefined {
    return this.config.googleClientId;
  }

  /**
   * Verifies that an email address belongs to Gmail or a Google Workspace domain
   * backed by Google Mail Exchange (MX) DNS records.
   */
  public async verifyGoogleEmailDomain(
    email: string,
    options?: { skipNetworkMx?: boolean }
  ): Promise<GoogleEmailCheckResult> {
    const clean = (email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(clean)) {
      return {
        validFormat: false,
        isGoogleDomain: false,
        mxValid: false,
        provider: 'NON_GOOGLE',
        reason: 'Invalid email address syntax.'
      };
    }

    const domain = clean.split('@')[1];
    if (domain === 'gmail.com' || domain === 'googlemail.com') {
      return {
        validFormat: true,
        isGoogleDomain: true,
        mxValid: true,
        mxHost: 'gmail-smtp-in.l.google.com',
        provider: 'GMAIL',
        reason: 'Verified personal Google (@gmail.com) domain.'
      };
    }

    if (options?.skipNetworkMx) {
      return {
        validFormat: true,
        isGoogleDomain: false,
        mxValid: false,
        provider: 'OFFLINE_CHECK',
        reason: `Domain "${domain}" is not @gmail.com (offline DNS check skipped).`
      };
    }

    try {
      const mxRecords = await Promise.race([
        dns.promises.resolveMx(domain),
        new Promise<dns.MxRecord[]>((_, reject) =>
          setTimeout(() => reject(new Error('DNS_TIMEOUT')), 2500)
        )
      ]);

      const sorted = [...mxRecords].sort((a, b) => a.priority - b.priority);
      const topHost = sorted[0]?.exchange?.toLowerCase();
      const hasGoogleMx = sorted.some(r => {
        const ex = r.exchange.toLowerCase();
        return ex.endsWith('.google.com') || ex.endsWith('.googlemail.com') || ex === 'smtp.google.com';
      });

      if (hasGoogleMx) {
        return {
          validFormat: true,
          isGoogleDomain: true,
          mxValid: true,
          mxHost: topHost,
          provider: 'GOOGLE_WORKSPACE',
          reason: `Domain "${domain}" MX routes via Google Workspace (${topHost}).`
        };
      }

      return {
        validFormat: true,
        isGoogleDomain: false,
        mxValid: sorted.length > 0,
        mxHost: topHost,
        provider: 'NON_GOOGLE',
        reason:
          sorted.length > 0
            ? `Domain "${domain}" routes through non-Google MX (${topHost}). Connect a @gmail.com or Google Workspace address.`
            : `No MX records found for domain "${domain}".`
      };
    } catch (err: any) {
      return {
        validFormat: true,
        isGoogleDomain: false,
        mxValid: false,
        provider: 'OFFLINE_CHECK',
        reason: `Could not verify Google MX records for "${domain}" (${err?.message || 'DNS offline'}). Use @gmail.com or check internet connectivity.`
      };
    }
  }

  /**
   * Verifies a Google Sign-In ID Token directly against Google's OAuth2 tokeninfo endpoint.
   */
  public async verifyGoogleIdToken(
    idToken: string,
    expectedEmail?: string
  ): Promise<{ valid: boolean; email?: string; sub?: string; error?: string }> {
    try {
      const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
      const res = await fetch(url);
      if (!res.ok) {
        return { valid: false, error: 'Google rejected the OAuth ID token.' };
      }
      const data: any = await res.json();
      if (data.email_verified !== 'true' && data.email_verified !== true) {
        return { valid: false, error: 'Google reports this email is not verified.' };
      }
      if (this.config.googleClientId && data.aud !== this.config.googleClientId) {
        return { valid: false, error: 'Google OAuth client audience mismatch.' };
      }
      if (expectedEmail && String(data.email || '').toLowerCase() !== expectedEmail.toLowerCase()) {
        return {
          valid: false,
          error: `Signed-in Google account (${data.email}) does not match connected email (${expectedEmail}).`
        };
      }
      return {
        valid: true,
        email: String(data.email).toLowerCase(),
        sub: String(data.sub)
      };
    } catch (err: any) {
      return {
        valid: false,
        error: `Unable to reach Google OAuth verification endpoint (${err?.message || 'network error'}).`
      };
    }
  }

  /**
   * Dispatches an email notification via configured Gmail SMTP or records it into the
   * EduSync Local Mail Outbox when running in offline/sandbox mode without SMTP credentials.
   */
  public async sendNotification(params: {
    recipientUniqueId: string;
    recipientEmail: string;
    recipientName: string;
    kind: EmailNotificationLog['kind'];
    subject: string;
    textBody: string;
    htmlBody?: string;
    otpCode?: string;
  }): Promise<EmailNotificationLog> {
    const baseLog: EmailNotificationLog = {
      id: `mail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recipientUniqueId: params.recipientUniqueId,
      recipientEmail: params.recipientEmail,
      recipientName: params.recipientName,
      kind: params.kind,
      subject: params.subject,
      bodyPreview: params.textBody.slice(0, 240),
      otpCode: params.otpCode,
      deliveryMode: 'SANDBOX_OUTBOX',
      sentAt: Date.now(),
      delivered: true
    };

    if (this.config.smtpUser && this.config.smtpPass) {
      const host = this.config.smtpHost || 'smtp.gmail.com';
      const primaryPort = this.config.smtpPort || 465;
      const portsToTry = primaryPort === 465 ? [465, 587] : [primaryPort];
      let lastError: any = null;

      for (const port of portsToTry) {
        try {
          const transporter = nodemailer.createTransport({
            host,
            port,
            secure: port === 465,
            connectionTimeout: 8000,
            auth: {
              user: this.config.smtpUser,
              pass: this.config.smtpPass
            }
          });

          await transporter.sendMail({
            from: `"EduSync Security" <${this.config.smtpUser}>`,
            to: params.recipientEmail,
            subject: params.subject,
            text: params.textBody,
            html: params.htmlBody || `<p>${params.textBody.replace(/\n/g, '<br/>')}</p>`
          });

          return {
            ...baseLog,
            deliveryMode: 'LIVE_GMAIL_SMTP',
            delivered: true
          };
        } catch (err: any) {
          lastError = err;
        }
      }

      return {
        ...baseLog,
        deliveryMode: 'SANDBOX_OUTBOX',
        delivered: false,
        error: `Gmail SMTP delivery failed (${lastError?.message || 'SMTP error'}); captured in Local Outbox.`
      };
    }

    return baseLog;
  }
}

export const mailService = new MailService();
