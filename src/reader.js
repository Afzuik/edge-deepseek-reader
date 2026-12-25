(() => {
  const configuration = window.__INK_READER_CONFIG__;
  delete window.__INK_READER_CONFIG__;
  if (!configuration) return;
  if (window.InkReader && window.InkReader.protocol !== 2) {
    alert("墨读已更新，请刷新这个阅读器页面，再点击扩展图标。");
    return;
  }
  if (window.InkReader) {
    window.InkReader.update(configuration);
    window.InkReader.open();
    return;
  }

  const frame = document.querySelector("#__rv_dataSource");
  const articleDocument = frame?.contentDocument;
  if (!articleDocument) {
    alert("墨读：尚未找到 Edge 阅读器正文，请等待页面加载完成后重试。");
    return;
  }

  const THEMES = {
    paper: { background: "#f7f3e8", surface: "#fffdf7", text: "#2d2b27", muted: "#716c61", accent: "#8a5a2b", code: "#eee8da", scheme: "light" },
    white: { background: "#ffffff", surface: "#ffffff", text: "#24272b", muted: "#68707a", accent: "#2563a9", code: "#f2f4f7", scheme: "light" },
    sepia: { background: "#f3e6ce", surface: "#f9efdc", text: "#403326", muted: "#806c54", accent: "#945e25", code: "#e9d8ba", scheme: "light" },
    green: { background: "#e8efe5", surface: "#f2f7ef", text: "#29372d", muted: "#647267", accent: "#397047", code: "#dbe6d8", scheme: "light" },
    dark: { background: "#171a1d", surface: "#202429", text: "#d8dadd", muted: "#989fa8", accent: "#75b7e6", code: "#292f35", scheme: "dark" }
  };
  const FONT_STACKS = {
    system: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    sans: 'Arial, "PingFang SC", "Microsoft YaHei", sans-serif',
    serif: 'Georgia, "Times New Roman", "Songti SC", SimSun, serif',
    song: '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", SimSun, serif',
    hei: '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
    kai: '"Kaiti SC", KaiTi, "STKaiti", serif'
  };
  const state = {
    settings: configuration.settings,
    hasApiKey: configuration.hasApiKey,
    records: new Map(),
    activeRequest: null,
    translatedBlocks: 0
  };

  const topStyle = document.createElement("style");
  topStyle.id = "ink-reader-ui-style";
  topStyle.textContent = configuration.css;
  document.head.append(topStyle);

  const root = document.createElement("div");
  root.id = "ink-reader-root";
  root.className = "notranslate";
  root.translate = "no";
  root.innerHTML = `
    <button class="ink-fab" type="button" title="打开墨读" aria-label="打开墨读"><span>墨</span><b>墨读</b></button>
    <aside class="ink-panel" aria-label="墨读设置" hidden>
      <header class="ink-header">
        <div><span class="ink-brand-mark">墨</span><strong>墨读</strong><small>DeepSeek 阅读助手</small></div>
        <button class="ink-icon-button" data-action="close" type="button" aria-label="关闭面板">×</button>
      </header>
      <div class="ink-panel-body">
        <section class="ink-section ink-translation-section">
          <div class="ink-section-title"><h2>翻译</h2><span data-role="key-status"></span></div>
          <label class="ink-field">目标语言
            <select data-setting="targetLanguage">
              <option>简体中文</option><option>繁体中文</option><option>英语</option><option>日语</option><option>韩语</option><option>法语</option><option>德语</option><option>西班牙语</option><option>俄语</option>
            </select>
          </label>
          <label class="ink-check"><input type="checkbox" data-setting="bilingual"><span>双语对照（保留原文）</span></label>
          <div class="ink-button-row">
            <button class="ink-primary" data-action="translate" type="button">翻译全文</button>
            <button data-action="restore" type="button" disabled>恢复原文</button>
          </div>
          <div class="ink-progress" hidden><i></i></div>
          <p class="ink-status" data-role="status" aria-live="polite">按段落分批翻译，代码和链接保持原样。</p>
        </section>

        <section class="ink-section">
          <div class="ink-section-title"><h2>阅读排版</h2><button class="ink-link" data-action="defaults" type="button">恢复默认</button></div>
          <div class="ink-themes" role="group" aria-label="阅读主题">
            <button type="button" data-theme="paper" title="米白"><i style="--swatch:#f7f3e8"></i>米白</button>
            <button type="button" data-theme="white" title="纯白"><i style="--swatch:#fff"></i>纯白</button>
            <button type="button" data-theme="sepia" title="羊皮纸"><i style="--swatch:#f3e6ce"></i>羊皮</button>
            <button type="button" data-theme="green" title="护眼绿"><i style="--swatch:#e8efe5"></i>护眼</button>
            <button type="button" data-theme="dark" title="深色"><i style="--swatch:#171a1d"></i>深色</button>
          </div>
          <label class="ink-field">正文字体
            <select data-setting="fontFamily">
              <option value="system">系统默认</option><option value="sans">无衬线</option><option value="serif">衬线</option><option value="song">宋体</option><option value="hei">黑体</option><option value="kai">楷体</option><option value="custom">自定义字体栈</option>
            </select>
          </label>
          <label class="ink-field" data-role="custom-font" hidden>自定义 font-family
            <input type="text" data-setting="customFont" placeholder='例如："LXGW WenKai", KaiTi, serif' spellcheck="false">
          </label>
          <label class="ink-range"><span>正文字号 <output data-output="fontSize"></output></span><input type="range" min="14" max="36" step="1" data-setting="fontSize"></label>
          <label class="ink-range"><span>行间距 <output data-output="lineHeight"></output></span><input type="range" min="1.2" max="2.6" step="0.05" data-setting="lineHeight"></label>
          <label class="ink-range"><span>段落间距 <output data-output="paragraphSpacing"></output></span><input type="range" min="0" max="56" step="1" data-setting="paragraphSpacing"></label>
          <label class="ink-range"><span>正文宽度 <output data-output="contentWidth"></output></span><input type="range" min="520" max="1400" step="20" data-setting="contentWidth"></label>
        </section>

        <details class="ink-section ink-details">
          <summary>自定义 CSS <span>高级</span></summary>
          <p>作用于阅读器正文，可使用 <code>p</code>、<code>h1</code>、<code>#contentContainer</code> 等选择器。</p>
          <textarea data-setting="customCss" rows="8" spellcheck="false" placeholder="例如：\np:first-letter {\n  font-size: 2em;\n  color: #9a5b22;\n}"></textarea>
          <button data-action="clear-css" type="button">清空自定义 CSS</button>
        </details>

        <details class="ink-section ink-details">
          <summary>DeepSeek 设置 <span data-role="api-dot"></span></summary>
          <label class="ink-field">API Key
            <input type="password" data-role="api-key" autocomplete="off" placeholder="sk-..." spellcheck="false">
          </label>
          <label class="ink-field">模型
            <input type="text" data-setting="model" value="deepseek-chat" spellcheck="false">
          </label>
          <div class="ink-button-row">
            <button data-action="save-api" type="button">保存 API 设置</button>
            <button data-action="clear-api" type="button">清除 Key</button>
          </div>
          <p>Key 仅保存在扩展本地存储。请求从扩展后台直接发送至 api.deepseek.com。</p>
        </details>
      </div>
      <footer>设置自动保存 · 点击扩展图标可再次打开</footer>
    </aside>`;
  document.body.append(root);

  const panel = root.querySelector(".ink-panel");
  const fab = root.querySelector(".ink-fab");
  const status = root.querySelector('[data-role="status"]');
  const progress = root.querySelector(".ink-progress");
  const progressBar = progress.querySelector("i");
  const translateButton = root.querySelector('[data-action="translate"]');
  const restoreButton = root.querySelector('[data-action="restore"]');
  let persistTimer;

  function send(message) {
    if (typeof window.__inkReaderBridge !== "function") {
      setStatus("扩展桥接已断开，请重新点击扩展图标。", true);
      return false;
    }
    window.__inkReaderBridge(JSON.stringify(message));
    return true;
  }

  function setStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle("is-error", error);
  }

  function open() {
    panel.hidden = false;
    fab.hidden = true;
  }

  function close() {
    panel.hidden = true;
    fab.hidden = false;
  }

  function updateOutputs() {
    const values = {
      fontSize: `${state.settings.fontSize} px`,
      lineHeight: Number(state.settings.lineHeight).toFixed(2),
      paragraphSpacing: `${state.settings.paragraphSpacing} px`,
      contentWidth: `${state.settings.contentWidth} px`
    };
    for (const [key, value] of Object.entries(values)) {
      root.querySelector(`[data-output="${key}"]`).value = value;
    }
    root.querySelector('[data-role="custom-font"]').hidden = state.settings.fontFamily !== "custom";
    root.querySelectorAll("[data-theme]").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.theme === state.settings.theme);
    });
    root.querySelector('[data-role="key-status"]').textContent = state.hasApiKey ? "API 已配置" : "需要 API Key";
    root.querySelector('[data-role="api-dot"]').textContent = state.hasApiKey ? "● 已配置" : "○ 未配置";
    root.querySelector('[data-role="api-key"]').placeholder = state.hasApiKey ? "已保存；输入新 Key 可替换" : "sk-...";
  }

  function syncControls() {
    root.querySelectorAll("[data-setting]").forEach((control) => {
      const key = control.dataset.setting;
      if (control.type === "checkbox") control.checked = Boolean(state.settings[key]);
      else control.value = state.settings[key];
    });
    updateOutputs();
  }

  function applyStyles() {
    const settings = state.settings;
    const theme = THEMES[settings.theme] || THEMES.paper;
    const font = settings.fontFamily === "custom" && settings.customFont.trim()
      ? settings.customFont.trim()
      : FONT_STACKS[settings.fontFamily] || FONT_STACKS.system;
    let style = articleDocument.getElementById("ink-reader-article-style");
    if (!style) {
      style = articleDocument.createElement("style");
      style.id = "ink-reader-article-style";
      articleDocument.head.append(style);
    }
    style.textContent = `
      :root { color-scheme: ${theme.scheme}; }
      html, body { background: ${theme.background} !important; color: ${theme.text} !important; }
      body { font-family: ${font} !important; }
      #__reading__mode__content_container { background: ${theme.background} !important; }
      #contentContainer {
        box-sizing: border-box !important;
        width: min(${settings.contentWidth}px, calc(100% - 40px)) !important;
        max-width: ${settings.contentWidth}px !important;
        margin: 24px auto 72px !important;
        padding: clamp(24px, 4vw, 52px) clamp(22px, 5vw, 64px) clamp(48px, 7vw, 88px) !important;
        background: ${theme.surface} !important;
        color: ${theme.text} !important;
        box-shadow: 0 2px 24px color-mix(in srgb, ${theme.text} 8%, transparent) !important;
      }
      #contentContainer, #contentContainer p, #contentContainer li, #contentContainer blockquote,
      #contentContainer td, #contentContainer th, #contentContainer figcaption {
        font-family: ${font} !important;
      }
      #contentContainer p, #contentContainer li, #contentContainer blockquote,
      #contentContainer td, #contentContainer th, #contentContainer figcaption {
        font-size: ${settings.fontSize}px !important;
        line-height: ${settings.lineHeight} !important;
        color: ${theme.text} !important;
      }
      #contentContainer p, #contentContainer blockquote, #contentContainer figcaption {
        margin-block: 0 ${settings.paragraphSpacing}px !important;
      }
      #contentContainer ul, #contentContainer ol {
        margin-block: 0 ${settings.paragraphSpacing}px !important;
        padding-left: 1.6em !important;
      }
      #contentContainer li { margin-block: ${Math.round(settings.paragraphSpacing / 3)}px !important; }
      #contentContainer strong, #contentContainer b { font-weight: 700 !important; }
      #contentContainer em, #contentContainer i { font-style: italic !important; }
      #contentContainer mark {
        padding: 0.08em 0.25em; border-radius: 3px;
        background: color-mix(in srgb, ${theme.accent} 20%, transparent) !important;
        color: ${theme.text} !important;
      }
      #contentContainer h1, #contentContainer h2, #contentContainer h3,
      #contentContainer h4, #contentContainer h5, #contentContainer h6,
      #contentContainer .cpp-section {
        font-family: ${font} !important;
        color: ${theme.text} !important;
        font-weight: 700 !important;
        line-height: 1.35 !important;
        text-wrap: balance;
      }
      #contentContainer h1 {
        font-size: ${Math.round(settings.fontSize * 1.9)}px !important;
        line-height: 1.25 !important;
        margin: 0 0 1em !important;
        letter-spacing: -0.02em;
      }
      #contentContainer h2 {
        font-size: ${Math.round(settings.fontSize * 1.55)}px !important;
        margin: 2em 0 0.85em !important;
        padding-bottom: 0.35em !important;
        border-bottom: 1px solid color-mix(in srgb, ${theme.text} 16%, transparent) !important;
      }
      #contentContainer h3 {
        font-size: ${Math.round(settings.fontSize * 1.32)}px !important;
        margin: 1.8em 0 0.7em !important;
      }
      #contentContainer h4 {
        font-size: ${Math.round(settings.fontSize * 1.16)}px !important;
        margin: 1.6em 0 0.6em !important;
      }
      #contentContainer h5 {
        font-size: ${Math.round(settings.fontSize * 1.06)}px !important;
        margin: 1.5em 0 0.55em !important;
      }
      #contentContainer h6 {
        font-size: ${settings.fontSize}px !important;
        margin: 1.4em 0 0.5em !important;
        color: ${theme.muted} !important;
        letter-spacing: 0.02em;
      }
      #contentContainer > :is(h1, h2, h3, h4, h5, h6):first-child { margin-top: 0 !important; }
      #contentContainer .cpp-section {
        display: block !important;
        font-size: ${Math.round(settings.fontSize * 1.32)}px !important;
        margin: 2em 0 1em !important;
        padding: 0.85em 0 0 !important;
        border-top: 1px solid color-mix(in srgb, ${theme.text} 18%, transparent) !important;
      }
      #contentContainer > .cpp-section:first-child { margin-top: 0 !important; }
      #contentContainer a { color: ${theme.accent} !important; text-underline-offset: 3px; }
      #contentContainer hr {
        height: 1px !important;
        margin: 2.5em 0 !important;
        border: 0 !important;
        background: color-mix(in srgb, ${theme.text} 18%, transparent) !important;
      }
      #contentContainer pre {
        margin: 1.4em 0 !important;
        background: ${theme.code} !important; color: ${theme.text} !important;
        border: 1px solid color-mix(in srgb, ${theme.text} 10%, transparent) !important;
        border-radius: 8px; padding: 18px !important; overflow: auto;
        line-height: 1.55 !important; tab-size: 4;
      }
      #contentContainer code {
        padding: 0.12em 0.35em; border-radius: 4px;
        background: ${theme.code} !important; color: ${theme.text} !important;
        font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace !important;
        font-size: 0.88em !important;
      }
      #contentContainer pre code { padding: 0 !important; background: transparent !important; font-size: 0.9em !important; }
      #contentContainer :is(blockquote, .cpp-note, div.note, aside.note, .callout, .admonition, [role="note"]) {
        --ink-callout-accent: ${theme.accent};
        --ink-callout-background: color-mix(in srgb, ${theme.text} 4%, ${theme.surface});
        box-sizing: border-box !important;
        display: block !important;
        margin: 1.6em 0 !important;
        padding: 18px 22px !important;
        border: 1px solid color-mix(in srgb, ${theme.text} 14%, transparent) !important;
        border-left: 4px solid var(--ink-callout-accent) !important;
        border-radius: 10px !important;
        background: var(--ink-callout-background) !important;
        color: ${theme.text} !important;
      }
      #contentContainer .cpp-note.cpp-lightgreenbackground {
        --ink-callout-accent: #4b9660;
        --ink-callout-background: color-mix(in srgb, #4b9660 9%, ${theme.surface});
      }
      #contentContainer .cpp-note.cpp-lightredbackground {
        --ink-callout-accent: #c65b5b;
        --ink-callout-background: color-mix(in srgb, #c65b5b 9%, ${theme.surface});
      }
      #contentContainer .cpp-note.cpp-lightpurplebackground {
        --ink-callout-accent: #9270b8;
        --ink-callout-background: color-mix(in srgb, #9270b8 9%, ${theme.surface});
      }
      #contentContainer :is(.cpp-note-title, .callout-title, .admonition-title) {
        margin: 0 0 14px !important;
        padding: 0 0 10px !important;
        border-bottom: 1px solid color-mix(in srgb, ${theme.text} 14%, transparent) !important;
        font-size: ${Math.round(settings.fontSize * 1.06)}px !important;
        font-weight: 700 !important;
        line-height: 1.4 !important;
      }
      #contentContainer :is(blockquote, .cpp-note, div.note, aside.note, .callout, .admonition, [role="note"]) > :first-child { margin-top: 0 !important; }
      #contentContainer :is(blockquote, .cpp-note, div.note, aside.note, .callout, .admonition, [role="note"]) > :last-child { margin-bottom: 0 !important; }
      #contentContainer img { max-width: 100% !important; height: auto; }
      #contentContainer .ink-original { color: ${theme.muted} !important; }
      #contentContainer .ink-original * { color: ${theme.muted} !important; }
      #contentContainer .ink-translation { display: block !important; margin-top: 0.35em; border-left: 3px solid ${theme.accent} !important; padding-left: 14px !important; }
      ${settings.customCss}
    `;
    let topArticleStyle = document.getElementById("ink-reader-top-style");
    if (!topArticleStyle) {
      topArticleStyle = document.createElement("style");
      topArticleStyle.id = "ink-reader-top-style";
      document.head.append(topArticleStyle);
    }
    topArticleStyle.textContent = `body, #main_container { background: ${theme.background} !important; }`;
  }

  function persist() {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => send({ type: "save-settings", settings: state.settings }), 250);
  }

  function onSettingChange(control) {
    const key = control.dataset.setting;
    let value = control.type === "checkbox" ? control.checked : control.value;
    if (["fontSize", "lineHeight", "paragraphSpacing", "contentWidth"].includes(key)) value = Number(value);
    state.settings[key] = value;
    updateOutputs();
    applyStyles();
    if (key === "bilingual") {
      for (const record of state.records.values()) displayRecord(record);
    }
    persist();
  }

  const BLOCK_SELECTOR = "h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,td,th,dt,dd,caption";
  const EXCLUDED = "pre,script,style,noscript,template,iframe,video,audio,[hidden]";
  const PROTECTED = EXCLUDED + ',code,kbd,samp,var,math,svg,img,picture,br,hr,[translate="no"],.notranslate';
  const MARKER = /\{\{(OPEN|CLOSE|CODE|KEEP)_(\d+)\}\}/g;

  // Edge sometimes puts all the prose in <font _mstmutation> and moves
  // inline code after it. Only repair gaps when the mapping is unambiguous.
  function repairCodeGaps(text, codes) {
    const gaps = /(?<=[^\s.?!]) {2,}(?=\S)| (?=[).,;:!?。，）])|(?<=[:：])(?=[.。])|(?<=\b(?:write|type|enter|use|put|add|insert|specify)) (?=(?:in|on|into|as|to)\b)/gi;
    if ((text.match(gaps) || []).length !== codes.length) return null;
    let index = 0;
    return text.replace(gaps, (space, offset) => {
      const beforePunctuation = /^[).,;:!?。，）]/.test(text.slice(offset + space.length));
      return (space ? " " : "") + codes[index++] + (beforePunctuation ? "" : " ");
    });
  }

  function tokenizeBlock(nodes) {
    const templates = [];
    function encode(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.data.replace(MARKER, (literal) => {
          const id = templates.push(articleDocument.createTextNode(literal)) - 1;
          return `{{KEEP_${id}}}`;
        });
      }
      const id = templates.push(node) - 1;
      if (node.nodeType !== Node.ELEMENT_NODE || node.matches(PROTECTED) || !node.textContent.trim()) {
        return node.nodeName === "CODE" ? `{{CODE_${id}}}` : `{{KEEP_${id}}}`;
      }
      const inner = [...node.childNodes].map(encode).join("");
      if (node.matches("font[_mstmutation],font[_msthash]")) return inner;
      return `{{OPEN_${id}}}${inner}{{CLOSE_${id}}}`;
    }

    let text = nodes.map(encode).join("");
    let detached;
    const tail = text.match(/(?:\s*\{\{CODE_\d+\}\})+\s*$/);
    if (tail && tail.index > 0) {
      const prose = text.slice(0, tail.index);
      const codes = tail[0].match(MARKER);
      const edgeWrapper = nodes.some((node) => node.matches?.("font[_mstmutation],font[_msthash]"));
      if (edgeWrapper || (/[.!?。！？]$/.test(prose) && tail[0].startsWith("{{"))) {
        const repaired = repairCodeGaps(prose, codes);
        if (repaired) text = repaired;
        else if (edgeWrapper) detached = codes;
      }
    }
    return { text, templates, detached };
  }

  function extractBlocks() {
    restoreTranslations(false);
    const container = articleDocument.querySelector("#contentContainer") || articleDocument.body;
    const blocks = [];
    function addRun(nodes) {
      if (!nodes.length) return;
      const { text, templates, detached } = tokenizeBlock(nodes);
      if (!/\p{L}/u.test(text.replace(MARKER, ""))) return;
      const id = `block-${blocks.length}`;
      state.records.set(id, { nodes, templates, text, translation: null, wrapper: null });
      blocks.push({ id, text, detached });
    }
    for (const element of container.querySelectorAll(BLOCK_SELECTOR)) {
      if (element.closest(PROTECTED)) continue;
      // Keep nested paragraphs and sublists independent of their parent's prose.
      let run = [];
      for (const node of element.childNodes) {
        if (node.nodeType === Node.ELEMENT_NODE &&
            (node.matches(EXCLUDED) || node.matches(BLOCK_SELECTOR) || node.querySelector(BLOCK_SELECTOR))) {
          addRun(run);
          run = [];
        } else {
          run.push(node);
        }
      }
      addRun(run);
    }
    return blocks;
  }

  // Only local DOM nodes can introduce markup. Model output is always text.
  function renderText(record, text) {
    const fragment = articleDocument.createDocumentFragment();
    let parent = fragment;
    let start = 0;
    for (const match of text.matchAll(MARKER)) {
      if (match.index > start) parent.append(text.slice(start, match.index));
      const [, kind, id] = match;
      const template = record.templates[id];
      if (kind === "CLOSE") {
        parent = parent.parentNode;
      } else {
        const node = template.cloneNode(kind !== "OPEN");
        parent.append(node);
        if (kind === "OPEN") parent = node;
      }
      start = match.index + match[0].length;
    }
    if (start < text.length) parent.append(text.slice(start));
    return fragment;
  }

  function displayRecord(record) {
    if (!record.translation) return;
    const translated = renderText(record, record.translation);
    if (!record.wrapper) {
      record.wrapper = articleDocument.createElement("span");
      record.wrapper.translate = false;
      record.nodes[0].before(record.wrapper);
      for (const node of record.nodes) node.remove();
    }
    if (state.settings.bilingual) {
      const original = articleDocument.createElement("span");
      original.className = "ink-original";
      original.append(renderText(record, record.text));
      const translation = articleDocument.createElement("span");
      translation.className = "ink-translation";
      translation.append(translated);
      translation.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
      record.wrapper.replaceChildren(original, translation);
    } else {
      record.wrapper.replaceChildren(translated);
    }
  }

  function applyTranslations(translations) {
    for (const { id, text } of translations) {
      const record = state.records.get(id);
      if (!record || record.translation) continue;
      record.translation = text;
      displayRecord(record);
      state.translatedBlocks += 1;
    }
    restoreButton.disabled = !state.translatedBlocks;
  }

  function restoreTranslations(showStatus = true) {
    if (state.activeRequest) {
      send({ type: "cancel", requestId: state.activeRequest });
      finishTranslation();
    }
    for (const record of state.records.values()) {
      record.wrapper?.replaceWith(...record.nodes);
    }
    state.records.clear();
    state.translatedBlocks = 0;
    restoreButton.disabled = true;
    if (showStatus) setStatus("已恢复为本次翻译前的正文。Edge 自带翻译的内容也会恢复到点击翻译时的状态。");
  }

  function beginTranslation() {
    if (state.activeRequest) {
      send({ type: "cancel", requestId: state.activeRequest });
      return;
    }
    const blocks = extractBlocks();
    if (!blocks.length) {
      setStatus("没有找到可翻译的正文。", true);
      return;
    }
    state.activeRequest = `translation-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    translateButton.textContent = "取消翻译";
    restoreButton.disabled = true;
    progress.hidden = false;
    progressBar.style.width = "0%";
    setStatus(`准备翻译 ${blocks.length} 个段落…`);
    if (!send({ type: "translate", requestId: state.activeRequest, blocks, settings: state.settings })) finishTranslation();
  }

  function finishTranslation() {
    state.activeRequest = null;
    translateButton.textContent = "重新翻译";
    progress.hidden = true;
  }

  function receive(message) {
    if (message.requestId && message.requestId !== state.activeRequest) return;
    if (message.type === "translation-progress") {
      setStatus(message.message);
    } else if (message.type === "translation-partial") {
      applyTranslations(message.translations);
      progressBar.style.width = `${Math.round((message.completed / message.total) * 100)}%`;
      setStatus(`已处理 ${message.completed} / ${message.total} 段`);
    } else if (message.type === "translation-complete") {
      finishTranslation();
      const unchanged = message.unchanged ? `，${message.unchanged} 段无需改动` : "";
      const failure = message.failed ? `，${message.failed} 段重试后仍未通过检查，已保留原文` : "";
      setStatus(`已翻译 ${state.translatedBlocks} 段${unchanged}${failure}。`, Boolean(message.failed));
    } else if (message.type === "translation-error" || message.type === "translation-cancelled") {
      finishTranslation();
      setStatus(message.message, message.type === "translation-error");
    } else if (message.type === "settings-saved") {
      state.hasApiKey = message.hasApiKey;
      if (message.apiSaved) {
        root.querySelector('[data-role="api-key"]').value = "";
        setStatus("API 设置已保存。", false);
      } else if (message.apiCleared) {
        root.querySelector('[data-role="api-key"]').value = "";
        setStatus("API Key 已清除。", false);
      }
      updateOutputs();
    }
  }

  root.addEventListener("input", (event) => {
    if (event.target.matches("[data-setting]")) onSettingChange(event.target);
  });
  root.addEventListener("change", (event) => {
    if (event.target.matches("[data-setting]")) onSettingChange(event.target);
  });
  root.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button === fab) open();
    else if (button.dataset.action === "close") close();
    else if (button.dataset.action === "translate") beginTranslation();
    else if (button.dataset.action === "restore") restoreTranslations();
    else if (button.dataset.action === "defaults") {
      Object.assign(state.settings, {
        fontSize: 20, lineHeight: 1.8, paragraphSpacing: 18, contentWidth: 820,
        fontFamily: "system", customFont: "", theme: "paper"
      });
      syncControls();
      applyStyles();
      for (const record of state.records.values()) displayRecord(record);
      persist();
    } else if (button.dataset.action === "clear-css") {
      state.settings.customCss = "";
      root.querySelector('[data-setting="customCss"]').value = "";
      applyStyles();
      persist();
    } else if (button.dataset.action === "save-api") {
      const apiKey = root.querySelector('[data-role="api-key"]').value.trim();
      if (!apiKey && !state.hasApiKey) {
        setStatus("请输入 DeepSeek API Key。", true);
        return;
      }
      send({ type: "save-settings", settings: state.settings, apiKey });
    } else if (button.dataset.action === "clear-api") {
      send({ type: "save-settings", settings: state.settings, clearApiKey: true });
    } else if (button.dataset.theme) {
      state.settings.theme = button.dataset.theme;
      updateOutputs();
      applyStyles();
      persist();
    }
  });

  window.InkReader = {
    protocol: 2,
    open,
    receive,
    update(nextConfiguration) {
      state.settings = nextConfiguration.settings;
      state.hasApiKey = nextConfiguration.hasApiKey;
      syncControls();
      applyStyles();
      for (const record of state.records.values()) displayRecord(record);
    }
  };
  syncControls();
  applyStyles();
  open();
})();
