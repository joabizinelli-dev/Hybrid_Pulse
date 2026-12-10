import 'dotenv/config';
import express, { Request, Response } from 'express';
import http from 'node:http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { ThinkingLevel, Type } from '@google/genai';
import {
  formatGeminiErrorMessage,
  generateContentWithFallback,
  normalizeChatContents,
} from './lib/gemini.ts';
import {
  applyApiSecurityHeaders,
  applySecurityHeaders,
  assertSafeApiOrigin,
  checkRateLimit,
  clampNumber,
  mapSecurityErrorResponse,
  sanitizePlainText,
  verifyOptionalFirebaseBearerToken,
} from './lib/security.ts';
import {
  BillingCycle,
  createBillingPortalSession,
  createSubscriptionCheckoutSession,
  getStripeClient,
  isStripeConfigured,
  PaidPlanTier,
  resolveSafeAppOrigin,
  verifyCheckoutSessionForUser,
  verifyFirebaseBearerToken,
} from './lib/stripe.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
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

function mapAuthOrStripeErrorStatus(message: string): number {
  if (message.startsWith('UNAUTHORIZED:')) return 401;
  if (message.startsWith('FORBIDDEN:')) return 403;
  if (message.startsWith('NOT_FOUND:')) return 404;
  if (message.startsWith('BAD_REQUEST:')) return 400;
  return 500;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  // Global security headers (preserving iframe preview compatibility)
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
      applyApiSecurityHeaders(res);
    } else {
      applySecurityHeaders(res);
    }
    next();
  });

  // Stripe Webhook must read raw Buffer before express.json()
  app.post(
    '/api/stripe/webhook',
    express.raw({ type: 'application/json', limit: '128kb' }),
    (req: Request, res: Response) => {
      const stripe = getStripeClient();
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
      if (!stripe || !webhookSecret) {
        res.status(503).json({ error: 'Stripe Webhook não configurado.' });
        return;
      }

      const sig = req.headers['stripe-signature'];
      if (!sig || typeof sig !== 'string') {
        res.status(400).json({ error: 'Cabeçalho stripe-signature ausente.' });
        return;
      }

      try {
        const event = stripe.webhooks.constructEvent(
          req.body as Buffer,
          sig,
          webhookSecret
        );
        console.log('Stripe Webhook verified:', event.type, event.id);
        res.json({ received: true, type: event.type });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Assinatura inválida.';
        res.status(400).json({ error: msg });
      }
    }
  );

  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/stripe/status', (_req: Request, res: Response) => {
    res.json({ configured: isStripeConfigured() });
  });

  app.post('/api/checkout', async (req: Request, res: Response) => {
    try {
      assertSafeApiOrigin(req);
      checkRateLimit(req, 'stripe-checkout', 20, 60_000);
      const stripe = getStripeClient();
      if (!stripe) {
        res.status(503).json({
          configured: false,
          error:
            'Pagamento Stripe ainda não configurado neste ambiente (defina STRIPE_SECRET_KEY nos Secrets/Vercel).',
        });
        return;
      }

      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      const { plan, billingCycle } = req.body as {
        plan?: string;
        billingCycle?: string;
      };

      if (
        plan !== 'athlete' &&
        plan !== 'trainer' &&
        plan !== 'pro' &&
        plan !== 'elite'
      ) {
        res.status(400).json({ error: 'Plano inválido para checkout.' });
        return;
      }
      if (billingCycle !== 'monthly' && billingCycle !== 'annual') {
        res.status(400).json({ error: 'Ciclo de cobrança inválido.' });
        return;
      }

      const origin = resolveSafeAppOrigin(req);
      const session = await createSubscriptionCheckoutSession({
        stripe,
        user: verifiedUser,
        plan: plan as PaidPlanTier,
        billingCycle: billingCycle as BillingCycle,
        origin,
      });

      res.json({ configured: true, ...session });
    } catch (error: unknown) {
      const mapped = mapSecurityErrorResponse(res, error);
      const status =
        mapped.statusCode !== 500
          ? mapped.statusCode
          : mapAuthOrStripeErrorStatus(mapped.message);
      res.status(status).json({ error: mapped.message });
    }
  });

  app.post('/api/stripe/verify', async (req: Request, res: Response) => {
    try {
      assertSafeApiOrigin(req);
      checkRateLimit(req, 'stripe-verify', 20, 60_000);
      const stripe = getStripeClient();
      if (!stripe) {
        res.status(503).json({ configured: false, error: 'Stripe não configurado.' });
        return;
      }

      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      const { sessionId } = req.body as { sessionId?: string };
      if (!sessionId || typeof sessionId !== 'string') {
        res.status(400).json({ error: 'sessionId obrigatório.' });
        return;
      }

      const result = await verifyCheckoutSessionForUser({
        stripe,
        sessionId,
        uid: verifiedUser.uid,
      });
      res.json(result);
    } catch (error: unknown) {
      const mapped = mapSecurityErrorResponse(res, error);
      const status =
        mapped.statusCode !== 500
          ? mapped.statusCode
          : mapAuthOrStripeErrorStatus(mapped.message);
      res.status(status).json({ error: mapped.message });
    }
  });

  app.post('/api/stripe/portal', async (req: Request, res: Response) => {
    try {
      assertSafeApiOrigin(req);
      checkRateLimit(req, 'stripe-portal', 20, 60_000);
      const stripe = getStripeClient();
      if (!stripe) {
        res.status(503).json({ configured: false, error: 'Stripe não configurado.' });
        return;
      }

      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      const { customerId } = req.body as { customerId?: string };
      const origin = resolveSafeAppOrigin(req);
      const portal = await createBillingPortalSession({
        stripe,
        uid: verifiedUser.uid,
        customerId: typeof customerId === 'string' ? customerId : undefined,
        origin,
      });

      res.json(portal);
    } catch (error: unknown) {
      const mapped = mapSecurityErrorResponse(res, error);
      const status =
        mapped.statusCode !== 500
          ? mapped.statusCode
          : mapAuthOrStripeErrorStatus(mapped.message);
      res.status(status).json({ error: mapped.message });
    }
  });

  app.post('/api/coach', async (req: Request, res: Response) => {
    try {
      assertSafeApiOrigin(req);
      checkRateLimit(req, 'ai-coach', 25, 60_000);
      await verifyOptionalFirebaseBearerToken(req.headers.authorization);

      const { messages, userContext } = req.body as {
        messages?: ChatMessageInput[];
        userContext?: UserContextInput;
      };

      if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30) {
        res.status(400).json({ error: 'Envie entre 1 e 30 mensagens para a IA.' });
        return;
      }

      const sanitizedMessages: ChatMessageInput[] = messages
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
        res.status(400).json({ error: 'Envie uma pergunta válida do usuário para a IA.' });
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
- Mantenha tom profissional de colega técnico (fisiologia, biomecânica e periodização aplicada).`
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
        res.status(502).json({ error: 'A IA não retornou uma resposta.' });
        return;
      }

      res.json({ reply });
    } catch (error: unknown) {
      const mapped = mapSecurityErrorResponse(res, error);
      if (mapped.statusCode !== 500) {
        res.status(mapped.statusCode).json({ error: mapped.message });
        return;
      }
      const message = formatGeminiErrorMessage(error);
      console.error('Coach API Error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/nutrition-plan', async (req: Request, res: Response) => {
    try {
      assertSafeApiOrigin(req);
      checkRateLimit(req, 'ai-nutrition', 15, 60_000);
      await verifyOptionalFirebaseBearerToken(req.headers.authorization);

      const body = req.body as {
        studentName?: unknown;
        goal?: unknown;
        calories?: unknown;
        protein?: unknown;
        carbs?: unknown;
        fat?: unknown;
        preference?: unknown;
      };

      const safeStudentName = sanitizePlainText(body.studentName, 60, 'o atleta');
      const safeGoal = sanitizePlainText(body.goal, 80, 'Hipertrofia e Performance');
      const safeCalories = Math.round(clampNumber(body.calories, 1000, 6500, 2400));
      const safeProtein = Math.round(clampNumber(body.protein, 40, 400, 170));
      const safeCarbs = Math.round(clampNumber(body.carbs, 40, 800, 260));
      const safeFat = Math.round(clampNumber(body.fat, 20, 250, 70));
      const safePreference = sanitizePlainText(
        body.preference,
        160,
        'Alimentação brasileira acessível e prática'
      );

      const prompt = `Crie um guia educativo alimentar de 1 dia (4 refeições práticas no Brasil) para orientar ${safeStudentName}.
Deixe claro em linguagem educativa (sem substituir prescrição clínica de nutricionista).
Objetivo: ${safeGoal}
Meta diária estimada: ${safeCalories} kcal | Proteína: ${safeProtein}g | Carboidratos: ${safeCarbs}g | Gorduras: ${safeFat}g.
Preferências ou observações: ${safePreference}.
Inclua uma dica educativa curta sobre o porquê da escolha nutricional em cada refeição.`;

      const response = await generateContentWithFallback({
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Resumo educativo curto da estratégia nutricional do dia.',
              },
              hydrationTip: {
                type: Type.STRING,
                description: 'Meta prática de hidratação diária em litros e eletrólitos.',
              },
              meals: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    timing: { type: Type.STRING },
                    foods: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    whyItWorks: { type: Type.STRING },
                    approxKcal: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (error: unknown) {
      const mapped = mapSecurityErrorResponse(res, error);
      if (mapped.statusCode !== 500) {
        res.status(mapped.statusCode).json({ error: mapped.message });
        return;
      }
      const message = formatGeminiErrorMessage(error);
      console.error('Nutrition API Error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/adjust-workout', async (req: Request, res: Response) => {
    try {
      assertSafeApiOrigin(req);
      checkRateLimit(req, 'ai-adjust', 20, 60_000);
      await verifyOptionalFirebaseBearerToken(req.headers.authorization);

      const { plan, student, instruction, recentLoads } = req.body as {
        plan?: {
          id?: string;
          title?: string;
          focus?: string;
          daySchedule?: string;
          items?: Array<{
            name: string;
            sets: string;
            reps: string;
            restSec: number;
            loadTarget: string;
            notes?: string;
          }>;
          runPrescription?: string;
          notes?: string;
        };
        student?: {
          name?: string;
          goal?: string;
          level?: string;
          restrictions?: string;
          weeklyRunGoalKm?: number;
        };
        instruction?: string;
        recentLoads?: Array<{
          exerciseName?: string;
          weightKg?: number;
          reps?: number;
          rpe?: number;
          date?: string;
        }>;
      };

      const trimmedInstruction = sanitizePlainText(instruction, 450);
      if (!plan || !Array.isArray(plan.items) || plan.items.length > 20 || !trimmedInstruction) {
        res.status(400).json({ error: 'Envie a ficha atual (máx. 20 itens) e a instrução de ajuste.' });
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
        Array.isArray(recentLoads) && recentLoads.length > 0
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
"${trimmedInstruction.slice(0, 450)}"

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
      res.json(parsed);
    } catch (error: unknown) {
      const mapped = mapSecurityErrorResponse(res, error);
      if (mapped.statusCode !== 500) {
        res.status(mapped.statusCode).json({ error: mapped.message });
        return;
      }
      const message = formatGeminiErrorMessage(error);
      console.error('Adjust Workout API Error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Hybrid Pulse server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
