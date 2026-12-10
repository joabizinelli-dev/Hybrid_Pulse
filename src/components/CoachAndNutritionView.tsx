import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Apple,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Send,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { ASSETS, NUTRITION_LESSONS } from '../data/initialData';
import {
  CoachChatMessage,
  LoadEntry,
  NutritionPlanResponse,
  RunEntry,
  StudentClient,
  UserProfile,
  WorkoutPlan,
} from '../types';
import { formatPace } from './RunningView';

interface CoachAndNutritionViewProps {
  profile: UserProfile;
  isTrainerMode?: boolean;
  activeStudent: StudentClient;
  workoutPlans: WorkoutPlan[];
  loads: LoadEntry[];
  runs: RunEntry[];
  coachMessages: CoachChatMessage[];
  prefilledQuestion: string | null;
  onClearPrefilledQuestion: () => void;
  onAddCoachMessage: (msg: CoachChatMessage) => void;
}

export const CoachAndNutritionView: React.FC<CoachAndNutritionViewProps> = ({
  profile,
  isTrainerMode = true,
  activeStudent,
  workoutPlans,
  loads,
  runs,
  coachMessages,
  prefilledQuestion,
  onClearPrefilledQuestion,
  onAddCoachMessage,
}) => {
  const [subTab, setSubTab] = useState<'coach' | 'nutrition'>('coach');
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Nutrition calculator state synchronized with activeStudent
  const [weightKg, setWeightKg] = useState(activeStudent.weightKg);
  const [heightCm, setHeightCm] = useState(activeStudent.heightCm);
  const [age, setAge] = useState(activeStudent.age);
  const [nutritionGoal, setNutritionGoal] = useState<'cut' | 'maintain' | 'bulk'>(
    activeStudent.goal === 'Hipertrofia' || activeStudent.goal === 'Força Máxima'
      ? 'bulk'
      : activeStudent.goal === 'Definição & Resistência'
        ? 'cut'
        : 'maintain'
  );
  const [foodPreference, setFoodPreference] = useState('Alimentação brasileira prática');
  const [openLessonId, setOpenLessonId] = useState<string | null>(NUTRITION_LESSONS[0].id);
  const [generatedPlan, setGeneratedPlan] = useState<NutritionPlanResponse | null>(null);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [mealImgError, setMealImgError] = useState(false);

  useEffect(() => {
    setWeightKg(activeStudent.weightKg);
    setHeightCm(activeStudent.heightCm);
    setAge(activeStudent.age);
    setNutritionGoal(
      activeStudent.goal === 'Hipertrofia' || activeStudent.goal === 'Força Máxima'
        ? 'bulk'
        : activeStudent.goal === 'Definição & Resistência'
          ? 'cut'
          : 'maintain'
    );
    setGeneratedPlan(null);
  }, [activeStudent.id, activeStudent.weightKg, activeStudent.heightCm, activeStudent.age, activeStudent.goal]);

  const quickPrompts = useMemo(
    () =>
      isTrainerMode
        ? [
            `Adapte os exercícios de ${activeStudent.name} considerando suas restrições`,
            `Monte uma progressão de 4 semanas para ${activeStudent.name} (${activeStudent.goal})`,
            `Como conciliar força + ${activeStudent.weeklyRunGoalKm} km/sem para ${activeStudent.name}?`,
            `Sugira uma mensagem motivacional e técnica para enviar ao aluno hoje`,
          ]
        : [
            `Como posso evoluir minhas cargas em ${activeStudent.goal} sem me lesionar?`,
            `Monte uma semana combinando musculação e ${activeStudent.weeklyRunGoalKm} km de corrida`,
            `Qual deve ser meu aquecimento antes do treino de força de hoje?`,
            `Quanto tempo devo descansar entre séries pesadas e como ajustar meu RPE?`,
          ],
    [isTrainerMode, activeStudent.name, activeStudent.goal, activeStudent.weeklyRunGoalKm]
  );

  const nutritionTargets = useMemo(() => {
    const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
    const tdee = bmr * 1.55;
    const adjustedCalories =
      nutritionGoal === 'cut'
        ? Math.round(tdee - 380)
        : nutritionGoal === 'bulk'
          ? Math.round(tdee + 300)
          : Math.round(tdee);
    const protein = Math.round(weightKg * 2.0);
    const fat = Math.round((adjustedCalories * 0.26) / 9);
    const carbs = Math.max(
      80,
      Math.round((adjustedCalories - protein * 4 - fat * 9) / 4)
    );
    return {
      calories: adjustedCalories,
      protein,
      carbs,
      fat,
    };
  }, [weightKg, heightCm, age, nutritionGoal]);

  useEffect(() => {
    if (prefilledQuestion) {
      setSubTab('coach');
      setInput(prefilledQuestion);
      onClearPrefilledQuestion();
    }
  }, [prefilledQuestion, onClearPrefilledQuestion]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [coachMessages, isSending]);

  const sendCoachPrompt = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isSending) return;

    setCoachError(null);
    const userMsg: CoachChatMessage = {
      id: `cm-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    onAddCoachMessage(userMsg);
    setInput('');
    setIsSending(true);

    try {
      const response = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...coachMessages, userMsg].map((m) => ({
            role: m.role,
            content: m.content,
          })),
          userContext: {
            isTrainerMode,
            trainerName: profile.name,
            trainerSpecialty: profile.specialty || profile.goal,
            name: activeStudent.name,
            plan: profile.plan,
            goal: activeStudent.goal,
            level: activeStudent.level,
            restrictions: activeStudent.restrictions,
            streakDays: activeStudent.streakDays,
            prescribedWorkouts: workoutPlans.map(
              (wp) =>
                `${wp.title} (${wp.daySchedule}): ${wp.items
                  .map((i) => `${i.name} ${i.sets}x${i.reps}`)
                  .join(', ')}`
            ),
            recentLoads: loads.slice(-8).map((l) => ({
              exercise: l.exerciseName,
              weightKg: l.weightKg,
              reps: l.reps,
              date: l.date,
            })),
            recentRuns: runs.slice(-6).map((r) => ({
              type: r.type,
              distanceKm: r.distanceKm,
              durationMin: r.durationMin,
              pace: formatPace(r.distanceKm, r.durationMin),
              date: r.date,
            })),
            nutritionTargets,
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Falha ao consultar o Copiloto IA.');
      }

      onAddCoachMessage({
        id: `cm-${Date.now() + 1}`,
        role: 'assistant',
        content: data.reply,
        timestamp: new Date().toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    } catch (err: unknown) {
      setCoachError(
        err instanceof Error ? err.message : 'Erro de conexão com o Copiloto IA.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleGenerateNutritionPlan = async () => {
    setIsGeneratingPlan(true);
    setPlanError(null);
    try {
      const response = await fetch('/api/nutrition-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: activeStudent.name,
          goal:
            nutritionGoal === 'cut'
              ? 'Definição preservando massa magra'
              : nutritionGoal === 'bulk'
                ? 'Hipertrofia e ganho de força'
                : 'Performance híbrida e manutenção',
          ...nutritionTargets,
          preference: foodPreference,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Erro ao gerar guia alimentar educativo.');
      }
      setGeneratedPlan(data as NutritionPlanResponse);
    } catch (err: unknown) {
      setPlanError(
        err instanceof Error ? err.message : 'Não foi possível gerar o guia agora.'
      );
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const handleCopyReply = (msg: CoachChatMessage) => {
    void navigator.clipboard?.writeText(msg.content);
    setCopiedMsgId(msg.id);
    window.setTimeout(() => {
      setCopiedMsgId((curr) => (curr === msg.id ? null : curr));
    }, 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header + Segmented Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#06B6D4]">
            {isTrainerMode
              ? `Copiloto Técnico · Aluno em foco: ${activeStudent.name}`
              : `Personal de IA · Perfil: ${activeStudent.name}`}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mt-1">
            {subTab === 'coach'
              ? isTrainerMode
                ? 'Copiloto IA do Personal'
                : 'Personal de IA'
              : isTrainerMode
                ? 'Nutrição Educativa do Aluno'
                : 'Guia Nutricional Educativo'}
          </h1>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] self-start">
          <button
            type="button"
            onClick={() => setSubTab('coach')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              subTab === 'coach'
                ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
            <span>{isTrainerMode ? 'Copiloto IA' : 'Personal IA'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('nutrition')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              subTab === 'nutrition'
                ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent'
            }`}
          >
            <Apple className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
            <span>Nutrição</span>
          </button>
        </div>
      </div>

      {subTab === 'coach' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Chat Window */}
          <div className="lg:col-span-8 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] flex flex-col h-[560px]">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E333D] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Assistente Técnico de Prescrição & Periodização
                </h2>
                <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                  Contexto carregado: {activeStudent.name} · {activeStudent.goal} · {loads.length} cargas · {runs.length} corridas
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {coachMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#06B6D4]/15 border border-[#06B6D4]/50 text-slate-900 dark:text-white'
                        : 'bg-slate-100 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-slate-900 dark:text-white'
                    }`}
                  >
                    <p>{msg.content}</p>
                    <div
                      className={`flex items-center justify-between gap-3 text-[10px] mt-2 font-mono-tabular ${
                        msg.role === 'user'
                          ? 'text-[#0891B2] dark:text-[#06B6D4] justify-end'
                          : 'text-[#4A626D] dark:text-[#8FA3AD]'
                      }`}
                    >
                      <span>{msg.timestamp}</span>
                      {msg.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => handleCopyReply(msg)}
                          className="inline-flex items-center gap-1 hover:text-[#06B6D4] font-sans font-semibold"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#06B6D4]" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {isSending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl px-4 py-3 bg-slate-100 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-[#4A626D] dark:text-[#8FA3AD] text-sm inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#06B6D4]" />
                    <span>Estruturando recomendação técnica...</span>
                  </div>
                </div>
              )}

              {coachError && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
                  {coachError}
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendCoachPrompt(input);
              }}
              className="p-4 border-t border-slate-200 dark:border-[#1E333D] flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Pergunte sobre periodização, adaptações ou progressão de ${activeStudent.name.split(' ')[0]}...`}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
              />
              <button
                type="submit"
                disabled={isSending || !input.trim()}
                className="min-h-[44px] min-w-[44px] px-4 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] disabled:opacity-50 text-[#0A0F12] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                aria-label="Enviar consulta ao Copiloto IA"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Enviar</span>
              </button>
            </form>
          </div>

          {/* Sidebar: Quick Questions & Active Student Clinical Snapshot */}
          <div className="lg:col-span-4 space-y-4">
            <div className="p-5 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-3">
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Consultas Rápidas
              </h3>
              <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                Toque para gerar respostas já com as cargas, corridas e restrições de {activeStudent.name}:
              </p>
              <div className="space-y-2 pt-1">
                {quickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendCoachPrompt(q)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A0F12] hover:border-[#06B6D4] border border-slate-200 dark:border-[#1E333D] text-left text-xs font-medium text-slate-800 dark:text-white transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-2.5 text-xs">
              <p className="font-semibold text-[#06B6D4]">Resumo do Aluno em Contexto</p>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {activeStudent.name}
              </p>
              <p className="text-[#4A626D] dark:text-[#8FA3AD]">
                {activeStudent.goal} · {activeStudent.level} · {activeStudent.weightKg}kg · 5K ref {activeStudent.best5kMinutes} min
              </p>
              {activeStudent.restrictions && (
                <p className="pt-2 border-t border-slate-100 dark:border-[#1E333D] text-amber-600 dark:text-amber-400">
                  Restrições: {activeStudent.restrictions}
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Nutrition & Food Education Area for Student */
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Editorial Banner + Macro Calculator */}
            <div className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] overflow-hidden flex flex-col">
              <div className="h-44 relative bg-[#0A0F12]">
                {!mealImgError ? (
                  <img
                    src={ASSETS.nutritionMeal}
                    alt="Tigela nutritiva balanceada para educação alimentar"
                    referrerPolicy="no-referrer"
                    onError={() => setMealImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#06B6D4]">
                    <Utensils className="w-8 h-8" />
                  </div>
                )}
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#06B6D4]">
                    Referência Educativa · {activeStudent.name}
                  </p>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    Estimativa de Macros do Aluno
                  </h2>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                      Peso (kg)
                    </label>
                    <input
                      type="number"
                      min={35}
                      max={200}
                      value={weightKg}
                      onChange={(e) => setWeightKg(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                      Altura (cm)
                    </label>
                    <input
                      type="number"
                      min={130}
                      max={220}
                      value={heightCm}
                      onChange={(e) => setHeightCm(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                      Idade
                    </label>
                    <input
                      type="number"
                      min={16}
                      max={90}
                      value={age}
                      onChange={(e) => setAge(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
                  {[
                    { id: 'cut', label: 'Definição' },
                    { id: 'maintain', label: 'Híbrido' },
                    { id: 'bulk', label: 'Hipertrofia' },
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setNutritionGoal(g.id as 'cut' | 'maintain' | 'bulk')}
                      className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        nutritionGoal === g.id
                          ? 'bg-white dark:bg-[#132026] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                          : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-200 dark:border-[#1E333D] text-center">
                  <div>
                    <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Kcal</p>
                    <p className="font-mono-tabular text-base font-bold text-slate-900 dark:text-white">
                      {nutritionTargets.calories}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Prot</p>
                    <p className="font-mono-tabular text-base font-bold text-[#06B6D4]">
                      {nutritionTargets.protein}g
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Carb</p>
                    <p className="font-mono-tabular text-base font-bold text-slate-900 dark:text-white">
                      {nutritionTargets.carbs}g
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Gord</p>
                    <p className="font-mono-tabular text-base font-bold text-slate-900 dark:text-white">
                      {nutritionTargets.fat}g
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* AI Nutrition Guide Generator + Educational Lessons */}
            <div className="lg:col-span-7 space-y-5">
              <div className="p-6 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#06B6D4]">
                    Orientação Educativa com IA · Não substitui nutricionista
                  </p>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    Guia Alimentar Educativo para {activeStudent.name.split(' ')[0]}
                  </h2>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    maxLength={80}
                    value={foodPreference}
                    onChange={(e) => setFoodPreference(e.target.value)}
                    placeholder="Preferência do aluno (ex: sem lactose, marmita prática)"
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                  />
                  <button
                    type="button"
                    disabled={isGeneratingPlan}
                    onClick={handleGenerateNutritionPlan}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] disabled:opacity-60 text-[#0A0F12] text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {isGeneratingPlan ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Montando...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Gerar Guia IA</span>
                      </>
                    )}
                  </button>
                </div>

                {planError && (
                  <p className="text-xs text-rose-500">{planError}</p>
                )}

                {generatedPlan ? (
                  <div className="space-y-3 pt-2">
                    <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed">
                      {generatedPlan.summary} ·{' '}
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {generatedPlan.hydrationTip}
                      </span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {generatedPlan.meals?.map((meal, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {meal.name}
                            </span>
                            <span className="font-mono-tabular text-[#06B6D4] font-semibold">
                              {meal.approxKcal} kcal
                            </span>
                          </div>
                          <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">
                            {meal.timing}
                          </p>
                          <ul className="text-xs text-slate-700 dark:text-white/90 space-y-1">
                            {meal.foods?.map((f, fIdx) => (
                              <li key={fIdx}>• {f}</li>
                            ))}
                          </ul>
                          <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD] pt-1 border-t border-slate-200 dark:border-[#1E333D]">
                            {meal.whyItWorks}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                    Clique em &ldquo;Gerar Guia IA&rdquo; para montar 4 exemplos práticos de refeições educativas alinhadas aos macros calculados ao lado.
                  </p>
                )}
              </div>

              {/* Educational Lessons */}
              <div className="p-6 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-3">
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Materiais de Educação Alimentar p/ Alunos
                </h3>
                <div className="divide-y divide-slate-200 dark:divide-[#1E333D]">
                  {NUTRITION_LESSONS.map((lesson) => {
                    const isOpen = openLessonId === lesson.id;
                    return (
                      <div key={lesson.id} className="py-3">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenLessonId(isOpen ? null : lesson.id)
                          }
                          className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left"
                        >
                          <div>
                            <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                              {lesson.category} · {lesson.readTime}
                            </p>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                              {lesson.title}
                            </p>
                          </div>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 text-[#06B6D4] shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#8FA3AD] shrink-0" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="mt-3 space-y-2.5 text-xs text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed">
                            <p>{lesson.summary}</p>
                            <ul className="space-y-1.5 pl-1">
                              {lesson.keyTakeaways.map((tip, idx) => (
                                <li key={idx}>• {tip}</li>
                              ))}
                            </ul>
                            <p className="p-3 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] font-medium text-slate-900 dark:text-white">
                              Troca prática: {lesson.practicalSwap}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
