import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Info, Play } from 'lucide-react';
import { useI18n } from '../i18n';
import { apiFetch } from '../lib/api';
import { formatDateTime, formatNumber } from '../lib/format';
import type { Region, SimulationOutput } from '../lib/types';
import {
  ErrorState,
  InfoBanner,
  LoadingState,
  MetricStat,
  PriorityBadge,
  ProvenanceBadge,
  SectionHeader,
} from '../components/ui';
import { AquiferCrossSection } from '../components/monsoon/AquiferCrossSection';

const PRESETS: Record<string, {
  rainfall_change_pct: number;
  demand_change_pct: number;
  gw_extraction_change_pct: number;
  recharge_intervention_pct: number;
  lake_restoration_pct: number;
  conservation_savings_pct: number;
  population_growth_pct: number;
}> = {
  custom: { rainfall_change_pct: 0, demand_change_pct: 0, gw_extraction_change_pct: 0, recharge_intervention_pct: 0, lake_restoration_pct: 0, conservation_savings_pct: 0, population_growth_pct: 0 },
  drought: { rainfall_change_pct: -30, demand_change_pct: 10, gw_extraction_change_pct: 15, recharge_intervention_pct: 0, lake_restoration_pct: 0, conservation_savings_pct: 0, population_growth_pct: 3 },
  high_demand: { rainfall_change_pct: 0, demand_change_pct: 30, gw_extraction_change_pct: 20, recharge_intervention_pct: 0, lake_restoration_pct: 0, conservation_savings_pct: 0, population_growth_pct: 8 },
  gw_stress: { rainfall_change_pct: -10, demand_change_pct: 8, gw_extraction_change_pct: 40, recharge_intervention_pct: 0, lake_restoration_pct: 0, conservation_savings_pct: 0, population_growth_pct: 5 },
  recharge_push: { rainfall_change_pct: 0, demand_change_pct: 0, gw_extraction_change_pct: -10, recharge_intervention_pct: 60, lake_restoration_pct: 20, conservation_savings_pct: 10, population_growth_pct: 2 },
  lake_restoration: { rainfall_change_pct: 0, demand_change_pct: 0, gw_extraction_change_pct: -5, recharge_intervention_pct: 25, lake_restoration_pct: 45, conservation_savings_pct: 8, population_growth_pct: 2 },
  conservation: { rainfall_change_pct: -10, demand_change_pct: -5, gw_extraction_change_pct: -15, recharge_intervention_pct: 30, lake_restoration_pct: 15, conservation_savings_pct: 25, population_growth_pct: 2 },
  pop_growth: { rainfall_change_pct: -5, demand_change_pct: 15, gw_extraction_change_pct: 18, recharge_intervention_pct: 10, lake_restoration_pct: 0, conservation_savings_pct: 5, population_growth_pct: 25 },
};

