import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  FlaskConical,
  History,
  Printer,
  RefreshCw,
  RotateCcw,
  ScanEye,
  Upload,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { apiFetch } from '../lib/api';
import { formatDateTime, formatNumber } from '../lib/format';
import type { Region, VisionQualityResult, VisionScanReport } from '../lib/types';
import {
  EmptyState,
  InfoBanner,
  LoadingState,
  ProvenanceBadge,
  SectionHeader,
  StatusBadge,
} from '../components/ui';

type CaptureTab = 'camera' | 'upload';
type SourceType = 'surface_water' | 'groundwater';

const CLASS_STYLES: Record<string, string> = {
  clear_looking_water: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  cloudy_looking_water: 'bg-amber-50 text-amber-900 border-amber-200',
  discoloured_water: 'bg-orange-50 text-orange-900 border-orange-200',
  visible_suspended_particles: 'bg-rose-50 text-rose-900 border-rose-200',
  algae_like_appearance: 'bg-lime-50 text-lime-900 border-lime-300',
};

export const VisionLabPage: React.FC = () => {
  const { t, lang, pickText } = useI18n();

  // Form / Capture state
  const [tab, setTab] = useState<CaptureTab>('camera');
  const [sourceType, setSourceType] = useState<SourceType>('surface_water');
  const [regions, setRegions] = useState<Region[]>([]);
  const [regionId, setRegionId] = useState<string>('');
  const [sampleLabel, setSampleLabel] = useState('');
  const [containerNotes, setContainerNotes] = useState('');

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraMsg, setCameraMsg] = useState<string | null>(null);

  // Selected image blob + preview
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [captureMode, setCaptureMode] = useState<'camera' | 'upload'>('upload');

  // Analysis progress / results / rejection
  const [analyzing, setAnalyzing] = useState(false);
  const [progressStep, setProgressStep] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rejectedQuality, setRejectedQuality] = useState<VisionQualityResult | null>(null);
  const [activeReport, setActiveReport] = useState<VisionScanReport | null>(null);

  // History
  const [history, setHistory] = useState<VisionScanReport[]>([]);
  const [historyFilter, setHistoryFilter] = useState<string>('');
  const [historyLoading, setHistoryLoading] = useState(true);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async (mode: 'environment' | 'user' = facingMode) => {
    setCameraMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMsg(t.vision.cameraUnsupported);
      return;
    }
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch (err: any) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setCameraMsg(t.vision.cameraDenied);
      } else {
        setCameraMsg(t.vision.cameraError);
      }
    }
  }, [facingMode, stopCamera, t.vision.cameraDenied, t.vision.cameraError, t.vision.cameraUnsupported]);

  useEffect(() => {
    apiFetch<Region[]>('/public/regions').then(setRegions).catch(() => setRegions([]));
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Clean up object URLs on unmount/change
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const q = historyFilter ? `?source_type=${encodeURIComponent(historyFilter)}` : '';
      const res = await apiFetch<{ total: number; items: VisionScanReport[] }>(`/vision/history${q}`);
      setHistory(res.items || []);
    } catch {
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, [historyFilter]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera-sample-${Date.now()}.jpg`, { type: 'image/jpeg' });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(blob));
        setCaptureMode('camera');
        setRejectedQuality(null);
        setErrorMsg(null);
        stopCamera();
      },
      'image/jpeg',
      0.92,
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setCaptureMode('upload');
    setRejectedQuality(null);
    setErrorMsg(null);
  };

  const handleRetake = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setRejectedQuality(null);
    setErrorMsg(null);
    if (tab === 'camera') {
      startCamera(facingMode);
    }
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;
    setAnalyzing(true);
    setErrorMsg(null);
    setRejectedQuality(null);
    setProgressStep(1);

    const timer1 = setTimeout(() => setProgressStep(2), 250);
    const timer2 = setTimeout(() => setProgressStep(3), 550);

    try {
      const fd = new FormData();
      fd.append('image', selectedFile);
      fd.append('source_type', sourceType);
      fd.append('capture_mode', captureMode);
      if (regionId) fd.append('region_id', regionId);
      if (sampleLabel.trim()) fd.append('sample_label', sampleLabel.trim());
      if (containerNotes.trim()) fd.append('container_notes', containerNotes.trim());

      const res = await fetch('/api/vision/analyze', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();

      if (res.status === 422 && json.quality) {
        setRejectedQuality(json.quality);
        setActiveReport(null);
        return;
      }
      if (!res.ok) {
        setErrorMsg(json.detail || `Analysis failed (${res.status})`);
        return;
      }

      setProgressStep(4);
      setActiveReport(json as VisionScanReport);
      await loadHistory();
    } catch (err: any) {
      setErrorMsg(err.message || 'Network error while analyzing image.');
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      setAnalyzing(false);
    }
  };

  const openHistoryReport = async (id: number) => {
    setErrorMsg(null);
    setRejectedQuality(null);
    try {
      const rep = await apiFetch<VisionScanReport>(`/vision/report/${id}`);
      setActiveReport(rep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const qualityBadgeStyle = (status?: string) => {
    if (status === 'pass') return 'bg-emerald-50 text-emerald-900 border-emerald-200';
    if (status === 'warning') return 'bg-amber-50 text-amber-900 border-amber-300';
    return 'bg-red-50 text-red-900 border-red-300';
  };

  const qualityLabel = (status?: string) => {
    if (status === 'pass') return t.vision.qualityPass;
    if (status === 'warning') return t.vision.qualityWarning;
    return t.vision.qualityRejected;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <SectionHeader
        title={t.vision.title}
        subtitle={t.vision.subtitle}
        action={
          activeReport ? (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs font-semibold text-jal-navy hover:bg-jal-ice"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.vision.printReport}</span>
            </button>
          ) : undefined
        }
      />

      {/* Scientific integrity & prototype honesty banners */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <InfoBanner tone="danger" title={t.vision.safetyBannerTitle}>
          <div className="flex items-start gap-2">
            <FlaskConical className="h-4 w-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
            <span>{t.vision.safetyBannerBody}</span>
          </div>
        </InfoBanner>
        <InfoBanner tone="warning" title={t.vision.prototypeBannerTitle}>
          <span>{t.vision.prototypeBannerBody}</span>
        </InfoBanner>
      </div>

      {/* Main Capture + Report Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Capture & Upload Controls */}
        <section className="lg:col-span-5 rounded-md border border-jal-border bg-jal-card p-5 shadow-card space-y-4 h-fit">
          {/* Mode Tabs */}
          <div role="tablist" className="grid grid-cols-2 gap-1.5 rounded-md border border-jal-border bg-jal-ice p-1">
            <button
              role="tab"
              type="button"
              aria-selected={tab === 'camera'}
              onClick={() => {
                setTab('camera');
                setCameraMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-semibold transition-colors ${
                tab === 'camera' ? 'bg-jal-deep text-white' : 'text-jal-navy hover:bg-jal-card'
              }`}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.vision.tabCapture}</span>
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={tab === 'upload'}
              onClick={() => {
                stopCamera();
                setTab('upload');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-semibold transition-colors ${
                tab === 'upload' ? 'bg-jal-deep text-white' : 'text-jal-navy hover:bg-jal-card'
              }`}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.vision.tabUpload}</span>
            </button>
          </div>

          {/* Source Selection */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-jal-navy">{t.vision.sourceLabel}</span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {([
                ['surface_water', t.vision.surfaceWater],
                ['groundwater', t.vision.groundwater],
              ] as Array<[SourceType, string]>).map(([val, lbl]) => (
                <label
                  key={val}
                  className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs cursor-pointer transition-colors ${
                    sourceType === val
                      ? 'border-jal-ocean bg-jal-secondary text-jal-deep font-semibold'
                      : 'border-jal-border bg-jal-card text-jal-navy hover:bg-jal-ice'
                  }`}
                >
                  <input
                    type="radio"
                    name="vision-source"
                    value={val}
                    checked={sourceType === val}
                    onChange={() => setSourceType(val)}
                    className="text-jal-deep focus:ring-jal-ocean"
                  />
                  <span className="leading-tight">{lbl}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Camera Live Preview or Captured/Uploaded Preview */}
          <div className="space-y-2.5">
            {previewUrl ? (
              <div className="relative overflow-hidden rounded-md border border-jal-border bg-slate-900">
                <img
                  src={previewUrl}
                  alt={sampleLabel || 'Selected water sample'}
                  className="aspect-[4/3] w-full object-contain bg-slate-950"
                />
                {analyzing && (
                  <div className="pointer-events-none absolute inset-0 overflow-hidden bg-jal-deep/20">
                    <div className="vision-scan-bar h-1 w-full bg-gradient-to-r from-transparent via-jal-aqua to-transparent shadow-[0_0_16px_rgba(49,183,206,0.9)]" />
                  </div>
                )}
                <div className="absolute top-2 right-2">
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex items-center gap-1 rounded-md bg-jal-card/95 px-2.5 py-1.5 text-xs font-semibold text-jal-deep shadow hover:bg-jal-card"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.vision.retakePhoto}</span>
                  </button>
                </div>
              </div>
            ) : tab === 'camera' ? (
              <div className="space-y-2.5">
                <div className="relative overflow-hidden rounded-md border border-jal-border bg-jal-deep aspect-[4/3] flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                  />
                  {cameraActive ? (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
                      <div className="h-[68%] w-[58%] rounded-xl border-2 border-dashed border-jal-aqua/90 shadow-[0_0_0_9999px_rgba(18,59,99,0.28)]" />
                      <span className="mt-2 rounded bg-jal-deep/85 px-2.5 py-1 text-[11px] font-medium text-white">
                        {t.vision.frameOverlayHint}
                      </span>
                    </div>
                  ) : (
                    <div className="text-center text-sky-100 px-6 space-y-2">
                      <CameraOff className="h-9 w-9 mx-auto text-jal-aqua/80" aria-hidden="true" />
                      <p className="text-xs leading-relaxed">{cameraMsg || t.vision.frameOverlayHint}</p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={() => startCamera(facingMode)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-jal-ocean px-3.5 py-2 text-xs font-semibold text-white hover:bg-jal-deep"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>{t.vision.startCamera}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={captureFrame}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-jal-deep px-3.5 py-2 text-xs font-semibold text-white hover:bg-jal-ocean"
                      >
                        <ScanEye className="h-4 w-4" aria-hidden="true" />
                        <span>{t.vision.capturePhoto}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = facingMode === 'environment' ? 'user' : 'environment';
                          setFacingMode(next);
                          startCamera(next);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs font-medium text-jal-navy hover:bg-jal-ice"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.vision.switchCamera}</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="inline-flex items-center gap-1 rounded-md border border-jal-border bg-jal-card px-3 py-2 text-xs font-medium text-jal-navy hover:bg-jal-ice"
                      >
                        <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.vision.stopCamera}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label htmlFor="vision-file-input" className="block text-xs font-semibold text-jal-navy">
                  {t.vision.uploadLabel}
                </label>
                <div className="flex flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed border-jal-border bg-jal-ice/60 p-6 text-center">
                  <Upload className="h-7 w-7 text-jal-ocean" aria-hidden="true" />
                  <input
                    id="vision-file-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="max-w-full text-xs text-jal-navy file:mr-3 file:rounded file:border-0 file:bg-jal-deep file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-jal-ocean"
                  />
                  <p className="text-[11px] text-jal-slate">{t.vision.uploadHint}</p>
                </div>
              </div>
            )}
          </div>

          {/* Optional metadata */}
          <div className="grid grid-cols-1 gap-3 border-t border-jal-border pt-3 text-xs">
            <div>
              <label htmlFor="vis-region" className="block font-medium text-jal-navy mb-1">
                {t.common.region} ({t.common.optional})
              </label>
              <select
                id="vis-region"
                value={regionId}
                onChange={(e) => setRegionId(e.target.value)}
                className="w-full rounded-md border border-jal-border bg-jal-card px-3 py-2"
              >
                <option value="">{t.common.filterAll}</option>
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>{pickText(r.name_en, r.name_ta)}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="vis-label" className="block font-medium text-jal-navy mb-1">
                {t.vision.sampleLabel} ({t.common.optional})
              </label>
              <input
                id="vis-label"
                type="text"
                value={sampleLabel}
                onChange={(e) => setSampleLabel(e.target.value)}
                placeholder={t.vision.samplePlaceholder}
                className="w-full rounded-md border border-jal-border px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="vis-notes" className="block font-medium text-jal-navy mb-1">
                {t.vision.containerNotesLabel} ({t.common.optional})
              </label>
              <input
                id="vis-notes"
                type="text"
                value={containerNotes}
                onChange={(e) => setContainerNotes(e.target.value)}
                placeholder={t.vision.containerNotesPlaceholder}
                className="w-full rounded-md border border-jal-border px-3 py-2"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={!selectedFile || analyzing}
            onClick={handleAnalyze}
            className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-jal-deep px-4 py-2.5 text-sm font-semibold text-white hover:bg-jal-ocean disabled:opacity-50"
          >
            <ScanEye className="h-4 w-4" aria-hidden="true" />
            <span>{analyzing ? t.vision.analyzingBtn : t.vision.analyzeBtn}</span>
          </button>

          {/* Progress steps */}
          {analyzing && (
            <div role="status" aria-live="polite" className="rounded-md border border-sky-200 bg-jal-secondary p-3 space-y-1.5 text-xs">
              <div className="font-semibold text-jal-deep">{t.vision.progressTitle}</div>
              {[t.vision.stepValidate, t.vision.stepExtract, t.vision.stepClassify, t.vision.stepReport].map((lbl, idx) => (
                <div key={lbl} className={`flex items-center gap-2 ${progressStep > idx ? 'text-jal-deep font-medium' : 'text-jal-slate'}`}>
                  <CheckCircle2 className={`h-3.5 w-3.5 ${progressStep > idx ? 'text-jal-ocean' : 'text-slate-300'}`} aria-hidden="true" />
                  <span>{lbl}</span>
                </div>
              ))}
            </div>
          )}

          {/* Capture Guidance */}
          <div className="rounded-md border border-jal-border bg-jal-ice/80 p-3.5 space-y-2">
            <h2 className="text-xs font-bold text-jal-deep">{t.vision.cameraGuideTitle}</h2>
            <ol className="list-decimal pl-4 space-y-1 text-[11px] text-jal-slate leading-relaxed">
              {t.vision.cameraGuideSteps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
        </section>

        {/* Right: Quality Rejection or Screening Report */}
        <section className="lg:col-span-7 space-y-5 min-w-0">
          {errorMsg && <InfoBanner tone="danger">{errorMsg}</InfoBanner>}

          {/* Quality Rejected Card */}
          {rejectedQuality && (
            <div className="rounded-md border border-red-300 bg-red-50 p-5 space-y-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-bold text-red-950">{t.vision.qualityRejectedTitle}</h2>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 text-[11px]">
                    <div className="rounded bg-jal-card border border-red-200 p-2">
                      <div className="text-jal-slate">{t.vision.blurScoreLabel}</div>
                      <div className="font-mono font-bold text-red-900">{rejectedQuality.metrics.blur_laplacian_var ?? '—'}</div>
                    </div>
                    <div className="rounded bg-jal-card border border-red-200 p-2">
                      <div className="text-jal-slate">{t.vision.luminanceLabel}</div>
                      <div className="font-mono font-bold text-red-900">{rejectedQuality.metrics.mean_luminance_0_255 ?? '—'}</div>
                    </div>
                    <div className="rounded bg-jal-card border border-red-200 p-2">
                      <div className="text-jal-slate">{t.vision.shadowClipLabel}</div>
                      <div className="font-mono font-bold text-red-900">{rejectedQuality.metrics.clipped_shadow_pct ?? '—'}%</div>
                    </div>
                    <div className="rounded bg-jal-card border border-red-200 p-2">
                      <div className="text-jal-slate">{t.vision.highlightClipLabel}</div>
                      <div className="font-mono font-bold text-red-900">{rejectedQuality.metrics.clipped_highlight_pct ?? '—'}%</div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                {rejectedQuality.issues.map((iss) => (
                  <div key={iss.code} className="rounded-md border border-red-200 bg-jal-card p-3 text-xs space-y-1">
                    <div className="font-semibold text-red-950">{pickText(iss.message_en, iss.message_ta)}</div>
                    <div className="text-jal-slate">{pickText(iss.guidance_en, iss.guidance_ta)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Full Screening Report */}
          {activeReport ? (
            <div className="rounded-md border border-jal-border bg-jal-card shadow-card overflow-hidden">
              <div className="border-b border-jal-border bg-jal-ice/80 px-5 py-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-jal-slate">{t.vision.reportTitle}</div>
                  <div className="font-mono text-lg font-bold text-jal-deep">{activeReport.scan_code}</div>
                  <div className="text-xs text-jal-slate">
                    {activeReport.source_type === 'groundwater' ? t.vision.groundwater : t.vision.surfaceWater}
                    {' • '}
                    {activeReport.capture_mode === 'camera' ? t.vision.captureModeCamera : t.vision.captureModeUpload}
                    {' • '}
                    {formatDateTime(activeReport.created_at, lang)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${qualityBadgeStyle(activeReport.quality_status)}`}>
                    {qualityLabel(activeReport.quality_status)}
                  </span>
                  <ProvenanceBadge status={activeReport.provenance_status} />
                </div>
              </div>

              <div className="p-5 space-y-5">
                {/* Image + Classification Header */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <img
                      src={activeReport.image_url}
                      alt={activeReport.sample_label || activeReport.scan_code}
                      className="aspect-[4/3] w-full rounded-md border border-jal-border object-cover bg-jal-secondary"
                    />
                    {activeReport.sample_label && (
                      <div className="mt-1.5 text-xs font-medium text-jal-navy">{activeReport.sample_label}</div>
                    )}
                  </div>
                  <div className="sm:col-span-7 space-y-3">
                    <div>
                      <div className="text-[11px] font-semibold text-jal-slate uppercase tracking-wide">{t.vision.classificationTitle}</div>
                      <div className="mt-1">
                        <span className={`inline-flex rounded-md border px-3 py-1.5 text-sm font-bold ${CLASS_STYLES[activeReport.predicted_class || ''] || 'bg-jal-secondary text-slate-800 border-slate-300'}`}>
                          {t.vision.classes[activeReport.predicted_class || ''] || activeReport.predicted_class || '—'}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-md border border-amber-200 bg-amber-50/70 p-2.5 text-xs space-y-1">
                      <div className="font-semibold text-amber-950">{t.vision.modelStatusPrototype}</div>
                      <div className="text-[11px] text-amber-900">
                        {activeReport.classifier_name} ({activeReport.classifier_version}) • OpenCV {activeReport.opencv_version}
                      </div>
                      <div className="text-[11px] text-amber-900">
                        <strong>{t.vision.confidenceLabel}:</strong>{' '}
                        {activeReport.confidence_score !== null ? `${Math.round(activeReport.confidence_score * 100)}%` : t.vision.confidenceUntrained}
                      </div>
                    </div>

                    {/* Relative Optical Clarity callout */}
                    {activeReport.features?.clarity && (
                      <div className="rounded-md border border-jal-border bg-jal-ice p-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-jal-deep">{t.vision.clarityLabel}</div>
                          <div className="text-[11px] text-jal-slate">{t.vision.clarityNotNtu}</div>
                        </div>
                        <div className="font-mono text-2xl font-bold text-jal-ocean">
                          {formatNumber(activeReport.features.clarity.relative_clarity_index_0_100, lang, 1)}
                          <span className="text-xs font-normal text-jal-slate">/100</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Heuristic Relative Indicator Bars */}
                {activeReport.classification?.class_scores_heuristic && (
                  <div className="space-y-2 border-t border-jal-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-jal-deep">{t.vision.heuristicScoresTitle}</h3>
                      <span className="text-[11px] text-jal-slate">{t.vision.heuristicScoresNote}</span>
                    </div>
                    <div className="space-y-2">
                      {Object.entries(activeReport.classification.class_scores_heuristic).map(([cls, val]) => (
                        <div key={cls} className="space-y-0.5 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="text-jal-navy">{t.vision.classes[cls] || cls}</span>
                            <span className="font-mono font-semibold text-jal-deep">{formatNumber(val, lang, 1)}</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-jal-secondary">
                            <div
                              className="h-full rounded-full bg-jal-ocean transition-all"
                              style={{ width: `${Math.max(2, Math.min(100, val))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* OpenCV Extracted Colour / Texture / Particle Metrics */}
                {activeReport.features && (
                  <div className="space-y-3 border-t border-jal-border pt-4">
                    <h3 className="text-xs font-bold text-jal-deep">{t.vision.featuresTitle}</h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                      <div className="rounded border border-jal-border bg-jal-ice/60 p-3 space-y-1.5">
                        <div className="font-semibold text-jal-deep flex items-center justify-between">
                          <span>{t.vision.rgbLabel}</span>
                          <span
                            className="h-4 w-4 rounded border border-slate-300"
                            style={{ backgroundColor: activeReport.features.rgb.dominant_hex }}
                            title={activeReport.features.rgb.dominant_hex}
                          />
                        </div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          R: {activeReport.features.rgb.r_mean} • G: {activeReport.features.rgb.g_mean} • B: {activeReport.features.rgb.b_mean}
                        </div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          Hex: {activeReport.features.rgb.dominant_hex}
                        </div>
                      </div>

                      <div className="rounded border border-jal-border bg-jal-ice/60 p-3 space-y-1">
                        <div className="font-semibold text-jal-deep">{t.vision.hsvLabel}</div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          H: {activeReport.features.hsv.h_mean} • S: {activeReport.features.hsv.s_mean} • V: {activeReport.features.hsv.v_mean}
                        </div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          Green: {activeReport.features.hsv.green_pct}% • Brown: {activeReport.features.hsv.brown_pct}%
                        </div>
                      </div>

                      <div className="rounded border border-jal-border bg-jal-ice/60 p-3 space-y-1">
                        <div className="font-semibold text-jal-deep">{t.vision.labLabel}</div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          L*: {activeReport.features.lab.l_star_mean} • a*: {activeReport.features.lab.a_star_mean} • b*: {activeReport.features.lab.b_star_mean}
                        </div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          Chroma: {activeReport.features.lab.chroma_mean}
                        </div>
                      </div>

                      <div className="rounded border border-jal-border bg-jal-ice/60 p-3 space-y-1">
                        <div className="font-semibold text-jal-deep">{t.vision.brightnessContrastLabel}</div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          Lum: {activeReport.features.brightness_contrast.luminance_mean} / 255
                        </div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          RMS: {activeReport.features.brightness_contrast.rms_contrast} • Range: {activeReport.features.brightness_contrast.dynamic_range_p95_p5}
                        </div>
                      </div>

                      <div className="rounded border border-jal-border bg-jal-ice/60 p-3 space-y-1">
                        <div className="font-semibold text-jal-deep">{t.vision.textureLabel}</div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          Lap: {activeReport.features.texture.laplacian_var} • Sobel: {activeReport.features.texture.sobel_gradient_mean}
                        </div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          Edges: {activeReport.features.texture.edge_density_pct}% • H: {activeReport.features.texture.entropy_bits} bits
                        </div>
                      </div>

                      <div className="rounded border border-jal-border bg-jal-ice/60 p-3 space-y-1">
                        <div className="font-semibold text-jal-deep">{t.vision.particlesLabel}</div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          {t.vision.speckCountLabel}: {activeReport.features.particles.visible_speck_count}
                        </div>
                        <div className="font-mono text-[11px] text-jal-slate">
                          {activeReport.features.particles.specks_per_100k_px} / 100k px • Area: {activeReport.features.particles.particle_area_pct}%
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Observations, Concerns, Follow-up Testing */}
                {activeReport.classification && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 border-t border-jal-border pt-4 text-xs">
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-jal-deep">{t.vision.observationsTitle}</h3>
                      <ul className="list-disc pl-4 space-y-1 text-jal-navy">
                        {(lang === 'ta' ? activeReport.classification.observations_ta : activeReport.classification.observations_en).map((o, i) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-jal-deep">{t.vision.concernsTitle}</h3>
                      <ul className="list-disc pl-4 space-y-1 text-amber-950">
                        {(lang === 'ta' ? activeReport.classification.potential_concerns_ta : activeReport.classification.potential_concerns_en).map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="md:col-span-2 rounded-md border border-sky-200 bg-jal-secondary p-3.5 space-y-1.5">
                      <h3 className="font-bold text-jal-deep flex items-center gap-1.5">
                        <FlaskConical className="h-4 w-4 text-jal-ocean" aria-hidden="true" />
                        <span>{t.vision.recommendedTestsTitle}</span>
                      </h3>
                      <ul className="list-disc pl-5 space-y-1 text-jal-navy">
                        {(lang === 'ta' ? activeReport.classification.recommended_tests_ta : activeReport.classification.recommended_tests_en).map((rt, i) => (
                          <li key={i}>{rt}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {/* Optional Gemini Status */}
                {activeReport.optional_ai && (
                  <div className="rounded-md border border-jal-border bg-jal-ice/60 p-3 text-xs flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 max-w-xl">
                      <div className="font-semibold text-jal-deep">{t.vision.optionalGeminiTitle}: {activeReport.optional_ai.provider} ({activeReport.optional_ai.model_name})</div>
                      <div className="text-jal-slate">{pickText(activeReport.optional_ai.summary_en, activeReport.optional_ai.summary_ta)}</div>
                    </div>
                    <StatusBadge status={activeReport.optional_ai.execution_status} />
                  </div>
                )}

                <div className="border-t border-jal-border pt-3 text-[11px] text-jal-slate leading-relaxed">
                  {pickText(activeReport.limitations_en, activeReport.limitations_ta)}
                </div>
              </div>
            </div>
          ) : (
            !rejectedQuality && (
              <div className="rounded-md border border-dashed border-jal-border bg-jal-card p-10 text-center space-y-2">
                <ScanEye className="h-10 w-10 text-jal-ocean/70 mx-auto" aria-hidden="true" />
                <h2 className="text-base font-semibold text-jal-deep">{t.vision.reportTitle}</h2>
                <p className="text-xs text-jal-slate max-w-md mx-auto leading-relaxed">
                  {t.vision.subtitle}
                </p>
              </div>
            )
          )}
        </section>
      </div>

      {/* Scan History Table */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-base font-bold text-jal-deep">
            <History className="h-4 w-4 text-jal-ocean" aria-hidden="true" />
            <h2>{t.vision.historyTitle}</h2>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label={t.vision.sourceLabel}
              value={historyFilter}
              onChange={(e) => setHistoryFilter(e.target.value)}
              className="rounded-md border border-jal-border bg-jal-card px-3 py-1.5 text-xs"
            >
              <option value="">{t.vision.historyFilterAll}</option>
              <option value="surface_water">{t.vision.surfaceWater}</option>
              <option value="groundwater">{t.vision.groundwater}</option>
            </select>
            <button
              type="button"
              onClick={loadHistory}
              className="inline-flex items-center gap-1 rounded-md border border-jal-border bg-jal-card px-2.5 py-1.5 text-xs font-medium text-jal-navy hover:bg-jal-ice"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.common.refresh}</span>
            </button>
          </div>
        </div>

        {historyLoading ? (
          <LoadingState />
        ) : history.length === 0 ? (
          <EmptyState description={t.vision.historyEmpty} />
        ) : (
          <div className="overflow-x-auto rounded-md border border-jal-border bg-jal-card shadow-card">
            <table className="jal-table w-full text-left text-xs">
              <thead className="border-b border-jal-border">
                <tr>
                  <th scope="col" className="px-3 py-2.5">{t.vision.scanCodeLabel}</th>
                  <th scope="col" className="px-3 py-2.5">{t.vision.sourceLabel}</th>
                  <th scope="col" className="px-3 py-2.5">{t.vision.classificationTitle}</th>
                  <th scope="col" className="px-3 py-2.5">{t.vision.clarityLabel}</th>
                  <th scope="col" className="px-3 py-2.5">{t.common.statusLabel}</th>
                  <th scope="col" className="px-3 py-2.5">{t.common.observedOn}</th>
                  <th scope="col" className="px-3 py-2.5">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-jal-border">
                {history.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5 font-mono font-semibold text-jal-deep">
                      <div>{item.scan_code}</div>
                      {item.sample_label && <div className="font-sans font-normal text-[11px] text-jal-slate">{item.sample_label}</div>}
                    </td>
                    <td className="px-3 py-2.5">{item.source_type === 'groundwater' ? t.vision.groundwater : t.vision.surfaceWater}</td>
                    <td className="px-3 py-2.5">{t.vision.classes[item.predicted_class || ''] || item.predicted_class}</td>
                    <td className="px-3 py-2.5 font-mono">{item.relative_clarity_index !== null && item.relative_clarity_index !== undefined ? `${formatNumber(item.relative_clarity_index, lang, 1)}/100` : '—'}</td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${qualityBadgeStyle(item.quality_status)}`}>
                        {qualityLabel(item.quality_status)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-jal-slate">{formatDateTime(item.created_at, lang)}</td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => openHistoryReport(item.id)}
                        className="rounded border border-jal-ocean/40 bg-jal-secondary px-2.5 py-1 text-[11px] font-semibold text-jal-deep hover:bg-jal-sidebar"
                      >
                        {t.vision.viewReport}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
