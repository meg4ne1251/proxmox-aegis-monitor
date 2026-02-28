// license-server/src/db/schema.ts

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS licenses (
    id TEXT PRIMARY KEY,
    stripe_payment_intent_id TEXT UNIQUE,
    stripe_customer_id TEXT,
    licensee_email TEXT NOT NULL,
    licensee_name TEXT,
    license_key TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL DEFAULT 'pro',
    features TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    issued_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS email_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    license_id TEXT NOT NULL REFERENCES licenses(id),
    to_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL,
    error_message TEXT,
    sent_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_licenses_email ON licenses(licensee_email);
CREATE INDEX IF NOT EXISTS idx_licenses_stripe_pi ON licenses(stripe_payment_intent_id);
CREATE INDEX IF NOT EXISTS idx_email_log_license_id ON email_log(license_id);
`;
