// lib/scoring.mjs — 星探 v0.6 热度与难度（纯函数，零 npm）
// scoreDifficulty 只看 description / readme_excerpt 的文本信号，按最高档返回 1-5，不看 stars。
// language 保留在入参里做上下文，但不单独升级难度：C++ 应用也可能直接发 APK（如 tiann/iDroid），
// 是否要编译、装依赖、配硬件，以说明和 README 的实际文字为准。
// EbookFoundation/free-programming-books 强制 1。
// 纯信息关键词（roadmap/list/awesome/public api/free books）只在没有任何 2-5 档信号时生效，
// 因为 2-5 档先检查，命中即返回。

/**
 * 计算热度（1-5），仅看 stars，不看 README、语言等。
 * 阈值：<100→1，<1,000→2，<5,000→3，<20,000→4，≥20,000→5
 */
export function heatOf(stars) {
  const n = Number(stars) || 0;
  if (n < 100) return 1;
  if (n < 1000) return 2;
  if (n < 5000) return 3;
  if (n < 20000) return 4;
  return 5;
}

// 按最高档往下查；每条都是独立信号，命中即返回该档。
const TIER5 = [
  /\bdrivers?\b/,
  /\bkernels?\b/,
  /\bcuda\b/,
  /\bnvidia\s+gpus?\b/,
  /\brtx\b/,
  /zero\s+unsafe/,
  /systems\s+programming\s+language/,
];

const TIER4 = [
  /\bgpus?\b/,
  /\bvram\b/,
  /\bpytorch\b/,
  /\btensorflow\b/,
  /foundation\s+model/,
  /\bpretrain(?:ed|ing)\b/,
  /\bweights?\b/,
  /\binference\b/,
  /\bneural\b/,
  /\bfmri\b/,
  /\beeg\b/,
  /reverse[-\s]?engineer/,
  /native\s+binar(?:y|ies)/,
  /binary\s+level/,
  /\bcompil(?:e|es|ed|ing)\b/,
  /c\+\+/,
  /\bcargo\b/,
  /build\s+from\s+source/,
  /rust\s+toolchain/,
];

const TIER3 = [
  /\bdocker\b/,
  /self[-\s]?host/,
  /\bservers?\b/,
  /command[-\s]?line/,
  /\bcli\b/,
  /\bpip\b/,
  /\bnpm\b/,
  /\bconda\b/,
  /requirements/,
  /dependencies/,
  /compatibility\s+layer/,
  /install(?:s|ed|ing)?\s+dependenc/,
];

const TIER2 = [
  /download/,
  /\binstaller\b/,
  /install\s+package/,
  /\bgui\b/,
  /graphical/,
  /\bsetup\b/,
  /download\s*&/,
  /\binstall(?:s|ed|ing|ation)?\b/,
];

/**
 * 判断项目上手难度（1-5），按最高档返回：
 *   5 = 驱动/内核/CUDA/NVIDIA GPU/RTX/zero unsafe/systems programming language
 *   4 = GPU/VRAM/PyTorch/TensorFlow/foundation model/pretrained/weights/inference/neural/
 *       fMRI/EEG/reverse engineer/native binaries/binary level/compile/C++/cargo/build from source/rust toolchain
 *   3 = Docker/self-host/server/command line/CLI/pip/npm/conda/requirements/dependencies/
 *       compatibility layer/install dependencies
 *   2 = download/installer/install package/GUI/graphical/setup/install
 *   1 = 以上都没有；纯信息型（roadmap/list/awesome/public api/free books）
 *   EbookFoundation 强制 1。
 */
