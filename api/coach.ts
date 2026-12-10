import type { IncomingMessage, ServerResponse } from 'node:http';
import { ThinkingLevel } from '@google/genai';
import {
  ChatTurnInput,
  formatGeminiErrorMessage,
  generateContentWithFallback,
  normalizeChatContents,
} from '../lib/gemini.ts';
import {
  applyApiSecurityHeaders,
  assertSafeApiOrigin,
  checkRateLimit,
  mapSecurityErrorResponse,
  readBoundedJsonBody,
  sanitizePlainText,
  verifyOptionalFirebaseBearerToken,
} from '../lib/security.ts';

interface VercelIncomingMessage extends IncomingMessage {
  body?: unknown;
}

interface UserContextInput {
  isTrainerMode?: boolean;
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

export default async function handler(req: VercelIncomingMessage, res: ServerResponse) {
  applyApiSecurityHeaders(res);

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido.' });
    return;
  }

  try {
    assertSafeApiOrigin(req);
    checkRateLimit(req, 'ai-coach', 25, 60_000);
    await verifyOptionalFirebaseBearerToken(req.headers.authorization);

    const body = await readBoundedJsonBody(req, 65_536);
    const messages = body.messages as ChatTurnInput[] | undefined;
    const userContext = body.userContext as UserContextInput | undefined;

    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30) {
      sendJson(res, 400, { error: 'Envie entre 1 e 30 mensagens para a IA.' });
      return;
    }

    const sanitizedMessages: ChatTurnInput[] = messages
      .filter(
        (m) =>
          m &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string'
      )
      .map((m) => ({
        role: m.role,
        content: sanitizePlainText(m.content, 2000),
      }))
      .filter((m) => m.content.length > 0);

    if (
      sanitizedMessages.length === 0 ||
      sanitizedMessages[sanitizedMessages.length - 1].role !== 'user'
    ) {
      sendJson(res, 400, { error: 'Envie uma pergunta válida do usuário para a IA.' });
      return;
    }

    const recentLoadsSummary =
      userContext?.recentLoads && Array.isArray(userContext.recentLoads) && userContext.recentLoads.length > 0
        ? userContext.recentLoads
            .slice(0, 8)
            .map(
              (l) =>
                `${sanitizePlainText(l.exercise, 80, 'Exercício')}: ${Number(l.weightKg) || 0}kg x ${Number(l.reps) || 0} reps (${sanitizePlainText(l.date, 20, '')})`
            )
            .join('; ')
        : 'Nenhum registro recente';

    const recentRunsSummary =
      userContext?.recentRuns && Array.isArray(userContext.recentRuns) && userContext.recentRuns.length > 0
        ? userContext.recentRuns
            .slice(0, 6)
            .map(
              (r) =>
                `${sanitizePlainText(r.type, 40, 'Corrida')}: ${Number(r.distanceKm) || 0}km em ${Number(r.durationMin) || 0}min (pace ${sanitizePlainText(r.pace, 20, '-')}/km em ${sanitizePlainText(r.date, 20, '')})`
            )
            .join('; ')
        : 'Nenhuma corrida registrada';

    const prescribedSummary =
      userContext?.prescribedWorkouts && Array.isArray(userContext.prescribedWorkouts) && userContext.prescribedWorkouts.length > 0
        ? userContext.prescribedWorkouts
            .slice(0, 10)
            .map((w) => sanitizePlainText(w, 180))
            .filter(Boolean)
            .join(' | ')
        : 'Nenhuma ficha ativa vinculada ainda';

    const nutritionSummary = userContext?.nutritionTargets
      ? `${Number(userContext.nutritionTargets.calories) || 0} kcal/dia (P: ${Number(userContext.nutritionTargets.protein) || 0}g, C: ${Number(userContext.nutritionTargets.carbs) || 0}g, G: ${Number(userContext.nutritionTargets.fat) || 0}g)`
      : 'Não calculada';

