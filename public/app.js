(() => {
  // Localization Dictionary
  const i18n = {
    ar: {
      connected: 'متصل',
      disconnected: 'غير متصل',
      placeholder: 'ابحث في الويب أو أدخل رابط موقع (مثال: wikipedia.org)...',
      go: 'انطلق',
      heroTitle: 'المتصفح السحابي ومحرك البحث الذكي',
      heroSubtitle: 'تصفح المواقع عبر السيرفر بأمان أو ابحث فوراً دون مغادرة التطبيق',
      heroPlaceholder: 'اكتب عبارة للبحث أو رابط URL مباشر...',
      heroBtn: 'بحث / فتح',
      newTab: 'تبويب جديد',
      searchResultsFor: 'نتائج البحث عن:',
      proxyBanner: 'عرض عبر الوكيل السحابي (Cloud Proxy)',
      openOriginal: 'فتح الرابط الأصلي مباشرة ↗',
      bookmarks: 'الإشارات المرجعية',
      history: 'سجل التصفح',
      clearHistory: 'مسح السجل',
      openInBrowser: 'فتح في المتصفح السحابي',
      noResults: 'لم يتم العثور على نتائج مطابقة.',
      searching: 'جاري البحث عبر السيرفر...'
    },
    en: {
      connected: 'Connected',
      disconnected: 'Offline',
      placeholder: 'Search the web or enter a URL (e.g. wikipedia.org)...',
      go: 'Go',
      heroTitle: 'Cloud Web Browser & Smart Search Hub',
      heroSubtitle: 'Browse websites securely via cloud proxy or search instantly inside the app',
      heroPlaceholder: 'Enter a search query or direct URL...',
      heroBtn: 'Search / Open',
      newTab: 'New Tab',
      searchResultsFor: 'Search results for:',
      proxyBanner: 'Rendered via Cloud Proxy',
      openOriginal: 'Open Original URL Directly ↗',
      bookmarks: 'Bookmarks',
      history: 'History',
      clearHistory: 'Clear History',
      openInBrowser: 'Open in Cloud Browser',
      noResults: 'No matching results found.',
      searching: 'Searching via server...'
    }
  };

  const DEFAULT_QUICK_LINKS = [
    { title: 'Wikipedia', url: 'https://www.wikipedia.org', icon: '📚' },
    { title: 'Hacker News', url: 'https://news.ycombinator.com', icon: '📰' },
    { title: 'MDN Web Docs', url: 'https://developer.mozilla.org', icon: '💻' },
    { title: 'Example.com', url: 'https://example.com', icon: '🌐' }
  ];

  // Application State
  let lang = localStorage.getItem('cb_lang') || 'ar';
  let bookmarks = JSON.parse(localStorage.getItem('cb_bookmarks') || '[]');
  let historyLog = JSON.parse(localStorage.getItem('cb_history') || '[]');
  let tabs = [];
  let activeTabId = null;

  // DOM Elements
  const tabsContainer = document.getElementById('tabsContainer');
  const newTabBtn = document.getElementById('newTabBtn');
  const backBtn = document.getElementById('backBtn');
  const forwardBtn = document.getElementById('forwardBtn');
  const reloadBtn = document.getElementById('reloadBtn');
  const homeBtn = document.getElementById('homeBtn');
  const omniboxForm = document.getElementById('omniboxForm');
  const omniboxInput = document.getElementById('omniboxInput');
  const clearInputBtn = document.getElementById('clearInputBtn');
  const bookmarkBtn = document.getElementById('bookmarkBtn');
  const openExternalBtn = document.getElementById('openExternalBtn');
  const sidebarToggleBtn = document.getElementById('sidebarToggleBtn');
  const loadingBar = document.getElementById('loadingBar');

  const homeView = document.getElementById('homeView');
  const searchView = document.getElementById('searchView');
  const webView = document.getElementById('webView');
  const webFrame = document.getElementById('webFrame');
  const directFallbackLink = document.getElementById('directFallbackLink');

  const heroSearchForm = document.getElementById('heroSearchForm');
  const heroSearchInput = document.getElementById('heroSearchInput');
  const quickLinks = document.getElementById('quickLinks');
  const searchSummary = document.getElementById('searchSummary');
  const searchProviderPill = document.getElementById('searchProviderPill');
  const searchResultsList = document.getElementById('searchResultsList');

  const drawer = document.getElementById('drawer');
  const bookmarksList = document.getElementById('bookmarksList');
  const historyList = document.getElementById('historyList');
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  const langToggleBtn = document.getElementById('langToggleBtn');

  // Helper: Determine if user input is a URL or a Search Query
  function classifyInput(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return { type: 'home', value: '' };

    if (/^https?:\/\//i.test(trimmed)) {
      return { type: 'url', value: trimmed };
    }

    // Matches domain-like inputs without spaces (e.g., example.com, sub.domain.org/path)
    const domainPattern = /^([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/;
    if (!trimmed.includes(' ') && domainPattern.test(trimmed)) {
      return { type: 'url', value: `https://${trimmed}` };
    }

    return { type: 'search', value: trimmed };
  }

  // Loading Progress Bar Animation
  let progressTimer = null;
  function startLoading() {
    clearInterval(progressTimer);
    loadingBar.style.width = '25%';
    progressTimer = setInterval(() => {
      const current = parseFloat(loadingBar.style.width) || 25;
      if (current < 85) {
        loadingBar.style.width = `${current + 10}%`;
      }
    }, 300);
  }

  function finishLoading() {
    clearInterval(progressTimer);
    loadingBar.style.width = '100%';
    setTimeout(() => {
      loadingBar.style.width = '0%';
    }, 300);
  }

  // Tab Management
  function createTab(initialEntry = { mode: 'home', value: '', title: i18n[lang].newTab }) {
    const id = 'tab_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const tab = {
      id,
      title: initialEntry.title,
      stack: [initialEntry],
      index: 0
    };
    tabs.push(tab);
    switchTab(id);
  }

  function getActiveTab() {
    return tabs.find((t) => t.id === activeTabId);
  }

  function closeTab(id, event) {
    if (event) event.stopPropagation();
    const idx = tabs.findIndex((t) => t.id === id);
    if (idx === -1) return;
    tabs.splice(idx, 1);

    if (tabs.length === 0) {
      createTab();
      return;
    }

    if (activeTabId === id) {
      const nextTab = tabs[Math.max(0, idx - 1)];
      switchTab(nextTab.id);
    } else {
      renderTabs();
    }
  }

  function switchTab(id) {
    activeTabId = id;
    renderTabs();
    renderCurrentEntry();
  }

  function renderTabs() {
    tabsContainer.innerHTML = '';
    tabs.forEach((tab) => {
      const el = document.createElement('div');
      el.className = `tab-item ${tab.id === activeTabId ? 'active' : ''}`;
      el.onclick = () => switchTab(tab.id);

      const titleSpan = document.createElement('span');
      titleSpan.className = 'tab-title';
      titleSpan.textContent = tab.title || i18n[lang].newTab;

      const closeBtn = document.createElement('button');
      closeBtn.className = 'tab-close';
      closeBtn.textContent = '✕';
      closeBtn.onclick = (e) => closeTab(tab.id, e);

      el.appendChild(titleSpan);
      el.appendChild(closeBtn);
      tabsContainer.appendChild(el);
    });
  }

  // Navigation Execution
  function navigate(rawInput) {
    const tab = getActiveTab();
    if (!tab) return;

    const classified = classifyInput(rawInput);
    const entry = {
      mode: classified.type,
      value: classified.value,
      title: classified.type === 'home' ? i18n[lang].newTab : classified.value
    };

    // Truncate forward history if navigating from middle of stack
    tab.stack = tab.stack.slice(0, tab.index + 1);
    tab.stack.push(entry);
    tab.index = tab.stack.length - 1;
    tab.title = entry.title;

    renderTabs();
    renderCurrentEntry();
  }

  async function renderCurrentEntry() {
    const tab = getActiveTab();
    if (!tab) return;

    const entry = tab.stack[tab.index];
    backBtn.disabled = tab.index <= 0;
    forwardBtn.disabled = tab.index >= tab.stack.length - 1;

    homeView.classList.add('hidden');
    searchView.classList.add('hidden');
    webView.classList.add('hidden');

    if (entry.mode === 'home') {
      omniboxInput.value = '';
      openExternalBtn.disabled = true;
      updateBookmarkIcon('');
      homeView.classList.remove('hidden');
      return;
    }

    if (entry.mode === 'search') {
      omniboxInput.value = entry.value;
      openExternalBtn.disabled = true;
      updateBookmarkIcon('');
      searchView.classList.remove('hidden');
      await executeSearch(entry.value);
      return;
    }

    if (entry.mode === 'url') {
      omniboxInput.value = entry.value;
      openExternalBtn.disabled = false;
      directFallbackLink.href = entry.value;
      updateBookmarkIcon(entry.value);
      webView.classList.remove('hidden');

      startLoading();
      webFrame.src = `/api/proxy?url=${encodeURIComponent(entry.value)}`;
      recordHistory(entry.title, entry.value);
    }
  }

  // Search Execution
  async function executeSearch(query) {
    startLoading();
    searchSummary.textContent = `${i18n[lang].searchResultsFor} "${query}"`;
    searchProviderPill.textContent = '...';
    searchResultsList.innerHTML = `<p style="color:var(--text-secondary)">${i18n[lang].searching}</p>`;

    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Search failed');
      }

      searchProviderPill.textContent = data.provider || 'Web Search';
      searchResultsList.innerHTML = '';

      if (!data.results || data.results.length === 0) {
        searchResultsList.innerHTML = `<p style="color:var(--text-secondary)">${i18n[lang].noResults}</p>`;
        finishLoading();
        return;
      }

      data.results.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'result-card';

        const urlDiv = document.createElement('div');
        urlDiv.className = 'result-url';
        urlDiv.textContent = item.displayUrl || item.url;

        const titleEl = document.createElement('div');
        titleEl.className = 'result-title';
        titleEl.textContent = item.title;
        titleEl.onclick = () => navigate(item.url);

        const snippetEl = document.createElement('p');
        snippetEl.className = 'result-snippet';
        snippetEl.textContent = item.snippet;

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'result-actions';

        const openProxyBtn = document.createElement('button');
        openProxyBtn.className = 'mini-btn';
        openProxyBtn.textContent = i18n[lang].openInBrowser;
        openProxyBtn.onclick = () => navigate(item.url);

        const extLink = document.createElement('a');
        extLink.className = 'mini-btn';
        extLink.href = item.url;
        extLink.target = '_blank';
        extLink.rel = 'noopener noreferrer';
        extLink.textContent = '↗';

        actionsDiv.appendChild(openProxyBtn);
        actionsDiv.appendChild(extLink);

        card.appendChild(urlDiv);
        card.appendChild(titleEl);
        card.appendChild(snippetEl);
        card.appendChild(actionsDiv);
        searchResultsList.appendChild(card);
      });
    } catch (err) {
      searchResultsList.innerHTML = `<div class="result-card" style="border-color:var(--danger)">⚠️ ${err.message}</div>`;
    } finally {
      finishLoading();
    }
  }

  // Bookmarks & History Persistence
  function updateBookmarkIcon(url) {
    if (!url) {
      bookmarkBtn.textContent = '☆';
      return;
    }
    const exists = bookmarks.some((b) => b.url === url);
    bookmarkBtn.textContent = exists ? '★' : '☆';
  }

  function toggleBookmark() {
    const tab = getActiveTab();
    if (!tab) return;
    const entry = tab.stack[tab.index];
    if (entry.mode !== 'url') return;

    const existingIdx = bookmarks.findIndex((b) => b.url === entry.value);
    if (existingIdx >= 0) {
      bookmarks.splice(existingIdx, 1);
    } else {
      bookmarks.unshift({
        title: tab.title || entry.value,
        url: entry.value,
        createdAt: Date.now()
      });
    }
    localStorage.setItem('cb_bookmarks', JSON.stringify(bookmarks));
    updateBookmarkIcon(entry.value);
    renderDrawerLists();
  }

  function recordHistory(title, url) {
    historyLog = historyLog.filter((h) => h.url !== url);
    historyLog.unshift({ title: title || url, url, visitedAt: Date.now() });
    historyLog = historyLog.slice(0, 60);
    localStorage.setItem('cb_history', JSON.stringify(historyLog));
    renderDrawerLists();
  }

  function renderDrawerLists() {
    bookmarksList.innerHTML = '';
    bookmarks.forEach((b, idx) => {
      const item = document.createElement('div');
      item.className = 'drawer-item';
      item.onclick = () => navigate(b.url);

      item.innerHTML = `
        <div class="drawer-item-info">
          <div class="drawer-item-title">${escapeHtml(b.title)}</div>
          <div class="drawer-item-url">${escapeHtml(b.url)}</div>
        </div>
      `;

      const delBtn = document.createElement('button');
      delBtn.className = 'tab-close';
      delBtn.textContent = '✕';
      delBtn.onclick = (e) => {
        e.stopPropagation();
        bookmarks.splice(idx, 1);
        localStorage.setItem('cb_bookmarks', JSON.stringify(bookmarks));
        renderDrawerLists();
      };

      item.appendChild(delBtn);
      bookmarksList.appendChild(item);
    });

    historyList.innerHTML = '';
    historyLog.forEach((h) => {
      const item = document.createElement('div');
      item.className = 'drawer-item';
      item.onclick = () => navigate(h.url);
      item.innerHTML = `
        <div class="drawer-item-info">
          <div class="drawer-item-title">${escapeHtml(h.title)}</div>
          <div class="drawer-item-url">${escapeHtml(h.url)}</div>
        </div>
      `;
      historyList.appendChild(item);
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // Listen to postMessage from Proxied Iframe for Title & Internal Link Navigation Sync
  window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'CLOUD_BROWSER_NAVIGATED') {
      const tab = getActiveTab();
      if (!tab) return;
      const { url, title } = event.data;
      const current = tab.stack[tab.index];

      if (current && current.mode === 'url' && current.value !== url) {
        tab.stack = tab.stack.slice(0, tab.index + 1);
        tab.stack.push({ mode: 'url', value: url, title: title || url });
        tab.index = tab.stack.length - 1;
      } else if (current) {
        current.title = title || url;
      }

      tab.title = title || url;
      omniboxInput.value = url;
      directFallbackLink.href = url;
      updateBookmarkIcon(url);
      recordHistory(title || url, url);
      renderTabs();
      finishLoading();
    }
  });

  webFrame.addEventListener('load', () => {
    finishLoading();
  });

  // Server Health Polling
  async function checkServerHealth() {
    const badge = document.getElementById('connectionStatus');
    const text = document.getElementById('statusText');
    try {
      const res = await fetch('/health');
      if (res.ok) {
        badge.classList.remove('offline');
        text.textContent = i18n[lang].connected;
      } else {
        throw new Error();
      }
    } catch {
      badge.classList.add('offline');
      text.textContent = i18n[lang].disconnected;
    }
  }

  // Language Switcher
  function applyLanguage() {
    const dict = i18n[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    langToggleBtn.textContent = lang === 'ar' ? 'EN' : 'عربي';

    omniboxInput.placeholder = dict.placeholder;
    document.getElementById('goBtn').textContent = dict.go;
    document.getElementById('heroTitle').textContent = dict.heroTitle;
    document.getElementById('heroSubtitle').textContent = dict.heroSubtitle;
    heroSearchInput.placeholder = dict.heroPlaceholder;
    document.getElementById('heroSearchBtn').textContent = dict.heroBtn;
    document.getElementById('proxyBannerText').textContent = dict.proxyBanner;
    directFallbackLink.textContent = dict.openOriginal;
    document.getElementById('tabBookmarksBtn').textContent = dict.bookmarks;
    document.getElementById('tabHistoryBtn').textContent = dict.history;
    clearHistoryBtn.textContent = dict.clearHistory;
    checkServerHealth();
  }

  // Render Quick Links on Home Screen
  function renderQuickLinks() {
    quickLinks.innerHTML = '';
    DEFAULT_QUICK_LINKS.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'quick-card';
      card.onclick = () => navigate(item.url);
      card.innerHTML = `
        <div class="q-icon">${item.icon}</div>
        <div class="q-title">${item.title}</div>
      `;
      quickLinks.appendChild(card);
    });
  }

  // Event Listeners
  newTabBtn.addEventListener('click', () => createTab());

  backBtn.addEventListener('click', () => {
    const tab = getActiveTab();
    if (tab && tab.index > 0) {
      tab.index--;
      tab.title = tab.stack[tab.index].title;
      renderTabs();
      renderCurrentEntry();
    }
  });

  forwardBtn.addEventListener('click', () => {
    const tab = getActiveTab();
    if (tab && tab.index < tab.stack.length - 1) {
      tab.index++;
      tab.title = tab.stack[tab.index].title;
      renderTabs();
      renderCurrentEntry();
    }
  });

  reloadBtn.addEventListener('click', () => renderCurrentEntry());

  homeBtn.addEventListener('click', () => navigate(''));

  omniboxForm.addEventListener('submit', (e) => {
    e.preventDefault();
    navigate(omniboxInput.value);
  });

  heroSearchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (heroSearchInput.value.trim()) {
      navigate(heroSearchInput.value);
      heroSearchInput.value = '';
    }
  });

  omniboxInput.addEventListener('input', () => {
    clearInputBtn.classList.toggle('hidden', !omniboxInput.value);
  });

  clearInputBtn.addEventListener('click', () => {
    omniboxInput.value = '';
    clearInputBtn.classList.add('hidden');
    omniboxInput.focus();
  });

  bookmarkBtn.addEventListener('click', toggleBookmark);

  openExternalBtn.addEventListener('click', () => {
    const tab = getActiveTab();
    const entry = tab?.stack[tab.index];
    if (entry?.mode === 'url') {
      window.open(entry.value, '_blank', 'noopener,noreferrer');
    }
  });

  sidebarToggleBtn.addEventListener('click', () => {
    drawer.classList.toggle('hidden');
  });

  document.querySelectorAll('.drawer-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.drawer-tab').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.panel;
      document.getElementById('bookmarksPanel').classList.toggle('hidden', target !== 'bookmarks');
      document.getElementById('historyPanel').classList.toggle('hidden', target !== 'history');
    });
  });

  clearHistoryBtn.addEventListener('click', () => {
    historyLog = [];
    localStorage.removeItem('cb_history');
    renderDrawerLists();
  });

  langToggleBtn.addEventListener('click', () => {
    lang = lang === 'ar' ? 'en' : 'ar';
    localStorage.setItem('cb_lang', lang);
    applyLanguage();
    renderCurrentEntry();
  });

  // Boot Application
  applyLanguage();
  renderQuickLinks();
  renderDrawerLists();
  createTab();
  checkServerHealth();
  setInterval(checkServerHealth, 30000);
})();
