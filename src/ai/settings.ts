import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { config } from '../config.js';

interface AiSettingsData {
  enabled?: boolean;
  dmEnabled?: boolean;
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
};
