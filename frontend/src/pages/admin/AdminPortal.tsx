import React, { useEffect, useState } from 'react';
import { useI18n } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { formatDateTime, formatNumber } from '../../lib/format';
import {
  ErrorState,
  InfoBanner,
  LoadingState,
  MetricStat,
  PermissionDeniedState,
  ProvenanceBadge,
  SectionHeader,
  StatusBadge,
} from '../../components/ui';

type AdminTab = 'overview' | 'users' | 'sources' | 'audit' | 'config';

export const AdminPortal: React.FC = () => {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [sources, setSources] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [config, setConfig] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [newUser, setNewUser] = useState({ email: '', full_name: '', password: '', role_code: 'officer' });

  const allowed = user?.role_code === 'admin';

  const load = async () => {
    if (!allowed) return;
    setLoading(true);
    setError(null);
    try {
      const [ov, us, sr, lg, cfg] = await Promise.all([
        apiFetch('/admin/overview'),
        apiFetch<any[]>('/admin/users'),
        apiFetch<any[]>('/public/data-sources'),
        apiFetch<any[]>('/admin/audit-logs'),
        apiFetch<any[]>('/admin/config'),
      ]);
      setOverview(ov);
      setUsers(us);
      setSources(sr);
      setLogs(lg);
      setConfig(cfg);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user?.id]);

  if (!allowed) return <div className="mx-auto max-w-4xl px-4 py-12"><PermissionDeniedState /></div>;

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiFetch('/admin/users', { method: 'POST', body: JSON.stringify(newUser) });
      setMsg(`Created account: ${newUser.email}`);
      setNewUser({ email: '', full_name: '', password: '', role_code: 'officer' });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const toggleActive = async (id: number) => {
    try {
      await apiFetch(`/admin/users/${id}/toggle`, { method: 'PATCH' });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <SectionHeader title={t.admin.title} subtitle={user.email} />

      <div role="tablist" className="flex flex-wrap gap-1.5 border-b border-jal-border pb-2">
        {([
          ['overview', t.admin.tabOverview],
          ['users', t.admin.tabUsers],
          ['sources', t.admin.tabDataSources],
          ['audit', t.admin.tabAuditLogs],
          ['config', t.admin.tabConfig],
        ] as Array<[AdminTab, string]>).map(([k, lbl]) => (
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

      {msg && <InfoBanner tone="info">{msg}</InfoBanner>}
      {error && <ErrorState message={error} onRetry={load} />}

      {loading && !overview ? (
        <LoadingState />
      ) : (
        <>
          {tab === 'overview' && overview && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricStat label={t.admin.tabUsers} value={formatNumber(overview.users_count, lang, 0)} />
              <MetricStat label={t.admin.tabDepartments} value={formatNumber(overview.departments_count, lang, 0)} />
              <MetricStat label={t.admin.tabDataSources} value={formatNumber(overview.data_sources_count, lang, 0)} />
              <MetricStat label={t.admin.tabAuditLogs} value={formatNumber(overview.audit_logs_count, lang, 0)} />
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-5">
              <form onSubmit={createUser} className="grid grid-cols-1 gap-3 rounded-md border border-jal-border bg-jal-card p-4 shadow-card sm:grid-cols-5">
                <input required type="text" placeholder={t.auth.fullNameLabel} value={newUser.full_name} onChange={(e) => setNewUser((p) => ({ ...p, full_name: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2 text-xs" />
                <input required type="email" placeholder={t.auth.emailLabel} value={newUser.email} onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2 text-xs" />
                <input required minLength={8} type="password" placeholder={t.auth.passwordLabel} value={newUser.password} onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2 text-xs" />
                <select value={newUser.role_code} onChange={(e) => setNewUser((p) => ({ ...p, role_code: e.target.value }))} className="rounded border border-jal-border px-2.5 py-2 text-xs bg-jal-card">
                  <option value="officer">{t.auth.roleOfficer}</option>
                  <option value="authority">{t.auth.roleAuthority}</option>
                  <option value="citizen">{t.auth.roleCitizen}</option>
                  <option value="admin">{t.auth.roleAdmin}</option>
                </select>
                <button type="submit" className="rounded bg-jal-deep px-3 py-2 text-xs font-semibold text-white hover:bg-jal-ocean">
                  {t.common.save}
                </button>
              </form>

              <div className="overflow-x-auto rounded-md border border-jal-border bg-jal-card shadow-card">
                <table className="jal-table w-full text-left text-xs">
                  <thead className="border-b border-jal-border">
                    <tr>
                      <th scope="col" className="px-3 py-2.5">{t.auth.fullNameLabel}</th>
                      <th scope="col" className="px-3 py-2.5">{t.auth.emailLabel}</th>
                      <th scope="col" className="px-3 py-2.5">Role</th>
                      <th scope="col" className="px-3 py-2.5">{t.common.statusLabel}</th>
                      <th scope="col" className="px-3 py-2.5">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-jal-border">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-2.5 font-medium text-jal-deep">{u.full_name}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px]">{u.email}</td>
                        <td className="px-3 py-2.5">{u.role_name_en}</td>
                        <td className="px-3 py-2.5"><StatusBadge status={u.is_active ? 'operational' : 'failed'} /></td>
                        <td className="px-3 py-2.5">
                          <button type="button" onClick={() => toggleActive(u.id)} className="rounded border border-jal-border px-2.5 py-1 text-[11px] hover:bg-jal-ice">
                            {t.admin.toggleActive}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'sources' && (
            <div className="overflow-x-auto rounded-md border border-jal-border bg-jal-card shadow-card">
              <table className="jal-table w-full text-left text-xs">
                <thead className="border-b border-jal-border">
                  <tr>
                    <th scope="col" className="px-3 py-2.5">{t.common.source}</th>
                    <th scope="col" className="px-3 py-2.5">{t.common.statusLabel}</th>
                    <th scope="col" className="px-3 py-2.5">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-jal-border">
                  {sources.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2.5 font-medium text-jal-deep">{s.name}</td>
                      <td className="px-3 py-2.5"><ProvenanceBadge status={s.integration_status} /></td>
                      <td className="px-3 py-2.5 text-jal-slate">{s.quality_notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'audit' && (
            <div className="overflow-x-auto rounded-md border border-jal-border bg-jal-card shadow-card">
              <table className="jal-table w-full text-left text-xs">
                <thead className="border-b border-jal-border">
                  <tr>
                    <th scope="col" className="px-3 py-2.5">Timestamp</th>
                    <th scope="col" className="px-3 py-2.5">Actor</th>
                    <th scope="col" className="px-3 py-2.5">Action</th>
                    <th scope="col" className="px-3 py-2.5">Entity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-jal-border">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-3 py-2 text-jal-slate whitespace-nowrap">{formatDateTime(l.created_at, lang)}</td>
                      <td className="px-3 py-2 font-mono text-[11px]">{l.actor_email}</td>
                      <td className="px-3 py-2 font-medium text-jal-deep">{l.action}</td>
                      <td className="px-3 py-2 text-jal-slate">{l.entity_type} #{l.entity_id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'config' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {config.map((c) => (
                <div key={c.key} className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card space-y-1.5 text-xs">
                  <div className="font-mono font-bold text-jal-deep">{c.key}</div>
                  <div className="text-jal-slate">{c.description}</div>
                  <pre className="rounded bg-jal-ice p-2 font-mono text-[11px] overflow-x-auto">{JSON.stringify(c.value_json, null, 2)}</pre>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