export const DigitalTwinPage: React.FC = () => {
  const { t, lang, pickText } = useI18n();
  const [regions, setRegions] = useState<Region[]>([]);
  const [regionId, setRegionId] = useState<number>(1);
  const [twinData, setTwinData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [preset, setPreset] = useState('drought');
  const [scenarioName, setScenarioName] = useState('Deficient Monsoon Planning Case');
  const [horizonMonths, setHorizonMonths] = useState(12);
  const [params, setParams] = useState(PRESETS.drought);
  const [simResult, setSimResult] = useState<SimulationOutput | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    apiFetch<Region[]>('/public/regions').then((rows) => {
      setRegions(rows);
      if (rows.length > 0) setRegionId(rows[0].id);
    }).catch(() => {});
  }, []);

  const loadTwin = async (rid: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch(`/intelligence/digital-twin/${rid}`);
      setTwinData(data);
      setSimResult(data.baseline_projection);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTwin(regionId);
  }, [regionId]);

  const applyPreset = (key: string) => {
    setPreset(key);
    if (PRESETS[key]) {
      setParams(PRESETS[key]);
      setScenarioName(t.digitalTwin.presets[key] || key);
    }
  };

  const runSimulation = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await apiFetch<SimulationOutput>('/intelligence/simulate', {
        method: 'POST',
        body: JSON.stringify({
          region_id: regionId,
          scenario_name: scenarioName || 'Custom Scenario',
          scenario_preset: preset,
          horizon_months: horizonMonths,
          ...params,
          save: true,
        }),
      });
      setSimResult(res);
      // Refresh saved history list silently
      apiFetch(`/intelligence/digital-twin/${regionId}`).then((d) => setTwinData(d)).catch(() => {});
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  if (loading && !twinData) return <div className="mx-auto max-w-7xl px-4 py-8"><LoadingState /></div>;
  if (error && !twinData) return <div className="mx-auto max-w-7xl px-4 py-8"><ErrorState message={error} onRetry={() => loadTwin(regionId)} /></div>;

  const ss = simResult?.scenario_summary;
  const bs = simResult?.baseline_summary;
  const delta = simResult?.delta;

  const sliders: Array<{ key: keyof typeof params; label: string; min: number; max: number }> = [
    { key: 'rainfall_change_pct', label: t.digitalTwin.rainfallChange, min: -70, max: 80 },
    { key: 'demand_change_pct', label: t.digitalTwin.demandChange, min: -50, max: 100 },
    { key: 'gw_extraction_change_pct', label: t.digitalTwin.gwExtractionChange, min: -60, max: 100 },
    { key: 'recharge_intervention_pct', label: t.digitalTwin.rechargeIntervention, min: 0, max: 100 },
    { key: 'lake_restoration_pct', label: t.digitalTwin.lakeRestoration, min: 0, max: 60 },
    { key: 'conservation_savings_pct', label: t.digitalTwin.conservationSavings, min: 0, max: 45 },
    { key: 'population_growth_pct', label: t.digitalTwin.populationGrowth, min: 0, max: 50 },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <SectionHeader
        title={t.digitalTwin.title}
        subtitle={t.digitalTwin.subtitle}
        action={
          <select
            aria-label={t.common.region}
            value={regionId}
            onChange={(e) => setRegionId(Number(e.target.value))}
            className="rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs font-medium text-jal-navy"
          >
            {regions.map((r) => (
              <option key={r.id} value={r.id}>{pickText(r.name_en, r.name_ta)}</option>
            ))}
          </select>
        }
      />

      <InfoBanner tone="warning" title={t.digitalTwin.syncStatusLabel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{t.digitalTwin.syncStatusValue}. {t.digitalTwin.simulatedBadgeNote}</span>
          <ProvenanceBadge status="simulated" />
        </div>
      </InfoBanner>

      {/* Summary KPIs for current simulation */}
      {ss && bs && delta && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricStat
            label={t.digitalTwin.finalStorage}
            value={`${formatNumber(ss.final_storage_mcm, lang, 1)} MCM`}
            sublabel={`${t.digitalTwin.baselineLabel}: ${formatNumber(bs.final_storage_mcm, lang, 1)} (${delta.storage_change_mcm >= 0 ? '+' : ''}${formatNumber(delta.storage_change_mcm, lang, 1)})`}
            provenance="simulated"
            icon={<Activity className="h-4 w-4" />}
          />
          <MetricStat
            label={t.digitalTwin.gwDepthChange}
            value={`${ss.gw_depth_change_m >= 0 ? '+' : ''}${formatNumber(ss.gw_depth_change_m, lang, 2)} m`}
            sublabel={`${formatNumber(ss.final_gw_depth_m, lang, 2)} m bgl`}
            provenance="simulated"
          />
          <MetricStat
            label={t.digitalTwin.deficitMonths}
            value={`${ss.deficit_months} / ${horizonMonths}`}
            sublabel={`${t.digitalTwin.baselineLabel}: ${bs.deficit_months}`}
            provenance="simulated"
          />
          <MetricStat
            label={t.digitalTwin.supplyDemandRatio}
            value={`${formatNumber(ss.supply_demand_ratio * 100, lang, 1)}%`}
            sublabel={`${t.common.priorityLabel}: ${t.priority[ss.risk_level] || ss.risk_level}`}
            provenance="simulated"
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Controls Panel */}
        <section className="lg:col-span-4 rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-4 h-fit">
          <div>
            <h2 className="text-base font-bold text-jal-deep">{t.digitalTwin.simulatorTitle}</h2>
            <p className="text-xs text-jal-slate mt-0.5">{t.digitalTwin.simulatorSubtitle}</p>
          </div>

          <div>
            <label htmlFor="twin-preset" className="block text-xs font-medium text-jal-navy mb-1">{t.digitalTwin.presetLabel}</label>
            <select
              id="twin-preset"
              value={preset}
              onChange={(e) => applyPreset(e.target.value)}
              className="w-full rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs text-jal-navy"
            >
              {Object.keys(PRESETS).map((k) => (
                <option key={k} value={k}>{t.digitalTwin.presets[k] || k}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="twin-name" className="block text-xs font-medium text-jal-navy mb-1">{t.digitalTwin.scenarioName}</label>
            <input
              id="twin-name"
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              className="w-full rounded-md border border-jal-border px-3 py-2 text-xs text-jal-navy"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="twin-horizon" className="font-medium text-jal-navy">{t.digitalTwin.horizonMonths}</label>
              <span className="font-mono font-semibold text-jal-deep">{horizonMonths}</span>
            </div>
            <input
              id="twin-horizon"
              type="range"
              min={3}
              max={36}
              step={3}
              value={horizonMonths}
              onChange={(e) => setHorizonMonths(Number(e.target.value))}
              className="w-full accent-jal-ocean"
            />
          </div>

          <div className="space-y-3 border-t border-jal-border pt-3">
            {sliders.map((s) => (
              <div key={s.key}>
                <div className="flex justify-between text-xs mb-1 gap-2">
                  <label htmlFor={`sl-${s.key}`} className="text-jal-navy">{s.label}</label>
                  <span className="font-mono font-semibold text-jal-deep shrink-0">
                    {params[s.key] > 0 ? '+' : ''}{params[s.key]}%
                  </span>
                </div>
                <input
                  id={`sl-${s.key}`}
                  type="range"
                  min={s.min}
                  max={s.max}
                  value={params[s.key]}
                  onChange={(e) => {
                    setPreset('custom');
                    setParams((prev) => ({ ...prev, [s.key]: Number(e.target.value) }));
                  }}
                  className="w-full accent-jal-ocean"
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={runSimulation}
            disabled={running}
            className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-jal-deep px-4 py-2.5 text-sm font-semibold text-white hover:bg-jal-ocean disabled:opacity-60"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>{running ? t.digitalTwin.running : t.digitalTwin.runSimulation}</span>
          </button>
        </section>

        {/* Charts + Aquifer Visualization + Recommendations */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          {simResult && (
            <AquiferCrossSection
              rainfallChangePct={params.rainfall_change_pct}
              rechargeBoostPct={params.recharge_intervention_pct}
              extractionChangePct={params.gw_extraction_change_pct}
              baselineGwDepthM={twinData?.model?.baseline_gw_depth_m ?? 11.2}
              simulatedGwDepthM={ss?.final_gw_depth_m ?? twinData?.model?.baseline_gw_depth_m ?? 11.2}
            />
          )}
          {simResult && (
            <>
              <div className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-semibold text-jal-deep">{t.digitalTwin.chartStorageTitle}</h3>
                  <ProvenanceBadge status="simulated" />
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={simResult.timeseries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#C8DDED" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#58748C' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#58748C' }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Line type="monotone" dataKey="baseline_storage_mcm" name={t.digitalTwin.baselineLabel} stroke="#66788A" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                      <Line type="monotone" dataKey="scenario_storage_mcm" name={t.digitalTwin.scenarioLabel} stroke="#2476B9" strokeWidth={2.5} dot={{ r: 2 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card">
                  <h3 className="text-sm font-semibold text-jal-deep mb-3">{t.digitalTwin.chartGwTitle}</h3>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={simResult.timeseries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#C8DDED" />
                        <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#58748C' }} />
                        <YAxis reversed tick={{ fontSize: 10, fill: '#58748C' }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Line type="monotone" dataKey="baseline_gw_depth_m" name={t.digitalTwin.baselineLabel} stroke="#66788A" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                        <Line type="monotone" dataKey="scenario_gw_depth_m" name={t.digitalTwin.scenarioLabel} stroke="#0F766E" strokeWidth={2.5} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card">
                  <h3 className="text-sm font-semibold text-jal-deep mb-3">{t.digitalTwin.chartDemandTitle}</h3>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={simResult.timeseries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#C8DDED" />
                        <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#58748C' }} />
                        <YAxis tick={{ fontSize: 10, fill: '#58748C' }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="scenario_demand_mcm" name="Demand" fill="#164A75" radius={[2, 2, 0, 0]} />
                        <Bar dataKey="scenario_supplied_mcm" name="Supplied" fill="#48B9D5" radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Interventions */}
              <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-3">
                <h3 className="text-sm font-bold text-jal-deep">{t.digitalTwin.interventionsTitle}</h3>
                <div className="space-y-2.5">
                  {simResult.interventions.map((iv, idx) => (
                    <div key={idx} className="rounded-md border border-jal-border bg-jal-ice/60 p-3 flex flex-col gap-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-jal-deep">{pickText(iv.title_en, iv.title_ta)}</span>
                        <PriorityBadge level={iv.priority} />
                      </div>
                      <p className="text-xs text-jal-slate">{pickText(iv.rationale_en, iv.rationale_ta)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Connected Reservoirs Table */}
          {twinData?.water_bodies && (
            <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-3">
              <h3 className="text-sm font-bold text-jal-deep">{t.digitalTwin.reservoirsTitle}</h3>
              <div className="overflow-x-auto">
                <table className="jal-table w-full text-left text-xs">
                  <thead className="border-b border-jal-border">
                    <tr>
                      <th scope="col" className="px-3 py-2">{t.common.region}</th>
                      <th scope="col" className="px-3 py-2">{t.gis.capacityLabel}</th>
                      <th scope="col" className="px-3 py-2">{t.gis.storageDemoLabel}</th>
                      <th scope="col" className="px-3 py-2">{t.gis.fillPctLabel}</th>
                      <th scope="col" className="px-3 py-2">{t.common.source}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-jal-border">
                    {twinData.water_bodies.map((wb: any) => (
                      <tr key={wb.id}>
                        <td className="px-3 py-2 font-medium text-jal-deep">{pickText(wb.name_en, wb.name_ta)}</td>
                        <td className="px-3 py-2">{formatNumber(wb.full_capacity_mcft, lang, 0)} mcft</td>
                        <td className="px-3 py-2">{formatNumber(wb.current_storage_mcft, lang, 0)} mcft</td>
                        <td className="px-3 py-2 font-semibold">{formatNumber(wb.fill_pct, lang, 1)}%</td>
                        <td className="px-3 py-2"><ProvenanceBadge status={wb.storage_status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Transparent Assumptions */}
          <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-jal-deep">
              <Info className="h-4 w-4 text-jal-ocean" aria-hidden="true" />
              <h3>{t.digitalTwin.assumptionsTitle}</h3>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-xs text-jal-slate leading-relaxed">
              {(simResult?.assumptions || twinData?.model?.assumptions || []).map((a: string, i: number) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>

          {/* Saved History */}
          {twinData?.saved_scenarios?.length > 0 && (
            <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-3">
              <h3 className="text-sm font-bold text-jal-deep">{t.digitalTwin.savedScenariosTitle}</h3>
              <div className="overflow-x-auto">
                <table className="jal-table w-full text-left text-xs">
                  <thead className="border-b border-jal-border">
                    <tr>
                      <th scope="col" className="px-3 py-2">{t.digitalTwin.scenarioName}</th>
                      <th scope="col" className="px-3 py-2">{t.digitalTwin.finalStorage}</th>
                      <th scope="col" className="px-3 py-2">{t.common.priorityLabel}</th>
                      <th scope="col" className="px-3 py-2">{t.common.observedOn}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-jal-border">
                    {twinData.saved_scenarios.map((sc: any) => (
                      <tr key={sc.id}>
                        <td className="px-3 py-2 font-medium text-jal-navy">{sc.scenario_name}</td>
                        <td className="px-3 py-2">{sc.summary ? `${formatNumber(sc.summary.final_storage_mcm, lang, 1)} MCM` : '—'}</td>
                        <td className="px-3 py-2"><PriorityBadge level={sc.risk_level} /></td>
                        <td className="px-3 py-2 text-jal-slate">{formatDateTime(sc.created_at, lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
