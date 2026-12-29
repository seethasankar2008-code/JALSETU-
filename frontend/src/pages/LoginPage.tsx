import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogIn, UserPlus } from 'lucide-react';
import { useI18n } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { InfoBanner } from '../components/ui';

export const LoginPage: React.FC = () => {
  const { t, lang } = useI18n();
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [prefLang, setPrefLang] = useState<'en' | 'ta'>(lang);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const demoAccounts = [
    { role: t.auth.roleAuthority, email: 'authority@jalsetu.local', pass: 'JalsetuAuth!2026' },
    { role: t.auth.roleOfficer, email: 'officer@jalsetu.local', pass: 'JalsetuOfficer!2026' },
    { role: t.auth.roleAdmin, email: 'admin@jalsetu.local', pass: 'JalsetuAdmin!2026' },
    { role: t.auth.roleCitizen, email: 'citizen@jalsetu.local', pass: 'JalsetuCitizen!2026' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const u = mode === 'login'
        ? await login(email, password)
        : await register({ email, full_name: fullName, password, phone: phone || undefined, preferred_language: prefLang });
      if (u.role_code === 'admin') navigate('/admin');
      else if (u.role_code === 'authority' || u.role_code === 'officer') navigate('/authority');
      else navigate('/citizen');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 grid grid-cols-1 gap-6 md:grid-cols-5">
      <div className="md:col-span-3 rounded-md border border-jal-border bg-jal-card p-6 shadow-card space-y-5">
        <div className="flex items-center gap-2.5">
          {mode === 'login' ? <LogIn className="h-5 w-5 text-jal-ocean" /> : <UserPlus className="h-5 w-5 text-jal-ocean" />}
          <h1 className="text-xl font-bold text-jal-deep">
            {mode === 'login' ? t.auth.loginTitle : t.auth.registerTitle}
          </h1>
        </div>

        {error && <InfoBanner tone="danger">{error}</InfoBanner>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-jal-navy mb-1">{t.auth.fullNameLabel}</label>
              <input
                id="auth-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-md border border-jal-border px-3 py-2 text-sm"
              />
            </div>
          )}
          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-jal-navy mb-1">{t.auth.emailLabel}</label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-jal-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="auth-pass" className="block text-xs font-medium text-jal-navy mb-1">{t.auth.passwordLabel}</label>
            <input
              id="auth-pass"
              type="password"
              required
              minLength={mode === 'register' ? 8 : 4}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-jal-border px-3 py-2 text-sm"
            />
          </div>
          {mode === 'register' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="auth-phone" className="block text-xs font-medium text-jal-navy mb-1">
                  {t.auth.phoneLabel} ({t.common.optional})
                </label>
                <input
                  id="auth-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-md border border-jal-border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="auth-lang" className="block text-xs font-medium text-jal-navy mb-1">{t.auth.prefLangLabel}</label>
                <select
                  id="auth-lang"
                  value={prefLang}
                  onChange={(e) => setPrefLang(e.target.value as 'en' | 'ta')}
                  className="w-full rounded-md border border-jal-border px-3 py-2 text-sm bg-jal-card"
                >
                  <option value="en">English</option>
                  <option value="ta">தமிழ்</option>
                </select>
              </div>
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-jal-deep px-4 py-2.5 text-sm font-semibold text-white hover:bg-jal-ocean disabled:opacity-60"
          >
            {mode === 'login' ? t.auth.loginBtn : t.auth.registerBtn}
          </button>
        </form>

        <div className="border-t border-jal-border pt-3 text-xs">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode(mode === 'login' ? 'register' : 'login');
            }}
            className="font-semibold text-jal-ocean hover:underline"
          >
            {mode === 'login' ? t.auth.switchToRegister : t.auth.switchToLogin}
          </button>
        </div>
      </div>

      {/* Demo Credentials Card */}
      <div className="md:col-span-2 rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-3 h-fit">
        <div className="flex items-center gap-2 text-sm font-bold text-jal-deep">
          <KeyRound className="h-4 w-4 text-jal-ocean" aria-hidden="true" />
          <h2>{t.auth.demoCardTitle}</h2>
        </div>
        <p className="text-xs text-jal-slate leading-relaxed">{t.auth.demoCardNote}</p>
        <div className="space-y-2">
          {demoAccounts.map((acc) => (
            <div key={acc.email} className="rounded-md border border-jal-border bg-jal-ice/70 p-2.5 text-xs flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-jal-deep">{acc.role}</div>
                <div className="font-mono text-[11px] text-jal-slate truncate">{acc.email}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setEmail(acc.email);
                  setPassword(acc.pass);
                }}
                className="shrink-0 rounded border border-jal-ocean/40 bg-jal-card px-2.5 py-1 text-[11px] font-semibold text-jal-ocean hover:bg-jal-secondary"
              >
                {t.auth.useDemo}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
