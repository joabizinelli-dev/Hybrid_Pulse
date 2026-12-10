import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { ASSETS } from '../data/initialData';
import { Exercise, ExerciseCategory } from '../types';

interface ExerciseLibraryViewProps {
  exercises: Exercise[];
  activeStudentName?: string;
  onAddExercise: (exercise: Omit<Exercise, 'id' | 'isCustom'>) => void;
  onLogLoadForExercise: (exerciseId: string) => void;
  onPrescribeExerciseToStudent?: (exercise: Exercise) => void;
  onAskCoachAboutExercise: (exerciseName: string) => void;
}

const CATEGORIES: Array<'Todos' | ExerciseCategory> = [
  'Todos',
  'Força',
  'Híbrido & Cardio',
  'Funcional',
  'Mobilidade & Core',
];

export const ExerciseLibraryView: React.FC<ExerciseLibraryViewProps> = ({
  exercises,
  activeStudentName,
  onAddExercise,
  onLogLoadForExercise,
  onPrescribeExerciseToStudent,
  onAskCoachAboutExercise,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'Todos' | ExerciseCategory>('Todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeExercise, setActiveExercise] = useState<Exercise | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [bannerError, setBannerError] = useState(false);

  // Create form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExerciseCategory>('Força');
  const [muscleGroup, setMuscleGroup] = useState('');
  const [equipment, setEquipment] = useState('');
  const [difficulty, setDifficulty] = useState<Exercise['difficulty']>('Intermediário');
  const [setsRecommended, setSetsRecommended] = useState('4 séries · 8 a 10 reps');
  const [cueText, setCueText] = useState('');

  const filteredExercises = useMemo(() => {
    return exercises.filter((ex) => {
      const matchesCat = selectedCategory === 'Todos' || ex.category === selectedCategory;
      const q = searchTerm.trim().toLowerCase();
      const matchesQuery =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.muscleGroup.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [exercises, selectedCategory, searchTerm]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onAddExercise({
      name: name.trim(),
      category,
      muscleGroup: muscleGroup.trim() || 'Músculos variados',
      equipment: equipment.trim() || 'Livre',
      difficulty,
      setsRecommended: setsRecommended.trim() || '3 séries · 10 reps',
      cues: cueText.trim()
        ? cueText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
        : ['Mantenha controle excêntrico e postura estável durante toda a série.'],
      mistakes: ['Evite acelerar a descida ou compensar a carga com impulso lombar.'],
    });

    setName('');
    setMuscleGroup('');
    setEquipment('');
    setCueText('');
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Editorial Feature Banner */}
      <div className="rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#06B6D4]">
              Biblioteca Técnica · {exercises.length} movimentos catalogados
              {activeStudentName ? ` · Prescrição para ${activeStudentName}` : ''}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white leading-tight text-balance">
              Biblioteca de Exercícios para Prescrição
            </h1>
            <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD] max-w-xl leading-relaxed">
              Consulte guias técnicos, envie movimentos direto para a ficha de{' '}
              {activeStudentName || 'seus alunos'} ou cadastre variações personalizadas da sua metodologia.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Criar Exercício</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[180px] bg-[#0A0F12]">
          {!bannerError ? (
            <img
              src={ASSETS.strengthBarbell}
              alt="Barra olímpica e anilhas calibradas para treino de força"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#0A0F12] text-[#06B6D4]">
              <Dumbbell className="w-10 h-10" />
            </div>
          )}
        </div>
      </div>

      {/* Create Custom Exercise Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-6 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Adicionar Novo Exercício à Biblioteca
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4A626D] dark:text-[#8FA3AD] hover:bg-slate-100 dark:hover:bg-[#0A0F12]"
              aria-label="Fechar formulário"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                Nome do exercício *
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Agachamento Búlgaro"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                Categoria
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExerciseCategory)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
              >
                <option value="Força">Força</option>
                <option value="Híbrido & Cardio">Híbrido & Cardio</option>
                <option value="Funcional">Funcional</option>
                <option value="Mobilidade & Core">Mobilidade & Core</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                Grupamento muscular
              </label>
              <input
                type="text"
                maxLength={60}
                value={muscleGroup}
                onChange={(e) => setMuscleGroup(e.target.value)}
                placeholder="Ex: Quadríceps · Glúteos"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                Equipamento & Nível
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={equipment}
                  onChange={(e) => setEquipment(e.target.value)}
                  placeholder="Halteres"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
                />
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Exercise['difficulty'])}
                  className="min-h-[44px] px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-xs text-slate-900 dark:text-white"
                >
                  <option value="Base">Base</option>
                  <option value="Intermediário">Intermediário</option>
                  <option value="Avançado">Avançado</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                Recomendação de séries
              </label>
              <input
                type="text"
                maxLength={50}
                value={setsRecommended}
                onChange={(e) => setSetsRecommended(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                Dica de execução (1 por linha)
              </label>
              <input
                type="text"
                maxLength={140}
                value={cueText}
                onChange={(e) => setCueText(e.target.value)}
                placeholder="Mantenha o tronco firme e desça controlado"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-sm font-bold transition-colors"
            >
              Salvar Exercício
            </button>
          </div>
        </form>
      )}

      {/* Search & Category Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] overflow-x-auto">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                  : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cat}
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
            placeholder="Buscar exercício ou músculo..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] focus:border-[#06B6D4] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
          />
        </div>
      </div>

      {/* Exercise Cards Grid */}
      {filteredExercises.length === 0 ? (
        <div className="p-10 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-center space-y-2">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            Nenhum exercício encontrado
          </p>
          <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD]">
            Tente outro termo de busca ou adicione um exercício personalizado acima.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredExercises.map((ex) => (
            <div
              key={ex.id}
              className="p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] flex flex-col justify-between space-y-4 hover:border-[#06B6D4]/70 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                  <span>
                    {ex.category} · {ex.difficulty}
                  </span>
                  {ex.isCustom && (
                    <span className="font-medium text-[#06B6D4]">Personalizado</span>
                  )}
                </div>

                <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                  {ex.name}
                </h3>

                <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                  {ex.muscleGroup}
                </p>

                <div className="pt-2 text-xs text-[#4A626D] dark:text-[#8FA3AD] flex items-center justify-between border-t border-slate-100 dark:border-[#1E333D]">
                  <span>{ex.equipment}</span>
                  <span className="font-mono-tabular font-medium text-slate-900 dark:text-white">
                    {ex.setsRecommended}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveExercise(ex)}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] hover:border-[#06B6D4] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <span>Guia</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                </button>
                {onPrescribeExerciseToStudent && (
                  <button
                    type="button"
                    onClick={() => onPrescribeExerciseToStudent(ex)}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Prescrever</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onLogLoadForExercise(ex.id)}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] hover:border-[#06B6D4] text-slate-800 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  title="Registrar carga do aluno"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                  <span>Carga</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Exercise Detail Bottom Sheet / Modal */}
      {activeExercise && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ex-detail-title"
        >
          <div className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] shadow-2xl">
            <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-[#1E333D] rounded-full mx-auto mt-3" />
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200 dark:border-[#1E333D]">
              <div>
                <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                  {activeExercise.category} · {activeExercise.equipment} ·{' '}
                  {activeExercise.difficulty}
                </p>
                <h2
                  id="ex-detail-title"
                  className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1"
                >
                  {activeExercise.name}
                </h2>
                <p className="text-xs text-[#06B6D4] font-medium mt-0.5">
                  {activeExercise.muscleGroup}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveExercise(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4A626D] dark:text-[#8FA3AD] hover:bg-slate-100 dark:hover:bg-[#0A0F12]"
                aria-label="Fechar detalhes"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] flex items-center justify-between text-sm">
                <span className="text-[#4A626D] dark:text-[#8FA3AD]">Prescrição base</span>
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  {activeExercise.setsRecommended}
                </span>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Pontos-chave de execução
                </h3>
                <ul className="space-y-2.5">
                  {activeExercise.cues.map((cue, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-white/90 leading-relaxed"
                    >
                      <Check className="w-4 h-4 text-[#06B6D4] shrink-0 mt-1" aria-hidden="true" />
                      <span>{cue}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Erros comuns a evitar
                </h3>
                <ul className="space-y-2.5">
                  {activeExercise.mistakes.map((mistake, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-[#8FA3AD] leading-relaxed"
                    >
                      <AlertTriangle
                        className="w-4 h-4 text-amber-500 shrink-0 mt-1"
                        aria-hidden="true"
                      />
                      <span>{mistake}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                {onPrescribeExerciseToStudent && (
                  <button
                    type="button"
                    onClick={() => {
                      const ex = activeExercise;
                      setActiveExercise(null);
                      onPrescribeExerciseToStudent(ex);
                    }}
                    className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <ClipboardList className="w-4 h-4" aria-hidden="true" />
                    <span>Prescrever p/ {activeStudentName || 'Aluno'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const exId = activeExercise.id;
                    setActiveExercise(null);
                    onLogLoadForExercise(exId);
                  }}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] hover:border-[#06B6D4] text-slate-900 dark:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <TrendingUp className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
                  <span>Registrar Carga</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const exName = activeExercise.name;
                    setActiveExercise(null);
                    onAskCoachAboutExercise(exName);
                  }}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E333D] hover:border-[#06B6D4] text-slate-900 dark:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
                  <span>Consultar Copiloto IA</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
