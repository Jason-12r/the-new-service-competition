import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'app.sqlite');

export function openDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

export function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      username TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS template_versions (
      id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL,
      version TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      input_json TEXT NOT NULL,
      output_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS merchants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tier TEXT NOT NULL,
      status TEXT NOT NULL,
      score REAL NOT NULL,
      story TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      contact_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      logo_url TEXT NOT NULL DEFAULT '',
      cover_urls_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      merchant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      list_price REAL NOT NULL,
      stock INTEGER NOT NULL,
      brand TEXT NOT NULL,
      description TEXT NOT NULL,
      specs_json TEXT NOT NULL,
      image_urls_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      config_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS favorites (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '全部内容',
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      published_at TEXT NOT NULL,
      tags TEXT NOT NULL,
      excerpt TEXT NOT NULL,
      content_html TEXT NOT NULL,
      source_url TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS analytics_events (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT NOT NULL,
      path TEXT NOT NULL,
      platform TEXT NOT NULL,
      status TEXT NOT NULL,
      meta_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      identifier TEXT NOT NULL,
      token TEXT NOT NULL,
      status TEXT NOT NULL, -- CREATED | USED | EXPIRED
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      job_id TEXT NOT NULL,
      agent TEXT NOT NULL, -- StrategyAgent | ContentGenerationAgent | PlatformAdaptationAgent | GrowthSuggestionAgent | OptimizationAgent
      input_json TEXT NOT NULL,
      output_json TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT NOT NULL,
      status TEXT NOT NULL, -- SUCCESS | ERROR
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS growth_plans (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      merchant_id TEXT,
      job_id TEXT,
      title TEXT NOT NULL,
      plan_json TEXT NOT NULL, -- steps/actions for private-domain growth
      status TEXT NOT NULL, -- DRAFT | ACTIVE | COMPLETED | ARCHIVED
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE SET NULL,
      FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS merchant_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      merchant_id TEXT NOT NULL,
      profile_json TEXT NOT NULL, -- preferences + history summary
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, merchant_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ab_tests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      template_id TEXT NOT NULL,
      base_version_id TEXT,
      base_version_label TEXT NOT NULL,
      draft_version_label TEXT NOT NULL,
      models_json TEXT NOT NULL,
      results_json TEXT NOT NULL,
      diff_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Lightweight column migrations (SQLite)
  const favCols = db.prepare("PRAGMA table_info('favorites')").all();
  const hasCategory = favCols.some((c) => c.name === 'category');
  if (!hasCategory) {
    db.exec("ALTER TABLE favorites ADD COLUMN category TEXT NOT NULL DEFAULT '全部内容'");
  }

  const mchCols = db.prepare("PRAGMA table_info('merchants')").all();
  const ensureCol = (name, ddl) => {
    if (!mchCols.some((c) => c.name === name)) db.exec(ddl);
  };
  ensureCol('subtitle', "ALTER TABLE merchants ADD COLUMN subtitle TEXT NOT NULL DEFAULT ''");
  ensureCol('contact_name', "ALTER TABLE merchants ADD COLUMN contact_name TEXT NOT NULL DEFAULT ''");
  ensureCol('phone', "ALTER TABLE merchants ADD COLUMN phone TEXT NOT NULL DEFAULT ''");
  ensureCol('address', "ALTER TABLE merchants ADD COLUMN address TEXT NOT NULL DEFAULT ''");
  ensureCol('logo_url', "ALTER TABLE merchants ADD COLUMN logo_url TEXT NOT NULL DEFAULT ''");
  ensureCol('cover_urls_json', "ALTER TABLE merchants ADD COLUMN cover_urls_json TEXT NOT NULL DEFAULT '[]'");

  const prdCols = db.prepare("PRAGMA table_info('products')").all();
  if (!prdCols.some((c) => c.name === 'image_urls_json')) {
    db.exec("ALTER TABLE products ADD COLUMN image_urls_json TEXT NOT NULL DEFAULT '[]'");
  }
}
