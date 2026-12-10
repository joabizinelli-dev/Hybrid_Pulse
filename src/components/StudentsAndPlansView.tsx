import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Dumbbell,
  Edit3,
  Footprints,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Exercise,
  LoadEntry,
  RunEntry,
  StudentClient,
  StudentStatus,
  WorkoutPlan,
  WorkoutPlanExercise,
} from '../types';

interface StudentsAndPlansViewProps {
  isTrainerMode?: boolean;
  students: StudentClient[];
  activeStudent: StudentClient;
  workoutPlans: WorkoutPlan[];
  exercises: Exercise[];
  loads: LoadEntry[];
  runs: RunEntry[];
  openCreateStudentForm?: boolean;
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
}

export const StudentsAndPlansView: React.FC<StudentsAndPlansViewProps> = ({
  isTrainerMode = true,
  students,
  activeStudent,
  workoutPlans,
  exercises,
  loads,
  runs,
  openCreateStudentForm,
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

  const statusColorClass = (status: StudentStatus) => {
    if (status === 'Ativo') return 'text-emerald-600 dark:text-emerald-400';
    if (status === 'Atenção') return 'text-amber-600 dark:text-amber-400';
    return 'text-slate-500 dark:text-slate-400';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#FF4D2E]">
            Gestão de Consultoria · {students.length} alunos cadastrados
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mt-1">
            Alunos & Fichas Prescritas
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Gerencie sua carteira de alunos, acompanhe restrições clínicas e prescreva treinos de força + corrida em segundos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSubTab('roster');
              setEditingStudentId(null);
              setSName('');
              setSRestrictions('');
              setShowStudentForm((v) => !v);
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-[#1B1F2B] transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 text-[#FF4D2E]" aria-hidden="true" />
            <span>Novo Aluno</span>
          </button>
          <button
            type="button"
            onClick={openNewPlan}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Prescrever Ficha</span>
          </button>
        </div>
      </div>

      {/* Active Student Summary Strip */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#FF4D2E] text-white font-display text-xl font-bold flex items-center justify-center shrink-0">
            {activeStudent.initials}
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Aluno em Foco</span>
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
              <span className="text-sm font-sans font-normal text-slate-500 dark:text-slate-400">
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
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#FF4D2E]" aria-hidden="true" />
            <span>Cargas ({loads.filter((l) => l.studentId === activeStudent.id).length})</span>
          </button>
          <button
            type="button"
            onClick={onOpenStudentRuns}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Footprints className="w-3.5 h-3.5 text-[#FF4D2E]" aria-hidden="true" />
            <span>Corrida ({runs.filter((r) => r.studentId === activeStudent.id).length})</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onAskCoachForStudent(
                `Monte uma revisão de periodização semanal para ${activeStudent.name} (${activeStudent.goal}, nível ${activeStudent.level}). Restrições: ${activeStudent.restrictions || 'nenhuma'}.`
              )
            }
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FF4D2E]" aria-hidden="true" />
            <span>Analisar no Copiloto IA</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      {isTrainerMode && (
        <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-[#141720] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('roster')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              subTab === 'roster'
                ? 'bg-white dark:bg-[#232836] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[#FF4D2E]" aria-hidden="true" />
            <span>Carteira de Alunos ({students.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('plans')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              subTab === 'plans'
                ? 'bg-white dark:bg-[#232836] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5 text-[#FF4D2E]" aria-hidden="true" />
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
              className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] space-y-4"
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
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Fechar formulário de aluno"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Nome completo *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                    placeholder="Ex: Juliana Martins"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Objetivo
                  </label>
                  <select
                    value={sGoal}
                    onChange={(e) => setSGoal(e.target.value as StudentClient['goal'])}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="Performance Híbrida">Performance Híbrida</option>
                    <option value="Hipertrofia">Hipertrofia</option>
                    <option value="Definição & Resistência">Definição & Resistência</option>
                    <option value="Força Máxima">Força Máxima</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Nível
                  </label>
                  <select
                    value={sLevel}
                    onChange={(e) => setSLevel(e.target.value as StudentClient['level'])}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="Iniciante">Iniciante</option>
                    <option value="Intermediário">Intermediário</option>
                    <option value="Avançado">Avançado</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Status do acompanhamento
                  </label>
                  <select
                    value={sStatus}
                    onChange={(e) => setSStatus(e.target.value as StudentStatus)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="Ativo">Ativo</option>
                    <option value="Atenção">Atenção</option>
                    <option value="Pausa">Pausa</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Idade
                  </label>
                  <input
                    type="number"
                    min={12}
                    max={100}
                    value={sAge}
                    onChange={(e) => setSAge(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Peso (kg)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={250}
                    value={sWeight}
                    onChange={(e) => setSWeight(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Altura (cm)
                  </label>
                  <input
                    type="number"
                    min={120}
                    max={230}
                    value={sHeight}
                    onChange={(e) => setSHeight(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Meta Corrida (km/sem)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={250}
                    value={sRunGoal}
                    onChange={(e) => setSRunGoal(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1 col-span-2 sm:col-span-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Ref. 5K (min)
                  </label>
                  <input
                    type="number"
                    min={12}
                    max={90}
                    step="0.5"
                    value={sBest5k}
                    onChange={(e) => setSBest5k(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Restrições, lesões ou observações clínicas
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={sRestrictions}
                  onChange={(e) => setSRestrictions(e.target.value)}
                  placeholder="Ex: Condromalácia grau I; evitar salto pliométrico em fadiga"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowStudentForm(false);
                    setEditingStudentId(null);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-xs font-semibold"
                >
                  {editingStudentId ? 'Salvar Alterações' : 'Cadastrar Aluno'}
                </button>
              </div>
            </form>
          )}

          {/* Search & Status Filter */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#141720] border border-slate-200 dark:border-slate-800 overflow-x-auto">
              {(['Todos', 'Ativo', 'Atenção', 'Pausa'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-white dark:bg-[#232836] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar aluno ou objetivo..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Student Roster Grid */}
          {filteredStudents.length === 0 ? (
            <div className="p-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] text-center space-y-2">
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                Nenhum aluno encontrado
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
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
                    className={`p-5 rounded-2xl border bg-white dark:bg-[#141720] flex flex-col justify-between space-y-4 transition-colors ${
                      isSelected
                        ? 'border-[#FF4D2E]'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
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
                            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                              {st.name}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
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

                      <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-slate-100 dark:border-slate-800 text-xs">
                        <div>
                          <p className="text-slate-500 dark:text-slate-400">Sequência</p>
                          <p className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                            {st.streakDays} dias
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 dark:text-slate-400">Fichas</p>
                          <p className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                            {stPlansCount}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 dark:text-slate-400">Cargas</p>
                          <p className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                            {stLoadsCount} reg.
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed min-h-[32px]">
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
                        className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'bg-[#FF4D2E] text-white'
                            : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
                        }`}
                      >
                        <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isSelected ? 'Ver Fichas' : 'Selecionar'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={checkedToday}
                        onClick={() => onCheckInStudent(st.id)}
                        className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                          checkedToday
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                        title="Registrar check-in do aluno hoje"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{checkedToday ? 'Check-in OK' : 'Check-in'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditStudent(st)}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        aria-label={`Editar ${st.name}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      {students.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteStudent(st.id)}
                          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-500"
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
              className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#FF4D2E]">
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
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Fechar construtor de ficha"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Nome da ficha *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={pTitle}
                    onChange={(e) => setPTitle(e.target.value)}
                    placeholder="Ex: Treino A · Força Base"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Foco muscular / objetivo
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={pFocus}
                    onChange={(e) => setPFocus(e.target.value)}
                    placeholder="Ex: Inferiores + Core"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Dias da semana
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={pSchedule}
                    onChange={(e) => setPSchedule(e.target.value)}
                    placeholder="Ex: Segunda e Quinta"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Add exercise row */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 space-y-3">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Adicionar Exercício à Ficha
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-4 space-y-1">
                    <label className="text-[11px] text-slate-500">Da Biblioteca</label>
                    <select
                      value={exSelectId}
                      onChange={(e) => setExSelectId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    >
                      {exercises.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[11px] text-slate-500">Ou nome livre</label>
                    <input
                      type="text"
                      maxLength={60}
                      value={exCustomName}
                      onChange={(e) => setExCustomName(e.target.value)}
                      placeholder="Opcional"
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-1 space-y-1">
                    <label className="text-[11px] text-slate-500">Séries</label>
                    <input
                      type="text"
                      maxLength={12}
                      value={exSets}
                      onChange={(e) => setExSets(e.target.value)}
                      className="w-full min-h-[40px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-slate-800 text-xs font-mono-tabular text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] text-slate-500">Reps / Tempo</label>
                    <input
                      type="text"
                      maxLength={20}
                      value={exReps}
                      onChange={(e) => setExReps(e.target.value)}
                      className="w-full min-h-[40px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-slate-800 text-xs font-mono-tabular text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] text-slate-500">Pausa (seg)</label>
                    <input
                      type="number"
                      min={15}
                      max={600}
                      value={exRest}
                      onChange={(e) => setExRest(Number(e.target.value))}
                      className="w-full min-h-[40px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-slate-800 text-xs font-mono-tabular text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-4 space-y-1">
                    <label className="text-[11px] text-slate-500">Carga alvo / RPE</label>
                    <input
                      type="text"
                      maxLength={35}
                      value={exLoadTarget}
                      onChange={(e) => setExLoadTarget(e.target.value)}
                      placeholder="Ex: 80 kg (RPE 8)"
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-6 space-y-1">
                    <label className="text-[11px] text-slate-500">Nota técnica (opcional)</label>
                    <input
                      type="text"
                      maxLength={100}
                      value={exNotes}
                      onChange={(e) => setExNotes(e.target.value)}
                      placeholder="Ex: Cadência 3-1-1, foco em amplitude"
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddExerciseToPlan}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Incluir</span>
                    </button>
                  </div>
                </div>

                {pItems.length > 0 && (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 pt-2">
                    {pItems.map((it, idx) => (
                      <div
                        key={it.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {idx + 1}. {it.name}
                          </span>{' '}
                          <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                            · {it.sets}×{it.reps} · {it.loadTarget} · {it.restSec}s
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPItems((prev) => prev.filter((x) => x.id !== it.id))
                          }
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-rose-500"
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
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Prescrição de Corrida / Cardio (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={pRunRx}
                    onChange={(e) => setPRunRx(e.target.value)}
                    placeholder="Ex: 5 km base Z2 (pace 5:40/km) após ou em dia alternado"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Orientações gerais da ficha
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={pNotes}
                    onChange={(e) => setPNotes(e.target.value)}
                    placeholder="Ex: Aquecer 5 min de mobilidade torácica e quadril"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPlanForm(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-xs font-semibold"
                >
                  {editingPlanId ? 'Atualizar Ficha' : 'Salvar Ficha Prescrita'}
                </button>
              </div>
            </form>
          )}

          {activeStudentPlans.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] text-center space-y-3">
              <Dumbbell className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                Nenhuma ficha prescrita para {activeStudent.name} ainda
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Monte a primeira ficha combinando exercícios de força e blocos de corrida para compartilhar com o aluno.
              </p>
              <button
                type="button"
                onClick={openNewPlan}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>Criar Primeira Ficha</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {activeStudentPlans.map((wp) => (
                <div
                  key={wp.id}
                  className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {wp.daySchedule} · {wp.focus} · Atualizado em{' '}
                        <span className="font-mono-tabular">{wp.updatedDate}</span>
                      </p>
                      <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                        {wp.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(wp)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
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
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWorkoutPlan(wp.id)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-500"
                        aria-label={`Excluir ficha ${wp.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {wp.items.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                            <th className="py-2 pr-4 font-medium">Exercício</th>
                            <th className="py-2 px-3 font-medium">Séries × Reps</th>
                            <th className="py-2 px-3 font-medium">Carga Alvo</th>
                            <th className="py-2 pl-3 text-right font-medium">Descanso</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {wp.items.map((item) => (
                            <tr key={item.id}>
                              <td className="py-2.5 pr-4">
                                <p className="font-semibold text-slate-900 dark:text-white">
                                  {item.name}
                                </p>
                                {item.notes && (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {item.notes}
                                  </p>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono-tabular text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {item.sets} × {item.reps}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-[#FF4D2E] whitespace-nowrap">
                                {item.loadTarget}
                              </td>
                              <td className="py-2.5 pl-3 text-right font-mono-tabular text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                {item.restSec}s
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {(wp.runPrescription || wp.notes) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      {wp.runPrescription && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800">
                          <p className="font-semibold text-[#FF4D2E]">Corrida / Cardio</p>
                          <p className="text-slate-700 dark:text-slate-300 mt-0.5">
                            {wp.runPrescription}
                          </p>
                        </div>
                      )}
                      {wp.notes && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            Observações do Personal
                          </p>
                          <p className="text-slate-600 dark:text-slate-400 mt-0.5">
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
    </div>
  );
};
