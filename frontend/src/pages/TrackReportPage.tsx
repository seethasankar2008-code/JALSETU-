import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Languages, Search } from 'lucide-react';
import { useI18n } from '../i18n';
import { apiFetch } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { ReportItem } from '../lib/types';
import { ImageAnalysisCard } from '../components/ImageAnalysisCard';
import { InfoBanner, PriorityBadge, ProvenanceBadge, SectionHeader, StatusBadge } from '../components/ui';

export const TrackReportPage: React.FC = () => {
  const { t, lang, pickText } = useI18n();
  const [sp] = useSearchParams();
  const [code, setCode] = useState(sp.get('code') || '');
  const [token, setToken] = useState(sp.get('token') || '');
  const [report, setReport] = useState<ReportItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trResult, setTrResult] = useState<{ status: string; translated_text: string | null; message: string; provider: string } | null>(null);
  const [translating, setTranslating] = useState(false);

  const lookup = async (c: string, tk: string) => {
    setLoading(true);
    setError(null);
    setTrResult(null);
    try {
      const data = await apiFetch<ReportItem>(
        `/reports/track?tracking_code=${encodeURIComponent(c.trim())}&tracking_token=${encodeURIComponent(tk.trim())}`,
      );
      setReport(data);
    } catch (err: any) {
      setReport(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const sc = sp.get('code');
    const st = sp.get('token');
    if (sc && st) lookup(sc, st);
  }, []);

  const handleTranslate = async (target: 'en' | 'ta') => {
    if (!report) return;
    setTranslating(true);
    try {
      const res = await apiFetch(`/reports/${report.id}/translate`, {
        method: 'POST',
        body: JSON.stringify({ target_language: target }),
      });
      setTrResult(res.translation);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTranslating(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <SectionHeader title={t.track.title} subtitle={t.track.subtitle} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(code, token);
        }}
        className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="trk-code" className="block text-xs font-semibold text-jal-navy mb-1">{t.track.codeLabel}</label>
            <input
              id="trk-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="JLS-2026-100102"
              className="w-full rounded-md border border-jal-border px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label htmlFor="trk-token" className="block text-xs font-semibold text-jal-navy mb-1">{t.track.tokenLabel}</label>
            <input
              id="trk-token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="DEMO-TOKEN-…"
              className="w-full rounded-md border border-jal-border px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-md bg-jal-deep px-4 py-2 text-sm font-semibold text-white hover:bg-jal-ocean disabled:opacity-60"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{loading ? t.track.lookingUp : t.track.lookupBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCode('JLS-2026-100102');
              setToken('DEMO-TOKEN-100102-TAMIL');
            }}
            className="text-[11px] font-medium text-jal-ocean hover:underline"
          >
            {t.track.sampleHint}
          </button>
        </div>
      </form>

      {error && <InfoBanner tone="danger">{error}</InfoBanner>}

      {report && (
        <div className="space-y-6">
          <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-jal-border pb-3">
              <div>
                <div className="font-mono text-lg font-bold text-jal-deep">{report.tracking_code}</div>
                <div className="text-xs text-jal-slate">
                  {t.categories[report.category] || report.category} • {pickText(report.region_name_en, report.region_name_ta)}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusBadge status={report.status} />
                <PriorityBadge level={report.priority_level} score={report.priority_score} />
                <ProvenanceBadge status={report.provenance_status} />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-jal-deep">{t.track.originalTextLabel} ({report.original_language.toUpperCase()})</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={translating}
                    onClick={() => handleTranslate('en')}
                    className="inline-flex items-center gap-1 rounded border border-jal-border bg-jal-ice px-2.5 py-1 text-[11px] font-medium text-jal-navy hover:bg-jal-sidebar"
                  >
                    <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.track.translateBtnEn}</span>
                  </button>
                  <button
                    type="button"
                    disabled={translating}
                    onClick={() => handleTranslate('ta')}
                    className="inline-flex items-center gap-1 rounded border border-jal-border bg-jal-ice px-2.5 py-1 text-[11px] font-medium text-jal-navy hover:bg-jal-sidebar"
                  >
                    <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.track.translateBtnTa}</span>
                  </button>
                </div>
              </div>
              <p className="rounded-md border border-jal-border bg-jal-ice/60 p-3 text-sm text-jal-navy leading-relaxed">
                {report.original_description}
              </p>

              {trResult && (
                <div className={`rounded-md border p-3 text-xs ${trResult.status === 'completed' ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : 'border-amber-200 bg-amber-50 text-amber-950'}`}>
                  <div className="font-semibold mb-1">
                    {t.track.translationLabel} ({t.status[trResult.status] || trResult.status})
                  </div>
                  {trResult.translated_text ? (
                    <p className="text-sm">{trResult.translated_text}</p>
                  ) : (
                    <p>{t.track.translationUnavailable}</p>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-jal-border pt-3 text-xs">
              <div>
                <div className="font-semibold text-jal-deep mb-1">{t.track.assignmentTitle}</div>
                {report.assignment ? (
                  <p className="text-jal-navy">{pickText(report.assignment.department_name_en, report.assignment.department_name_ta)}</p>
                ) : (
                  <p className="text-jal-slate">{t.track.unassigned}</p>
                )}
              </div>
              <div>
                <div className="font-semibold text-jal-deep mb-1">{t.common.coordinates}</div>
                <p className="font-mono text-jal-slate">{report.lat.toFixed(4)}, {report.lng.toFixed(4)} — {report.location_label}</p>
              </div>
            </div>
          </div>

          {/* Priority rationale & timeline */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-3">
              <h2 className="text-sm font-bold text-jal-deep">{t.track.timelineTitle}</h2>
              <ol className="space-y-3 border-l-2 border-jal-border pl-4">
                {report.history.map((h) => (
                  <li key={h.id} className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={h.new_status} />
                      <span className="text-[11px] text-jal-slate">{formatDateTime(h.created_at, lang)}</span>
                    </div>
                    {h.note && <p className="text-xs text-jal-navy">{h.note}</p>}
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-3">
              <h2 className="text-sm font-bold text-jal-deep">{t.track.priorityBreakdownTitle}</h2>
              <ul className="space-y-2 text-xs">
                {report.priority_rationale_json.map((f, i) => (
                  <li key={i} className="flex items-start justify-between gap-2 rounded border border-jal-border bg-jal-ice/60 px-3 py-2">
                    <span className="text-jal-navy">{f.reason_en}</span>
                    <span className="font-mono font-bold text-jal-ocean shrink-0">+{f.points}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Assessments */}
          {report.ai_assessments.length > 0 && (
            <ImageAnalysisCard assessments={report.ai_assessments} />
          )}
        </div>
      )}
    </div>
  );
};
