/**
 * <mc-craft-captcha> Web Component SDK
 * Zero-dependency embeddable Minecraft Crafting Table Security CAPTCHA widget.
 */

const LOGO_URL = new URL('./crafting-table.png', import.meta.url).href;

const TEMPLATE_STYLES = `
:host {
  display: inline-block;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
  user-select: none;
  -webkit-user-select: none;
  color: #1f2937;
  max-width: 100%;
}

*, *::before, *::after {
  box-sizing: border-box;
}

.mc-panel {
  --bg-panel: #c6c6c6;
  --bg-panel-inner: #d2d2d2;
  --border-light: #ffffff;
  --border-dark: #555555;
  --border-outer: #1d1d1f;
  --slot-bg: #8b8b8b;
  --slot-hover: #9b9b9b;
  --slot-shadow: #373737;
  --slot-highlight: #ffffff;
  --text-main: #222222;
  --text-muted: #4b5563;
  --badge-bg: #aeb0b5;
  --accent: #16a34a;
  --accent-dark: #15803d;
  --selected-ring: #facc15;
  --danger: #dc2626;

  width: 444px;
  max-width: 100%;
  background: var(--bg-panel);
  border: 3px solid var(--border-outer);
  box-shadow:
    inset 3px 3px 0 var(--border-light),
    inset -3px -3px 0 var(--border-dark),
    0 10px 26px rgba(0, 0, 0, 0.24);
  padding: 12px;
  color: var(--text-main);
  position: relative;
}

.mc-panel[data-theme="obsidian"] {
  --bg-panel: #1f1b29;
  --bg-panel-inner: #272235;
  --border-light: #4a4063;
  --border-dark: #110e18;
  --border-outer: #09070d;
  --slot-bg: #2f2840;
  --slot-hover: #3d3554;
  --slot-shadow: #120f1c;
  --slot-highlight: #5a4e78;
  --text-main: #f3f0fa;
  --text-muted: #a69ec0;
  --badge-bg: #322a45;
  --accent: #10b981;
  --accent-dark: #059669;
  --selected-ring: #34d399;
  --danger: #f87171;
}

.mc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  margin-bottom: 10px;
  border-bottom: 2px solid var(--border-dark);
}

.mc-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.mc-logo {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  display: block;
  object-fit: contain;
}

.mc-title {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mc-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.mc-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 6px;
  background: var(--badge-bg);
  border: 1px solid var(--border-dark);
  color: var(--text-main);
  line-height: 1.3;
}

.mc-timer {
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
}

.mc-timer.urgent {
  color: var(--danger);
}

.mc-icon-btn {
  appearance: none;
  background: var(--bg-panel-inner);
  color: var(--text-main);
  border: 2px solid var(--border-outer);
  box-shadow: inset 1px 1px 0 var(--border-light), inset -1px -1px 0 var(--border-dark);
  padding: 3px 8px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.08s ease;
}

.mc-icon-btn:hover:not(:disabled) {
  filter: brightness(1.06);
}

.mc-icon-btn:active:not(:disabled) {
  transform: translateY(1px);
}

.mc-icon-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.mc-stage {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 8px;
  background: rgba(0, 0, 0, 0.05);
  border: 2px solid var(--border-dark);
  box-shadow: inset 1px 1px 0 rgba(0, 0, 0, 0.12);
}

.mc-grid-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.mc-sublabel {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
}

.mc-grid {
  display: grid;
  grid-template-columns: repeat(3, 56px);
  grid-template-rows: repeat(3, 56px);
  gap: 3px;
}

.mc-grid.shake {
  animation: mc-shake 0.36s ease-in-out;
}

@keyframes mc-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-6px); }
  40% { transform: translateX(6px); }
  60% { transform: translateX(-4px); }
  80% { transform: translateX(4px); }
}

.mc-slot {
  width: 56px;
  height: 56px;
  background: var(--slot-bg);
  border-top: 2px solid var(--slot-shadow);
  border-left: 2px solid var(--slot-shadow);
  border-right: 2px solid var(--slot-highlight);
  border-bottom: 2px solid var(--slot-highlight);
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  cursor: pointer;
  transition: background-color 0.1s ease, outline-color 0.1s ease;
}

.mc-slot:hover:not(.locked) {
  background: var(--slot-hover);
}

.mc-slot.drag-over {
  outline: 2.5px dashed var(--selected-ring);
  outline-offset: -3px;
  background: var(--slot-hover);
}

.mc-slot.selected {
  outline: 3px solid var(--selected-ring);
  outline-offset: -3px;
  box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.25);
}

.mc-slot.locked {
  cursor: default;
}

.mc-slot img {
  width: 46px;
  height: 46px;
  image-rendering: auto;
  pointer-events: none;
  display: block;
}

.mc-arrow-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex: 0 0 auto;
}

.mc-arrow {
  width: 42px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  transition: color 0.2s ease, transform 0.2s ease;
}

.mc-arrow.solved {
  color: var(--accent);
  transform: scale(1.12);
}

.mc-target-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.mc-target-slot {
  width: 72px;
  height: 72px;
  background: var(--slot-bg);
  border-top: 3px solid var(--slot-shadow);
  border-left: 3px solid var(--slot-shadow);
  border-right: 3px solid var(--slot-highlight);
  border-bottom: 3px solid var(--slot-highlight);
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

.mc-target-slot.solved {
  box-shadow: inset 0 0 14px rgba(34, 197, 94, 0.45), 0 0 0 2px var(--accent);
}

.mc-target-slot img {
  width: 58px;
  height: 58px;
  image-rendering: auto;
  pointer-events: none;
}

.mc-rule-chip {
  font-size: 10px;
  font-weight: 700;
  color: var(--text-muted);
  background: var(--badge-bg);
  padding: 2px 6px;
  border: 1px solid var(--border-dark);
  text-align: center;
}

.mc-palette-section {
  margin-top: 10px;
}

.mc-palette-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
  font-size: 11px;
  color: var(--text-muted);
}

.mc-palette {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
  padding: 6px;
  background: rgba(0, 0, 0, 0.08);
  border: 2px solid var(--border-dark);
}

.mc-palette .mc-slot {
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
}

.mc-palette .mc-slot img {
  width: 32px;
  height: 32px;
}

.mc-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
}

.mc-attempts {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  gap: 5px;
}

.mc-dots {
  display: inline-flex;
  gap: 3px;
}

.mc-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
  border: 1px solid var(--border-outer);
}

.mc-dot.used {
  background: var(--danger);
  opacity: 0.45;
}

.mc-btn-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mc-btn-primary {
  appearance: none;
  background: var(--accent);
  color: #ffffff;
  border: 2px solid var(--border-outer);
  box-shadow: inset 2px 2px 0 rgba(255, 255, 255, 0.32), inset -2px -2px 0 var(--accent-dark);
  padding: 6px 14px;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  letter-spacing: 0.3px;
}

.mc-btn-primary:hover:not(:disabled) {
  filter: brightness(1.07);
}

.mc-btn-primary:active:not(:disabled) {
  transform: translateY(1px);
}

.mc-btn-primary:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}

.mc-status {
  margin-top: 9px;
  padding: 6px 9px;
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--border-dark);
  background: var(--bg-panel-inner);
  color: var(--text-main);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 32px;
}

.mc-status.success {
  background: rgba(22, 163, 74, 0.16);
  border-color: var(--accent);
  color: var(--accent);
}

.mc-status.error {
  background: rgba(220, 38, 38, 0.14);
  border-color: var(--danger);
  color: var(--danger);
}

.mc-loading-overlay {
  position: absolute;
  inset: 0;
  background: rgba(20, 20, 24, 0.45);
  display: none;
  align-items: center;
  justify-content: center;
  z-index: 10;
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  backdrop-filter: blur(1px);
}

.mc-loading-overlay.visible {
  display: flex;
}

@media (max-width: 440px) {
  .mc-panel {
    width: 100%;
    padding: 10px;
  }
  .mc-grid {
    grid-template-columns: repeat(3, 48px);
    grid-template-rows: repeat(3, 48px);
  }
  .mc-slot {
    width: 48px;
    height: 48px;
  }
  .mc-slot img {
    width: 40px;
    height: 40px;
  }
  .mc-target-slot {
    width: 60px;
    height: 60px;
  }
  .mc-target-slot img {
    width: 48px;
    height: 48px;
  }
}
`;

