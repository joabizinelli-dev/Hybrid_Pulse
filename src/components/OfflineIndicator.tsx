import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-6 left-4 sm:left-6 z-50 px-4 py-2.5 rounded-2xl bg-amber-500 text-slate-950 text-xs font-semibold shadow-xl inline-flex items-center gap-2"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Modo Offline — Treinos e cargas salvos no dispositivo</span>
    </div>
  );
};
