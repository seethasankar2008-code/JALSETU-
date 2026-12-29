import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Droplets,
  Inbox,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n';

export const ProvenanceBadge: React.FC<{ status: string; className?: string }> = ({ status, className = '' }) => {
  const { t } = useI18n();
  const styles: Record<string, string> = {
    verified_reference: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    measured: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    manually_verified: 'bg-teal-50 text-teal-800 border-teal-200',
    imported: 'bg-jal-secondary text-sky-800 border-sky-200',
    simulated: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    model_predicted: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    estimated: 'bg-jal-secondary text-slate-700 border-slate-300',
    demonstration: 'bg-amber-50 text-amber-900 border-amber-300',
    demonstration_only: 'bg-amber-50 text-amber-900 border-amber-300',
    citizen_reported: 'bg-cyan-50 text-cyan-900 border-cyan-200',
    unavailable: 'bg-jal-secondary text-slate-600 border-slate-300',
    integrated_reference: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    csv_import_ready: 'bg-jal-secondary text-sky-800 border-sky-200',
    integration_pending: 'bg-amber-50 text-amber-900 border-amber-200',
    platform_activity_only: 'bg-jal-secondary text-slate-700 border-slate-300',
  };
  const label = t.provenance[status] || status.replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap ${
        styles[status] || 'bg-jal-secondary text-slate-700 border-slate-200'
      } ${className}`}
    >
      <Database className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const { t } = useI18n();
  const styles: Record<string, string> = {
    submitted: 'bg-jal-secondary text-slate-800 border-slate-300',
    under_review: 'bg-jal-secondary text-sky-900 border-sky-200',
    verified: 'bg-cyan-50 text-cyan-900 border-cyan-200',
    assigned: 'bg-blue-50 text-blue-900 border-blue-200',
    in_progress: 'bg-amber-50 text-amber-900 border-amber-200',
    resolved: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    rejected: 'bg-red-50 text-red-900 border-red-200',
    reopened: 'bg-orange-50 text-orange-900 border-orange-200',
    executed: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    unavailable: 'bg-jal-secondary text-slate-700 border-slate-300',
    failed: 'bg-red-50 text-red-900 border-red-200',
    completed: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    not_requested: 'bg-jal-secondary text-slate-600 border-slate-200',
    clean: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    duplicate_suspect: 'bg-amber-50 text-amber-900 border-amber-300',
    spam_suspect: 'bg-red-50 text-red-900 border-red-300',
    under_moderation: 'bg-orange-50 text-orange-900 border-orange-300',
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap ${
        styles[status] || 'bg-jal-secondary text-slate-700 border-slate-200'
      }`}
    >
      {t.status[status] || status.replace(/_/g, ' ')}
    </span>
  );
};

