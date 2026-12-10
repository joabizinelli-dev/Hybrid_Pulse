import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Footprints,
  Plus,
  Share2,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import { RUNNING_TEMPLATES } from '../data/initialData';
import { RunEntry, RunTerrain, RunType } from '../types';

interface RunningViewProps {
  runs: RunEntry[];
  studentName: string;
  initialBest5kMinutes?: number;
  weeklyGoalKm: number;
  onUpdateWeeklyGoalKm: (km: number) => void;
  onAddRun: (entry: Omit<RunEntry, 'id'>) => void;
  onDeleteRun: (id: string) => void;
  onShareRun: (entry: RunEntry) => void;
  onAskCoachAboutRun: (prompt: string) => void;
}

export function formatPace(distanceKm: number, durationMin: number): string {
  if (distanceKm <= 0 || durationMin <= 0) return '—';
  const paceDecimal = durationMin / distanceKm;
  const mins = Math.floor(paceDecimal);
  const secs = Math.round((paceDecimal - mins) * 60);
  if (secs === 60) {
    return `${mins + 1}:00`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatSecondsToPace(secPerKm: number): string {
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.round(secPerKm % 60);
  if (secs === 60) return `${mins + 1}:00`;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const RunningView: React.FC<RunningViewProps> = ({
  runs,
  studentName,
  initialBest5kMinutes = 24.5,
  weeklyGoalKm,
  onUpdateWeeklyGoalKm,
  onAddRun,
  onDeleteRun,
  onShareRun,
  onAskCoachAboutRun,
}) => {
  // Run logger form state
  const [runType, setRunType] = useState<RunType>('Rodagem');
  const [distanceKm, setDistanceKm] = useState<number>(5.0);
  const [durationMin, setDurationMin] = useState<number>(26.5);
  const [terrain, setTerrain] = useState<RunTerrain>('Asfalto');
  const [rpe, setRpe] = useState<number>(7.5);
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState<string>('');

  // Chart & pace calculator state
  const [chartMetric, setChartMetric] = useState<'distance' | 'pace'>('distance');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [best5kMinutes, setBest5kMinutes] = useState<number>(initialBest5kMinutes);
  const [editingGoal, setEditingGoal] = useState(false);

  useEffect(() => {
    setBest5kMinutes(initialBest5kMinutes);
  }, [initialBest5kMinutes]);

  const sortedRuns = useMemo(
    () => [...runs].sort((a, b) => a.date.localeCompare(b.date)),
    [runs]
  );

  // Weekly km (last 7 days from most recent date or today)
  const weeklyKm = useMemo(() => {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    return runs
      .filter((r) => r.date >= sevenDaysAgo)
      .reduce((sum, r) => sum + r.distanceKm, 0);
  }, [runs]);

  const totalKm = useMemo(
    () => runs.reduce((sum, r) => sum + r.distanceKm, 0),
    [runs]
  );

  const bestPaceRun = useMemo(() => {
    if (runs.length === 0) return null;
    return runs.reduce((best, curr) => {
      const currPace = curr.durationMin / curr.distanceKm;
      const bestPace = best.durationMin / best.distanceKm;
      return currPace < bestPace ? curr : best;
    });
  }, [runs]);

  const livePace = formatPace(distanceKm, durationMin);
  const liveSpeedKmh =
    durationMin > 0 && distanceKm > 0
      ? ((distanceKm / durationMin) * 60).toFixed(1)
      : '—';
  const liveCalories =
    distanceKm > 0 ? Math.round(distanceKm * 68) : 0;

  const weeklyProgressPct = Math.min(
    100,
    Math.round((weeklyKm / Math.max(1, weeklyGoalKm)) * 100)
  );

  // Pace zones derived from 5K reference
  const paceZones = useMemo(() => {
    const baseSecPerKm = (best5kMinutes * 60) / 5;
    return [
      {
        zone: 'Z1 · Regenerativo',
        paceRange: `${formatSecondsToPace(baseSecPerKm + 75)} – ${formatSecondsToPace(baseSecPerKm + 100)} /km`,
        purpose: 'Soltura pós-treino pesado de pernas',
      },
      {
        zone: 'Z2 · Base Aeróbica',
        paceRange: `${formatSecondsToPace(baseSecPerKm + 50)} – ${formatSecondsToPace(baseSecPerKm + 74)} /km`,
        purpose: 'Resistência cardiovascular sem fadiga excessiva',
      },
      {
        zone: 'Z3 · Tempo / Limiar',
        paceRange: `${formatSecondsToPace(baseSecPerKm + 18)} – ${formatSecondsToPace(baseSecPerKm + 34)} /km`,
        purpose: 'Sustentar ritmo forte por 20–40 min',
      },
      {
        zone: 'Z4 · VO2Máx / Tiros',
        paceRange: `${formatSecondsToPace(Math.max(180, baseSecPerKm - 18))} – ${formatSecondsToPace(baseSecPerKm)} /km`,
        purpose: 'Tiros de 400m a 1000m para baixar tempo',
      },
    ];
  }, [best5kMinutes]);

  const racePredictions = useMemo(() => {
    const t5 = best5kMinutes;
    const t10 = t5 * Math.pow(10 / 5, 1.06);
    const t21 = t5 * Math.pow(21.097 / 5, 1.06);
    const fmtTotal = (mins: number) => {
      const h = Math.floor(mins / 60);
      const m = Math.floor(mins % 60);
      const s = Math.round((mins - Math.floor(mins)) * 60);
      if (h > 0) {
        return `${h}h${m.toString().padStart(2, '0')}m`;
      }
      return `${m}:${s.toString().padStart(2, '0')}`;
    };
    return {
      k5: fmtTotal(t5),
      k10: fmtTotal(t10),
      k21: fmtTotal(t21),
    };
  }, [best5kMinutes]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (distanceKm <= 0 || durationMin <= 0) return;
    onAddRun({
      type: runType,
      distanceKm: Number(distanceKm.toFixed(2)),
      durationMin: Number(durationMin.toFixed(1)),
      terrain,
      rpe,
      notes: notes.trim() || undefined,
      date,
    });
    setNotes('');
  };

  // SVG Chart
  const chartW = 640;
  const chartH = 210;
  const padX = 42;
  const padY = 26;

  const chartPoints = useMemo(() => {
    if (sortedRuns.length === 0) return [];
    const values = sortedRuns.map((r) =>
      chartMetric === 'distance' ? r.distanceKm : r.durationMin / r.distanceKm
    );
    const minV = Math.max(0, Math.min(...values) * 0.85);
    const maxV = Math.max(...values) * 1.12;
    const spanV = Math.max(0.5, maxV - minV);

    return sortedRuns.map((run, idx) => {
      const val =
        chartMetric === 'distance'
          ? run.distanceKm
          : run.durationMin / run.distanceKm;
      const x =
        sortedRuns.length === 1
          ? chartW / 2
          : padX + (idx / (sortedRuns.length - 1)) * (chartW - padX * 2);
      const y =
        chartH - padY - ((val - minV) / spanV) * (chartH - padY * 2);
      return {
        x,
        y,
        run,
        pace: formatPace(run.distanceKm, run.durationMin),
      };
    });
  }, [sortedRuns, chartMetric]);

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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#06B6D4]">
            Motor Aeróbico · Aluno: {studentName}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mt-1">
            Corrida & Condicionamento Híbrido
          </h1>
          <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD] mt-1">
            Registre sessões de corrida, calcule zonas de pace e equilibre o volume semanal de {studentName} com a musculação.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onAskCoachAboutRun(
              `Monte a semana ideal para ${studentName} conciliando corrida (Z2 + tiros, referência 5K em ${best5kMinutes} min) com o treino de força sem comprometer cargas.`
            )
          }
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white dark:bg-[#132026] border border-[#06B6D4]/60 hover:border-[#06B6D4] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap transition-colors"
        >
          <Sparkles className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
          <span>Ajustar Corrida no Copiloto IA</span>
        </button>
      </div>

      {/* 4-Column Running KPI Strip */}
      <section aria-label="Resumo de corrida" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-2">
          <div className="flex items-center justify-between text-xs text-[#4A626D] dark:text-[#8FA3AD]">
            <span>Meta Semanal</span>
            <button
              type="button"
              onClick={() => setEditingGoal((v) => !v)}
              className="text-[#06B6D4] font-semibold hover:underline"
            >
              {editingGoal ? 'OK' : 'Editar'}
            </button>
          </div>
          {editingGoal ? (
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={5}
                max={150}
                value={weeklyGoalKm}
                onChange={(e) => onUpdateWeeklyGoalKm(Math.max(5, Number(e.target.value)))}
                className="w-20 min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] font-mono-tabular text-sm text-slate-900 dark:text-white"
              />
              <span className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">km/sem</span>
            </div>
          ) : (
            <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {weeklyKm.toFixed(1)}{' '}
              <span className="text-sm font-normal text-[#4A626D] dark:text-[#8FA3AD]">
                / {weeklyGoalKm} km
              </span>
            </p>
          )}
          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#0A0F12] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#06B6D4] transition-all duration-300"
              style={{ width: `${weeklyProgressPct}%` }}
            />
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026]">
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">Melhor Pace</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {bestPaceRun
              ? formatPace(bestPaceRun.distanceKm, bestPaceRun.durationMin)
              : '—'}{' '}
            <span className="text-sm font-normal text-[#4A626D] dark:text-[#8FA3AD]">/km</span>
          </p>
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] truncate mt-0.5">
            {bestPaceRun
              ? `${bestPaceRun.distanceKm}km · ${bestPaceRun.type}`
              : 'Sem registro'}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026]">
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">Volume Acumulado</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {totalKm.toFixed(1)}{' '}
            <span className="text-sm font-normal text-[#4A626D] dark:text-[#8FA3AD]">km</span>
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026]">
          <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">Corridas Logadas</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {runs.length}
          </p>
        </div>
      </section>

      {/* Main Split: Chart + Log Run Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 p-6 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                Evolução de Corrida
              </p>
              <div className="flex items-center gap-2 mt-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] w-fit">
                <button
                  type="button"
                  onClick={() => setChartMetric('distance')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    chartMetric === 'distance'
                      ? 'bg-white dark:bg-[#132026] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                      : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent'
                  }`}
                >
                  Distância (km)
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('pace')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    chartMetric === 'pace'
                      ? 'bg-white dark:bg-[#132026] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                      : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent'
                  }`}
                >
                  Ritmo (min/km)
                </button>
              </div>
            </div>

            {activePoint && (
              <div className="text-right text-xs space-y-0.5">
                <p className="text-[#4A626D] dark:text-[#8FA3AD] font-mono-tabular">
                  {activePoint.run.date} · {activePoint.run.type}
                </p>
                <p className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  {activePoint.run.distanceKm} km em {activePoint.run.durationMin} min (
                  {activePoint.pace} /km)
                </p>
              </div>
            )}
          </div>

          {sortedRuns.length === 0 ? (
            <div className="h-[210px] rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-dashed border-slate-200 dark:border-[#1E333D] flex flex-col items-center justify-center text-center p-6 space-y-1">
              <Footprints className="w-6 h-6 text-[#06B6D4]" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Nenhuma corrida registrada ainda
              </p>
              <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                Use o formulário ao lado para registrar seu primeiro treino.
              </p>
            </div>
          ) : (
            <div className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full h-52 overflow-visible"
                role="img"
                aria-label="Gráfico de evolução de corrida"
              >
                <defs>
                  <linearGradient id="runAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.30" />
                    <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.0" />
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
                      className="text-slate-200 dark:text-[#1E333D]"
                      strokeDasharray="4 4"
                    />
                  );
                })}

                {areaPath && <path d={areaPath} fill="url(#runAreaGrad)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#06B6D4"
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
                      key={pt.run.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onClick={() => setHoveredIdx(idx)}
                    >
                      <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 6 : 4.5}
                        fill={isActive ? '#06B6D4' : '#0A0F12'}
                        stroke="#06B6D4"
                        strokeWidth="2.5"
                      />
                      <text
                        x={pt.x}
                        y={chartH - 6}
                        textAnchor="middle"
                        className="fill-[#4A626D] dark:fill-[#8FA3AD] text-[10px] font-mono"
                      >
                        {pt.run.date.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Open Hybrid Fatigue & Pace Insight */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
            <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <p className="text-[#4A626D] dark:text-[#8FA3AD]">Carga Aeróbica do Aluno</p>
                <p className="font-semibold text-[#0891B2] dark:text-[#06B6D4] mt-0.5">
                  Equilibrada ({weeklyKm.toFixed(1)} km na semana)
                </p>
              </div>
              <div>
                <p className="text-[#4A626D] dark:text-[#8FA3AD]">Janela Ideal p/ Tiros</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  48h após Agachamento pesado
                </p>
              </div>
              <div>
                <p className="text-[#4A626D] dark:text-[#8FA3AD]">Meta Sugerida (5K)</p>
                <p className="font-mono-tabular font-bold text-[#00A854] dark:text-[#00E676] mt-0.5">
                  Sub {(best5kMinutes - 0.6).toFixed(1)} min nas próximas 4 sem
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Log Run Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 p-6 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3.5">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Registrar Corrida
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                  Tipo
                </label>
                <select
                  value={runType}
                  onChange={(e) => setRunType(e.target.value as RunType)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
                >
                  <option value="Rodagem">Rodagem</option>
                  <option value="Intervalado">Intervalado</option>
                  <option value="Tempo Run">Tempo Run</option>
                  <option value="Longão">Longão</option>
                  <option value="Prova">Prova</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                  Terreno
                </label>
                <select
                  value={terrain}
                  onChange={(e) => setTerrain(e.target.value as RunTerrain)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white"
                >
                  <option value="Asfalto">Asfalto</option>
                  <option value="Esteira">Esteira</option>
                  <option value="Parque / Terra">Parque / Terra</option>
                  <option value="Pista">Pista</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                  Distância (km)
                </label>
                <input
                  type="number"
                  min={0.2}
                  max={100}
                  step="0.1"
                  required
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                  Duração (min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  step="0.1"
                  required
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Live Pace & Speed Readout */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Pace</p>
                <p className="font-mono-tabular text-sm font-bold text-[#00A854] dark:text-[#00E676]">
                  {livePace} /km
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Velocidade</p>
                <p className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                  {liveSpeedKmh} km/h
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Gasto Est.</p>
                <p className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                  {liveCalories} kcal
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                  Esforço (RPE)
                </label>
                <input
                  type="number"
                  min={4}
                  max={10}
                  step="0.5"
                  value={rpe}
                  onChange={(e) => setRpe(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                  Data
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]">
                Observações (opcional)
              </label>
              <input
                type="text"
                maxLength={100}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Vento contra, sensação leve nas pernas"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] text-sm text-slate-900 dark:text-white placeholder:text-[#8FA3AD]/70"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-sm font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Salvar Corrida</span>
          </button>
        </form>
      </div>

      {/* Pace Zones Calculator + Ready Hybrid Workouts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 p-6 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-[#06B6D4] font-medium">Calculadora de Ritmo</p>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Suas Zonas de Pace
              </h2>
            </div>
            <Timer className="w-5 h-5 text-[#00E676]" aria-hidden="true" />
          </div>

          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D]">
            <label
              htmlFor="best-5k-input"
              className="text-xs font-medium text-[#4A626D] dark:text-[#8FA3AD]"
            >
              Seu melhor 5K (min)
            </label>
            <input
              id="best-5k-input"
              type="number"
              min={14}
              max={60}
              step="0.5"
              value={best5kMinutes}
              onChange={(e) =>
                setBest5kMinutes(Math.max(14, Math.min(60, Number(e.target.value))))
              }
              className="w-24 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-sm font-mono-tabular font-bold text-right text-[#00A854] dark:text-[#00E676]"
            />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#1E333D]">
            {paceZones.map((z) => (
              <div key={z.zone} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{z.zone}</p>
                  <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">{z.purpose}</p>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[#06B6D4] whitespace-nowrap">
                  {z.paceRange}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-[#1E333D] grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0A0F12]">
              <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Projeção 5K</p>
              <p className="font-mono-tabular text-sm font-bold text-[#00A854] dark:text-[#00E676] mt-0.5">
                {racePredictions.k5}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0A0F12]">
              <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Projeção 10K</p>
              <p className="font-mono-tabular text-sm font-bold text-[#00A854] dark:text-[#00E676] mt-0.5">
                {racePredictions.k10}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0A0F12]">
              <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">Meia 21K</p>
              <p className="font-mono-tabular text-sm font-bold text-[#00A854] dark:text-[#00E676] mt-0.5">
                {racePredictions.k21}
              </p>
            </div>
          </div>
        </div>

        {/* Hybrid Running Workout Templates + Run Log */}
        <div className="lg:col-span-7 space-y-5">
          <div className="p-6 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Sessões de Corrida Híbrida
              </h2>
              <Activity className="w-5 h-5 text-[#06B6D4]" aria-hidden="true" />
            </div>

            <div className="space-y-3">
              {RUNNING_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#06B6D4]">
                      {tpl.type} · {tpl.targetDistance}
                    </span>
                    <span className="text-[#4A626D] dark:text-[#8FA3AD]">{tpl.intensity}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{tpl.title}</p>
                  <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed">
                    {tpl.structure}
                  </p>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#1E333D]">
                    <p className="text-[11px] text-[#4A626D] dark:text-[#8FA3AD]">
                      Dica híbrida: {tpl.hybridTip}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onAskCoachAboutRun(
                          `Adapte o treino "${tpl.title}" para o meu nível e ritmo atual de 5K em ${best5kMinutes} minutos.`
                        )
                      }
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] text-xs font-semibold text-slate-900 dark:text-white hover:border-[#06B6D4] whitespace-nowrap shrink-0 transition-colors"
                    >
                      Personalizar com IA
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Logged Runs List */}
          <div className="p-6 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-4">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Histórico de Corridas
            </h2>
            {sortedRuns.length === 0 ? (
              <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD]">
                Nenhuma corrida registrada ainda.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#1E333D]">
                {[...sortedRuns].reverse().map((run) => {
                  const pace = formatPace(run.distanceKm, run.durationMin);
                  return (
                    <div
                      key={run.id}
                      className="py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                            {run.distanceKm.toFixed(1)} km
                          </span>
                          <span className="text-[#8FA3AD]">·</span>
                          <span className="font-mono-tabular font-semibold text-[#06B6D4]">
                            {pace} /km
                          </span>
                          <span className="text-[#8FA3AD]">·</span>
                          <span className="font-mono-tabular text-xs text-slate-700 dark:text-white">
                            {run.durationMin} min
                          </span>
                          <span className="text-[#8FA3AD]">·</span>
                          <span className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">
                            {run.type} ({run.terrain})
                          </span>
                        </div>
                        <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] truncate">
                          <span className="font-mono-tabular">{run.date}</span> · RPE {run.rpe}
                          {run.notes ? ` · ${run.notes}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onShareRun(run)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4A626D] dark:text-[#8FA3AD] hover:text-[#06B6D4] hover:bg-slate-100 dark:hover:bg-[#0A0F12] transition-colors"
                          title="Compartilhar corrida na Comunidade"
                          aria-label="Compartilhar corrida na comunidade"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRun(run.id)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#8FA3AD] hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-[#0A0F12] transition-colors"
                          aria-label="Excluir corrida"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
