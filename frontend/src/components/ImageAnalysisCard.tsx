import React from 'react';
import { AlertTriangle, Cpu, FlaskConical } from 'lucide-react';
import type { AIAssessmentItem } from '../lib/types';
import { useI18n } from '../i18n';
import { StatusBadge } from './ui';

export const ImageAnalysisCard: React.FC<{ assessments: AIAssessmentItem[] }> = ({ assessments }) => {
  const { t, pickText } = useI18n();
  if (!assessments || assessments.length === 0) return null;

  return (
    <div className="space-y-4">
      {/* Mandatory scientific warning wherever visual screening is shown */}
      <div className="rounded-md border border-red-300 bg-red-50/85 p-3.5 text-red-950">
        <div className="flex items-start gap-2.5">
          <FlaskConical className="h-5 w-5 shrink-0 text-red-700 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-xs leading-relaxed">
            <div className="font-bold">{t.report.aiSafetyTitle}</div>
            <p>{t.report.aiSafetyBody}</p>
          </div>
        </div>
      </div>

      {assessments.map((a) => (
        <div key={a.id} className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-jal-border pb-2.5">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-jal-ocean shrink-0" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold text-jal-deep">{a.model_name}</div>
                <div className="text-[11px] text-jal-slate">
                  {t.report.aiEngineProvider}: {a.provider} {a.model_version ? `(${a.model_version})` : ''}
                </div>
              </div>
            </div>
            <StatusBadge status={a.execution_status} />
          </div>

          <p className="text-xs text-jal-navy leading-relaxed">
            {pickText(a.preliminary_summary_en, a.preliminary_summary_ta)}
          </p>

          {a.execution_status === 'executed' && (
            <>
              <div className="text-[11px] text-jal-slate">
                <strong>{t.report.aiEngineStatus}:</strong>{' '}
                {a.confidence_score !== null && a.confidence_score !== undefined
                  ? `${Math.round(a.confidence_score * 100)}%`
                  : t.report.aiConfidenceNotAvailable}
              </div>

              <div>
                <div className="text-xs font-semibold text-jal-deep mb-1.5">{t.report.aiIndicatorsTitle}</div>
                {a.indicators && a.indicators.length > 0 ? (
                  <ul className="space-y-1.5">
                    {a.indicators.map((ind, idx) => (
                      <li key={idx} className="flex flex-wrap items-center justify-between gap-2 rounded border border-jal-border bg-jal-ice/60 px-2.5 py-1.5 text-xs">
                        <span className="text-jal-navy">{pickText(ind.label_en, ind.label_ta) || ind.code}</span>
                        {ind.measured_ratio_pct !== undefined && (
                          <span className="font-mono text-[11px] text-jal-deep">{ind.measured_ratio_pct}%</span>
                        )}
                        {ind.points !== undefined && (
                          <span className="font-mono text-[11px] font-semibold text-jal-ocean">+{ind.points}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-jal-slate">{t.report.aiNoIndicators}</p>
                )}
              </div>

              {a.recommended_steps && a.recommended_steps.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-jal-deep mb-1">{t.report.aiStepsTitle}</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-xs text-jal-slate">
                    {a.recommended_steps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {a.error_message && (
            <div className="flex items-start gap-1.5 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{a.error_message}</span>
            </div>
          )}

          <div className="border-t border-jal-border pt-2 text-[11px] text-jal-slate leading-relaxed">
            <strong>{t.report.aiLimitationsTitle}:</strong> {pickText(a.limitations_en, a.limitations_ta)}
          </div>
        </div>
      ))}
    </div>
  );
};
