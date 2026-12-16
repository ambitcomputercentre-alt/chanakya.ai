// Builds an exam question bank from a student's module-tagged notes.
// This is the zero-API-key path. When a Gemini/OpenAI key is configured the LLM receives
// the same raw module material (see tools.js -> generate_question_bank) and writes a richer bank.

const ALGO_HINT = /\b(algorithm|complexity|O\(|sort|search|traversal|dijkstra|bellman|knapsack|dynamic programming|greedy|graph|tree|heap|hash|recursion|backtracking|scheduling|banker)/i;
const COMPARE_HINT = /\b(vs\.?|versus|difference|differ|compared to|whereas|unlike)\b/i;

export function parseModuleRange(raw, available = []) {
  const text = String(raw || '').toLowerCase();
  const range = text.match(/(\d+)\s*(?:-|–|to|through)\s*(\d+)/);
  if (range) {
    const [a, b] = [Number(range[1]), Number(range[2])].sort((x, y) => x - y);
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }
  const list = [...text.matchAll(/(?:module|unit)s?\s*([\d,\s&and]+)/g)]
    .flatMap((m) => m[1].match(/\d+/g) || [])
    .map(Number);
  if (list.length) return [...new Set(list)].sort((x, y) => x - y);
  if (/\ball\b|every|entire|whole/.test(text)) return available;
  return available;
}

export function detectModule(note) {
  if (note.module) return Number(note.module);
  const hay = `${note.title || ''} ${note.tags || ''}`;
  const m = hay.match(/\b(?:module|unit|mod)\s*[-:]?\s*(\d+)/i);
  return m ? Number(m[1]) : null;
}

/** Split one pasted message like "Module 1: ... Module 2: ..." into [{module, content}] */
export function splitModules(text) {
  const re = /(?:^|\n|\s)(?:module|unit)\s*(\d+)\s*[:\-–.]?\s*/gi;
  const hits = [...text.matchAll(re)];
  if (!hits.length) return [];
  return hits
    .map((h, i) => {
      const start = h.index + h[0].length;
      const end = i + 1 < hits.length ? hits[i + 1].index : text.length;
      return { module: Number(h[1]), content: text.slice(start, end).trim() };
    })
    .filter((p) => p.content.length > 0);
}

function clean(t) {
  return t.replace(/\s+/g, ' ').replace(/^[\-•*\d.)\s]+/, '').trim();
}

