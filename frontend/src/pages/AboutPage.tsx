import React, { useEffect, useState } from 'react';
import { ExternalLink, Layers, ShieldCheck } from 'lucide-react';
import { useI18n } from '../i18n';
import { apiFetch } from '../lib/api';
import { ProvenanceBadge, SafePhoto, SectionHeader } from '../components/ui';

export const AboutPage: React.FC = () => {
  const { t, lang } = useI18n();
  const [sources, setSources] = useState<any[]>([]);
  const [credits, setCredits] = useState<any[]>([]);

  useEffect(() => {
    apiFetch('/public/data-sources').then(setSources).catch(() => setSources([]));
    fetch('/images/credits.json').then((r) => r.json()).then(setCredits).catch(() => setCredits([]));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-10">
      <SectionHeader title={t.about.title} subtitle={t.about.subtitle} />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-2">
          <h2 className="text-base font-bold text-jal-deep">{t.about.visionTitle}</h2>
          <p className="text-sm text-jal-slate leading-relaxed">{t.about.visionBody}</p>
        </div>
        <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-2">
          <div className="flex items-center gap-2 text-jal-deep">
            <ShieldCheck className="h-4 w-4 text-jal-ocean" aria-hidden="true" />
            <h2 className="text-base font-bold">{t.about.softwareOnlyTitle}</h2>
          </div>
          <p className="text-sm text-jal-slate leading-relaxed">{t.about.softwareOnlyBody}</p>
        </div>
        <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-2">
          <div className="flex items-center gap-2 text-jal-deep">
            <Layers className="h-4 w-4 text-jal-ocean" aria-hidden="true" />
            <h2 className="text-base font-bold">{t.about.sharedArchTitle}</h2>
          </div>
          <p className="text-sm text-jal-slate leading-relaxed">{t.about.sharedArchBody}</p>
        </div>
      </div>

      {/* Data Sources Table */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-jal-deep">{t.about.dataSourcesTitle}</h2>
        <div className="overflow-x-auto rounded-md border border-jal-border bg-jal-card shadow-card">
          <table className="jal-table w-full text-left text-xs">
            <caption className="sr-only">{t.about.dataSourcesTitle}</caption>
            <thead className="border-b border-jal-border">
              <tr>
                <th scope="col" className="px-4 py-3">{t.common.source}</th>
                <th scope="col" className="px-4 py-3">{t.common.statusLabel}</th>
                <th scope="col" className="px-4 py-3">Coverage</th>
                <th scope="col" className="px-4 py-3">Quality & License Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-jal-border">
              {sources.map((s) => (
                <tr key={s.id} className="align-top">
                  <td className="px-4 py-3 font-medium text-jal-deep">
                    <div>{s.name}</div>
                    <div className="text-[11px] font-normal text-jal-slate">{s.provider}</div>
                  </td>
                  <td className="px-4 py-3">
                    <ProvenanceBadge status={s.integration_status} />
                  </td>
                  <td className="px-4 py-3 text-jal-slate">{s.geographic_coverage || '—'}</td>
                  <td className="px-4 py-3 text-jal-slate max-w-md">{s.quality_notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Verified Photo Attribution */}
      <section id="credits" className="space-y-4">
        <h2 className="text-lg font-bold text-jal-deep">{t.about.imageCreditsTitle}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {credits.map((c) => (
            <div key={c.file} className="overflow-hidden rounded-md border border-jal-border bg-jal-card shadow-card flex flex-col">
              <SafePhoto
                src={`/images/${c.file}`}
                alt={lang === 'ta' ? c.alt_ta : c.alt_en}
                className="aspect-[16/10] w-full"
              />
              <div className="p-3.5 space-y-1.5 text-xs">
                <div className="font-semibold text-jal-deep">{c.title}</div>
                <div className="text-jal-slate">{t.about.photographer}: <strong className="text-jal-navy">{c.author}</strong></div>
                <div className="text-jal-slate">{t.about.license}: <a href={c.license_url} target="_blank" rel="noreferrer" className="text-jal-ocean hover:underline">{c.license}</a></div>
                <a
                  href={c.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-jal-ocean hover:underline pt-1"
                >
                  <span>{t.about.viewSource}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
