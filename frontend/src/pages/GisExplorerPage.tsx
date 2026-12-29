import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n';
import { apiFetch } from '../lib/api';
import type { GisFeatureCollection, Region } from '../lib/types';
import { GisMap } from '../components/GisMap';
import { ErrorState, LoadingState, SectionHeader } from '../components/ui';

export const GisExplorerPage: React.FC = () => {
  const { t, pickText } = useI18n();
  const [regions, setRegions] = useState<Region[]>([]);
  const [regionId, setRegionId] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [status, setStatus] = useState<string>('');
  const [features, setFeatures] = useState<GisFeatureCollection | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Region[]>('/public/regions').then(setRegions).catch(() => setRegions([]));
  }, []);

  const loadFeatures = async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (regionId) params.set('region_id', regionId);
    if (category) params.set('category', category);
    if (status) params.set('status', status);
    try {
      const data = await apiFetch<GisFeatureCollection>(`/public/gis/features?${params.toString()}`);
      setFeatures(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeatures();
  }, [regionId, category, status]);

  const activeRegion = regions.find((r) => String(r.id) === regionId);
  const center: [number, number] = activeRegion
    ? [activeRegion.center_lat, activeRegion.center_lng]
    : [13.105, 80.045];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-5">
      <SectionHeader
        title={t.gis.title}
        subtitle={t.gis.subtitle}
        action={
          <button
            type="button"
            onClick={loadFeatures}
            className="inline-flex items-center gap-1.5 rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs font-semibold text-jal-deep hover:bg-jal-ice"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.common.refresh}</span>
          </button>
        }
      />

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-md border border-jal-border bg-jal-card p-4 shadow-card sm:grid-cols-3">
        <div>
          <label htmlFor="gis-region" className="block text-xs font-medium text-jal-slate mb-1">{t.common.region}</label>
          <select
            id="gis-region"
            value={regionId}
            onChange={(e) => setRegionId(e.target.value)}
            className="w-full rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs text-jal-navy"
          >
            <option value="">{t.common.filterAll}</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>{pickText(r.name_en, r.name_ta)}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="gis-cat" className="block text-xs font-medium text-jal-slate mb-1">{t.common.category}</label>
          <select
            id="gis-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs text-jal-navy"
          >
            <option value="">{t.common.filterAll}</option>
            {Object.entries(t.categories).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="gis-status" className="block text-xs font-medium text-jal-slate mb-1">{t.common.statusLabel}</label>
          <select
            id="gis-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs text-jal-navy"
          >
            <option value="">{t.common.filterAll}</option>
            {['submitted', 'under_review', 'verified', 'assigned', 'in_progress', 'resolved', 'rejected', 'reopened'].map((s) => (
              <option key={s} value={s}>{t.status[s]}</option>
            ))}
          </select>
        </div>
      </div>

      {loading && !features ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={loadFeatures} />
      ) : (
        <GisMap features={features} center={center} zoom={activeRegion ? 11 : 10} heightClass="h-[540px]" />
      )}
    </div>
  );
};
