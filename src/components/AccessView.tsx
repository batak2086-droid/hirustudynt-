import { ArrowLeft, Database, KeyRound, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { AppView, KeyStatusResponse } from '../types';

interface AccessViewProps {
  onNavigate: (view: AppView) => void;
  onRefreshCatalog: () => void;
}

export function AccessView({ onNavigate, onRefreshCatalog }: AccessViewProps) {
  const [status, setStatus] = useState<KeyStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [rotating, setRotating] = useState(false);

  const loadStatus = useCallback((rotate = false) => {
    if (rotate) setRotating(true);
    else setLoading(true);
    fetch(`/api/key-status${rotate ? '?rotate=1' : ''}`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.catalog) setStatus(data);
      })
      .catch(() => {})
      .finally(() => {
        setLoading(false);
        setRotating(false);
      });
  }, []);

  useEffect(() => {
    loadStatus(false);
  }, [loadStatus]);

  const metrics = [
    { label: 'Total Batches', value: status?.catalog?.batches ?? 70 },
    { label: 'Indexed Folders', value: status?.catalog?.folders ?? 10476 },
    { label: 'Total Study Items', value: status?.catalog?.items ?? 40532 },
    { label: 'Video Lectures', value: status?.catalog?.videos ?? 17719 },
    { label: 'PDF Class Notes', value: status?.catalog?.pdfs ?? 21370 },
    { label: 'Mock Tests', value: status?.catalog?.tests ?? 1443 },
  ];

  return (
    <div className="relative z-10 mx-auto w-full max-w-4xl px-4 pt-6 pb-14 sm:px-6">
      <button
        type="button"
        onClick={() => onNavigate({ name: 'home', tab: 'latest' })}
        className="mb-5 inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#111114] px-3.5 text-xs font-medium text-zinc-300 hover:border-white/25 hover:text-white cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Batches</span>
      </button>

      <div className="hiru-surface rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs text-zinc-500">HIRU STYDY · Cloned Live Database</p>
            <h1 className="font-display mt-1 text-2xl font-bold text-white">
              Database & Stream Access
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                loadStatus(true);
                onRefreshCatalog();
              }}
              disabled={rotating}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${rotating ? 'animate-spin' : ''}`} />
              <span>{rotating ? 'Refreshing...' : 'Refresh & Rotate Key'}</span>
            </button>
          </div>
        </div>

        {/* Stream Key Block */}
        <div className="mt-6 rounded-xl border border-white/[0.08] bg-[#0b0b0e] p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-200">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-zinc-500">Active Stream Access Key</p>
                <p className="font-mono mt-0.5 text-base font-semibold text-white tabular-nums">
                  {loading ? 'Loading...' : status?.key?.masked || 'HS-ACTIVE-KEY'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-medium">
              {status?.key?.hasKey && !status?.key?.expired ? (
                <span className="inline-flex items-center gap-1.5 text-zinc-200">
                  <CheckCircle2 className="h-4 w-4 text-zinc-100" />
                  <span>Active Stream Session</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-zinc-400">
                  <AlertCircle className="h-4 w-4" />
                  <span>Standby Mode</span>
                </span>
              )}
            </div>
          </div>

          {status?.key?.expiresAt && (
            <p className="mt-3 border-t border-white/[0.06] pt-3 font-mono text-xs text-zinc-500 tabular-nums">
              Valid until: {new Date(status.key.expiresAt).toLocaleString()}
            </p>
          )}
        </div>

        {/* Database Catalog Numbers */}
        <div className="mt-7">
          <div className="mb-3 flex items-center gap-2">
            <Database className="h-4 w-4 text-zinc-400" />
            <h2 className="font-display text-sm font-semibold text-zinc-200">
              Synchronized Catalog Inventory
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {metrics.map((m) => (
              <div
                key={m.label}
                className="rounded-xl border border-white/[0.08] bg-[#141418] p-4"
              >
                <p className="text-xs text-zinc-500">{m.label}</p>
                <p className="font-mono mt-1.5 text-2xl font-semibold text-white tabular-nums">
                  {m.value.toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
