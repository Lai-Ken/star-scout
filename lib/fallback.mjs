// fallback.mjs — 翻译失败时的保守中文降级（纯函数，无 key、无网络）
// 只根据项目自带的英文 description / README 摘要与元数据生成四块内容，不编造。
// 导出 generateFallback(project) → { purpose, strengths, pitfalls, install, terms }

const CJK = /[\u4e00-\u9fff]/;

// 按项目说明里的关键词归类，用一句保守中文说清大致用途
const PURPOSE_RULES = [
  { re: /music|audio|song|sound|speech/i, text: '在本地生成或处理音乐音频' },
  { re: /3d|render|mesh|blender|geometry/i, text: '做三维建模或渲染相关的工作' },
  { re: /game|xbox|playstation|emulat|console/i, text: '在电脑上运行或体验游戏相关功能' },
  { re: /roadmap|guide|learn|course|book|tutorial|education|curriculum/i, text: '整理学习资料，帮你按路线入门' },
  { re: /database|storage|backup|self.?host|deploy|server/i, text: '帮你自建服务或管理数据' },
  { re: /secur|encrypt|privacy|vault|password/i, text: '提供安全或隐私保护相关的工具' },
  { re: /cli|command.?line|terminal|shell/i, text: '提供命令行工具，帮你自动化操作' },
  { re: /api|sdk|library|framework|toolkit|plugin/i, text: '提供可复用的接口或开发工具' },
  { re: /ai|llm|model|agent|prompt|neural|transformer/i, text: '提供人工智能相关的工具或模型' },
];

function makePurpose(project) {
  const text = `${project.description || ''} ${project.readme_excerpt || ''}`;
  for (const rule of PURPOSE_RULES) {
    if (rule.re.test(text)) return rule.text;
  }
  return '提供一个可自行安装使用的开源工具';
}

function makeStrengths(project) {
  const text = `${project.description || ''} ${project.readme_excerpt || ''}`;
  const out = [];
  const stars = Number(project.stars) || 0;
  if (stars >= 1000) out.push(`在 GitHub 已获得 ${stars} 颗星，受到不少关注`);
  if (/open.?source|free software|mit license|apache|gpl/i.test(text)) {
    out.push('项目开源免费，可以自行查看和修改代码');
  }
  const lang = project.language && project.language !== 'none' ? project.language : '';
  if (lang) out.push(`使用 ${lang} 编写，源码公开可查`);
  if (!out.length) out.push('源码公开，可以自行查看和修改');
  return out.slice(0, 3);
}

function makePitfalls(project) {
  const text = `${project.description || ''} ${project.readme_excerpt || ''}`;
  const out = [];
  if (/experimental|early|alpha|beta|wip|work in progress|unstable|not production/i.test(text)) {
    out.push('项目仍在早期，功能和稳定性可能还不完善');
  }
  if (/[A-Za-z]{4,}/.test(project.description || '')) {
    out.push('项目说明以英文为主，中文用户需要借助翻译阅读');
  }
  if (!out.length) out.push('需要按项目说明自行安装配置，遇到问题要自己排查');
  return out.slice(0, 3);
}

export function generateFallback(project) {
  const p = project || {};
  return {
    purpose: makePurpose(p),
    strengths: makeStrengths(p),
    pitfalls: makePitfalls(p),
    install: [
      { text: '打开项目主页', explanation: '在 GitHub 查看项目说明' },
      { text: '按 README 说明安装', explanation: '照着文档准备运行环境' },
    ],
    terms: [],
  };
}

// 判断一条译文是否有效（非空、中文、不是旧占位文案）
export function isValidTranslation(translation) {
  return !!(
    translation &&
    typeof translation.purpose === 'string' &&
    CJK.test(translation.purpose) &&
    !/翻译暂未成功|稍后点刷新重试/.test(translation.purpose)
  );
}