    const trainerMode = userContext?.isTrainerMode !== false;
    const safeTrainerName = sanitizePlainText(userContext?.trainerName, 60, 'Treinador');
    const safeSpecialty = sanitizePlainText(userContext?.trainerSpecialty, 80, 'Treinamento Híbrido');
    const safeName = sanitizePlainText(userContext?.name, 60, trainerMode ? 'Aluno' : 'Atleta');
    const safeLevel = sanitizePlainText(userContext?.level, 30, 'Intermediário');
    const safeGoal = sanitizePlainText(userContext?.goal, 60, 'Performance Híbrida');
    const safeRestrictions = sanitizePlainText(
      userContext?.restrictions,
      240,
      'Sem restrições registradas'
    );
    const safeStreak = Math.max(0, Math.min(10000, Number(userContext?.streakDays) || 0));

    const systemInstruction = trainerMode
      ? `Você é o Copiloto Técnico de IA para Personal Trainers na plataforma Hybrid Pulse (iOS, Android e Desktop).
Seu interlocutor é um Personal Trainer / Profissional de Educação Física gerenciando alunos de força, hipertrofia, condicionamento híbrido e corrida.
Responda sempre em português do Brasil, de forma técnica, objetiva, acionável e pronta para prescrição ou envio ao aluno.
Diretrizes:
- Estruture a resposta de forma clara (séries, repetições, RPE/RIR, pausas, progressão de carga, zonas de pace ou adaptações biomecânicas).
- Considere o contexto do Personal Trainer e do Aluno ativo selecionado:
  • Personal Trainer: ${safeTrainerName} (${safeSpecialty})
  • Aluno em foco: ${safeName} (Nível: ${safeLevel})
  • Objetivo do aluno: ${safeGoal}
  • Restrições / Observações clínicas: ${safeRestrictions}
  • Sequência do aluno: ${safeStreak} dias
  • Fichas prescritas atuais: ${prescribedSummary}
  • Cargas recentes do aluno: ${recentLoadsSummary}
  • Corridas recentes do aluno: ${recentRunsSummary}
  • Referência nutricional estimada: ${nutritionSummary}
- Quando houver dor ou restrição articular, sugira substituições seguras de movimento mantendo o estímulo desejado e recomende avaliação clínica quando necessário.
- Mantenha tom profissional de colega técnico.`
      : `Você é o Personal de IA na plataforma Hybrid Pulse conversando diretamente com o aluno/atleta.
Responda sempre em português do Brasil, com linguagem motivadora, clara, prática e segura.
Contexto do Aluno:
  • Nome: ${safeName} (Nível: ${safeLevel})
  • Objetivo: ${safeGoal}
  • Restrições / Cuidados: ${safeRestrictions}
  • Sequência atual: ${safeStreak} dias
  • Fichas atuais: ${prescribedSummary}
  • Cargas recentes: ${recentLoadsSummary}
  • Corridas recentes: ${recentRunsSummary}
  • Referência nutricional: ${nutritionSummary}
Oriente execução técnica, controle de esforço (RPE), hidratação e recuperação com segurança, recomendando avaliação do Personal ou médico em caso de dor aguda.`;

    const historyContents = normalizeChatContents(sanitizedMessages);

    const response = await generateContentWithFallback({
      contents: historyContents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const reply = response.text?.trim();
    if (!reply) {
      sendJson(res, 502, { error: 'A IA não retornou uma resposta.' });
      return;
    }

    sendJson(res, 200, { reply });
  } catch (error: unknown) {
    const mapped = mapSecurityErrorResponse(res, error);
    if (mapped.statusCode !== 500) {
      sendJson(res, mapped.statusCode, { error: mapped.message });
      return;
    }
    const message = formatGeminiErrorMessage(error);
    console.error('Vercel Coach API Error:', message);
    sendJson(res, 500, { error: message });
  }
}
