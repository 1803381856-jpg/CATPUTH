const widget = document.getElementById('captchaWidget');
const difficultySelect = document.getElementById('difficultySelect');
const themeSelect = document.getElementById('themeSelect');
const loginForm = document.getElementById('demoLoginForm');
const loginResult = document.getElementById('loginResult');
const replayTestBtn = document.getElementById('replayTestBtn');
const auditLogList = document.getElementById('auditLogList');

const statIssued = document.getElementById('statIssued');
const statPassed = document.getElementById('statPassed');
const statFailed = document.getElementById('statFailed');
const statReplays = document.getElementById('statReplays');

const catalogModal = document.getElementById('catalogModal');
const openCatalogBtn = document.getElementById('openCatalogBtn');
const closeCatalogBtn = document.getElementById('closeCatalogBtn');
const catalogGrid = document.getElementById('catalogGrid');
const catalogSearch = document.getElementById('catalogSearch');

let lastPassToken = null;
let cachedCatalog = null;
let activeDiffFilter = 'all';

async function refreshStats() {
  try {
    const res = await fetch('/api/captcha/stats');
    if (!res.ok) return;
    const s = await res.json();
    statIssued.textContent = String(s.issued ?? 0);
    statPassed.textContent = String(s.passed ?? 0);
    statFailed.textContent = String(s.failed ?? 0);
    statReplays.textContent = String(s.replaysBlocked ?? 0);
  } catch {
    // ignore background polling error
  }
}

function appendAuditEntry(title, tagText, tagClass, payload) {
  const empty = auditLogList.querySelector('.audit-empty');
  if (empty) empty.remove();

  const item = document.createElement('div');
  item.className = 'audit-item';

  const head = document.createElement('div');
  head.className = 'audit-item-head';

  const left = document.createElement('span');
  left.textContent = `${new Date().toLocaleTimeString()} · ${title}`;

  const tag = document.createElement('span');
  tag.className = `audit-tag ${tagClass}`;
  tag.textContent = tagText;

  head.appendChild(left);
  head.appendChild(tag);

  const pre = document.createElement('pre');
  pre.textContent = JSON.stringify(payload, null, 2);

  item.appendChild(head);
  item.appendChild(pre);
  auditLogList.prepend(item);

  while (auditLogList.children.length > 25) {
    auditLogList.lastElementChild.remove();
  }
}

function showResultBox(ok, title, detailObj) {
  loginResult.className = `result-box ${ok ? 'ok' : 'err'}`;
  loginResult.innerHTML = '';

  const strong = document.createElement('div');
  strong.style.fontWeight = '700';
  strong.textContent = title;
  loginResult.appendChild(strong);

  if (detailObj) {
    const pre = document.createElement('pre');
    pre.style.margin = '8px 0 0';
    pre.style.fontSize = '11.5px';
    pre.style.overflowX = 'auto';
    pre.textContent = JSON.stringify(detailObj, null, 2);
    loginResult.appendChild(pre);
  }
}

// Difficulty & theme controls
difficultySelect.addEventListener('change', () => {
  widget.setAttribute('difficulty', difficultySelect.value);
});

themeSelect.addEventListener('change', () => {
  widget.setAttribute('theme', themeSelect.value);
});

// Widget events for live security auditing
widget.addEventListener('captcha-challenge', (e) => {
  const c = e.detail;
  appendAuditEntry(
    'POST /api/captcha/challenge',
    '零明文泄露',
    'tag-info',
    {
      challengeId: c.challengeId,
      difficulty: c.difficulty,
      recipeType: c.recipeType,
      allowMirror: c.allowMirror,
      targetImageUrl: c.targetImageUrl,
      paletteSample: c.palette?.slice(0, 3),
      totalPaletteSlots: c.palette?.length,
      note: '响应体仅含随机 slotToken 与动态扰动 PNG URL，不包含任何物品 ID 或中文名称',
    }
  );
  refreshStats();
});

widget.addEventListener('captcha-verify-attempt', (e) => {
  const { requestBody, response } = e.detail;
  appendAuditEntry(
    'POST /api/captcha/verify',
    response.verified ? '验证通过' : `校验未通过 (${response.errorCode})`,
    response.verified ? 'tag-ok' : 'tag-err',
    {
      submittedGrid: requestBody.grid,
      serverResponse: response,
    }
  );
  refreshStats();
});

widget.addEventListener('captcha-verified', (e) => {
  lastPassToken = e.detail.passToken;
  replayTestBtn.disabled = false;
});

widget.addEventListener('captcha-reset', () => {
  loginResult.classList.add('hidden');
});

