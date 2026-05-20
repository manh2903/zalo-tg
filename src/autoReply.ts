import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { config } from './config.js';

export interface AutoReplyRule {
  id: number;
  keywords?: string[];
  keyword: string;
  reply: string;
  createdAt: number;
}

interface AutoReplyData {
  enabled: boolean;
  nextId: number;
  rules: AutoReplyRule[];
}

export interface AutoReplyMatch {
  rule: AutoReplyRule;
  reply: string;
}

const filePath = path.resolve(config.dataDir, 'auto-replies.json');

function defaultData(): AutoReplyData {
  return { enabled: false, nextId: 1, rules: [] };
}

function load(): AutoReplyData {
  if (!existsSync(filePath)) return defaultData();
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as Partial<AutoReplyData>;
    return {
      enabled: parsed.enabled ?? false,
      nextId: parsed.nextId ?? 1,
      rules: Array.isArray(parsed.rules) ? parsed.rules : [],
    };
  } catch {
    return defaultData();
  }
}

function persist(data: AutoReplyData): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseKeywords(input: string): string[] {
  return input
    .split(',')
    .map(keyword => keyword.trim())
    .filter(Boolean);
}

export function formatRuleKeywords(rule: AutoReplyRule): string {
  const keywords = rule.keywords?.length ? rule.keywords : [rule.keyword];
  return keywords.join(', ');
}

let _data = load();

export const autoReplyStore = {
  isEnabled(): boolean {
    return _data.enabled;
  },

  setEnabled(enabled: boolean): void {
    _data.enabled = enabled;
    persist(_data);
  },

  all(): AutoReplyRule[] {
    return [..._data.rules];
  },

  add(keywordInput: string, reply: string): AutoReplyRule {
    const keywords = parseKeywords(keywordInput);
    const rule: AutoReplyRule = {
      id: _data.nextId++,
      keyword: keywords[0] ?? keywordInput.trim(),
      keywords,
      reply: reply.trim(),
      createdAt: Date.now(),
    };
    _data.rules.push(rule);
    persist(_data);
    return rule;
  },

  remove(id: number): AutoReplyRule | undefined {
    const index = _data.rules.findIndex(rule => rule.id === id);
    if (index === -1) return undefined;
    const [removed] = _data.rules.splice(index, 1);
    persist(_data);
    return removed;
  },

  clear(): number {
    const count = _data.rules.length;
    _data.rules = [];
    persist(_data);
    return count;
  },

  match(message: string): AutoReplyMatch | null {
    if (!_data.enabled) return null;
    const body = normalize(message);
    if (!body) return null;

    for (const rule of _data.rules) {
      const keywords = rule.keywords?.length ? rule.keywords : [rule.keyword];
      for (const rawKeyword of keywords) {
        const keyword = normalize(rawKeyword);
        if (keyword && body.includes(keyword)) {
          return { rule, reply: rule.reply };
        }
      }
    }

    return null;
  },
};