function extractTopics(content) {
  const parts = content
    .split(/\n|(?<=[.;!?])\s+/)
    .map(clean)
    .filter((p) => p.length > 8);

  const topics = [];
  const seen = new Set();
  const add = (term, sentence) => {
    const key = term.toLowerCase().replace(/(es|s)$/, '');
    if (term.length < 3 || term.length > 60 || seen.has(key)) return;
    if (/^(module|unit|chapter|topic|notes?)\b/i.test(term) || /^[A-Z]{2,4}\s?\d{3}\b/.test(term)) return;
    seen.add(key);
    topics.push({ term, sentence });
  };

  for (const sentence of parts) {
    const colon = sentence.match(/^([^:]{3,50}):\s*(.+)$/);
    if (colon && colon[1].split(' ').length <= 7) {
      add(colon[1].trim(), sentence);
      continue;
    }
    const def = sentence.match(/^([A-Z][\w\-&'/ ]{2,45}?)\s+(?:is|are|uses|use|checks|ensures|requires|means|refers to|works)\b/);
    if (def) {
      add(def[1].trim(), sentence);
      continue;
    }
    const caps = sentence.match(/\b([A-Z][A-Za-z\-']+(?:\s+[A-Z][A-Za-z\-']+){0,3})\b/g) || [];
    const pick = caps.find((c) => c.length > 4 && !/^(The|This|That|These|Each|When|Use|Also|Note)$/.test(c));
    if (pick) add(pick, sentence);
  }
  return topics;
}

function questionsForModule(moduleNo, content) {
  const topics = extractTopics(content);
  const algoish = ALGO_HINT.test(content);
  const twoMark = [];
  const fiveMark = [];
  const tenMark = [];

  topics.slice(0, 4).forEach((t) => twoMark.push(`Define ${t.term}.`));
  if (topics.length > 4) twoMark.push(`State any two key properties of ${topics[4].term}.`);

  topics.slice(0, 4).forEach((t, i) => {
    fiveMark.push(i % 2 === 0
      ? `Explain ${t.term} with a suitable example.`
      : `Describe how ${t.term} works and mention where it is used.`);
  });

  const compareSentence = content.split(/\n|(?<=[.;])\s+/).find((s) => COMPARE_HINT.test(s));
  if (compareSentence && topics.length >= 2) {
    fiveMark.push(`Differentiate between ${topics[0].term} and ${topics[1].term}.`);
  } else if (topics.length >= 2) {
    fiveMark.push(`Compare ${topics[0].term} with ${topics[1].term}.`);
  }

  const algoTopic = topics.find((t) => ALGO_HINT.test(t.sentence));
  if (algoish && algoTopic) {
    tenMark.push(`Write the algorithm for ${algoTopic.term}, trace it on an example, and analyse its time and space complexity.`);
  } else if (topics.length) {
    tenMark.push(`Discuss ${topics[0].term} in detail with diagrams and examples.`);
  }
  if (topics.length >= 3) {
    tenMark.push(`Explain ${topics[1].term} and ${topics[2].term}, and discuss how they relate to each other.`);
  } else if (topics.length === 2) {
    tenMark.push(`Explain ${topics[0].term} and ${topics[1].term}, and discuss how they relate to each other.`);
  }

  return { module: moduleNo, topics: topics.map((t) => t.term), twoMark, fiveMark, tenMark, words: content.split(/\s+/).length };
}

/**
 * @param {object} course   course row
 * @param {Array}  notes    note rows for that course
 * @param {number[]} wanted modules requested (empty = all available)
 */
export function buildQuestionBank(course, notes, wanted = []) {
  const buckets = new Map();
  for (const n of notes) {
    const mod = detectModule(n) ?? 0; // 0 = un-numbered material
    const titleIsLabel = /\b(module|unit|mod)\s*[-:]?\s*\d+/i.test(n.title || '');
    buckets.set(mod, `${buckets.get(mod) || ''}\n${titleIsLabel ? '' : `${n.title}. `}${n.content}`.trim());
  }

  const available = [...buckets.keys()].filter((m) => m > 0).sort((a, b) => a - b);
  const requested = wanted.length ? wanted : available.length ? available : [0];

  const modules = [];
  const missingModules = [];
  for (const m of requested) {
    const content = buckets.get(m) || (m > 0 && !available.length ? buckets.get(0) : '');
    if (!content) {
      if (m > 0) missingModules.push(m);
      continue;
    }
    modules.push({ ...questionsForModule(m, content), raw: content.slice(0, 6000) });
  }

  const totalWords = modules.reduce((s, m) => s + m.words, 0) || 1;
  modules.forEach((m) => {
    m.weight = Math.round((m.words / totalWords) * 100);
  });

  return { course: `${course.code} ${course.name}`, modules, missingModules };
}

export function formatQuestionBank(bank, { whatsapp = true } = {}) {
  const b = (t) => (whatsapp ? `*${t}*` : `**${t}**`);
  const lines = [`📘 ${b(`Question Bank — ${bank.course}`)}`, `Covers ${bank.modules.length} module(s) from your uploaded study material.`, ''];

  for (const m of bank.modules) {
    lines.push(b(`Module ${m.module || '—'}`) + ` _(~${m.weight}% of your material)_`);
    if (m.topics.length) lines.push(`Key topics: ${m.topics.slice(0, 6).join(', ')}`);
    if (m.twoMark.length) lines.push('2 marks:', ...m.twoMark.map((q, i) => `  ${i + 1}. ${q}`));
    if (m.fiveMark.length) lines.push('5 marks:', ...m.fiveMark.map((q, i) => `  ${i + 1}. ${q}`));
    if (m.tenMark.length) lines.push('10 marks:', ...m.tenMark.map((q, i) => `  ${i + 1}. ${q}`));
    lines.push('');
  }

  if (bank.missingModules.length) {
    lines.push(`⚠️ No material found for module(s) ${bank.missingModules.join(', ')} — send those notes and I'll extend the bank.`);
  }
  const heavy = [...bank.modules].sort((a, b) => b.weight - a.weight)[0];
  if (heavy && bank.modules.length > 1) {
    lines.push(`🎯 Module ${heavy.module} has the most material in your notes — prioritise revising it.`);
  }
  return lines.join('\n').trim();
}
