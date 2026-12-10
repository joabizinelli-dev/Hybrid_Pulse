import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Dumbbell,
  Flame,
  Footprints,
  LayoutGrid,
  Plus,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Watch,
  Zap,
} from 'lucide-react';
import { ASSETS } from '../data/initialData';
import {
  AppTab,
  ConsistencyChallenge,
  Exercise,
  LoadEntry,
  RunEntry,
  RunTerrain,
  RunType,
  StudentClient,
  UserProfile,
  WorkoutPlan,
  WorkoutPlanExercise,
} from '../types';
import {
  getAttentionRadarAlerts,
  getLoadProgressionSuggestions,
} from '../utils/trainerInsights';
import { formatPace } from './RunningView';
import { RestStopwatch } from './RestStopwatch';

interface HomeViewProps {
  profile: UserProfile;
  isTrainerMode?: boolean;
  students: StudentClient[];
  activeStudent: StudentClient;
  exercises: Exercise[];
  workoutPlans: WorkoutPlan[];
  loads: LoadEntry[];
  runs: RunEntry[];
  challenges: ConsistencyChallenge[];
  onNavigate: (tab: AppTab) => void;
  onSelectStudent: (studentId: string) => void;
  onCheckInStudent: (studentId: string) => void;
  onOpenStudentPlans: (studentId: string) => void;
  onOpenLoads: () => void;
  onOpenExerciseLoad: (exerciseId: string) => void;
  onOpenRunning: () => void;
  onOpenNewStudent: () => void;
  onQuickAddLoad: (entry: Omit<LoadEntry, 'id'>, markCheckIn: boolean) => void;
  onQuickAddRun: (entry: Omit<RunEntry, 'id'>, markCheckIn: boolean) => void;
  onQuickSaveWorkoutPlan: (plan: Omit<WorkoutPlan, 'id' | 'updatedDate'>) => void;
  onCheckInChallenge: (challengeId: string) => void;
  onToggleJoinChallenge: (challengeId: string) => void;
  onCreateChallenge: (title: string, subtitle: string, targetDays: number) => void;
  onShareChallengeAchievement: (challenge: ConsistencyChallenge) => void;
  onToggleWatchWaitlist: () => void;
  onNotify?: (message: string) => void;
}

