import axios from 'axios';
import { config } from '../config.js';
import { aiSettings } from './settings.js';

// ── OpenAI-compatible response ───────────────────────────────────────────────
interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

// ── Anthropic Messages API response ──────────────────────────────────────────
interface AnthropicResponse {
  content?: Array<{
    type: string;
    text?: string;
  }>;
  error?: {
    type: string;
    message: string;
  };
}

export interface AiReplyInput {
  message: string;
  senderName: string;
  conversationName: string;
  isGroup: boolean;
}

export function isAiConfigured(): boolean {
  if (!aiSettings.isEnabled()) return false;
  const provider = aiSettings.getProvider();
  if (provider === 'claude') return config.ai.anthropicApiKey.trim().length > 0;
  // deepseek / openai-compatible
  return config.ai.apiKey.trim().length > 0;
}

/** Use Anthropic Messages API (claude-* models) — mirrors the reference implementation */
async function generateAnthropicReply(input: AiReplyInput): Promise<string | null> {
  const userPrompt = [
    `Nguoi gui: ${input.senderName}`,
    `Ngu canh: ${input.isGroup ? 'Nhom Zalo' : 'Tin nhan rieng'} - ${input.conversationName}`,
    '',
    input.message,
  ].join('\n');

  const baseUrl = config.ai.anthropicBaseUrl.replace(/\/$/, '');

  const response = await fetch(`${baseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.ai.anthropicApiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: config.ai.anthropicModel,
      max_tokens: config.ai.maxTokens,
      system: config.ai.systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    }),
    signal: AbortSignal.timeout(config.ai.timeoutMs),
  });

  const data = await response.json() as AnthropicResponse;

  if (!response.ok) {
    throw new Error(`Anthropic API error ${response.status}: ${data.error?.message ?? JSON.stringify(data)}`);
  }

  const content = data.content?.find(c => c.type === 'text')?.text?.trim();
  return content || null;
}

/** Use OpenAI-compatible API (deepseek, openai, etc.) */
async function generateDeepseekReply(input: AiReplyInput): Promise<string | null> {
  const userPrompt = [
    `Nguoi gui: ${input.senderName}`,
    `Ngu canh: ${input.isGroup ? 'Nhom Zalo' : 'Tin nhan rieng'} - ${input.conversationName}`,
    '',
    input.message,
  ].join('\n');

  const resp = await axios.post<ChatCompletionResponse>(
    `${config.ai.baseUrl}/chat/completions`,
    {
      model: config.ai.model,
      messages: [
        { role: 'system', content: config.ai.systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: config.ai.maxTokens,
      temperature: 0.4,
    },
    {
      timeout: config.ai.timeoutMs,
      headers: {
        Authorization: `Bearer ${config.ai.apiKey}`,
        'Content-Type': 'application/json',
      },
    },
  );

  const content = resp.data.choices?.[0]?.message?.content?.trim();
  return content || null;
}

export async function generateAiReply(input: AiReplyInput): Promise<string | null> {
  if (!isAiConfigured()) return null;

  const provider = aiSettings.getProvider();
  if (provider === 'claude') {
    return generateAnthropicReply(input);
  }
  return generateDeepseekReply(input);
}
