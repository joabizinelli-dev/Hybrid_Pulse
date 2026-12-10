import {
  GenerateContentParameters,
  GenerateContentResponse,
  GoogleGenAI,
  ThinkingLevel,
} from '@google/genai';

const TEXT_MODELS_FALLBACK = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
] as const;

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY não configurada no servidor. Configure a chave em Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRetryableModelError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('overloaded') ||
    lower.includes('internal') ||
    lower.includes('500')
  );
}

export function formatGeminiErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  const lower = raw.toLowerCase();

  if (lower.includes('gemini_api_key')) {
    return raw;
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied')) {
    return 'Chave da API Gemini inválida ou sem permissão. Verifique em Settings > Secrets.';
  }
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand')
  ) {
    return 'Os servidores de IA estão com alta demanda agora. Tente novamente em alguns segundos.';
  }
  if (lower.includes('429') || lower.includes('resource_exhausted')) {
    return 'Limite temporário de requisições da IA atingido. Aguarde alguns segundos e tente de novo.';
  }
  return raw || 'Erro inesperado ao consultar a Inteligência Artificial.';
}

export function normalizeChatContents(messages: ChatTurnInput[]) {
  const recent = messages.slice(-10);
  const firstUserIdx = recent.findIndex((m) => m.role === 'user');
  const sliced = firstUserIdx >= 0 ? recent.slice(firstUserIdx) : recent;

  return sliced.map((m) => ({
    role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
    parts: [{ text: String(m.content || '').slice(0, 2500) }],
  }));
}

export async function generateContentWithFallback(
  params: Omit<GenerateContentParameters, 'model'>
): Promise<GenerateContentResponse> {
  const ai = getGeminiClient();
  let lastError: unknown;

  for (let i = 0; i < TEXT_MODELS_FALLBACK.length; i++) {
    const model = TEXT_MODELS_FALLBACK[i];
    try {
      const config = {
        ...params.config,
        thinkingConfig: params.config?.thinkingConfig ?? {
          thinkingLevel: ThinkingLevel.LOW,
        },
      };
      return await ai.models.generateContent({
        ...params,
        model,
        config,
      });
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err || '');
      const hasNext = i < TEXT_MODELS_FALLBACK.length - 1;
      if (hasNext && isRetryableModelError(msg)) {
        const delayMs = 450 * (i + 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }

  throw lastError ?? new Error('Falha ao consultar a IA.');
}
