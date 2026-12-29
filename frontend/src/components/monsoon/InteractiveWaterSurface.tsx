import React, { useEffect, useRef } from 'react';
import { useMonsoon } from '../../context/MonsoonContext';

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  speed: number;
  ringCount: number;
}

interface InteractiveWaterSurfaceProps {
  className?: string;
  hintText?: string;
}

/**
 * Interactive monsoon water surface:
 * - Subtle moving reflections & horizon caustics.
 * - Mouse movement spawns delicate traveling ripples.
 * - Click / tap creates expanding multi-ring concentric waves.
 * - Rain mode drives gentle ambient droplet splash rings.
 */
export const InteractiveWaterSurface: React.FC<InteractiveWaterSurfaceProps> = ({
  className = 'h-32 w-full',
  hintText,
}) => {
  const { enabled, mode, reducedMotion } = useMonsoon();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ripplesRef = useRef<Ripple[]>([]);
  const lastMoveRef = useRef<number>(0);

  const spawnRipple = (x: number, y: number, strong = false) => {
    ripplesRef.current.push({
      x,
      y,
      r: strong ? 3 : 2,
      maxR: strong ? 95 : 42,
      alpha: strong ? 0.65 : 0.34,
      speed: strong ? 1.55 : 0.85,
      ringCount: strong ? 3 : 1,
    });
    if (ripplesRef.current.length > 48) {
      ripplesRef.current.shift();
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = canvas.clientWidth || 800;
    let h = canvas.clientHeight || 128;
    const resize = () => {
      w = canvas.clientWidth || 800;
      h = canvas.clientHeight || 128;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let t = 0;
    const rainChanceMap = { clear: 0.0, cloudy: 0.01, light_rain: 0.07, heavy_rain: 0.19, monsoon: 0.28 };

    const draw = () => {
      rafId = requestAnimationFrame(draw);
      t += reducedMotion ? 0 : 0.025;

      // Deep ocean blue -> atmospheric cyan water gradient
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0E2E4E');
      bg.addColorStop(0.5, '#124670');
      bg.addColorStop(1, '#123B63');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle horizon reflection shimmer lines
      const bands = 7;
      for (let i = 0; i < bands; i++) {
        const y = ((i + 0.6) / bands) * h;
        const amp = 1.6 + (i / bands) * 2.2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 28) {
          const offset = Math.sin(x * 0.012 + t * (1 + i * 0.18) + i) * amp;
          ctx.lineTo(x, y + offset);
        }
        ctx.strokeStyle = `rgba(125, 211, 232, ${0.06 + (1 - i / bands) * 0.08})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Soft silver moonlight reflection patch
      const rx = w * 0.72 + Math.sin(t * 0.35) * 18;
      const refl = ctx.createRadialGradient(rx, h * 0.22, 6, rx, h * 0.35, w * 0.26);
      refl.addColorStop(0, 'rgba(205, 240, 250, 0.18)');
      refl.addColorStop(1, 'rgba(49, 183, 206, 0)');
      ctx.fillStyle = refl;
      ctx.fillRect(0, 0, w, h);

      // Ambient raindrop ripples synced to weather state
      if (enabled && !reducedMotion && Math.random() < rainChanceMap[mode]) {
        spawnRipple(Math.random() * w, 14 + Math.random() * (h - 24), false);
      }

      // Expanding elliptical perspective water ripples
      const arr = ripplesRef.current;
      for (let i = arr.length - 1; i >= 0; i--) {
        const rp = arr[i];
        rp.r += rp.speed;
        const progress = rp.r / rp.maxR;
        if (progress >= 1) {
          arr.splice(i, 1);
          continue;
        }
        const a = rp.alpha * (1 - progress);
        for (let ring = 0; ring < rp.ringCount; ring++) {
          const rr = rp.r - ring * 9;
          if (rr <= 1) continue;
          ctx.beginPath();
          ctx.ellipse(rp.x, rp.y, rr * 1.45, rr * 0.42, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(176, 234, 246, ${a * (1 - ring * 0.25)})`;
          ctx.lineWidth = ring === 0 ? 1.5 : 1.0;
          ctx.stroke();
        }
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [enabled, mode, reducedMotion]);

  return (
    <div className={`relative overflow-hidden select-none ${className}`}>
      <canvas
        ref={canvasRef}
        onMouseMove={(e) => {
          const now = performance.now();
          if (now - lastMoveRef.current < 85) return;
          lastMoveRef.current = now;
          const rect = e.currentTarget.getBoundingClientRect();
          spawnRipple(e.clientX - rect.left, e.clientY - rect.top, false);
        }}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          spawnRipple(e.clientX - rect.left, e.clientY - rect.top, true);
        }}
        role="img"
        aria-label={hintText || 'Interactive monsoon water surface'}
        className="h-full w-full block cursor-crosshair"
      />
      {hintText && (
        <span className="pointer-events-none absolute bottom-2 left-3 rounded bg-jal-deep/70 px-2 py-0.5 text-[11px] font-medium text-sky-100/90">
          {hintText}
        </span>
      )}
    </div>
  );
};
