(function () {
  "use strict";

  const DATA = window.SITE_DATA || { meta: {}, pinned: [], categories: [] };
  const STORAGE_KEYS = {
    theme: "shiguang_theme",
    density: "shiguang_density",
    favs: "shiguang_favs_v1",
    recent: "shiguang_recent_v1",
    custom: "shiguang_custom_v1",
  };

  const ENGINES = [
    { id: "local", name: "站内", placeholder: "搜索你想去的站点、工具、域名或主题…", btn: "检索" },
    { id: "bing", name: "Bing", placeholder: "在 Bing 中探索全网…", btn: "Bing", url: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
    { id: "google", name: "Google", placeholder: "在 Google 中搜索…", btn: "Google", url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
    { id: "github", name: "GitHub", placeholder: "搜索开源仓库与代码…", btn: "GitHub", url: (q) => `https://github.com/search?q=${encodeURIComponent(q)}` },
    { id: "baidu", name: "百度", placeholder: "在百度中查找…", btn: "百度", url: (q) => `https://www.baidu.com/s?wd=${encodeURIComponent(q)}` },
    { id: "juejin", name: "掘金", placeholder: "搜索技术文章与专栏…", btn: "掘金", url: (q) => `https://juejin.cn/search?query=${encodeURIComponent(q)}` },
  ];

  const HOT_TAGS = ["微助教", "DeepSeek", "ChatGPT", "GitHub", "JSON", "翻译", "网盘", "配色", "图床", "API"];

  const AVATAR_GRADIENTS = [
    ["#38bdf8", "#6366f1"],
    ["#818cf8", "#c084fc"],
    ["#34d399", "#06b6d4"],
    ["#f472b6", "#fb7185"],
    ["#fbbf24", "#fb923c"],
    ["#60a5fa", "#2dd4bf"],
    ["#a78bfa", "#f472b6"],
    ["#22d3ee", "#3b82f6"],
    ["#4ade80", "#10b981"],
    ["#fb7185", "#f97316"],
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

    const addItem = (item, catName, catSlug, groupName) => {
      const url = safeUrl(item.u);
      if (!url) return;
      const norm = normalizeUrl(url);
      if (byUrl.has(norm)) return;
      const enriched = {
        n: item.n,
        u: url,
        d: item.d || "",
        h: item.h || extractDomain(url),
        l: item.l || "",
        catName,
        catSlug,
        groupName,
        norm,
        searchText: `${item.n} ${item.d || ""} ${item.h || ""} ${catName} ${groupName}`.toLowerCase(),
      };
      byUrl.set(norm, enriched);
      flatItems.push(enriched);
    };

    (DATA.pinned || []).forEach((p) => addItem(p, "常用直达", "home", "置顶"));
    customItems.forEach((p) => addItem(p, "珍藏", "favorites", "专属添加"));
    (DATA.categories || []).forEach((cat) => {
      cat.groups.forEach((g) => {
        g.i.forEach((item) => addItem(item, cat.c, cat.s, g.g));
      });
    });
  }

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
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
    const [a, b] = AVATAR_GRADIENTS[hashString(seed || "sg") % AVATAR_GRADIENTS.length];
    return `background: linear-gradient(135deg, ${a}, ${b});`;
  }

  function monogram(name) {
    const clean = (name || "?").trim().replace(/^[^\p{L}\p{N}]+/u, "");
    return (clean.charAt(0) || (name || "?").charAt(0) || "?").toUpperCase();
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

  // Lazy favicon loader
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
      }, { rootMargin: "240px 0px" })
    : null;

  function observeFavicons(root = document) {
    root.querySelectorAll("img[data-src]").forEach((img) => {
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

  // Specular cursor reflection across frosted glass cards
  function bindGlare() {
    if (window.matchMedia("(pointer: coarse)").matches) return;
    document.addEventListener("pointermove", (e) => {
      const target = e.target.closest?.("[data-glare]");
      if (!target) return;
      const rect = target.getBoundingClientRect();
      target.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      target.style.setProperty("--my", `${e.clientY - rect.top}px`);
    }, { passive: true });
  }

  // Clock
  function updateClock() {
    const now = new Date();
    const h = now.getHours();
    const greet = h < 6 ? "夜色温柔" : h < 12 ? "早安" : h < 14 ? "午安" : h < 18 ? "下午好" : "晚安";
    const pad = (n) => String(n).padStart(2, "0");
    const weeks = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

    document.getElementById("greetingText").textContent = greet;
    document.getElementById("clockText").textContent = `${pad(h)}:${pad(now.getMinutes())}`;
    document.getElementById("dateText").textContent = `${now.getMonth() + 1}月${now.getDate()}日 ${weeks[now.getDay()]}`;
  }

  // Theme & Density
  function toggleTheme() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const next = isDark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem(STORAGE_KEYS.theme, next); } catch (e) {}
    showToast(next === "light" ? "已切换为白昼毛玻璃" : "已切换为暗夜琉璃");
  }

  function applyDensity() {
    const compact = localStorage.getItem(STORAGE_KEYS.density) === "compact";
    document.body.classList.toggle("compact", compact);
  }

  function toggleDensity() {
    const next = document.body.classList.contains("compact") ? "comfortable" : "compact";
    try { localStorage.setItem(STORAGE_KEYS.density, next); } catch (e) {}
    applyDensity();
    showToast(next === "compact" ? "已切换为紧凑排布" : "已切换为舒展排布");
  }

  // Favorites & Recent
  function isFav(url) {
    return favUrls.includes(normalizeUrl(url));
  }

  function totalFavCount() {
    return new Set([...favUrls, ...customItems.map((i) => normalizeUrl(i.u))]).size;
  }

  function toggleFav(url, name) {
    const norm = normalizeUrl(url);
    const idx = favUrls.indexOf(norm);
    if (idx >= 0) {
      favUrls.splice(idx, 1);
      showToast(`已从珍藏移除「${name}」`);
    } else {
      favUrls.unshift(norm);
      showToast(`已加入珍藏「${name}」`);
    }
    saveJSON(STORAGE_KEYS.favs, favUrls);
    renderChrome();
    if (currentView === "favorites" || currentView === "home") {
      renderView();
    } else {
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
    renderChrome();
  }

  function deleteCustom(url, name) {
    const norm = normalizeUrl(url);
    customItems = customItems.filter((i) => normalizeUrl(i.u) !== norm);
    favUrls = favUrls.filter((x) => x !== norm);
    saveJSON(STORAGE_KEYS.custom, customItems);
    saveJSON(STORAGE_KEYS.favs, favUrls);
    rebuildIndex();
    renderChrome();
    renderView();
    showToast(`已删除「${name}」`);
  }

  // Navigation Chrome (Top Island, Category Ribbon, Right Glass Drawer)
  function renderChrome() {
    const primaryTabs = [
      { id: "home", name: "发现", icon: "sparkles" },
      { id: "favorites", name: "珍藏", icon: "star", count: totalFavCount() },
      { id: "recent", name: "足迹", icon: "history", count: recentItems.length },
      { id: "all", name: "全景索引", icon: "compass" },
    ];

    const primaryNav = document.getElementById("primaryNav");
    primaryNav.innerHTML = primaryTabs.map((t) => `
      <button type="button" class="island-tab ${currentView === t.id && !searchQuery ? "active" : ""}" data-nav="${t.id}">
        <i data-lucide="${t.icon}"></i>
        <span class="label-text">${esc(t.name)}</span>
        ${typeof t.count === "number" && t.count > 0 ? `<span class="tab-count">${t.count}</span>` : ""}
      </button>
    `).join("");

    const ribbon = document.getElementById("categoryRibbon");
    ribbon.innerHTML = (DATA.categories || []).map((c) => `
      <button type="button" class="ribbon-btn ${currentView === c.s && !searchQuery ? "active" : ""}" style="--cat-color:${esc(c.color)}" data-nav="${esc(c.s)}">
        <i data-lucide="${esc(c.icon)}"></i>
        <span>${esc(c.c)}</span>
      </button>
    `).join("");

    // Drawer contents
    document.getElementById("drawerMeta").textContent = `${DATA.meta.categoryCount} 个主题空间 · ${DATA.meta.uniqueCount} 站`;
    document.getElementById("drawerPrimary").innerHTML = primaryTabs.map((t) => `
      <button type="button" class="drawer-tile ${currentView === t.id && !searchQuery ? "active" : ""}" data-nav="${t.id}">
        <span class="drawer-tile-icon" style="background:linear-gradient(135deg,#38bdf8,#6366f1)"><i data-lucide="${t.icon}"></i></span>
        <span class="drawer-tile-meta"><span>${esc(t.name)}</span>${typeof t.count === "number" ? `<small>${t.count} 项</small>` : `<small>浏览全部</small>`}</span>
      </button>
    `).join("");

    document.getElementById("drawerCats").innerHTML = (DATA.categories || []).map((c) => `
      <button type="button" class="drawer-tile ${currentView === c.s && !searchQuery ? "active" : ""}" style="--cat-color:${esc(c.color)}" data-nav="${esc(c.s)}">
        <span class="drawer-tile-icon"><i data-lucide="${esc(c.icon)}"></i></span>
        <span class="drawer-tile-meta"><span>${esc(c.c)}</span><small>${c.count} 站</small></span>
      </button>
    `).join("");

    document.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        navigateTo(btn.getAttribute("data-nav"));
        closeDrawer();
      });
    });

    // Keep active ribbon item gently centered
    const activeRibbon = ribbon.querySelector(".ribbon-btn.active");
    if (activeRibbon) {
      activeRibbon.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }

    refreshIcons();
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
        if (currentEngine !== "local" && searchQuery) renderView();
      });
    });

    const hotRow = document.getElementById("hotTags");
    hotRow.innerHTML = HOT_TAGS.map((t) =>
      `<button type="button" class="hot-chip" data-tag="${esc(t)}">${esc(t)}</button>`
    ).join("");

    hotRow.querySelectorAll("[data-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentEngine = "local";
        searchQuery = btn.getAttribute("data-tag");
        document.getElementById("searchInput").value = searchQuery;
        document.getElementById("searchClearBtn").hidden = false;
        renderEngines();
        renderChrome();
        renderView();
      });
    });
  }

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

  function renderDock() {
    const pinned = (DATA.pinned || []).map((p) => byUrl.get(normalizeUrl(p.u))).filter(Boolean);
    const picks = pickByNames(["Github", "DeepSeek", "ChatGPT", "EJson", "百度翻译", "Linux命令大全", "Bilibili", "Notion"]);
    const list = [...pinned];
    picks.forEach((p) => {
      if (!list.some((x) => x.norm === p.norm)) list.push(p);
    });
    const dock = document.getElementById("dockWrap");
    dock.innerHTML = list.slice(0, 8).map((item) => `
      <a class="dock-item" href="${esc(safeUrl(item.u))}" target="_blank" rel="noopener noreferrer" data-open-url="${esc(item.norm)}" title="${esc(item.n)}">
        ${avatarHTML(item.n, item.h)}
        <span>${esc(item.n)}</span>
      </a>
    `).join("");
    bindCardInteractions(dock);
    observeFavicons(dock);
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
    const tag = opts.showGroup && item.groupName ? `<span class="card-tag">${esc(item.groupName)}</span>` : "";

    return `
      <a class="site-card ${starred ? "is-fav" : ""}" data-glare href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-open-url="${esc(norm)}" title="${esc(item.n)}${item.d ? "\n" + item.d : ""}">
        <div class="card-actions">
          <button type="button" class="act-btn" data-copy-url="${esc(url)}" title="复制链接" aria-label="复制链接">
            <i data-lucide="copy"></i>
          </button>
          <button type="button" class="act-btn ${starred ? "starred" : ""}" data-fav-url="${esc(norm)}" data-raw-url="${esc(url)}" data-raw-name="${esc(item.n)}" title="${starred ? "取消珍藏" : "加入珍藏"}" aria-label="珍藏">
            <i data-lucide="star"></i>
          </button>
          ${opts.allowDelete ? `
            <button type="button" class="act-btn danger" data-del-url="${esc(url)}" data-raw-name="${esc(item.n)}" title="删除" aria-label="删除">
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
          ${tag}
        </div>
      </a>
    `;
  }

  function disconnectAllObserver() {
    if (allRenderObserver) {
      allRenderObserver.disconnect();
      allRenderObserver = null;
    }
  }

  // Views
  function renderHome(container) {
    const recentResolved = recentItems.map((u) => byUrl.get(u)).filter(Boolean).slice(0, 6);
    const cats = DATA.categories || [];
    const featuredSlugs = new Set(["9wpkeo", "XYzgen"]);

    const dailyCat = cats.find((c) => c.s === "9wpkeo");
    const aiCat = cats.find((c) => c.s === "XYzgen");
    const featuredDaily = dailyCat ? dailyCat.groups[0].i.slice(0, 8) : [];
    const featuredAI = aiCat ? aiCat.groups[0].i.slice(0, 8) : [];

    container.innerHTML = `
      ${recentResolved.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2 class="section-title"><span class="title-gem" style="--cat-color:#06b6d4"></span>最近足迹 <span class="count-pill">${recentResolved.length}</span></h2>
            <button type="button" class="ghost-more" data-jump="recent">全部足迹 <i data-lucide="chevron-right"></i></button>
          </div>
          <div class="site-grid">
            ${recentResolved.map((i) => siteCardHTML(i, { showGroup: true })).join("")}
          </div>
        </section>
      ` : ""}

      <section class="section-block">
        <div class="section-head">
          <h2 class="section-title"><span class="title-gem" style="--cat-color:#6366f1"></span>主题空间</h2>
          <button type="button" class="ghost-more" data-jump="all">全景 ${DATA.meta.uniqueCount} 站 <i data-lucide="chevron-right"></i></button>
        </div>
        <div class="bento-showcase">
          ${cats.map((c) => {
            const isFeat = featuredSlugs.has(c.s);
            const previewItems = isFeat ? (c.groups[0]?.i || []).slice(0, 4) : [];
            return `
              <div class="bento-tile ${isFeat ? "featured" : ""}" data-glare style="--cat-color:${esc(c.color)}">
                <div class="bento-head">
                  <div class="bento-brand">
                    <span class="bento-orb"><i data-lucide="${esc(c.icon)}"></i></span>
                    <div>
                      <h3 class="bento-title">${esc(c.c)}</h3>
                      <div class="bento-sub">${c.groups.length} 个分组 · ${c.count} 处站点</div>
                    </div>
                  </div>
                  <button type="button" class="bento-enter" data-jump="${esc(c.s)}">进入</button>
                </div>
                ${isFeat && previewItems.length ? `
                  <div class="bento-preview-links">
                    ${previewItems.map((it) => `
                      <a class="mini-site-pill" href="${esc(safeUrl(it.u))}" target="_blank" rel="noopener noreferrer" data-open-url="${esc(normalizeUrl(it.u))}">
                        ${avatarHTML(it.n, it.h)}
                        <span>${esc(it.n)}</span>
                      </a>
                    `).join("")}
                  </div>
                ` : `
                  <div class="bento-tags">
                    ${c.groups.slice(0, 4).map((g) => `
                      <button type="button" class="bento-tag" data-jump-sub="${esc(c.s)}::${esc(g.g)}">${esc(g.g)}</button>
                    `).join("")}
                  </div>
                `}
              </div>
            `;
          }).join("")}
        </div>
      </section>

      ${featuredDaily.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2 class="section-title"><span class="title-gem" style="--cat-color:#3b82f6"></span>高频必备 · 日常利器</h2>
            <button type="button" class="ghost-more" data-jump="9wpkeo">更多利器 <i data-lucide="chevron-right"></i></button>
          </div>
          <div class="site-grid">
            ${featuredDaily.map((i) => siteCardHTML(i)).join("")}
          </div>
        </section>
      ` : ""}

      ${featuredAI.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2 class="section-title"><span class="title-gem" style="--cat-color:#8b5cf6"></span>对话模型 · 智绘 AI</h2>
            <button type="button" class="ghost-more" data-jump="XYzgen">全部智绘 AI <i data-lucide="chevron-right"></i></button>
          </div>
          <div class="site-grid">
            ${featuredAI.map((i) => siteCardHTML(i)).join("")}
          </div>
        </section>
      ` : ""}
    `;

    container.querySelectorAll("[data-jump]").forEach((el) => {
      el.addEventListener("click", () => navigateTo(el.getAttribute("data-jump")));
    });
    container.querySelectorAll("[data-jump-sub]").forEach((el) => {
      el.addEventListener("click", () => {
        const [slug, group] = el.getAttribute("data-jump-sub").split("::");
        navigateTo(slug, group);
      });
    });
  }

  function renderCategory(container, cat) {
    const groups = currentSubGroup === "__all__"
      ? cat.groups
      : cat.groups.filter((g) => g.g === currentSubGroup);

    container.innerHTML = `
      <div class="view-banner glass-panel" data-glare style="--cat-color:${esc(cat.color)}">
        <div class="view-banner-left">
          <span class="view-orb" style="background:linear-gradient(145deg,${esc(cat.color)},color-mix(in srgb,${esc(cat.color)} 65%,#fff))">
            <i data-lucide="${esc(cat.icon)}"></i>
          </span>
          <div>
            <h2>${esc(cat.c)}</h2>
            <p>${cat.groups.length} 个细分板块 · 收录 ${cat.count} 个精选地址</p>
          </div>
        </div>
        <button type="button" class="pill-action" data-jump="home">
          <i data-lucide="arrow-left"></i>返回发现
        </button>
      </div>

      ${cat.groups.length > 1 ? `
        <div class="sub-strip glass-panel" style="--cat-color:${esc(cat.color)}">
          <button type="button" class="sub-pill ${currentSubGroup === "__all__" ? "active" : ""}" data-sub="__all__">
            全部 <small>${cat.count}</small>
          </button>
          ${cat.groups.map((g) => `
            <button type="button" class="sub-pill ${currentSubGroup === g.g ? "active" : ""}" data-sub="${esc(g.g)}">
              ${esc(g.g)} <small>${g.i.length}</small>
            </button>
          `).join("")}
        </div>
      ` : ""}

      ${groups.map((g) => `
        <section class="section-block">
          <div class="section-head">
            <h3 class="section-title">
              <span class="title-gem" style="--cat-color:${esc(cat.color)}"></span>
              ${esc(g.g)}
              <span class="count-pill">${g.i.length}</span>
            </h3>
          </div>
          <div class="site-grid">
            ${g.i.map((i) => siteCardHTML({ ...i, groupName: g.g, catName: cat.c, catSlug: cat.s })).join("")}
          </div>
        </section>
      `).join("")}
    `;

    container.querySelectorAll("[data-jump]").forEach((el) => {
      el.addEventListener("click", () => navigateTo(el.getAttribute("data-jump")));
    });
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
      <div class="view-banner glass-panel" data-glare>
        <div class="view-banner-left">
          <span class="view-orb" style="background:var(--accent-grad)"><i data-lucide="compass"></i></span>
          <div>
            <h2>全景索引</h2>
            <p>${DATA.meta.categoryCount} 个主题空间 · ${DATA.meta.groupCount} 个分组 · 去重共 ${DATA.meta.uniqueCount} 站</p>
          </div>
        </div>
      </div>
      <div class="sub-strip glass-panel">
        ${(DATA.categories || []).map((c) => `
          <button type="button" class="sub-pill" data-anchor="${esc(c.s)}">${esc(c.c)} <small>${c.count}</small></button>
        `).join("")}
      </div>
      <div id="allCatsMount"></div>
      <div id="loadSentinel" class="load-sentinel"></div>
    `;

    const mount = document.getElementById("allCatsMount");
    const sentinel = document.getElementById("loadSentinel");

    function appendBatch(batch = 2) {
      const cats = DATA.categories || [];
      if (allRenderIndex >= cats.length) {
        sentinel.textContent = "已呈现全部主题空间";
        disconnectAllObserver();
        return;
      }
      const end = Math.min(cats.length, allRenderIndex + batch);
      let html = "";
      for (let i = allRenderIndex; i < end; i++) {
        const c = cats[i];
        html += `
          <div id="anchor-${esc(c.s)}">
            <div class="all-cat-bar" style="--cat-color:${esc(c.color)}">
              <span class="all-cat-orb"><i data-lucide="${esc(c.icon)}"></i></span>
              <h2>${esc(c.c)}</h2>
              <span class="count-pill">${c.count}</span>
            </div>
            ${c.groups.map((g) => `
              <section class="section-block">
                <div class="section-head">
                  <h3 class="section-title">
                    <span class="title-gem" style="--cat-color:${esc(c.color)}"></span>
                    ${esc(g.g)}
                    <span class="count-pill">${g.i.length}</span>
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
      while (temp.firstElementChild) mount.appendChild(temp.firstElementChild);
      allRenderIndex = end;
      bindCardInteractions(mount);
      observeFavicons(mount);
      refreshIcons();
      sentinel.textContent = allRenderIndex >= cats.length ? "已呈现全部主题空间" : "向下轻滑加载更多主题…";
    }

    appendBatch(2);

    container.querySelectorAll("[data-anchor]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.getAttribute("data-anchor");
        const targetIdx = DATA.categories.findIndex((c) => c.s === slug);
        if (targetIdx >= allRenderIndex) appendBatch(targetIdx - allRenderIndex + 1);
        document.getElementById(`anchor-${slug}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    if ("IntersectionObserver" in window && allRenderIndex < DATA.categories.length) {
      allRenderObserver = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) appendBatch(2);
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
      <div class="view-banner glass-panel" data-glare>
        <div class="view-banner-left">
          <span class="view-orb" style="background:linear-gradient(135deg,#fbbf24,#f97316)"><i data-lucide="star"></i></span>
          <div>
            <h2>我的珍藏</h2>
            <p>保存在当前浏览器，支持随时导出备份或导入恢复</p>
          </div>
        </div>
        <div class="toolbar-row">
          <button type="button" class="pill-action primary" id="openAddBmBtn"><i data-lucide="plus"></i>添加网址</button>
          <button type="button" class="pill-action" id="exportFavBtn"><i data-lucide="download"></i>导出</button>
          <button type="button" class="pill-action" id="importFavBtn"><i data-lucide="upload"></i>导入</button>
          <input type="file" id="importFavFile" accept="application/json" hidden />
        </div>
      </div>

      ${customItems.length ? `
        <section class="section-block">
          <div class="section-head">
            <h3 class="section-title"><span class="title-gem" style="--cat-color:#f59e0b"></span>专属添加 <span class="count-pill">${customItems.length}</span></h3>
          </div>
          <div class="site-grid">
            ${customItems.map((i) => siteCardHTML({ ...i, groupName: "专属" }, { allowDelete: true })).join("")}
          </div>
        </section>
      ` : ""}

      ${starredOnly.length ? `
        <section class="section-block">
          <div class="section-head">
            <h3 class="section-title"><span class="title-gem" style="--cat-color:#6366f1"></span>点亮星标 <span class="count-pill">${starredOnly.length}</span></h3>
          </div>
          <div class="site-grid">
            ${starredOnly.map((i) => siteCardHTML(i, { showGroup: true })).join("")}
          </div>
        </section>
      ` : ""}

      ${!customItems.length && !starredOnly.length ? `
        <div class="empty-glass">
          <i data-lucide="sparkles"></i>
          <h3>珍藏夹还空着</h3>
          <p>轻点任意卡片右上角的星标即可收入这里，也可以直接添加自己的专属快捷入口。</p>
          <button type="button" class="pill-action primary" id="emptyAddBmBtn"><i data-lucide="plus"></i>添加第一个网址</button>
        </div>
      ` : ""}
    `;

    document.getElementById("openAddBmBtn")?.addEventListener("click", openBookmarkModal);
    document.getElementById("emptyAddBmBtn")?.addEventListener("click", openBookmarkModal);
    document.getElementById("exportFavBtn")?.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ favUrls, customItems }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "shiguang-bookmarks.json";
      a.click();
      URL.revokeObjectURL(a.href);
      showToast("已导出珍藏备份");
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
          renderChrome();
          renderView();
          showToast("已恢复珍藏数据");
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
      <div class="view-banner glass-panel" data-glare>
        <div class="view-banner-left">
          <span class="view-orb" style="background:linear-gradient(135deg,#06b6d4,#3b82f6)"><i data-lucide="history"></i></span>
          <div>
            <h2>最近足迹</h2>
            <p>自动留存你最近打开过的 12 个站点</p>
          </div>
        </div>
        ${items.length ? `<button type="button" class="pill-action" id="clearRecentBtn"><i data-lucide="trash-2"></i>清空足迹</button>` : ""}
      </div>
      ${items.length ? `
        <div class="site-grid">
          ${items.map((i) => siteCardHTML(i, { showGroup: true })).join("")}
        </div>
      ` : `
        <div class="empty-glass">
          <i data-lucide="history"></i>
          <h3>尚未留下足迹</h3>
          <p>点击任意站点卡片后，它会自动停靠在这里方便随时回访。</p>
        </div>
      `}
    `;

    document.getElementById("clearRecentBtn")?.addEventListener("click", () => {
      recentItems = [];
      saveJSON(STORAGE_KEYS.recent, recentItems);
      renderChrome();
      renderView();
      showToast("已清空足迹");
    });
  }

  function renderSearchResults(container, kw) {
    const q = kw.trim().toLowerCase();
    const matches = flatItems.filter((item) => item.searchText.includes(q));

    container.innerHTML = `
      <div class="view-banner glass-panel" data-glare>
        <div class="view-banner-left">
          <span class="view-orb" style="background:var(--accent-grad)"><i data-lucide="search"></i></span>
          <div>
            <h2>检索：${esc(kw)}</h2>
            <p>在 ${flatItems.length} 个收录地址中发现 ${matches.length} 处匹配</p>
          </div>
        </div>
        <button type="button" class="pill-action" id="clearSearchViewBtn"><i data-lucide="x"></i>返回浏览</button>
      </div>
      ${matches.length ? `
        <div class="site-grid">
          ${matches.slice(0, 120).map((i) => siteCardHTML(i, { highlight: kw.trim(), showGroup: true })).join("")}
        </div>
        ${matches.length > 120 ? `<p style="text-align:center;color:var(--text-muted);font-size:.82rem;margin-top:16px">仅显示前 120 条结果，请输入更精确的关键词</p>` : ""}
      ` : `
        <div class="empty-glass">
          <i data-lucide="search-x"></i>
          <h3>暂未找到「${esc(kw)}」</h3>
          <p>切换搜索框上方的 Bing / Google / GitHub 标签即可直接全网查找。</p>
        </div>
      `}
    `;

    document.getElementById("clearSearchViewBtn")?.addEventListener("click", clearSearch);
  }

  function bindCardInteractions(root) {
    root.querySelectorAll("[data-open-url]").forEach((card) => {
      if (card.dataset.boundOpen) return;
      card.dataset.boundOpen = "1";
      card.addEventListener("click", () => recordRecent(card.getAttribute("href")));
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
        try {
          await navigator.clipboard.writeText(btn.getAttribute("data-copy-url"));
          showToast("已复制链接");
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

  function navigateTo(view, subGroup = "__all__") {
    currentView = view;
    currentSubGroup = subGroup;
    if (currentEngine === "local" && searchQuery) {
      searchQuery = "";
      document.getElementById("searchInput").value = "";
      document.getElementById("searchClearBtn").hidden = true;
    }
    try { history.replaceState(null, "", `#${view}`); } catch (e) {}
    renderChrome();
    renderView();
    const ribbonWrap = document.getElementById("ribbonWrap");
    if (view !== "home" && ribbonWrap) {
      const targetTop = Math.max(0, ribbonWrap.offsetTop - 86);
      window.scrollTo({ top: targetTop, behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function clearSearch() {
    searchQuery = "";
    const input = document.getElementById("searchInput");
    input.value = "";
    document.getElementById("searchClearBtn").hidden = true;
    renderChrome();
    renderView();
    input.focus();
  }

  function openDrawer() {
    document.getElementById("categoryDrawer").classList.add("open");
    document.getElementById("drawerScrim").classList.add("open");
  }

  function closeDrawer() {
    document.getElementById("categoryDrawer").classList.remove("open");
    document.getElementById("drawerScrim").classList.remove("open");
  }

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

  function init() {
    rebuildIndex();
    applyDensity();
    updateClock();
    setInterval(updateClock, 30000);
    bindGlare();

    document.getElementById("heroCountBadge").textContent = `${DATA.meta.uniqueCount || flatItems.length} 站`;

    const hash = location.hash.replace(/^#/, "");
    if (hash && (["home", "favorites", "recent", "all"].includes(hash) || DATA.categories.some((c) => c.s === hash))) {
      currentView = hash;
    }

    renderEngines();
    renderDock();
    renderChrome();
    renderView();

    document.getElementById("brandHome").addEventListener("click", (e) => {
      e.preventDefault();
      navigateTo("home");
    });
    document.getElementById("quickAddBtn").addEventListener("click", openBookmarkModal);
    document.getElementById("densityToggleBtn").addEventListener("click", toggleDensity);
    document.getElementById("themeToggleBtn").addEventListener("click", toggleTheme);
    document.getElementById("openDrawerBtn").addEventListener("click", openDrawer);
    document.getElementById("closeDrawerBtn").addEventListener("click", closeDrawer);
    document.getElementById("drawerScrim").addEventListener("click", closeDrawer);

    // Gentle horizontal wheel scroll for category ribbon
    const ribbon = document.getElementById("categoryRibbon");
    ribbon.addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && ribbon.scrollWidth > ribbon.clientWidth) {
        ribbon.scrollLeft += e.deltaY * 0.7;
        e.preventDefault();
      }
    }, { passive: false });

    const searchInput = document.getElementById("searchInput");
    const searchClearBtn = document.getElementById("searchClearBtn");
    let timer = null;

    searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value;
      searchClearBtn.hidden = !searchQuery;
      if (currentEngine === "local") {
        clearTimeout(timer);
        timer = setTimeout(() => {
          renderChrome();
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
          closeDrawer();
        }
      }
    });

    const topBtn = document.getElementById("backToTopBtn");
    window.addEventListener("scroll", () => {
      topBtn.classList.toggle("show", window.scrollY > 420);
    }, { passive: true });
    topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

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
      renderChrome();
      currentView = "favorites";
      renderView();
      showToast(`已珍藏「${name}」`);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