function parseNumericFromText(text: string, fallback: number): number {
  const match = text.match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return fallback;
  const parsed = Number(match[1].replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  isTrainerMode = true,
  students,
  activeStudent,
  exercises,
  workoutPlans,
  loads,
  runs,
  challenges,
  onNavigate,
  onSelectStudent,
  onCheckInStudent,
  onOpenStudentPlans,
  onOpenLoads,
  onOpenExerciseLoad,
  onOpenRunning,
  onOpenNewStudent,
  onQuickAddLoad,
  onQuickAddRun,
  onQuickSaveWorkoutPlan,
  onCheckInChallenge,
  onToggleJoinChallenge,
  onCreateChallenge,
  onShareChallengeAchievement,
  onToggleWatchWaitlist,
  onNotify,
}) => {
  const [homeTab, setHomeTab] = useState<'overview' | 'launch'>('overview');
  const [launchMode, setLaunchMode] = useState<'strength' | 'run' | 'plan'>('strength');
  const [launchExId, setLaunchExId] = useState<string>(exercises[0]?.id || 'ex-supino-reto');
  const [launchWeight, setLaunchWeight] = useState<number>(60);
  const [launchSets, setLaunchSets] = useState<number>(4);
  const [launchReps, setLaunchReps] = useState<number>(8);
  const [launchRpe, setLaunchRpe] = useState<number>(8);
  const [launchLoadNotes, setLaunchLoadNotes] = useState<string>('');
  const [launchAutoCheckIn, setLaunchAutoCheckIn] = useState<boolean>(true);

  const [launchRunType, setLaunchRunType] = useState<RunType>('Rodagem');
  const [launchRunDist, setLaunchRunDist] = useState<number>(5);
  const [launchRunMin, setLaunchRunMin] = useState<number>(28);
  const [launchRunTerrain, setLaunchRunTerrain] = useState<RunTerrain>('Asfalto');
  const [launchRunRpe, setLaunchRunRpe] = useState<number>(7.5);
  const [launchRunNotes, setLaunchRunNotes] = useState<string>('');

  const [quickPlanTitle, setQuickPlanTitle] = useState<string>('');
  const [quickPlanFocus, setQuickPlanFocus] = useState<string>('Força + Condicionamento');
  const [quickPlanDays, setQuickPlanDays] = useState<string>('Segunda e Quinta');
  const [quickPlanRun, setQuickPlanRun] = useState<string>('');
  const [quickPlanExId, setQuickPlanExId] = useState<string>(exercises[0]?.id || 'ex-supino-reto');
  const [quickPlanExSets, setQuickPlanExSets] = useState<string>('4');
  const [quickPlanExReps, setQuickPlanExReps] = useState<string>('8–10');
  const [quickPlanExLoad, setQuickPlanExLoad] = useState<string>('RPE 8');
  const [quickPlanItems, setQuickPlanItems] = useState<WorkoutPlanExercise[]>([]);

  const [showNewChallenge, setShowNewChallenge] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newDays, setNewDays] = useState(14);
  const [imgError, setImgError] = useState(false);
  const [watchImgError, setWatchImgError] = useState(false);
  const [copiedRescueId, setCopiedRescueId] = useState<string | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);

  const activeStudentsCount = students.filter((s) => s.status === 'Ativo').length;
  const attentionStudents = students.filter((s) => s.status === 'Atenção');
  const activeStudentPlans = workoutPlans.filter(
    (wp) => wp.studentId === activeStudent.id
  );
  const activeStudentLoads = loads.filter(
    (l) => !isTrainerMode || l.studentId === activeStudent.id || !l.studentId
  );
  const activeStudentRuns = runs.filter(
    (r) => !isTrainerMode || r.studentId === activeStudent.id || !r.studentId
  );

  const prescribedQuickItems = useMemo(
    () =>
      activeStudentPlans.flatMap((wp) =>
        wp.items.map((item) => ({ planTitle: wp.title, item }))
      ),
    [activeStudentPlans]
  );

  const recentStudentActivity = useMemo(() => {
    const loadFeed = activeStudentLoads.map((l) => ({
      id: l.id,
      kind: 'Força' as const,
      title: l.exerciseName,
      detail: `${l.weightKg}kg · ${l.sets}×${l.reps} · RPE ${l.rpe}`,
      date: l.date,
    }));
    const runFeed = activeStudentRuns.map((r) => ({
      id: r.id,
      kind: 'Corrida' as const,
      title: `${r.type} (${r.terrain})`,
      detail: `${r.distanceKm.toFixed(1)} km · ${formatPace(r.distanceKm, r.durationMin)}/km · RPE ${r.rpe}`,
      date: r.date,
    }));
    return [...loadFeed, ...runFeed]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 6);
  }, [activeStudentLoads, activeStudentRuns]);

  const attentionAlerts = useMemo(
    () =>
      isTrainerMode
        ? getAttentionRadarAlerts(
            students,
            loads,
            runs,
            workoutPlans,
            todayIso,
            profile.name
          )
        : [],
    [isTrainerMode, students, loads, runs, workoutPlans, todayIso, profile.name]
  );

  const progressionSuggestions = useMemo(
    () =>
      getLoadProgressionSuggestions(
        loads,
        isTrainerMode ? activeStudent.id : undefined
      ).slice(0, 3),
    [loads, isTrainerMode, activeStudent.id]
  );

  const handleCopyRescue = async (studentId: string, msg: string) => {
    try {
      await navigator.clipboard?.writeText(msg);
      setCopiedRescueId(studentId);
      onNotify?.('Mensagem de resgate copiada! Cole no WhatsApp do aluno.');
      window.setTimeout(() => {
        setCopiedRescueId((curr) => (curr === studentId ? null : curr));
      }, 2500);
    } catch {
      onNotify?.('Não foi possível acessar a área de transferência.');
    }
  };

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

  const handleLaunchStrengthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ex = exercises.find((item) => item.id === launchExId) || exercises[0];
    if (!ex || launchWeight <= 0 || launchReps <= 0 || launchSets <= 0) return;
    onQuickAddLoad(
      {
        studentId: activeStudent.id,
        exerciseId: ex.id,
        exerciseName: ex.name,
        weightKg: launchWeight,
        reps: launchReps,
        sets: launchSets,
        rpe: launchRpe,
        notes: launchLoadNotes.trim() || undefined,
        date: todayIso,
      },
      launchAutoCheckIn
    );
    setLaunchLoadNotes('');
  };

  const handleInstantLaunchPrescribedItem = (item: WorkoutPlanExercise) => {
    const matchedEx =
      exercises.find((e) => e.id === item.exerciseId) ||
      exercises.find((e) => e.name.toLowerCase() === item.name.toLowerCase());
    const parsedWeight = parseNumericFromText(item.loadTarget, 20);
    const parsedSets = Math.max(1, Math.round(parseNumericFromText(item.sets, 3)));
    const parsedReps = Math.max(1, Math.round(parseNumericFromText(item.reps, 10)));

    onQuickAddLoad(
      {
        studentId: activeStudent.id,
        exerciseId: matchedEx?.id || item.exerciseId || `custom-${item.id}`,
        exerciseName: item.name,
        weightKg: parsedWeight,
        reps: parsedReps,
        sets: parsedSets,
        rpe: 8,
        notes: `Lançamento rápido da ficha (${item.loadTarget})`,
        date: todayIso,
      },
      true
    );
  };

  const handlePrefillPrescribedItem = (item: WorkoutPlanExercise) => {
    const matchedEx =
      exercises.find((e) => e.id === item.exerciseId) ||
      exercises.find((e) => e.name.toLowerCase() === item.name.toLowerCase());
    if (matchedEx) setLaunchExId(matchedEx.id);
    setLaunchWeight(parseNumericFromText(item.loadTarget, 20));
    setLaunchSets(Math.max(1, Math.round(parseNumericFromText(item.sets, 3))));
    setLaunchReps(Math.max(1, Math.round(parseNumericFromText(item.reps, 10))));
    setLaunchLoadNotes(item.notes || '');
  };

  const handleLaunchRunSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (launchRunDist <= 0 || launchRunMin <= 0) return;
    onQuickAddRun(
      {
        studentId: activeStudent.id,
        type: launchRunType,
        distanceKm: launchRunDist,
        durationMin: launchRunMin,
        terrain: launchRunTerrain,
        rpe: launchRunRpe,
        notes: launchRunNotes.trim() || undefined,
        date: todayIso,
      },
      launchAutoCheckIn
    );
    setLaunchRunNotes('');
  };

  const handleAddQuickPlanExercise = () => {
    const ex = exercises.find((item) => item.id === quickPlanExId);
    if (!ex) return;
    setQuickPlanItems((prev) => [
      ...prev,
      {
        id: `qpi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        exerciseId: ex.id,
        name: ex.name,
        sets: quickPlanExSets.trim() || '4',
        reps: quickPlanExReps.trim() || '8–10',
        restSec: 90,
        loadTarget: quickPlanExLoad.trim() || 'RPE 8',
      },
    ]);
  };

  const handleQuickPlanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title =
      quickPlanTitle.trim() ||
      `Treino ${String.fromCharCode(65 + activeStudentPlans.length)} · ${activeStudent.goal}`;
    if (quickPlanItems.length === 0 && !quickPlanRun.trim()) {
      onNotify?.('Adicione pelo menos 1 exercício ou prescrição de corrida.');
      return;
    }
    onQuickSaveWorkoutPlan({
      studentId: activeStudent.id,
      title,
      focus: quickPlanFocus.trim() || activeStudent.goal,
      daySchedule: quickPlanDays.trim() || '2x na semana',
      items: quickPlanItems,
      runPrescription: quickPlanRun.trim() || undefined,
    });
    setQuickPlanTitle('');
    setQuickPlanRun('');
    setQuickPlanItems([]);
  };

  return (
    <div className="space-y-6">
      {/* Home Tab Bar (Trainer Mode: Overview vs Quick Workout Launcher per Student) */}
      {isTrainerMode && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] self-start">
            <button
              type="button"
              onClick={() => setHomeTab('overview')}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap border ${
                homeTab === 'overview'
                  ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border-[#06B6D4]/70 shadow-sm'
                  : 'border-transparent text-[#4A626D] dark:text-[#8FA3AD]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
              <span>Visão Geral</span>
            </button>
            <button
              type="button"
              onClick={() => setHomeTab('launch')}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap border ${
                homeTab === 'launch'
                  ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border-[#06B6D4]/70 shadow-sm'
                  : 'border-transparent text-[#4A626D] dark:text-[#8FA3AD]'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
              <span>Lançar Treino p/ Aluno</span>
            </button>
          </div>

          {homeTab === 'launch' && (
            <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
              Lançando para:{' '}
              <strong className="text-slate-900 dark:text-white">{activeStudent.name}</strong>
            </p>
          )}
        </div>
      )}

      {isTrainerMode && homeTab === 'launch' ? (
        <section className="space-y-5" aria-label="Lançar Treino Rápido por Aluno">
          {/* Per-Student Tabs */}
          <div className="p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                  Lançar Treino Rápido por Aluno
                </h1>
                <p className="text-xs sm:text-sm text-[#4A626D] dark:text-[#8FA3AD]">
                  Escolha o aluno abaixo para registrar a sessão de hoje em 1 clique ou prescrever uma nova ficha na hora.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenNewStudent}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5 hover:border-[#06B6D4] self-start whitespace-nowrap transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                <span>Novo Aluno</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-1" role="tablist" aria-label="Abas de alunos">
              {students.map((st) => {
                const isSelected = st.id === activeStudent.id;
                const checkedToday = st.lastCheckInDate === todayIso;
                return (
                  <button
                    key={st.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => onSelectStudent(st.id)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left inline-flex items-center gap-2.5 transition-colors ${
                      isSelected
                        ? 'border-[#06B6D4] bg-[#06B6D4]/15 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-slate-900 dark:text-white hover:border-[#06B6D4]/60'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg font-display font-bold text-xs flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#06B6D4] text-[#0A0F12]'
                          : 'bg-slate-200 dark:bg-[#132026] text-slate-900 dark:text-white'
                      }`}
                    >
                      {st.initials}
                    </span>
                    <span className="text-xs font-semibold whitespace-nowrap">{st.name}</span>
                    <span
                      className={`text-[11px] font-mono-tabular whitespace-nowrap ${
                        checkedToday
                          ? 'text-[#00A854] dark:text-[#00E676]'
                          : isSelected
                            ? 'text-[#06B6D4]'
                            : 'text-[#4A626D] dark:text-[#8FA3AD]'
                      }`}
                    >
                      {checkedToday ? '· OK hoje' : `· ${st.streakDays}d`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Launcher Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Launcher Workspace */}
            <div className="lg:col-span-8 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
                  <button
                    type="button"
                    onClick={() => setLaunchMode('strength')}
                    className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap border ${
                      launchMode === 'strength'
                        ? 'bg-white dark:bg-[#132026] text-slate-900 dark:text-white border-[#06B6D4]/70 shadow-sm'
                        : 'border-transparent text-[#4A626D] dark:text-[#8FA3AD]'
                    }`}
                  >
                    <Dumbbell className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                    <span>Força & Carga</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLaunchMode('run')}
                    className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap border ${
                      launchMode === 'run'
                        ? 'bg-white dark:bg-[#132026] text-slate-900 dark:text-white border-[#06B6D4]/70 shadow-sm'
                        : 'border-transparent text-[#4A626D] dark:text-[#8FA3AD]'
                    }`}
                  >
                    <Footprints className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                    <span>Corrida</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLaunchMode('plan')}
                    className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap border ${
                      launchMode === 'plan'
                        ? 'bg-white dark:bg-[#132026] text-slate-900 dark:text-white border-[#06B6D4]/70 shadow-sm'
                        : 'border-transparent text-[#4A626D] dark:text-[#8FA3AD]'
                    }`}
                  >
                    <ClipboardList className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                    <span>Nova Ficha Rápida</span>
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[#4A626D] dark:text-[#8FA3AD] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={launchAutoCheckIn}
                    onChange={(e) => setLaunchAutoCheckIn(e.target.checked)}
                    className="w-4 h-4 accent-[#06B6D4] rounded"
                  />
                  <span>Marcar check-in de hoje</span>
                </label>
              </div>

              {launchMode === 'strength' && (
                <div className="space-y-5">
                  {prescribedQuickItems.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Atalhos da Ficha de {activeStudent.name.split(' ')[0]} (1 clique)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {prescribedQuickItems.slice(0, 6).map(({ planTitle, item }) => (
                          <div
                            key={item.id}
                            className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] flex flex-col justify-between gap-2.5"
                          >
                            <div>
                              <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD] truncate">
                                {planTitle}
                              </p>
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {item.name}
                              </p>
                              <p className="text-[11px] font-mono-tabular text-[#4A626D] dark:text-[#8FA3AD] mt-0.5">
                                {item.sets}×{item.reps} · <span className="text-[#06B6D4]">{item.loadTarget}</span>
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleInstantLaunchPrescribedItem(item)}
                                className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                              >
                                <Zap className="w-3 h-3" aria-hidden="true" />
                                <span>Lançar Agora</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePrefillPrescribedItem(item)}
                                className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#06B6D4] transition-colors"
                              >
                                Ajustar
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={handleLaunchStrengthSubmit}
                    className="space-y-4 pt-2 border-t border-slate-200 dark:border-[#1E333D]"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Lançamento Personalizado de Carga
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-6 space-y-1">
                        <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                          Exercício
                        </label>
                        <select
                          value={launchExId}
                          onChange={(e) => setLaunchExId(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
                        >
                          {exercises.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                          Carga (kg)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={500}
                          step="0.5"
                          required
                          value={launchWeight}
                          onChange={(e) => setLaunchWeight(Number(e.target.value))}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                          Séries
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          required
                          value={launchSets}
                          onChange={(e) => setLaunchSets(Number(e.target.value))}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                          Reps
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          required
                          value={launchReps}
                          onChange={(e) => setLaunchReps(Number(e.target.value))}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-3 space-y-1">
                        <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                          RPE (5–10)
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={10}
                          step="0.5"
                          required
                          value={launchRpe}
                          onChange={(e) => setLaunchRpe(Number(e.target.value))}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-5 space-y-1">
                        <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                          Observação rápida (opcional)
                        </label>
                        <input
                          type="text"
                          maxLength={100}
                          value={launchLoadNotes}
                          onChange={(e) => setLaunchLoadNotes(e.target.value)}
                          placeholder="Ex: Boa cadência, subir +2kg na próxima"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <button
                          type="submit"
                          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                        >
                          <Zap className="w-4 h-4" aria-hidden="true" />
                          <span>Lançar p/ {activeStudent.name.split(' ')[0]}</span>
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {launchMode === 'run' && (
                <form onSubmit={handleLaunchRunSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        Tipo de treino
                      </label>
                      <select
                        value={launchRunType}
                        onChange={(e) => setLaunchRunType(e.target.value as RunType)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
                      >
                        <option value="Rodagem">Rodagem (Z2)</option>
                        <option value="Intervalado">Intervalado</option>
                        <option value="Tempo Run">Tempo Run</option>
                        <option value="Longão">Longão</option>
                        <option value="Prova">Prova</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        Distância (km)
                      </label>
                      <input
                        type="number"
                        min={0.4}
                        max={100}
                        step="0.1"
                        required
                        value={launchRunDist}
                        onChange={(e) => setLaunchRunDist(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        Duração (min)
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={480}
                        step="0.5"
                        required
                        value={launchRunMin}
                        onChange={(e) => setLaunchRunMin(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-4 space-y-1">
                      <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        Terreno
                      </label>
                      <select
                        value={launchRunTerrain}
                        onChange={(e) => setLaunchRunTerrain(e.target.value as RunTerrain)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
                      >
                        <option value="Asfalto">Asfalto</option>
                        <option value="Esteira">Esteira</option>
                        <option value="Parque / Terra">Parque / Terra</option>
                        <option value="Pista">Pista</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        RPE
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={10}
                        step="0.5"
                        required
                        value={launchRunRpe}
                        onChange={(e) => setLaunchRunRpe(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-6 space-y-1">
                      <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        Observação (Pace est.:{' '}
                        <span className="font-mono-tabular font-semibold text-[#00A854] dark:text-[#00E676]">
                          {formatPace(launchRunDist, launchRunMin)}/km
                        </span>
                        )
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={launchRunNotes}
                        onChange={(e) => setLaunchRunNotes(e.target.value)}
                        placeholder="Ex: FC controlada em Z2"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                    >
                      <Footprints className="w-4 h-4" aria-hidden="true" />
                      <span>Lançar Corrida p/ {activeStudent.name.split(' ')[0]}</span>
                    </button>
                  </div>
                </form>
              )}

              {launchMode === 'plan' && (
                <form onSubmit={handleQuickPlanSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        Título da ficha
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={quickPlanTitle}
                        onChange={(e) => setQuickPlanTitle(e.target.value)}
                        placeholder={`Treino ${String.fromCharCode(65 + activeStudentPlans.length)} · ${activeStudent.goal}`}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        Foco
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={quickPlanFocus}
                        onChange={(e) => setQuickPlanFocus(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        Dias
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={quickPlanDays}
                        onChange={(e) => setQuickPlanDays(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-5 space-y-1">
                        <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Exercício</label>
                        <select
                          value={quickPlanExId}
                          onChange={(e) => setQuickPlanExId(e.target.value)}
                          className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs text-slate-900 dark:text-white"
                        >
                          {exercises.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Séries</label>
                        <input
                          type="text"
                          value={quickPlanExSets}
                          onChange={(e) => setQuickPlanExSets(e.target.value)}
                          className="w-full min-h-[40px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs font-mono-tabular text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Reps</label>
                        <input
                          type="text"
                          value={quickPlanExReps}
                          onChange={(e) => setQuickPlanExReps(e.target.value)}
                          className="w-full min-h-[40px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs font-mono-tabular text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-3 flex items-end gap-2">
                        <div className="flex-1 space-y-1">
                          <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Carga</label>
                          <input
                            type="text"
                            value={quickPlanExLoad}
                            onChange={(e) => setQuickPlanExLoad(e.target.value)}
                            className="w-full min-h-[40px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleAddQuickPlanExercise}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-[#06B6D4]/60 hover:border-[#06B6D4] text-slate-900 dark:text-white text-xs font-semibold whitespace-nowrap transition-colors"
                        >
                          + Incluir
                        </button>
                      </div>
                    </div>

                    {quickPlanItems.length > 0 && (
                      <div className="divide-y divide-slate-200 dark:divide-[#1E333D]">
                        {quickPlanItems.map((it, idx) => (
                          <div
                            key={it.id}
                            className="py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-slate-900 dark:text-white font-medium truncate">
                              {idx + 1}. {it.name} ·{' '}
                              <span className="font-mono-tabular text-[#4A626D] dark:text-[#8FA3AD]">
                                {it.sets}×{it.reps} · <span className="text-[#06B6D4]">{it.loadTarget}</span>
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setQuickPlanItems((prev) => prev.filter((x) => x.id !== it.id))
                              }
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center text-[#8FA3AD] hover:text-rose-500"
                              aria-label={`Remover ${it.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 items-end">
                    <div className="flex-1 w-full space-y-1">
                      <label className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        Cardio / Corrida prescrita (opcional)
                      </label>
                      <input
                        type="text"
                        maxLength={180}
                        value={quickPlanRun}
                        onChange={(e) => setQuickPlanRun(e.target.value)}
                        placeholder="Ex: 5 km Z2 (pace 5:45/km)"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                      />
                    </div>
                    <button
                      type="submit"
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                    >
                      <ClipboardList className="w-4 h-4" aria-hidden="true" />
                      <span>Publicar Ficha p/ {activeStudent.name.split(' ')[0]}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Right Companion Summary */}
            <div className="lg:col-span-4 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#06B6D4]/15 border border-[#06B6D4]/50 text-[#06B6D4] font-display font-bold text-base flex items-center justify-center shrink-0">
                    {activeStudent.initials}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                      {activeStudent.name}
                    </h2>
                    <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] truncate">
                      {activeStudent.goal} · {activeStudent.streakDays}d sequência
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={activeStudent.lastCheckInDate === todayIso}
                  onClick={() => onCheckInStudent(activeStudent.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeStudent.lastCheckInDate === todayIso
                      ? 'border-[#00E676]/40 bg-[#00E676]/15 text-[#00A854] dark:text-[#00E676]'
                      : 'border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-slate-800 dark:text-white hover:border-[#06B6D4]'
                  }`}
                >
                  {activeStudent.lastCheckInDate === todayIso ? 'Check-in OK' : 'Check-in Hoje'}
                </button>
              </div>

              {activeStudent.restrictions && (
                <p className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{activeStudent.restrictions}</span>
                </p>
              )}

              <RestStopwatch compact />

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1E333D]">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Últimos lançamentos de {activeStudent.name.split(' ')[0]}
                </p>
                {recentStudentActivity.length === 0 ? (
                  <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                    Nenhum treino registrado ainda para este aluno.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-[#1E333D]">
                    {recentStudentActivity.map((act) => (
                      <div key={act.id} className="py-2 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {act.title}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[#4A626D] dark:text-[#8FA3AD] shrink-0">
                            {act.date}
                          </span>
                        </div>
                        <p className="font-mono-tabular text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">
                          <span className="text-[#06B6D4]">{act.kind}</span> · {act.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenStudentPlans(activeStudent.id)}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-xs font-semibold text-slate-800 dark:text-white hover:border-[#06B6D4] transition-colors"
                >
                  Ver Fichas ({activeStudentPlans.length})
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('coach')}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border border-[#06B6D4]/60 bg-slate-50 dark:bg-[#0A0F12] text-slate-900 dark:text-white text-xs font-semibold hover:border-[#06B6D4] transition-colors"
                >
                  Copiloto IA
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-8">
      {/* Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 relative overflow-hidden rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-[#0A0F12] min-h-[290px] sm:min-h-[340px] flex flex-col justify-end">
          {!imgError ? (
            <img
              src={ASSETS.heroAthlete}
              alt="Personal trainer acompanhando treino híbrido no Hybrid Pulse"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#132026] via-[#0A0F12] to-[#06B6D4]/20" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0F12]/95 via-[#0A0F12]/55 to-[#0A0F12]/20" />

          <div className="relative z-10 p-6 sm:p-8 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#8FA3AD]">
              <span className="text-[#06B6D4] font-semibold">
                {isTrainerMode ? 'Painel do Personal Trainer' : 'Plano Pessoas Normais'}
              </span>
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

            <p className="text-sm text-[#8FA3AD] max-w-lg leading-relaxed">
              {isTrainerMode
                ? 'Gerencie sua carteira de alunos, prescreva treinos de força + corrida prontos para WhatsApp e acompanhe a evolução de carga de cada cliente.'
                : 'Registre suas cargas, controle suas zonas de corrida, consulte o Personal de IA e evolua sua constância em qualquer dispositivo.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isTrainerMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => setHomeTab('launch')}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-sm font-bold inline-flex items-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap"
                  >
                    <Zap className="w-4 h-4" aria-hidden="true" />
                    <span>Lançar Treino Rápido</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('students')}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#132026]/85 hover:bg-[#132026] border border-[#1E333D] hover:border-[#06B6D4] backdrop-blur-md text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Users className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
                    <span>Alunos & Fichas</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('training')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-sm font-bold inline-flex items-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  <Dumbbell className="w-4 h-4" aria-hidden="true" />
                  <span>Biblioteca & Treinos</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('coach')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#132026]/85 hover:bg-[#132026] border border-[#1E333D] hover:border-[#06B6D4] backdrop-blur-md text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
                <span>{isTrainerMode ? 'Copiloto IA' : 'Personal IA'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenLoads}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#132026]/85 hover:bg-[#132026] border border-[#1E333D] hover:border-[#06B6D4] backdrop-blur-md text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <TrendingUp className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
                <span>Cargas</span>
              </button>
              <button
                type="button"
                onClick={onOpenRunning}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#132026]/85 hover:bg-[#132026] border border-[#1E333D] hover:border-[#06B6D4] backdrop-blur-md text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Footprints className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
                <span>Corrida</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Companion Card */}
        <div className="lg:col-span-4 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] p-6 flex flex-col justify-between space-y-5">
          {isTrainerMode ? (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                  <span>Aluno em Foco</span>
                  <span className="font-semibold text-[#06B6D4]">{activeStudent.status}</span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#06B6D4]/15 border border-[#06B6D4]/50 text-[#06B6D4] font-display text-lg font-bold flex items-center justify-center shrink-0">
                    {activeStudent.initials}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-tight truncate">
                      {activeStudent.name}
                    </h2>
                    <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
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
                  <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed">
                    Sem restrições articulares registradas. Pronto para progressão conforme periodização.
                  </p>
                )}
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-[#1E333D] text-xs text-[#4A626D] dark:text-[#8FA3AD]">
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
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-[#06B6D4]/60 hover:border-[#06B6D4] text-slate-900 dark:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ClipboardList className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
                  <span>Abrir Fichas de {activeStudent.name.split(' ')[0]}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                  <span>Seu Perfil</span>
                  <span className="font-semibold text-[#06B6D4]">Uso Individual</span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#06B6D4]/15 border border-[#06B6D4]/50 text-[#06B6D4] font-display text-lg font-bold flex items-center justify-center shrink-0">
                    {profile.initials}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-tight truncate">
                      {profile.name}
                    </h2>
                    <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                      {profile.goal} · {profile.level}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed">
                  Acompanhe suas cargas progressivas, estime seu 1RM e combine musculação com corrida sem sobrecarga.
                </p>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-[#1E333D] text-xs text-[#4A626D] dark:text-[#8FA3AD]">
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
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-[#06B6D4]/60 hover:border-[#06B6D4] text-slate-900 dark:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <TrendingUp className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
                  <span>Registrar Carga de Hoje</span>
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section aria-label="Resumo de métricas" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026]">
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
            {isTrainerMode ? 'Alunos Ativos' : 'Sessões de Força'}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {isTrainerMode ? (
              <>
                {activeStudentsCount}{' '}
                <span className="text-sm font-normal text-[#4A626D] dark:text-[#8FA3AD]">/ {students.length}</span>
              </>
            ) : (
              loads.length
            )}
          </p>
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] truncate mt-0.5">
            {isTrainerMode
              ? attentionStudents.length > 0
                ? `${attentionStudents.length} precisa(m) de ajuste`
                : 'Carteira em dia'
              : 'Histórico com estimativa de 1RM'}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026]">
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
            {isTrainerMode ? 'Fichas Prescritas' : 'Meta Semanal Corrida'}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {isTrainerMode ? workoutPlans.length : `${activeStudent.weeklyRunGoalKm} km`}
          </p>
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] truncate mt-0.5">
            {isTrainerMode ? 'Prontas para envio no WhatsApp' : 'Planejamento aeróbico ativo'}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026]">
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
            {isTrainerMode ? 'Volume Total da Turma' : 'Volume Levantado'}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {(totalVolumeKg / 1000).toFixed(1)}{' '}
            <span className="text-sm font-normal text-[#4A626D] dark:text-[#8FA3AD]">ton</span>
          </p>
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] truncate mt-0.5">
            {loads.length} sessões registradas
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026]">
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">Corrida na Semana</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {weeklyRunKm.toFixed(1)}{' '}
            <span className="text-sm font-normal text-[#4A626D] dark:text-[#8FA3AD]">km</span>
          </p>
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] truncate mt-0.5">
            {bestRun
              ? `Melhor pace ${formatPace(bestRun.distanceKm, bestRun.durationMin)}/km`
              : 'Sem corridas'}
          </p>
        </div>
      </section>

      {/* Attention & Churn Radar (Trainer plan only) */}
      {isTrainerMode && (
        <section className="space-y-3" aria-label="Radar de Atenção e Retenção">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-[#06B6D4]" aria-hidden="true" />
                <span>Radar de Atenção & Retenção</span>
              </h2>
              <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD]">
                Detecta alunos sem check-in há 4+ dias, com esforço máximo (RPE 9.5+) ou sem ficha ativa.
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[#06B6D4]">
              {attentionAlerts.length}{' '}
              {attentionAlerts.length === 1 ? 'alerta ativo' : 'alertas ativos'}
            </span>
          </div>

          {attentionAlerts.length === 0 ? (
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] flex items-center gap-3 text-sm text-[#00A854] dark:text-[#00E676]">
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                Carteira 100% em dia: nenhum aluno com atraso de check-in ou alerta de sobrecarga hoje.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {attentionAlerts.map((alert) => {
                const checkedToday = alert.student.lastCheckInDate === todayIso;
                const isCopied = copiedRescueId === alert.student.id;
                return (
                  <div
                    key={alert.student.id}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-display font-bold text-sm flex items-center justify-center shrink-0">
                            {alert.student.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="text-base font-bold text-slate-900 dark:text-white truncate">
                              {alert.student.name}
                            </p>
                            <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] truncate">
                              {alert.student.goal} · {alert.student.streakDays}d sequência
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-xs font-semibold whitespace-nowrap ${
                            alert.severity === 'high'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[#06B6D4]'
                          }`}
                        >
                          {alert.severity === 'high' ? 'Prioridade alta' : 'Acompanhar'}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                        {alert.reasons.join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={checkedToday}
                        onClick={() => onCheckInStudent(alert.student.id)}
                        className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          checkedToday
                            ? 'border-[#00E676]/40 bg-[#00E676]/15 text-[#00A854] dark:text-[#00E676]'
                            : 'border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-slate-700 dark:text-white hover:border-[#06B6D4]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{checkedToday ? 'Check-in OK' : 'Check-in Hoje'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyRescue(alert.student.id, alert.whatsappMessage)
                        }
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Resgate Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copiar Resgate WhatsApp</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenStudentPlans(alert.student.id)}
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#06B6D4] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <ClipboardList className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                        <span>Ajustar Ficha</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Automatic Load Progression Suggestions */}
      {progressionSuggestions.length > 0 && (
        <section className="space-y-3" aria-label="Sugestões Automáticas de Progressão">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {isTrainerMode
                  ? `Progressão Sugerida · ${activeStudent.name.split(' ')[0]}`
                  : 'Motor de Progressão Automática'}
              </h2>
              <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD]">
                Cálculo de dupla progressão e 1RM estimado com base no esforço (RPE) das últimas sessões.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenLoads}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5 hover:border-[#06B6D4] self-start whitespace-nowrap transition-colors"
            >
              <TrendingUp className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
              <span>Ver Histórico Completo</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {progressionSuggestions.map((sug) => (
              <div
                key={sug.exerciseId}
                className="p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] flex flex-col justify-between space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        sug.action === 'increase'
                          ? 'text-[#00A854] dark:text-[#00E676]'
                          : sug.action === 'deload'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-[#06B6D4]'
                      }`}
                    >
                      {sug.deltaLabel}
                    </span>
                    <span className="font-mono-tabular text-[#4A626D] dark:text-[#8FA3AD]">
                      1RM est. {sug.latestE1RM} kg
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {sug.exerciseName}
                  </h3>
                  <p className="text-xs font-mono-tabular text-[#4A626D] dark:text-[#8FA3AD]">
                    Última: {sug.latestWeightKg} kg × {sug.latestReps} reps · RPE {sug.latestRpe}
                  </p>
                  <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed pt-1">
                    {sug.reason}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-[#1E333D] flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="text-[#4A626D] dark:text-[#8FA3AD]">Próximo alvo: </span>
                    <span className="font-mono-tabular font-bold text-[#06B6D4]">
                      {sug.suggestedWeightKg} kg
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenExerciseLoad(sug.exerciseId)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-[#06B6D4]/60 hover:border-[#06B6D4] text-slate-900 dark:text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Registrar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick Roster Strip (Trainer plan only) */}
      {isTrainerMode && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Carteira Rápida de Alunos
              </h2>
              <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD]">
                Toque em um aluno para alternar gráficos de carga, corrida, nutrição e Copiloto IA.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNewStudent}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2 hover:border-[#06B6D4] whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
              <span>Novo Aluno</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {students.map((st) => {
              const isSelected = st.id === activeStudent.id;
              return (
                <div
                  key={st.id}
                  className={`p-4 rounded-2xl border transition-colors flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'border-[#06B6D4] bg-white dark:bg-[#132026]'
                      : 'border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] hover:border-[#06B6D4]/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectStudent(st.id)}
                    className="w-full text-left flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl font-display font-bold text-sm flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? 'bg-[#06B6D4]/15 border-[#06B6D4] text-[#06B6D4]'
                            : 'bg-slate-100 dark:bg-[#0A0F12] border-slate-200 dark:border-[#1E333D] text-slate-900 dark:text-white'
                        }`}
                      >
                        {st.initials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {st.name}
                        </p>
                        <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] truncate">
                          {st.goal} · {st.streakDays}d sequência
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        isSelected
                          ? 'text-[#06B6D4]'
                          : st.status === 'Atenção'
                            ? 'text-amber-600 dark:text-amber-400'
                            : st.status === 'Ativo'
                              ? 'text-[#00A854] dark:text-[#00E676]'
                              : 'text-[#4A626D] dark:text-[#8FA3AD]'
                      }`}
                    >
                      {isSelected ? 'Em foco' : st.status}
                    </span>
                  </button>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#1E333D]">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectStudent(st.id);
                        setHomeTab('launch');
                      }}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-[#06B6D4]/60 hover:border-[#06B6D4] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Zap className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                      <span>Lançar Treino</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenStudentPlans(st.id)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#06B6D4] whitespace-nowrap transition-colors"
                    >
                      Fichas
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Consistency Challenges */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {isTrainerMode ? 'Desafios de Adesão da Turma' : 'Meus Desafios de Constância'}
            </h2>
            <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD]">
              {isTrainerMode
                ? 'Acompanhe metas coletivas de constância para engajar seus alunos e compartilhar marcos na comunidade.'
                : 'Mantenha sua sequência diária de força e corrida e compartilhe suas conquistas na comunidade.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewChallenge((v) => !v)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2 hover:border-[#06B6D4] transition-colors self-start whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
            <span>{isTrainerMode ? 'Criar Desafio da Turma' : 'Criar Desafio Pessoal'}</span>
          </button>
        </div>

        {showNewChallenge && (
          <form
            onSubmit={handleCreateSubmit}
            className="p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
          >
            <div className="sm:col-span-4 space-y-1.5">
              <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                Nome do desafio
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ex: Turma 15 Dias Sem Faltar"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
              />
            </div>
            <div className="sm:col-span-5 space-y-1.5">
              <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                Regra diária
              </label>
              <input
                type="text"
                maxLength={100}
                value={newSubtitle}
                onChange={(e) => setNewSubtitle(e.target.value)}
                placeholder="Ex: Entregar ficha do dia ou 4km Z2"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
              />
            </div>
            <div className="sm:col-span-3 flex items-center gap-2">
              <div className="w-24 space-y-1.5">
                <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                  Dias
                </label>
                <input
                  type="number"
                  min={7}
                  max={90}
                  value={newDays}
                  onChange={(e) => setNewDays(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-sm font-bold transition-colors whitespace-nowrap mt-5"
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
                className="p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                    <span className="text-[#06B6D4] font-medium">{ch.category}</span>
                    <span className="font-mono-tabular">
                      {ch.participants.toLocaleString('pt-BR')} participantes
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {ch.title}
                  </h3>
                  <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed">
                    {ch.subtitle}
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                        Progresso · {ch.rewardBadge}
                      </span>
                      <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                        {ch.completedDays}/{ch.targetDays} dias ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-[#0A0F12] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#06B6D4] transition-all duration-300"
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
                          className={`flex-1 min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                            completed
                              ? 'bg-[#00E676]/15 border border-[#00E676]/40 text-[#00A854] dark:text-[#00E676]'
                              : checkedToday
                                ? 'bg-slate-100 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-[#4A626D] dark:text-[#8FA3AD]'
                                : 'bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12]'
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
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-[#4A626D] dark:text-[#8FA3AD] hover:border-[#06B6D4] hover:text-[#06B6D4] transition-colors"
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
                        className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:border-[#06B6D4] transition-colors"
                      >
                        <Flame className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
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
        <div className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#06B6D4]">
              {isTrainerMode ? 'Atalhos do Personal' : 'Seus Atalhos de Treino'}
            </p>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {isTrainerMode ? 'Fluxo Rápido de Atendimento' : 'Acesso Rápido'}
            </h2>
            <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD]">
              {isTrainerMode
                ? 'Acesse a biblioteca para prescrever, atualize cargas e pace ou consulte o Copiloto IA.'
                : 'Registre suas séries de força, acompanhe zonas de pace ou consulte o Personal IA.'}
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#1E333D]">
            <button
              type="button"
              onClick={onOpenRunning}
              className="w-full min-h-[56px] py-3 flex items-center justify-between text-left group"
            >
              <div className="flex items-center gap-3">
                <Footprints className="w-5 h-5 text-[#06B6D4]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isTrainerMode
                      ? `Corrida & Zonas de Pace (${activeStudent.name.split(' ')[0]})`
                      : 'Minha Corrida & Zonas de Pace'}
                  </p>
                  <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                    Zonas Z1–Z4, predição 5K/10K/21K e análise híbrida
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#8FA3AD] group-hover:text-[#06B6D4] group-hover:translate-x-0.5 transition-all" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('training')}
              className="w-full min-h-[56px] py-3 flex items-center justify-between text-left group"
            >
              <div className="flex items-center gap-3">
                <Dumbbell className="w-5 h-5 text-[#06B6D4]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Biblioteca Técnica & Cargas
                  </p>
                  <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                    {isTrainerMode
                      ? 'Prescrição direta para ficha e projeção de 1RM em 12 semanas'
                      : 'Guias biomecânicos e projeção de 1RM em 12 semanas'}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#8FA3AD] group-hover:text-[#06B6D4] group-hover:translate-x-0.5 transition-all" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="w-full min-h-[56px] py-3 flex items-center justify-between text-left group"
            >
              <div className="flex items-center gap-3">
                <Share2 className="w-5 h-5 text-[#06B6D4]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isTrainerMode ? 'Comunidade & Chat da Equipe' : 'Comunidade & Chat'}
                  </p>
                  <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                    {isTrainerMode
                      ? 'Feed de PRs dos alunos, check-ins e chat na nuvem'
                      : 'Feed de recordes, check-ins e chat na nuvem'}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#8FA3AD] group-hover:text-[#06B6D4] group-hover:translate-x-0.5 transition-all" />
            </button>
          </div>
        </div>

        {/* Future Smartwatch Telemetry for Trainers */}
        <div className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] overflow-hidden grid grid-cols-1 sm:grid-cols-12">
          <div className="sm:col-span-5 relative min-h-[200px] bg-[#0A0F12]">
            {!watchImgError ? (
              <img
                src={ASSETS.wearableWatch}
                alt="Conceito de telemetria em tempo real para Personal Trainers com Apple Watch e Garmin"
                referrerPolicy="no-referrer"
                onError={() => setWatchImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#0A0F12] text-[#06B6D4]">
                <Watch className="w-10 h-10" />
              </div>
            )}
          </div>

          <div className="sm:col-span-7 p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                <span className="text-[#06B6D4] font-semibold">Ideia Futura</span>
                <span aria-hidden="true">·</span>
                <span>Apple Watch, Wear OS & Garmin</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-tight">
                {isTrainerMode ? 'Telemetria de Pulso dos Alunos' : 'Telemetria de Pulso no Relógio'}
              </h2>
              <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed">
                {isTrainerMode
                  ? 'Em desenvolvimento: receba as zonas de frequência cardíaca (Z1–Z5), prontidão e tempos de descanso executados pelo aluno no relógio direto no seu painel de consultoria.'
                  : 'Em desenvolvimento: sincronize suas zonas de frequência cardíaca (Z1–Z5), intervalos de descanso e pace diretamente com Apple Watch, Wear OS e Garmin.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
                <p className="text-[#4A626D] dark:text-[#8FA3AD]">
                  {isTrainerMode ? 'No Relógio do Aluno' : 'No Seu Relógio'}
                </p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  Séries da ficha + alerta tátil
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
                <p className="text-[#4A626D] dark:text-[#8FA3AD]">
                  {isTrainerMode ? 'Painel do Personal' : 'No Seu Histórico'}
                </p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  Zonas FC, pace e prontidão
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleWatchWaitlist}
              className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap border ${
                profile.watchWaitlist
                  ? 'bg-[#00E676]/15 text-[#00A854] dark:text-[#00E676] border-[#00E676]/40'
                  : 'bg-slate-50 dark:bg-[#0A0F12] border-slate-200 dark:border-[#1E333D] hover:border-[#06B6D4] text-slate-900 dark:text-white'
              }`}
            >
              <Watch className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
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
      )}
    </div>
  );
};
