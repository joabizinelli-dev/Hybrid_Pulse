import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Dumbbell,
  Edit3,
  FileBarChart2,
  Footprints,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  Exercise,
  LoadEntry,
  RunEntry,
  StudentClient,
  StudentStatus,
  UserProfile,
  WorkoutPlan,
  WorkoutPlanExercise,
} from '../types';
import {
  buildMonthlyReportData,
  formatMonthlyReportWhatsApp,
} from '../utils/trainerInsights';
import { RestStopwatch } from './RestStopwatch';

interface StudentsAndPlansViewProps {
  isTrainerMode?: boolean;
  trainerProfile: Pick<UserProfile, 'name' | 'cref'>;
  students: StudentClient[];
  activeStudent: StudentClient;
  workoutPlans: WorkoutPlan[];
  exercises: Exercise[];
  loads: LoadEntry[];
  runs: RunEntry[];
  openCreateStudentForm?: boolean;
  openPlansTrigger?: number;
  onClearOpenCreateStudentForm?: () => void;
  onSelectStudent: (studentId: string) => void;
  onSaveStudent: (
    student: Omit<StudentClient, 'id' | 'initials' | 'streakDays' | 'lastCheckInDate'>,
    editingId?: string
  ) => void;
  onCheckInStudent: (studentId: string) => void;
  onDeleteStudent: (studentId: string) => void;
  onSaveWorkoutPlan: (
    plan: Omit<WorkoutPlan, 'id' | 'updatedDate'>,
    editingId?: string
  ) => void;
  onDeleteWorkoutPlan: (planId: string) => void;
  onCopyWorkoutForWhatsApp: (plan: WorkoutPlan, student: StudentClient) => void;
  onOpenStudentLoads: () => void;
  onOpenStudentRuns: () => void;
  onAskCoachForStudent: (prompt: string) => void;
  onNotify?: (message: string) => void;
}

interface AIAdjustedPlanResult {
  rationale: string;
  title: string;
  focus: string;
  daySchedule: string;
  runPrescription?: string;
  notes?: string;
  items: Array<{
    name: string;
    sets: string;
    reps: string;
    restSec: number;
    loadTarget: string;
    notes?: string;
  }>;
}

const AI_ADJUST_PRESETS = [
  {
    label: 'Express 30 min',
    instruction: 'Reduzir a ficha para caber em 30 minutos mantendo o estímulo principal (superséries ou menos pausas).',
  },
  {
    label: 'Sem impacto no joelho',
    instruction: 'Substituir movimentos que gerem estresse excessivo nos joelhos por variações seguras mantendo estímulo de inferiores.',
  },
  {
    label: 'Proteger lombar',
    instruction: 'Adaptar os exercícios para reduzir carga compressiva na lombar e priorizar estabilidade de core.',
  },
  {
    label: 'Destravar platô',
    instruction: 'Aplicar variação de estímulo ou progressão ondulatória para quebrar platô de carga com segurança.',
  },
];