export function scoreDifficulty({ description = '', readme_excerpt = '', language = '' } = {}) {
  const raw = `${description || ''} ${readme_excerpt || ''}`
    .toLowerCase()
    .replace(/`/g, ' ');

  // Ebook 强制 1：纯书单，不因任何安装/下载字样升级。
  if (/ebookfoundation|free[-\s]?programming[-\s]?books/.test(raw)) return 1;

  if (TIER5.some((re) => re.test(raw))) return 5;
  if (TIER4.some((re) => re.test(raw))) return 4;
  if (TIER3.some((re) => re.test(raw))) return 3;
  if (TIER2.some((re) => re.test(raw))) return 2;

  // 纯信息型与默认都归 1；上面的 2-5 档已先检查，info 关键词不会压过安装/硬件/编译信号。
  return 1;
}

// 为已有 raw-projects 项目逐项打分（在下游调用）
export function scoreItem(item) {
  const heat = heatOf(item.stars || 0);
  const difficulty = scoreDifficulty({
    description: item.description,
    readme_excerpt: item.readme_excerpt,
    language: item.language,
  });
  return { ...item, heat, difficulty };
}

// v0.7 人工难度表：与 handoff/评分标准-v0.6.md 第 4 节 29 项逐项一致。
// 人工判定优先于关键词算法；未收录的项目才回退 scoreDifficulty()。
export const MANUAL_DIFFICULTY = {
  'tiann/iDroid': 2,
  '51bodila/all-uncensored-ai': 4,
  '51bodila/quant-trading-math': 4,
  'Misakago/langcore-live2d-studio': 1,
  'RitOnchain/awesome-free-ai-apis': 1,
  'ACE-Music/ACE-Music-V1-Flash': 4,
  'anomalyco/blood': 5,
  'anomalyco/tear': 3,
  'petergpt/cpp-3d-styles': 4,
  'facebookresearch/universal-brain': 5,
  'wrong-nebula/sculta': 4,
  'larpcity/larp': 3,
  'erkamyaman/rust-anything': 4,
  'microsoft/FreeHand': 3,
  'skuza-oss/vodka': 3,
  '4lwayz/portwatch-vi': 1,
  'rokartur/rscode': 2,
  'nvdriver/nvdriver': 5,
  'alesha-pro/llm.asm': 5,
  'public-apis/public-apis': 1,
  'morluto/rea': 5,
  'freeCodeCamp/freeCodeCamp': 1,
  'EbookFoundation/free-programming-books': 1,
  'openclaw/openclaw': 4,
  'nilbuild/developer-roadmap': 1,
  'mattpocock/skills': 3,
  'awesome-selfhosted/awesome-selfhosted': 3,
  'vinta/awesome-python': 1,
  'obra/superpowers': 2,
  // v0.7 新项目（探手 handoff/v0.7-新项目评分.json，仅 6 项新项目，不改 29 项旧值）
  'walidboulanouar/freefall': 3,
  'lostfnm/hotd0g': 4,
  '51bodila/awesome-chatgpt-trading': 4,
  'huami1314/Facet': 2,
  'gary23w/f-ck_data_brokers': 3,
  'HKUDS/Game-Anything': 3,
};

/**
 * 取项目难度：先按 full_name 精确查人工表，未收录再走关键词算法。
 * @param {{full_name?:string, description?:string, readme_excerpt?:string, language?:string}} item
 * @returns {number} 1-5
 */
export function resolveDifficulty(item = {}) {
  const name = String(item.full_name || item.name || '').trim();
  if (Object.prototype.hasOwnProperty.call(MANUAL_DIFFICULTY, name)) {
    return MANUAL_DIFFICULTY[name];
  }
  return scoreDifficulty(item);
}

// v0.6 锚点测试常量（用于自测文档输出验证）
// 预期结果：Ebook 1、blood 5、nvdriver 5、iDroid 2、portwatch 1、ACE-Music 4
export const v06Anchors = {
  EbookFoundation: { heat: 5, difficulty: 1 },
  anomalyco_blood: { heat: 3, difficulty: 5 },
  nvdriver: { heat: 4, difficulty: 5 },
  tiann_iDroid: { heat: 4, difficulty: 2 },
  portwatch_vi: { heat: 4, difficulty: 1 },
  ACE_Music: { heat: 3, difficulty: 4 },
};
