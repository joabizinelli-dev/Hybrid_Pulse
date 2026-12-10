import React, { useState } from 'react';
import { Download, Laptop, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) {
        setShowGuide(true);
      }
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-[#FF4D2E] transition-colors whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5 text-[#FF4D2E]" aria-hidden="true" />
        <span>{isInstallable ? 'Instalar App' : 'App Multiplataforma'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium text-[#FF4D2E]">
                  iOS · Android · Windows · macOS
                </p>
                <h2
                  id="pwa-guide-title"
                  className="font-display text-2xl font-bold text-slate-900 dark:text-white"
                >
                  Instalar Hybrid Pulse
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Fechar guia de instalação"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    await install();
                    setShowGuide(false);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Instalar Agora Neste Dispositivo</span>
                </button>
              )}

              <div className="space-y-3">
                <div
                  className={`p-4 rounded-2xl border ${
                    platform === 'ios'
                      ? 'border-[#FF4D2E] bg-[#FF4D2E]/5'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D12]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Smartphone className="w-4 h-4 text-[#FF4D2E]" aria-hidden="true" />
                    <span>iPhone e iPad (Safari)</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    1. Abra o app no Safari e toque no botão <strong>Compartilhar</strong>.<br />
                    2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                  </p>
                </div>

                <div
                  className={`p-4 rounded-2xl border ${
                    platform === 'android'
                      ? 'border-[#FF4D2E] bg-[#FF4D2E]/5'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D12]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Smartphone className="w-4 h-4 text-[#FF4D2E]" aria-hidden="true" />
                    <span>Android (Chrome / Edge)</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    1. Toque no menu <strong>⋮</strong> no canto superior direito do Chrome.<br />
                    2. Selecione <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
                  </p>
                </div>

                <div
                  className={`p-4 rounded-2xl border ${
                    platform === 'desktop'
                      ? 'border-[#FF4D2E] bg-[#FF4D2E]/5'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D12]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Laptop className="w-4 h-4 text-[#FF4D2E]" aria-hidden="true" />
                    <span>Desktop (Windows, macOS e Linux)</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    1. No Chrome ou Edge, clique no ícone de <strong>Instalar</strong> na barra de endereço.<br />
                    2. O Hybrid Pulse abrirá em janela dedicada e funcionará mesmo offline para seus treinos salvos.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
