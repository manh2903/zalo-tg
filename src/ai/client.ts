import axios from 'axios';
import { config } from '../config.js';
import { aiSettings } from './settings.js';

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

export interface AiReplyInput {
  message: string;
  senderName: string;
  conversationName: string;
  isGroup: boolean;
}

export function isAiConfigured(): boolean {
  return aiSettings.isEnabled() && config.ai.apiKey.trim().length > 0;
}

export async function generateAiReply(input: AiReplyInput): Promise<string | null> {
  if (!isAiConfigured()) return null;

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