// Demo login submission
async function submitDemoLogin(passToken, isReplayTest = false) {
  const username = document.getElementById('usernameInput').value.trim() || 'Steve';
  const res = await fetch('/api/demo/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, passToken }),
  });
  const data = await res.json();

  appendAuditEntry(
    isReplayTest ? 'POST /api/demo/login (重放攻击测试)' : 'POST /api/demo/login (业务核销)',
    data.ok ? '200 放行' : `${res.status} 拦截`,
    data.ok ? 'tag-ok' : 'tag-err',
    data
  );

  showResultBox(
    Boolean(data.ok),
    data.ok ? `✔ ${data.message}` : `✖ ${data.message || '验证被拒绝'}`,
    data.verification || data
  );
  refreshStats();
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const token = widget.getToken();
  if (!token) {
    showResultBox(false, '请先完成上方「我的世界工作台」图形验证后再提交登录！');
    return;
  }
  await submitDemoLogin(token, false);
});

replayTestBtn.addEventListener('click', async () => {
  if (!lastPassToken) return;
  await submitDemoLogin(lastPassToken, true);
});

// Right-side Tabs
for (const btn of document.querySelectorAll('.tab-btn')) {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
  });
}

// Recipe Compendium Modal
function renderCatalog() {
  if (!cachedCatalog) return;
  catalogGrid.innerHTML = '';
  const query = (catalogSearch?.value || '').trim().toLowerCase();
  const list = cachedCatalog.filter((r) => {
    if (activeDiffFilter !== 'all' && r.difficulty !== activeDiffFilter) return false;
    if (query) {
      return (
        r.zh.toLowerCase().includes(query) ||
        r.en.toLowerCase().includes(query) ||
        r.id.toLowerCase().includes(query)
      );
    }
    return true;
  });

  const diffLabels = { easy: '简单', normal: '标准', hard: '困难' };

  for (const r of list) {
    const card = document.createElement('div');
    card.className = 'recipe-card';

    const head = document.createElement('div');
    head.className = 'recipe-card-head';

    const img = document.createElement('img');
    img.src = r.targetPreview;
    img.alt = r.zh;

    const info = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'recipe-card-title';
    title.textContent = `${r.zh} (${r.en})`;

    const meta = document.createElement('div');
    meta.className = 'recipe-card-meta';
    const rule = r.type === 'shapeless' ? '无序合成' : r.allowMirror ? '支持平移/镜像' : '有序可平移';
    meta.textContent = `${diffLabels[r.difficulty] || r.difficulty} · ${rule}`;

    info.appendChild(title);
    info.appendChild(meta);
    head.appendChild(img);
    head.appendChild(info);
    card.appendChild(head);

    const grid = document.createElement('div');
    grid.className = 'mini-grid';

    // Normalize 3x3 display
    const cells = Array(9).fill(null);
    if (r.type === 'shapeless' && Array.isArray(r.ingredients)) {
      r.ingredients.forEach((ing, idx) => {
        if (idx < 9) cells[idx] = ing;
      });
    } else if (Array.isArray(r.pattern)) {
      for (let row = 0; row < r.pattern.length; row++) {
        for (let col = 0; col < r.pattern[row].length; col++) {
          cells[row * 3 + col] = r.pattern[row][col];
        }
      }
    }

    for (const c of cells) {
      const cell = document.createElement('div');
      cell.className = 'mini-cell';
      if (c) {
        const cImg = document.createElement('img');
        cImg.src = c.preview;
        cImg.alt = c.zh;
        cImg.title = c.zh;
        cell.appendChild(cImg);
      }
      grid.appendChild(cell);
    }

    card.appendChild(grid);
    catalogGrid.appendChild(card);
  }
}

openCatalogBtn.addEventListener('click', async () => {
  catalogModal.classList.remove('hidden');
  if (!cachedCatalog) {
    try {
      const res = await fetch('/api/demo/catalog');
      const data = await res.json();
      cachedCatalog = data.recipes || [];
      const allChip = document.querySelector('.catalog-filter .chip[data-diff="all"]');
      if (allChip) allChip.textContent = `全部 (${cachedCatalog.length})`;
    } catch {
      cachedCatalog = [];
    }
  }
  renderCatalog();
});

closeCatalogBtn.addEventListener('click', () => {
  catalogModal.classList.add('hidden');
});

catalogModal.addEventListener('click', (e) => {
  if (e.target === catalogModal) {
    catalogModal.classList.add('hidden');
  }
});

for (const chip of document.querySelectorAll('.catalog-filter .chip')) {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.catalog-filter .chip').forEach((c) => c.classList.toggle('active', c === chip));
    activeDiffFilter = chip.dataset.diff;
    renderCatalog();
  });
}

catalogSearch?.addEventListener('input', () => renderCatalog());

refreshStats();
