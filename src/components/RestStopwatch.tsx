import React, { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';

interface RestStopwatchProps {
  compact?: boolean;
}

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export const RestStopwatch: React.FC<RestStopwatchProps> = ({ compact = false }) => {
  const [targetSec, setTargetSec] = useState<number>(90);
  const [remainingSec, setRemainingSec] = useState<number>(90);
  const [running, setRunning] = useState<boolean>(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const selectPreset = (sec: number) => {
    setTargetSec(sec);
    setRemainingSec(sec);
    setRunning(true);
  };

  const toggleRun = () => {
    if (remainingSec === 0) {
      setRemainingSec(targetSec);
    }
    setRunning((r) => !r);
  };

  const reset = () => {
    setRunning(false);
    setRemainingSec(targetSec);
  };

  return (
    <div
      className={`rounded-2xl border border-[#06B6D4]/30 bg-white dark:bg-[#132026] ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      } flex flex-wrap items-center justify-between gap-3`}
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#0A0F12] border border-[#06B6D4]/40 flex items-center justify-center shrink-0">
          <Timer className="w-5 h-5 text-[#00E676]" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[11px] font-medium text-[#4A626D] dark:text-[#8FA3AD]">
            Cronômetro de Descanso
          </p>
          <p
            aria-live="polite"
            className="font-mono-tabular text-2xl font-bold leading-none mt-0.5 text-[#00A854] dark:text-[#00E676]"
          >
            {formatClock(remainingSec)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {[60, 90, 120].map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => selectPreset(sec)}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-mono-tabular font-semibold border transition-colors whitespace-nowrap ${
              targetSec === sec
                ? 'border-[#06B6D4] bg-[#06B6D4]/15 text-[#0A0F12] dark:text-white'
                : 'border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-[#4A626D] dark:text-[#8FA3AD] hover:border-[#06B6D4]'
            }`}
          >
            {sec}s
          </button>
        ))}

        <button
          type="button"
          onClick={toggleRun}
          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          {running ? (
            <>
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pausar</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{remainingSec === 0 ? 'Reiniciar' : 'Iniciar'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={reset}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#1E333D] bg-slate-50 dark:bg-[#0A0F12] text-[#4A626D] dark:text-[#8FA3AD] hover:border-[#06B6D4] hover:text-slate-900 dark:hover:text-white transition-colors"
          aria-label="Zerar cronômetro"
          title="Zerar cronômetro"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
