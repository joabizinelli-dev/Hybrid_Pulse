import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

interface VercelIncomingMessage extends IncomingMessage {
  body?: unknown;
}

interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

interface UserContextInput {
  name?: string;
  trainerName?: string;
  trainerSpecialty?: string;
  plan?: string;
  goal?: string;
  level?: string;
  restrictions?: string;
  streakDays?: number;
  recentLoads?: Array<{
    exercise: string;
    weightKg: number;
    reps: number;
    date: string;
  }>;
  recentRuns?: Array<{
    type: string;
    distanceKm: number;
    durationMin: number;
    pace: string;
    date: string;
  }>;
  prescribedWorkouts?: string[];
  nutritionTargets?: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  };
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

async function readJsonBody(req: VercelIncomingMessage): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

export default async function handler(req: VercelIncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido.' });
    return;
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      sendJson(res, 500, { error: 'GEMINI_API_KEY não configurada nas variáveis de ambiente da Vercel.' });
      return;
    }

    const body = await readJsonBody(req);
    const messages = body.messages as ChatMessageInput[] | undefined;
    const userContext = body.userContext as UserContextInput | undefined;

    if (!Array.isArray(messages) || messages.length === 0) {
      sendJson(res, 400, { error: 'Envie pelo menos uma mensagem para o Copiloto IA.' });
      return;
    }

    const lastMessage = messages[messages.length - 1];
    if (!lastMessage?.content || typeof lastMessage.content !== 'string') {
      sendJson(res, 400, { error: 'Mensagem inválida.' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const recentLoadsSummary =
      userContext?.recentLoads && userContext.recentLoads.length > 0
        ? userContext.recentLoads
            .slice(0, 8)
            .map((l) => `${l.exercise}: ${l.weightKg}kg x ${l.reps} reps (${l.date})`)
            .join('; ')
        : 'Nenhum registro recente para este aluno';

    const recentRunsSummary =
      userContext?.recentRuns && userContext.recentRuns.length > 0
        ? userContext.recentRuns
            .slice(0, 6)
            .map((r) => `${r.type}: ${r.distanceKm}km em ${r.durationMin}min (pace ${r.pace}/km em ${r.date})`)
            .join('; ')
        : 'Nenhuma corrida registrada para este aluno';

    const prescribedSummary =
      userContext?.prescribedWorkouts && userContext.prescribedWorkouts.length > 0
        ? userContext.prescribedWorkouts.join(' | ')
        : 'Nenhuma ficha ativa vinculada ainda';

    const nutritionSummary = userContext?.nutritionTargets
      ? `${userContext.nutritionTargets.calories} kcal/dia (P: ${userContext.nutritionTargets.protein}g, C: ${userContext.nutritionTargets.carbs}g, G: ${userContext.nutritionTargets.fat}g)`
      : 'Não calculada';

    const systemInstruction = `Você é o Copiloto Técnico de IA para Personal Trainers na plataforma Hybrid Pulse (iOS, Android e Desktop).
Seu interlocutor é um Personal Trainer / Profissional de Educação Física gerenciando alunos de força, hipertrofia, condicionamento híbrido e corrida.
Responda sempre em português do Brasil, de forma técnica, objetiva, acionável e pronta para prescrição ou envio ao aluno.
Diretrizes:
- Estruture a resposta de forma clara (séries, repetições, RPE/RIR, pausas, progressão de carga, zonas de pace ou adaptações biomecânicas).
- Considere o contexto do Personal Trainer e do Aluno ativo selecionado:
  • Personal Trainer: ${userContext?.trainerName || 'Treinador'} (${userContext?.trainerSpecialty || 'Treinamento Híbrido'})
  • Aluno em foco: ${userContext?.name || 'Aluno'} (Nível: ${userContext?.level || 'Intermediário'})
  • Objetivo do aluno: ${userContext?.goal || 'Performance Híbrida'}
  • Restrições / Observações clínicas: ${userContext?.restrictions || 'Sem restrições registradas'}
  • Sequência do aluno: ${userContext?.streakDays ?? 0} dias
  • Fichas prescritas atuais: ${prescribedSummary}
  • Cargas recentes do aluno: ${recentLoadsSummary}
  • Corridas recentes do aluno: ${recentRunsSummary}
  • Referência nutricional estimada: ${nutritionSummary}
- Quando houver dor ou restrição articular, sugira substituições seguras de movimento mantendo o estímulo desejado e recomende avaliação clínica quando necessário.
- Mantenha tom profissional de colega técnico (fisiologia, biomecânica e periodização aplicada).`;

    const historyContents = messages.slice(-10).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content.slice(0, 2000) }],
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: historyContents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const reply = response.text?.trim();
    if (!reply) {
      sendJson(res, 502, { error: 'O Copiloto IA não retornou uma resposta.' });
      return;
    }

    sendJson(res, 200, { reply });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erro interno ao consultar o Copiloto IA.';
    console.error('Vercel Coach API Error:', message);
    sendJson(res, 500, { error: message });
  }
}
