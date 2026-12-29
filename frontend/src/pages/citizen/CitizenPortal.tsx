import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, FilePlus2, MapPin, User as UserIcon } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { ReportItem } from '../../lib/types';
import { EmptyState, InfoBanner, LoadingState, PermissionDeniedState, PriorityBadge, SectionHeader, StatusBadge } from '../../components/ui';

type Tab = 'overview' | 'reports' | 'notifications' | 'profile';

export const CitizenPortal: React.FC = () => {
  const { t, lang, pickText } = useI18n();
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState<Tab>('overview');
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [prefLang, setPrefLang] = useState<'en' | 'ta'>((user?.preferred_language as 'en' | 'ta') || lang);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [rp, nf] = await Promise.all([
        apiFetch<ReportItem[]>('/reports/mine'),
        apiFetch<any[]>('/authority/notifications'),
      ]);
      setReports(rp);
      setNotifs(nf);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setPhone(user.phone || '');
      load();
    }
  }, [user?.id]);

  if (!user) return <div className="mx-auto max-w-4xl px-4 py-12"><PermissionDeniedState /></div>;

  const markRead = async (id: number) => {
    await apiFetch(`/authority/notifications/${id}/read`, { method: 'POST' });
    setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ full_name: fullName, phone, preferred_language: prefLang }),
    });
    await refreshUser();
    setSavedMsg(t.citizen.profileSaved);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <SectionHeader
        title={t.citizen.title}
        subtitle={`${user.full_name} — ${pickText(user.role_name_en, user.role_name_ta)}`}
        action={
          <Link to="/report" className="inline-flex items-center gap-1.5 rounded-md bg-jal-deep px-3.5 py-2 text-xs font-semibold text-white hover:bg-jal-ocean">
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.nav.report}</span>
          </Link>
        }
      />

      <div role="tablist" className="flex flex-wrap gap-1.5 border-b border-jal-border pb-2">
        {([
          ['overview', t.citizen.tabDashboard],
          ['reports', t.citizen.tabReports],
          ['notifications', `${t.citizen.tabNotifications} (${notifs.filter((n) => !n.is_read).length})`],
          ['profile', t.citizen.tabProfile],
        ] as Array<[Tab, string]>).map(([k, lbl]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold ${tab === k ? 'bg-jal-deep text-white' : 'bg-jal-card border border-jal-border text-jal-navy hover:bg-jal-ice'}`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState />
      ) : (
        <>
          {(tab === 'overview' || tab === 'reports') && (
            <div className="space-y-4">
              {tab === 'overview' && user.saved_locations_json && user.saved_locations_json.length > 0 && (
                <div className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-jal-deep">
                    <MapPin className="h-4 w-4 text-jal-ocean" aria-hidden="true" />
                    <span>{t.citizen.tabNearby}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {user.saved_locations_json.map((loc, idx) => (
                      <Link key={idx} to="/gis" className="rounded border border-jal-border bg-jal-ice px-2.5 py-1.5 text-xs text-jal-navy hover:bg-jal-sidebar">
                        {loc.label} ({loc.lat.toFixed(3)}, {loc.lng.toFixed(3)})
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {reports.length === 0 ? (
                <EmptyState description={t.citizen.myReportsEmpty} />
              ) : (
                <div className="space-y-3">
                  {reports.map((r) => (
                    <div key={r.id} className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-jal-deep">{r.tracking_code}</span>
                        <div className="flex gap-1.5">
                          <StatusBadge status={r.status} />
                          <PriorityBadge level={r.priority_level} />
                        </div>
                      </div>
                      <p className="text-xs text-jal-navy">{r.original_description}</p>
                      <div className="text-[11px] text-jal-slate">
                        {t.categories[r.category]} • {formatDateTime(r.created_at, lang)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-2.5">
              {notifs.length === 0 ? (
                <EmptyState />
              ) : (
                notifs.map((n) => (
                  <div key={n.id} className={`rounded-md border p-4 flex items-start justify-between gap-3 ${n.is_read ? 'bg-jal-card border-jal-border' : 'bg-jal-secondary border-sky-200'}`}>
                    <div className="space-y-0.5 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-jal-deep">
                        <Bell className="h-3.5 w-3.5 text-jal-ocean" aria-hidden="true" />
                        <span>{pickText(n.title_en, n.title_ta)}</span>
                      </div>
                      <p className="text-jal-navy">{pickText(n.message_en, n.message_ta)}</p>
                      <div className="text-[11px] text-jal-slate">{formatDateTime(n.created_at, lang)}</div>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => markRead(n.id)}
                        className="shrink-0 inline-flex items-center gap-1 rounded border border-jal-border bg-jal-card px-2.5 py-1 text-[11px] font-medium text-jal-deep hover:bg-jal-ice"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>{t.citizen.markRead}</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'profile' && (
            <form onSubmit={saveProfile} className="max-w-lg rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-jal-deep">
                <UserIcon className="h-4 w-4 text-jal-ocean" aria-hidden="true" />
                <span>{t.citizen.tabProfile}</span>
              </div>
              {savedMsg && <InfoBanner tone="info">{savedMsg}</InfoBanner>}
              <div>
                <label htmlFor="prof-name" className="block text-xs font-medium text-jal-navy mb-1">{t.auth.fullNameLabel}</label>
                <input id="prof-name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-md border border-jal-border px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="prof-phone" className="block text-xs font-medium text-jal-navy mb-1">{t.auth.phoneLabel}</label>
                <input id="prof-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-md border border-jal-border px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="prof-lang" className="block text-xs font-medium text-jal-navy mb-1">{t.auth.prefLangLabel}</label>
                <select id="prof-lang" value={prefLang} onChange={(e) => setPrefLang(e.target.value as 'en' | 'ta')} className="w-full rounded-md border border-jal-border px-3 py-2 text-sm bg-jal-card">
                  <option value="en">English</option>
                  <option value="ta">தமிழ்</option>
                </select>
              </div>
              <button type="submit" className="rounded-md bg-jal-deep px-4 py-2 text-xs font-semibold text-white hover:bg-jal-ocean">
                {t.common.save}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
};
