import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Printer, RefreshCw, Upload } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { formatDateTime, formatNumber } from '../../lib/format';
import type { Region, ReportItem } from '../../lib/types';
import { ImageAnalysisCard } from '../../components/ImageAnalysisCard';
import {
  EmptyState,
  ErrorState,
  InfoBanner,
  LoadingState,
  MetricStat,
  ModalDialog,
  PermissionDeniedState,
  PriorityBadge,
  ProvenanceBadge,
  SectionHeader,
  StatusBadge,
} from '../../components/ui';

type AuthTab = 'overview' | 'complaints' | 'data_entry' | 'departments';

export const AuthorityPortal: React.FC = () => {
  const { t, lang, pickText } = useI18n();
  const { user } = useAuth();

  const [tab, setTab] = useState<AuthTab>('overview');
  const [analytics, setAnalytics] = useState<any>(null);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [officers, setOfficers] = useState<any[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [fStatus, setFStatus] = useState('');
  const [fPriority, setFPriority] = useState('');
  const [fCategory, setFCategory] = useState('');

  // Modal state
  const [activeRpt, setActiveRpt] = useState<ReportItem | null>(null);
  const [newStatus, setNewStatus] = useState('verified');
  const [statusNote, setStatusNote] = useState('');
  const [inspNote, setInspNote] = useState('');
  const [actionNote, setActionNote] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [assignDeptId, setAssignDeptId] = useState<number>(1);
  const [assignOfficerId, setAssignOfficerId] = useState<string>('');

  // Water quality form
  const [wqForm, setWqForm] = useState({
    region_id: 1, station_name: '', lat: 13.025, lng: 80.065,
    ph: '', turbidity_ntu: '', tds_mg_l: '', dissolved_oxygen_mg_l: '',
    electrical_conductivity_us_cm: '', microbial_status: 'not_tested', lab_reference: '',
    source_name: 'Authorized Manual Lab Entry',
  });
  // Groundwater manual form
  const [gwForm, setGwForm] = useState({
    region_id: 1, station_code: '', station_name: '', lat: 13.04, lng: 80.06,
    observed_date: new Date().toISOString().slice(0, 10), depth_to_water_m_bgl: '', rainfall_mm: '', aquifer_zone: '',
    source_name: 'Manual Verified Observation',
  });
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [geojsonFile, setGeojsonFile] = useState<File | null>(null);

  const allowed = user && ['officer', 'authority', 'admin'].includes(user.role_code);

  const loadAll = async () => {
    if (!allowed) return;
    setLoading(true);
    setError(null);
    try {
      const q = new URLSearchParams();
      if (fStatus) q.set('status', fStatus);
      if (fPriority) q.set('priority', fPriority);
      if (fCategory) q.set('category', fCategory);
      const [an, rp, dp, off, reg] = await Promise.all([
        apiFetch('/authority/analytics'),
        apiFetch<ReportItem[]>(`/authority/reports?${q.toString()}`),
        apiFetch<any[]>('/public/departments'),
        apiFetch<any[]>('/authority/officers'),
        apiFetch<Region[]>('/public/regions'),
      ]);
      setAnalytics(an);
      setReports(rp);
      setDepartments(dp);
      setOfficers(off);
      setRegions(reg);
      if (dp.length > 0 && !assignDeptId) setAssignDeptId(dp[0].id);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [user?.id, fStatus, fPriority, fCategory]);

  if (!allowed) return <div className="mx-auto max-w-4xl px-4 py-12"><PermissionDeniedState /></div>;

  const openReport = (r: ReportItem) => {
    setActiveRpt(r);
    setNewStatus(r.status === 'submitted' ? 'verified' : r.status);
    setStatusNote('');
    setInspNote(r.field_inspection_notes || '');
    setActionNote(r.action_taken_notes || '');
    setRejectReason(r.rejection_reason || '');
    setAssignDeptId(r.assignment?.department_id || departments[0]?.id || 1);
    setAssignOfficerId(r.assignment?.officer_user_id ? String(r.assignment.officer_user_id) : '');
  };

  const applyStatus = async () => {
    if (!activeRpt) return;
    try {
      const updated = await apiFetch<ReportItem>(`/authority/reports/${activeRpt.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          new_status: newStatus,
          note: statusNote,
          field_inspection_notes: inspNote,
          action_taken_notes: actionNote,
          rejection_reason: rejectReason,
        }),
      });
      setActiveRpt(updated);
      setFeedback(`${updated.tracking_code} → ${t.status[updated.status] || updated.status}`);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const assignReport = async () => {
    if (!activeRpt) return;
    try {
      const updated = await apiFetch<ReportItem>(`/authority/reports/${activeRpt.id}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          department_id: Number(assignDeptId),
          officer_user_id: assignOfficerId ? Number(assignOfficerId) : null,
          note: statusNote,
        }),
      });
      setActiveRpt(updated);
      setFeedback(`${updated.tracking_code} assigned.`);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const submitWq = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    try {
      const res = await apiFetch('/intelligence/water-quality', {
        method: 'POST',
        body: JSON.stringify({
          region_id: Number(wqForm.region_id),
          station_name: wqForm.station_name,
          lat: Number(wqForm.lat),
          lng: Number(wqForm.lng),
          ph: wqForm.ph ? Number(wqForm.ph) : null,
          turbidity_ntu: wqForm.turbidity_ntu ? Number(wqForm.turbidity_ntu) : null,
          tds_mg_l: wqForm.tds_mg_l ? Number(wqForm.tds_mg_l) : null,
          dissolved_oxygen_mg_l: wqForm.dissolved_oxygen_mg_l ? Number(wqForm.dissolved_oxygen_mg_l) : null,
          electrical_conductivity_us_cm: wqForm.electrical_conductivity_us_cm ? Number(wqForm.electrical_conductivity_us_cm) : null,
          microbial_status: wqForm.microbial_status,
          lab_reference: wqForm.lab_reference,
          provenance_status: 'manually_verified',
          source_name: wqForm.source_name,
        }),
      });
      setFeedback(`Water quality record #${res.id} saved (${res.exceedances.length} BIS threshold alerts).`);
      setWqForm((prev) => ({ ...prev, station_name: '', ph: '', turbidity_ntu: '', tds_mg_l: '', dissolved_oxygen_mg_l: '', electrical_conductivity_us_cm: '', lab_reference: '' }));
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const submitGw = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/intelligence/groundwater', {
        method: 'POST',
        body: JSON.stringify({
          region_id: Number(gwForm.region_id),
          station_code: gwForm.station_code,
          station_name: gwForm.station_name,
          lat: Number(gwForm.lat),
          lng: Number(gwForm.lng),
          observed_date: new Date(gwForm.observed_date).toISOString(),
          depth_to_water_m_bgl: Number(gwForm.depth_to_water_m_bgl),
          rainfall_mm: gwForm.rainfall_mm ? Number(gwForm.rainfall_mm) : null,
          aquifer_zone: gwForm.aquifer_zone,
          provenance_status: 'manually_verified',
          source_name: gwForm.source_name,
        }),
      });
      setFeedback(`Groundwater observation saved for ${gwForm.station_code}.`);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCsvUpload = async () => {
    if (!csvFile) return;
    const fd = new FormData();
    fd.append('region_id', String(gwForm.region_id));
    fd.append('file', csvFile);
    try {
      const res = await apiFetch('/intelligence/import/csv-groundwater', { method: 'POST', body: fd });
      setFeedback(`${t.authority.importSuccess} (${res.imported_count} rows, ${res.error_count} errors)`);
      setCsvFile(null);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleGeojsonUpload = async () => {
    if (!geojsonFile) return;
    const fd = new FormData();
    fd.append('region_id', String(gwForm.region_id));
    fd.append('file', geojsonFile);
    try {
      const res = await apiFetch('/intelligence/import/geojson', { method: 'POST', body: fd });
      setFeedback(`GeoJSON imported: ${res.imported_count} feature(s), ${res.error_count} skipped.`);
      setGeojsonFile(null);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <SectionHeader
        title={t.authority.title}
        subtitle={`${user.full_name} • ${t.authority.computedFromDb}`}
        action={
          <div className="flex gap-2">
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs font-semibold text-jal-navy hover:bg-jal-ice">
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.authority.exportPrint}</span>
            </button>
            <button type="button" onClick={loadAll} className="inline-flex items-center gap-1.5 rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs font-semibold text-jal-deep hover:bg-jal-ice">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.common.refresh}</span>
            </button>
          </div>
        }
      />

      <div role="tablist" className="flex flex-wrap gap-1.5 border-b border-jal-border pb-2">
        {([
          ['overview', t.authority.tabOverview],
          ['complaints', `${t.authority.tabComplaints} (${reports.length})`],
          ['data_entry', `${t.authority.tabQuality} / ${t.authority.tabGroundwater}`],
          ['departments', t.authority.tabDepartments],
        ] as Array<[AuthTab, string]>).map(([k, lbl]) => (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold ${tab === k ? 'bg-jal-deep text-white' : 'bg-jal-card border border-jal-border text-jal-navy hover:bg-jal-ice'}`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {feedback && <InfoBanner tone="info">{feedback}</InfoBanner>}
      {error && <ErrorState message={error} onRetry={loadAll} />}

      {loading && !analytics ? (
        <LoadingState />
      ) : (
        <>
          {tab === 'overview' && analytics && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <MetricStat label={t.authority.kpiTotal} value={formatNumber(analytics.totals.total_reports, lang, 0)} />
                <MetricStat label={t.authority.kpiPending} value={formatNumber(analytics.totals.pending_reports, lang, 0)} />
                <MetricStat label={t.authority.kpiVerified} value={formatNumber(analytics.totals.verified_or_progressed, lang, 0)} />
                <MetricStat label={t.authority.kpiResolved} value={formatNumber(analytics.totals.resolved_reports, lang, 0)} />
                <MetricStat
                  label={t.authority.kpiAvgResHours}
                  value={analytics.totals.avg_resolution_hours !== null ? `${formatNumber(analytics.totals.avg_resolution_hours, lang, 1)} h` : '—'}
                />
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card">
                  <h2 className="text-sm font-bold text-jal-deep mb-3">{t.authority.chartByCategory}</h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.by_category}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#C8DDED" />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#58748C' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#58748C' }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#2476B9" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card">
                  <h2 className="text-sm font-bold text-jal-deep mb-3">{t.authority.chartByStatus}</h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.by_status}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#C8DDED" />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#58748C' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#58748C' }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#164A75" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'complaints' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 rounded-md border border-jal-border bg-jal-card p-4 shadow-card sm:grid-cols-3">
                <select aria-label={t.common.statusLabel} value={fStatus} onChange={(e) => setFStatus(e.target.value)} className="rounded-md border border-jal-border px-3 py-2 text-xs bg-jal-card">
                  <option value="">{t.common.statusLabel}: {t.common.filterAll}</option>
                  {['submitted', 'under_review', 'verified', 'assigned', 'in_progress', 'resolved', 'rejected', 'reopened'].map((s) => (
                    <option key={s} value={s}>{t.status[s]}</option>
                  ))}
                </select>
                <select aria-label={t.common.priorityLabel} value={fPriority} onChange={(e) => setFPriority(e.target.value)} className="rounded-md border border-jal-border px-3 py-2 text-xs bg-jal-card">
                  <option value="">{t.common.priorityLabel}: {t.common.filterAll}</option>
                  {['critical', 'high', 'moderate', 'low'].map((p) => (
                    <option key={p} value={p}>{t.priority[p]}</option>
                  ))}
                </select>
                <select aria-label={t.common.category} value={fCategory} onChange={(e) => setFCategory(e.target.value)} className="rounded-md border border-jal-border px-3 py-2 text-xs bg-jal-card">
                  <option value="">{t.common.category}: {t.common.filterAll}</option>
                  {Object.entries(t.categories).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>

              {reports.length === 0 ? (
                <EmptyState />
              ) : (
                <div className="overflow-x-auto rounded-md border border-jal-border bg-jal-card shadow-card">
                  <table className="jal-table w-full text-left text-xs">
                    <thead className="border-b border-jal-border">
                      <tr>
                        <th scope="col" className="px-3 py-2.5">{t.track.codeLabel}</th>
                        <th scope="col" className="px-3 py-2.5">{t.common.category}</th>
                        <th scope="col" className="px-3 py-2.5">{t.common.priorityLabel}</th>
                        <th scope="col" className="px-3 py-2.5">{t.common.statusLabel}</th>
                        <th scope="col" className="px-3 py-2.5">{t.common.source}</th>
                        <th scope="col" className="px-3 py-2.5">{t.common.observedOn}</th>
                        <th scope="col" className="px-3 py-2.5">{t.common.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-jal-border">
                      {reports.map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2.5 font-mono font-semibold text-jal-deep">{r.tracking_code}</td>
                          <td className="px-3 py-2.5">{t.categories[r.category] || r.category}</td>
                          <td className="px-3 py-2.5"><PriorityBadge level={r.priority_level} score={r.priority_score} /></td>
                          <td className="px-3 py-2.5"><StatusBadge status={r.status} /></td>
                          <td className="px-3 py-2.5"><ProvenanceBadge status={r.provenance_status} /></td>
                          <td className="px-3 py-2.5 text-jal-slate">{formatDateTime(r.created_at, lang)}</td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => openReport(r)}
                              className="rounded border border-jal-ocean/40 bg-jal-secondary px-2.5 py-1 text-[11px] font-semibold text-jal-deep hover:bg-jal-sidebar"
                            >
                              {t.common.viewDetails}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'data_entry' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form onSubmit={submitWq} className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-3">
                <h2 className="text-sm font-bold text-jal-deep">{t.authority.addWqTitle}</h2>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <select aria-label={t.common.region} value={wqForm.region_id} onChange={(e) => setWqForm((p) => ({ ...p, region_id: Number(e.target.value) }))} className="col-span-2 rounded border border-jal-border px-2.5 py-2 bg-jal-card">
                    {regions.map((r) => <option key={r.id} value={r.id}>{pickText(r.name_en, r.name_ta)}</option>)}
                  </select>
                  <input required placeholder={t.authority.stationName} value={wqForm.station_name} onChange={(e) => setWqForm((p) => ({ ...p, station_name: e.target.value }))} className="col-span-2 rounded border border-jal-border px-2.5 py-2" />
                  <input type="number" step="0.01" placeholder="pH (6.5–8.5)" value={wqForm.ph} onChange={(e) => setWqForm((p) => ({ ...p, ph: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                  <input type="number" step="0.1" placeholder={t.intelligence.wqTurbidity} value={wqForm.turbidity_ntu} onChange={(e) => setWqForm((p) => ({ ...p, turbidity_ntu: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                  <input type="number" step="1" placeholder={t.intelligence.wqTds} value={wqForm.tds_mg_l} onChange={(e) => setWqForm((p) => ({ ...p, tds_mg_l: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                  <input type="number" step="0.1" placeholder={t.intelligence.wqDo} value={wqForm.dissolved_oxygen_mg_l} onChange={(e) => setWqForm((p) => ({ ...p, dissolved_oxygen_mg_l: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                  <input type="number" step="1" placeholder={t.intelligence.wqEc} value={wqForm.electrical_conductivity_us_cm} onChange={(e) => setWqForm((p) => ({ ...p, electrical_conductivity_us_cm: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                  <select aria-label={t.intelligence.wqMicrobial} value={wqForm.microbial_status} onChange={(e) => setWqForm((p) => ({ ...p, microbial_status: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2 bg-jal-card">
                    {Object.entries(t.microbial).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <input placeholder={t.authority.labRef} value={wqForm.lab_reference} onChange={(e) => setWqForm((p) => ({ ...p, lab_reference: e.target.value }))} className="col-span-2 rounded border border-jal-border px-2.5 py-2" />
                </div>
                <button type="submit" className="rounded-md bg-jal-deep px-4 py-2 text-xs font-semibold text-white hover:bg-jal-ocean">
                  {t.common.save}
                </button>
              </form>

              <div className="space-y-5">
                <form onSubmit={submitGw} className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-3">
                  <h2 className="text-sm font-bold text-jal-deep">{t.authority.addGwTitle}</h2>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <input required placeholder={t.authority.stationCode} value={gwForm.station_code} onChange={(e) => setGwForm((p) => ({ ...p, station_code: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                    <input required placeholder={t.authority.stationName} value={gwForm.station_name} onChange={(e) => setGwForm((p) => ({ ...p, station_name: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                    <input required type="number" step="0.01" placeholder={t.authority.depthMeters} value={gwForm.depth_to_water_m_bgl} onChange={(e) => setGwForm((p) => ({ ...p, depth_to_water_m_bgl: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                    <input type="number" step="0.1" placeholder={t.authority.rainfallMm} value={gwForm.rainfall_mm} onChange={(e) => setGwForm((p) => ({ ...p, rainfall_mm: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                    <input type="date" value={gwForm.observed_date} onChange={(e) => setGwForm((p) => ({ ...p, observed_date: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                    <input placeholder="Aquifer Zone" value={gwForm.aquifer_zone} onChange={(e) => setGwForm((p) => ({ ...p, aquifer_zone: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2" />
                  </div>
                  <button type="submit" className="rounded-md bg-jal-deep px-4 py-2 text-xs font-semibold text-white hover:bg-jal-ocean">
                    {t.common.save}
                  </button>
                </form>

                {/* CSV & GeoJSON Software-Only Import */}
                <div className="rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-jal-deep flex items-center gap-1.5">
                      <Upload className="h-3.5 w-3.5 text-jal-ocean" aria-hidden="true" />
                      <span>{t.authority.csvImportTitle}</span>
                    </h3>
                    <p className="text-[11px] text-jal-slate">{t.common.downloadCsvNote}</p>
                    <div className="flex flex-wrap gap-2">
                      <input type="file" accept=".csv" onChange={(e) => setCsvFile(e.target.files?.[0] || null)} className="text-xs" />
                      <button type="button" disabled={!csvFile} onClick={handleCsvUpload} className="rounded bg-jal-ocean px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
                        {t.authority.uploadBtn}
                      </button>
                    </div>
                  </div>
                  <div className="border-t border-jal-border pt-3 space-y-2">
                    <h3 className="text-xs font-bold text-jal-deep">{t.authority.geojsonImportTitle}</h3>
                    <div className="flex flex-wrap gap-2">
                      <input type="file" accept=".geojson,.json" onChange={(e) => setGeojsonFile(e.target.files?.[0] || null)} className="text-xs" />
                      <button type="button" disabled={!geojsonFile} onClick={handleGeojsonUpload} className="rounded bg-jal-ocean px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
                        {t.authority.uploadBtn}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'departments' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {departments.map((d) => (
                <div key={d.id} className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card space-y-1">
                  <div className="flex justify-between items-center gap-2">
                    <h3 className="text-sm font-bold text-jal-deep">{pickText(d.name_en, d.name_ta)}</h3>
                    <span className="font-mono text-[11px] text-jal-slate">{d.code}</span>
                  </div>
                  <p className="text-xs text-jal-slate">{d.jurisdiction_note}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Accessible Native Dialog for Report Review & Assignment */}
      <ModalDialog
        open={Boolean(activeRpt)}
        title={activeRpt ? `${activeRpt.tracking_code} — ${t.categories[activeRpt.category]}` : ''}
        onClose={() => setActiveRpt(null)}
      >
        {activeRpt && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={activeRpt.status} />
              <PriorityBadge level={activeRpt.priority_level} score={activeRpt.priority_score} />
              <ProvenanceBadge status={activeRpt.provenance_status} />
            </div>

            <div className="rounded border border-jal-border bg-jal-ice p-3 text-sm text-jal-navy">
              {activeRpt.original_description}
            </div>

            {activeRpt.images.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {activeRpt.images.map((im) => (
                  <img key={im.id} src={im.url} alt={im.original_filename} className="rounded border border-jal-border aspect-[4/3] object-cover" />
                ))}
              </div>
            )}

            {/* Status Update */}
            <div className="border-t border-jal-border pt-3 space-y-2.5">
              <h3 className="font-bold text-jal-deep">{t.authority.updateStatusTitle}</h3>
              <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)} className="w-full rounded border border-jal-border px-2.5 py-2 bg-jal-card">
                {['submitted', 'under_review', 'verified', 'assigned', 'in_progress', 'resolved', 'rejected', 'reopened'].map((s) => (
                  <option key={s} value={s}>{t.status[s]}</option>
                ))}
              </select>
              <textarea rows={2} placeholder={t.authority.noteLabel} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} className="w-full rounded border border-jal-border px-2.5 py-1.5" />
              <textarea rows={2} placeholder={t.authority.inspectionNotes} value={inspNote} onChange={(e) => setInspNote(e.target.value)} className="w-full rounded border border-jal-border px-2.5 py-1.5" />
              <textarea rows={2} placeholder={t.authority.actionTakenNotes} value={actionNote} onChange={(e) => setActionNote(e.target.value)} className="w-full rounded border border-jal-border px-2.5 py-1.5" />
              {newStatus === 'rejected' && (
                <input placeholder={t.authority.rejectionReason} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} className="w-full rounded border border-red-300 px-2.5 py-1.5" />
              )}
              <button type="button" onClick={applyStatus} className="rounded bg-jal-deep px-3.5 py-2 font-semibold text-white hover:bg-jal-ocean">
                {t.authority.applyStatus}
              </button>
            </div>

            {/* Department Assign */}
            {['authority', 'admin'].includes(user.role_code) && (
              <div className="border-t border-jal-border pt-3 space-y-2.5">
                <h3 className="font-bold text-jal-deep">{t.authority.assignTitle}</h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select value={assignDeptId} onChange={(e) => setAssignDeptId(Number(e.target.value))} className="rounded border border-jal-border px-2.5 py-2 bg-jal-card">
                    {departments.map((d) => <option key={d.id} value={d.id}>{pickText(d.name_en, d.name_ta)}</option>)}
                  </select>
                  <select value={assignOfficerId} onChange={(e) => setAssignOfficerId(e.target.value)} className="rounded border border-jal-border px-2.5 py-2 bg-jal-card">
                    <option value="">{t.authority.officerLabel}</option>
                    {officers.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                  </select>
                </div>
                <button type="button" onClick={assignReport} className="rounded border border-jal-ocean bg-jal-secondary px-3.5 py-1.5 font-semibold text-jal-deep hover:bg-jal-sidebar">
                  {t.authority.assignBtn}
                </button>
              </div>
            )}

            <div className="border-t border-jal-border pt-3">
              <ImageAnalysisCard assessments={activeRpt.ai_assessments} />
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
