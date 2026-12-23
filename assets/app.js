(function () {
  "use strict";

  const DATA = window.SITE_DATA || { meta: {}, pinned: [], categories: [] };
  const STORAGE_KEYS = {
    theme: "doc_nav_theme",
    density: "doc_nav_density",
    favs: "doc_nav_favs_v1",
    recent: "doc_nav_recent_v1",
    custom: "doc_nav_custom_v1",
  };

  const ENGINES = [
    { id: "local", name: "站内检索", placeholder: "搜索站点名称、描述、域名或分类…", btn: "检索" },
    { id: "bing", name: "Bing", placeholder: "在 Bing 中搜索网页…", btn: "Bing", url: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
    { id: "google", name: "Google", placeholder: "在 Google 中搜索网页…", btn: "Google", url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
    { id: "github", name: "GitHub", placeholder: "在 GitHub 中搜索仓库…", btn: "GitHub", url: (q) => `https://github.com/search?q=${encodeURIComponent(q)}` },
    { id: "baidu", name: "百度", placeholder: "在百度中搜索…", btn: "百度", url: (q) => `https://www.baidu.com/s?wd=${encodeURIComponent(q)}` },
    { id: "juejin", name: "掘金", placeholder: "在掘金中搜索技术文章…", btn: "掘金", url: (q) => `https://juejin.cn/search?query=${encodeURIComponent(q)}` },
  ];

  const HOT_TAGS = ["微助教", "DeepSeek", "ChatGPT", "GitHub", "JSON", "翻译", "网盘", "配色", "图床", "API"];

  const AVATAR_GRADIENTS = [
    ["#4f46e5", "#7c3aed"],
    ["#0ea5e9", "#2563eb"],
    ["#06b6d4", "#0d9488"],
    ["#10b981", "#059669"],
    ["#f59e0b", "#ea580c"],
    ["#ec4899", "#e11d48"],
    ["#6366f1", "#06b6d4"],
    ["#8b5cf6", "#ec4899"],
    ["#3b82f6", "#14b8a6"],
    ["#f97316", "#f43f5e"],
  ];

  // State
  let currentView = "home";
  let currentSubGroup = "__all__";
  let currentEngine = "local";
  let searchQuery = "";
  let favUrls = loadJSON(STORAGE_KEYS.favs, []);
  let recentItems = loadJSON(STORAGE_KEYS.recent, []);
  let customItems = loadJSON(STORAGE_KEYS.custom, []);
  let allRenderObserver = null;
  let allRenderIndex = 0;

  // Build flat lookup for search & quick links
  const flatItems = [];
  const byUrl = new Map();

  function normalizeUrl(u) {
    return (u || "").trim().replace(/\/+$/, "").toLowerCase();
  }

  function safeUrl(u) {
    try {
      const parsed = new URL(u);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
    } catch (e) {}
    return "";
  }

  function extractDomain(u) {
    try {
      const h = new URL(u).hostname.toLowerCase();
      return h.startsWith("www.") ? h.slice(4) : h;
    } catch (e) {
      return "";
    }
  }

  function rebuildIndex() {
    flatItems.length = 0;
    byUrl.clear();

    const addItem = (item, catName, catSlug, groupName, isCustom = false) => {
      const url = safeUrl(item.u);
      if (!url) return;
      const norm = normalizeUrl(url);
      const enriched = {
        n: item.n,
        u: url,
        d: item.d || "",
        h: item.h || extractDomain(url),
        l: item.l || "",
        catName,
        catSlug,
        groupName,
        isCustom,
        norm,
        searchText: `${item.n} ${item.d || ""} ${item.h || ""} ${catName} ${groupName}`.toLowerCase(),
      };
      if (!byUrl.has(norm)) {
        byUrl.set(norm, enriched);
        flatItems.push(enriched);
      }
    };

    (DATA.pinned || []).forEach((p) => addItem(p, "我的常用", "home", "常用置顶"));
    customItems.forEach((p) => addItem(p, "我的收藏", "favorites", "自定义添加", true));
    (DATA.categories || []).forEach((cat) => {
      cat.groups.forEach((g) => {
        g.i.forEach((item) => addItem(item, cat.c, cat.s, g.g));
      });
    });
  }

  // Utilities
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function esc(str) {
    return String(str || "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[ch]);
  }

  function highlight(text, kw) {
    const safe = esc(text);
    if (!kw) return safe;
    const escapedKw = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    try {
      return safe.replace(new RegExp(`(${escapedKw})`, "gi"), '<mark class="hl">$1</mark>');
    } catch (e) {
      return safe;
    }
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function avatarStyle(seed) {
    const [a, b] = AVATAR_GRADIENTS[hashString(seed || "nav") % AVATAR_GRADIENTS.length];
    return `background: linear-gradient(135deg, ${a}, ${b});`;
  }

  function monogram(name) {
    const clean = (name || "?").trim().replace(/^[^\p{L}\p{N}]+/u, "");
    const first = clean.charAt(0) || (name || "?").charAt(0) || "?";
    return first.toUpperCase();
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  }

  function showToast(msg) {
    const stack = document.getElementById("toastStack");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      el.style.transition = "all 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, 2200);
  }

  // Lazy favicon loader via IntersectionObserver
  const faviconObserver = "IntersectionObserver" in window
    ? new IntersectionObserver((entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const img = entry.target;
          obs.unobserve(img);
          const src = img.getAttribute("data-src");
          if (src) {
            img.onload = () => img.classList.add("loaded");
            img.onerror = () => img.remove();
            img.src = src;
          }
        });
      }, { rootMargin: "200px 0px" })
    : null;

  function observeFavicons(root = document) {
    const imgs = root.querySelectorAll("img[data-src]");
    imgs.forEach((img) => {
      if (faviconObserver) {
        faviconObserver.observe(img);
      } else {
        const src = img.getAttribute("data-src");
        img.onload = () => img.classList.add("loaded");
        img.onerror = () => img.remove();
        img.src = src;
      }
    });
  }

  // Clock
  function updateClock() {
    const now = new Date();
    const h = now.getHours();
    const greet = h < 6 ? "夜深了" : h < 12 ? "上午好" : h < 14 ? "中午好" : h < 18 ? "下午好" : "晚上好";
    const pad = (n) => String(n).padStart(2, "0");
    const weeks = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

    document.getElementById("greetingText").textContent = greet;
    document.getElementById("clockText").textContent = `${pad(h)}:${pad(now.getMinutes())}`;
    document.getElementById("dateText").textContent = `${now.getMonth() + 1}月${now.getDate()}日 ${weeks[now.getDay()]}`;
  }

  // Theme & Density
  function syncThemeLabel() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    document.getElementById("themeLabel").textContent = isDark ? "浅色模式" : "深色模式";
  }

  function toggleTheme() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const next = isDark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem(STORAGE_KEYS.theme, next); } catch (e) {}
    syncThemeLabel();
  }

  function applyDensity() {
    const compact = localStorage.getItem(STORAGE_KEYS.density) === "compact";
    document.body.classList.toggle("compact", compact);
  }

  function toggleDensity() {
    const next = document.body.classList.contains("compact") ? "comfortable" : "compact";
    try { localStorage.setItem(STORAGE_KEYS.density, next); } catch (e) {}
    applyDensity();
    showToast(next === "compact" ? "已切换为紧凑视图" : "已切换为舒适视图");
  }

  // Favorites & Recent
  function isFav(url) {
    return favUrls.includes(normalizeUrl(url));
  }

  function totalFavCount() {
    const set = new Set([...favUrls, ...customItems.map((i) => normalizeUrl(i.u))]);
    return set.size;
  }

  function toggleFav(url, name) {
    const norm = normalizeUrl(url);
    const idx = favUrls.indexOf(norm);
    if (idx >= 0) {
      favUrls.splice(idx, 1);
      showToast(`已取消收藏「${name}」`);
    } else {
      favUrls.unshift(norm);
      showToast(`已收藏「${name}」`);
    }
    saveJSON(STORAGE_KEYS.favs, favUrls);
    renderNav();
    if (currentView === "favorites" || currentView === "home") {
      renderView();
    } else {
      // Update button states in place
      document.querySelectorAll(`[data-fav-url="${CSS.escape(norm)}"]`).forEach((btn) => {
        const active = isFav(url);
        btn.classList.toggle("starred", active);
        btn.closest(".site-card")?.classList.toggle("is-fav", active);
      });
    }
  }

  function recordRecent(url) {
    const norm = normalizeUrl(url);
    recentItems = [norm, ...recentItems.filter((x) => x !== norm)].slice(0, 12);
    saveJSON(STORAGE_KEYS.recent, recentItems);
    renderNav();
  }

  function deleteCustom(url, name) {
    const norm = normalizeUrl(url);
    customItems = customItems.filter((i) => normalizeUrl(i.u) !== norm);
    favUrls = favUrls.filter((x) => x !== norm);
    saveJSON(STORAGE_KEYS.custom, customItems);
    saveJSON(STORAGE_KEYS.favs, favUrls);
    rebuildIndex();
    renderNav();
    renderView();
    showToast(`已删除「${name}」`);
  }

  // Sidebar Rendering
  function renderNav() {
    const primaryNav = document.getElementById("primaryNav");
    const catNav = document.getElementById("categoryNav");

    const primary = [
      { id: "home", name: "探索精选", icon: "sparkles" },
      { id: "favorites", name: "我的收藏", icon: "star", count: totalFavCount() },
      { id: "recent", name: "最近访问", icon: "clock", count: recentItems.length },
      { id: "all", name: "全部站点", icon: "layout-grid", count: DATA.meta.uniqueCount || flatItems.length },
    ];

    primaryNav.innerHTML = primary.map((p) => `
      <button type="button" class="nav-item ${currentView === p.id && !searchQuery ? "active" : ""}" data-view="${p.id}">
        <span class="nav-icon"><i data-lucide="${p.icon}"></i></span>
        <span class="nav-name">${esc(p.name)}</span>
        ${typeof p.count === "number" ? `<span class="nav-count">${p.count}</span>` : ""}
      </button>
    `).join("");

    catNav.innerHTML = (DATA.categories || []).map((c) => `
      <button type="button" class="nav-item ${currentView === c.s && !searchQuery ? "active" : ""}" data-view="${c.s}">
        <span class="nav-icon" style="color:${esc(c.color)}"><i data-lucide="${esc(c.icon)}"></i></span>
        <span class="nav-name">${esc(c.c)}</span>
        <span class="nav-count">${c.count}</span>
      </button>
    `).join("");

    document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        navigateTo(btn.getAttribute("data-view"));
        closeMobileSidebar();
      });
    });

    refreshIcons();
  }

  function renderStats() {
    const meta = DATA.meta || {};
    const stats = document.getElementById("heroStats");
    stats.innerHTML = `
      <span class="stat-chip"><strong>${meta.categoryCount || 0}</strong> 大分类</span>
      <span class="stat-chip"><strong>${meta.groupCount || 0}</strong> 个分组</span>
      <span class="stat-chip"><strong>${meta.uniqueCount || 0}</strong> 个精选站点</span>
    `;
    document.getElementById("footerStats").textContent = `已收录 ${meta.uniqueCount || 0} 个精选站点`;
  }

  function renderEngines() {
    const tabs = document.getElementById("engineTabs");
    tabs.innerHTML = ENGINES.map((e) => `
      <button type="button" class="engine-tab ${e.id === currentEngine ? "active" : ""}" data-engine="${e.id}" role="tab" aria-selected="${e.id === currentEngine}">
        ${esc(e.name)}
      </button>
    `).join("");

    const active = ENGINES.find((e) => e.id === currentEngine) || ENGINES[0];
    document.getElementById("searchInput").placeholder = active.placeholder;
    document.getElementById("searchSubmitText").textContent = active.btn;

    tabs.querySelectorAll("[data-engine]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentEngine = btn.getAttribute("data-engine");
        renderEngines();
        document.getElementById("searchInput").focus();
        if (currentEngine !== "local" && searchQuery) {
          // Keep current view visible when switching to external engine
          renderView();
        }
      });
    });

    const hotTags = document.getElementById("hotTags");
    hotTags.innerHTML = `<span class="hot-label">快捷检索:</span>` + HOT_TAGS.map((t) =>
      `<button type="button" class="hot-tag" data-tag="${esc(t)}">${esc(t)}</button>`
    ).join("");

    hotTags.querySelectorAll("[data-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentEngine = "local";
        searchQuery = btn.getAttribute("data-tag");
        document.getElementById("searchInput").value = searchQuery;
        document.getElementById("searchClearBtn").hidden = false;
        renderEngines();
        renderNav();
        renderView();
      });
    });
  }

  // Card Builders
  function avatarHTML(name, domain) {
    const bg = avatarStyle(domain || name);
    const letter = esc(monogram(name));
    const iconUrl = domain ? `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico` : "";
    return `
      <div class="site-avatar" style="${bg}">
        <span>${letter}</span>
        ${iconUrl ? `<img data-src="${esc(iconUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ""}
      </div>
    `;
  }

  function siteCardHTML(item, opts = {}) {
    const url = safeUrl(item.u);
    if (!url) return "";
    const domain = item.h || extractDomain(url);
    const norm = normalizeUrl(url);
    const starred = isFav(url);
    const kw = opts.highlight || "";
    const titleHtml = highlight(item.n, kw);
    const descHtml = item.d ? highlight(item.d, kw) : esc(domain);
    const groupTag = opts.showGroup && item.groupName ? `<span class="card-group-tag">${esc(item.groupName)}</span>` : "";

    return `
      <a class="site-card ${starred ? "is-fav" : ""}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-open-url="${esc(norm)}" title="${esc(item.n)}${item.d ? "\n" + item.d : ""}">
        <div class="card-actions">
          <button type="button" class="card-act-btn" data-copy-url="${esc(url)}" title="复制链接" aria-label="复制链接">
            <i data-lucide="copy"></i>
          </button>
          <button type="button" class="card-act-btn ${starred ? "starred" : ""}" data-fav-url="${esc(norm)}" data-raw-url="${esc(url)}" data-raw-name="${esc(item.n)}" title="${starred ? "取消收藏" : "加入收藏"}" aria-label="收藏">
            <i data-lucide="star"></i>
          </button>
          ${opts.allowDelete ? `
            <button type="button" class="card-act-btn danger" data-del-url="${esc(url)}" data-raw-name="${esc(item.n)}" title="删除" aria-label="删除">
              <i data-lucide="trash-2"></i>
            </button>
          ` : ""}
        </div>
        <div class="card-main">
          ${avatarHTML(item.n, domain)}
          <div class="card-info">
            <div class="card-title-row">
              <span class="card-title">${titleHtml}</span>
              ${item.l === "en" ? '<span class="lang-badge">EN</span>' : ""}
            </div>
            <div class="card-desc">${descHtml}</div>
          </div>
        </div>
        <div class="card-foot">
          <span class="card-domain">${esc(domain)}</span>
          ${groupTag}
        </div>
      </a>
    `;
  }

  function quickTileHTML(item) {
    const url = safeUrl(item.u);
    if (!url) return "";
    const domain = item.h || extractDomain(url);
    return `
      <a class="quick-tile" href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-open-url="${esc(normalizeUrl(url))}">
        ${avatarHTML(item.n, domain)}
        <div class="quick-meta">
          <div class="quick-name">${esc(item.n)}</div>
          <div class="quick-desc">${esc(item.d || domain)}</div>
        </div>
      </a>
    `;
  }

  // Pick curated spotlight items
  function pickByNames(names) {
    const res = [];
    const seen = new Set();
    for (const target of names) {
      const lower = target.toLowerCase();
      const found = flatItems.find((i) => i.n.toLowerCase() === lower) ||
                    flatItems.find((i) => i.n.toLowerCase().includes(lower));
      if (found && !seen.has(found.norm)) {
        seen.add(found.norm);
        res.push(found);
      }
    }
    return res;
  }

  function disconnectAllObserver() {
    if (allRenderObserver) {
      allRenderObserver.disconnect();
      allRenderObserver = null;
    }
  }

  // Views
  function renderHome(container) {
    const pinned = (DATA.pinned || []).map((p) => byUrl.get(normalizeUrl(p.u))).filter(Boolean);
    const hotQuick = pickByNames(["Github", "DeepSeek", "ChatGPT", "EJson", "百度翻译", "Linux命令大全", "Bilibili", "Notion"]);
    const quickList = [...pinned];
    hotQuick.forEach((h) => {
      if (!quickList.some((q) => q.norm === h.norm)) quickList.push(h);
    });

    const recentResolved = recentItems.map((u) => byUrl.get(u)).filter(Boolean).slice(0, 8);
    const aiCat = DATA.categories.find((c) => c.s === "XYzgen");
    const devCat = DATA.categories.find((c) => c.s === "9wpkeo");

    const aiPreview = aiCat ? aiCat.groups[0].i.slice(0, 8).map((i) => byUrl.get(normalizeUrl(i.u)) || i) : [];
    const devPreview = devCat ? devCat.groups[0].i.slice(0, 8).map((i) => byUrl.get(normalizeUrl(i.u)) || i) : [];

    container.innerHTML = `
      <section class="section-block">
        <div class="section-head">
          <h2 class="section-title"><span class="sec-dot"></span>常用直达</h2>
          <button type="button" class="link-more" data-jump="favorites">我的收藏 <i data-lucide="chevron-right"></i></button>
        </div>
        <div class="quick-grid">
          ${quickList.slice(0, 8).map(quickTileHTML).join("")}
        </div>
      </section>

      ${recentResolved.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2 class="section-title"><span class="sec-dot" style="background:#06b6d4"></span>最近访问</h2>
            <button type="button" class="link-more" data-jump="recent">查看全部 <i data-lucide="chevron-right"></i></button>
          </div>
          <div class="quick-grid">
            ${recentResolved.map(quickTileHTML).join("")}
          </div>
        </section>
      ` : ""}

      <section class="section-block">
        <div class="section-head">
          <h2 class="section-title"><span class="sec-dot" style="background:#8b5cf6"></span>全部分类总览</h2>
          <button type="button" class="link-more" data-jump="all">浏览全部 ${DATA.meta.uniqueCount} 站 <i data-lucide="chevron-right"></i></button>
        </div>
        <div class="bento-grid">
          ${(DATA.categories || []).map((c) => `
            <button type="button" class="bento-card" style="--cat-color:${esc(c.color)}" data-jump="${esc(c.s)}">
              <div class="bento-top">
                <span class="bento-icon"><i data-lucide="${esc(c.icon)}"></i></span>
                <span class="bento-count">${c.count} 站</span>
              </div>
              <h3 class="bento-name">${esc(c.c)}</h3>
              <div class="bento-tags">
                ${c.groups.slice(0, 4).map((g) => `<span class="bento-tag">${esc(g.g)}</span>`).join("")}
              </div>
            </button>
          `).join("")}
        </div>
      </section>

      ${devPreview.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2 class="section-title"><span class="sec-dot" style="background:#4f46e5"></span>热门推荐 · 优质工具</h2>
            <button type="button" class="link-more" data-jump="9wpkeo">更多工具 <i data-lucide="chevron-right"></i></button>
          </div>
          <div class="site-grid">
            ${devPreview.map((item) => siteCardHTML(item)).join("")}
          </div>
        </section>
      ` : ""}

      ${aiPreview.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2 class="section-title"><span class="sec-dot" style="background:#ec4899"></span>热门 AI 助手</h2>
            <button type="button" class="link-more" data-jump="XYzgen">全部 AI 工具 <i data-lucide="chevron-right"></i></button>
          </div>
          <div class="site-grid">
            ${aiPreview.map((item) => siteCardHTML(item)).join("")}
          </div>
        </section>
      ` : ""}
    `;

    container.querySelectorAll("[data-jump]").forEach((el) => {
      el.addEventListener("click", () => navigateTo(el.getAttribute("data-jump")));
    });
  }

  function renderCategory(container, cat) {
    const groups = currentSubGroup === "__all__"
      ? cat.groups
      : cat.groups.filter((g) => g.g === currentSubGroup);

    container.innerHTML = `
      <div class="view-header">
        <div class="view-title-group">
          <span class="view-badge" style="background:${esc(cat.color)}"><i data-lucide="${esc(cat.icon)}"></i></span>
          <div>
            <h2 class="view-title">${esc(cat.c)}</h2>
            <p class="view-sub">共 ${cat.groups.length} 个细分分组 · ${cat.count} 个收录地址</p>
          </div>
        </div>
      </div>

      ${cat.groups.length > 1 ? `
        <div class="pill-bar">
          <button type="button" class="pill-btn ${currentSubGroup === "__all__" ? "active" : ""}" data-sub="__all__">
            全部 <span>${cat.count}</span>
          </button>
          ${cat.groups.map((g) => `
            <button type="button" class="pill-btn ${currentSubGroup === g.g ? "active" : ""}" data-sub="${esc(g.g)}">
              ${esc(g.g)} <span>${g.i.length}</span>
            </button>
          `).join("")}
        </div>
      ` : ""}

      ${groups.map((g) => `
        <section class="section-block">
          <div class="section-head">
            <h3 class="section-title">
              <span class="sec-dot" style="background:${esc(cat.color)}"></span>
              ${esc(g.g)}
              <span class="section-count">${g.i.length}</span>
            </h3>
          </div>
          <div class="site-grid">
            ${g.i.map((i) => siteCardHTML({ ...i, groupName: g.g, catName: cat.c, catSlug: cat.s })).join("")}
          </div>
        </section>
      `).join("")}
    `;

    container.querySelectorAll("[data-sub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentSubGroup = btn.getAttribute("data-sub");
        renderCategory(container, cat);
        bindCardInteractions(container);
        observeFavicons(container);
        refreshIcons();
      });
    });
  }

  function renderAll(container) {
    disconnectAllObserver();
    allRenderIndex = 0;

    container.innerHTML = `
      <div class="view-header">
        <div class="view-title-group">
          <span class="view-badge" style="background:linear-gradient(135deg,#4f46e5,#06b6d4)"><i data-lucide="layout-grid"></i></span>
          <div>
            <h2 class="view-title">全部站点目录</h2>
            <p class="view-sub">${DATA.meta.categoryCount} 大分类 · ${DATA.meta.groupCount} 个分组 · 去重后共 ${DATA.meta.uniqueCount} 个网址</p>
          </div>
        </div>
      </div>
      <div class="pill-bar">
        ${(DATA.categories || []).map((c) => `
          <button type="button" class="pill-btn" data-jump-cat="${esc(c.s)}">${esc(c.c)} <span>${c.count}</span></button>
        `).join("")}
      </div>
      <div id="allCatsMount"></div>
      <div id="loadSentinel" class="load-sentinel"></div>
    `;

    const mount = document.getElementById("allCatsMount");
    const sentinel = document.getElementById("loadSentinel");

    function appendNextCategories(batch = 2) {
      const cats = DATA.categories || [];
      if (allRenderIndex >= cats.length) {
        sentinel.textContent = "已展示全部分类";
        disconnectAllObserver();
        return;
      }
      const end = Math.min(cats.length, allRenderIndex + batch);
      let html = "";
      for (let i = allRenderIndex; i < end; i++) {
        const c = cats[i];
        html += `
          <div id="cat-anchor-${esc(c.s)}">
            <div class="all-cat-header" style="--cat-color:${esc(c.color)}">
              <span class="all-cat-icon"><i data-lucide="${esc(c.icon)}"></i></span>
              <h2>${esc(c.c)}</h2>
              <span class="section-count">${c.count}</span>
            </div>
            ${c.groups.map((g) => `
              <section class="section-block">
                <div class="section-head">
                  <h3 class="section-title">
                    <span class="sec-dot" style="background:${esc(c.color)}"></span>
                    ${esc(g.g)}
                    <span class="section-count">${g.i.length}</span>
                  </h3>
                </div>
                <div class="site-grid">
                  ${g.i.map((item) => siteCardHTML(item)).join("")}
                </div>
              </section>
            `).join("")}
          </div>
        `;
      }
      const temp = document.createElement("div");
      temp.innerHTML = html;
      while (temp.firstElementChild) {
        mount.appendChild(temp.firstElementChild);
      }
      allRenderIndex = end;
      bindCardInteractions(mount);
      observeFavicons(mount);
      refreshIcons();
      if (allRenderIndex >= cats.length) {
        sentinel.textContent = "已展示全部分类";
        disconnectAllObserver();
      } else {
        sentinel.textContent = "向下滚动加载更多分类…";
      }
    }

    appendNextCategories(2);

    container.querySelectorAll("[data-jump-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.getAttribute("data-jump-cat");
        const targetIdx = DATA.categories.findIndex((c) => c.s === slug);
        if (targetIdx >= allRenderIndex) {
          appendNextCategories(targetIdx - allRenderIndex + 1);
        }
        const el = document.getElementById(`cat-anchor-${slug}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    if ("IntersectionObserver" in window && allRenderIndex < DATA.categories.length) {
      allRenderObserver = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          appendNextCategories(2);
        }
      }, { rootMargin: "420px 0px" });
      allRenderObserver.observe(sentinel);
    }
  }

  function renderFavorites(container) {
    const customNorms = new Set(customItems.map((i) => normalizeUrl(i.u)));
    const starredOnly = favUrls
      .filter((u) => !customNorms.has(u))
      .map((u) => byUrl.get(u))
      .filter(Boolean);

    container.innerHTML = `
      <div class="view-header">
        <div class="view-title-group">
          <span class="view-badge" style="background:linear-gradient(135deg,#f59e0b,#f97316)"><i data-lucide="star"></i></span>
          <div>
            <h2 class="view-title">我的收藏</h2>
            <p class="view-sub">数据保存在当前浏览器中，支持随时导入导出备份</p>
          </div>
        </div>
        <div class="toolbar-row">
          <button type="button" class="btn btn-primary" id="openAddBmBtn"><i data-lucide="plus"></i>添加网址</button>
          <button type="button" class="btn btn-ghost" id="exportFavBtn"><i data-lucide="download"></i>导出</button>
          <button type="button" class="btn btn-ghost" id="importFavBtn"><i data-lucide="upload"></i>导入</button>
          <input type="file" id="importFavFile" accept="application/json" hidden />
        </div>
      </div>

      ${customItems.length ? `
        <section class="section-block">
          <div class="section-head">
            <h3 class="section-title"><span class="sec-dot" style="background:#f59e0b"></span>自定义添加 <span class="section-count">${customItems.length}</span></h3>
          </div>
          <div class="site-grid">
            ${customItems.map((i) => siteCardHTML({ ...i, groupName: "自定义" }, { allowDelete: true })).join("")}
          </div>
        </section>
      ` : ""}

      ${starredOnly.length ? `
        <section class="section-block">
          <div class="section-head">
            <h3 class="section-title"><span class="sec-dot"></span>收藏的站点 <span class="section-count">${starredOnly.length}</span></h3>
          </div>
          <div class="site-grid">
            ${starredOnly.map((i) => siteCardHTML(i, { showGroup: true })).join("")}
          </div>
        </section>
      ` : ""}

      ${!customItems.length && !starredOnly.length ? `
        <div class="empty-state">
          <i data-lucide="star"></i>
          <h3>还没有收藏的网址</h3>
          <p>点击任意站点卡片右上角的星标即可收藏，或点击上方「添加网址」新增专属快捷入口。</p>
          <button type="button" class="btn btn-primary" id="emptyAddBmBtn"><i data-lucide="plus"></i>添加第一个网址</button>
        </div>
      ` : ""}
    `;

    document.getElementById("openAddBmBtn")?.addEventListener("click", openBookmarkModal);
    document.getElementById("emptyAddBmBtn")?.addEventListener("click", openBookmarkModal);
    document.getElementById("exportFavBtn")?.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ favUrls, customItems }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "doc-nav-bookmarks.json";
      a.click();
      URL.revokeObjectURL(a.href);
      showToast("已导出收藏备份");
    });
    const fileInput = document.getElementById("importFavFile");
    document.getElementById("importFavBtn")?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (Array.isArray(parsed.customItems)) {
            customItems = parsed.customItems.filter((i) => i && i.n && safeUrl(i.u));
            saveJSON(STORAGE_KEYS.custom, customItems);
          }
          if (Array.isArray(parsed.favUrls)) {
            favUrls = parsed.favUrls.filter((x) => typeof x === "string");
            saveJSON(STORAGE_KEYS.favs, favUrls);
          }
          rebuildIndex();
          renderNav();
          renderView();
          showToast("已成功导入收藏数据");
        } catch (err) {
          showToast("文件格式不正确");
        }
      };
      reader.readAsText(file);
    });
  }

  function renderRecent(container) {
    const items = recentItems.map((u) => byUrl.get(u)).filter(Boolean);
    container.innerHTML = `
      <div class="view-header">
        <div class="view-title-group">
          <span class="view-badge" style="background:linear-gradient(135deg,#06b6d4,#0ea5e9)"><i data-lucide="clock"></i></span>
          <div>
            <h2 class="view-title">最近访问</h2>
            <p class="view-sub">自动记录你在本页点击过的常用站点（最多 12 条）</p>
          </div>
        </div>
        ${items.length ? `<button type="button" class="btn btn-ghost" id="clearRecentBtn"><i data-lucide="trash-2"></i>清空记录</button>` : ""}
      </div>

      ${items.length ? `
        <div class="site-grid">
          ${items.map((i) => siteCardHTML(i, { showGroup: true })).join("")}
        </div>
      ` : `
        <div class="empty-state">
          <i data-lucide="clock"></i>
          <h3>暂无访问记录</h3>
          <p>点击任意站点卡片后，它会自动出现在这里方便下次直达。</p>
        </div>
      `}
    `;

    document.getElementById("clearRecentBtn")?.addEventListener("click", () => {
      recentItems = [];
      saveJSON(STORAGE_KEYS.recent, recentItems);
      renderNav();
      renderView();
      showToast("已清空最近访问记录");
    });
  }

  function renderSearchResults(container, kw) {
    const q = kw.trim().toLowerCase();
    const matches = flatItems.filter((item) => item.searchText.includes(q));

    container.innerHTML = `
      <div class="view-header">
        <div class="view-title-group">
          <span class="view-badge" style="background:var(--accent)"><i data-lucide="search"></i></span>
          <div>
            <h2 class="view-title">搜索结果：${esc(kw)}</h2>
            <p class="view-sub">在 ${flatItems.length} 个收录地址中找到 ${matches.length} 个匹配项</p>
          </div>
        </div>
        <button type="button" class="btn btn-ghost" id="clearSearchViewBtn"><i data-lucide="x"></i>返回当前分类</button>
      </div>

      ${matches.length ? `
        <div class="site-grid">
          ${matches.slice(0, 120).map((i) => siteCardHTML(i, { highlight: kw.trim(), showGroup: true })).join("")}
        </div>
        ${matches.length > 120 ? `<p class="view-sub" style="text-align:center;margin-top:16px">仅展示前 120 条结果，请输入更精确的关键词缩小范围</p>` : ""}
      ` : `
        <div class="empty-state">
          <i data-lucide="search-x"></i>
          <h3>没有找到匹配「${esc(kw)}」的站点</h3>
          <p>你可以试试切换上方的 Bing / Google / GitHub 标签直接进行全网搜索。</p>
        </div>
      `}
    `;

    document.getElementById("clearSearchViewBtn")?.addEventListener("click", () => {
      clearSearch();
    });
  }

  function bindCardInteractions(root) {
    root.querySelectorAll("[data-open-url]").forEach((card) => {
      if (card.dataset.boundOpen) return;
      card.dataset.boundOpen = "1";
      card.addEventListener("click", () => {
        recordRecent(card.getAttribute("href"));
      });
    });

    root.querySelectorAll("[data-fav-url]").forEach((btn) => {
      if (btn.dataset.boundFav) return;
      btn.dataset.boundFav = "1";
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFav(btn.getAttribute("data-raw-url"), btn.getAttribute("data-raw-name"));
      });
    });

    root.querySelectorAll("[data-copy-url]").forEach((btn) => {
      if (btn.dataset.boundCopy) return;
      btn.dataset.boundCopy = "1";
      btn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const url = btn.getAttribute("data-copy-url");
        try {
          await navigator.clipboard.writeText(url);
          showToast("链接已复制到剪贴板");
        } catch (err) {
          showToast("复制失败，请手动复制");
        }
      });
    });

    root.querySelectorAll("[data-del-url]").forEach((btn) => {
      if (btn.dataset.boundDel) return;
      btn.dataset.boundDel = "1";
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        deleteCustom(btn.getAttribute("data-del-url"), btn.getAttribute("data-raw-name"));
      });
    });
  }

  function renderView() {
    disconnectAllObserver();
    const container = document.getElementById("viewContainer");

    if (searchQuery && currentEngine === "local") {
      renderSearchResults(container, searchQuery);
    } else if (currentView === "home") {
      renderHome(container);
    } else if (currentView === "favorites") {
      renderFavorites(container);
    } else if (currentView === "recent") {
      renderRecent(container);
    } else if (currentView === "all") {
      renderAll(container);
    } else {
      const cat = (DATA.categories || []).find((c) => c.s === currentView);
      if (cat) {
        renderCategory(container, cat);
      } else {
        currentView = "home";
        renderHome(container);
      }
    }

    bindCardInteractions(container);
    observeFavicons(container);
    refreshIcons();
  }

  function navigateTo(view) {
    currentView = view;
    currentSubGroup = "__all__";
    if (currentEngine === "local" && searchQuery) {
      searchQuery = "";
      document.getElementById("searchInput").value = "";
      document.getElementById("searchClearBtn").hidden = true;
    }
    try { history.replaceState(null, "", `#${view}`); } catch (e) {}
    renderNav();
    renderView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearSearch() {
    searchQuery = "";
    const input = document.getElementById("searchInput");
    input.value = "";
    document.getElementById("searchClearBtn").hidden = true;
    renderNav();
    renderView();
    input.focus();
  }

  // Mobile sidebar
  function openMobileSidebar() {
    document.getElementById("sidebar").classList.add("open");
    document.getElementById("sidebarScrim").classList.add("open");
  }

  function closeMobileSidebar() {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarScrim").classList.remove("open");
  }

  // Modal
  function openBookmarkModal() {
    const modal = document.getElementById("bookmarkModal");
    modal.hidden = false;
    document.getElementById("bmName").value = "";
    document.getElementById("bmUrl").value = "";
    document.getElementById("bmDesc").value = "";
    setTimeout(() => document.getElementById("bmName").focus(), 40);
    refreshIcons();
  }

  function closeBookmarkModal() {
    document.getElementById("bookmarkModal").hidden = true;
  }

  // Init
  function init() {
    rebuildIndex();
    applyDensity();
    syncThemeLabel();
    updateClock();
    setInterval(updateClock, 30000);

    // Restore hash route
    const hash = location.hash.replace(/^#/, "");
    if (hash && (["home", "favorites", "recent", "all"].includes(hash) || DATA.categories.some((c) => c.s === hash))) {
      currentView = hash;
    }

    renderStats();
    renderEngines();
    renderNav();
    renderView();

    // Events
    document.getElementById("brandHome").addEventListener("click", (e) => {
      e.preventDefault();
      navigateTo("home");
    });
    document.getElementById("themeToggleBtn").addEventListener("click", toggleTheme);
    document.getElementById("densityToggleBtn").addEventListener("click", toggleDensity);
    document.getElementById("openSidebarBtn").addEventListener("click", openMobileSidebar);
    document.getElementById("closeSidebarBtn").addEventListener("click", closeMobileSidebar);
    document.getElementById("sidebarScrim").addEventListener("click", closeMobileSidebar);
    document.getElementById("mobileSearchBtn").addEventListener("click", () => {
      document.getElementById("searchInput").focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    const searchInput = document.getElementById("searchInput");
    const searchClearBtn = document.getElementById("searchClearBtn");
    let timer = null;

    searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value;
      searchClearBtn.hidden = !searchQuery;
      if (currentEngine === "local") {
        clearTimeout(timer);
        timer = setTimeout(() => {
          renderNav();
          renderView();
        }, 90);
      }
    });

    searchClearBtn.addEventListener("click", clearSearch);

    document.getElementById("searchForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const q = searchInput.value.trim();
      if (!q) return;
      const engine = ENGINES.find((x) => x.id === currentEngine);
      if (engine && engine.url) {
        window.open(engine.url(q), "_blank", "noopener,noreferrer");
      } else {
        const first = flatItems.find((item) => item.searchText.includes(q.toLowerCase()));
        if (first) {
          recordRecent(first.u);
          window.open(first.u, "_blank", "noopener,noreferrer");
        }
      }
    });

    // Global keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA";
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      } else if (e.key === "/" && !isTyping) {
        e.preventDefault();
        searchInput.focus();
      } else if (e.key === "Escape") {
        if (!document.getElementById("bookmarkModal").hidden) {
          closeBookmarkModal();
        } else if (searchQuery) {
          clearSearch();
        } else {
          closeMobileSidebar();
        }
      }
    });

    // Back to top
    const topBtn = document.getElementById("backToTopBtn");
    window.addEventListener("scroll", () => {
      topBtn.classList.toggle("show", window.scrollY > 420);
    }, { passive: true });
    topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

    // Modal handlers
    document.getElementById("closeModalBtn").addEventListener("click", closeBookmarkModal);
    document.getElementById("cancelModalBtn").addEventListener("click", closeBookmarkModal);
    document.getElementById("bookmarkModal").addEventListener("click", (e) => {
      if (e.target.id === "bookmarkModal") closeBookmarkModal();
    });
    document.getElementById("bookmarkForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("bmName").value.trim();
      let rawUrl = document.getElementById("bmUrl").value.trim();
      const desc = document.getElementById("bmDesc").value.trim();
      if (rawUrl && !/^https?:\/\//i.test(rawUrl)) rawUrl = `https://${rawUrl}`;
      const valid = safeUrl(rawUrl);
      if (!name || !valid) {
        showToast("请输入有效的名称和网址");
        return;
      }
      const norm = normalizeUrl(valid);
      customItems = customItems.filter((i) => normalizeUrl(i.u) !== norm);
      customItems.unshift({ n: name, u: valid, d: desc, h: extractDomain(valid) });
      if (!favUrls.includes(norm)) favUrls.unshift(norm);
      saveJSON(STORAGE_KEYS.custom, customItems);
      saveJSON(STORAGE_KEYS.favs, favUrls);
      rebuildIndex();
      closeBookmarkModal();
      renderNav();
      currentView = "favorites";
      renderView();
      showToast(`已添加「${name}」`);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
