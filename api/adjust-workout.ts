import type { IncomingMessage, ServerResponse } from 'node:http';
import { ThinkingLevel, Type } from '@google/genai';
import {
  formatGeminiErrorMessage,
  generateContentWithFallback,
} from '../lib/gemini.ts';
import {
  applyApiSecurityHeaders,
  assertSafeApiOrigin,
  checkRateLimit,
  clampNumber,
  mapSecurityErrorResponse,
  readBoundedJsonBody,
  sanitizePlainText,
  verifyOptionalFirebaseBearerToken,
} from '../lib/security.ts';

interface VercelIncomingMessage extends IncomingMessage {
  body?: unknown;
}

interface PlanItemInput {
  id?: string;
  exerciseId?: string;
  name: string;
  sets: string;
  reps: string;
  restSec: number;
  loadTarget: string;
  notes?: string;
}

interface PlanInput {
  id?: string;
  title?: string;
  focus?: string;
  daySchedule?: string;
  items?: PlanItemInput[];
  runPrescription?: string;
  notes?: string;
}

interface StudentInput {
  name?: string;
  goal?: string;
  level?: string;
  restrictions?: string;
  weeklyRunGoalKm?: number;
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
    checkRateLimit(req, 'ai-adjust', 20, 60_000);
    await verifyOptionalFirebaseBearerToken(req.headers.authorization);

    const body = await readBoundedJsonBody(req, 65_536);
    const plan = body.plan as PlanInput | undefined;
    const student = body.student as StudentInput | undefined;
    const trimmedInstruction = sanitizePlainText(body.instruction, 450);
    const recentLoads = Array.isArray(body.recentLoads)
      ? (body.recentLoads as Array<{
          exerciseName?: string;
          weightKg?: number;
          reps?: number;
          rpe?: number;
          date?: string;
        }>)
      : [];

    if (!plan || !Array.isArray(plan.items) || plan.items.length > 20 || !trimmedInstruction) {
      sendJson(res, 400, {
        error: 'Envie a ficha atual (máx. 20 itens) e a instrução de ajuste.',
      });
      return;
    }

    const itemsSummary = plan.items
      .map((it, i) => {
        const name = sanitizePlainText(it.name, 80, 'Exercício');
        const sets = sanitizePlainText(it.sets, 20, '3');
        const reps = sanitizePlainText(it.reps, 30, '10');
        const loadTarget = sanitizePlainText(it.loadTarget, 40, 'RPE 8');
        const restSec = Math.round(clampNumber(it.restSec, 10, 600, 60));
        const notes = sanitizePlainText(it.notes, 140);
        return `${i + 1}. ${name} | ${sets} séries x ${reps} | carga: ${loadTarget} | pausa: ${restSec}s${
          notes ? ` | obs: ${notes}` : ''
        }`;
      })
      .join('\n');

    const loadsSummary =
      recentLoads.length > 0
        ? recentLoads
            .slice(0, 6)
            .map(
              (l) =>
                `${sanitizePlainText(l.exerciseName, 80, 'Exercício')}: ${Number(l.weightKg) || 0}kg x ${Number(l.reps) || 0} (RPE ${Number(l.rpe) || 8}) em ${sanitizePlainText(l.date, 20, '')}`
            )
            .join('; ')
        : 'Sem histórico recente de cargas.';

    const safeStudentName = sanitizePlainText(student?.name, 60, 'Aluno');
    const safeGoal = sanitizePlainText(student?.goal, 60, 'Performance Híbrida');
    const safeLevel = sanitizePlainText(student?.level, 30, 'Intermediário');
    const safeRestrictions = sanitizePlainText(
      student?.restrictions,
      240,
      'Sem restrições informadas'
    );
    const safeRunGoal = Math.round(clampNumber(student?.weeklyRunGoalKm, 1, 250, 15));

    const prompt = `Você é um especialista em biomecânica e periodização auxiliando um Personal Trainer no ajuste de uma ficha de treino no Brasil.
Ajuste a ficha abaixo conforme a instrução solicitada pelo Personal Trainer, respeitando estritamente o perfil e restrições clínicas do aluno.

Dados do Aluno:
- Nome: ${safeStudentName}
- Objetivo: ${safeGoal}
- Nível: ${safeLevel}
- Restrições clínicas: ${safeRestrictions}
- Meta corrida semanal: ${safeRunGoal} km
- Cargas recentes: ${loadsSummary}

Ficha Atual:
- Título: ${sanitizePlainText(plan.title, 80, 'Treino')}
- Foco: ${sanitizePlainText(plan.focus, 80, 'Força')}
- Dias: ${sanitizePlainText(plan.daySchedule, 60, '2x na semana')}
- Corrida prescrita: ${sanitizePlainText(plan.runPrescription, 240, 'Nenhuma')}
- Notas atuais: ${sanitizePlainText(plan.notes, 240, 'Nenhuma')}
- Exercícios atuais:
${itemsSummary}

Instrução de Ajuste do Personal Trainer:
"${trimmedInstruction}"

Regras:
- Responda em português do Brasil, de forma prática e pronta para prescrição.
- Mantenha nomes claros de exercícios brasileiros (ex: Agachamento no Smith, Elevação Pélvica, Supino Inclinado com Halteres).
- Se a instrução pedir redução de tempo, otimize séries, pausas ou superséries mantendo o estímulo principal.
- Se houver dor/restrição articular, substitua movimentos de alto risco mantendo o grupo muscular alvo e segurança articular.`;

    const response = await generateContentWithFallback({
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rationale: {
              type: Type.STRING,
              description: 'Explicação técnica breve em português para o Personal Trainer validar o ajuste.',
            },
            title: { type: Type.STRING },
            focus: { type: Type.STRING },
            daySchedule: { type: Type.STRING },
            runPrescription: { type: Type.STRING },
            notes: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  sets: { type: Type.STRING },
                  reps: { type: Type.STRING },
                  restSec: { type: Type.NUMBER },
                  loadTarget: { type: Type.STRING },
                  notes: { type: Type.STRING },
                },
                required: ['name', 'sets', 'reps', 'restSec', 'loadTarget'],
              },
            },
          },
          required: ['rationale', 'title', 'focus', 'daySchedule', 'items'],
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw);
    sendJson(res, 200, parsed);
  } catch (error: unknown) {
    const mapped = mapSecurityErrorResponse(res, error);
    if (mapped.statusCode !== 500) {
      sendJson(res, mapped.statusCode, { error: mapped.message });
      return;
    }
    const message = formatGeminiErrorMessage(error);
    console.error('Vercel Adjust Workout API Error:', message);
    sendJson(res, 500, { error: message });
  }
}