export const StudentsAndPlansView: React.FC<StudentsAndPlansViewProps> = ({
  isTrainerMode = true,
  trainerProfile,
  students,
  activeStudent,
  workoutPlans,
  exercises,
  loads,
  runs,
  openCreateStudentForm,
  openPlansTrigger,
  onClearOpenCreateStudentForm,
  onSelectStudent,
  onSaveStudent,
  onCheckInStudent,
  onDeleteStudent,
  onSaveWorkoutPlan,
  onDeleteWorkoutPlan,
  onCopyWorkoutForWhatsApp,
  onOpenStudentLoads,
  onOpenStudentRuns,
  onAskCoachForStudent,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'roster' | 'plans'>(
    isTrainerMode ? 'roster' : 'plans'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | StudentStatus>('Todos');

  // Student form state
  const [showStudentForm, setShowStudentForm] = useState(Boolean(openCreateStudentForm));
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [sName, setSName] = useState('');
  const [sGoal, setSGoal] = useState<StudentClient['goal']>('Performance Híbrida');
  const [sLevel, setSLevel] = useState<StudentClient['level']>('Intermediário');
  const [sAge, setSAge] = useState(28);
  const [sWeight, setSWeight] = useState(72);
  const [sHeight, setSHeight] = useState(173);
  const [sRunGoal, setSRunGoal] = useState(15);
  const [sBest5k, setSBest5k] = useState(26);
  const [sStatus, setSStatus] = useState<StudentStatus>('Ativo');
  const [sRestrictions, setSRestrictions] = useState('');

  // Workout Plan Builder state
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pFocus, setPFocus] = useState('');
  const [pSchedule, setPSchedule] = useState('Segunda e Quinta');
  const [pRunRx, setPRunRx] = useState('');
  const [pNotes, setPNotes] = useState('');
  const [pItems, setPItems] = useState<WorkoutPlanExercise[]>([]);

  // Inline exercise adder inside plan builder
  const [exSelectId, setExSelectId] = useState<string>(exercises[0]?.id || '');
  const [exCustomName, setExCustomName] = useState('');
  const [exSets, setExSets] = useState('4');
  const [exReps, setExReps] = useState('8–10');
  const [exRest, setExRest] = useState(90);
  const [exLoadTarget, setExLoadTarget] = useState('RPE 8');
  const [exNotes, setExNotes] = useState('');

  const [copiedPlanId, setCopiedPlanId] = useState<string | null>(null);

  // Monthly Report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCopied, setReportCopied] = useState(false);

  // AI Workout Adjustment inline studio state
  const [adjustingPlanId, setAdjustingPlanId] = useState<string | null>(null);
  const [adjustInstruction, setAdjustInstruction] = useState('');
  const [adjustLoading, setAdjustLoading] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjustedPreview, setAdjustedPreview] = useState<{
    planId: string;
    result: AIAdjustedPlanResult;
  } | null>(null);

  React.useEffect(() => {
    if (!isTrainerMode) {
      setSubTab('plans');
      return;
    }
    if (openPlansTrigger && openPlansTrigger > 0) {
      setSubTab('plans');
    }
  }, [isTrainerMode, openPlansTrigger]);

  React.useEffect(() => {
    if (!isTrainerMode) {
      setSubTab('plans');
      return;
    }
    if (openCreateStudentForm) {
      setSubTab('roster');
      setEditingStudentId(null);
      setSName('');
      setSRestrictions('');
      setShowStudentForm(true);
      onClearOpenCreateStudentForm?.();
    }
  }, [isTrainerMode, openCreateStudentForm, onClearOpenCreateStudentForm]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((st) => {
      const matchesStatus = statusFilter === 'Todos' || st.status === statusFilter;
      const matchesQuery =
        !q ||
        st.name.toLowerCase().includes(q) ||
        st.goal.toLowerCase().includes(q) ||
        (st.restrictions || '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [students, statusFilter, searchTerm]);

  const activeStudentPlans = useMemo(
    () => workoutPlans.filter((wp) => wp.studentId === activeStudent.id),
    [workoutPlans, activeStudent.id]
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const openEditStudent = (st: StudentClient) => {
    setEditingStudentId(st.id);
    setSName(st.name);
    setSGoal(st.goal);
    setSLevel(st.level);
    setSAge(st.age);
    setSWeight(st.weightKg);
    setSHeight(st.heightCm);
    setSRunGoal(st.weeklyRunGoalKm);
    setSBest5k(st.best5kMinutes);
    setSStatus(st.status);
    setSRestrictions(st.restrictions || '');
    setShowStudentForm(true);
  };

  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim()) return;
    onSaveStudent(
      {
        name: sName.trim(),
        goal: sGoal,
        level: sLevel,
        age: Math.max(12, Math.min(100, sAge)),
        weightKg: Math.max(30, Math.min(250, sWeight)),
        heightCm: Math.max(120, Math.min(230, sHeight)),
        weeklyRunGoalKm: Math.max(1, Math.min(250, sRunGoal)),
        best5kMinutes: Math.max(12, Math.min(90, sBest5k)),
        status: sStatus,
        restrictions: sRestrictions.trim() || undefined,
      },
      editingStudentId || undefined
    );
    setShowStudentForm(false);
    setEditingStudentId(null);
    setSName('');
    setSRestrictions('');
  };

  const openNewPlan = () => {
    setEditingPlanId(null);
    setPTitle(`Treino ${String.fromCharCode(65 + activeStudentPlans.length)} · ${activeStudent.goal}`);
    setPFocus('Força + Condicionamento');
    setPSchedule('Segunda e Quinta');
    setPRunRx('');
    setPNotes('');
    setPItems([]);
    setShowPlanForm(true);
    setSubTab('plans');
  };

  const openEditPlan = (wp: WorkoutPlan) => {
    setEditingPlanId(wp.id);
    setPTitle(wp.title);
    setPFocus(wp.focus);
    setPSchedule(wp.daySchedule);
    setPRunRx(wp.runPrescription || '');
    setPNotes(wp.notes || '');
    setPItems(wp.items);
    setShowPlanForm(true);
  };

  const handleAddExerciseToPlan = () => {
    const selected = exercises.find((e) => e.id === exSelectId);
    const chosenName = exCustomName.trim() || selected?.name || '';
    if (!chosenName) return;

    const newItem: WorkoutPlanExercise = {
      id: `wpi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      exerciseId: exCustomName.trim() ? undefined : selected?.id,
      name: chosenName,
      sets: exSets.trim() || '3',
      reps: exReps.trim() || '10',
      restSec: Math.max(15, Math.min(600, exRest)),
      loadTarget: exLoadTarget.trim() || 'RPE 8',
      notes: exNotes.trim() || undefined,
    };
    setPItems((prev) => [...prev, newItem]);
    setExCustomName('');
    setExNotes('');
  };

  const handlePlanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTitle.trim()) return;
    onSaveWorkoutPlan(
      {
        studentId: activeStudent.id,
        title: pTitle.trim(),
        focus: pFocus.trim() || activeStudent.goal,
        daySchedule: pSchedule.trim() || '2x na semana',
        items: pItems,
        runPrescription: pRunRx.trim() || undefined,
        notes: pNotes.trim() || undefined,
      },
      editingPlanId || undefined
    );
    setShowPlanForm(false);
    setEditingPlanId(null);
  };

  const handleCopy = (plan: WorkoutPlan) => {
    onCopyWorkoutForWhatsApp(plan, activeStudent);
    setCopiedPlanId(plan.id);
    window.setTimeout(() => {
      setCopiedPlanId((curr) => (curr === plan.id ? null : curr));
    }, 2500);
  };

  const activeStudentLoads = useMemo(
    () =>
      loads.filter(
        (l) => !isTrainerMode || l.studentId === activeStudent.id || !l.studentId
      ),
    [loads, isTrainerMode, activeStudent.id]
  );

  const activeStudentRuns = useMemo(
    () =>
      runs.filter(
        (r) => !isTrainerMode || r.studentId === activeStudent.id || !r.studentId
      ),
    [runs, isTrainerMode, activeStudent.id]
  );

  const monthlyReport = useMemo(
    () =>
      buildMonthlyReportData(
        activeStudent,
        activeStudentPlans,
        activeStudentLoads,
        activeStudentRuns
      ),
    [activeStudent, activeStudentPlans, activeStudentLoads, activeStudentRuns]
  );

  const monthlyReportWhatsAppText = useMemo(
    () => formatMonthlyReportWhatsApp(monthlyReport, trainerProfile, isTrainerMode),
    [monthlyReport, trainerProfile, isTrainerMode]
  );

  const handleCopyMonthlyReport = async () => {
    try {
      await navigator.clipboard?.writeText(monthlyReportWhatsAppText);
      setReportCopied(true);
      onNotify?.('Relatório mensal copiado para envio no WhatsApp!');
      window.setTimeout(() => setReportCopied(false), 2500);
    } catch {
      onNotify?.('Não foi possível acessar a área de transferência.');
    }
  };

  const handleOpenAIAdjust = (wp: WorkoutPlan) => {
    if (adjustingPlanId === wp.id) {
      setAdjustingPlanId(null);
      setAdjustError(null);
      return;
    }
    setAdjustingPlanId(wp.id);
    setAdjustInstruction('');
    setAdjustError(null);
    if (adjustedPreview?.planId !== wp.id) {
      setAdjustedPreview(null);
    }
  };

  const handleRunAIAdjust = async (wp: WorkoutPlan, customInstruction?: string) => {
    const promptText = (customInstruction ?? adjustInstruction).trim();
    if (!promptText) {
      setAdjustError('Escolha um atalho ou descreva o ajuste desejado para a ficha.');
      return;
    }
    setAdjustInstruction(promptText);
    setAdjustLoading(true);
    setAdjustError(null);

    try {
      const resp = await fetch('/api/adjust-workout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: wp,
          student: activeStudent,
          instruction: promptText,
          recentLoads: activeStudentLoads.slice(-6),
        }),
      });
      const data = (await resp.json()) as AIAdjustedPlanResult & { error?: string };
      if (!resp.ok || !Array.isArray(data.items)) {
        throw new Error(data.error || 'Não foi possível ajustar a ficha com IA.');
      }
      setAdjustedPreview({ planId: wp.id, result: data });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar a IA.';
      setAdjustError(msg);
    } finally {
      setAdjustLoading(false);
    }
  };

  const handleApplyAIAdjustment = (wp: WorkoutPlan) => {
    if (!adjustedPreview || adjustedPreview.planId !== wp.id) return;
    const { result } = adjustedPreview;

    const mappedItems: WorkoutPlanExercise[] = result.items.map((item, idx) => {
      const matchedExercise = exercises.find(
        (ex) => ex.name.toLowerCase() === item.name.toLowerCase()
      );
      return {
        id: `wpi-ai-${Date.now()}-${idx}`,
        exerciseId: matchedExercise?.id,
        name: item.name,
        sets: item.sets || '3',
        reps: item.reps || '10',
        restSec: Math.max(15, Math.min(600, Number(item.restSec) || 90)),
        loadTarget: item.loadTarget || 'RPE 8',
        notes: item.notes?.trim() || undefined,
      };
    });

    onSaveWorkoutPlan(
      {
        studentId: wp.studentId,
        title: result.title || wp.title,
        focus: result.focus || wp.focus,
        daySchedule: result.daySchedule || wp.daySchedule,
        items: mappedItems,
        runPrescription: result.runPrescription?.trim() || undefined,
        notes: result.notes?.trim() || undefined,
      },
      wp.id
    );
    setAdjustingPlanId(null);
    setAdjustedPreview(null);
    setAdjustInstruction('');
    onNotify?.(`Ficha "${result.title || wp.title}" atualizada com o ajuste validado!`);
  };

  const statusColorClass = (status: StudentStatus) => {
    if (status === 'Ativo') return 'text-[#00A854] dark:text-[#00E676]';
    if (status === 'Atenção') return 'text-amber-600 dark:text-amber-400';
    return 'text-[#4A626D] dark:text-[#8FA3AD]';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#06B6D4]">
            {isTrainerMode
              ? `Gestão de Consultoria · ${students.length} alunos cadastrados`
              : 'Minha Rotina Híbrida · Força & Corrida'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mt-1">
            {isTrainerMode ? 'Alunos & Fichas Prescritas' : 'Minha Ficha & Evolução'}
          </h1>
          <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD] mt-1">
            {isTrainerMode
              ? 'Gerencie sua carteira de alunos, acompanhe restrições clínicas e prescreva treinos de força + corrida em segundos.'
              : 'Acompanhe seus treinos prescritos, consulte cargas e paces e gere seu relatório de evolução.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isTrainerMode && (
            <button
              type="button"
              onClick={() => {
                setSubTab('roster');
                setEditingStudentId(null);
                setSName('');
                setSRestrictions('');
                setShowStudentForm((v) => !v);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-2 hover:border-[#06B6D4] transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
              <span>Novo Aluno</span>
            </button>
          )}
          <button
            type="button"
            onClick={openNewPlan}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{isTrainerMode ? 'Prescrever Ficha' : 'Nova Ficha'}</span>
          </button>
        </div>
      </div>

      {/* Active Student Summary Strip */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#06B6D4]/15 border border-[#06B6D4]/50 text-[#06B6D4] font-display text-xl font-bold flex items-center justify-center shrink-0">
            {activeStudent.initials}
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A626D] dark:text-[#8FA3AD]">
              <span>{isTrainerMode ? 'Aluno em Foco' : 'Meu Perfil Pessoal'}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${statusColorClass(activeStudent.status)}`}>
                {activeStudent.status}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {activeStudent.weightKg}kg · {activeStudent.heightCm}cm · {activeStudent.age} anos
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-tight">
              {activeStudent.name}{' '}
              <span className="text-sm font-sans font-normal text-[#4A626D] dark:text-[#8FA3AD]">
                — {activeStudent.goal} ({activeStudent.level})
              </span>
            </h2>
            {activeStudent.restrictions && (
              <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5 pt-0.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{activeStudent.restrictions}</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenStudentLoads}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#06B6D4] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
            <span>Cargas ({activeStudentLoads.length})</span>
          </button>
          <button
            type="button"
            onClick={onOpenStudentRuns}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#06B6D4] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Footprints className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
            <span>Corrida ({activeStudentRuns.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-xs font-semibold text-slate-900 dark:text-white hover:border-[#06B6D4] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <FileBarChart2 className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
            <span>Relatório Mensal</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onAskCoachForStudent(
                `Monte uma revisão de periodização semanal para ${activeStudent.name} (${activeStudent.goal}, nível ${activeStudent.level}). Restrições: ${activeStudent.restrictions || 'nenhuma'}.`
              )
            }
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#06B6D4]/60 bg-slate-50 dark:bg-[#0A0F12] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#06B6D4] whitespace-nowrap transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
            <span>{isTrainerMode ? 'Analisar no Copiloto IA' : 'Analisar no Personal IA'}</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      {isTrainerMode && (
        <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D]">
          <button
            type="button"
            onClick={() => setSubTab('roster')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap border ${
              subTab === 'roster'
                ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border-[#06B6D4]/70 shadow-sm'
                : 'border-transparent text-[#4A626D] dark:text-[#8FA3AD]'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
            <span>Carteira de Alunos ({students.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('plans')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap border ${
              subTab === 'plans'
                ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border-[#06B6D4]/70 shadow-sm'
                : 'border-transparent text-[#4A626D] dark:text-[#8FA3AD]'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
            <span>
              Fichas de {activeStudent.name.split(' ')[0]} ({activeStudentPlans.length})
            </span>
          </button>
        </div>
      )}

      {isTrainerMode && subTab === 'roster' ? (
        <div className="space-y-5">
          {/* Add/Edit Student Form */}
          {showStudentForm && (
            <form
              onSubmit={handleStudentSubmit}
              className="p-6 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {editingStudentId ? 'Editar Cadastro do Aluno' : 'Cadastrar Novo Aluno'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowStudentForm(false);
                    setEditingStudentId(null);
                  }}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4A626D] dark:text-[#8FA3AD] hover:bg-slate-100 dark:hover:bg-[#0A0F12]"
                  aria-label="Fechar formulário de aluno"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Nome completo *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                    placeholder="Ex: Juliana Martins"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Objetivo
                  </label>
                  <select
                    value={sGoal}
                    onChange={(e) => setSGoal(e.target.value as StudentClient['goal'])}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
                  >
                    <option value="Performance Híbrida">Performance Híbrida</option>
                    <option value="Hipertrofia">Hipertrofia</option>
                    <option value="Definição & Resistência">Definição & Resistência</option>
                    <option value="Força Máxima">Força Máxima</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Nível
                  </label>
                  <select
                    value={sLevel}
                    onChange={(e) => setSLevel(e.target.value as StudentClient['level'])}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
                  >
                    <option value="Iniciante">Iniciante</option>
                    <option value="Intermediário">Intermediário</option>
                    <option value="Avançado">Avançado</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Status do acompanhamento
                  </label>
                  <select
                    value={sStatus}
                    onChange={(e) => setSStatus(e.target.value as StudentStatus)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
                  >
                    <option value="Ativo">Ativo</option>
                    <option value="Atenção">Atenção</option>
                    <option value="Pausa">Pausa</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Idade
                  </label>
                  <input
                    type="number"
                    min={12}
                    max={100}
                    value={sAge}
                    onChange={(e) => setSAge(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Peso (kg)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={250}
                    value={sWeight}
                    onChange={(e) => setSWeight(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Altura (cm)
                  </label>
                  <input
                    type="number"
                    min={120}
                    max={230}
                    value={sHeight}
                    onChange={(e) => setSHeight(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Meta Corrida (km/sem)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={250}
                    value={sRunGoal}
                    onChange={(e) => setSRunGoal(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1 col-span-2 sm:col-span-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Ref. 5K (min)
                  </label>
                  <input
                    type="number"
                    min={12}
                    max={90}
                    step="0.5"
                    value={sBest5k}
                    onChange={(e) => setSBest5k(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                  Restrições, lesões ou observações clínicas
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={sRestrictions}
                  onChange={(e) => setSRestrictions(e.target.value)}
                  placeholder="Ex: Condromalácia grau I; evitar salto pliométrico em fadiga"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowStudentForm(false);
                    setEditingStudentId(null);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[#4A626D] dark:text-[#8FA3AD]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold transition-colors"
                >
                  {editingStudentId ? 'Salvar Alterações' : 'Cadastrar Aluno'}
                </button>
              </div>
            </form>
          )}

          {/* Search & Status Filter */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] overflow-x-auto">
              {(['Todos', 'Ativo', 'Atenção', 'Pausa'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
                    statusFilter === st
                      ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border-[#06B6D4]/70 shadow-sm'
                      : 'border-transparent text-[#4A626D] dark:text-[#8FA3AD]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search
                className="w-4 h-4 text-[#06B6D4] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar aluno ou objetivo..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
              />
            </div>
          </div>

          {/* Student Roster Grid */}
          {filteredStudents.length === 0 ? (
            <div className="p-10 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-center space-y-2">
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                Nenhum aluno encontrado
              </p>
              <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD]">
                Ajuste os filtros ou cadastre um novo aluno acima.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredStudents.map((st) => {
                const isSelected = st.id === activeStudent.id;
                const stPlansCount = workoutPlans.filter((p) => p.studentId === st.id).length;
                const stLoadsCount = loads.filter((l) => l.studentId === st.id).length;
                const checkedToday = st.lastCheckInDate === todayIso;

                return (
                  <div
                    key={st.id}
                    className={`p-5 rounded-2xl border bg-white dark:bg-[#132026] flex flex-col justify-between space-y-4 transition-colors ${
                      isSelected
                        ? 'border-[#06B6D4]'
                        : 'border-slate-200 dark:border-[#1E333D] hover:border-[#06B6D4]/60'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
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
                            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                              {st.name}
                            </h3>
                            <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] truncate">
                              {st.goal} · {st.level}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-xs font-semibold shrink-0 ${statusColorClass(
                            st.status
                          )}`}
                        >
                          {st.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-slate-100 dark:border-[#1E333D] text-xs">
                        <div>
                          <p className="text-[#4A626D] dark:text-[#8FA3AD]">Sequência</p>
                          <p className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                            {st.streakDays} dias
                          </p>
                        </div>
                        <div>
                          <p className="text-[#4A626D] dark:text-[#8FA3AD]">Fichas</p>
                          <p className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                            {stPlansCount}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#4A626D] dark:text-[#8FA3AD]">Cargas</p>
                          <p className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                            {stLoadsCount} reg.
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed min-h-[32px]">
                        {st.restrictions
                          ? `Atenção: ${st.restrictions}`
                          : `Meta corrida: ${st.weeklyRunGoalKm} km/sem · 5K ref ${st.best5kMinutes} min`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStudent(st.id);
                          setSubTab('plans');
                        }}
                        className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap border ${
                          isSelected
                            ? 'bg-[#06B6D4]/15 border-[#06B6D4] text-[#06B6D4]'
                            : 'bg-slate-50 dark:bg-[#0A0F12] border-[#06B6D4]/60 hover:border-[#06B6D4] text-slate-900 dark:text-white'
                        }`}
                      >
                        <ClipboardList className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                        <span>{isSelected ? 'Ver Fichas' : 'Selecionar'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={checkedToday}
                        onClick={() => onCheckInStudent(st.id)}
                        className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                          checkedToday
                            ? 'border-[#00E676]/40 bg-[#00E676]/15 text-[#00A854] dark:text-[#00E676]'
                            : 'border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-slate-700 dark:text-white hover:border-[#06B6D4]'
                        }`}
                        title="Registrar check-in do aluno hoje"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{checkedToday ? 'Check-in OK' : 'Check-in'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditStudent(st)}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-[#4A626D] dark:text-[#8FA3AD] hover:border-[#06B6D4] hover:text-[#06B6D4] transition-colors"
                        aria-label={`Editar ${st.name}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      {students.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteStudent(st.id)}
                          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-[#8FA3AD] hover:text-rose-500 transition-colors"
                          aria-label={`Remover ${st.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Prescribed Workout Plans for Active Student */
        <div className="space-y-5">
          {showPlanForm && (
            <form
              onSubmit={handlePlanSubmit}
              className="p-6 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#06B6D4]">
                    Prescrição para {activeStudent.name}
                  </p>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {editingPlanId ? 'Editar Ficha Prescrita' : 'Nova Ficha de Treino'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPlanForm(false);
                    setEditingPlanId(null);
                  }}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4A626D] dark:text-[#8FA3AD] hover:bg-slate-100 dark:hover:bg-[#0A0F12]"
                  aria-label="Fechar construtor de ficha"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Nome da ficha *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={pTitle}
                    onChange={(e) => setPTitle(e.target.value)}
                    placeholder="Ex: Treino A · Força Base"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Foco muscular / objetivo
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={pFocus}
                    onChange={(e) => setPFocus(e.target.value)}
                    placeholder="Ex: Inferiores + Core"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Dias da semana
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={pSchedule}
                    onChange={(e) => setPSchedule(e.target.value)}
                    placeholder="Ex: Segunda e Quinta"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                  />
                </div>
              </div>

              {/* Add exercise row */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] space-y-3">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Adicionar Exercício à Ficha
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-4 space-y-1">
                    <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Da Biblioteca</label>
                    <select
                      value={exSelectId}
                      onChange={(e) => setExSelectId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs text-slate-900 dark:text-white"
                    >
                      {exercises.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Ou nome livre</label>
                    <input
                      type="text"
                      maxLength={60}
                      value={exCustomName}
                      onChange={(e) => setExCustomName(e.target.value)}
                      placeholder="Opcional"
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                    />
                  </div>
                  <div className="sm:col-span-1 space-y-1">
                    <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Séries</label>
                    <input
                      type="text"
                      maxLength={12}
                      value={exSets}
                      onChange={(e) => setExSets(e.target.value)}
                      className="w-full min-h-[40px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs font-mono-tabular text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Reps / Tempo</label>
                    <input
                      type="text"
                      maxLength={20}
                      value={exReps}
                      onChange={(e) => setExReps(e.target.value)}
                      className="w-full min-h-[40px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs font-mono-tabular text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Pausa (seg)</label>
                    <input
                      type="number"
                      min={15}
                      max={600}
                      value={exRest}
                      onChange={(e) => setExRest(Number(e.target.value))}
                      className="w-full min-h-[40px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs font-mono-tabular text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-4 space-y-1">
                    <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Carga alvo / RPE</label>
                    <input
                      type="text"
                      maxLength={35}
                      value={exLoadTarget}
                      onChange={(e) => setExLoadTarget(e.target.value)}
                      placeholder="Ex: 80 kg (RPE 8)"
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                    />
                  </div>
                  <div className="sm:col-span-6 space-y-1">
                    <label className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Nota técnica (opcional)</label>
                    <input
                      type="text"
                      maxLength={100}
                      value={exNotes}
                      onChange={(e) => setExNotes(e.target.value)}
                      placeholder="Ex: Cadência 3-1-1, foco em amplitude"
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddExerciseToPlan}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-[#06B6D4]/60 hover:border-[#06B6D4] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#06B6D4]" />
                      <span>Incluir</span>
                    </button>
                  </div>
                </div>

                {pItems.length > 0 && (
                  <div className="divide-y divide-slate-200 dark:divide-[#1E333D] pt-2">
                    {pItems.map((it, idx) => (
                      <div
                        key={it.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {idx + 1}. {it.name}
                          </span>{' '}
                          <span className="font-mono-tabular text-[#4A626D] dark:text-[#8FA3AD]">
                            · {it.sets}×{it.reps} · <span className="text-[#06B6D4]">{it.loadTarget}</span> ·{' '}
                            <span className="text-[#00A854] dark:text-[#00E676]">{it.restSec}s</span>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPItems((prev) => prev.filter((x) => x.id !== it.id))
                          }
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#8FA3AD] hover:text-rose-500"
                          aria-label={`Remover ${it.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Prescrição de Corrida / Cardio (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={pRunRx}
                    onChange={(e) => setPRunRx(e.target.value)}
                    placeholder="Ex: 5 km base Z2 (pace 5:40/km) após ou em dia alternado"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                    Orientações gerais da ficha
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={pNotes}
                    onChange={(e) => setPNotes(e.target.value)}
                    placeholder="Ex: Aquecer 5 min de mobilidade torácica e quadril"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPlanForm(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[#4A626D] dark:text-[#8FA3AD]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold transition-colors"
                >
                  {editingPlanId ? 'Atualizar Ficha' : 'Salvar Ficha Prescrita'}
                </button>
              </div>
            </form>
          )}

          {activeStudentPlans.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-center space-y-3">
              <Dumbbell className="w-8 h-8 text-[#06B6D4] mx-auto" aria-hidden="true" />
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                Nenhuma ficha prescrita para {activeStudent.name} ainda
              </p>
              <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD]">
                Monte a primeira ficha combinando exercícios de força e blocos de corrida para compartilhar com o aluno.
              </p>
              <button
                type="button"
                onClick={openNewPlan}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Criar Primeira Ficha</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <RestStopwatch />
              {activeStudentPlans.map((wp) => (
                <div
                  key={wp.id}
                  className="p-6 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                        {wp.daySchedule} · <span className="text-[#06B6D4] font-medium">{wp.focus}</span> · Atualizado em{' '}
                        <span className="font-mono-tabular">{wp.updatedDate}</span>
                      </p>
                      <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                        {wp.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenAIAdjust(wp)}
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                          adjustingPlanId === wp.id
                            ? 'border-[#06B6D4] bg-[#06B6D4]/15 text-[#06B6D4]'
                            : 'border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-slate-900 dark:text-white hover:border-[#06B6D4]'
                        }`}
                      >
                        <Wand2 className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                        <span>Ajustar com IA</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(wp)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        {copiedPlanId === wp.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copiado p/ WhatsApp</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copiar p/ WhatsApp</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditPlan(wp)}
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#06B6D4] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#06B6D4]" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWorkoutPlan(wp.id)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-[#8FA3AD] hover:text-rose-500 transition-colors"
                        aria-label={`Excluir ficha ${wp.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {adjustingPlanId === wp.id && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-[#06B6D4]/40 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-[#06B6D4] flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Ajuste Inteligente com Revisão Humana</span>
                          </p>
                          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] mt-0.5">
                            Escolha um atalho rápido ou peça um ajuste específico. Você revisa a ficha antes de aplicar.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAdjustingPlanId(null)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#4A626D] dark:text-[#8FA3AD] hover:bg-slate-200/70 dark:hover:bg-[#132026]"
                          aria-label="Fechar painel de ajuste com IA"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {AI_ADJUST_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            disabled={adjustLoading}
                            onClick={() => void handleRunAIAdjust(wp, preset.instruction)}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-xs font-semibold text-slate-800 dark:text-white hover:border-[#06B6D4] transition-colors disabled:opacity-50"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={adjustInstruction}
                          onChange={(e) => setAdjustInstruction(e.target.value)}
                          maxLength={350}
                          placeholder="Ex: Aluno viajou e só tem halteres de até 16kg hoje"
                          className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                        />
                        <button
                          type="button"
                          disabled={adjustLoading}
                          onClick={() => void handleRunAIAdjust(wp)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-[#132026] border border-[#06B6D4]/60 hover:border-[#06B6D4] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap transition-colors"
                        >
                          {adjustLoading ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#06B6D4]" aria-hidden="true" />
                              <span>Calculando ajuste...</span>
                            </>
                          ) : (
                            <>
                              <Wand2 className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                              <span>Gerar Proposta</span>
                            </>
                          )}
                        </button>
                      </div>

                      {adjustError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{adjustError}</span>
                        </p>
                      )}

                      {adjustedPreview && adjustedPreview.planId === wp.id && (
                        <div className="p-4 rounded-2xl border border-[#06B6D4]/50 bg-white dark:bg-[#132026] space-y-3">
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-[#00A854] dark:text-[#00E676]">
                              Proposta pronta para validação
                            </p>
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {adjustedPreview.result.title}
                            </p>
                            <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed">
                              {adjustedPreview.result.rationale}
                            </p>
                          </div>

                          <div className="divide-y divide-slate-100 dark:divide-[#1E333D] text-xs">
                            {adjustedPreview.result.items.map((item, idx) => (
                              <div
                                key={`${item.name}-${idx}`}
                                className="py-2 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 dark:text-white">
                                    {idx + 1}. {item.name}
                                  </p>
                                  {item.notes && (
                                    <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">
                                      {item.notes}
                                    </p>
                                  )}
                                </div>
                                <span className="font-mono-tabular text-[#4A626D] dark:text-[#8FA3AD] whitespace-nowrap shrink-0">
                                  {item.sets}×{item.reps} · <span className="text-[#06B6D4]">{item.loadTarget}</span> ·{' '}
                                  <span className="text-[#00A854] dark:text-[#00E676]">{item.restSec}s</span>
                                </span>
                              </div>
                            ))}
                          </div>

                          {adjustedPreview.result.runPrescription && (
                            <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                              <strong className="text-[#06B6D4]">Cardio:</strong>{' '}
                              {adjustedPreview.result.runPrescription}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setAdjustedPreview(null)}
                              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-xs font-semibold text-[#4A626D] dark:text-[#8FA3AD] hover:border-[#06B6D4]"
                            >
                              Descartar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApplyAIAdjustment(wp)}
                              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Aplicar na Ficha</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {wp.items.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-[#1E333D] text-[#4A626D] dark:text-[#8FA3AD]">
                            <th className="py-2 pr-4 font-medium">Exercício</th>
                            <th className="py-2 px-3 font-medium">Séries × Reps</th>
                            <th className="py-2 px-3 font-medium">Carga Alvo</th>
                            <th className="py-2 pl-3 text-right font-medium">Descanso</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#1E333D]">
                          {wp.items.map((item) => (
                            <tr key={item.id}>
                              <td className="py-2.5 pr-4">
                                <p className="font-semibold text-slate-900 dark:text-white">
                                  {item.name}
                                </p>
                                {item.notes && (
                                  <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">
                                    {item.notes}
                                  </p>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono-tabular text-slate-700 dark:text-white whitespace-nowrap">
                                {item.sets} × {item.reps}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-[#06B6D4] whitespace-nowrap">
                                {item.loadTarget}
                              </td>
                              <td className="py-2.5 pl-3 text-right font-mono-tabular font-semibold text-[#00A854] dark:text-[#00E676] whitespace-nowrap">
                                {item.restSec}s
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {(wp.runPrescription || wp.notes) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-[#1E333D] text-xs">
                      {wp.runPrescription && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
                          <p className="font-semibold text-[#06B6D4]">Corrida / Cardio</p>
                          <p className="text-slate-700 dark:text-white mt-0.5">
                            {wp.runPrescription}
                          </p>
                        </div>
                      )}
                      {wp.notes && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            Observações do Personal
                          </p>
                          <p className="text-[#4A626D] dark:text-[#8FA3AD] mt-0.5">
                            {wp.notes}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Monthly Progress Report Modal */}
      {reportOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="monthly-report-title"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] p-6 sm:p-7 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#06B6D4]">
                  Relatório Automático · {monthlyReport.periodLabel}
                </p>
                <h2
                  id="monthly-report-title"
                  className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-0.5"
                >
                  Evolução de {monthlyReport.studentName}
                </h2>
                <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] mt-0.5">
                  {monthlyReport.goal} · {monthlyReport.level} · {monthlyReport.adherenceLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#4A626D] dark:text-[#8FA3AD] hover:bg-slate-100 dark:hover:bg-[#0A0F12]"
                aria-label="Fechar relatório mensal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
                <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Sequência</p>
                <p className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {monthlyReport.streakDays} dias
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
                <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Tonelagem</p>
                <p className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {(monthlyReport.totalTonnageKg / 1000).toFixed(1)} ton
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
                <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Corrida Total</p>
                <p className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {monthlyReport.totalRunKm.toFixed(1)} km
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
                <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Melhor Pace</p>
                <p className="font-mono-tabular text-xl font-bold text-[#00A854] dark:text-[#00E676] mt-0.5">
                  {monthlyReport.bestPaceStr ? `${monthlyReport.bestPaceStr}/km` : '—'}
                </p>
              </div>
            </div>

            {monthlyReport.exerciseHighlights.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Destaques de Força & 1RM Estimado
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-[#1E333D] rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] px-4">
                  {monthlyReport.exerciseHighlights.map((ex) => (
                    <div
                      key={ex.exerciseId}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {ex.exerciseName}
                        </p>
                        <p className="text-[#4A626D] dark:text-[#8FA3AD] font-mono-tabular">
                          {ex.sessionsCount} sessões · Última: {ex.latestWeightKg}kg × {ex.latestReps}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                          1RM {ex.est1RM} kg
                        </p>
                        {ex.deltaKg !== 0 && (
                          <p
                            className={`font-mono-tabular font-semibold ${
                              ex.deltaKg > 0
                                ? 'text-[#00A854] dark:text-[#00E676]'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {ex.deltaKg > 0 ? `+${ex.deltaKg} kg` : `${ex.deltaKg} kg`}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Prévia pronta para WhatsApp
              </p>
              <pre className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-xs text-slate-700 dark:text-[#8FA3AD] whitespace-pre-wrap font-sans leading-relaxed">
                {monthlyReportWhatsAppText}
              </pre>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#06B6D4] transition-colors"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => void handleCopyMonthlyReport()}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-2 transition-colors"
              >
                {reportCopied ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>Relatório Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Copiar Relatório p/ WhatsApp</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
