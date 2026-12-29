import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, MapPin } from 'lucide-react';
import type { GisFeature, GisFeatureCollection } from '../lib/types';
import { useI18n } from '../i18n';
import { formatDate, formatNumber } from '../lib/format';
import { ProvenanceBadge, StatusBadge } from './ui';

interface GisMapProps {
  features?: GisFeatureCollection | null;
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
  showLayerPanel?: boolean;
}

const LAYER_COLORS: Record<string, string> = {
  water_body: '#1677B8',
  groundwater: '#0F766E',
  water_quality: '#6D28D9',
  infrastructure: '#475569',
  recharge_site: '#15803D',
  risk_zone: '#B45309',
  report: '#B42318',
};

const RISK_COLORS: Record<string, string> = {
  low: '#15803D',
  moderate: '#D97706',
  high: '#EA580C',
  critical: '#B42318',
};

export const GisMap: React.FC<GisMapProps> = ({
  features,
  center = [13.105, 80.045],
  zoom = 10,
  heightClass = 'h-[480px]',
  pickerMode = false,
  pickedCoords = null,
  onPickCoords,
  showLayerPanel = true,
}) => {
  const { t, pickText, lang } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.CircleMarker | null>(null);

  const [selected, setSelected] = useState<GisFeature | null>(null);
  const [visibleLayers, setVisibleLayers] = useState<Record<string, boolean>>({
    water_body: true,
    groundwater: true,
    water_quality: true,
    infrastructure: true,
    recharge_site: true,
    risk_zone: true,
    report: true,
  });

  // Init Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    setTimeout(() => map.invalidateSize(), 200);
    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-center when region changes
  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.setView(center, zoom, { animate: false });
    }
  }, [center[0], center[1], zoom]);

  // Picker click handler
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickerMode || !onPickCoords) return;
    const handler = (e: L.LeafletMouseEvent) => {
      onPickCoords({ lat: Number(e.latlng.lat.toFixed(5)), lng: Number(e.latlng.lng.toFixed(5)) });
    };
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [pickerMode, onPickCoords]);

  // Render picked marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (pickerMarkerRef.current) {
      pickerMarkerRef.current.remove();
      pickerMarkerRef.current = null;
    }
    if (pickedCoords) {
      pickerMarkerRef.current = L.circleMarker([pickedCoords.lat, pickedCoords.lng], {
        radius: 9,
        color: '#123B63',
        weight: 3,
        fillColor: '#31B7CE',
        fillOpacity: 0.9,
      }).addTo(map);
    }
  }, [pickedCoords?.lat, pickedCoords?.lng]);

  // Render GeoJSON features into layer group
  useEffect(() => {
    const lg = layerGroupRef.current;
    if (!lg) return;
    lg.clearLayers();
    if (!features?.features) return;

    for (const feat of features.features) {
      const p = feat.properties;
      const layer = p.layer as string;

      if (layer === 'water_body_polygon') {
        if (!visibleLayers.water_body) continue;
        const coords = (feat.geometry.coordinates?.[0] || []).map(([lng, lat]: [number, number]) => [lat, lng] as [number, number]);
        if (coords.length >= 3) {
          L.polygon(coords, {
            color: '#1677B8',
            weight: 1.5,
            fillColor: '#31B7CE',
            fillOpacity: 0.22,
            dashArray: '4 3',
          })
            .on('click', () => setSelected(feat))
            .addTo(lg);
        }
        continue;
      }

      if (!visibleLayers[layer]) continue;
      if (feat.geometry.type !== 'Point') continue;
      const [lng, lat] = feat.geometry.coordinates;

      if (layer === 'risk_zone') {
        const radiusM = Number(p.metadata?.radius_m || 1500);
        const col = RISK_COLORS[p.risk_level] || '#B45309';
        L.circle([lat, lng], {
          radius: radiusM,
          color: col,
          weight: 1.5,
          fillColor: col,
          fillOpacity: 0.14,
          dashArray: '5 4',
        })
          .on('click', () => setSelected(feat))
          .addTo(lg);
        continue;
      }

      const color =
        layer === 'report'
          ? RISK_COLORS[p.priority_level] || '#B42318'
          : layer === 'groundwater'
            ? RISK_COLORS[p.risk_level] || '#0F766E'
            : LAYER_COLORS[layer] || '#123B63';

      const radius = layer === 'water_body' ? 10 : layer === 'report' ? 8 : 7;
      const marker = L.circleMarker([lat, lng], {
        radius,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92,
      });
      marker.bindTooltip(
        `${pickText(p.name_en, p.name_ta) || p.tracking_code || layer}`,
        { direction: 'top', offset: [0, -6] },
      );
      marker.on('click', () => setSelected(feat));
      marker.addTo(lg);
    }
  }, [features, visibleLayers, pickText]);

  const layerItems = [
    { key: 'water_body', label: t.gis.layerWaterBodies, color: LAYER_COLORS.water_body },
    { key: 'groundwater', label: t.gis.layerGroundwater, color: LAYER_COLORS.groundwater },
    { key: 'water_quality', label: t.gis.layerWaterQuality, color: LAYER_COLORS.water_quality },
    { key: 'infrastructure', label: t.gis.layerInfra, color: LAYER_COLORS.infrastructure },
    { key: 'recharge_site', label: t.gis.layerRecharge, color: LAYER_COLORS.recharge_site },
    { key: 'risk_zone', label: t.gis.layerRiskZones, color: LAYER_COLORS.risk_zone },
    { key: 'report', label: t.gis.layerReports, color: LAYER_COLORS.report },
  ];

  const visibleCount = (features?.features || []).filter((f) => {
    const k = f.properties.layer === 'water_body_polygon' ? 'water_body' : f.properties.layer;
    return Boolean(visibleLayers[k]);
  }).length;

  return (
    <div className="space-y-3">
      <div className={`grid grid-cols-1 gap-4 ${showLayerPanel ? 'lg:grid-cols-4' : ''}`}>
        {showLayerPanel && (
          <aside className="rounded-lg border border-jal-border bg-white p-4 shadow-card space-y-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-jal-deep mb-2.5">
                <Layers className="h-4 w-4 text-jal-ocean" aria-hidden="true" />
                <span>{t.gis.layersTitle}</span>
              </div>
              <div className="space-y-2">
                {layerItems.map((item) => (
                  <label key={item.key} className="flex items-center gap-2 text-xs text-jal-navy cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={visibleLayers[item.key]}
                      onChange={(e) => setVisibleLayers((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                      className="rounded border-jal-border text-jal-deep focus:ring-jal-ocean"
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
              <div className="mt-3 pt-2 border-t border-jal-border text-[11px] text-jal-slate">
                {t.gis.featureCount}: <strong className="text-jal-deep">{formatNumber(visibleCount, lang, 0)}</strong>
              </div>
            </div>

            <div className="border-t border-jal-border pt-3">
              <div className="text-xs font-semibold text-jal-deep mb-2">{t.gis.legendTitle}</div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-jal-slate">
                {(['low', 'moderate', 'high', 'critical'] as const).map((k) => (
                  <div key={k} className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: RISK_COLORS[k] }} aria-hidden="true" />
                    <span>{t.priority[k]}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Selected feature inspector */}
            <div className="border-t border-jal-border pt-3">
              <div className="text-xs font-semibold text-jal-deep mb-2">{t.gis.selectedFeature}</div>
              {!selected ? (
                <p className="text-xs text-jal-slate leading-relaxed">{t.gis.clickHint}</p>
              ) : (
                <div className="space-y-2 text-xs">
                  <div className="font-semibold text-jal-deep leading-snug">
                    {pickText(selected.properties.name_en, selected.properties.name_ta) || selected.properties.tracking_code}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <ProvenanceBadge status={selected.properties.provenance_status || 'demonstration'} />
                    {selected.properties.status && <StatusBadge status={selected.properties.status} />}
                  </div>
                  {selected.properties.layer === 'water_body' && (
                    <dl className="space-y-1 text-[11px] text-jal-slate">
                      <div className="flex justify-between gap-2">
                        <dt>{t.gis.capacityLabel}:</dt>
                        <dd className="font-medium text-jal-navy">{formatNumber(selected.properties.full_capacity_mcft, lang, 0)} mcft</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>{t.gis.storageDemoLabel}:</dt>
                        <dd className="font-medium text-jal-navy">{formatNumber(selected.properties.current_storage_mcft, lang, 0)} mcft</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>{t.gis.fillPctLabel}:</dt>
                        <dd className="font-medium text-jal-navy">{formatNumber(selected.properties.fill_pct, lang, 1)}%</dd>
                      </div>
                    </dl>
                  )}
                  {selected.properties.layer === 'groundwater' && (
                    <dl className="space-y-1 text-[11px] text-jal-slate">
                      <div className="flex justify-between gap-2">
                        <dt>{t.gis.depthLabel}:</dt>
                        <dd className="font-medium text-jal-navy">{formatNumber(selected.properties.depth_to_water_m_bgl, lang, 2)} m</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>{t.common.observedOn}:</dt>
                        <dd className="font-medium text-jal-navy">{formatDate(selected.properties.observed_at, lang)}</dd>
                      </div>
                    </dl>
                  )}
                  {selected.properties.layer === 'water_quality' && (
                    <dl className="space-y-1 text-[11px] text-jal-slate">
                      <div className="flex justify-between gap-2"><dt>pH:</dt><dd className="font-medium text-jal-navy">{selected.properties.ph ?? '—'}</dd></div>
                      <div className="flex justify-between gap-2"><dt>TDS:</dt><dd className="font-medium text-jal-navy">{selected.properties.tds_mg_l ?? '—'} mg/L</dd></div>
                      <div className="flex justify-between gap-2"><dt>{t.gis.exceedancesLabel}:</dt><dd className="font-medium text-jal-navy">{selected.properties.exceedances_count}</dd></div>
                    </dl>
                  )}
                  {selected.properties.layer === 'report' && (
                    <div className="space-y-1 text-[11px]">
                      <div className="font-medium text-jal-navy">{t.categories[selected.properties.category] || selected.properties.category}</div>
                      <p className="text-jal-slate break-words">{selected.properties.summary_preview}</p>
                      <div className="text-jal-slate">{selected.properties.location_label}</div>
                    </div>
                  )}
                  <div className="text-[11px] text-jal-slate pt-1 border-t border-jal-border">
                    <span className="font-medium">{t.common.source}:</span> {selected.properties.source_name}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        <div className={`${showLayerPanel ? 'lg:col-span-3' : ''} space-y-2`}>
          {pickerMode && (
            <div className="flex items-center gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-jal-deep">
              <MapPin className="h-4 w-4 shrink-0 text-jal-ocean" aria-hidden="true" />
              <span>{t.gis.pickLocationHint}</span>
              {pickedCoords && (
                <span className="ml-auto font-mono font-semibold">
                  {pickedCoords.lat.toFixed(4)}, {pickedCoords.lng.toFixed(4)}
                </span>
              )}
            </div>
          )}
          <div
            ref={containerRef}
            className={`w-full rounded-lg border border-jal-border shadow-card overflow-hidden ${heightClass}`}
            aria-label={t.gis.title}
          />
          <div className="flex flex-wrap justify-between gap-2 text-[11px] text-jal-slate">
            <span>{t.gis.privacyNote}</span>
            <span>{t.gis.schematicNote}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
