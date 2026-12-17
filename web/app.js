/* Star Scout — 前端逻辑：卡片流、难度星星、收藏、分类、名词解释、刷新
 * 零构建：双击 index.html 即可打开。
 *
 * 数据契约（来自 translate.js 输出的 data/translated.json）：
 *   [ { full_name, description, stars, language,
 *       translation: { purpose, strengths[], pitfalls[],
 *                      install:[{text, explanation}], terms:[{term, explanation}], tags[] } } ]
 *
 * 数据来源优先级：
 *   1) 本地后端 GET  http://127.0.0.1:31417/api/data
 *   2) 相对路径 ../data/translated.json（用本地静态服务打开时可用）
 *   3) 内置示例数据（仅用于“双击能开、先看效果”，会在状态栏标注）
 */

(function () {
  'use strict';

  var API_BASE = 'http://127.0.0.1:31417';

  // ---------- 示例数据（仅当拿不到真实数据时兜底，状态栏会标注“示例”） ----------
  var DEMO_DATA = [
    {
      full_name: 'tiann/iDroid',
      stars: 11663,
      translation: {
        purpose: '在安卓手机上直接跑苹果 iOS 应用，不用刷机。',
        strengths: [
          '不用 root、不用刷机，装个普通 App 就能体验 iOS 应用',
          '不靠模拟 CPU 那种慢方式，速度接近原生',
          '开源，手机党研究系统的好素材'
        ],
        pitfalls: [
          '还在早期，能跑的应用有限，别指望日常主力',
          '需要一定动手能力，遇到问题要自己看文档',
          '对手机型号和系统版本有要求'
        ],
        install: [
          { text: '下载对应的安装包', explanation: '从项目发布页拿到 apk 或镜像文件' },
          { text: '装到安卓手机并授予权限', explanation: '首次运行需要给存储等基础权限' },
          { text: '按引导放入 iOS 应用包', explanation: '把要运行的 iOS 程序导入，再启动' }
        ],
        terms: [
          { term: 'root', explanation: '获取手机最高管理权限，类似“管理员”，一般人不建议开' },
          { term: '开源', explanation: '代码公开，谁都能看、能用、能改' }
        ],
        tags: ['能学习', '能直接用']
      }
    },
    {
      full_name: '51bodila/all-uncensored-ai',
      stars: 6305,
      translation: {
        purpose: '在自己电脑或手机上跑一个离线 AI，一条命令装好。',
        strengths: [
          '完全离线、免费，不用注册账号也不联网',
          '一条命令自动检测设备、选模型、装好并调优',
          '数据留在本机，隐私自己掌握'
        ],
        pitfalls: [
          '电脑/手机配置太低会跑不动或很慢',
          '模型文件占空间，下载要走网络',
          '不同设备效果差别大，需要试'
        ],
        install: [
          { text: '一条命令运行安装脚本', explanation: '脚本会自动检查你的设备并选合适的模型' },
          { text: '等待下载与调优', explanation: '把模型装进本地推理工具并做参数调整' }
        ],
        terms: [
          { term: '离线', explanation: '不连网也能用，数据不外传' },
          { term: '模型', explanation: 'AI 的“大脑文件”，越大通常越聪明也越吃配置' }
        ],
        tags: ['能直接用']
      }
    },
    {
      full_name: 'RitOnchain/awesome-claude-trading',
      stars: 4522,
      translation: {
        purpose: '一份用 AI 做量化交易的资源清单，适合入门学习。',
        strengths: [
          '把学习路线、策略、代码、回测集中在一处',
          '适合想了解“AI 炒股/交易”是怎么回事的人',
          '纯资料汇总，打开就能读'
        ],
        pitfalls: [
          '只是清单，不保证能赚钱，别当投资建议',
          '交易有风险，真金白银要谨慎',
          '部分链接需要一定英文和代码基础'
        ],
        install: [
          { text: '直接打开仓库阅读', explanation: '按目录顺着看即可，无需安装' }
        ],
        terms: [
          { term: '量化交易', explanation: '用程序和数学模型自动做买卖决策' },
          { term: '回测', explanation: '用历史数据检验策略过去表现好不好' }
        ],
        tags: ['能学习']
      }
    },
    {
      full_name: 'anshpay/simbox',
      stars: 3147,
      translation: {
        purpose: '在 Linux 上接近原生速度跑苹果生态的模拟器与开发环境。',
        strengths: [
          '不用买 Mac 也能做苹果应用的开发调试',
          '号称接近原生速度，启动快',
          '统一管理多种苹果设备模拟器'
        ],
        pitfalls: [
          '面向开发者，普通用户门槛偏高',
          '依赖较多，环境配置容易踩坑',
          '部分功能仍在完善中'
        ],
        install: [
          { text: '在 Linux 上按文档安装依赖', explanation: '先补齐系统需要的组件' },
          { text: '运行安装脚本', explanation: '拉取并配置模拟器组件' },
          { text: '启动对应设备模拟器', explanation: '选 iOS 等目标设备开始调试' }
        ],
        terms: [
          { term: 'Linux', explanation: '一种免费开源的操作系统，常用来做开发' },
          { term: '模拟器', explanation: '在电脑上假装成另一台设备的软件' }
        ],
        tags: ['能学习', '能直接用']
      }
    },
    {
      full_name: '51bodila/quant-trading-math',
      stars: 3786,
      translation: {
        purpose: '把量化交易背后的数学公式和代码整理成一套教程。',
        strengths: [
          '分级讲数学，循序渐进不怕看不懂',
          '每个公式配可运行的示例代码',
          '附面试题，适合找工作复习'
        ],
        pitfalls: [
          '需要一点数学和编程基础',
          '偏学习资料，不能直接拿来赚钱',
          '内容较多，需要时间消化'
        ],
        install: [
          { text: '克隆仓库到本地', explanation: '把项目文件下载到电脑' },
          { text: '按文档安装运行环境', explanation: '准备 Python 等依赖后跑示例' }
        ],
        terms: [
          { term: '公式', explanation: '用数学符号表达的计算规则' },
          { term: '面试题', explanation: '找工作笔试/面试常问的题目' }
        ],
        tags: ['能学习']
      }
    },
    {
      full_name: 'RitOnchain/awesome-free-ai-apis',
      stars: 2739,
      translation: {
        purpose: '汇总各家免费 AI 接口的资源库，省钱找工具用。',
        strengths: [
          '把免费额度和免费模型集中整理，省去到处找',
          '标了可用性和额度，方便挑',
          '适合做小项目、练手时白嫖算力'
        ],
        pitfalls: [
          '免费额度会变，信息可能过期',
          '部分接口需要自己注册申请',
          '稳定性不如付费服务'
        ],
        install: [
          { text: '打开仓库按目录挑选', explanation: '看中哪个服务，再去对应官网注册拿钥匙' }
        ],
        terms: [
          { term: '接口', explanation: '程序之间互相调用功能的通道' },
          { term: '额度', explanation: '免费能用的次数或流量上限' }
        ],
        tags: ['能直接用', '能赚钱']
      }
    }
  ];

  var KNOWN_CATEGORIES = ['能赚钱', '能学习', '能直接用'];

  var state = {
    projects: [],
    filter: 'all',
    favorites: loadFavorites(),
    usingDemo: false,
    // v0.2 搜索与筛选
    search: '',
    language: 'all',
    difficultySel: [],   // 多选 1..5；空 = 不限
    heatSel: [],         // 多选 1..5；空 = 不限
    sort: 'stars',       // 'stars' | 'updated'
    // v0.9：视图切换与总览表排序
    view: 'cards',       // 'cards' | 'overview'
    tableSort: { key: 'stars', dir: 'desc' },
    updateStatus: { lastRefreshAt: null, nextRefreshAt: null },
    // v0.3 Obsidian 同步提示
    lastSyncCount: null,
    // v0.4：区分「本次写入」与「库内总数」
    lastSyncWritten: null,
    vaultTotal: null,
    lastSyncAt: null,
    syncApiOk: false
  };

  var grid, noData, statusEl, refreshBtn, updateStatusEl, syncHintEl;
  var langSelectEl, countEl, diffBarEl;
  var viewSwitchEl, overviewWrapEl, overviewHeadEl, overviewBodyEl;

  document.addEventListener('DOMContentLoaded', function () {
    grid = document.getElementById('cardGrid');
    noData = document.getElementById('noData');
    refreshBtn = document.getElementById('refreshBtn');
    updateStatusEl = document.getElementById('updateStatus');
    syncHintEl = document.getElementById('syncHint');
    viewSwitchEl = document.getElementById('viewSwitch');
    overviewWrapEl = document.getElementById('overviewWrap');
    overviewHeadEl = document.getElementById('overviewHead');
    overviewBodyEl = document.getElementById('overviewBody');

    statusEl = document.createElement('div');
    statusEl.className = 'status';
    refreshBtn.parentNode.insertBefore(statusEl, refreshBtn.nextSibling);

    // v0.9：卡片流 / 项目总览 视图切换
    if (viewSwitchEl) {
      viewSwitchEl.addEventListener('click', function (e) {
        var tab = e.target.closest('.view-tab');
        if (!tab) return;
        setView(tab.getAttribute('data-view'));
      });
    }
    if (overviewWrapEl) overviewWrapEl.addEventListener('click', onGridClick);

    buildToolbar();
    buildFilterBar();

    refreshBtn.addEventListener('click', onRefresh);
    grid.addEventListener('click', onGridClick);
    document.addEventListener('click', onDocClick);
    window.addEventListener('resize', closePop);
    window.addEventListener('scroll', closePop, true);

    loadData(false);
    loadStatus();
  });

  // v0.9：切换视图，保持搜索 / 筛选 / 计数状态
  function setView(view) {
    if (view !== 'cards' && view !== 'overview') return;
    state.view = view;
    if (viewSwitchEl) {
      viewSwitchEl.querySelectorAll('.view-tab').forEach(function (t) {
        var on = t.getAttribute('data-view') === view;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    closePop();
    render();
  }

  // ---------- 数据获取：后端 -> 本地 json -> 示例 ----------
  function fetchJSON(url, options) {
    return fetch(url, options).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  function setStatus(text, tone) {
    if (!statusEl) return;
    statusEl.textContent = text || '';
    statusEl.style.color = tone === 'error' ? 'var(--bad)'
      : tone === 'ok' ? 'var(--good)'
      : tone === 'demo' ? 'var(--muted)' : '';
  }

  function loadData(isRefresh) {
    setStatus(isRefresh ? '正在重新抓取…' : '正在加载…');
    if (refreshBtn) refreshBtn.disabled = true;

    return fetchJSON(API_BASE + '/api/data')
      .then(function (data) {
        applyData(data, '后端数据');
        setStatus('共 ' + state.projects.length + ' 个项目（来自本地后端）', 'ok');
      })
      .catch(function () {
        // 后端不在，尝试本地 json（用静态服务打开时可用）
        return fetchJSON('../data/translated.json')
          .then(function (data) {
            applyData(data, '本地数据');
            setStatus('共 ' + state.projects.length + ' 个项目（来自本地文件）', 'ok');
          })
          .catch(function () {
            // 都没有：示例兜底
            applyData(DEMO_DATA, '示例');
            state.usingDemo = true;
            setStatus('示例数据 · 后端未启动，运行后点“刷新”换成真实项目', 'demo');
          });
      })
      .finally(function () {
        if (refreshBtn) refreshBtn.disabled = false;
      });
  }

  function applyData(raw, source) {
    var list = normalize(raw);
    state.usingDemo = source === '示例';
    if (!list.length) {
      state.projects = [];
      showEmpty('还没有数据。点“刷新”抓取今日 GitHub 项目。');
      renderFiltersCount();
      return;
    }
    state.projects = list;
    // 从数据里回填“上次更新”，并重建语言下拉
    if (list[0] && list[0].fetchedAt && !state.updateStatus.lastRefreshAt) {
      state.updateStatus.lastRefreshAt = list[0].fetchedAt;
    }
    renderUpdateStatus();
    refreshLanguageOptions();
    render();
  }

  function onRefresh() {
    setStatus('正在重新抓取…');
    refreshBtn.disabled = true;

    fetchJSON(API_BASE + '/api/refresh', { method: 'POST' })
      .then(function (res) {
        if (res && res.success === false) throw new Error(res.error || 'refresh failed');
        // 刷新后数据已更新，强制重取状态与更新时间
        state.updateStatus.lastRefreshAt = null;
        return loadData(true).then(function () { loadStatus(true); });
      })
      .catch(function (err) {
        refreshBtn.disabled = false;
        if (state.usingDemo) {
          setStatus('后端未启动，暂时只能看示例数据', 'demo');
        } else {
          setStatus('刷新失败：' + (err.message || '未知错误'), 'error');
        }
      });
  }

  // ---------- 统一数据形状 ----------
  function normalize(raw) {
    var arr = Array.isArray(raw) ? raw
      : (raw && Array.isArray(raw.projects) ? raw.projects : []);
    return arr.map(function (p) {
      var t = p.translation || {};
      var name = p.full_name || p.name || '未命名项目';
      var url = p.url || p.html_url || (p.full_name ? 'https://github.com/' + p.full_name : '');
      var purpose = t.purpose || p.what || p.description || '';
      var strengths = arrayify(t.strengths || p.highlights || p.rawHighlights);
      var pitfalls = arrayify(t.pitfalls || p.pitfalls || p.rawPitfalls);
      var install = normalizeInstall(t.install || p.install || p.rawInstall);
      var terms = normalizeTerms(t.terms || p.terms || p.jargon);
      var tags = mapTags(t.tags || p.tags || p.categories || p.rawCategories);
      var stars = p.stars != null ? p.stars : (p.stargazers_count != null ? p.stargazers_count : null);
      var rawLang = p.language || t.language || '';
      var language = (!rawLang || rawLang === 'none') ? '未标注' : rawLang;
      var desc = p.description || t.description || '';
      var fetchedAt = p.fetched_at || p.fetchedAt || null;
      // v0.5 新增只读字段：缺失时一律为空，界面静默隐藏
      var whatIs = textOf(t.what);
      var canDo = textOf(t.canDo);
      var audience = textOf(t.audience);
      var diffNote = textOf(t.difficultyNote);
      var diffConfig = textOf(t.difficultyConfig);
      var diffInstall = textOf(t.difficultyInstall);
      var diffParsed = parseInt(p.difficulty, 10);
      var difficulty = (!isNaN(diffParsed))
        ? clamp(diffParsed, 1, 5)
        : estimateDifficulty(install, pitfalls, terms);
      // v0.6：热度 1-5
      // 優先：先读数据里的 p.heat；缺失才用 stars 阈值兜底
      var heat = p.heat;
      if (heat == null || heat === '') {
        // stars 阈值：<100→1、<1,000→2、<5,000→3、<20,000→4、≥20,000→5
        if (stars >= 20000) heat = 5;
        else if (stars >= 5000) heat = 4;
        else if (stars >= 1000) heat = 3;
        else if (stars >= 100) heat = 2;
        else heat = 1;
      }
      return {
        name: name,
        url: url,
        what: purpose,
        highlights: strengths,
        pitfalls: pitfalls,
        install: install,
        terms: terms,
        categories: tags,
        stars: stars,
        language: language,
        description: desc,
        fetchedAt: fetchedAt,
        difficulty: difficulty,
        heat: heat,
        whatIs: whatIs,
        canDo: canDo,
        audience: audience,
        diffNote: diffNote,
        diffConfig: diffConfig,
        diffInstall: diffInstall
      };
    });
  }

  // v0.5：新字段可能是字符串或字符串数组，统一成一行文本
  function textOf(v) {
    if (v == null) return '';
    if (Array.isArray(v)) {
      return v.map(function (x) { return String(x == null ? '' : x).trim(); })
        .filter(Boolean).join('；');
    }
    if (typeof v === 'object') return '';
    return String(v).trim();
  }

  function arrayify(v) {
    if (Array.isArray(v)) return v.filter(function (x) { return x != null && x !== ''; });
    if (typeof v === 'string' && v.trim()) return [v.trim()];
    return [];
  }

  function normalizeInstall(v) {
    if (typeof v === 'string' && v.trim()) return [{ text: v.trim(), explanation: '' }];
    if (!Array.isArray(v)) return [];
    return v.map(function (s) {
      if (typeof s === 'string') return { text: s, explanation: '' };
      return {
        text: String(s.text || s.command || s.cmd || ''),
        explanation: String(s.explanation || s.why || s.note || s.desc || '')
      };
    }).filter(function (s) { return s.text; });
  }

  function normalizeTerms(v) {
    var out = [];
    if (!v) return out;
    if (Array.isArray(v)) {
      v.forEach(function (t) {
        if (!t) return;
        if (typeof t === 'string') out.push({ term: t, explanation: '' });
        else out.push({
          term: String(t.term || ''),
          explanation: String(t.explanation || t.desc || ''),
          // v0.5：名词三部分的后两段，缺失时为空
          inProject: textOf(t.inProject),
          impact: textOf(t.impact)
        });
      });
    } else if (typeof v === 'object') {
      Object.keys(v).forEach(function (k) {
        out.push({ term: k, explanation: String(v[k] || '') });
      });
    }
    return out.filter(function (t) { return t.term; });
  }

  function mapTags(list) {
    var out = [];
    arrayify(list).forEach(function (c) {
      var key = String(c).trim();
      if (KNOWN_CATEGORIES.indexOf(key) !== -1) {
        if (out.indexOf(key) === -1) out.push(key);
        return;
      }
      var low = key.toLowerCase();
      var map = { money: '能赚钱', earning: '能赚钱', learn: '能学习', study: '能学习', direct: '能直接用', useful: '能直接用', '待定': '待定' };
      var label = map[low];
      if (label && out.indexOf(label) === -1) out.push(label);
    });
    return out;
  }

  // 难度没有现成字段：按安装步数、坑的数量、名词数量估算，UI 上标“估”
  function estimateDifficulty(install, pitfalls, terms) {
    var d = 1;
    if (install.length >= 3) d++;
    if (install.length >= 5) d++;
    if (pitfalls.length >= 3) d++;
    if (terms.length >= 4) d++;
    return clamp(d, 1, 5);
  }

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  // ---------- 收藏 ----------
  function loadFavorites() {
    var set = {};
    try {
      var raw = localStorage.getItem('starscout:favorites');
      if (raw) JSON.parse(raw).forEach(function (n) { set[n] = true; });
    } catch (e) {}
    return set;
  }

  function saveFavorites() {
    try {
      localStorage.setItem('starscout:favorites', JSON.stringify(Object.keys(state.favorites)));
    } catch (e) {}
  }

  function isFav(name) { return !!state.favorites[name]; }

  function toggleFav(name) {
    if (state.favorites[name]) delete state.favorites[name];
    else state.favorites[name] = true;
    saveFavorites();
  }

  // ---------- v0.2 更新状态行 ----------
  function loadStatus(force) {
    fetchJSON(API_BASE + '/api/status')
      .then(function (s) {
        if (!s || typeof s !== 'object') throw new Error('bad status');
        if (s.lastRefreshAt) state.updateStatus.lastRefreshAt = s.lastRefreshAt;
        if (s.nextRefreshAt) state.updateStatus.nextRefreshAt = s.nextRefreshAt;
        // v0.3/v0.4：管家同步字段（v0.4 优先 lastSyncWritten + vaultTotal）
        state.syncApiOk = true;
        state.lastSyncCount = (typeof s.lastSyncCount === 'number') ? s.lastSyncCount : null;
        state.lastSyncWritten = (typeof s.lastSyncWritten === 'number') ? s.lastSyncWritten : null;
        state.vaultTotal = (typeof s.vaultTotal === 'number') ? s.vaultTotal : null;
        state.lastSyncAt = s.lastSyncAt || null;
        renderUpdateStatus();
        renderSyncHint();
      })
      .catch(function () {
        // 接口没上线也不报错：回退读数据里的 fetched_at；同步提示直接隐藏
        var first = state.projects[0];
        if (first && first.fetchedAt && (force || !state.updateStatus.lastRefreshAt)) {
          state.updateStatus.lastRefreshAt = first.fetchedAt;
        }
        state.syncApiOk = false;
        renderUpdateStatus();
        renderSyncHint();
      });
  }

  // ---------- v0.3 Obsidian 同步提示 ----------
  var OBSIDIAN_VAULT = 'AI笔记';

  function obsidianUrl() {
    return 'obsidian://open?vault=' + encodeURIComponent(OBSIDIAN_VAULT);
  }

  function renderSyncHint() {
    if (!syncHintEl) return;
    // 后端接口不可达：不显示，绝不报错
    if (!state.syncApiOk) {
      syncHintEl.hidden = true;
      syncHintEl.textContent = '';
      return;
    }
    // v0.4 文案：库内总数 + 本次写入，避免单个数字被误读成总数
    var written = (typeof state.lastSyncWritten === 'number')
      ? state.lastSyncWritten
      : ((typeof state.lastSyncCount === 'number') ? state.lastSyncCount : null);
    var total = (typeof state.vaultTotal === 'number') ? state.vaultTotal : null;

    var label;
    if (total !== null && written !== null) {
      label = '已同步到 ' + OBSIDIAN_VAULT + ' · 库内 ' + total + ' 篇（本次写入 ' + written + ' 篇）';
    } else if (total !== null) {
      label = '已同步到 ' + OBSIDIAN_VAULT + ' · 库内 ' + total + ' 篇';
    } else if (written !== null) {
      // 只有旧字段：明确标注是本次写入，别读成库内总数
      label = '已同步 ' + written + ' 篇到 ' + OBSIDIAN_VAULT + '（本次写入，库内总数未知）';
    } else {
      label = '已同步到 ' + OBSIDIAN_VAULT;
    }

    syncHintEl.hidden = false;
    syncHintEl.textContent = '';

    var span = document.createElement('span');
    span.className = 'sync-text';
    span.textContent = label;
    syncHintEl.appendChild(span);

    var btn = document.createElement('a');
    btn.className = 'sync-btn';
    btn.href = obsidianUrl();
    btn.textContent = '打开 Obsidian';
    btn.rel = 'noopener';
    syncHintEl.appendChild(btn);
  }

  function fmtHHmm(iso) {
    if (!iso) return '未知';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '未知';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function renderUpdateStatus() {
    if (!updateStatusEl) return;
    updateStatusEl.textContent = '上次更新：' + fmtHHmm(state.updateStatus.lastRefreshAt) +
      ' · 下次自动更新：' + fmtHHmm(state.updateStatus.nextRefreshAt);
  }

  // ---------- v0.2 语言下拉 ----------
  function refreshLanguageOptions() {
    if (!langSelectEl) return;
    var seen = {};
    state.projects.forEach(function (p) { if (p.language) seen[p.language] = true; });
    var langs = Object.keys(seen).sort(function (a, b) { return a.localeCompare(b, 'en'); });

    langSelectEl.innerHTML = '';
    var all = document.createElement('option');
    all.value = 'all';
    all.textContent = '全部语言';
    langSelectEl.appendChild(all);
    langs.forEach(function (lg) {
      var o = document.createElement('option');
      o.value = lg;
      o.textContent = lg;
      langSelectEl.appendChild(o);
    });
    if (state.language !== 'all' && langs.indexOf(state.language) === -1) state.language = 'all';
    langSelectEl.value = state.language;
  }

  // ---------- v0.2 工具栏：搜索 / 语言 / 排序 / 难度 / 计数 ----------
  function buildToolbar() {
    var bar = document.createElement('div');
    bar.className = 'toolbar';

    var searchWrap = document.createElement('div');
    searchWrap.className = 'tool-search';
    var input = document.createElement('input');
    input.type = 'search';
    input.className = 'search-input';
    input.placeholder = '搜索项目名 / 英文描述 / 中文简介';
    input.setAttribute('aria-label', '搜索项目');
    input.addEventListener('input', function () {
      state.search = input.value.trim();
      render();
    });
    searchWrap.appendChild(input);
    bar.appendChild(searchWrap);

    var langWrap = document.createElement('label');
    langWrap.className = 'tool-field';
    var langLabel = document.createElement('span');
    langLabel.className = 'tool-label';
    langLabel.textContent = '语言';
    langSelectEl = document.createElement('select');
    langSelectEl.className = 'tool-select';
    langSelectEl.addEventListener('change', function () {
      state.language = langSelectEl.value;
      render();
    });
    langWrap.appendChild(langLabel);
    langWrap.appendChild(langSelectEl);
    bar.appendChild(langWrap);

    var sortWrap = document.createElement('label');
    sortWrap.className = 'tool-field';
    var sortLabel = document.createElement('span');
    sortLabel.className = 'tool-label';
    sortLabel.textContent = '排序';
    var sortSel = document.createElement('select');
    sortSel.className = 'tool-select';
    [{ v: 'stars', t: 'star 数（高到低）' }, { v: 'updated', t: '更新时间（新到旧）' }].forEach(function (o) {
      var op = document.createElement('option');
      op.value = o.v;
      op.textContent = o.t;
      sortSel.appendChild(op);
    });
    sortSel.value = state.sort;
    sortSel.addEventListener('change', function () {
      state.sort = sortSel.value;
      render();
    });
    sortWrap.appendChild(sortLabel);
    sortWrap.appendChild(sortSel);
    bar.appendChild(sortWrap);

    var diffWrap = document.createElement('div');
    diffWrap.className = 'tool-field diff-field';
    var diffLabel = document.createElement('span');
    diffLabel.className = 'tool-label';
    diffLabel.textContent = '难度';
    diffBarEl = document.createElement('div');
    diffBarEl.className = 'diff-chips';
    for (var i = 1; i <= 5; i++) {
      (function (lv) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'diff-chip';
        b.dataset.level = String(lv);
        b.textContent = new Array(lv + 1).join('★');
        b.title = '上手难度 ' + lv + ' 星（可多选）';
        b.addEventListener('click', function () {
          var idx = state.difficultySel.indexOf(lv);
          if (idx === -1) state.difficultySel.push(lv);
          else state.difficultySel.splice(idx, 1);
          b.classList.toggle('active', state.difficultySel.indexOf(lv) !== -1);
          render();
        });
        diffBarEl.appendChild(b);
      })(i);
    }
    diffWrap.appendChild(diffLabel);
    diffWrap.appendChild(diffBarEl);
    bar.appendChild(diffWrap);

    // v0.6：热度筛选
    var heatWrap = document.createElement('div');
    heatWrap.className = 'tool-field heat-field';
    var heatLabel = document.createElement('span');
    heatLabel.className = 'tool-label';
    heatLabel.textContent = '热度';
    var heatBarEl = document.createElement('div');
    heatBarEl.className = 'diff-chips';
    for (var i = 1; i <= 5; i++) {
      (function (lv) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'diff-chip';
        b.dataset.level = String(lv);
        b.textContent = lv + ' ' + new Array(lv + 1).join('🔥');
        b.title = '热度 ' + lv + '（可多选）';
        b.setAttribute('aria-label', '热度 ' + lv);
        b.addEventListener('click', function () {
          var idx = state.heatSel.indexOf(lv);
          if (idx === -1) state.heatSel.push(lv);
          else state.heatSel.splice(idx, 1);
          b.classList.toggle('active', state.heatSel.indexOf(lv) !== -1);
          render();
        });
        heatBarEl.appendChild(b);
      })(i);
    }
    heatWrap.appendChild(heatLabel);
    heatWrap.appendChild(heatBarEl);
    bar.appendChild(heatWrap);

    countEl = document.createElement('div');
    countEl.className = 'result-count';
    bar.appendChild(countEl);

    grid.parentNode.insertBefore(bar, grid);
  }

  function renderFiltersCount(shown) {
    if (!countEl) return;
    var total = state.projects.length;
    var n = typeof shown === 'number' ? shown : filteredProjects().length;
    countEl.textContent = '显示 ' + n + ' / 共 ' + total + ' 个项目';
  }

  // ---------- 筛选栏 ----------
  function buildFilterBar() {
    var bar = document.createElement('div');
    bar.className = 'filters';
    bar.id = 'filterBar';
    var options = [
      { key: 'all', label: '全部' },
      { key: '能赚钱', label: '能赚钱' },
      { key: '能学习', label: '能学习' },
      { key: '能直接用', label: '能直接用' },
      { key: 'fav', label: '★ 收藏' }
    ];
    options.forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (opt.key === state.filter ? ' active' : '');
      btn.dataset.filter = opt.key;
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        state.filter = opt.key;
        bar.querySelectorAll('.chip').forEach(function (c) {
          c.classList.toggle('active', c.dataset.filter === opt.key);
        });
        render();
      });
      bar.appendChild(btn);
    });
    grid.parentNode.insertBefore(bar, grid);
  }

  function filteredProjects() {
    var q = (state.search || '').toLowerCase();
    var lang = state.language;
    var diffs = state.difficultySel;
    var heats = state.heatSel;

    var list = state.projects.filter(function (p) {
      // 分类
      if (state.filter === 'fav') {
        if (!isFav(p.name)) return false;
      } else if (state.filter !== 'all') {
        if (p.categories.indexOf(state.filter) === -1) return false;
      }
      // 搜索：项目名 + 英文描述 + 中文简介，不区分大小写
      // v0.9：总览视图额外匹配「这东西干嘛的」(translation.what)，与表格展示列一致
      if (q) {
        var hay = (p.name + ' ' + (p.description || '') + ' ' + (p.what || '')).toLowerCase();
        if (state.view === 'overview') hay += ' ' + (p.whatIs || '').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      // 语言
      if (lang && lang !== 'all' && p.language !== lang) return false;
      // 难度（多选，空=不限）
      if (diffs.length && diffs.indexOf(p.difficulty) === -1) return false;
      // 热度（多选，空=不限）
      if (heats.length && heats.indexOf(p.heat) === -1) return false;
      return true;
    });

    list.sort(function (a, b) {
      if (state.sort === 'updated') {
        return toTime(b.fetchedAt) - toTime(a.fetchedAt);
      }
      return numOrMinusOne(b.stars) - numOrMinusOne(a.stars);
    });
    return list;
  }

  function numOrMinusOne(v) { return typeof v === 'number' ? v : -1; }
  function toTime(v) { var t = Date.parse(v || ''); return isNaN(t) ? 0 : t; }

  // ---------- 渲染 ----------
  function render() {
    var list = filteredProjects();
    renderFiltersCount(list.length);

    if (state.view === 'overview') {
      grid.innerHTML = '';
      grid.hidden = true;
      if (!list.length) {
        if (overviewHeadEl) overviewHeadEl.innerHTML = '';
        if (overviewBodyEl) overviewBodyEl.innerHTML = '';
        if (overviewWrapEl) overviewWrapEl.hidden = true;
        showEmpty(emptyMessage());
        return;
      }
      noData.style.display = 'none';
      if (overviewWrapEl) overviewWrapEl.hidden = false;
      renderOverview(list);
      return;
    }

    if (overviewWrapEl) overviewWrapEl.hidden = true;
    grid.hidden = false;
    grid.innerHTML = '';

    if (!list.length) {
      showEmpty(emptyMessage());
      return;
    }

    noData.style.display = 'none';
    var frag = document.createDocumentFragment();
    list.forEach(function (p) { frag.appendChild(renderCard(p)); });
    grid.appendChild(frag);
  }

  function emptyMessage() {
    if (state.search) return '没有匹配“' + state.search + '”的项目。';
    if (state.filter === 'fav') return '还没有收藏。点卡片右上角的星标收藏感兴趣的项目。';
    return '当前筛选下没有项目。';
  }

  // ---------- v0.9 项目总览表 ----------
  var OVERVIEW_COLS = [
    { key: 'name', label: '项目' },
    { key: 'tags', label: '分类' },
    { key: 'heat', label: '热度', sort: 'heat', numeric: true },
    { key: 'difficulty', label: '上手难度', sort: 'difficulty', numeric: true },
    { key: 'stars', label: 'stars', sort: 'stars', numeric: true },
    { key: 'fetched_at', label: '抓取日期', sort: 'fetched_at' },
    { key: 'what', label: '这东西干嘛的' }
  ];

  function dateOnly(iso) {
    if (!iso) return '';
    var s = String(iso);
    var m = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
    var d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function sortedOverview(list) {
    var key = state.tableSort.key;
    var dir = state.tableSort.dir === 'asc' ? 1 : -1;
    return list.slice().sort(function (a, b) {
      var va, vb;
      if (key === 'heat') { va = numOrMinusOne(a.heat); vb = numOrMinusOne(b.heat); }
      else if (key === 'difficulty') { va = numOrMinusOne(a.difficulty); vb = numOrMinusOne(b.difficulty); }
      else if (key === 'fetched_at') { va = toTime(a.fetchedAt); vb = toTime(b.fetchedAt); }
      else { va = numOrMinusOne(a.stars); vb = numOrMinusOne(b.stars); }
      if (va === vb) return a.name.localeCompare(b.name);
      return (va - vb) * dir;
    });
  }

  function renderOverview(list) {
    if (!overviewHeadEl || !overviewBodyEl) return;

    // 表头（排序按钮 + 可视指示）
    overviewHeadEl.innerHTML = '';
    var tr = document.createElement('tr');
    OVERVIEW_COLS.forEach(function (col) {
      var th = document.createElement('th');
      th.scope = 'col';
      if (col.sort) {
        var active = state.tableSort.key === col.sort;
        if (active) th.setAttribute('aria-sort', state.tableSort.dir === 'asc' ? 'ascending' : 'descending');
        else th.setAttribute('aria-sort', 'none');
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sort-btn' + (active ? ' active' : '');
        btn.setAttribute('data-sort', col.sort);
        btn.title = '按' + col.label + '排序（再点一次切换升降序）';
        var label = document.createElement('span');
        label.textContent = col.label;
        btn.appendChild(label);
        var ind = document.createElement('span');
        ind.className = 'sort-ind';
        ind.setAttribute('aria-hidden', 'true');
        ind.textContent = active ? (state.tableSort.dir === 'asc' ? '▲' : '▼') : '↕';
        btn.appendChild(ind);
        btn.addEventListener('click', function () {
          if (state.tableSort.key === col.sort) {
            state.tableSort.dir = state.tableSort.dir === 'asc' ? 'desc' : 'asc';
          } else {
            state.tableSort.key = col.sort;
            state.tableSort.dir = 'desc';
          }
          render();
        });
        th.appendChild(btn);
      } else {
        th.textContent = col.label;
      }
      tr.appendChild(th);
    });
    overviewHeadEl.appendChild(tr);

    // 表体
    var rows = sortedOverview(list);
    var frag = document.createDocumentFragment();
    rows.forEach(function (p) {
      var row = document.createElement('tr');
      row.className = 'ov-row';

      // 项目
      var tdName = document.createElement('td');
      tdName.className = 'ov-name';
      tdName.textContent = p.name;
      row.appendChild(tdName);

      // 分类：空 tags 显示「—」
      var tdTags = document.createElement('td');
      tdTags.className = 'ov-tags';
      tdTags.textContent = p.categories.length ? p.categories.join('、') : '—';
      row.appendChild(tdTags);

      // 热度
      var tdHeat = document.createElement('td');
      tdHeat.className = 'ov-num';
      tdHeat.textContent = (p.heat != null && p.heat !== '') ? (p.heat + ' 🔥') : '—';
      row.appendChild(tdHeat);

      // 上手难度
      var tdDiff = document.createElement('td');
      tdDiff.className = 'ov-num';
      tdDiff.textContent = (p.difficulty != null && p.difficulty !== '') ? ('★ ' + p.difficulty) : '—';
      tdDiff.title = '上手难度 ' + (p.difficulty != null ? p.difficulty : '未知') + '/5';
      row.appendChild(tdDiff);

      // stars
      var tdStars = document.createElement('td');
      tdStars.className = 'ov-num';
      tdStars.textContent = p.stars != null ? Number(p.stars).toLocaleString('en-US') : '—';
      row.appendChild(tdStars);

      // 抓取日期（只取日期）
      var tdDate = document.createElement('td');
      tdDate.className = 'ov-num';
      var dstr = dateOnly(p.fetchedAt);
      tdDate.textContent = dstr || '—';
      row.appendChild(tdDate);

      // 这东西干嘛的：what 优先，空则回退 purpose；[[词]] 走术语高亮，不留括号
      var tdWhat = document.createElement('td');
      tdWhat.className = 'ov-what';
      var rawWhat = p.whatIs || p.what || '';
      if (rawWhat) tdWhat.innerHTML = renderRich(rawWhat, p.terms);
      else tdWhat.textContent = '—';
      row.appendChild(tdWhat);

      frag.appendChild(row);
    });
    overviewBodyEl.innerHTML = '';
    overviewBodyEl.appendChild(frag);
  }

  function renderCard(p) {
    var card = document.createElement('article');
    card.className = 'card';

    var head = document.createElement('div');
    head.className = 'card-head';

    var title = document.createElement('h2');
    title.className = 'card-title';
    title.textContent = p.name;
    head.appendChild(title);

    var favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'fav-btn' + (isFav(p.name) ? ' on' : '');
    favBtn.setAttribute('data-fav', p.name);
    favBtn.setAttribute('aria-label', '收藏');
    favBtn.title = isFav(p.name) ? '取消收藏' : '收藏';
    favBtn.textContent = isFav(p.name) ? '★' : '☆';
    head.appendChild(favBtn);
    card.appendChild(head);

    // 元信息：热度 + 难度星星 + 星数 + 分类
    var meta = document.createElement('div');
    meta.className = 'card-meta';

    // v0.6：热度 badge
    var heatEl = document.createElement('span');
    heatEl.className = 'heat-badge';
    var heatStars = '';
    for (var k = 1; k <= p.heat; k++) heatStars += '🔥';
    heatEl.textContent = '热度 ' + p.heat + ' ' + heatStars;
    heatEl.title = '热度 ' + p.heat + '/5（按 stars）';
    meta.appendChild(heatEl);

    var diffEl = document.createElement('span');
    diffEl.className = 'diff-badge';
    var diffLabel = document.createElement('span');
    diffLabel.className = 'diff-label';
    diffLabel.textContent = '上手难度';
    diffEl.appendChild(diffLabel);
    var starsEl = starIcons(p.difficulty);
    starsEl.title = '上手难度：' + p.difficulty + '/5';
    diffEl.title = '上手难度：' + p.difficulty + '/5';
    diffEl.appendChild(starsEl);
    meta.appendChild(diffEl);

    if (p.stars != null) {
      var sc = document.createElement('span');
      sc.className = 'meta-stars';
      sc.textContent = '★ ' + formatNumber(p.stars);
      meta.appendChild(sc);
    }

    p.categories.forEach(function (c) {
      var tag = document.createElement('span');
      tag.className = 'cat-tag';
      tag.textContent = c;
      meta.appendChild(tag);
    });
    card.appendChild(meta);

    // v0.5 难度说明：配置门槛 / 安装门槛 / 综合备注，缺失就整块不渲染
    var diffBlock = buildDiffNote(p);
    if (diffBlock) card.appendChild(diffBlock);

    // v0.5 新增只读区块：字段缺失就整块不渲染
    if (p.whatIs) {
      card.appendChild(textSection('这是什么', 'what-is', p.whatIs, p.terms));
    }
    if (p.canDo) {
      card.appendChild(textSection('能干什么', 'can-do', p.canDo, p.terms));
    }
    if (p.audience) {
      card.appendChild(textSection('适合谁', 'audience', p.audience, p.terms));
    }

    // 一句话：这东西干嘛的（含名词高亮）
    if (p.what) {
      var what = document.createElement('p');
      what.className = 'what';
      what.innerHTML = highlightTerms(p.what, p.terms);
      card.appendChild(what);
    }

    if (p.highlights.length) {
      card.appendChild(listSection('牛在哪', 'highlights', p.highlights, p.terms));
    }
    if (p.pitfalls.length) {
      card.appendChild(listSection('坑在哪', 'pitfalls', p.pitfalls, p.terms));
    }
    if (p.install.length) {
      card.appendChild(installPanel(p.install, p.terms));
    }

    if (p.url) {
      var link = document.createElement('a');
      link.className = 'card-link';
      link.href = p.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'GitHub 原项目';
      card.appendChild(link);
    }

    return card;
  }

  function starIcons(difficulty) {
    var wrap = document.createElement('span');
    wrap.className = 'stars';
    for (var i = 1; i <= 5; i++) {
      var s = document.createElement('span');
      s.className = i <= difficulty ? 'on' : 'off';
      s.textContent = '★';
      wrap.appendChild(s);
    }
    return wrap;
  }

  function textSection(titleText, cls, text, terms) {
    var sec = document.createElement('section');
    sec.className = 'card-text ' + cls;
    var h = document.createElement('h3');
    h.textContent = titleText;
    sec.appendChild(h);
    var p = document.createElement('p');
    p.innerHTML = renderRich(text, terms);
    sec.appendChild(p);
    return sec;
  }

  function buildDiffNote(p) {
    if (!p.diffNote && !p.diffConfig && !p.diffInstall) return null;
    var sec = document.createElement('section');
    sec.className = 'card-text diff-note';
    var h = document.createElement('h3');
    h.textContent = '难在哪';
    sec.appendChild(h);
    if (p.diffNote) {
      var note = document.createElement('p');
      note.innerHTML = renderRich(p.diffNote, p.terms);
      sec.appendChild(note);
    }
    [['配置门槛', p.diffConfig], ['安装门槛', p.diffInstall]].forEach(function (pair) {
      if (!pair[1]) return;
      var row = document.createElement('p');
      row.className = 'diff-row';
      var label = document.createElement('span');
      label.className = 'diff-label';
      label.textContent = pair[0];
      row.appendChild(label);
      var val = document.createElement('span');
      val.innerHTML = renderRich(pair[1], p.terms);
      row.appendChild(val);
      sec.appendChild(row);
    });
    return sec;
  }

  function listSection(titleText, cls, items, terms) {
    var sec = document.createElement('section');
    var h = document.createElement('h3');
    h.textContent = titleText;
    sec.appendChild(h);
    var ul = document.createElement('ul');
    ul.className = cls;
    items.forEach(function (item) {
      var li = document.createElement('li');
      li.innerHTML = highlightTerms(String(item), terms);
      ul.appendChild(li);
    });
    sec.appendChild(ul);
    return sec;
  }

  function installPanel(steps, terms) {
    var details = document.createElement('details');
    details.className = 'install';
    var summary = document.createElement('summary');
    summary.textContent = '怎么装';
    details.appendChild(summary);

    var ol = document.createElement('ol');
    steps.forEach(function (step) {
      var li = document.createElement('li');
      var code = document.createElement('code');
      code.innerHTML = highlightTerms(step.text, terms);
      li.appendChild(code);
      if (step.explanation) {
        var why = document.createElement('div');
        why.className = 'step-why';
        why.innerHTML = highlightTerms(step.explanation, terms);
        li.appendChild(why);
      }
      ol.appendChild(li);
    });
    details.appendChild(ol);
    return details;
  }

  function formatNumber(n) {
    if (n >= 1000) return (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k';
    return String(n);
  }

  // ---------- 名词高亮 ----------
  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
  function escapeAttr(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
  function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function isAscii(s) { return /^[\x00-\x7F]+$/.test(s); }

  function highlightTerms(text, terms) {
    if (!text) return '';
    if (!terms || !terms.length) return escapeHtml(text);

    var sorted = terms.slice().sort(function (a, b) { return b.term.length - a.term.length; });
    var tokens = [];
    var s = String(text);

    sorted.forEach(function (t) {
      if (!t.term) return;
      var esc = escapeRegExp(t.term);
      var re = new RegExp(isAscii(t.term) ? '\\b' + esc + '\\b' : esc, 'gi');
      s = s.replace(re, function (m) {
        tokens.push({ m: m, term: t.term, exp: t.explanation, inp: t.inProject || '', imp: t.impact || '' });
        return '\u0001' + (tokens.length - 1) + '\u0001';
      });
    });

    var out = escapeHtml(s);
    out = out.replace(/\u0001(\d+)\u0001/g, function (_, i) {
      return termSpan(tokens[+i].m, tokens[+i]);
    });
    return out;
  }

  // 术语小标签的统一输出，供普通高亮与 [[双链]] 共用
  function termSpan(label, tk) {
    var exp = (tk.exp != null ? tk.exp : (tk.explanation || '')) || '';
    var inp = (tk.inp != null ? tk.inp : (tk.inProject || '')) || '';
    var imp = (tk.imp != null ? tk.imp : (tk.impact || '')) || '';
    return '<span class="jargon-tag" data-term="' + escapeAttr(tk.term) +
      '" data-expl="' + escapeAttr(exp) + '" data-inproject="' + escapeAttr(inp) +
      '" data-impact="' + escapeAttr(imp) + '">' + escapeHtml(label) + '</span>';
  }

  // v0.5：新字段里的 [[词]] 转成可点术语；找不到就只显示词，绝不留括号
  function renderRich(text, terms) {
    if (!text) return '';
    var parts = String(text).split(/\[\[([^\[\]]+)\]\]/g);
    var out = '';
    for (var i = 0; i < parts.length; i++) {
      if (i % 2 === 0) {
        out += highlightTerms(parts[i], terms);
        continue;
      }
      var label = parts[i].trim();
      if (!label) continue;
      var hit = findTerm(label, terms);
      out += hit ? termSpan(label, hit) : escapeHtml(label);
    }
    return out;
  }

  function findTerm(label, terms) {
    if (!terms || !terms.length) return null;
    var i;
    for (i = 0; i < terms.length; i++) if (terms[i].term === label) return terms[i];
    var low = label.toLowerCase();
    for (i = 0; i < terms.length; i++) {
      if (String(terms[i].term).toLowerCase() === low) return terms[i];
    }
    return null;
  }

  // ---------- 空态 ----------
  function showEmpty(msg) {
    grid.innerHTML = '';
    noData.textContent = msg;
    noData.style.display = 'block';
  }

  // ---------- 交互 ----------
  function onGridClick(e) {
    var btn = e.target.closest('[data-fav]');
    if (btn) {
      var name = btn.getAttribute('data-fav');
      toggleFav(name);
      var on = isFav(name);
      btn.classList.toggle('on', on);
      btn.textContent = on ? '★' : '☆';
      btn.title = on ? '取消收藏' : '收藏';
      if (state.filter === 'fav') render();
      return;
    }
    var tag = e.target.closest('.jargon-tag');
    if (tag) showJargon(tag, e);
  }

  var activePop = null;

  function showJargon(tag, e) {
    e.stopPropagation();
    closePop();
    var text = tag.getAttribute('data-expl') || '（暂无解释）';
    var term = tag.getAttribute('data-term') || tag.textContent;
    var inProject = tag.getAttribute('data-inproject') || '';
    var impact = tag.getAttribute('data-impact') || '';

    var pop = document.createElement('div');
    pop.className = 'jargon-pop';
    var t = document.createElement('span');
    t.className = 'term';
    t.textContent = term;
    var body = document.createElement('span');
    body.textContent = text;
    pop.appendChild(t);
    pop.appendChild(body);
    // v0.5：有「在本项目指什么 / 不懂会怎样」就补两段，没有就只显示原定义
    [['在本项目指什么', inProject, 'in-project'], ['不懂会怎样', impact, 'impact']].forEach(function (part) {
      if (!part[1]) return;
      var row = document.createElement('span');
      row.className = 'pop-part ' + part[2];
      var label = document.createElement('span');
      label.className = 'pop-label';
      label.textContent = part[0];
      row.appendChild(label);
      row.appendChild(document.createTextNode(part[1]));
      pop.appendChild(row);
    });
    document.body.appendChild(pop);

    var r = tag.getBoundingClientRect();
    var popW = Math.min(320, window.innerWidth - 32);
    var left = Math.max(16, Math.min(r.left, window.innerWidth - popW - 16));
    pop.style.width = popW + 'px';
    pop.style.left = left + 'px';
    pop.style.top = (r.bottom + 8) + 'px';

    var pr = pop.getBoundingClientRect();
    if (pr.bottom > window.innerHeight - 16) {
      pop.style.top = Math.max(16, r.top - pr.height - 8) + 'px';
    }
    activePop = pop;
  }

  function closePop() {
    if (activePop) { activePop.remove(); activePop = null; }
  }

  function onDocClick(e) {
    if (activePop && !activePop.contains(e.target)) closePop();
  }
})();
