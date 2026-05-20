import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { config } from '../config.js';

export type AiProvider = 'claude' | 'deepseek';

interface AiSettingsData {
  enabled?: boolean;
  dmEnabled?: boolean;
  provider?: AiProvider;
}

const filePath = path.resolve(config.dataDir, 'ai-settings.json');

function load(): AiSettingsData {
  if (!existsSync(filePath)) return {};
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as AiSettingsData;
  } catch {
    return {};
  }
}

function persist(data: AiSettingsData): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

let _data = load();

/** Infer default provider from which API key is configured in env */
function defaultProvider(): AiProvider {
  if (config.ai.anthropicApiKey.trim().length > 0) return 'claude';
  return 'deepseek';
}

export const aiSettings = {
  isEnabled(): boolean {
    return _data.enabled ?? config.ai.enabled;
  },

  setEnabled(enabled: boolean): void {
    _data = { ..._data, enabled };
    persist(_data);
  },

  isDmEnabled(): boolean {
    return _data.dmEnabled ?? false;
  },

  setDmEnabled(enabled: boolean): void {
    _data = { ..._data, dmEnabled: enabled };
    persist(_data);
  },

  /** Get the currently selected AI provider */
  getProvider(): AiProvider {
    return _data.provider ?? defaultProvider();
  },

  /** Switch AI provider: 'claude' | 'deepseek' */
  setProvider(provider: AiProvider): void {
    _data = { ..._data, provider };
    persist(_data);
  },
};