export class MCCraftCaptchaElement extends HTMLElement {
  static get observedAttributes() {
    return ['endpoint', 'difficulty', 'theme', 'name'];
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._challenge = null;
    this._grid = Array(9).fill(null);
    this._selectedSlotToken = null;
    this._draggingToken = null;
    this._dragSourceGridIndex = null;
    this._remainingAttempts = 3;
    this._maxAttempts = 3;
    this._passToken = null;
    this._lastRecipeId = null;
    this._verified = false;
    this._expired = false;
    this._loading = false;
    this._initialized = false;
    this._loadSeq = 0;
    this._timerId = null;
    this._hiddenInput = null;
    this._renderScaffold();
  }

  connectedCallback() {
    this._initialized = true;
    this._syncHiddenInput();
    this._applyTheme();
    if (this.getAttribute('auto-load') !== 'false' && !this._challenge && this._loadSeq === 0) {
      this.reload();
    }
  }

  disconnectedCallback() {
    this._initialized = false;
    this._stopTimer();
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal) return;
    if (name === 'theme') {
      this._applyTheme();
    } else if (name === 'name') {
      this._syncHiddenInput();
    } else if (name === 'difficulty' && this._initialized && oldVal !== null) {
      this.reload();
    }
  }

  get endpoint() {
    return (this.getAttribute('endpoint') || '').replace(/\/+$/, '');
  }

  get difficulty() {
    return this.getAttribute('difficulty') || 'normal';
  }

  get theme() {
    return this.getAttribute('theme') || 'classic';
  }

  get fieldName() {
    return this.getAttribute('name') || 'mc_captcha_token';
  }

  getToken() {
    return this._passToken;
  }

  isVerified() {
    return this._verified && Boolean(this._passToken);
  }

  reset() {
    return this.reload();
  }

  _apiUrl(path) {
    return `${this.endpoint}${path}`;
  }

  _syncHiddenInput() {
    if (!this._hiddenInput) {
      this._hiddenInput = this.querySelector('input[data-mc-captcha-token]');
      if (!this._hiddenInput) {
        this._hiddenInput = document.createElement('input');
        this._hiddenInput.type = 'hidden';
        this._hiddenInput.setAttribute('data-mc-captcha-token', '1');
        this.appendChild(this._hiddenInput);
      }
    }
    this._hiddenInput.name = this.fieldName;
    this._hiddenInput.value = this._passToken || '';
  }

  _applyTheme() {
    if (this._els?.panel) {
      this._els.panel.setAttribute('data-theme', this.theme);
    }
  }

  _renderScaffold() {
    const style = document.createElement('style');
    style.textContent = TEMPLATE_STYLES;

    const panel = document.createElement('div');
    panel.className = 'mc-panel';
    panel.setAttribute('data-theme', this.theme);

    panel.innerHTML = `
      <div class="mc-header">
        <div class="mc-title-group">
          <img class="mc-logo" src="${LOGO_URL}" alt="" aria-hidden="true" />
          <div class="mc-title">工作台安全图形验证</div>
        </div>
        <div class="mc-meta">
          <span class="mc-badge" data-el="diffBadge">标准</span>
          <span class="mc-timer" data-el="timer">--:--</span>
          <button type="button" class="mc-icon-btn" data-el="refreshBtn" title="更换新合成题">换一题</button>
        </div>
      </div>

      <div class="mc-stage">
        <div class="mc-grid-wrap">
          <span class="mc-sublabel">3×3 合成工作台</span>
          <div class="mc-grid" data-el="grid" role="grid" aria-label="3x3 合成工作台"></div>
        </div>

        <div class="mc-arrow-col">
          <div class="mc-arrow" data-el="arrow" aria-hidden="true">
            <svg viewBox="0 0 40 24" width="38" height="24" fill="currentColor">
              <path d="M2 9h22V4l14 8-14 8v-5H2z"/>
            </svg>
          </div>
          <span class="mc-rule-chip" data-el="ruleChip">加载中</span>
        </div>

        <div class="mc-target-wrap">
          <span class="mc-sublabel">目标产物</span>
          <div class="mc-target-slot" data-el="targetSlot"></div>
        </div>
      </div>

      <div class="mc-palette-section">
        <div class="mc-palette-head">
          <span>备选材料池（点击选中或拖拽填入，右击清除）</span>
        </div>
        <div class="mc-palette" data-el="palette"></div>
      </div>

      <div class="mc-actions">
        <div class="mc-attempts">
          <span>剩余机会</span>
          <span class="mc-dots" data-el="dots"></span>
        </div>
        <div class="mc-btn-row">
          <button type="button" class="mc-icon-btn" data-el="clearBtn">清空网格</button>
          <button type="button" class="mc-btn-primary" data-el="verifyBtn">验证合成</button>
        </div>
      </div>

      <div class="mc-status" data-el="status">请根据右侧目标产物完成左侧合成表</div>
      <div class="mc-loading-overlay" data-el="loading">正在生成加密图形题目...</div>
    `;

    this.shadowRoot.innerHTML = '';
    this.shadowRoot.appendChild(style);
    this.shadowRoot.appendChild(panel);

    const q = (name) => panel.querySelector(`[data-el="${name}"]`);
    this._els = {
      panel,
      diffBadge: q('diffBadge'),
      timer: q('timer'),
      refreshBtn: q('refreshBtn'),
      grid: q('grid'),
      arrow: q('arrow'),
      ruleChip: q('ruleChip'),
      targetSlot: q('targetSlot'),
      palette: q('palette'),
      dots: q('dots'),
      clearBtn: q('clearBtn'),
      verifyBtn: q('verifyBtn'),
      status: q('status'),
      loading: q('loading'),
    };

    // Build 9 crafting grid cells
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement('div');
      cell.className = 'mc-slot';
      cell.dataset.index = String(i);
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('tabindex', '0');
      cell.setAttribute('aria-label', `合成格 ${i + 1}`);

      cell.addEventListener('click', () => this._onGridClick(i));
      cell.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this._clearGridCell(i);
      });
      cell.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this._onGridClick(i);
        } else if (e.key === 'Backspace' || e.key === 'Delete') {
          e.preventDefault();
          this._clearGridCell(i);
        }
      });

      cell.addEventListener('dragover', (e) => {
        if (this._isInteractive()) {
          e.preventDefault();
          cell.classList.add('drag-over');
        }
      });
      cell.addEventListener('dragleave', () => cell.classList.remove('drag-over'));
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('drag-over');
        if (!this._isInteractive()) return;
        const token = e.dataTransfer?.getData('text/plain') || this._draggingToken;
        if (token && this._isValidPaletteToken(token)) {
          if (this._dragSourceGridIndex !== null && this._dragSourceGridIndex !== i) {
            this._grid[this._dragSourceGridIndex] = null;
          }
          this._grid[i] = token;
          this._selectedSlotToken = token;
          this._renderGridAndPalette();
        }
        this._draggingToken = null;
        this._dragSourceGridIndex = null;
      });

      this._els.grid.appendChild(cell);
    }

    this._els.refreshBtn.addEventListener('click', () => this.reload());
    this._els.clearBtn.addEventListener('click', () => this._clearAllGrid());
    this._els.verifyBtn.addEventListener('click', () => this.submitVerification());
  }

  _isInteractive() {
    return Boolean(this._challenge) && !this._verified && !this._expired && !this._loading && this._remainingAttempts > 0;
  }

  _isValidPaletteToken(token) {
    return Boolean(this._challenge?.palette?.some((p) => p.slotToken === token));
  }

  _setStatus(text, type = 'normal') {
    this._els.status.textContent = text;
    this._els.status.className = `mc-status${type === 'normal' ? '' : ` ${type}`}`;
  }

  _setLoading(loading) {
    this._loading = loading;
    this._els.loading.classList.toggle('visible', loading);
    this._updateControls();
  }

  _updateControls() {
    const canInteract = this._isInteractive();
    const hasAnyItem = this._grid.some(Boolean);
    this._els.clearBtn.disabled = !canInteract || !hasAnyItem;
    this._els.verifyBtn.disabled = !canInteract || !hasAnyItem;
    this._els.refreshBtn.disabled = this._loading;

    // Render attempt dots
    const dotsEl = this._els.dots;
    dotsEl.innerHTML = '';
    const used = Math.max(0, this._maxAttempts - this._remainingAttempts);
    for (let i = 0; i < this._maxAttempts; i++) {
      const dot = document.createElement('span');
      dot.className = `mc-dot${i < used ? ' used' : ''}`;
      dotsEl.appendChild(dot);
    }
  }

  _startTimer(expiresAt) {
    this._stopTimer();
    const tick = () => {
      const ms = Math.max(0, expiresAt - Date.now());
      const secs = Math.ceil(ms / 1000);
      const mm = String(Math.floor(secs / 60)).padStart(2, '0');
      const ss = String(secs % 60).padStart(2, '0');
      this._els.timer.textContent = `${mm}:${ss}`;
      this._els.timer.classList.toggle('urgent', secs <= 30);
      if (ms <= 0 && !this._verified) {
        this._expired = true;
        this._stopTimer();
        this._setStatus('验证题目已过期，请点击右上角「换一题」', 'error');
        this._renderGridAndPalette();
        this.dispatchEvent(new CustomEvent('captcha-expired', { bubbles: true, composed: true }));
      }
    };
    tick();
    this._timerId = setInterval(tick, 1000);
  }

  _stopTimer() {
    if (this._timerId) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
  }

  async reload() {
    const seq = ++this._loadSeq;
    this._stopTimer();
    this._verified = false;
    this._expired = false;
    this._passToken = null;
    this._selectedSlotToken = null;
    this._grid = Array(9).fill(null);
    this._syncHiddenInput();
    this._els.arrow.classList.remove('solved');
    this._els.targetSlot.classList.remove('solved');
    this._setLoading(true);

    try {
      const res = await fetch(this._apiUrl('/api/captcha/challenge'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          difficulty: this.difficulty,
          avoidRecipeId: this._lastRecipeId,
        }),
      });
      const data = await res.json();
      if (seq !== this._loadSeq) return;
      if (!res.ok || data.error) {
        throw new Error(data.message || '加载验证题目失败');
      }

      this._challenge = data;
      this._maxAttempts = data.maxAttempts || 3;
      this._remainingAttempts = this._maxAttempts;

      const diffMap = { easy: '简单', normal: '标准', hard: '困难' };
      this._els.diffBadge.textContent = diffMap[data.difficulty] || data.difficulty;

      if (data.recipeType === 'shapeless') {
        this._els.ruleChip.textContent = '无序合成';
      } else if (data.allowMirror) {
        this._els.ruleChip.textContent = '可平移/镜像';
      } else {
        this._els.ruleChip.textContent = '有序可平移';
      }

      this._els.targetSlot.innerHTML = '';
      const targetImg = document.createElement('img');
      targetImg.src = this._apiUrl(data.targetImageUrl);
      targetImg.alt = '待合成目标物品';
      targetImg.draggable = false;
      this._els.targetSlot.appendChild(targetImg);

      this._renderGridAndPalette();
      this._startTimer(data.expiresAt);
      this._setStatus('选择或拖拽下方材料到 3×3 合成格，拼出右侧目标物品');

      this.dispatchEvent(new CustomEvent('captcha-reset', { bubbles: true, composed: true }));
      this.dispatchEvent(new CustomEvent('captcha-challenge', { detail: data, bubbles: true, composed: true }));
    } catch (err) {
      if (seq !== this._loadSeq) return;
      this._setStatus(err.message || '无法连接验证服务端', 'error');
      this.dispatchEvent(new CustomEvent('captcha-error', { detail: { message: err.message }, bubbles: true, composed: true }));
    } finally {
      if (seq === this._loadSeq) {
        this._setLoading(false);
      }
    }
  }

  _onGridClick(index) {
    if (!this._isInteractive()) return;
    const current = this._grid[index];
    if (this._selectedSlotToken) {
      if (current === this._selectedSlotToken) {
        this._grid[index] = null;
      } else {
        this._grid[index] = this._selectedSlotToken;
      }
    } else if (current) {
      this._grid[index] = null;
    }
    this._renderGridAndPalette();
  }

  _clearGridCell(index) {
    if (!this._isInteractive()) return;
    if (this._grid[index] !== null) {
      this._grid[index] = null;
      this._renderGridAndPalette();
    }
  }

  _clearAllGrid() {
    if (!this._isInteractive()) return;
    this._grid = Array(9).fill(null);
    this._renderGridAndPalette();
  }

  _getImageUrlForToken(slotToken) {
    const found = this._challenge?.palette?.find((p) => p.slotToken === slotToken);
    return found ? this._apiUrl(found.imageUrl) : '';
  }

  _renderGridAndPalette() {
    const interactive = this._isInteractive();

    // Update 3x3 grid
    const cells = this._els.grid.children;
    for (let i = 0; i < 9; i++) {
      const cell = cells[i];
      const token = this._grid[i];
      cell.classList.toggle('locked', !interactive);
      cell.innerHTML = '';
      if (token) {
        const img = document.createElement('img');
        img.src = this._getImageUrlForToken(token);
        img.alt = '已放置材料';
        img.draggable = interactive;
        cell.draggable = interactive;
        cell.ondragstart = (e) => {
          if (!interactive) return;
          this._draggingToken = token;
          this._dragSourceGridIndex = i;
          e.dataTransfer?.setData('text/plain', token);
        };
        cell.ondragend = () => {
          this._draggingToken = null;
          this._dragSourceGridIndex = null;
        };
        cell.appendChild(img);
      } else {
        cell.draggable = false;
        cell.ondragstart = null;
      }
    }

    // Render palette slots
    const paletteEl = this._els.palette;
    paletteEl.innerHTML = '';
    for (const item of this._challenge?.palette || []) {
      const slot = document.createElement('div');
      slot.className = 'mc-slot';
      if (!interactive) slot.classList.add('locked');
      if (this._selectedSlotToken === item.slotToken && interactive) {
        slot.classList.add('selected');
      }
      slot.dataset.token = item.slotToken;
      slot.setAttribute('role', 'button');
      slot.setAttribute('tabindex', interactive ? '0' : '-1');
      slot.setAttribute('aria-label', '备选合成材料');
      slot.draggable = interactive;

      const img = document.createElement('img');
      img.src = this._apiUrl(item.imageUrl);
      img.alt = '合成材料';
      img.draggable = false;
      slot.appendChild(img);

      slot.addEventListener('click', () => {
        if (!this._isInteractive()) return;
        this._selectedSlotToken =
          this._selectedSlotToken === item.slotToken ? null : item.slotToken;
        this._renderGridAndPalette();
      });

      slot.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          slot.click();
        }
      });

      slot.addEventListener('dragstart', (e) => {
        if (!this._isInteractive()) return;
        this._draggingToken = item.slotToken;
        this._dragSourceGridIndex = null;
        e.dataTransfer?.setData('text/plain', item.slotToken);
      });
      slot.addEventListener('dragend', () => {
        this._draggingToken = null;
        this._dragSourceGridIndex = null;
      });

      paletteEl.appendChild(slot);
    }

    this._updateControls();
  }

  async submitVerification() {
    if (!this._isInteractive()) return;
    if (!this._grid.some(Boolean)) {
      this._setStatus('请先放入合成材料', 'error');
      return;
    }

    this._setLoading(true);
    const reqPayload = {
      challengeId: this._challenge.challengeId,
      challengeToken: this._challenge.challengeToken,
      grid: this._grid,
    };

    try {
      const res = await fetch(this._apiUrl('/api/captcha/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqPayload),
      });
      const data = await res.json();

      this.dispatchEvent(
        new CustomEvent('captcha-verify-attempt', {
          detail: { requestBody: reqPayload, response: data },
          bubbles: true,
          composed: true,
        })
      );

      if (data.verified) {
        this._verified = true;
        this._passToken = data.passToken;
        this._lastRecipeId = data.craftResult?.id || null;
        this._stopTimer();
        this._syncHiddenInput();
        this._els.arrow.classList.add('solved');
        this._els.targetSlot.classList.add('solved');
        this._renderGridAndPalette();

        const label = data.craftResult ? `${data.craftResult.zh} (${data.craftResult.en})` : '目标物品';
        this._setStatus(`✔ 验证通过！成功合成：${label}`, 'success');

        this.dispatchEvent(
          new CustomEvent('captcha-verified', {
            detail: {
              passToken: data.passToken,
              expiresAt: data.expiresAt,
              craftResult: data.craftResult,
              solveTimeMs: data.solveTimeMs,
            },
            bubbles: true,
            composed: true,
          })
        );
      } else {
        this._remainingAttempts = typeof data.remainingAttempts === 'number' ? data.remainingAttempts : 0;
        if (this._remainingAttempts <= 0 || data.errorCode === 'CHALLENGE_EXPIRED' || data.errorCode === 'CHALLENGE_CONSUMED') {
          this._expired = true;
          this._stopTimer();
        }
        this._els.grid.classList.remove('shake');
        void this._els.grid.offsetWidth;
        this._els.grid.classList.add('shake');
        this._renderGridAndPalette();
        this._setStatus(data.message || '合成配方不正确', 'error');
      }
    } catch (err) {
      this._setStatus(err.message || '验证请求异常', 'error');
      this.dispatchEvent(new CustomEvent('captcha-error', { detail: { message: err.message }, bubbles: true, composed: true }));
    } finally {
      this._setLoading(false);
    }
  }
}

if (!customElements.get('mc-craft-captcha')) {
  customElements.define('mc-craft-captcha', MCCraftCaptchaElement);
}

window.MCCraftCaptcha = {
  Element: MCCraftCaptchaElement,
};
