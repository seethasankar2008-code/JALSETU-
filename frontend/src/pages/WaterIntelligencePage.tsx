import React, { useEffect, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '../i18n';
import { apiFetch } from '../lib/api';
import { formatDate, formatNumber } from '../lib/format';
import {
  ErrorState,
  InfoBanner,
  LoadingState,
  MetricStat,
  PriorityBadge,
  ProvenanceBadge,
  SectionHeader,
} from '../components/ui';

type Tab = 'aquifer' | 'community' | 'quality' | 'scarcity' | 'sdg6';

export const WaterIntelligencePage: React.FC = () => {
  const { t, lang, pickText } = useI18n();
  const [tab, setTab] = useState<Tab>('aquifer');
  const [gw, setGw] = useState<any>(null);
  const [wq, setWq] = useState<any>(null);
  const [scarcity, setScarcity] = useState<any>(null);
  const [sdg6, setSdg6] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [g, w, s, sd] = await Promise.all([
        apiFetch('/intelligence/groundwater'),
        apiFetch('/intelligence/water-quality'),
        apiFetch('/intelligence/scarcity'),
        apiFetch('/public/sdg6'),
      ]);
      setGw(g);
      setWq(w);
      setScarcity(s);
      setSdg6(sd);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const trendLabel = (dir: string) => {
    if (dir === 'depleting') return t.intelligence.gwTrendDepleting;
    if (dir === 'recovering') return t.intelligence.gwTrendRecovering;
    if (dir === 'stable') return t.intelligence.gwTrendStable;
    return t.intelligence.gwTrendInsufficient;
  };

  const tabs: Array<{ key: Tab; label: string }> = [
    { key: 'aquifer', label: t.intelligence.tabAquiferX },
    { key: 'community', label: t.intelligence.tabCommunity },
    { key: 'quality', label: t.intelligence.tabQuality },
    { key: 'scarcity', label: t.intelligence.tabScarcity },
    { key: 'sdg6', label: t.intelligence.tabSdg6 },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <SectionHeader title={t.intelligence.title} subtitle={t.intelligence.subtitle} />

      <div role="tablist" aria-label={t.intelligence.title} className="flex flex-wrap gap-1.5 border-b border-jal-border pb-2">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            role="tab"
            type="button"
            aria-selected={tab === tb.key}
            onClick={() => setTab(tb.key)}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === tb.key
                ? 'bg-jal-deep text-white'
                : 'bg-jal-card border border-jal-border text-jal-navy hover:bg-jal-ice'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={loadAll} />
      ) : (
        <>
          {tab === 'aquifer' && gw && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <MetricStat label={t.intelligence.gwSlopeLabel} value={gw.slope_m_per_year !== null ? `${gw.slope_m_per_year > 0 ? '+' : ''}${formatNumber(gw.slope_m_per_year, lang, 3)} m/yr` : '—'} provenance="demonstration" />
                <MetricStat label={t.intelligence.gwTrendLabel} value={trendLabel(gw.trend_direction)} provenance="estimated" />
                <MetricStat label={t.gis.depthLabel} value={gw.latest_avg_depth_m ? `${formatNumber(gw.latest_avg_depth_m, lang, 2)} m` : '—'} provenance="demonstration" />
                <MetricStat label={t.home.statGwObs} value={formatNumber(gw.observation_count, lang, 0)} sublabel={`${gw.station_count || 0} stations`} provenance="demonstration" />
              </div>

              <InfoBanner tone="info">{t.intelligence.gwMethodNote}</InfoBanner>

              <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card">
                <h2 className="text-sm font-bold text-jal-deep mb-4">{t.intelligence.gwChartTitle}</h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={gw.monthly_average || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#C8DDED" />
                      <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#58748C' }} />
                      <YAxis yAxisId="rain" orientation="right" tick={{ fontSize: 11, fill: '#58748C' }} />
                      <YAxis yAxisId="depth" reversed tick={{ fontSize: 11, fill: '#58748C' }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar yAxisId="rain" dataKey="avg_rainfall_mm" name={t.intelligence.gwRainLabel} fill="#BAE6FD" />
                      <Line yAxisId="depth" type="monotone" dataKey="avg_depth_m_bgl" name={t.intelligence.gwDepthAxis} stroke="#164A75" strokeWidth={2.5} dot={{ r: 3 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-3">
                <h2 className="text-sm font-bold text-jal-deep">{t.intelligence.gwStationsTitle}</h2>
                <div className="overflow-x-auto">
                  <table className="jal-table w-full text-left text-xs">
                    <thead className="border-b border-jal-border">
                      <tr>
                        <th scope="col" className="px-3 py-2">{t.authority.stationCode}</th>
                        <th scope="col" className="px-3 py-2">{t.authority.stationName}</th>
                        <th scope="col" className="px-3 py-2">{t.gis.depthLabel}</th>
                        <th scope="col" className="px-3 py-2">{t.intelligence.gwSlopeLabel}</th>
                        <th scope="col" className="px-3 py-2">{t.common.priorityLabel}</th>
                        <th scope="col" className="px-3 py-2">{t.common.source}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-jal-border">
                      {(gw.stations || []).map((st: any) => (
                        <tr key={st.station_code}>
                          <td className="px-3 py-2 font-mono text-[11px]">{st.station_code}</td>
                          <td className="px-3 py-2 font-medium text-jal-deep">{st.station_name}</td>
                          <td className="px-3 py-2">{formatNumber(st.latest_depth_m, lang, 2)} m</td>
                          <td className="px-3 py-2">{st.slope_m_per_year !== null ? `${st.slope_m_per_year} m/yr` : '—'}</td>
                          <td className="px-3 py-2"><PriorityBadge level={st.risk_level} /></td>
                          <td className="px-3 py-2"><ProvenanceBadge status={st.provenance_status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {(tab === 'community' || tab === 'scarcity') && scarcity?.regions && (
            <div className="space-y-5">
              {scarcity.regions.map((r: any) => (
                <div key={r.region_id} className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-jal-border pb-3">
                    <div>
                      <h2 className="text-base font-bold text-jal-deep">{pickText(r.region_name_en, r.region_name_ta)}</h2>
                      <p className="text-[11px] text-jal-slate">{r.method_note}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <PriorityBadge level={r.scarcity_risk_level} score={r.scarcity_index_0_100} />
                      <ProvenanceBadge status="estimated" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <MetricStat label={t.intelligence.cwPopLabel} value={formatNumber(r.population_est, lang, 0)} />
                    <MetricStat label={t.intelligence.cwDemandLabel} value={`${formatNumber(r.annual_domestic_demand_mcm, lang, 1)} MCM/yr`} />
                    <MetricStat label={t.intelligence.cwCapacityLabel} value={`${formatNumber(r.reservoir_capacity_mcft, lang, 0)} mcft`} provenance="verified_reference" />
                    <MetricStat label={t.intelligence.cwCoverMonths} value={`${formatNumber(r.storage_months_cover, lang, 1)} mo`} provenance="demonstration" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-jal-deep mb-2">{t.intelligence.cwBreakdownTitle}</h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {r.score_breakdown.map((b: any) => (
                        <div key={b.component} className="rounded border border-jal-border bg-jal-ice p-2.5 text-xs">
                          <div className="text-jal-slate capitalize">{b.component.replace(/_/g, ' ')}</div>
                          <div className="mt-1 font-mono font-bold text-jal-deep">{b.points} / {b.max}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'quality' && wq && (
            <div className="space-y-5">
              <div className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card">
                <h2 className="text-xs font-bold text-jal-deep mb-2">{t.intelligence.wqThresholdsTitle}</h2>
                <div className="flex flex-wrap gap-3 text-xs text-jal-slate">
                  <span>pH: <strong className="text-jal-navy">6.5–8.5</strong></span>
                  <span>Turbidity: <strong className="text-jal-navy">≤ 5 NTU</strong></span>
                  <span>TDS: <strong className="text-jal-navy">≤ 2000 mg/L</strong> (acc. 500)</span>
                  <span>DO: <strong className="text-jal-navy">≥ 5.0 mg/L</strong></span>
                  <span>EC: <strong className="text-jal-navy">≤ 2250 µS/cm</strong></span>
                </div>
              </div>
              <div className="overflow-x-auto rounded-md border border-jal-border bg-jal-card shadow-card">
                <table className="jal-table w-full text-left text-xs">
                  <thead className="border-b border-jal-border">
                    <tr>
                      <th scope="col" className="px-3 py-2.5">{t.authority.stationName}</th>
                      <th scope="col" className="px-3 py-2.5">{t.intelligence.wqPh}</th>
                      <th scope="col" className="px-3 py-2.5">{t.intelligence.wqTurbidity}</th>
                      <th scope="col" className="px-3 py-2.5">{t.intelligence.wqTds}</th>
                      <th scope="col" className="px-3 py-2.5">{t.intelligence.wqDo}</th>
                      <th scope="col" className="px-3 py-2.5">{t.intelligence.wqMicrobial}</th>
                      <th scope="col" className="px-3 py-2.5">{t.intelligence.wqExceedances}</th>
                      <th scope="col" className="px-3 py-2.5">{t.common.observedOn}</th>
                      <th scope="col" className="px-3 py-2.5">{t.common.source}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-jal-border">
                    {(wq.records || []).map((rec: any) => (
                      <tr key={rec.id}>
                        <td className="px-3 py-2.5 font-medium text-jal-deep">{rec.station_name}</td>
                        <td className="px-3 py-2.5">{rec.ph ?? '—'}</td>
                        <td className="px-3 py-2.5">{rec.turbidity_ntu ?? '—'}</td>
                        <td className="px-3 py-2.5">{rec.tds_mg_l ?? '—'}</td>
                        <td className="px-3 py-2.5">{rec.dissolved_oxygen_mg_l ?? '—'}</td>
                        <td className="px-3 py-2.5">{t.microbial[rec.microbial_status] || rec.microbial_status}</td>
                        <td className="px-3 py-2.5">
                          {rec.exceedances?.length > 0 ? (
                            <span className="rounded bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-semibold text-red-900">
                              {rec.exceedances.length} alert(s)
                            </span>
                          ) : (
                            <span className="text-emerald-800">{t.intelligence.wqNone}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-jal-slate">{formatDate(rec.observed_at, lang)}</td>
                        <td className="px-3 py-2.5"><ProvenanceBadge status={rec.provenance_status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'sdg6' && sdg6 && (
            <div className="space-y-4">
              <InfoBanner tone="warning" title={t.intelligence.sdgTitle}>
                {pickText(sdg6.disclaimer_en, sdg6.disclaimer_ta)}
              </InfoBanner>
              <div className="overflow-x-auto rounded-md border border-jal-border bg-jal-card shadow-card">
                <table className="jal-table w-full text-left text-xs">
                  <thead className="border-b border-jal-border">
                    <tr>
                      <th scope="col" className="px-4 py-3">{t.intelligence.sdgTarget}</th>
                      <th scope="col" className="px-4 py-3">{t.intelligence.sdgIndicator}</th>
                      <th scope="col" className="px-4 py-3">{t.intelligence.sdgActivityValue}</th>
                      <th scope="col" className="px-4 py-3">{t.common.statusLabel}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-jal-border">
                    {sdg6.targets.map((tg: any) => (
                      <tr key={tg.target}>
                        <td className="px-4 py-3 font-bold text-jal-deep">
                          SDG {tg.target}
                          <div className="text-[11px] font-normal text-jal-slate">{pickText(tg.title_en, tg.title_ta)}</div>
                        </td>
                        <td className="px-4 py-3 text-jal-navy">{pickText(tg.indicator_en, tg.indicator_ta)}</td>
                        <td className="px-4 py-3 font-mono font-semibold text-jal-deep">
                          {formatNumber(tg.platform_value, lang, 0)} <span className="font-sans font-normal text-jal-slate">{tg.unit}</span>
                        </td>
                        <td className="px-4 py-3"><ProvenanceBadge status={tg.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
