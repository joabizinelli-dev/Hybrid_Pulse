import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Dumbbell,
  Flame,
  Footprints,
  Plus,
  Share2,
  Sparkles,
  TrendingUp,
  Users,
  Watch,
} from 'lucide-react';
import { ASSETS } from '../data/initialData';
import {
  AppTab,
  ConsistencyChallenge,
  LoadEntry,
  RunEntry,
  StudentClient,
  UserProfile,
  WorkoutPlan,
} from '../types';
import { formatPace } from './RunningView';

interface HomeViewProps {
  profile: UserProfile;
  isTrainerMode?: boolean;
  students: StudentClient[];
  activeStudent: StudentClient;
  workoutPlans: WorkoutPlan[];
  loads: LoadEntry[];
  runs: RunEntry[];
  challenges: ConsistencyChallenge[];
  onNavigate: (tab: AppTab) => void;
  onSelectStudent: (studentId: string) => void;
  onOpenLoads: () => void;
  onOpenRunning: () => void;
  onOpenNewStudent: () => void;
  onCheckInChallenge: (challengeId: string) => void;
  onToggleJoinChallenge: (challengeId: string) => void;
  onCreateChallenge: (title: string, subtitle: string, targetDays: number) => void;
  onShareChallengeAchievement: (challenge: ConsistencyChallenge) => void;
  onToggleWatchWaitlist: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  isTrainerMode = true,
  students,
  activeStudent,
  workoutPlans,
  loads,
  runs,
  challenges,
  onNavigate,
  onSelectStudent,
  onOpenLoads,
  onOpenRunning,
  onOpenNewStudent,
  onCheckInChallenge,
  onToggleJoinChallenge,
  onCreateChallenge,
  onShareChallengeAchievement,
  onToggleWatchWaitlist,
}) => {
  const [showNewChallenge, setShowNewChallenge] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newDays, setNewDays] = useState(14);
  const [imgError, setImgError] = useState(false);
  const [watchImgError, setWatchImgError] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);

  const activeStudentsCount = students.filter((s) => s.status === 'Ativo').length;
  const attentionStudents = students.filter((s) => s.status === 'Atenção');
  const activeStudentPlans = workoutPlans.filter(
    (wp) => wp.studentId === activeStudent.id
  );
  const activeStudentLoads = loads.filter((l) => l.studentId === activeStudent.id);
  const activeStudentRuns = runs.filter((r) => r.studentId === activeStudent.id);

  const totalVolumeKg = loads.reduce(
    (sum, entry) => sum + entry.weightKg * entry.reps * entry.sets,
    0
  );
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const weeklyRunKm = runs
    .filter((r) => r.date >= sevenDaysAgo)
    .reduce((sum, r) => sum + r.distanceKm, 0);
  const bestRun = runs.reduce<RunEntry | null>((best, curr) => {
    if (!best) return curr;
    return curr.durationMin / curr.distanceKm < best.durationMin / best.distanceKm
      ? curr
      : best;
  }, null);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onCreateChallenge(
      newTitle.trim(),
      newSubtitle.trim() || 'Meta coletiva da consultoria no Hybrid Pulse.',
      Math.max(7, Math.min(90, newDays))
    );
    setNewTitle('');
    setNewSubtitle('');
    setNewDays(14);
    setShowNewChallenge(false);
  };

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 relative overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-[#12151E] min-h-[290px] sm:min-h-[340px] flex flex-col justify-end">
          {!imgError ? (
            <img
              src={ASSETS.heroAthlete}
              alt="Personal trainer acompanhando treino híbrido no Hybrid Pulse"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#191D2A] via-[#12151E] to-[#FF4D2E]/20" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/15" />

          <div className="relative z-10 p-6 sm:p-8 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300">
              <span>{isTrainerMode ? 'Painel do Personal Trainer' : 'Plano Pessoas Normais'}</span>
              <span aria-hidden="true">·</span>
              <span>{isTrainerMode ? profile.specialty || profile.goal : profile.goal}</span>
              {isTrainerMode && profile.cref && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{profile.cref}</span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white max-w-xl text-balance leading-[1.05]">
              {isTrainerMode
                ? 'Consultoria híbrida, fichas ágeis e Copiloto IA para seus alunos.'
                : 'Força, corrida e evolução inteligente no seu ritmo.'}
            </h1>

            <p className="text-sm text-slate-200 max-w-lg leading-relaxed">
              {isTrainerMode
                ? 'Gerencie sua carteira de alunos, prescreva treinos de força + corrida prontos para WhatsApp e acompanhe a evolução de carga de cada cliente.'
                : 'Registre suas cargas, controle suas zonas de corrida, consulte o Personal de IA e evolua sua constância em qualquer dispositivo.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isTrainerMode ? (
                <button
                  type="button"
                  onClick={() => onNavigate('students')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-sm font-semibold inline-flex items-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  <Users className="w-4 h-4" aria-hidden="true" />
                  <span>Gerenciar Alunos & Fichas</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('training')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-sm font-semibold inline-flex items-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  <Dumbbell className="w-4 h-4" aria-hidden="true" />
                  <span>Biblioteca & Treinos</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('coach')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>{isTrainerMode ? 'Copiloto IA' : 'Personal IA'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenLoads}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <TrendingUp className="w-4 h-4" aria-hidden="true" />
                <span>Cargas</span>
              </button>
              <button
                type="button"
                onClick={onOpenRunning}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Footprints className="w-4 h-4" aria-hidden="true" />
                <span>Corrida</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Companion Card */}
        <div className="lg:col-span-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-6 flex flex-col justify-between space-y-5">
          {isTrainerMode ? (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Aluno em Foco</span>
                  <span className="font-semibold text-[#FF4D2E]">{activeStudent.status}</span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#FF4D2E] text-white font-display text-lg font-bold flex items-center justify-center shrink-0">
                    {activeStudent.initials}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-tight truncate">
                      {activeStudent.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeStudent.goal} · {activeStudent.level}
                    </p>
                  </div>
                </div>

                {activeStudent.restrictions ? (
                  <p className="text-xs text-amber-600 dark:text-amber-400 leading-relaxed flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{activeStudent.restrictions}</span>
                  </p>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Sem restrições articulares registradas. Pronto para progressão conforme periodização.
                  </p>
                )}
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between">
                  <span>Fichas Prescritas</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {activeStudentPlans.length} {activeStudentPlans.length === 1 ? 'ficha' : 'fichas'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Cargas & Corridas</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {activeStudentLoads.length} cargas · {activeStudentRuns.length} corridas
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Meta Corrida / Sequência</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {activeStudent.weeklyRunGoalKm} km/sem · {activeStudent.streakDays}d
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('students')}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <ClipboardList className="w-4 h-4 text-[#FF4D2E]" aria-hidden="true" />
                  <span>Abrir Fichas de {activeStudent.name.split(' ')[0]}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Seu Perfil</span>
                  <span className="font-semibold text-[#FF4D2E]">Uso Individual</span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#FF4D2E] text-white font-display text-lg font-bold flex items-center justify-center shrink-0">
                    {profile.initials}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-tight truncate">
                      {profile.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {profile.goal} · {profile.level}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Acompanhe suas cargas progressivas, estime seu 1RM e combine musculação com corrida sem sobrecarga.
                </p>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between">
                  <span>Cargas Registradas</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {loads.length} sessões
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Corridas Salvas</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {runs.length} treinos
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Meta Semanal Corrida</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {activeStudent.weeklyRunGoalKm} km/sem
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onOpenLoads}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <TrendingUp className="w-4 h-4 text-[#FF4D2E]" aria-hidden="true" />
                  <span>Registrar Carga de Hoje</span>
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section aria-label="Resumo de métricas" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isTrainerMode ? 'Alunos Ativos' : 'Sessões de Força'}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {isTrainerMode ? (
              <>
                {activeStudentsCount}{' '}
                <span className="text-sm font-normal text-slate-500">/ {students.length}</span>
              </>
            ) : (
              loads.length
            )}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {isTrainerMode
              ? attentionStudents.length > 0
                ? `${attentionStudents.length} precisa(m) de ajuste`
                : 'Carteira em dia'
              : 'Histórico com estimativa de 1RM'}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isTrainerMode ? 'Fichas Prescritas' : 'Meta Semanal Corrida'}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {isTrainerMode ? workoutPlans.length : `${activeStudent.weeklyRunGoalKm} km`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {isTrainerMode ? 'Prontas para envio no WhatsApp' : 'Planejamento aeróbico ativo'}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isTrainerMode ? 'Volume Total da Turma' : 'Volume Levantado'}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {(totalVolumeKg / 1000).toFixed(1)}{' '}
            <span className="text-sm font-normal text-slate-500">ton</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {loads.length} sessões registradas
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720]">
          <p className="text-xs text-slate-500 dark:text-slate-400">Corrida na Semana</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {weeklyRunKm.toFixed(1)}{' '}
            <span className="text-sm font-normal text-slate-500">km</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {bestRun
              ? `Melhor pace ${formatPace(bestRun.distanceKm, bestRun.durationMin)}/km`
              : 'Sem corridas'}
          </p>
        </div>
      </section>

      {/* Quick Roster Strip (Trainer plan only) */}
      {isTrainerMode && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Carteira Rápida de Alunos
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Toque em um aluno para alternar gráficos de carga, corrida, nutrição e Copiloto IA.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNewStudent}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-[#1B1F2B] whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-[#FF4D2E]" aria-hidden="true" />
              <span>Novo Aluno</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {students.map((st) => {
              const isSelected = st.id === activeStudent.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectStudent(st.id)}
                  className={`p-4 rounded-2xl border text-left transition-colors flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'border-[#FF4D2E] bg-white dark:bg-[#181C27]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl font-display font-bold text-sm flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#FF4D2E] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      }`}
                    >
                      {st.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {st.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {st.goal} · {st.streakDays}d sequência
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      st.status === 'Atenção'
                        ? 'text-amber-600 dark:text-amber-400'
                        : st.status === 'Ativo'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500'
                    }`}
                  >
                    {isSelected ? 'Em foco' : st.status}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Consistency Challenges for Clients */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Desafios de Adesão da Turma
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Acompanhe metas coletivas de constância para engajar seus alunos e compartilhar marcos na comunidade.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewChallenge((v) => !v)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-[#1B1F2B] transition-colors self-start whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#FF4D2E]" aria-hidden="true" />
            <span>Criar Desafio da Turma</span>
          </button>
        </div>

        {showNewChallenge && (
          <form
            onSubmit={handleCreateSubmit}
            className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
          >
            <div className="sm:col-span-4 space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Nome do desafio
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ex: Turma 15 Dias Sem Faltar"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-5 space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Regra diária
              </label>
              <input
                type="text"
                maxLength={100}
                value={newSubtitle}
                onChange={(e) => setNewSubtitle(e.target.value)}
                placeholder="Ex: Entregar ficha do dia ou 4km Z2"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-3 flex items-center gap-2">
              <div className="w-24 space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Dias
                </label>
                <input
                  type="number"
                  min={7}
                  max={90}
                  value={newDays}
                  onChange={(e) => setNewDays(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#FF4D2E] text-white text-sm font-semibold hover:bg-[#e84326] transition-colors whitespace-nowrap mt-5"
              >
                Salvar
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {challenges.map((ch) => {
            const pct = Math.min(100, Math.round((ch.completedDays / ch.targetDays) * 100));
            const checkedToday = ch.lastCheckInDate === todayIso;
            const completed = ch.completedDays >= ch.targetDays;

            return (
              <div
                key={ch.id}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{ch.category}</span>
                    <span className="font-mono-tabular">
                      {ch.participants.toLocaleString('pt-BR')} participantes
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {ch.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {ch.subtitle}
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Progresso · {ch.rewardBadge}
                      </span>
                      <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                        {ch.completedDays}/{ch.targetDays} dias ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#FF4D2E] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {ch.joined ? (
                      <>
                        <button
                          type="button"
                          disabled={checkedToday || completed}
                          onClick={() => onCheckInChallenge(ch.id)}
                          className={`flex-1 min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                            completed
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : checkedToday
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                : 'bg-[#FF4D2E] text-white hover:bg-[#e84326]'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {completed
                              ? 'Desafio Concluído'
                              : checkedToday
                                ? 'Check-in Hoje'
                                : 'Marcar Dia'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onShareChallengeAchievement(ch)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                          aria-label={`Compartilhar progresso de ${ch.title} na comunidade`}
                          title="Compartilhar na Comunidade"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleJoinChallenge(ch.id)}
                        className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Flame className="w-4 h-4 text-[#FF4D2E]" aria-hidden="true" />
                        <span>Ativar na Turma</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Navigation + Future Smartwatch Telemetry */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#FF4D2E]">Atalhos do Personal</p>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Fluxo Rápido de Atendimento
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Acesse a biblioteca para prescrever, atualize cargas e pace ou consulte o Copiloto IA.
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            <button
              type="button"
              onClick={onOpenRunning}
              className="w-full min-h-[56px] py-3 flex items-center justify-between text-left group"
            >
              <div className="flex items-center gap-3">
                <Footprints className="w-5 h-5 text-[#FF4D2E]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Corrida & Zonas de Pace ({activeStudent.name.split(' ')[0]})
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Zonas Z1–Z4, predição 5K/10K/21K e análise híbrida
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('training')}
              className="w-full min-h-[56px] py-3 flex items-center justify-between text-left group"
            >
              <div className="flex items-center gap-3">
                <Dumbbell className="w-5 h-5 text-[#FF4D2E]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Biblioteca Técnica & Cargas
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Prescrição direta para ficha e projeção de 1RM em 12 semanas
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="w-full min-h-[56px] py-3 flex items-center justify-between text-left group"
            >
              <div className="flex items-center gap-3">
                <Share2 className="w-5 h-5 text-[#FF4D2E]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Comunidade & Chat da Equipe
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Feed de PRs dos alunos, check-ins e chat na nuvem
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>

        {/* Future Smartwatch Telemetry for Trainers */}
        <div className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] overflow-hidden grid grid-cols-1 sm:grid-cols-12">
          <div className="sm:col-span-5 relative min-h-[200px] bg-slate-900">
            {!watchImgError ? (
              <img
                src={ASSETS.wearableWatch}
                alt="Conceito de telemetria em tempo real para Personal Trainers com Apple Watch e Garmin"
                referrerPolicy="no-referrer"
                onError={() => setWatchImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-400">
                <Watch className="w-10 h-10" />
              </div>
            )}
          </div>

          <div className="sm:col-span-7 p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Ideia Futura</span>
                <span aria-hidden="true">·</span>
                <span>Apple Watch, Wear OS & Garmin</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-tight">
                Telemetria de Pulso dos Alunos
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Em desenvolvimento: receba as zonas de frequência cardíaca (Z1–Z5), prontidão e tempos de descanso executados pelo aluno no relógio direto no seu painel de consultoria.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">No Relógio do Aluno</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  Séries da ficha + alerta tátil
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">Painel do Personal</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  Zonas FC, pace e prontidão
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleWatchWaitlist}
              className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                profile.watchWaitlist
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Watch className="w-4 h-4" aria-hidden="true" />
              <span>
                {profile.watchWaitlist
                  ? 'Inscrito no Beta de Telemetria'
                  : 'Entrar no Beta de Telemetria'}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
