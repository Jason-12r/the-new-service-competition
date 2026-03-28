import { nanoid } from 'nanoid';
import { openDb, migrate } from './db.mjs';
import { hashPassword } from './auth.mjs';

const db = openDb();
migrate(db);

function nowIso() {
  return new Date().toISOString();
}

function upsertUser({ id, email, username, password }) {
  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
  const ts = nowIso();
  if (!existing) {
    db.prepare('INSERT INTO users (id, email, username, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, email, username, hashPassword(password), ts);
    return;
  }
  // Keep seed idempotent but ensure demo credentials stay usable.
  db.prepare('UPDATE users SET email = ?, username = ?, password_hash = ? WHERE id = ?')
    .run(email, username, hashPassword(password), id);
}

function seed() {
  // demo user matches UI expectations; you can login with demo / demo123456
  upsertUser({
    id: 'usr_demo',
    email: 'demo@stitch.local',
    username: 'demo',
    password: 'demo123456',
  });

  const templates = [
    {
      id: 'tpl_pm',
      name: '产品经理助理',
      description: '用于生成 PRD 和用户故事的结构化提示词',
      version: 'v2.4.0',
      content: `# Role: 产品经理助理
# Context: 你是一位拥有 10 年经验的资深产品经理，擅长敏捷开发。

## Task:
请根据以下输入信息，生成一份标准的用户故事 (User Story) 和验收标准 (AC)。

## Input:
- 功能名称: {{feature_name}}
- 核心价值: {{value_proposition}}

## Output Format:
- 作为 [用户角色], 我希望 [功能描述], 以便 [实现价值]。
- 验收标准:
  1. [ ] ...
  2. [ ] ...`,
    },
    {
      id: 'tpl_refactor',
      name: '代码重构专家',
      description: '分析代码异味并提供重构建议',
      version: 'v1.1.2',
      content: `# Role: 代码重构专家
给出可执行的重构步骤、风险点、回归测试清单，并提供前后对比 diff。`,
    },
    {
      id: 'tpl_translate',
      name: '中英文翻译官',
      description: '信雅达风格的文学翻译模板',
      version: 'v3.0.1',
      content: `# Role: 翻译官
要求：保留语气与修辞，给出直译 + 意译两版，并标注难点。`,
    },
  ];

  for (const t of templates) {
    const existing = db.prepare('SELECT id FROM templates WHERE id = ?').get(t.id);
    const ts = nowIso();
    if (!existing) {
      db.prepare('INSERT INTO templates (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(t.id, t.name, t.description, ts, ts);
    }
    const hasVer = db
      .prepare('SELECT id FROM template_versions WHERE template_id = ? AND version = ?')
      .get(t.id, t.version);
    if (!hasVer) {
      db.prepare('INSERT INTO template_versions (id, template_id, version, content, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(`tver_${nanoid(10)}`, t.id, t.version, t.content, ts);
    }
  }

  const merchants = [
    {
      id: 'mch_a',
      name: '旗舰品牌 A 店',
      tier: '旗舰',
      status: 'ACTIVE',
      score: 4.8,
      story: '（示例）品牌故事：以极简与高品质为核心，服务新一代审美消费。',
      subtitle: '精品川湘粤菜 · 私人订制',
      contact_name: '李先生 (经理)',
      phone: '138-xxxx-8888',
      address: '上海市浦东新区世纪大道 100 号 A 座 8 楼',
      logo_url: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBseS9j13ETsdCqD_5FFY9Hsz-7yT-doZPiQpE1WncPhXrnJU8FRZzDUqe7xreD1Ipj47aRaAih948Ji3iyiURzD4D_elQQHv_iKutWuqK0zETHO3Dz2xW5-SSnfbVZJd4EWYh1sOQ8cBmvv1huwJ1WjkZ4AwUbwma3f21DD6d1kwNgsGC63L8XLkMbFsEru4AOf3rIv7644WmitHJOAla76RbmogmkWNdytepmHUzr69ew8OKytU4q3QIFywc6zLK5n6Ww0ufDjQg',
      cover_urls: [
        'https://lh3.googleusercontent.com/aida-public/AB6AXuDc_a_sgYTZEyTY0t_5rhXdJ750-3jNndUXMKPjsuNbgZzCfKGRlfKJ-gcMU0u4hWKicvPtokZzEs9X32nV2LYoNY6_yozr9VvJdzrovdRRWiVvOukzkqL0qYszkb7SSUeKv7EvEJZHPoMg4DxOYVd5D4c8aJ3eW577NEyMw8i6VF7pUX9LGppkauulqQr4n8-FRgWigoxTDTAD3eUJHZz6o4s0DNCkkoeKiSTmJIv82YY3U8wIk5EFB28xRd2DhoI12tgU3WatMdc',
        'https://lh3.googleusercontent.com/aida-public/AB6AXuAm7FyComRG3AoE7oz3evonFJlPvI9Yeeok_UTYG49-mSMC6Dk3LGiNyfgiUeFp_FQju0pnRpFaKz1f58lr2pOor-l-QclOax_EDanL5eDpc1ZMhKsE964fATwQWPZYurOyoyel9T0bTnrsfreT0wRduOpebBKvZqRF_EQhQr_68k71OBSjPkYg6KGGAQgxabNzehjOwfSYZ-oUqpB3OR0K2fFRll9XKNujEEm0shvCLM9LqpI695GusgnT99ELydcIIsfXTLK3rM0'
      ],
    },
    {
      id: 'mch_b',
      name: '精品直营 B 店',
      tier: '直营',
      status: 'ACTIVE',
      score: 4.6,
      story: '（示例）品牌故事：精选工艺与材料，主打长期主义。',
      subtitle: '',
      contact_name: '',
      phone: '',
      address: '',
      logo_url: '',
      cover_urls: [],
    },
    {
      id: 'mch_c',
      name: '分销中心 C 店',
      tier: '分销',
      status: 'RISK',
      score: 4.2,
      story: '（示例）品牌故事：供应链与渠道优势，覆盖多品类。',
      subtitle: '',
      contact_name: '',
      phone: '',
      address: '',
      logo_url: '',
      cover_urls: [],
    },
  ];

  for (const m of merchants) {
    const existing = db.prepare('SELECT id FROM merchants WHERE id = ?').get(m.id);
    const ts = nowIso();
    if (!existing) {
      db.prepare(
        'INSERT INTO merchants (id, name, tier, status, score, story, subtitle, contact_name, phone, address, logo_url, cover_urls_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        m.id,
        m.name,
        m.tier,
        m.status,
        m.score,
        m.story,
        m.subtitle || '',
        m.contact_name || '',
        m.phone || '',
        m.address || '',
        m.logo_url || '',
        JSON.stringify(m.cover_urls || []),
        ts,
        ts
      );
    } else {
      db.prepare(
        'UPDATE merchants SET subtitle = ?, contact_name = ?, phone = ?, address = ?, logo_url = ?, cover_urls_json = ? WHERE id = ?'
      ).run(
        m.subtitle || '',
        m.contact_name || '',
        m.phone || '',
        m.address || '',
        m.logo_url || '',
        JSON.stringify(m.cover_urls || []),
        m.id
      );
    }
  }

  const products = [
    {
      id: 'prd_2023_088',
      merchant_id: 'mch_a',
      name: '极简智能手表 Series 7',
      category: '智能数码 / 智能手表',
      price: 2999,
      list_price: 3499,
      stock: 824,
      brand: 'TechMinimal™',
      description: '（示例）重新定义你的智能生活，触碰未来的每一刻。',
      image_urls: [
        'https://lh3.googleusercontent.com/aida-public/AB6AXuBTMqfbDHxmeVi_DkgsAFaUj5K4-EnOgRRnzXNddEzZRXOoGFNQbhgPKuR8o_5r_8BHI-UY95weUAb2lYDQ4PqfDkozwJCIzSQc1kVUM07nyQLBv1I_yzhWlhnsY3rxaMMwUIIppwDae4BoO5S0wmV_cekCRn_I203Mlt7gDsDfrUf6NChM8U2BCGqrcX5jeEhNHFYi1MTZdm1_H_SermU0H1c-q8l_Hm38bi0suoUkc9mqE3T2S9u-MQI36NpkKDBxIqMbPXjxfac',
        'https://lh3.googleusercontent.com/aida-public/AB6AXuCY5FqqFirffF02E0XdB5_hw6CuCAWlXxPqZ5CDstkjAMMKYbIQg1xWpWxFBpx2ozrfvSC0ZBP8NK7poCb0qRPIk9DrKE88EVWilDauIPNqO88hVcm_W9wyOXUvs5ke-lbSpH-Kr-W4A0jPxiyOz3IVrpGF3-WPH2aeJC1JdcgZ-63ILyfxYgQjXC0-9f35NFD37l7j4nL_MhGpJKDXBcnoK2IdAB5_WI1Pn90T7wtttlPZXSNSW_ehYfHoGNALiNk7m8jGHQFokp8',
        'https://lh3.googleusercontent.com/aida-public/AB6AXuDvEFcCe2ekI0d_S49TL5elr4lK5oxn58H6allGy0UcIpLKVSOVQHMMHPgmtlYZZA7JYO1SgZYNwWOrQyolK8DhM3q22UgtDFho-x9LcgHFwFwQGKKrrJ2RVyRtgyqmxcgXtgSWAnFN28VQvZFhMcZdd4kAo_Q-LR-I6qz8-ecPCrD63zow9Pescx0l0j6M4PHEr52xxZZk4lmTrRyu2buxObmFrkyKGseEukcmyD32rQhxCchZu8gxp1n513FJUEp181sramMcrX0',
        'https://lh3.googleusercontent.com/aida-public/AB6AXuAOwXlKV4Y1r6lz6p6hcJRbru6Gw99FG3x_Fts0881gqZau7efTvGj6Un-CvMXCfZSBjjtk93ZqaG4vmXywzyRhPsB1R0Mf9xbOKwjfJci_5lDWXJIwjgIPtDFWj_R2dfpDiEwx77dOGEzzmZXT1uL-KTm5tfQ6SjiM-COwKxAOFAhkZ1ALyBNK1tnwEdWMJyXnmz_TlpKWdJLuvo3BzWR0t3WfR9HB6OlNZNDFEpCe10lywRRcoLuFARmKeqQOmYzGbY9HvU070VY'
      ],
      specs: {
        屏幕尺寸: '1.57 英寸 Retina OLED',
        连接技术: 'Bluetooth 5.3 / Wi-Fi / NFC',
        防水等级: '50米防水 (WR50)',
        传感器: '加速度计, 陀螺仪, 环境光',
        机身重量: '38.8g (不含表带)',
        操作系统: 'MinOS v4.0',
      },
    },
  ];

  for (const p of products) {
    const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(p.id);
    const ts = nowIso();
    if (!existing) {
      db.prepare(
        `INSERT INTO products
         (id, merchant_id, name, category, price, list_price, stock, brand, description, specs_json, image_urls_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        p.id,
        p.merchant_id,
        p.name,
        p.category,
        p.price,
        p.list_price,
        p.stock,
        p.brand,
        p.description,
        JSON.stringify(p.specs),
        JSON.stringify(p.image_urls || []),
        ts,
        ts
      );
    } else {
      db.prepare('UPDATE products SET image_urls_json = ? WHERE id = ?')
        .run(JSON.stringify(p.image_urls || []), p.id);
    }
  }

  const favExisting = db.prepare('SELECT id FROM favorites WHERE user_id = ? LIMIT 1').get('usr_demo');
  if (!favExisting) {
    const ts = nowIso();
    db.prepare(
      'INSERT INTO favorites (id, user_id, category, title, author, published_at, tags, excerpt, content_html, source_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'fav_demo_1',
      'usr_demo',
      '设计灵感',
      '现代UI设计的极简美学探讨',
      'Jane Doe',
      '2023年10月24日',
      '设计,极简主义',
      '极简主义不仅是一种视觉风格，更是一种功能性原则...',
      '<p>极简主义不仅是一种视觉风格，更是一种功能性原则。</p>',
      'https://example.com/article/ui-minimalism',
      ts
    );
  }

  // Seed a few analytics events to populate dashboards immediately.
  const anyEvent = db.prepare('SELECT id FROM analytics_events LIMIT 1').get();
  if (!anyEvent) {
    const ts = nowIso();
    const events = [
      { name: 'page_view', path: '/pages/_2/index.html', platform: 'Web', status: 'SUCCESS', meta: { title: 'AI内容工厂 - 首页仪表盘' } },
      { name: 'page_view', path: '/pages/_14/index.html', platform: 'Web', status: 'SUCCESS', meta: { title: '行为埋点监控' } },
      { name: 'action', path: '/pages/_14/index.html', platform: 'Web', status: 'SUCCESS', meta: { action: 'open_detail', target: 'EV-99021' } },
      { name: 'action', path: '/pages/_14/index.html', platform: 'Web', status: 'FAILED', meta: { action: 'api_error_timeout' } },
      { name: 'action', path: '/pages/_12/index.html', platform: 'Web', status: 'SUCCESS', meta: { action: 'register' } },
      { name: 'action', path: '/pages/_12/index.html', platform: 'Web', status: 'SUCCESS', meta: { action: 'fill_form' } }
    ];
    for (const ev of events) {
      db.prepare(
        'INSERT INTO analytics_events (id, user_id, name, path, platform, status, meta_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(`ev_${nanoid(12)}`, 'usr_demo', ev.name, ev.path, ev.platform, ev.status, JSON.stringify(ev.meta), ts);
    }
  }
}

seed();
// eslint-disable-next-line no-console
console.log('[seed] done');

