import express from 'express';
import cors from 'cors';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { openDb, migrate } from './db.mjs';
import { authMiddleware, hashPassword, signToken, verifyPassword } from './auth.mjs';

const PORT = Number(process.env.PORT || 5174);
const app = express();
const db = openDb();
migrate(db);

app.use(
  cors({
    origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/],
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

function toCsv(rows, columns) {
  const header = columns.map((c) => c.header).join(',');
  const lines = rows.map((r) =>
    columns
      .map((c) => {
        const raw = typeof c.value === 'function' ? c.value(r) : r[c.value];
        const s = raw === null || raw === undefined ? '' : String(raw);
        const escaped = s.replace(/"/g, '""');
        return /[",\n]/.test(escaped) ? `"${escaped}"` : escaped;
      })
      .join(',')
  );
  return [header, ...lines].join('\n');
}

function clampInt(v, { min, max, fallback }) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function estimateTokens(text) {
  // crude estimate: ~4 chars/token for zh+en mix; keep deterministic
  const len = (text || '').length;
  return Math.max(1, Math.round(len / 4));
}

function diffLines(base, draft) {
  const a = (base || '').replace(/\r\n/g, '\n').split('\n');
  const b = (draft || '').replace(/\r\n/g, '\n').split('\n');
  const max = Math.max(a.length, b.length);
  const out = [];
  let lineNo = 1;
  for (let i = 0; i < max; i++) {
    const left = a[i];
    const right = b[i];
    if (left === right) {
      if (left !== undefined) out.push({ type: 'context', line: lineNo++, text: left });
      continue;
    }
    if (left !== undefined) out.push({ type: 'removed', line: lineNo, text: left });
    if (right !== undefined) out.push({ type: 'added', line: lineNo, text: right });
    lineNo++;
  }
  // compact: keep head/tail if huge
  if (out.length > 120) {
    return [
      ...out.slice(0, 50),
      { type: 'ellipsis', line: null, text: '...' },
      ...out.slice(-50),
    ];
  }
  return out;
}

app.get('/health', (_req, res) => res.json({ ok: true }));

// --- Auth ---
app.post('/api/auth/register', (req, res) => {
  const schema = z.object({
    email: z.string().email().optional(),
    username: z.string().min(2).max(50),
    password: z.string().min(6).max(200),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const { email, username, password } = parsed.data;

  const existing = db
    .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
    .get(username, email || null);
  if (existing) return res.status(409).json({ error: 'USER_EXISTS' });

  const now = new Date().toISOString();
  const userId = `usr_${nanoid(10)}`;
  const password_hash = hashPassword(password);
  db.prepare(
    'INSERT INTO users (id, email, username, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(userId, email || null, username, password_hash, now);

  const token = signToken({ sub: userId });
  return res.json({ token, user: { id: userId, email: email || null, username, created_at: now } });
});

app.post('/api/auth/login', (req, res) => {
  const schema = z.object({
    identifier: z.string().min(2),
    password: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const { identifier, password } = parsed.data;

  const user = db
    .prepare('SELECT id, email, username, password_hash, created_at FROM users WHERE username = ? OR email = ?')
    .get(identifier, identifier);
  if (!user) return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
  if (!verifyPassword(password, user.password_hash)) return res.status(401).json({ error: 'INVALID_CREDENTIALS' });

  const token = signToken({ sub: user.id });
  // best-effort analytics
  try {
    db.prepare(
      'INSERT INTO analytics_events (id, user_id, name, path, platform, status, meta_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(`ev_${nanoid(12)}`, user.id, 'auth_login', '/api/auth/login', 'Web', 'SUCCESS', JSON.stringify({ identifier }), new Date().toISOString());
  } catch {
    // ignore
  }
  return res.json({ token, user: { id: user.id, email: user.email, username: user.username, created_at: user.created_at } });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const schema = z.object({
    identifier: z.string().min(2).max(200),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const { identifier } = parsed.data;

  const user = db
    .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
    .get(identifier, identifier);

  const now = new Date();
  const created_at = now.toISOString();
  const expires_at = new Date(now.getTime() + 30 * 60 * 1000).toISOString();
  const token = `rst_${nanoid(20)}`;
  const id = `pr_${nanoid(12)}`;
  db.prepare(
    'INSERT INTO password_resets (id, user_id, identifier, token, status, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, user?.id || null, identifier, token, 'CREATED', created_at, expires_at);

  // No email sending in demo; return token so UI can show actionable result
  return res.json({ ok: true, reset: { id, token, expires_at } });
});

// Public docs/legal content (kept server-side for strict separation)
app.get('/api/legal/terms', (_req, res) => {
  return res.json({
    title: '服务条款',
    updated_at: '2026-03-17',
    content:
      '本系统为演示环境。您在此产生的数据仅用于本地演示与功能验证。\n\n- 禁止用于生产环境\n- 不保证可用性与数据持久\n- 如需商用请联系管理员\n',
  });
});

app.get('/api/legal/privacy', (_req, res) => {
  return res.json({
    title: '隐私政策',
    updated_at: '2026-03-17',
    content:
      '本系统仅在本地数据库中保存必要数据（账号、任务、模板、埋点事件等）以支持功能。\n\n- 不会向第三方上传\n- 可通过删除 data/app.sqlite 清空\n',
  });
});

// --- Authed routes ---
const requireAuth = authMiddleware(db);

app.get('/api/me', requireAuth, (req, res) => res.json({ user: req.user }));

app.get('/api/docs', requireAuth, (_req, res) => {
  return res.json({
    title: '文档中心',
    updated_at: '2026-03-17',
    sections: [
      {
        id: 'quickstart',
        heading: '快速开始',
        body: '1) 登录 demo/demo123456\n2) 工作台创建任务\n3) 结果实验室查看/编辑/导出\n4) 资产库收藏与分类\n',
      },
      {
        id: 'api',
        heading: 'API 说明（节选）',
        body:
          '- /api/jobs：创建与查询任务\n- /api/favorites：收藏 CRUD\n- /api/templates：Prompt 模板与版本\n- /api/analytics/*：埋点与分析\n',
      },
      {
        id: 'data',
        heading: '数据与重置',
        body: '数据默认保存在 backend/data/app.sqlite。执行 seed 可重置演示数据。',
      },
    ],
  });
});

app.get('/api/notifications', requireAuth, (req, res) => {
  // Derive notifications from analytics events for deterministic demo behavior
  const rows = db
    .prepare(
      'SELECT id, name, path, status, meta_json, created_at FROM analytics_events WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
    )
    .all(req.user.id);
  const items = rows.map((r) => {
    let meta = {};
    try {
      meta = JSON.parse(r.meta_json || '{}');
    } catch {
      meta = {};
    }
    const title = r.name === 'auth_login' ? '登录成功' : r.name === 'page_view' ? '页面访问' : '用户操作';
    const body = `${r.name} · ${r.status} · ${r.path}`;
    return { id: r.id, title, body, meta, created_at: r.created_at };
  });
  return res.json({ items });
});

// Templates + versions
app.get('/api/templates', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM templates ORDER BY updated_at DESC').all();
  return res.json({ templates: rows });
});

app.post('/api/templates', requireAuth, (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(200),
    description: z.string().min(0).max(500),
    content: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const now = new Date().toISOString();
  const id = `tpl_${nanoid(10)}`;
  db.prepare('INSERT INTO templates (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, parsed.data.name, parsed.data.description, now, now);
  db.prepare('INSERT INTO template_versions (id, template_id, version, content, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(`tver_${nanoid(10)}`, id, 'v1.0.0', parsed.data.content, now);
  return res.json({ id });
});

app.get('/api/templates/:id/versions', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT id, template_id, version, content, created_at FROM template_versions WHERE template_id = ? ORDER BY created_at DESC')
    .all(req.params.id);
  return res.json({ versions: rows });
});

app.post('/api/abtests/run', requireAuth, (req, res) => {
  const schema = z.object({
    template_id: z.string().min(1),
    base_version_id: z.string().optional(),
    base_version_label: z.string().min(1).max(40).default('v2.3.0'),
    draft_version_label: z.string().min(1).max(40).default('v2.4.0-draft'),
    draft_content: z.string().min(1),
    models: z.array(z.string().min(1).max(80)).min(1).max(5),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });

  const tpl = db.prepare('SELECT id FROM templates WHERE id = ?').get(parsed.data.template_id);
  if (!tpl) return res.status(404).json({ error: 'NOT_FOUND' });

  let baseContent = '';
  let baseVersionId = parsed.data.base_version_id || null;
  if (baseVersionId) {
    const row = db
      .prepare('SELECT content FROM template_versions WHERE id = ? AND template_id = ?')
      .get(baseVersionId, parsed.data.template_id);
    if (!row) return res.status(404).json({ error: 'BASE_VERSION_NOT_FOUND' });
    baseContent = row.content;
  } else {
    const row = db
      .prepare('SELECT id, content FROM template_versions WHERE template_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(parsed.data.template_id);
    baseVersionId = row?.id || null;
    baseContent = row?.content || '';
  }

  const started = Date.now();
  const results = parsed.data.models.map((m, idx) => {
    const tweak =
      idx === 0 ? '（更严格结构）' : idx === 1 ? '（更自然语气）' : '（更精简要点）';
    const output = `${tweak}\n${parsed.data.draft_content}`.slice(0, 12000);
    const tokens = estimateTokens(output);
    const ms = 650 + idx * 180;
    return { model: m, tokens, elapsed_ms: ms, output };
  });
  const elapsed = Date.now() - started;
  const avgTokens = Math.round(results.reduce((a, b) => a + b.tokens, 0) / results.length);
  const etaSeconds = Math.max(1, Math.round(results.reduce((a, b) => a + b.elapsed_ms, 0) / results.length / 1000));

  const diff = diffLines(baseContent, parsed.data.draft_content);

  const id = `abt_${nanoid(10)}`;
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO ab_tests (id, user_id, template_id, base_version_id, base_version_label, draft_version_label, models_json, results_json, diff_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    req.user.id,
    parsed.data.template_id,
    baseVersionId,
    parsed.data.base_version_label,
    parsed.data.draft_version_label,
    JSON.stringify(parsed.data.models),
    JSON.stringify(results),
    JSON.stringify(diff),
    now
  );

  return res.json({
    id,
    base_version_label: parsed.data.base_version_label,
    draft_version_label: parsed.data.draft_version_label,
    avg_tokens: avgTokens,
    eta_seconds: etaSeconds,
    results,
    diff,
    total_elapsed_ms: elapsed,
  });
});

app.post('/api/templates/:id/versions', requireAuth, (req, res) => {
  const schema = z.object({
    version: z.string().min(1).max(40),
    content: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const now = new Date().toISOString();
  const tpl = db.prepare('SELECT id FROM templates WHERE id = ?').get(req.params.id);
  if (!tpl) return res.status(404).json({ error: 'NOT_FOUND' });
  db.prepare('INSERT INTO template_versions (id, template_id, version, content, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(`tver_${nanoid(10)}`, req.params.id, parsed.data.version, parsed.data.content, now);
  db.prepare('UPDATE templates SET updated_at = ? WHERE id = ?').run(now, req.params.id);
  return res.json({ ok: true });
});

// Jobs/tasks
app.get('/api/jobs', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT id, name, status, created_at, updated_at FROM jobs WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user.id);
  return res.json({ jobs: rows });
});

app.get('/api/jobs/archive', requireAuth, (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const status = (req.query.status || '').toString().trim(); // completed | cancelled | closed | all
  const start = (req.query.start || '').toString().trim(); // ISO or yyyy-mm-dd
  const end = (req.query.end || '').toString().trim();
  const page = clampInt(req.query.page, { min: 1, max: 9999, fallback: 1 });
  const pageSize = clampInt(req.query.pageSize, { min: 1, max: 100, fallback: 20 });
  const offset = (page - 1) * pageSize;

  const params = [req.user.id];
  let where = 'WHERE user_id = ?';
  if (q) {
    where += ' AND (id LIKE ? OR name LIKE ?)';
    params.push(`%${q}%`, `%${q}%`);
  }
  if (status && status !== 'all') {
    where += ' AND status = ?';
    params.push(status);
  }
  if (start) {
    where += ' AND updated_at >= ?';
    params.push(start.length === 10 ? `${start}T00:00:00.000Z` : start);
  }
  if (end) {
    where += ' AND updated_at <= ?';
    params.push(end.length === 10 ? `${end}T23:59:59.999Z` : end);
  }

  const total = db.prepare(`SELECT COUNT(*) as cnt FROM jobs ${where}`).get(...params).cnt;
  const rows = db
    .prepare(
      `SELECT id, name, status, updated_at
       FROM jobs
       ${where}
       ORDER BY updated_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset);

  // derive fields required by _8 page without changing DB schema
  const owner = req.user.username || 'demo';
  const priorities = ['紧急', '高', '中', '普通'];
  const priorityColors = {
    紧急: { bg: 'red', text: 'red-400', border: 'red-500/20' },
    高: { bg: 'yellow', text: 'yellow-400', border: 'yellow-500/20' },
    中: { bg: 'slate', text: 'slate-400', border: 'slate-500/20' },
    普通: { bg: 'blue', text: 'blue-400', border: 'blue-500/20' },
  };
  const mapped = rows.map((r) => {
    const h = Array.from(r.id).reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const pr = priorities[h % priorities.length];
    return {
      task_no: `#${r.id.replace(/^job_/, 'TASK-').toUpperCase()}`,
      title: r.name,
      owner,
      owner_initial: owner.slice(0, 1).toUpperCase(),
      priority: pr,
      priority_style: priorityColors[pr],
      completed_at: r.updated_at,
      status: r.status,
    };
  });

  return res.json({ page, pageSize, total, items: mapped });
});

app.get('/api/jobs/archive.csv', requireAuth, (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const status = (req.query.status || '').toString().trim();
  const start = (req.query.start || '').toString().trim();
  const end = (req.query.end || '').toString().trim();

  const params = [req.user.id];
  let where = 'WHERE user_id = ?';
  if (q) {
    where += ' AND (id LIKE ? OR name LIKE ?)';
    params.push(`%${q}%`, `%${q}%`);
  }
  if (status && status !== 'all') {
    where += ' AND status = ?';
    params.push(status);
  }
  if (start) {
    where += ' AND updated_at >= ?';
    params.push(start.length === 10 ? `${start}T00:00:00.000Z` : start);
  }
  if (end) {
    where += ' AND updated_at <= ?';
    params.push(end.length === 10 ? `${end}T23:59:59.999Z` : end);
  }

  const rows = db.prepare(`SELECT id, name, status, updated_at FROM jobs ${where} ORDER BY updated_at DESC LIMIT 2000`).all(...params);
  const csv = toCsv(rows, [
    { header: 'task_id', value: 'id' },
    { header: 'title', value: 'name' },
    { header: 'status', value: 'status' },
    { header: 'completed_at', value: 'updated_at' },
  ]);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="jobs-archive.csv"');
  return res.send(csv);
});

app.get('/api/dashboard/overview', requireAuth, (req, res) => {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const startIso = start.toISOString();

  const generatedToday = db
    .prepare("SELECT COUNT(*) as cnt FROM jobs WHERE user_id = ? AND created_at >= ?")
    .get(req.user.id, startIso).cnt;

  const totalJobs = db.prepare('SELECT COUNT(*) as cnt FROM jobs WHERE user_id = ?').get(req.user.id).cnt;

  // Distribution totals from jobs input.platforms (best effort)
  const jobInputs = db
    .prepare('SELECT input_json FROM jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 500')
    .all(req.user.id);
  const platformCounts = new Map();
  for (const r of jobInputs) {
    try {
      const input = JSON.parse(r.input_json);
      const platforms = Array.isArray(input.platforms) ? input.platforms : [];
      for (const p of platforms) {
        const key = String(p);
        platformCounts.set(key, (platformCounts.get(key) || 0) + 1);
      }
    } catch {
      // ignore
    }
  }
  const dist = Array.from(platformCounts.entries())
    .map(([platform, cnt]) => ({ platform, cnt }))
    .sort((a, b) => b.cnt - a.cnt);

  const recentJobs = db
    .prepare('SELECT id, name, status, created_at FROM jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
    .all(req.user.id);

  // Average "engagement" proxy from analytics summary (24h)
  const summary24h = db
    .prepare("SELECT COUNT(*) as total, COUNT(DISTINCT COALESCE(user_id,'anon')) as uv FROM analytics_events WHERE created_at >= datetime('now','-1 day')")
    .get();
  const avgEngagement = summary24h.uv ? Math.round(summary24h.total / summary24h.uv) : 0;

  // AI conversion efficiency proxy: completed jobs / total jobs
  const completed = db.prepare("SELECT COUNT(*) as cnt FROM jobs WHERE user_id = ? AND status = 'completed'").get(req.user.id).cnt;
  const efficiency = totalJobs ? completed / totalJobs : 0;

  return res.json({
    generatedToday,
    totalDistributed: totalJobs, // proxy; can be replaced by real delivery logs later
    avgEngagement,
    efficiency, // 0..1
    distribution: dist,
    recentJobs,
  });
});

app.get('/api/dashboard/trend', requireAuth, (req, res) => {
  const days = clampInt(req.query.days, { min: 1, max: 90, fallback: 7 });
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  since.setHours(0, 0, 0, 0);
  const sinceIso = since.toISOString();

  const rows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day, COUNT(*) as cnt
       FROM jobs
       WHERE user_id = ? AND created_at >= ?
       GROUP BY day
       ORDER BY day ASC`
    )
    .all(req.user.id, sinceIso);

  const map = new Map(rows.map((r) => [r.day, r.cnt]));
  const series = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    series.push({ day: key, cnt: map.get(key) || 0 });
  }
  return res.json({ days, series });
});

app.get('/api/search', requireAuth, (req, res) => {
  const q = (req.query.q || '').toString().trim();
  if (!q) return res.json({ q: '', results: { jobs: [], templates: [], favorites: [], merchants: [], products: [] } });
  const like = `%${q}%`;

  const jobs = db
    .prepare('SELECT id, name, status, created_at FROM jobs WHERE user_id = ? AND name LIKE ? ORDER BY created_at DESC LIMIT 10')
    .all(req.user.id, like);
  const templates = db
    .prepare('SELECT id, name, description, updated_at FROM templates WHERE name LIKE ? OR description LIKE ? ORDER BY updated_at DESC LIMIT 10')
    .all(like, like);
  const favorites = db
    .prepare('SELECT id, title, author, created_at FROM favorites WHERE user_id = ? AND (title LIKE ? OR author LIKE ?) ORDER BY created_at DESC LIMIT 10')
    .all(req.user.id, like, like);
  const merchants = db
    .prepare('SELECT id, name, tier, status FROM merchants WHERE name LIKE ? ORDER BY updated_at DESC LIMIT 10')
    .all(like);
  const products = db
    .prepare('SELECT id, name, category, brand FROM products WHERE name LIKE ? OR category LIKE ? OR brand LIKE ? ORDER BY updated_at DESC LIMIT 10')
    .all(like, like, like);

  return res.json({ q, results: { jobs, templates, favorites, merchants, products } });
});

app.post('/api/jobs', requireAuth, (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(200),
    input: z.record(z.any()),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const now = new Date().toISOString();
  const id = `job_${nanoid(10)}`;
  db.prepare(
    'INSERT INTO jobs (id, user_id, name, status, input_json, output_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, req.user.id, parsed.data.name, 'running', JSON.stringify(parsed.data.input), null, now, now);
  // Multi-agent pipeline (deterministic demo, but fully persisted + queryable)
  const input = parsed.data.input || {};
  const merchant = String(input.merchant || '').trim();
  const goods = String(input.goods || '').trim();
  const campaign = String(input.campaign || '').trim();
  const style = String(input.style || '').trim();
  const audience = String(input.audience || '').trim();
  const goal = String(input.goal || '').trim();
  const platforms = Array.isArray(input.platforms) ? input.platforms.map((x) => String(x)) : [];
  const note = String(input.note || '').trim();

  const startedAt = Date.now();
  const runAgent = (agent, inObj, outObj) => {
    const t0 = Date.now();
    const t1 = t0 + 120 + Math.floor(Math.random() * 120); // deterministic-ish enough for demo
    db.prepare(
      'INSERT INTO agent_runs (id, user_id, job_id, agent, input_json, output_json, started_at, finished_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      `ar_${nanoid(12)}`,
      req.user.id,
      id,
      agent,
      JSON.stringify(inObj || {}),
      JSON.stringify(outObj || {}),
      new Date(t0).toISOString(),
      new Date(t1).toISOString(),
      'SUCCESS'
    );
    return { started_at: new Date(t0).toISOString(), finished_at: new Date(t1).toISOString(), output: outObj };
  };

  const strategy = runAgent(
    'StrategyAgent',
    { merchant, goods, campaign, audience, goal, note },
    {
      goal_breakdown: [
        goal || '拉新',
        '促活',
        '转化',
        '复购',
      ].slice(0, 3),
      selling_points: [
        `围绕「${goods || '新品'}」提炼 3 个高频卖点`,
        `结合「${audience || '目标人群'}」的痛点与场景`,
        `用「${style || '自然'}」语气降低广告感`,
      ],
      strategy_summary: `本次以「${goal || '拉新'}」为主目标，建议先做预热→主推→复购提醒三段节奏，并在文案中加入私域承接动作（加企微/进群）。`,
      cadence: ['预热（T-3）', '爆发（T-0）', '复购（T+3）'],
    }
  );

  const content = runAgent(
    'ContentGenerationAgent',
    { style, note, selling_points: strategy.output.selling_points },
    {
      versions: {
        standard: `【${goods || '新品'}】${style ? `（${style}）` : ''}\n${note ? `\n${note}\n` : ''}核心卖点：\n- ${strategy.output.selling_points.join('\n- ')}\n\n评论区回复「想要」领取福利/链接。`,
        promo: `限时活动：${campaign || '本周福利'}\n到手更划算，库存有限，先到先得。\n\n私域福利：加企微/进群可领专属券。`,
        seed: `最近真的被问爆：${goods || '这个新品'}到底值不值？\n我先说结论：适合${audience || '多数人'}，重点是「${strategy.output.selling_points[0]}」。`,
        boss: `我这次就想把${goods || '新品'}做成爆款。\n你们照这个节奏发：预热→主推→复购，私域一定要承接住。`,
      },
    }
  );

  const adapt = runAgent(
    'PlatformAdaptationAgent',
    { platforms, base: content.output.versions },
    {
      drafts: [
        {
          platform: '小红书',
          version: 'v1',
          tokens: estimateTokens(content.output.versions.seed),
          content: `标题：${goods || '新品'}｜${strategy.output.selling_points[1]}\n\n${content.output.versions.seed}\n\n#新品 #种草 #${merchant || '店铺'}`,
        },
        {
          platform: '朋友圈',
          version: 'v1',
          tokens: estimateTokens(content.output.versions.standard),
          content: `${merchant || ''} ${goods || '新品'}\n${content.output.versions.standard}\n\n（需要链接/福利私聊我）`,
        },
        {
          platform: '抖音',
          version: 'v1',
          tokens: estimateTokens(content.output.versions.promo),
          content: `【口播脚本】\n1）一句话痛点：${audience || '你'}是不是也…\n2）抛卖点：${strategy.output.selling_points.join('；')}\n3）给福利：${content.output.versions.promo}\n4）收口：评论区/私信/进群领取`,
        },
      ],
    }
  );

  const growth = runAgent(
    'GrowthSuggestionAgent',
    { goal, cadence: strategy.output.cadence },
    {
      suggestions: [
        { type: '拉新', action: '公域内容结尾加“进群/加企微领券”', why: '提高承接率', channel: '小红书/抖音' },
        { type: '促活', action: '社群预热：每日 1 条“进度+福利”', why: '提高到场', channel: '社群/企微' },
        { type: '复购', action: '活动后 3 天：老客专属复购提醒', why: '提升复购', channel: '企微/朋友圈' },
      ],
      next_steps: ['生成社群通知话术', '生成企微触达话术', '生成复购提醒模板'],
    }
  );

  const optimize = runAgent(
    'OptimizationAgent',
    { signals: ['copy', 'export', 'feedback'], history_hint: 'cold_start' },
    {
      tips: [
        '如果点击复制多但反馈“太长”，下一轮自动缩短 20%',
        '如果“老板口吻”版本被收藏，将提高该口吻权重',
        '平台使用分布会影响默认勾选平台',
      ],
      ab_hypotheses: [
        { name: '标题更直接', metric: '复制率', expected: '+5%' },
        { name: '福利前置', metric: '转化率', expected: '+3%' },
      ],
    }
  );

  const output = {
    drafts: adapt.output.drafts,
    logs: [
      `[pipeline] StrategyAgent -> ContentGenerationAgent -> PlatformAdaptationAgent -> GrowthSuggestionAgent -> OptimizationAgent`,
      `[pipeline] elapsed_ms=${Date.now() - startedAt}`,
    ],
    stages: {
      strategy: strategy.output,
      content_versions: content.output.versions,
      platform_adaptation: { platforms: adapt.output.drafts.map((d) => d.platform) },
      growth: growth.output,
      optimization: optimize.output,
    },
  };
  db.prepare('UPDATE jobs SET status = ?, output_json = ?, updated_at = ? WHERE id = ?')
    .run('completed', JSON.stringify(output), new Date().toISOString(), id);
  return res.json({ id });
});

app.get('/api/jobs/:id', requireAuth, (req, res) => {
  const row = db
    .prepare('SELECT * FROM jobs WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({
    job: {
      ...row,
      input: JSON.parse(row.input_json),
      output: row.output_json ? JSON.parse(row.output_json) : null,
    },
  });
});

app.get('/api/jobs/:id/stages', requireAuth, (req, res) => {
  const row = db
    .prepare('SELECT output_json FROM jobs WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' });
  const out = row.output_json ? JSON.parse(row.output_json) : null;
  return res.json({ stages: out?.stages || {}, drafts: out?.drafts || [] });
});

app.get('/api/agent-runs', requireAuth, (req, res) => {
  const job_id = (req.query.job_id || '').toString().trim();
  if (!job_id) return res.status(400).json({ error: 'VALIDATION', details: { job_id: 'required' } });
  const rows = db
    .prepare(
      'SELECT id, agent, input_json, output_json, started_at, finished_at, status FROM agent_runs WHERE user_id = ? AND job_id = ? ORDER BY started_at ASC'
    )
    .all(req.user.id, job_id);
  const items = rows.map((r) => ({
    id: r.id,
    agent: r.agent,
    input: JSON.parse(r.input_json || '{}'),
    output: JSON.parse(r.output_json || '{}'),
    started_at: r.started_at,
    finished_at: r.finished_at,
    status: r.status,
  }));
  return res.json({ items });
});

app.post('/api/growth/plans/from-job', requireAuth, (req, res) => {
  const schema = z.object({
    job_id: z.string().min(1),
    merchant_id: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const job = db.prepare('SELECT output_json, input_json FROM jobs WHERE id = ? AND user_id = ?').get(parsed.data.job_id, req.user.id);
  if (!job) return res.status(404).json({ error: 'NOT_FOUND' });
  const out = job.output_json ? JSON.parse(job.output_json) : {};
  const st = out.stages || {};
  const growth = st.growth || {};
  const input = job.input_json ? JSON.parse(job.input_json) : {};

  const now = new Date().toISOString();
  const id = `gp_${nanoid(10)}`;
  const title = `私域增长动作计划 · ${String(input.goods || '任务')}`;
  const plan = {
    job_id: parsed.data.job_id,
    merchant: input.merchant || '',
    goods: input.goods || '',
    goal: input.goal || '',
    cadence: st.strategy?.cadence || ['预热', '爆发', '复购'],
    actions: (growth.suggestions || []).map((s, idx) => ({
      id: `act_${idx + 1}`,
      type: s.type,
      channel: s.channel,
      action: s.action,
      why: s.why,
      status: 'TODO',
    })),
    created_at: now,
  };
  db.prepare(
    'INSERT INTO growth_plans (id, user_id, merchant_id, job_id, title, plan_json, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, req.user.id, parsed.data.merchant_id || null, parsed.data.job_id, title, JSON.stringify(plan), 'DRAFT', now, now);
  return res.json({ id, title, plan });
});

app.get('/api/profile/recommendations', requireAuth, (_req, res) => {
  // Derive lightweight preferences from recent analytics + recent jobs
  const ev = db
    .prepare('SELECT name, meta_json FROM analytics_events WHERE user_id = ? ORDER BY created_at DESC LIMIT 200')
    .all(_req.user.id);
  const platformHits = new Map();
  for (const e of ev) {
    try {
      const meta = JSON.parse(e.meta_json || '{}');
      const p = meta.platform_used || meta.platform || meta.target_platform;
      if (p) platformHits.set(p, (platformHits.get(p) || 0) + 1);
    } catch {
      // ignore
    }
  }
  const topPlatform = Array.from(platformHits.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '小红书';

  const lastJob = db
    .prepare('SELECT input_json FROM jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(_req.user.id);
  const lastInput = lastJob?.input_json ? JSON.parse(lastJob.input_json) : {};

  const rec = {
    defaults: {
      goal: lastInput.goal || '拉新',
      style: lastInput.style || '自然',
      audience: lastInput.audience || '年轻白领',
      platforms: Array.isArray(lastInput.platforms) && lastInput.platforms.length ? lastInput.platforms : [topPlatform, '朋友圈'],
    },
    reasons: [
      `基于最近使用行为：更常用的平台为「${topPlatform}」`,
      '基于最近一次任务输入：沿用目标/风格/人群以降低重复填写成本',
    ],
  };
  return res.json({ recommendations: rec });
});

app.put('/api/jobs/:id/output', requireAuth, (req, res) => {
  const schema = z.object({
    output: z.object({
      drafts: z.array(
        z.object({
          platform: z.string().min(1),
          version: z.string().min(1),
          tokens: z.number().optional(),
          content: z.string().min(0),
        })
      ),
      logs: z.array(z.string()).optional(),
    }),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const row = db
    .prepare('SELECT id FROM jobs WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' });
  db.prepare('UPDATE jobs SET output_json = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .run(JSON.stringify(parsed.data.output), new Date().toISOString(), req.params.id, req.user.id);
  return res.json({ ok: true });
});

app.post('/api/jobs/:id/regenerate', requireAuth, (req, res) => {
  const row = db
    .prepare('SELECT id, name, input_json FROM jobs WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' });
  const now = new Date().toISOString();
  const newId = `job_${nanoid(10)}`;
  db.prepare(
    'INSERT INTO jobs (id, user_id, name, status, input_json, output_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(newId, req.user.id, `${row.name} (regen)`, 'running', row.input_json, null, now, now);

  const inObj = JSON.parse(row.input_json || '{}');
  const output = {
    drafts: [
      { platform: '小红书', version: 'v1', tokens: 430, content: `（再生成）${String(inObj.goods || '新品')} 小红书种草文案 v1...` },
      { platform: '朋友圈', version: 'v1', tokens: 401, content: `（再生成）${String(inObj.goods || '新品')} 朋友圈文案 v1...` },
      { platform: '抖音', version: 'v1', tokens: 520, content: `（再生成）${String(inObj.goods || '新品')} 抖音口播脚本 v1...` }
    ],
    logs: [
      '[regen] INFO: Re-running pipeline with same inputs...',
      '[regen] SUCCESS: New drafts generated.'
    ],
    stages: {
      strategy: { strategy_summary: '（再生成）已基于相同输入重新规划节奏' },
      growth: { suggestions: [{ type: '复购', action: '再生成后建议复盘并二次触达', why: '提升复购', channel: '企微' }] },
    },
  };
  db.prepare('UPDATE jobs SET status = ?, output_json = ?, updated_at = ? WHERE id = ?')
    .run('completed', JSON.stringify(output), new Date().toISOString(), newId);

  return res.json({ id: newId });
});

// Merchants/products
app.get('/api/merchants', requireAuth, (_req, res) => {
  const q = (_req.query.q || '').toString().trim();
  const tier = (_req.query.tier || '').toString().trim(); // matches merchants.tier
  const status = (_req.query.status || '').toString().trim(); // ACTIVE | RISK | DISABLED | ...
  const page = clampInt(_req.query.page, { min: 1, max: 9999, fallback: 1 });
  const pageSize = clampInt(_req.query.pageSize, { min: 1, max: 100, fallback: 10 });
  const offset = (page - 1) * pageSize;

  const params = [];
  let where = 'WHERE 1=1';
  if (q) {
    where += ' AND name LIKE ?';
    params.push(`%${q}%`);
  }
  if (tier && tier !== '全部类别') {
    where += ' AND tier = ?';
    params.push(tier);
  }
  if (status && status !== '全部状态') {
    where += ' AND status = ?';
    params.push(status);
  }
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM merchants ${where}`).get(...params).cnt;
  const rows = db
    .prepare(`SELECT id, name, tier, status, score, updated_at FROM merchants ${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, offset);
  return res.json({ page, pageSize, total, merchants: rows });
});

app.get('/api/merchants/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM merchants WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ merchant: row });
});

app.post('/api/merchants', requireAuth, (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(200),
    tier: z.string().min(1).max(80),
    status: z.string().min(1).max(40).default('ACTIVE'),
    score: z.number().min(0).max(5).default(4.5),
    story: z.string().min(0).max(5000).default(''),
    subtitle: z.string().max(200).optional(),
    contact_name: z.string().max(120).optional(),
    phone: z.string().max(80).optional(),
    address: z.string().max(300).optional(),
    logo_url: z.string().max(2000).optional(),
    cover_urls: z.array(z.string().max(2000)).max(10).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const now = new Date().toISOString();
  const id = `mch_${nanoid(10)}`;
  db.prepare(
    'INSERT INTO merchants (id, name, tier, status, score, story, subtitle, contact_name, phone, address, logo_url, cover_urls_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    parsed.data.name,
    parsed.data.tier,
    parsed.data.status,
    parsed.data.score,
    parsed.data.story,
    parsed.data.subtitle || '',
    parsed.data.contact_name || '',
    parsed.data.phone || '',
    parsed.data.address || '',
    parsed.data.logo_url || '',
    JSON.stringify(parsed.data.cover_urls || []),
    now,
    now
  );
  return res.json({ id });
});

app.put('/api/merchants/:id', requireAuth, (req, res) => {
  const schema = z.object({
    story: z.string().min(0).max(5000),
    score: z.number().min(0).max(5),
    status: z.string().min(1).max(40),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const now = new Date().toISOString();
  const info = db.prepare('UPDATE merchants SET story = ?, score = ?, status = ?, updated_at = ? WHERE id = ?')
    .run(parsed.data.story, parsed.data.score, parsed.data.status, now, req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ ok: true });
});

app.put('/api/merchants/:id/details', requireAuth, (req, res) => {
  const schema = z.object({
    subtitle: z.string().max(200).optional(),
    contact_name: z.string().max(120).optional(),
    phone: z.string().max(80).optional(),
    address: z.string().max(300).optional(),
    logo_url: z.string().max(2000).optional(),
    cover_urls: z.array(z.string().max(2000)).max(10).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const existing = db.prepare('SELECT * FROM merchants WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'NOT_FOUND' });
  const now = new Date().toISOString();
  const cover = parsed.data.cover_urls ? JSON.stringify(parsed.data.cover_urls) : existing.cover_urls_json || '[]';
  const info = db.prepare(
    `UPDATE merchants
     SET subtitle = ?, contact_name = ?, phone = ?, address = ?, logo_url = ?, cover_urls_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    parsed.data.subtitle ?? existing.subtitle ?? '',
    parsed.data.contact_name ?? existing.contact_name ?? '',
    parsed.data.phone ?? existing.phone ?? '',
    parsed.data.address ?? existing.address ?? '',
    parsed.data.logo_url ?? existing.logo_url ?? '',
    cover,
    now,
    req.params.id
  );
  if (info.changes === 0) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ ok: true });
});

app.delete('/api/merchants/:id', requireAuth, (req, res) => {
  const info = db.prepare('DELETE FROM merchants WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ ok: true });
});

app.get('/api/merchants.csv', requireAuth, (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const tier = (req.query.tier || '').toString().trim();
  const status = (req.query.status || '').toString().trim();

  const params = [];
  let where = 'WHERE 1=1';
  if (q) {
    where += ' AND name LIKE ?';
    params.push(`%${q}%`);
  }
  if (tier && tier !== '全部类别') {
    where += ' AND tier = ?';
    params.push(tier);
  }
  if (status && status !== '全部状态') {
    where += ' AND status = ?';
    params.push(status);
  }
  const rows = db
    .prepare(`SELECT id, name, tier, status, score, updated_at FROM merchants ${where} ORDER BY updated_at DESC LIMIT 5000`)
    .all(...params);
  const csv = toCsv(rows, [
    { header: 'id', value: 'id' },
    { header: 'name', value: 'name' },
    { header: 'tier', value: 'tier' },
    { header: 'status', value: 'status' },
    { header: 'score', value: 'score' },
    { header: 'updated_at', value: 'updated_at' },
  ]);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="merchants.csv"');
  return res.send(csv);
});

app.get('/api/products', requireAuth, (req, res) => {
  const merchantId = req.query.merchant_id?.toString();
  const q = (req.query.q || '').toString().trim();
  const params = [];
  let where = 'WHERE 1=1';
  if (merchantId) {
    where += ' AND merchant_id = ?';
    params.push(merchantId);
  }
  if (q) {
    where += ' AND (name LIKE ? OR category LIKE ? OR brand LIKE ? OR id LIKE ?)';
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const rows = db.prepare(`SELECT * FROM products ${where} ORDER BY updated_at DESC`).all(...params);
  return res.json({
    products: rows.map((p) => ({
      ...p,
      specs: JSON.parse(p.specs_json),
      image_urls: JSON.parse(p.image_urls_json || '[]'),
    })),
  });
});

app.post('/api/products', requireAuth, (req, res) => {
  const schema = z.object({
    merchant_id: z.string().min(1),
    name: z.string().min(1).max(200),
    category: z.string().min(1).max(200),
    price: z.number().nonnegative(),
    list_price: z.number().nonnegative(),
    stock: z.number().int().nonnegative(),
    brand: z.string().min(1).max(200),
    description: z.string().min(0).max(5000),
    specs: z.record(z.any()).default({}),
    image_urls: z.array(z.string().max(2000)).max(12).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const now = new Date().toISOString();
  const id = `prd_${nanoid(10)}`;
  db.prepare(
    `INSERT INTO products
     (id, merchant_id, name, category, price, list_price, stock, brand, description, specs_json, image_urls_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    parsed.data.merchant_id,
    parsed.data.name,
    parsed.data.category,
    parsed.data.price,
    parsed.data.list_price,
    parsed.data.stock,
    parsed.data.brand,
    parsed.data.description,
    JSON.stringify(parsed.data.specs || {}),
    JSON.stringify(parsed.data.image_urls || []),
    now,
    now
  );
  return res.json({ id });
});

app.get('/api/products/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({
    product: {
      ...row,
      specs: JSON.parse(row.specs_json),
      image_urls: JSON.parse(row.image_urls_json || '[]'),
    },
  });
});

app.put('/api/products/:id', requireAuth, (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(200),
    category: z.string().min(1).max(200),
    price: z.number().nonnegative(),
    list_price: z.number().nonnegative(),
    stock: z.number().int().nonnegative(),
    brand: z.string().min(1).max(200),
    description: z.string().min(0).max(5000),
    specs: z.record(z.any()),
    image_urls: z.array(z.string().max(2000)).max(12).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT image_urls_json FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'NOT_FOUND' });
  const imageUrlsJson = parsed.data.image_urls ? JSON.stringify(parsed.data.image_urls) : existing.image_urls_json || '[]';
  const info = db.prepare(
    `UPDATE products
     SET name = ?, category = ?, price = ?, list_price = ?, stock = ?, brand = ?, description = ?, specs_json = ?, image_urls_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    parsed.data.name,
    parsed.data.category,
    parsed.data.price,
    parsed.data.list_price,
    parsed.data.stock,
    parsed.data.brand,
    parsed.data.description,
    JSON.stringify(parsed.data.specs),
    imageUrlsJson,
    now,
    req.params.id
  );
  if (info.changes === 0) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ ok: true });
});

app.put('/api/products/:id/media', requireAuth, (req, res) => {
  const schema = z.object({
    image_urls: z.array(z.string().max(2000)).max(12),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const info = db.prepare('UPDATE products SET image_urls_json = ?, updated_at = ? WHERE id = ?')
    .run(JSON.stringify(parsed.data.image_urls), new Date().toISOString(), req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ ok: true });
});

app.delete('/api/products/:id', requireAuth, (req, res) => {
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ ok: true });
});

app.get('/api/products/stats', requireAuth, (_req, res) => {
  const total = db.prepare('SELECT COUNT(*) as cnt FROM products').get().cnt;
  const lowStock = db.prepare('SELECT COUNT(*) as cnt FROM products WHERE stock <= 20').get().cnt;
  const pending = db.prepare("SELECT COUNT(*) as cnt FROM products WHERE stock BETWEEN 21 AND 50").get().cnt;
  const todaySales = db
    .prepare("SELECT COUNT(*) as cnt FROM analytics_events WHERE name = 'action' AND meta_json LIKE '%purchase%' AND created_at >= datetime('now','-1 day')")
    .get().cnt;
  return res.json({
    onSale: total,
    lowStock,
    pendingReview: pending,
    todaySalesAmount: 52400 + todaySales * 100, // deterministic demo baseline + events
  });
});

// Favorites
app.get('/api/favorites', requireAuth, (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const category = (req.query.category || '').toString().trim();
  const limit = Math.min(Number(req.query.limit || 100), 500);
  const params = [req.user.id];
  let where = 'WHERE user_id = ?';
  if (category && category !== '全部内容') {
    where += ' AND category = ?';
    params.push(category);
  }
  if (q) {
    where += ' AND (title LIKE ? OR author LIKE ? OR tags LIKE ?)';
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const rows = db
    .prepare(
      `SELECT id, category, title, author, published_at, tags, excerpt, source_url, created_at
       FROM favorites
       ${where}
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(...params, limit);
  return res.json({ favorites: rows.map(r => ({ ...r, tags: r.tags.split(',').filter(Boolean) })) });
});

app.get('/api/favorites/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM favorites WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ favorite: { ...row, tags: row.tags.split(',').filter(Boolean) } });
});

app.post('/api/favorites', requireAuth, (req, res) => {
  const schema = z.object({
    category: z.string().min(1).max(80).optional(),
    title: z.string().min(1).max(200),
    author: z.string().min(1).max(200),
    published_at: z.string().min(1).max(50),
    tags: z.array(z.string().min(1).max(50)),
    excerpt: z.string().min(0).max(1000),
    content_html: z.string().min(1),
    source_url: z.string().url(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const id = `fav_${nanoid(10)}`;
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO favorites (id, user_id, category, title, author, published_at, tags, excerpt, content_html, source_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    req.user.id,
    parsed.data.category || '全部内容',
    parsed.data.title,
    parsed.data.author,
    parsed.data.published_at,
    parsed.data.tags.join(','),
    parsed.data.excerpt,
    parsed.data.content_html,
    parsed.data.source_url,
    now
  );
  return res.json({ id });
});

app.post('/api/favorites/from-job-draft', requireAuth, (req, res) => {
  const schema = z.object({
    job_id: z.string().min(1),
    idx: z.number().int().min(0).max(20).default(0),
    category: z.string().min(1).max(40).default('任务文案'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const row = db.prepare('SELECT name, output_json FROM jobs WHERE id = ? AND user_id = ?').get(parsed.data.job_id, req.user.id);
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' });
  const out = row.output_json ? JSON.parse(row.output_json) : {};
  const drafts = out.drafts || [];
  const d = drafts[parsed.data.idx] || drafts[0];
  if (!d) return res.status(400).json({ error: 'NO_DRAFT' });
  const now = new Date().toISOString();
  const id = `fav_${nanoid(10)}`;
  const title = `${row.name} · ${d.platform} · ${d.version}`;
  const content_html = `<h3>${title}</h3><p>${String(d.content || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>`;
  const excerpt = String(d.content || '').slice(0, 120);
  db.prepare(
    'INSERT INTO favorites (id, user_id, category, title, author, published_at, tags, excerpt, content_html, source_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    req.user.id,
    parsed.data.category,
    title,
    req.user.username || 'system',
    now.slice(0, 10),
    JSON.stringify([d.platform, 'job_draft']),
    excerpt,
    content_html,
    `stitch://job/${parsed.data.job_id}?idx=${parsed.data.idx}`,
    now
  );
  return res.json({ id });
});

app.put('/api/favorites/:id', requireAuth, (req, res) => {
  const schema = z.object({
    category: z.string().min(1).max(80),
    title: z.string().min(1).max(200),
    author: z.string().min(1).max(200),
    published_at: z.string().min(1).max(50),
    tags: z.array(z.string().min(1).max(50)),
    excerpt: z.string().min(0).max(1000),
    content_html: z.string().min(1),
    source_url: z.string().url(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const info = db.prepare(
    `UPDATE favorites
     SET category = ?, title = ?, author = ?, published_at = ?, tags = ?, excerpt = ?, content_html = ?, source_url = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    parsed.data.category,
    parsed.data.title,
    parsed.data.author,
    parsed.data.published_at,
    parsed.data.tags.join(','),
    parsed.data.excerpt,
    parsed.data.content_html,
    parsed.data.source_url,
    req.params.id,
    req.user.id
  );
  if (info.changes === 0) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ ok: true });
});

app.delete('/api/favorites/:id', requireAuth, (req, res) => {
  const info = db.prepare('DELETE FROM favorites WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (info.changes === 0) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ ok: true });
});

app.post('/api/favorites/bulk-delete', requireAuth, (req, res) => {
  const schema = z.object({ ids: z.array(z.string().min(1)).min(1).max(200) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const stmt = db.prepare('DELETE FROM favorites WHERE id = ? AND user_id = ?');
  const tx = db.transaction((ids) => {
    let deleted = 0;
    for (const id of ids) {
      const info = stmt.run(id, req.user.id);
      deleted += info.changes;
    }
    return deleted;
  });
  const deleted = tx(parsed.data.ids);
  return res.json({ ok: true, deleted });
});

// Settings
app.get('/api/settings', requireAuth, (req, res) => {
  const row = db.prepare('SELECT json, updated_at FROM settings WHERE user_id = ?').get(req.user.id);
  if (!row) return res.json({ settings: null });
  return res.json({ settings: JSON.parse(row.json), updated_at: row.updated_at });
});

app.put('/api/settings', requireAuth, (req, res) => {
  const schema = z.record(z.any());
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION' });
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id FROM settings WHERE user_id = ?').get(req.user.id);
  if (!existing) {
    db.prepare('INSERT INTO settings (id, user_id, json, updated_at) VALUES (?, ?, ?, ?)')
      .run(`set_${nanoid(10)}`, req.user.id, JSON.stringify(parsed.data), now);
  } else {
    db.prepare('UPDATE settings SET json = ?, updated_at = ? WHERE user_id = ?')
      .run(JSON.stringify(parsed.data), now, req.user.id);
  }
  return res.json({ ok: true });
});

// Campaigns
app.get('/api/campaigns', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT id, name, status, created_at, updated_at FROM campaigns ORDER BY updated_at DESC').all();
  return res.json({ campaigns: rows });
});

app.post('/api/campaigns', requireAuth, (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(200),
    status: z.string().min(1).max(40),
    config: z.record(z.any()),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const now = new Date().toISOString();
  const id = `cmp_${nanoid(10)}`;
  db.prepare('INSERT INTO campaigns (id, name, status, config_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, parsed.data.name, parsed.data.status, JSON.stringify(parsed.data.config), now, now);
  return res.json({ id });
});

app.get('/api/campaigns/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ campaign: { ...row, config: JSON.parse(row.config_json) } });
});

app.put('/api/campaigns/:id', requireAuth, (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(200),
    status: z.string().min(1).max(40),
    config: z.record(z.any()),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
  const now = new Date().toISOString();
  const info = db.prepare('UPDATE campaigns SET name = ?, status = ?, config_json = ?, updated_at = ? WHERE id = ?')
    .run(parsed.data.name, parsed.data.status, JSON.stringify(parsed.data.config), now, req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ ok: true });
});

app.post('/api/campaigns/:id/publish', requireAuth, (req, res) => {
  const now = new Date().toISOString();
  const info = db.prepare('UPDATE campaigns SET status = ?, updated_at = ? WHERE id = ?')
    .run('PENDING_REVIEW', now, req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json({ ok: true });
});

app.get('/api/campaigns/:id/export.json', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' });
  const payload = { ...row, config: JSON.parse(row.config_json) };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${row.id}.json"`);
  return res.send(JSON.stringify(payload, null, 2));
});

// Analytics
app.post('/api/analytics/events', (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(200),
    path: z.string().min(1).max(500),
    platform: z.string().min(1).max(80),
    status: z.string().min(1).max(40),
    meta: z.record(z.any()).optional(),
    user_id: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION' });
  const id = `ev_${nanoid(12)}`;
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO analytics_events (id, user_id, name, path, platform, status, meta_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    parsed.data.user_id || null,
    parsed.data.name,
    parsed.data.path,
    parsed.data.platform,
    parsed.data.status,
    JSON.stringify(parsed.data.meta || {}),
    now
  );
  return res.json({ id });
});

app.get('/api/analytics/summary', requireAuth, (_req, res) => {
  const last24h = db
    .prepare("SELECT COUNT(*) as cnt FROM analytics_events WHERE created_at >= datetime('now','-1 day')")
    .get();
  const uv = db
    .prepare("SELECT COUNT(DISTINCT COALESCE(user_id, 'anon')) as cnt FROM analytics_events WHERE created_at >= datetime('now','-1 day')")
    .get();
  const failed = db
    .prepare("SELECT COUNT(*) as cnt FROM analytics_events WHERE status = 'FAILED' AND created_at >= datetime('now','-1 day')")
    .get();
  return res.json({
    totalEvents24h: last24h.cnt,
    uv24h: uv.cnt,
    failed24h: failed.cnt,
  });
});

app.get('/api/analytics/events', requireAuth, (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 500);
  const rows = db
    .prepare(
      `SELECT id, name, path, platform, status, meta_json, created_at, COALESCE(user_id, 'anon') as user_id
       FROM analytics_events
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit);
  return res.json({
    events: rows.map((r) => ({ ...r, meta: JSON.parse(r.meta_json) })),
  });
});

app.get('/api/analytics/insights', requireAuth, (req, res) => {
  const days = clampInt(req.query.days, { min: 1, max: 90, fallback: 7 });
  const sinceExpr = `-${days} day`;

  const total = db
    .prepare("SELECT COUNT(*) as total, COUNT(DISTINCT COALESCE(user_id,'anon')) as uv FROM analytics_events WHERE created_at >= datetime('now', ?)")
    .get(sinceExpr);

  const failed = db
    .prepare("SELECT COUNT(*) as cnt FROM analytics_events WHERE status = 'FAILED' AND created_at >= datetime('now', ?)")
    .get(sinceExpr).cnt;

  const platformRows = db
    .prepare("SELECT platform, COUNT(*) as cnt FROM analytics_events WHERE created_at >= datetime('now', ?) GROUP BY platform ORDER BY cnt DESC")
    .all(sinceExpr);
  const platformTotal = platformRows.reduce((a, b) => a + b.cnt, 0) || 1;
  const platformDistribution = platformRows.slice(0, 5).map((r) => ({
    platform: r.platform,
    pct: Math.round((r.cnt / platformTotal) * 100),
  }));

  // Trend: events per day
  const trend = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day, COUNT(*) as cnt
       FROM analytics_events
       WHERE created_at >= datetime('now', ?)
       GROUP BY day
       ORDER BY day ASC`
    )
    .all(sinceExpr);

  // conversion proxy: activated / base
  const base = db
    .prepare(
      `SELECT COUNT(DISTINCT COALESCE(user_id,'anon')) as cnt
       FROM analytics_events
       WHERE created_at >= datetime('now', ?)
         AND name = 'page_view'`
    )
    .get(sinceExpr).cnt;
  const activated = db
    .prepare(
      `SELECT COUNT(DISTINCT COALESCE(user_id,'anon')) as cnt
       FROM analytics_events
       WHERE created_at >= datetime('now', ?)
         AND name = 'auth_login'`
    )
    .get(sinceExpr).cnt;
  const conversionRate = base ? activated / base : 0;

  // avg "stay seconds" proxy from meta.duration_seconds if present; else heuristic
  const durRows = db
    .prepare(
      `SELECT meta_json FROM analytics_events
       WHERE created_at >= datetime('now', ?)
       LIMIT 1000`
    )
    .all(sinceExpr);
  let durSum = 0;
  let durCnt = 0;
  for (const r of durRows) {
    try {
      const m = JSON.parse(r.meta_json);
      const d = Number(m.duration_seconds);
      if (Number.isFinite(d) && d >= 0) {
        durSum += d;
        durCnt += 1;
      }
    } catch {
      // ignore
    }
  }
  const avgStaySeconds = durCnt ? Math.round(durSum / durCnt) : Math.min(600, Math.max(30, Math.round(total.total / (total.uv || 1)) * 30));

  return res.json({
    days,
    uv: total.uv,
    totalEvents: total.total,
    avgStaySeconds,
    conversionRate,
    alerts: failed,
    platformDistribution,
    trend,
  });
});

app.get('/api/analytics/visits', requireAuth, (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const page = clampInt(req.query.page, { min: 1, max: 9999, fallback: 1 });
  const pageSize = clampInt(req.query.pageSize, { min: 1, max: 100, fallback: 3 });
  const offset = (page - 1) * pageSize;

  const params = [];
  let where = "WHERE name = 'page_view'";
  if (q) {
    where += ' AND (meta_json LIKE ? OR path LIKE ? OR COALESCE(user_id, "anon") LIKE ?)';
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM analytics_events ${where}`).get(...params).cnt;
  const rows = db
    .prepare(
      `SELECT COALESCE(user_id,'anon') as user_id, path, platform, status, meta_json, created_at
       FROM analytics_events
       ${where}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset);

  const items = rows.map((r) => {
    let geo = '中国 上海';
    let stay = 30;
    let action = '浏览中';
    try {
      const m = JSON.parse(r.meta_json);
      if (m.geo) geo = m.geo;
      if (Number.isFinite(Number(m.stay_seconds))) stay = Number(m.stay_seconds);
      if (m.action_label) action = m.action_label;
    } catch {
      // ignore
    }
    // Map status to action tags (page design expects chinese tags)
    const tag =
      r.status === 'FAILED' ? { label: '异常', color: 'red' } : action === '已支付' ? { label: '已支付', color: 'green' } : action === '咨询' ? { label: '咨询', color: 'blue' } : { label: '浏览中', color: 'yellow' };
    return {
      visitorId: `#${String(r.user_id).replace(/^usr_/, 'USR-').toUpperCase()}`,
      geo,
      path: r.path,
      time: r.created_at,
      staySeconds: stay,
      tag,
    };
  });

  return res.json({ page, pageSize, total, items });
});

app.get('/api/analytics/visits.csv', requireAuth, (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const params = [];
  let where = "WHERE name = 'page_view'";
  if (q) {
    where += ' AND (meta_json LIKE ? OR path LIKE ? OR COALESCE(user_id, \"anon\") LIKE ?)';
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const rows = db
    .prepare(
      `SELECT COALESCE(user_id,'anon') as user_id, path, platform, status, meta_json, created_at
       FROM analytics_events
       ${where}
       ORDER BY created_at DESC
       LIMIT 5000`
    )
    .all(...params);
  const csv = toCsv(rows, [
    { header: 'visitor_id', value: (r) => `#${String(r.user_id).replace(/^usr_/, 'USR-').toUpperCase()}` },
    { header: 'path', value: 'path' },
    { header: 'platform', value: 'platform' },
    { header: 'status', value: 'status' },
    { header: 'created_at', value: 'created_at' },
  ]);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="visits.csv"');
  return res.send(csv);
});

app.get('/api/analytics/funnel', requireAuth, (req, res) => {
  const windowDays = Math.max(1, Math.min(Number(req.query.days || 7), 90));
  // Simple funnel based on page_view + named actions (demo)
  const base = db
    .prepare(
      `SELECT COUNT(DISTINCT COALESCE(user_id,'anon')) as cnt
       FROM analytics_events
       WHERE created_at >= datetime('now', ?)
         AND (name = 'page_view' AND path LIKE '%/pages/_2/%')`
    )
    .get(`-${windowDays} day`).cnt;
  const clickRegister = db
    .prepare(
      `SELECT COUNT(DISTINCT COALESCE(user_id,'anon')) as cnt
       FROM analytics_events
       WHERE created_at >= datetime('now', ?)
         AND name = 'action' AND meta_json LIKE '%register%'`
    )
    .get(`-${windowDays} day`).cnt;
  const fillForm = db
    .prepare(
      `SELECT COUNT(DISTINCT COALESCE(user_id,'anon')) as cnt
       FROM analytics_events
       WHERE created_at >= datetime('now', ?)
         AND name = 'action' AND meta_json LIKE '%fill_form%'`
    )
    .get(`-${windowDays} day`).cnt;
  const activated = db
    .prepare(
      `SELECT COUNT(DISTINCT COALESCE(user_id,'anon')) as cnt
       FROM analytics_events
       WHERE created_at >= datetime('now', ?)
         AND name = 'auth_login'`
    )
    .get(`-${windowDays} day`).cnt;

  return res.json({
    windowDays,
    steps: [
      { key: 'enter_home', label: '进入首页', uv: base },
      { key: 'click_register', label: '点击注册', uv: clickRegister },
      { key: 'fill_form', label: '填写表单', uv: fillForm },
      { key: 'activated', label: '验证激活', uv: activated },
    ],
  });
});

// 404 for API
app.use('/api', (_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`[backend] listening on http://localhost:${PORT}`);
});

