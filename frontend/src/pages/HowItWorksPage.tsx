import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useI18n } from '../i18n';
import { SectionHeader } from '../components/ui';

export const HowItWorksPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-10">
      <SectionHeader title={t.howItWorks.title} subtitle={t.howItWorks.subtitle} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {t.howItWorks.steps.map((s) => (
          <div key={s.title} className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-2">
            <h2 className="text-base font-bold text-jal-deep">{s.title}</h2>
            <p className="text-sm text-jal-slate leading-relaxed">{s.desc}</p>
          </div>
        ))}
      </div>

      <section className="rounded-md border border-jal-border bg-jal-card p-6 shadow-card space-y-4">
        <div>
          <h2 className="text-lg font-bold text-jal-deep">{t.howItWorks.demoFlowTitle}</h2>
          <p className="text-xs text-jal-slate mt-1">{t.howItWorks.demoFlowSubtitle}</p>
        </div>
        <ol className="space-y-3">
          {t.howItWorks.demoFlowSteps.map((step, i) => (
            <li key={i} className="flex items-start gap-3 text-sm text-jal-navy">
              <CheckCircle2 className="h-4 w-4 text-jal-ocean shrink-0 mt-0.5" aria-hidden="true" />
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link to="/report" className="inline-flex items-center gap-1.5 rounded-md bg-jal-deep px-4 py-2 text-xs font-semibold text-white hover:bg-jal-ocean">
            <span>{t.nav.report}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link to="/digital-twin" className="inline-flex items-center gap-1.5 rounded-md border border-jal-border bg-jal-ice px-4 py-2 text-xs font-semibold text-jal-deep hover:bg-jal-sidebar">
            <span>{t.nav.digitalTwin}</span>
          </Link>
        </div>
      </section>
    </div>
  );
};