export const PriorityBadge: React.FC<{ level: string; score?: number }> = ({ level, score }) => {
  const { t } = useI18n();
  const styles: Record<string, string> = {
    low: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    moderate: 'bg-amber-50 text-amber-900 border-amber-200',
    high: 'bg-orange-50 text-orange-900 border-orange-200',
    critical: 'bg-red-50 text-red-900 border-red-300',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap ${
        styles[level] || styles.moderate
      }`}
    >
      <span>{t.priority[level] || level}</span>
      {score !== undefined && <span className="opacity-80">({Math.round(score)})</span>}
    </span>
  );
};

export const MetricStat: React.FC<{
  label: string;
  value: string | number;
  sublabel?: string;
  provenance?: string;
  icon?: React.ReactNode;
}> = ({ label, value, sublabel, provenance, icon }) => (
  <div className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card flex flex-col justify-between gap-2 min-w-0">
    <div className="flex items-start justify-between gap-2">
      <span className="text-xs font-medium text-jal-slate leading-snug">{label}</span>
      {icon && <span className="text-jal-ocean shrink-0">{icon}</span>}
    </div>
    <div className="text-2xl font-bold tracking-tight text-jal-deep break-words">{value}</div>
    {(sublabel || provenance) && (
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {sublabel && <span className="text-xs text-jal-slate">{sublabel}</span>}
        {provenance && <ProvenanceBadge status={provenance} />}
      </div>
    )}
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label }) => {
  const { t } = useI18n();
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center gap-2.5 rounded-md border border-jal-border bg-jal-card px-6 py-12 text-sm text-jal-slate">
      <Loader2 className="h-5 w-5 animate-spin text-jal-ocean" aria-hidden="true" />
      <span>{label || t.common.loading}</span>
    </div>
  );
};

export const ErrorState: React.FC<{ message?: string; onRetry?: () => void }> = ({ message, onRetry }) => {
  const { t } = useI18n();
  return (
    <div role="alert" className="rounded-md border border-red-200 bg-red-50/70 p-6 text-red-900">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
        <div className="space-y-2 min-w-0">
          <h3 className="text-sm font-semibold">{t.common.errorTitle}</h3>
          {message && <p className="text-sm text-red-800 break-words">{message}</p>}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-jal-card px-3 py-1.5 text-xs font-medium text-red-900 hover:bg-red-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.common.retry}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{ title?: string; description?: string }> = ({ title, description }) => {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-jal-border bg-jal-card px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-jal-slate/70 mb-2" aria-hidden="true" />
      <h3 className="text-sm font-semibold text-jal-navy">{title || t.common.emptyTitle}</h3>
      <p className="mt-1 max-w-md text-xs text-jal-slate">{description || t.common.emptyDesc}</p>
    </div>
  );
};

export const PermissionDeniedState: React.FC = () => {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-xl rounded-md border border-amber-300 bg-amber-50 p-6 text-amber-950">
      <div className="flex items-start gap-3">
        <ShieldAlert className="h-6 w-6 shrink-0 text-amber-800 mt-0.5" aria-hidden="true" />
        <div>
          <h2 className="text-base font-semibold">{t.common.unavailableTitle}</h2>
          <p className="mt-1 text-sm">{t.common.permissionDenied}</p>
        </div>
      </div>
    </div>
  );
};

export const InfoBanner: React.FC<{
  tone?: 'info' | 'warning' | 'danger';
  title?: string;
  children: React.ReactNode;
}> = ({ tone = 'info', title, children }) => {
  const map = {
    info: 'border-sky-200 bg-jal-secondary text-jal-navy',
    warning: 'border-amber-300 bg-amber-50/80 text-amber-950',
    danger: 'border-red-300 bg-red-50/80 text-red-950',
  };
  const Icon = tone === 'info' ? Info : AlertTriangle;
  return (
    <div className={`rounded-md border p-3.5 text-sm ${map[tone]}`}>
      <div className="flex items-start gap-2.5">
        <Icon className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5 min-w-0">
          {title && <div className="font-semibold text-xs uppercase tracking-wide">{title}</div>}
          <div className="text-xs leading-relaxed">{children}</div>
        </div>
      </div>
    </div>
  );
};

export const SafePhoto: React.FC<{
  src: string;
  alt: string;
  caption?: string;
  className?: string;
}> = ({ src, alt, caption, className = 'aspect-[16/10] w-full' }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center rounded-md border border-jal-border bg-gradient-to-br from-jal-ice to-sky-100 text-jal-deep p-4 text-center ${className}`}
      >
        <Droplets className="h-8 w-8 text-jal-ocean/70 mb-2" aria-hidden="true" />
        <span className="text-xs font-medium text-jal-slate">{caption || alt}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover bg-jal-secondary ${className}`}
    />
  );
};

/** Accessible native HTML <dialog> modal with Esc close & backdrop light-dismiss. */
export const ModalDialog: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, onClose, children }) => {
  const ref = useRef<HTMLDialogElement | null>(null);
  const { t } = useI18n();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="jal-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="jal-modal-heading"
    >
      <div className="bg-jal-card">
        <div className="flex items-center justify-between gap-3 border-b border-jal-border bg-jal-sidebar px-5 py-3.5">
          <h2 id="jal-modal-heading" className="text-base font-semibold text-jal-deep">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded p-1 text-jal-slate hover:bg-jal-ice hover:text-jal-deep"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </dialog>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-jal-border pb-4 mb-6">
    <div className="space-y-1 min-w-0">
      <h1 className="text-2xl font-bold tracking-tight text-jal-deep">{title}</h1>
      {subtitle && <p className="text-sm text-jal-slate max-w-3xl leading-relaxed">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
