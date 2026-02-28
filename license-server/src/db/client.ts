// license-server/src/db/client.ts
import Database from 'better-sqlite3';
import { join } from 'path';
import { SCHEMA } from './schema';
import { logger } from '../utils/logger';

const DB_PATH = join(process.cwd(), 'data', 'licenses.db');

let db: Database.Database;

export function initDatabase(): Database.Database {
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.exec(SCHEMA);
  logger.info('Database', `SQLite database initialized at ${DB_PATH}`);
  return db;
}

export function getDatabase(): Database.Database {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    logger.info('Database', 'Database connection closed');
  }
}

// ============================================================
// License queries
// ============================================================

export interface LicenseRow {
  id: string;
  stripe_payment_intent_id: string | null;
  stripe_customer_id: string | null;
  licensee_email: string;
  licensee_name: string | null;
  license_key: string;
  type: string;
  features: string;
  status: string;
  issued_at: string;
  revoked_at: string | null;
  created_at: string;
}

export function insertLicense(license: {
  id: string;
  stripePaymentIntentId: string | null;
  stripeCustomerId: string | null;
  licenseeEmail: string;
  licenseeName: string | null;
  licenseKey: string;
  type: string;
  features: string[];
  issuedAt: string;
}): void {
  const stmt = getDatabase().prepare(`
    INSERT INTO licenses (id, stripe_payment_intent_id, stripe_customer_id, licensee_email, licensee_name, license_key, type, features, issued_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    license.id,
    license.stripePaymentIntentId,
    license.stripeCustomerId,
    license.licenseeEmail,
    license.licenseeName,
    license.licenseKey,
    license.type,
    JSON.stringify(license.features),
    license.issuedAt,
  );
}

export function findLicenseByPaymentIntent(paymentIntentId: string): LicenseRow | undefined {
  const stmt = getDatabase().prepare('SELECT * FROM licenses WHERE stripe_payment_intent_id = ?');
  return stmt.get(paymentIntentId) as LicenseRow | undefined;
}

export function findLicenseById(id: string): LicenseRow | undefined {
  const stmt = getDatabase().prepare('SELECT * FROM licenses WHERE id = ?');
  return stmt.get(id) as LicenseRow | undefined;
}

export function listLicenses(options: {
  page: number;
  limit: number;
  status?: string;
  email?: string;
}): { data: LicenseRow[]; total: number } {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (options.status) {
    conditions.push('status = ?');
    params.push(options.status);
  }
  if (options.email) {
    conditions.push('licensee_email LIKE ?');
    params.push(`%${options.email}%`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (options.page - 1) * options.limit;

  const countStmt = getDatabase().prepare(`SELECT COUNT(*) as count FROM licenses ${where}`);
  const countResult = countStmt.get(...params) as { count: number };

  const dataStmt = getDatabase().prepare(
    `SELECT * FROM licenses ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  );
  const data = dataStmt.all(...params, options.limit, offset) as LicenseRow[];

  return { data, total: countResult.count };
}

export function revokeLicense(id: string): boolean {
  const stmt = getDatabase().prepare(
    `UPDATE licenses SET status = 'revoked', revoked_at = datetime('now') WHERE id = ? AND status = 'active'`,
  );
  const result = stmt.run(id);
  return result.changes > 0;
}

export function logEmail(
  licenseId: string,
  toEmail: string,
  subject: string,
  status: 'sent' | 'failed',
  errorMessage?: string,
): void {
  const stmt = getDatabase().prepare(`
    INSERT INTO email_log (license_id, to_email, subject, status, error_message)
    VALUES (?, ?, ?, ?, ?)
  `);
  stmt.run(licenseId, toEmail, subject, status, errorMessage || null);
}
