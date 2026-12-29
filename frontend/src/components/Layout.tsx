import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  Droplets,
  Eye,
  EyeOff,
  Globe,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { useMonsoon, type WeatherMode } from '../context/MonsoonContext';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { lang, setLang, t } = useI18n();
  const { user, logout } = useAuth();
  const { enabled: rainEnabled, toggleEnabled: toggleRain, mode: weatherMode, setMode: setWeatherMode, reducedMotion } = useMonsoon();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobilePreview, setMobilePreview] = useState(false);

  const navLinks = [
    { to: '/', label: t.nav.home },
    { to: '/gis', label: t.nav.gis },
    { to: '/digital-twin', label: t.nav.digitalTwin },
    { to: '/vision', label: t.nav.visionLab },
    { to: '/intelligence', label: t.nav.intelligence },
    { to: '/report', label: t.nav.report },
    { to: '/track', label: t.nav.track },
    { to: '/how-it-works', label: t.nav.howItWorks },
    { to: '/about', label: t.nav.about },
  ];

  const portalLink = user
    ? user.role_code === 'admin'
      ? { to: '/admin', label: t.nav.adminPortal }
      : user.role_code === 'authority' || user.role_code === 'officer'
        ? { to: '/authority', label: t.nav.authorityPortal }
        : { to: '/citizen', label: t.nav.citizenPortal }
    : null;

  return (
    <div className={mobilePreview ? 'bg-jal-sidebar min-h-screen' : 'min-h-screen flex flex-col bg-jal-ice'}>
      <div className={mobilePreview ? 'preview-mobile-frame bg-jal-ice flex flex-col' : 'min-h-screen flex flex-col'}>
        <a href="#main-content" className="skip-link">
          {t.skipToContent}
        </a>

        {/* Clean, professional light-blue Software-Only Mode banner */}
        <div className="bg-jal-sidebar text-jal-navy border-b border-jal-border">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-jal-deep" aria-hidden="true" />
              <span className="font-medium truncate">{t.softwareOnlyBanner}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Interactive Weather Atmosphere Demo Control (clearly labeled Demo) */}
              <div className="inline-flex items-center gap-1 rounded border border-jal-border bg-jal-card px-1.5 py-0.5">
                {weatherMode === 'clear' && <Sun className="h-3 w-3 text-amber-700 shrink-0" aria-hidden="true" />}
                {weatherMode === 'cloudy' && <Cloud className="h-3 w-3 text-jal-slate shrink-0" aria-hidden="true" />}
                {weatherMode === 'light_rain' && <CloudDrizzle className="h-3 w-3 text-jal-primary shrink-0" aria-hidden="true" />}
                {weatherMode === 'heavy_rain' && <CloudRain className="h-3 w-3 text-jal-primary shrink-0" aria-hidden="true" />}
                {weatherMode === 'monsoon' && <CloudLightning className="h-3 w-3 text-jal-deep shrink-0" aria-hidden="true" />}
                <select
                  aria-label={`${t.monsoon.weatherLabel} (${t.monsoon.demoModeNote})`}
                  value={weatherMode}
                  onChange={(e) => setWeatherMode(e.target.value as WeatherMode)}
                  className="!bg-transparent !border-0 !p-0 !shadow-none text-[11px] font-medium text-jal-deep focus:outline-none cursor-pointer"
                >
                  {(['clear', 'cloudy', 'light_rain', 'heavy_rain', 'monsoon'] as WeatherMode[]).map((m) => (
                    <option key={m} value={m} className="text-jal-navy bg-jal-card">
                      {t.monsoon.modes[m]} ({t.monsoon.demoModeNote})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={toggleRain}
                  disabled={reducedMotion}
                  title={reducedMotion ? t.monsoon.reducedMotionNote : (rainEnabled ? t.monsoon.rainOff : t.monsoon.rainOn)}
                  aria-label={rainEnabled ? t.monsoon.rainOff : t.monsoon.rainOn}
                  aria-pressed={rainEnabled}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-jal-deep hover:bg-jal-secondary disabled:opacity-50"
                >
                  {rainEnabled ? <Eye className="h-3 w-3" aria-hidden="true" /> : <EyeOff className="h-3 w-3" aria-hidden="true" />}
                </button>
              </div>

              {/* Presentation viewport preview switch */}
              <div className="hidden lg:inline-flex items-center rounded border border-jal-border bg-jal-card p-0.5" role="group" aria-label="Preview viewport">
                <button
                  type="button"
                  onClick={() => setMobilePreview(false)}
                  aria-pressed={!mobilePreview}
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] ${!mobilePreview ? 'bg-jal-deep text-[#F3F8FD] font-semibold' : 'text-jal-navy hover:bg-jal-secondary'}`}
                >
                  <Monitor className="h-3 w-3" aria-hidden="true" />
                  <span>{t.nav.previewDesktop}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePreview(true)}
                  aria-pressed={mobilePreview}
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] ${mobilePreview ? 'bg-jal-deep text-[#F3F8FD] font-semibold' : 'text-jal-navy hover:bg-jal-secondary'}`}
                >
                  <Smartphone className="h-3 w-3" aria-hidden="true" />
                  <span>{t.nav.previewMobile}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Main Header */}
        <header className="sticky top-0 z-40 border-b border-jal-border bg-jal-nav/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
            <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
              <span className="flex h-9 w-9 items-center justify-center rounded-md bg-jal-deep text-white group-hover:bg-jal-ocean transition-colors">
                <Droplets className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-base font-bold tracking-tight text-jal-deep">{t.appName}</span>
                <span className="hidden sm:block text-[10px] font-medium text-jal-slate uppercase tracking-wider">
                  GIS • Digital Twin • Smart Water
                </span>
              </span>
            </Link>

            {!mobilePreview && (
              <nav aria-label="Primary" className="hidden xl:flex items-center gap-1">
                {navLinks.map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.to === '/'}
                    className={({ isActive }) =>
                      `rounded-md px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-jal-deep/8 text-jal-deep'
                          : 'text-jal-navy hover:bg-jal-ice hover:text-jal-ocean'
                      }`
                    }
                  >
                    {link.label}
                  </NavLink>
                ))}
              </nav>
            )}

            <div className="flex items-center gap-2 shrink-0">
              {/* Language Switcher — preserves route & all component state */}
              <div
                role="group"
                aria-label={t.langToggleLabel}
                className="inline-flex items-center rounded-md border border-jal-border bg-jal-ice p-0.5"
              >
                <Globe className="h-3.5 w-3.5 text-jal-slate ml-1.5 mr-1 hidden sm:block" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  aria-pressed={lang === 'en'}
                  className={`rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    lang === 'en' ? 'bg-jal-deep text-white' : 'text-jal-navy hover:bg-jal-card'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('ta')}
                  aria-pressed={lang === 'ta'}
                  className={`rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    lang === 'ta' ? 'bg-jal-deep text-white' : 'text-jal-navy hover:bg-jal-card'
                  }`}
                >
                  தமிழ்
                </button>
              </div>

              {portalLink && !mobilePreview && (
                <Link
                  to={portalLink.to}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-jal-ocean/30 bg-jal-secondary px-2.5 py-1.5 text-xs font-semibold text-jal-deep hover:bg-jal-sidebar whitespace-nowrap"
                >
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{portalLink.label}</span>
                </Link>
              )}

              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  aria-label={t.nav.logout}
                  className="hidden sm:inline-flex items-center gap-1 rounded-md border border-jal-border bg-jal-card px-2.5 py-1.5 text-xs font-medium text-jal-navy hover:bg-jal-ice"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.nav.logout}</span>
                </button>
              ) : (
                <Link
                  to="/login"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-md bg-jal-deep px-3 py-1.5 text-xs font-semibold text-white hover:bg-jal-ocean transition-colors whitespace-nowrap"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.nav.login}</span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                aria-expanded={drawerOpen}
                aria-label={drawerOpen ? t.nav.closeMenu : t.nav.menu}
                className={`${mobilePreview ? 'inline-flex' : 'xl:hidden inline-flex'} items-center justify-center rounded-md border border-jal-border bg-jal-card p-2 text-jal-navy hover:bg-jal-ice`}
              >
                {drawerOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Nav Drawer */}
          {drawerOpen && (
            <nav aria-label="Mobile Navigation" className="border-t border-jal-border bg-jal-nav px-4 py-3 shadow-elevated">
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {navLinks.map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.to === '/'}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      `rounded-md px-3 py-2 text-sm font-medium ${
                        isActive ? 'bg-jal-deep text-white' : 'text-jal-navy hover:bg-jal-ice'
                      }`
                    }
                  >
                    {link.label}
                  </NavLink>
                ))}
                {portalLink && (
                  <NavLink
                    to={portalLink.to}
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-md bg-jal-secondary px-3 py-2 text-sm font-semibold text-jal-deep border border-sky-200"
                  >
                    {portalLink.label}
                  </NavLink>
                )}
                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      logout();
                      navigate('/');
                    }}
                    className="rounded-md border border-jal-border px-3 py-2 text-left text-sm font-medium text-jal-navy hover:bg-jal-ice"
                  >
                    {t.nav.logout} ({user.full_name})
                  </button>
                ) : (
                  <Link
                    to="/login"
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-md bg-jal-deep px-3 py-2 text-sm font-semibold text-white text-center"
                  >
                    {t.nav.login}
                  </Link>
                )}
              </div>
            </nav>
          )}
        </header>

        <main id="main-content" className="flex-1">
          {children}
        </main>

        <footer className="border-t border-jal-border bg-jal-secondary mt-12">
          <div className="mx-auto max-w-7xl px-4 py-8">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Droplets className="h-5 w-5 text-jal-deep" aria-hidden="true" />
                  <span className="font-bold text-jal-deep">{t.appName}</span>
                </div>
                <p className="text-xs text-jal-slate leading-relaxed">{t.footer.tagline}</p>
                <p className="text-xs text-jal-slate">{t.footer.sdgNote}</p>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="font-semibold text-jal-deep mb-2">{t.nav.home}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <Link to="/gis" className="text-jal-slate hover:text-jal-ocean">{t.nav.gis}</Link>
                  <Link to="/digital-twin" className="text-jal-slate hover:text-jal-ocean">{t.nav.digitalTwin}</Link>
                  <Link to="/vision" className="text-jal-slate hover:text-jal-ocean">{t.nav.visionLab}</Link>
                  <Link to="/intelligence" className="text-jal-slate hover:text-jal-ocean">{t.nav.intelligence}</Link>
                  <Link to="/report" className="text-jal-slate hover:text-jal-ocean">{t.nav.report}</Link>
                  <Link to="/track" className="text-jal-slate hover:text-jal-ocean">{t.nav.track}</Link>
                  <Link to="/about#credits" className="text-jal-slate hover:text-jal-ocean">{t.common.photoCredits}</Link>
                </div>
              </div>
              <div className="space-y-2 text-xs text-jal-slate">
                <div className="rounded-md border border-jal-border bg-jal-ice p-3">
                  <div className="font-semibold text-jal-navy mb-1">{t.footer.softwareOnlyNote}</div>
                  <div>{t.common.humanDecisionNotice}</div>
                </div>
              </div>
            </div>
            <div className="mt-6 border-t border-jal-border pt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-jal-slate">
              <span>{t.footer.copyright}</span>
              <Link to="/about#credits" className="hover:text-jal-ocean underline-offset-2 hover:underline">
                {t.common.photoCredits} (Wikimedia Commons)
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
