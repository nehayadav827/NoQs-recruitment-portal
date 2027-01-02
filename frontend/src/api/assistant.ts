import { api, USE_GAS } from './client';
import { call } from './gasClient';

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantResponse {
  reply: string;
  role: string;
  source: 'GEMINI' | 'FALLBACK' | 'GUARDRAIL';
  guarded: boolean;
  suggestions: string[];
}

export function askAssistant(
  message: string,
  history: AssistantMessage[],
  token: string,
): Promise<AssistantResponse> {
  if (USE_GAS) {
    return call<AssistantResponse>('assistant.chat', { message, history });
  }
  return api<AssistantResponse>(
    '/assistant/chat',
    {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    },
    token,
  );
}

export function getAssistantSuggestions(token: string): Promise<string[]> {
  if (USE_GAS) {
    return call<string[]>('assistant.suggestions').catch(() => []);
  }
  return api<string[]>('/assistant/suggestions', {}, token);
}
