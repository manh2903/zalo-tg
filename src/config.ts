import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val) throw new Error(`Missing required environment variable: ${key}`);
  return val;
}

function resolvePath(envVal: string | undefined, defaultRelative: string): string {
  const raw = envVal ?? defaultRelative;
  // Already absolute → use as-is, otherwise resolve from project root
  return path.isAbsolute(raw) ? raw : path.resolve(PROJECT_ROOT, raw);
}

function envFlag(key: string, defaultValue = false): boolean {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === '') return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

function envNumber(key: string, defaultValue: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === '') return defaultValue;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : defaultValue;
}

export const config = {
  telegram: {
    token: requireEnv('TG_TOKEN'),
    groupId: Number(requireEnv('TG_GROUP_ID')),
    /** URL của local Bot API server, ví dụ: http://localhost:8081.
     *  Chỉ dùng khi LOCAL_BOT_API=1 và TG_LOCAL_SERVER được set.
     *  Nếu không → dùng official api.telegram.org. */
    localServer: envFlag('LOCAL_BOT_API')
      ? (process.env.TG_LOCAL_SERVER?.replace(/\/$/, '') || null)
      : null,
  },
  zalo: {
    credentialsPath: resolvePath(process.env.ZALO_CREDENTIALS_PATH, 'credentials.json'),
    skipMutedGroups: envFlag('ZALO_SKIP_MUTED_GROUPS'),
  },
  ai: {
    enabled: envFlag('AI_ENABLED'),
    apiKey: process.env.AI_API_KEY ?? '',
    baseUrl: (process.env.AI_BASE_URL ?? 'https://api.deepseek.com').replace(/\/$/, ''),
    model: process.env.AI_MODEL ?? 'deepseek-chat',
    systemPrompt: process.env.AI_SYSTEM_PROMPT
      ?? 'Ban la tro ly cham soc khach hang. Tra loi ngan gon, lich su, dung ngon ngu cua khach.',
    maxTokens: envNumber('AI_MAX_TOKENS', 300),
    timeoutMs: envNumber('AI_TIMEOUT_MS', 15_000),
    // ── Anthropic Claude support ────────────────────────────────────────────
    // Set ANTHROPIC_API_KEY to use Claude. When set, Anthropic API takes priority
    // over the OpenAI-compatible API (AI_API_KEY / AI_BASE_URL).
    anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? '',
    anthropicBaseUrl: (process.env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com').replace(/\/$/, ''),
    anthropicModel: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-4-20250514',
  },
  webhook: {
    enabled: envFlag('WEBHOOK_ENABLED', envFlag('GRAFANA_WEBHOOK_ENABLED')),
    port: envNumber('WEBHOOK_PORT', envNumber('GRAFANA_WEBHOOK_PORT', 3099)),
    secret: process.env.WEBHOOK_SECRET ?? process.env.GRAFANA_WEBHOOK_SECRET ?? '',
    defaultTopicId: envNumber('WEBHOOK_TOPIC_ID', envNumber('GRAFANA_ALERT_TOPIC_ID', 0)),
  },
  dataDir: resolvePath(process.env.DATA_DIR, 'data'),
} as const;
