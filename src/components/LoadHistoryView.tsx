import React, { useEffect, useMemo, useState } from 'react';
import { Award, Plus, Share2, Trash2, TrendingUp } from 'lucide-react';
import { Exercise, LoadEntry } from '../types';

interface LoadHistoryViewProps {
  exercises: Exercise[];
  loads: LoadEntry[];
  studentName: string;
  preselectedExerciseId?: string | null;
  onAddLoad: (entry: Omit<LoadEntry, 'id'>) => void;
  onDeleteLoad: (id: string) => void;
  onSharePR: (entry: LoadEntry) => void;
}

function estimateOneRepMax(weightKg: number, reps: number): number {
  if (reps <= 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30));
}

export const LoadHistoryView: React.FC<LoadHistoryViewProps> = ({
  exercises,
  loads,
  studentName,
  preselectedExerciseId,
  onAddLoad,
  onDeleteLoad,
  onSharePR,
}) => {
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(
    preselectedExerciseId || exercises[0]?.id || 'ex-supino-reto'
  );
  const [weightKg, setWeightKg] = useState<number>(85);
  const [reps, setReps] = useState<number>(6);
  const [sets, setSets] = useState<number>(4);
  const [rpe, setRpe] = useState<number>(8.5);
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState<string>('');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    if (preselectedExerciseId) {
      setSelectedExerciseId(preselectedExerciseId);
    }
  }, [preselectedExerciseId]);

  const selectedExercise =
    exercises.find((e) => e.id === selectedExerciseId) || exercises[0];

  const exerciseHistory = useMemo(() => {
    return loads
      .filter((l) => l.exerciseId === selectedExerciseId)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [loads, selectedExerciseId]);

  const personalRecords = useMemo(() => {
    const map = new Map<string, LoadEntry>();
    loads.forEach((entry) => {
      const current = map.get(entry.exerciseId);
      if (!current || entry.weightKg > current.weightKg) {
        map.set(entry.exerciseId, entry);
      }
    });
    return Array.from(map.values()).sort((a, b) => b.weightKg - a.weightKg);
  }, [loads]);

  const latestEntry = exerciseHistory[exerciseHistory.length - 1] || null;
  const firstEntry = exerciseHistory[0] || null;
  const currentMax = exerciseHistory.reduce(
    (max, l) => Math.max(max, l.weightKg),
    0
  );
  const current1RM = latestEntry
    ? estimateOneRepMax(latestEntry.weightKg, latestEntry.reps)
    : 0;
  const deltaKg =
    firstEntry && latestEntry ? latestEntry.weightKg - firstEntry.weightKg : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExercise || weightKg <= 0 || reps <= 0 || sets <= 0) return;
    onAddLoad({
      exerciseId: selectedExercise.id,
      exerciseName: selectedExercise.name,
      weightKg,
      reps,
      sets,
      rpe,
      notes: notes.trim() || undefined,
      date,
    });
    setNotes('');
  };

  // SVG Chart dimensions
  const chartW = 640;
  const chartH = 220;
  const padX = 42;
  const padY = 26;

  const chartPoints = useMemo(() => {
    if (exerciseHistory.length === 0) return [];
    const weights = exerciseHistory.map((e) => e.weightKg);
    const minW = Math.max(0, Math.min(...weights) - 8);
    const maxW = Math.max(...weights) + 8;
    const spanW = Math.max(10, maxW - minW);

    return exerciseHistory.map((entry, idx) => {
      const x =
        exerciseHistory.length === 1
          ? chartW / 2
          : padX + (idx / (exerciseHistory.length - 1)) * (chartW - padX * 2);
      const y =
        chartH - padY - ((entry.weightKg - minW) / spanW) * (chartH - padY * 2);
      return {
        x,
        y,
        entry,
        est1RM: estimateOneRepMax(entry.weightKg, entry.reps),
      };
    });
  }, [exerciseHistory]);

  const linePath =
    chartPoints.length > 1
      ? chartPoints
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ')
      : '';

  const areaPath =
    chartPoints.length > 1
      ? `${linePath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${(
          chartH - padY
        ).toFixed(1)} L ${chartPoints[0].x.toFixed(1)} ${(chartH - padY).toFixed(1)} Z`
      : '';

  const activePoint =
    hoveredIdx !== null && chartPoints[hoveredIdx]
      ? chartPoints[hoveredIdx]
      : chartPoints[chartPoints.length - 1] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#FF4D2E]">
            Evolução Quantitativa · Aluno: {studentName}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mt-1">
            Histórico de Cargas & 1RM
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Acompanhe a progressão de peso, volume total e projeção de 1RM de {studentName}.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label className="sr-only" htmlFor="load-exercise-select">
            Selecionar exercício
          </label>
          <select
            id="load-exercise-select"
            value={selectedExerciseId}
            onChange={(e) => {
              setSelectedExerciseId(e.target.value);
              setHoveredIdx(null);
            }}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white"
          >
            {exercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split: Chart + Log Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Progression Chart Card */}
        <div className="lg:col-span-8 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Curva de Carga · {selectedExercise?.name}
              </p>
              <div className="flex items-baseline gap-3 mt-1">
                <span className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white">
                  {currentMax > 0 ? `${currentMax} kg` : 'Sem registros'}
                </span>
                {deltaKg !== 0 && (
                  <span
                    className={`font-mono-tabular text-xs font-semibold ${
                      deltaKg > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {deltaKg > 0 ? `+${deltaKg} kg` : `${deltaKg} kg`} no período
                  </span>
                )}
              </div>
            </div>

            {activePoint && (
              <div className="text-right text-xs space-y-0.5">
                <p className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                  {activePoint.entry.date}
                </p>
                <p className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  {activePoint.entry.weightKg}kg × {activePoint.entry.reps} reps (1RM est.{' '}
                  {activePoint.est1RM}kg)
                </p>
              </div>
            )}
          </div>

          {exerciseHistory.length === 0 ? (
            <div className="h-[220px] rounded-2xl bg-slate-50 dark:bg-[#0B0D12] border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center p-6 space-y-1">
              <TrendingUp className="w-6 h-6 text-slate-400" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Ainda não há cargas registradas para {studentName} neste exercício
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Use o formulário ao lado para registrar a primeira série do aluno.
              </p>
            </div>
          ) : (
            <div className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full h-56 overflow-visible"
                role="img"
                aria-label={`Gráfico de evolução de carga para ${selectedExercise?.name}`}
              >
                <defs>
                  <linearGradient id="pulseAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FF4D2E" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#FF4D2E" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75].map((ratio) => {
                  const y = padY + ratio * (chartH - padY * 2);
                  return (
                    <line
                      key={ratio}
                      x1={padX}
                      x2={chartW - padX}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray="4 4"
                    />
                  );
                })}

                {areaPath && <path d={areaPath} fill="url(#pulseAreaGrad)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#FF4D2E"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {chartPoints.map((pt, idx) => {
                  const isActive =
                    hoveredIdx === idx ||
                    (hoveredIdx === null && idx === chartPoints.length - 1);
                  return (
                    <g
                      key={pt.entry.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onClick={() => setHoveredIdx(idx)}
                    >
                      <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 6 : 4.5}
                        fill={isActive ? '#FF4D2E' : '#FFFFFF'}
                        stroke="#FF4D2E"
                        strokeWidth="2.5"
                      />
                      <text
                        x={pt.x}
                        y={chartH - 6}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                      >
                        {pt.entry.date.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Open 1RM Projection for Personal Trainers */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800">
            <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <p className="text-slate-500 dark:text-slate-400">1RM Estimado Atual</p>
                <p className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {current1RM > 0 ? `${current1RM} kg` : '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Meta Projetada (12 sem)</p>
                <p className="font-mono-tabular text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {current1RM > 0 ? `${Math.round(current1RM * 1.1)} kg (+10%)` : '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Sugestão de Microcarga</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  +2 kg a cada 10–14 dias (RPE 8)
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Register Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] flex flex-col justify-between space-y-4"
        >
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Registrar Nova Carga
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Carga (kg)
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  step="0.5"
                  required
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Repetições
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={reps}
                  onChange={(e) => setReps(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Séries
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={sets}
                  onChange={(e) => setSets(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Esforço (RPE 6–10)
                </label>
                <input
                  type="number"
                  min={5}
                  max={10}
                  step="0.5"
                  required
                  value={rpe}
                  onChange={(e) => setRpe(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Data do treino
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Observação técnica (opcional)
              </label>
              <input
                type="text"
                maxLength={100}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Descanso de 2 min, subida explosiva"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Salvar no Histórico</span>
          </button>
        </form>
      </div>

      {/* PRs & Chronological History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Seus Recordes (PRs)
            </h2>
            <Award className="w-5 h-5 text-[#FF4D2E]" aria-hidden="true" />
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {personalRecords.map((pr) => (
              <div
                key={pr.id}
                className="py-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {pr.exerciseName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {pr.sets}×{pr.reps} · {pr.date}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-tabular text-sm font-bold text-[#FF4D2E]">
                    {pr.weightKg} kg
                  </span>
                  <button
                    type="button"
                    onClick={() => onSharePR(pr)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Compartilhar PR na Comunidade"
                    aria-label={`Compartilhar recorde de ${pr.exerciseName}`}
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Sessões de {selectedExercise?.name}
          </h2>
          {exerciseHistory.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Nenhuma sessão registrada para este movimento ainda.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {[...exerciseHistory].reverse().map((item) => (
                <div
                  key={item.id}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                        {item.weightKg} kg
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
                        {item.sets} séries × {item.reps} reps
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                        RPE {item.rpe}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      <span className="font-mono-tabular">{item.date}</span>
                      {item.notes ? ` · ${item.notes}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSharePR(item)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-[#FF4D2E] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      aria-label="Compartilhar na comunidade"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLoad(item.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      aria-label="Excluir registro"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
