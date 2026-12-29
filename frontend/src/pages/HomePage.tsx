import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Cpu,
  Droplets,
  FilePlus2,
  Map as MapIcon,
  ShieldCheck,
  Waves,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { apiFetch } from '../lib/api';
import { formatNumber } from '../lib/format';
import { InfoBanner, MetricStat, ProvenanceBadge, SafePhoto } from '../components/ui';
import { InteractiveWaterSurface } from '../components/monsoon/InteractiveWaterSurface';

interface PhotoCredit {
  file: string;
  title: string;
  author: string;
  license: string;
  source_url: string;
  alt_en: string;
  alt_ta: string;
}

export const HomePage: React.FC = () => {
  const { t, lang } = useI18n();
  const [overview, setOverview] = useState<any>(null);
  const [credits, setCredits] = useState<PhotoCredit[]>([]);

  useEffect(() => {
    apiFetch('/public/overview').then(setOverview).catch(() => setOverview(null));
    fetch('/images/credits.json').then((r) => r.json()).then(setCredits).catch(() => setCredits([]));
  }, []);

  const m = overview?.metrics;
  const galleryItems = credits.slice(0, 4);

  return (
    <div>
      {/* Cinematic Indian Monsoon Hero with real verified Chembarambakkam photo & interactive water surface */}
      <section className="monsoon-hero-surface text-white border-b border-jal-deep relative overflow-hidden">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 py-12 lg:grid-cols-12 lg:py-16 relative z-10">
          <div className="lg:col-span-7 space-y-5 min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium text-sky-50">
              <Waves className="h-3.5 w-3.5 text-jal-aqua shrink-0" aria-hidden="true" />
              <span>{t.home.heroEyebrow}</span>
            </div>
            <div className="space-y-2">
              <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-[54px] leading-[1.08]">
                {t.appName}
              </h1>
              <p className="text-base sm:text-lg font-semibold tracking-[0.14em] text-jal-aqua uppercase">
                {t.monsoon.heroSubtitleTagline}
              </p>
            </div>
            <div className="monsoon-glass-panel rounded-md p-4 max-w-2xl">
              <p className="text-sm sm:text-base text-sky-50/95 leading-relaxed">
                {t.monsoon.heroSupportText}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href="#platform-overview"
                className="inline-flex items-center gap-2 rounded-md bg-jal-aqua px-5 py-2.5 text-sm font-semibold text-jal-deep hover:bg-sky-200 transition-colors"
              >
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                <span>{t.monsoon.explorePlatform}</span>
              </a>
              <Link
                to="/report"
                className="inline-flex items-center gap-2 rounded-md border border-white/35 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition-colors"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.home.ctaReport}</span>
              </Link>
              <Link
                to="/vision"
                className="inline-flex items-center gap-2 rounded-md border border-white/35 bg-transparent px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                <Activity className="h-4 w-4" aria-hidden="true" />
                <span>{t.nav.visionLab}</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <figure className="overflow-hidden rounded-md border border-white/25 bg-jal-deep shadow-elevated">
              <SafePhoto
                src="/images/chembarambakkam-aerial.jpg"
                alt={lang === 'ta'
                  ? 'தமிழ்நாட்டின் செம்பரம்பாக்கம் ஏரியின் வான்வழித் தோற்றம்'
                  : 'Aerial view of Chembarambakkam Lake in Tamil Nadu'}
                className="aspect-[16/10] w-full"
              />
              <figcaption className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px] text-sky-100/90 bg-jal-deep/95">
                <span>Chembarambakkam Lake (Pilot Basin)</span>
                <span>Photo: Timothy A. Gonsalves • CC BY-SA 4.0</span>
              </figcaption>
            </figure>
          </div>
        </div>

        {/* Interactive ripple water surface along the base of the hero */}
        <InteractiveWaterSurface
          className="h-24 w-full border-t border-white/15"
          hintText={t.monsoon.waterSurfaceHint}
        />
      </section>

      <div id="platform-overview" className="mx-auto max-w-7xl px-4 py-10 space-y-12">
        {/* Live DB-backed metrics with explicit provenance badges */}
        <section aria-label="Platform metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <MetricStat
            label={t.home.statCapacity}
            value={m ? `${formatNumber(m.total_capacity_mcft, lang, 0)} mcft` : '—'}
            provenance="verified_reference"
            icon={<Droplets className="h-5 w-5" aria-hidden="true" />}
          />
          <MetricStat
            label={t.home.statStorageDemo}
            value={m ? `${formatNumber(m.storage_fill_pct_demo, lang, 1)}%` : '—'}
            sublabel={m ? `${formatNumber(m.current_storage_mcft_demo, lang, 0)} mcft` : undefined}
            provenance="demonstration"
            icon={<Waves className="h-5 w-5" aria-hidden="true" />}
          />
          <MetricStat
            label={t.home.statGwObs}
            value={m ? formatNumber(m.groundwater_observations_count, lang, 0) : '—'}
            provenance="demonstration"
            icon={<Activity className="h-5 w-5" aria-hidden="true" />}
          />
          <MetricStat
            label={t.home.statReports}
            value={m ? formatNumber(m.total_reports, lang, 0) : '—'}
            sublabel={m ? `${formatNumber(m.resolved_reports, lang, 0)} ${t.home.statResolved}` : undefined}
            provenance="citizen_reported"
            icon={<FilePlus2 className="h-5 w-5" aria-hidden="true" />}
          />
          <MetricStat
            label={t.home.statSoftwareOnly}
            value={t.home.statSoftwareOnlyVal}
            provenance="verified_reference"
            icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
          />
        </section>

        {/* Three Integrated Pillars */}
        <section className="space-y-5">
          <div>
            <h2 className="text-xl font-bold text-jal-deep">{t.home.pillarsTitle}</h2>
            <p className="mt-1 text-sm text-jal-slate">{t.home.pillarsSubtitle}</p>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              { icon: MapIcon, title: t.home.pillarGisTitle, desc: t.home.pillarGisDesc, to: '/gis', cta: t.nav.gis },
              { icon: Activity, title: t.home.pillarTwinTitle, desc: t.home.pillarTwinDesc, to: '/digital-twin', cta: t.nav.digitalTwin },
              { icon: Cpu, title: t.home.pillarSmartTitle, desc: t.home.pillarSmartDesc, to: '/intelligence', cta: t.nav.intelligence },
            ].map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.to} className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-jal-ice border border-jal-border text-jal-ocean">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold text-jal-deep">{p.title}</h3>
                    <p className="text-sm text-jal-slate leading-relaxed">{p.desc}</p>
                  </div>
                  <Link to={p.to} className="inline-flex items-center gap-1.5 text-xs font-semibold text-jal-ocean hover:text-jal-deep">
                    <span>{p.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              );
            })}
          </div>
        </section>

        {/* Connected Decision Pipeline */}
        <section className="rounded-md border border-jal-border bg-jal-card p-6 shadow-card space-y-4">
          <h2 className="text-lg font-bold text-jal-deep">{t.home.pipelineTitle}</h2>
          <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
            {t.home.pipelineSteps.map((step, i) => (
              <li
                key={step}
                className="flex flex-col items-center justify-center rounded-md border border-jal-border bg-jal-ice px-2 py-3 text-center"
              >
                <span className="text-[11px] font-bold text-jal-ocean">{i + 1}</span>
                <span className="mt-0.5 text-xs font-semibold text-jal-deep">{step}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Pilot Context + Integrity Notice */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-jal-deep">{t.home.pilotTitle}</h2>
              <ProvenanceBadge status="verified_reference" />
            </div>
            <p className="text-sm text-jal-slate leading-relaxed">{t.home.pilotDesc}</p>
          </div>
          <InfoBanner tone="warning" title={t.home.honestyTitle}>
            <p className="text-sm leading-relaxed">{t.home.honestyDesc}</p>
          </InfoBanner>
        </section>

        {/* Verified Wikimedia Commons Photo Gallery */}
        {galleryItems.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-jal-deep">{t.home.galleryTitle}</h2>
                <p className="text-xs text-jal-slate mt-1">{t.home.gallerySubtitle}</p>
              </div>
              <Link to="/about#credits" className="text-xs font-semibold text-jal-ocean hover:underline">
                {t.common.photoCredits}
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {galleryItems.map((img) => (
                <figure key={img.file} className="overflow-hidden rounded-md border border-jal-border bg-jal-card shadow-card flex flex-col">
                  <SafePhoto
                    src={`/images/${img.file}`}
                    alt={lang === 'ta' ? img.alt_ta : img.alt_en}
                    className="aspect-[4/3] w-full"
                  />
                  <figcaption className="p-3 text-[11px] text-jal-slate space-y-1 flex-1 flex flex-col justify-between">
                    <div className="font-semibold text-jal-deep text-xs">{img.title}</div>
                    <div>
                      {img.author} •{' '}
                      <a href={img.source_url} target="_blank" rel="noreferrer" className="text-jal-ocean hover:underline">
                        {img.license}
                      </a>
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
