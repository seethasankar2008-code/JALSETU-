import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Copy, LocateFixed, Upload } from 'lucide-react';
import { useI18n } from '../i18n';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Region, ReportItem } from '../lib/types';
import { GisMap } from '../components/GisMap';
import { VoiceReporter } from '../components/VoiceReporter';
import { ImageAnalysisCard } from '../components/ImageAnalysisCard';
import { InfoBanner, SectionHeader } from '../components/ui';

export const ReportIssuePage: React.FC = () => {
  const { t, lang, pickText } = useI18n();
  const { user } = useAuth();

  const [regions, setRegions] = useState<Region[]>([]);
  const [regionId, setRegionId] = useState<number>(1);
  const [category, setCategory] = useState('pollution');
  const [descLang, setDescLang] = useState<'en' | 'ta'>(lang);
  const [description, setDescription] = useState('');
  const [inputMode, setInputMode] = useState<'text' | 'voice' | 'mixed'>('text');
  const [voiceLang, setVoiceLang] = useState<string>('');
  const [locationLabel, setLocationLabel] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 13.025, lng: 80.065 });
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [isSensitive, setIsSensitive] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    tracking_code: string;
    tracking_token: string;
    duplicate_warning: boolean;
    report: ReportItem;
  } | null>(null);

  useEffect(() => {
    apiFetch<Region[]>('/public/regions').then((rows) => {
      setRegions(rows);
      if (rows.length > 0) {
        setRegionId(rows[0].id);
        setCoords({ lat: rows[0].center_lat, lng: rows[0].center_lng });
      }
    }).catch(() => {});
  }, []);

  const handleLocate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
      },
      () => {},
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (description.trim().length < 10) {
      setError(t.report.validationDesc);
      return;
    }
    if (photo && (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.type) || photo.size > 8 * 1024 * 1024)) {
      setError(t.report.validationPhoto);
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('region_id', String(regionId));
      fd.append('category', category);
      fd.append('description', description.trim());
      fd.append('original_language', descLang);
      fd.append('lat', String(coords.lat));
      fd.append('lng', String(coords.lng));
      fd.append('location_label', locationLabel);
      fd.append('input_mode', inputMode);
      if (voiceLang) fd.append('voice_language', voiceLang);
      fd.append('is_anonymous', String(isAnonymous || !user));
      fd.append('is_sensitive_location', String(isSensitive));
      if (contactName.trim()) fd.append('contact_name', contactName.trim());
      if (contactInfo.trim()) fd.append('contact_phone_or_email', contactInfo.trim());
      if (photo) fd.append('photo', photo);

      const res = await apiFetch('/reports/submit', { method: 'POST', body: fd });
      setResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
  };

  if (result) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
        <div className="rounded-md border border-emerald-300 bg-emerald-50/70 p-6 space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h1 className="text-xl font-bold text-emerald-950">{t.report.successTitle}</h1>
              <p className="text-sm text-emerald-900 mt-1">{t.report.successSubtitle}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-emerald-200 bg-jal-card p-3.5">
              <div className="text-[11px] font-medium text-jal-slate">{t.report.trackingCodeLabel}</div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-base font-bold text-jal-deep">{result.tracking_code}</span>
                <button type="button" onClick={() => copyText(result.tracking_code)} aria-label="Copy tracking ID" className="rounded border border-jal-border p-1.5 hover:bg-jal-ice">
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="rounded-md border border-emerald-200 bg-jal-card p-3.5">
              <div className="text-[11px] font-medium text-jal-slate">{t.report.trackingTokenLabel}</div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-jal-deep break-all">{result.tracking_token}</span>
                <button type="button" onClick={() => copyText(result.tracking_token)} aria-label="Copy token" className="rounded border border-jal-border p-1.5 hover:bg-jal-ice shrink-0">
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <p className="text-xs text-emerald-900 font-medium">{t.report.saveCredentialWarning}</p>

          {result.duplicate_warning && (
            <InfoBanner tone="warning">{t.report.duplicateWarning}</InfoBanner>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to={`/track?code=${encodeURIComponent(result.tracking_code)}&token=${encodeURIComponent(result.tracking_token)}`}
              className="rounded-md bg-jal-deep px-4 py-2 text-xs font-semibold text-white hover:bg-jal-ocean"
            >
              {t.report.trackThisReport}
            </Link>
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setDescription('');
                setPhoto(null);
              }}
              className="rounded-md border border-jal-border bg-jal-card px-4 py-2 text-xs font-semibold text-jal-deep hover:bg-jal-ice"
            >
              {t.report.submitAnother}
            </button>
          </div>
        </div>

        <div>
          <h2 className="text-base font-bold text-jal-deep mb-3">{t.report.aiEngineTitle}</h2>
          <ImageAnalysisCard assessments={result.report.ai_assessments} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <SectionHeader title={t.report.title} subtitle={t.report.subtitle} />

      <InfoBanner tone="danger" title={t.report.aiSafetyTitle}>
        {t.report.aiSafetyBody}
      </InfoBanner>

      {error && <InfoBanner tone="danger">{error}</InfoBanner>}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-md border border-jal-border bg-jal-card p-6 shadow-card space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rpt-region" className="block text-xs font-semibold text-jal-navy mb-1">{t.report.regionLabel}</label>
              <select
                id="rpt-region"
                value={regionId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setRegionId(id);
                  const reg = regions.find((r) => r.id === id);
                  if (reg) setCoords({ lat: reg.center_lat, lng: reg.center_lng });
                }}
                className="w-full rounded-md border border-jal-border bg-jal-card px-3 py-2 text-sm"
              >
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>{pickText(r.name_en, r.name_ta)}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rpt-cat" className="block text-xs font-semibold text-jal-navy mb-1">{t.report.categoryLabel}</label>
              <select
                id="rpt-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-md border border-jal-border bg-jal-card px-3 py-2 text-sm"
              >
                {Object.entries(t.categories).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rpt-desc-lang" className="block text-xs font-semibold text-jal-navy mb-1">{t.report.descLangLabel}</label>
            <div className="flex gap-2">
              {(['en', 'ta'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setDescLang(code)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                    descLang === code ? 'bg-jal-deep text-white border-jal-deep' : 'bg-jal-card border-jal-border text-jal-navy'
                  }`}
                >
                  {code === 'en' ? 'English' : 'தமிழ்'}
                </button>
              ))}
            </div>
          </div>

          <VoiceReporter
            language={descLang}
            onTranscript={(text, vl) => {
              setDescription((prev) => (prev ? `${prev} ${text}` : text));
              setInputMode(description.trim() ? 'mixed' : 'voice');
              setVoiceLang(vl);
            }}
            instructionsText={t.report.subtitle}
          />

          <div>
            <label htmlFor="rpt-desc" className="block text-xs font-semibold text-jal-navy mb-1">
              {t.report.descLabel} <span className="text-red-700">*</span>
            </label>
            <textarea
              id="rpt-desc"
              rows={4}
              required
              minLength={10}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.report.descPlaceholder}
              className="w-full rounded-md border border-jal-border px-3 py-2 text-sm leading-relaxed"
            />
          </div>

          <div>
            <label htmlFor="rpt-photo" className="block text-xs font-semibold text-jal-navy mb-1">
              {t.report.photoLabel} ({t.common.optional})
            </label>
            <div className="flex items-center gap-3 rounded-md border border-dashed border-jal-border bg-jal-ice/60 p-3">
              <Upload className="h-5 w-5 text-jal-ocean shrink-0" aria-hidden="true" />
              <input
                id="rpt-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setPhoto(e.target.files?.[0] || null)}
                className="text-xs text-jal-navy file:mr-3 file:rounded file:border-0 file:bg-jal-deep file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-jal-ocean"
              />
            </div>
            <p className="mt-1 text-[11px] text-jal-slate">{t.report.photoHint}</p>
          </div>

          {/* Privacy toggles */}
          <div className="space-y-2.5 border-t border-jal-border pt-4">
            <label className="flex items-start gap-2.5 text-xs text-jal-navy cursor-pointer">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="mt-0.5 rounded border-jal-border text-jal-deep"
              />
              <span>
                <strong className="block">{t.report.anonymousToggle}</strong>
                <span className="text-jal-slate">{t.report.anonymousNote}</span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-xs text-jal-navy cursor-pointer">
              <input
                type="checkbox"
                checked={isSensitive}
                onChange={(e) => setIsSensitive(e.target.checked)}
                className="mt-0.5 rounded border-jal-border text-jal-deep"
              />
              <span>
                <strong className="block">{t.report.sensitiveToggle}</strong>
                <span className="text-jal-slate">{t.report.sensitiveNote}</span>
              </span>
            </label>
          </div>

          {/* Optional Contact */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-jal-border pt-4">
            <div>
              <label htmlFor="rpt-cname" className="block text-xs font-medium text-jal-navy mb-1">
                {t.report.contactName} ({t.common.optional})
              </label>
              <input
                id="rpt-cname"
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full rounded-md border border-jal-border px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="rpt-cinfo" className="block text-xs font-medium text-jal-navy mb-1">
                {t.report.contactInfo} ({t.common.optional})
              </label>
              <input
                id="rpt-cinfo"
                type="text"
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                className="w-full rounded-md border border-jal-border px-3 py-2 text-xs"
              />
            </div>
            <p className="sm:col-span-2 text-[11px] text-jal-slate">{t.report.contactPrivacy}</p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-jal-deep px-4 py-2.5 text-sm font-semibold text-white hover:bg-jal-ocean disabled:opacity-60"
          >
            {submitting ? t.report.submitting : t.report.submitBtn}
          </button>
        </div>

        {/* Interactive Map Picker */}
        <div className="lg:col-span-5 rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-4 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-jal-deep">{t.report.locationLabel}</h2>
            <button
              type="button"
              onClick={handleLocate}
              className="inline-flex items-center gap-1 rounded border border-jal-border bg-jal-ice px-2.5 py-1 text-[11px] font-medium text-jal-deep hover:bg-jal-sidebar"
            >
              <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.report.useMyLocation}</span>
            </button>
          </div>

          <GisMap
            center={[coords.lat, coords.lng]}
            zoom={11}
            heightClass="h-[340px]"
            pickerMode
            pickedCoords={coords}
            onPickCoords={setCoords}
            showLayerPanel={false}
          />

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label htmlFor="rpt-lat" className="block font-medium text-jal-slate mb-1">Latitude</label>
              <input
                id="rpt-lat"
                type="number"
                step="0.0001"
                value={coords.lat}
                onChange={(e) => setCoords((prev) => ({ ...prev, lat: Number(e.target.value) }))}
                className="w-full rounded-md border border-jal-border px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label htmlFor="rpt-lng" className="block font-medium text-jal-slate mb-1">Longitude</label>
              <input
                id="rpt-lng"
                type="number"
                step="0.0001"
                value={coords.lng}
                onChange={(e) => setCoords((prev) => ({ ...prev, lng: Number(e.target.value) }))}
                className="w-full rounded-md border border-jal-border px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rpt-loc-lbl" className="block text-xs font-medium text-jal-navy mb-1">
              {t.report.locationNamePlaceholder}
            </label>
            <input
              id="rpt-loc-lbl"
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              placeholder={t.report.locationNamePlaceholder}
              className="w-full rounded-md border border-jal-border px-3 py-2 text-xs"
            />
          </div>
        </div>
      </form>
    </div>
  );
};
