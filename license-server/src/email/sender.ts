// license-server/src/email/sender.ts
import nodemailer from 'nodemailer';
import type { GeneratedLicense } from '../license/generator';
import { logEmail } from '../db/client';
import { logger } from '../utils/logger';

let transporter: nodemailer.Transporter;

export function initEmailTransporter(): void {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

export async function sendLicenseEmail(license: GeneratedLicense): Promise<void> {
  const subject = 'Your Server Guardian 3D Pro License Key';
  const mailOptions = {
    from: `"Server Guardian 3D" <${process.env.SMTP_FROM}>`,
    to: license.payload.licensee.email,
    subject,
    html: `
      <h1>Thank you for purchasing Server Guardian 3D Pro!</h1>
      <p>Your license key:</p>
      <pre style="background: #1a1a2e; color: #00FFFF; padding: 16px; border-radius: 4px; font-size: 14px; word-break: break-all;">
${license.licenseKey}
      </pre>
      <h2>Activation Instructions</h2>
      <ol>
        <li>Add the following to your <code>.env</code> file:
          <pre>LICENSE_KEY=${license.licenseKey}</pre>
        </li>
        <li>Restart your Server Guardian containers:
          <pre>docker compose restart</pre>
        </li>
        <li>Or activate via the Web UI: Settings → License → Enter Key</li>
      </ol>
      <p><strong>License ID:</strong> ${license.id}</p>
      <p>Keep this email safe. If you need your key re-sent, contact support.</p>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    logEmail(license.id, license.payload.licensee.email, subject, 'sent');
    logger.info('Email', `License email sent to ${license.payload.licensee.email}`);
  } catch (error) {
    const errMsg = (error as Error).message;
    logEmail(license.id, license.payload.licensee.email, subject, 'failed', errMsg);
    logger.error('Email', `Failed to send license email to ${license.payload.licensee.email}: ${errMsg}`);
  }
}
