import React, { useEffect, useRef } from 'react';
import { useI18n } from '../../i18n';
import { useMonsoon } from '../../context/MonsoonContext';
import { formatNumber } from '../../lib/format';
import { ProvenanceBadge } from '../ui';

interface AquiferCrossSectionProps {
  rainfallChangePct: number;
  rechargeBoostPct: number;
  extractionChangePct: number;
  baselineGwDepthM: number;
  simulatedGwDepthM: number;
}

/**
 * Interactive data-driven underground aquifer recharge cross-section.
 * Connects simulated rainfall, soil percolation, recharge shafts, borewell extraction,
 * and resulting water table depth visually. Always labeled SIMULATED.
 */
export const AquiferCrossSection: React.FC<AquiferCrossSectionProps> = ({
  rainfallChangePct,
  rechargeBoostPct,
  extractionChangePct,
  baselineGwDepthM,
  simulatedGwDepthM,
}) => {
  const { t, lang } = useI18n();
  const { reducedMotion } = useMonsoon();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = canvas.clientWidth || 720;
    const h = 280;
    const resize = () => {
      w = canvas.clientWidth || 720;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Normalized rain / percolation / extraction intensities from actual simulation sliders
    const rainDensity = Math.max(4, Math.min(60, Math.round(28 * (1 + rainfallChangePct / 100))));
    const percCount = Math.max(4, Math.min(48, Math.round(14 * (1 + rechargeBoostPct / 100) * Math.max(0.2, 1 + rainfallChangePct / 140))));
    const extractSpeed = Math.max(0.3, 1.3 * (1 + extractionChangePct / 100));

    // Map depth (2m..35m) to canvas y coordinate inside aquifer band
    const depthToY = (d: number) => 128 + Math.max(0, Math.min(1, (d - 2) / 28)) * 124;
    const waterTableY = depthToY(simulatedGwDepthM);
    const baselineY = depthToY(baselineGwDepthM);

    const rain = Array.from({ length: rainDensity }, () => ({
      x: Math.random() * w,
      y: Math.random() * 88,
      speed: 2.8 + Math.random() * 2.2,
    }));
    const perc = Array.from({ length: percCount }, () => ({
      x: 40 + Math.random() * (w - 180),
      y: 96 + Math.random() * Math.max(20, waterTableY - 96),
      speed: 0.45 + Math.random() * 0.55 + rechargeBoostPct * 0.008,
    }));
    const drawDots = Array.from({ length: 8 }, (_, i) => ({
      y: waterTableY - (i / 8) * (waterTableY - 76),
    }));

    let rafId = 0;
    let waveT = 0;

    const render = () => {
      rafId = requestAnimationFrame(render);
      if (!reducedMotion) waveT += 0.035;

      // Sky band (monsoon atmospheric backdrop)
      const sky = ctx.createLinearGradient(0, 0, 0, 92);
      sky.addColorStop(0, '#164A75');
      sky.addColorStop(1, '#2B6E99');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, 92);

      // Animated rainfall streaks entering ground
      ctx.strokeStyle = 'rgba(205, 238, 250, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const r of rain) {
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x + 3, r.y + 12);
        if (!reducedMotion) {
          r.y += r.speed;
          r.x += 0.65;
          if (r.y > 90) {
            r.y = -12;
            r.x = Math.random() * w;
          }
        }
      }
      ctx.stroke();

      // Surface grass / terrain strip
      ctx.fillStyle = '#3F6B4E';
      ctx.fillRect(0, 88, w, 10);

      // Layer 1: Topsoil
      ctx.fillStyle = '#6C543E';
      ctx.fillRect(0, 98, w, 28);

      // Layer 2: Alluvial Sand & Silt
      ctx.fillStyle = '#B89E7C';
      ctx.fillRect(0, 126, w, 58);

      // Layer 3: Weathered / Fractured Hard Rock Aquifer
      ctx.fillStyle = '#737D87';
      ctx.fillRect(0, 184, w, 96);

      // Simulated saturated aquifer zone below waterTableY
      const aqGrad = ctx.createLinearGradient(0, waterTableY, 0, h);
      aqGrad.addColorStop(0, 'rgba(49, 183, 206, 0.72)');
      aqGrad.addColorStop(1, 'rgba(18, 59, 99, 0.90)');
      ctx.fillStyle = aqGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 18) {
        const wy = waterTableY + Math.sin(x * 0.025 + waveT) * 2.2;
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Baseline reference dashed water table line
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, baselineY);
      ctx.lineTo(w, baselineY);
      ctx.stroke();
      ctx.restore();

      // Percolating recharge droplets moving downward into aquifer
      ctx.fillStyle = '#7CE5F5';
      for (const p of perc) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
        if (!reducedMotion) {
          p.y += p.speed;
          if (p.y > waterTableY + 4) {
            p.y = 96;
            p.x = 40 + Math.random() * (w - 180);
          }
        }
      }

      // Recharge trench / shaft graphic on left-center
      const rx = Math.max(70, w * 0.24);
      ctx.fillStyle = 'rgba(49, 183, 206, 0.45)';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.fillRect(rx - 10, 86, 20, Math.max(38, waterTableY - 86));
      ctx.strokeRect(rx - 10, 86, 20, Math.max(38, waterTableY - 86));

      // Borewell / extraction column on right
      const bx = Math.min(w - 75, w * 0.78);
      ctx.fillStyle = '#334155';
      ctx.fillRect(bx - 7, 62, 14, h - 78);
      ctx.fillStyle = '#164A75';
      ctx.fillRect(bx - 16, 56, 32, 10);

      // Upward extraction arrows / pulses
      ctx.fillStyle = '#FDBA74';
      for (const d of drawDots) {
        ctx.beginPath();
        ctx.arc(bx, d.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        if (!reducedMotion) {
          d.y -= extractSpeed;
          if (d.y < 70) d.y = Math.min(h - 24, waterTableY + 18);
        }
      }

      // Crisp clean Canvas labels
      ctx.font = '600 11px Inter, "Noto Sans Tamil", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(t.monsoon.aquiferTopsoil, 12, 116);
      ctx.fillText(t.monsoon.aquiferAlluvial, 12, 146);
      ctx.fillText(t.monsoon.aquiferRock, 12, 204);
      ctx.fillText(
        `${t.monsoon.aquiferWaterTable}: ${formatNumber(simulatedGwDepthM, lang, 2)} m bgl`,
        12,
        Math.min(h - 12, waterTableY + 18),
      );
      ctx.fillText(t.monsoon.aquiferRechargeShaft, Math.max(12, rx - 42), 80);
      ctx.fillText(t.monsoon.aquiferExtraction, Math.max(12, bx - 44), 48);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [rainfallChangePct, rechargeBoostPct, extractionChangePct, baselineGwDepthM, simulatedGwDepthM, reducedMotion, t, lang]);

  return (
    <div className="rounded-md border border-jal-border bg-jal-card p-4 shadow-card space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-jal-deep">{t.monsoon.aquiferTitle}</h3>
          <p className="text-[11px] text-jal-slate">{t.monsoon.aquiferSubtitle}</p>
        </div>
        <ProvenanceBadge status="simulated" />
      </div>
      <div className="overflow-hidden rounded-md border border-jal-border">
        <canvas
          ref={canvasRef}
          className="h-[280px] w-full block"
          role="img"
          aria-label={t.monsoon.aquiferTitle}
        />
      </div>
      <div className="flex flex-wrap gap-4 text-[11px] text-jal-slate">
        <span>{t.digitalTwin.baselineLabel}: <strong className="font-mono text-jal-navy">{formatNumber(baselineGwDepthM, lang, 2)} m</strong></span>
        <span>{t.digitalTwin.scenarioLabel}: <strong className="font-mono text-jal-ocean">{formatNumber(simulatedGwDepthM, lang, 2)} m</strong></span>
        <span>{t.monsoon.aquiferLegendDashed}</span>
      </div>
    </div>
  );
};
