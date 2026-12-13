import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const packsDir = path.join(rootDir, 'packs');
fs.mkdirSync(packsDir, { recursive: true });

function wrapPhonetic(raw) {
  if (!raw) return undefined;
  const cleaned = String(raw).trim().replace(/^\/+|\/+$/g, '').trim();
  if (!cleaned) return undefined;
  return `/${cleaned}/`;
}

function cleanText(raw) {
  if (!raw) return undefined;
  const s = String(raw).replace(/\s+/g, ' ').trim();
  return s || undefined;
}

function normalizePos(raw) {
  if (!raw) return undefined;
  const s = String(raw).trim().replace(/\.$/, '');
  return s ? `${s}.` : undefined;
}

async function fetchBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.json();
}

async function loadKajwebZip(fileName, defaultTag) {
  const url = `https://raw.githubusercontent.com/kajweb/dict/master/book/${fileName}`;
  const tmpFile = path.join(os.tmpdir(), `els-${fileName}`);
  try {
    const buf = await fetchBuffer(url);
    fs.writeFileSync(tmpFile, buf);
    const rawText = execFileSync('/usr/bin/unzip', ['-p', tmpFile], {
      maxBuffer: 64 * 1024 * 1024,
      encoding: 'utf8',
    });

    const lines = rawText.split(/\r?\n/).filter((l) => l.trim().startsWith('{'));
    const seen = new Set();
    const words = [];

    for (const line of lines) {
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      const term = cleanText(entry.headWord || entry.content?.word?.wordHead);
      if (!term) continue;
      const key = term.toLowerCase();
      if (seen.has(key)) continue;

      const c = entry.content?.word?.content || {};
      const transList = Array.isArray(c.trans) ? c.trans : [];
      const meaningZh = cleanText(
        transList
          .map((t) => cleanText(t.tranCn))
          .filter(Boolean)
          .slice(0, 2)
          .join('；'),
      );
      if (!meaningZh) continue;

      const meaningEn = cleanText(transList.find((t) => t.tranOther)?.tranOther);
      const pos = normalizePos(transList.find((t) => t.pos)?.pos);
      const sentences = Array.isArray(c.sentence?.sentences) ? c.sentence.sentences : [];
      const bestSentence =
        sentences.find((s) => s.sContent && s.sCn && s.sContent.length <= 130) || sentences[0];

      seen.add(key);
      words.push({
        term,
        ...(wrapPhonetic(c.usphone) ? { phoneticUs: wrapPhonetic(c.usphone) } : {}),
        ...(wrapPhonetic(c.ukphone) ? { phoneticUk: wrapPhonetic(c.ukphone) } : {}),
        ...(pos ? { partOfSpeech: pos } : {}),
        meaningZh,
        ...(meaningEn ? { meaningEn } : {}),
        ...(cleanText(bestSentence?.sContent) ? { exampleEn: cleanText(bestSentence.sContent) } : {}),
        ...(cleanText(bestSentence?.sCn) ? { exampleZh: cleanText(bestSentence.sCn) } : {}),
        tags: [defaultTag],
      });
    }

    return words;
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
}

async function loadQwertyDict(fileName, defaultTag, enrichMap, sentenceOnlyMap) {
  const url = `https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/${fileName}`;
  const rawList = await fetchJson(url);
  const seen = new Set();
  const words = [];

  for (const item of rawList) {
    const term = cleanText(item.name);
    if (!term || term.length > 48) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;

    const transArr = Array.isArray(item.trans) ? item.trans : [];
    const meaningZh = cleanText(transArr.slice(0, 2).join('；'));
    if (!meaningZh) continue;

    const enriched = enrichMap.get(key);
    const fallbackSentence = sentenceOnlyMap.get(key);

    seen.add(key);
    words.push({
      term,
      ...(wrapPhonetic(item.usphone) || enriched?.phoneticUs
        ? { phoneticUs: wrapPhonetic(item.usphone) || enriched?.phoneticUs }
        : {}),
      ...(wrapPhonetic(item.ukphone) || enriched?.phoneticUk
        ? { phoneticUk: wrapPhonetic(item.ukphone) || enriched?.phoneticUk }
        : {}),
      ...(enriched?.partOfSpeech ? { partOfSpeech: enriched.partOfSpeech } : {}),
      meaningZh,
      ...(enriched?.meaningEn ? { meaningEn: enriched.meaningEn } : {}),
      ...(enriched?.exampleEn
        ? { exampleEn: enriched.exampleEn }
        : fallbackSentence
          ? { exampleEn: fallbackSentence }
          : {}),
      ...(enriched?.exampleZh ? { exampleZh: enriched.exampleZh } : {}),
      tags: [defaultTag],
    });
  }

  return words;
}

function writePackFile(packMeta, words) {
  const fileRel = `packs/${packMeta.id}.json`;
  const fileAbs = path.join(rootDir, fileRel);
  const payload = {
    id: packMeta.id,
    version: packMeta.version,
    words,
  };
  const jsonStr = JSON.stringify(payload);
  fs.writeFileSync(fileAbs, jsonStr, 'utf8');

  const withExamples = words.filter((w) => w.exampleEn).length;
  const withPhonetics = words.filter((w) => w.phoneticUs || w.phoneticUk).length;

  return {
    ...packMeta,
    wordCount: words.length,
    exampleCoverage: Math.round((withExamples / Math.max(1, words.length)) * 100),
    hasExamples: withExamples > words.length * 0.2,
    hasPhonetics: withPhonetics > words.length * 0.5,
    file: fileRel,
    sizeBytes: Buffer.byteLength(jsonStr, 'utf8'),
    previewWords: words.slice(0, 6).map((w) => w.term),
  };
}

async function main() {
  console.log('Fetching kajweb/dict open-source vocabulary books...');
  const [cet4, cet6, kaoyan, ielts, toefl, bec] = await Promise.all([
    loadKajwebZip('1521164643060_CET4_3.zip', 'CET-4'),
    loadKajwebZip('1521164633851_CET6_3.zip', 'CET-6'),
    loadKajwebZip('1521164658897_KaoYan_3.zip', '考研'),
    loadKajwebZip('1521164666922_IELTS_3.zip', '雅思'),
    loadKajwebZip('1521164667985_TOEFL_3.zip', '托福'),
    loadKajwebZip('1521164649506_BEC_3.zip', 'BEC商务'),
  ]);

  // Build enrichment lookup map from sentence-complete books
  const enrichMap = new Map();
  for (const list of [ielts, cet4, cet6, bec, toefl, kaoyan]) {
    for (const w of list) {
      const k = w.term.toLowerCase();
      if (!enrichMap.has(k) || (!enrichMap.get(k).exampleEn && w.exampleEn)) {
        enrichMap.set(k, w);
      }
    }
  }

  console.log('Fetching qwerty-learner open-source IT & Daily Essential books...');
  const essentialSentencesRaw = await fetchJson(
    'https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/4000_Essential_English_Words-sentence.json',
  );
  const sentenceOnlyMap = new Map();
  for (const entry of essentialSentencesRaw) {
    const k = cleanText(entry.name)?.toLowerCase();
    const sent = cleanText(Array.isArray(entry.trans) ? entry.trans[0] : '');
    if (k && sent && !sentenceOnlyMap.has(k)) {
      sentenceOnlyMap.set(k, sent);
    }
  }

  const [itWords, oxfordDaily] = await Promise.all([
    loadQwertyDict('itVocabulary.json', '互联网/技术', enrichMap, sentenceOnlyMap),
    loadQwertyDict('Oxford3000.json', '日常高频', enrichMap, sentenceOnlyMap),
  ]);

  const packSpecs = [
    {
      meta: {
        id: 'ielts-core',
        name: '雅思核心词汇（IELTS）',
        description: '覆盖雅思听力与阅读高频核心词，含美英音标、中英释义与双语真实例句。',
        category: 'exam',
        level: 'B2–C1',
        version: '1.0.0',
        tags: ['雅思', '听力核心', '双语例句'],
        source: 'kajweb/dict (open-source)',
      },
      words: ielts,
    },
    {
      meta: {
        id: 'cet4-core',
        name: '大学英语四级核心词（CET-4）',
        description: '四级高频核心词汇精编，带标准美英音标、英英解释及双语例句。',
        category: 'exam',
        level: 'B1–B2',
        version: '1.0.0',
        tags: ['四级', '基础进阶', '双语例句'],
        source: 'kajweb/dict (open-source)',
      },
      words: cet4,
    },
    {
      meta: {
        id: 'cet6-core',
        name: '大学英语六级核心词（CET-6）',
        description: '六级高频核心词与听力常考词，配套双语场景例句与音标。',
        category: 'exam',
        level: 'B2',
        version: '1.0.0',
        tags: ['六级', '高频词', '双语例句'],
        source: 'kajweb/dict (open-source)',
      },
      words: cet6,
    },
    {
      meta: {
        id: 'kaoyan-core',
        name: '考研英语核心词汇',
        description: '考研大纲高频核心词，覆盖真题高频释义与完整双语例句。',
        category: 'exam',
        level: 'B2–C1',
        version: '1.0.0',
        tags: ['考研', '高频词', '双语例句'],
        source: 'kajweb/dict (open-source)',
      },
      words: kaoyan,
    },
    {
      meta: {
        id: 'toefl-core',
        name: '托福核心词汇（TOEFL）',
        description: '托福听力讲座与学术阅读核心词，含英英释义与双语例句。',
        category: 'exam',
        level: 'C1',
        version: '1.0.0',
        tags: ['托福', '学术听力', '双语例句'],
        source: 'kajweb/dict (open-source)',
      },
      words: toefl,
    },
    {
      meta: {
        id: 'bec-workplace',
        name: '商务职场核心词汇（BEC）',
        description: '外企会议、跨国协作、商务邮件与职场沟通高频词汇及商务例句。',
        category: 'workplace',
        level: 'B2–C1',
        version: '1.0.0',
        tags: ['职场', '商务会议', '双语例句'],
        source: 'kajweb/dict (open-source)',
      },
      words: bec,
    },
    {
      meta: {
        id: 'it-tech-english',
        name: '互联网与软件工程高频词',
        description: '程序员、产品与技术团队日常阅读文档、开会、看技术播客必备高频词。',
        category: 'workplace',
        level: 'B1–B2',
        version: '1.0.0',
        tags: ['程序员', '技术英语', '互联网'],
        source: 'qwerty-learner + kajweb enrichment',
      },
      words: itWords,
    },
    {
      meta: {
        id: 'oxford-3000-daily',
        name: '牛津 3000 日常与美剧高频词',
        description: '覆盖日常对话、美剧与播客 85%+ 的最核心 3000 词，已补充场景例句与音标。',
        category: 'daily',
        level: 'A2–B2',
        version: '1.0.0',
        tags: ['日常口语', '美剧基础', '牛津3000'],
        source: 'qwerty-learner + Essential 4000 / kajweb enrichment',
      },
      words: oxfordDaily,
    },
  ];

  const catalogPacks = packSpecs.map(({ meta, words }) => {
    const entry = writePackFile(meta, words);
    console.log(
      `  ✓ ${entry.id.padEnd(20)} ${String(entry.wordCount).padStart(5)} words | ${(entry.sizeBytes / 1024).toFixed(0).padStart(4)} KB | examples ${entry.exampleCoverage}%`,
    );
    return entry;
  });

  const catalog = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    repo: 'yldance/els-wordbooks',
    categories: [
      { id: 'exam', label: '考试进阶' },
      { id: 'workplace', label: '职场与技术' },
      { id: 'daily', label: '日常与口语' },
    ],
    packs: catalogPacks,
  };

  fs.writeFileSync(path.join(rootDir, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n', 'utf8');
  console.log(`\nGenerated catalog.json with ${catalogPacks.length} packs!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
