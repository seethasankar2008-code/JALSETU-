import React, { useEffect, useRef } from 'react';
import { useMonsoon, type WeatherMode } from '../../context/MonsoonContext';

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  thickness: number;
  alpha: number;
  layer: 0 | 1 | 2; // 0: distant mist rain, 1: mid, 2: foreground heavy
}

interface GlassBead {
  x: number;
  y: number;
  r: number;
  vy: number;
  drift: number;
  sliding: boolean;
  waitTimer: number;
  alpha: number;
  trail: Array<{ x: number; y: number; r: number }>;
}

interface SplashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

interface MistPuff {
  x: number;
  y: number;
  rx: number;
  ry: number;
  vx: number;
  alpha: number;
}

const MODE_CONFIG: Record<
  WeatherMode,
  {
    dropFactor: number;
    windX: number;
    speedMult: number;
    glassDrops: number;
    mistAlpha: number;
    splashChance: number;
    cloudShadow: number;
  }
> = {
  clear: {
    dropFactor: 0,
    windX: 0.04,
    speedMult: 0.5,
    glassDrops: 0,
    mistAlpha: 0.035,
    splashChance: 0,
    cloudShadow: 0,
  },
  cloudy: {
    dropFactor: 0,
    windX: 0.08,
    speedMult: 0.65,
    glassDrops: 0,
    mistAlpha: 0.09,
    splashChance: 0,
    cloudShadow: 0.08,
  },
  light_rain: {
    dropFactor: 0.36,
    windX: 0.14,
    speedMult: 0.85,
    glassDrops: 12,
    mistAlpha: 0.06,
    splashChance: 0.25,
    cloudShadow: 0.04,
  },
  heavy_rain: {
    dropFactor: 0.85,
    windX: 0.24,
    speedMult: 1.25,
    glassDrops: 26,
    mistAlpha: 0.10,
    splashChance: 0.55,
    cloudShadow: 0.09,
  },
  monsoon: {
    dropFactor: 1.0,
    windX: 0.28,
    speedMult: 1.35,
    glassDrops: 32,
    mistAlpha: 0.13,
    splashChance: 0.72,
    cloudShadow: 0.11,
  },
};

/**
 * Performant single-canvas real-time Indian monsoon atmosphere overlay.
 * - Strictly pointer-events: none and aria-hidden="true" so UI, maps, and camera stay fully usable.
 * - Scales drop counts to viewport area and caps DPR at 2 for smooth mobile & laptop FPS.
 * - Pauses automatically when tab is hidden or user enables reduced motion / toggles rain off.
 */
export const MonsoonRainCanvas: React.FC = () => {
  const { enabled, mode, reducedMotion } = useMonsoon();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled || reducedMotion) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cfg = MODE_CONFIG[mode];
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Scale total raindrops gently to viewport size (cap for mobile smoothness)
    const isNarrow = width < 768;
    const baseDrops = isNarrow ? 90 : 185;
    const totalDrops = Math.round(baseDrops * cfg.dropFactor);

    const spawnDrop = (randomY = true): RainDrop => {
      const roll = Math.random();
      const layer: 0 | 1 | 2 = roll < 0.50 ? 0 : roll < 0.84 ? 1 : 2;
      const lenBase = layer === 0 ? 12 + Math.random() * 10 : layer === 1 ? 20 + Math.random() * 16 : 34 + Math.random() * 22;
      const speedBase = layer === 0 ? 4.5 + Math.random() * 2.5 : layer === 1 ? 8.5 + Math.random() * 4.0 : 14.5 + Math.random() * 5.0;
      return {
        x: Math.random() * (width + 260) - 130,
        y: randomY ? Math.random() * height : -lenBase - Math.random() * 140,
        len: lenBase,
        speed: speedBase * cfg.speedMult,
        thickness: layer === 0 ? 0.65 : layer === 1 ? 1.05 : 1.55,
        alpha: layer === 0 ? 0.14 + Math.random() * 0.08 : layer === 1 ? 0.24 + Math.random() * 0.12 : 0.34 + Math.random() * 0.16,
        layer,
      };
    };

    const drops: RainDrop[] = Array.from({ length: totalDrops }, () => spawnDrop(true));

    const spawnBead = (randomY = true): GlassBead => {
      // Cluster glass beads softly near viewport margins so central text stays razor sharp
      const edgeSide = Math.random() < 0.5 ? 0 : 1;
      const edgeSpan = Math.max(90, width * 0.18);
      const x = edgeSide === 0 ? Math.random() * edgeSpan : width - Math.random() * edgeSpan;
      return {
        x,
        y: randomY ? Math.random() * height : -12,
        r: 1.8 + Math.random() * 3.0,
        vy: 0.45 + Math.random() * 1.1,
        drift: (Math.random() - 0.5) * 0.35,
        sliding: Math.random() < 0.32,
        waitTimer: 60 + Math.random() * 280,
        alpha: 0.22 + Math.random() * 0.22,
        trail: [],
      };
    };

    const glassCount = isNarrow ? Math.round(cfg.glassDrops * 0.5) : cfg.glassDrops;
    const beads: GlassBead[] = Array.from({ length: glassCount }, () => spawnBead(true));

    const mist: MistPuff[] = Array.from({ length: 6 }, (_, i) => ({
      x: (i / 6) * width + Math.random() * 120,
      y: height * (0.12 + Math.random() * 0.72),
      rx: Math.max(220, width * (0.28 + Math.random() * 0.18)),
      ry: Math.max(90, height * (0.14 + Math.random() * 0.08)),
      vx: 0.18 + Math.random() * 0.26,
      alpha: cfg.mistAlpha * (0.65 + Math.random() * 0.5),
    }));

    const splashes: SplashParticle[] = [];
    let rafId = 0;
    let lastTime = performance.now();
    let hidden = document.hidden;

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden) lastTime = performance.now();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', resize);

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      if (hidden) return;
      const dt = Math.min(2.2, (now - lastTime) / 16.667);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      // 1. Subtle drifting monsoon mist / cloud shadows
      if (cfg.mistAlpha > 0) {
        for (const p of mist) {
          p.x += p.vx * dt;
          if (p.x - p.rx > width) p.x = -p.rx;
          const grad = ctx.createRadialGradient(p.x, p.y, p.ry * 0.1, p.x, p.y, p.rx);
          if (cfg.cloudShadow > 0) {
            grad.addColorStop(0, `rgba(18, 59, 99, ${cfg.cloudShadow * 0.45})`);
            grad.addColorStop(0.55, `rgba(49, 183, 206, ${p.alpha * 0.55})`);
          } else {
            grad.addColorStop(0, `rgba(210, 236, 248, ${p.alpha})`);
          }
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. Depth-parallax diagonal rain streaks
      if (drops.length > 0) {
        ctx.lineCap = 'round';
        for (let l = 0; l < 3; l++) {
          ctx.beginPath();
          let anyInLayer = false;
          for (const d of drops) {
            if (d.layer !== l) continue;
            anyInLayer = true;
            const dx = cfg.windX * d.len;
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x + dx, d.y + d.len);
          }
          if (anyInLayer) {
            ctx.lineWidth = l === 0 ? 0.7 : l === 1 ? 1.05 : 1.5;
            ctx.strokeStyle =
              l === 0
                ? 'rgba(148, 198, 224, 0.22)'
                : l === 1
                  ? 'rgba(176, 220, 240, 0.30)'
                  : 'rgba(218, 242, 252, 0.42)';
            ctx.stroke();
          }
        }

        // Advance drops & spawn horizon splashes
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          d.y += d.speed * dt;
          d.x += d.speed * cfg.windX * dt;

          if (d.y > height - 6) {
            if (d.layer >= 1 && Math.random() < cfg.splashChance && splashes.length < 70) {
              const burst = d.layer === 2 ? 3 : 2;
              for (let k = 0; k < burst; k++) {
                splashes.push({
                  x: d.x,
                  y: height - 2,
                  vx: (Math.random() - 0.5) * 3.0,
                  vy: -(1.2 + Math.random() * 2.4),
                  life: 0,
                  maxLife: 14 + Math.random() * 12,
                  size: 1.0 + Math.random() * 1.4,
                });
              }
            }
            drops[i] = spawnDrop(false);
          }
        }
      }

      // 3. Tiny splash micro-particles at bottom edge
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          splashes.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 0.22 * dt;
        const t = 1 - s.life / s.maxLife;
        ctx.fillStyle = `rgba(190, 232, 248, ${0.55 * t})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * t, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Glass-surface water droplets sliding softly down the margins
      for (let i = 0; i < beads.length; i++) {
        const b = beads[i];
        if (!b.sliding) {
          b.waitTimer -= dt;
          if (b.waitTimer <= 0) b.sliding = true;
        } else {
          if (Math.random() < 0.28) {
            b.trail.push({ x: b.x, y: b.y, r: b.r * 0.48 });
            if (b.trail.length > 14) b.trail.shift();
          }
          b.y += b.vy * dt;
          b.x += Math.sin(b.y * 0.04) * b.drift * dt;
          if (Math.random() < 0.008) b.sliding = false;
          if (b.y > height + 16) {
            beads[i] = spawnBead(false);
            continue;
          }
        }

        // Faint wet trail
        for (let ti = 0; ti < b.trail.length; ti++) {
          const tr = b.trail[ti];
          const fade = (ti + 1) / b.trail.length;
          ctx.fillStyle = `rgba(205, 234, 248, ${b.alpha * 0.35 * fade})`;
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, tr.r * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }

        // Translucent bead body + tiny specular highlight
        const grad = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, 0.2, b.x, b.y, b.r);
        grad.addColorStop(0, `rgba(255, 255, 255, ${b.alpha * 1.45})`);
        grad.addColorStop(0.55, `rgba(170, 220, 242, ${b.alpha * 0.65})`);
        grad.addColorStop(1, `rgba(18, 59, 99, ${b.alpha * 0.48})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.r * 0.88, b.r * 1.12, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
    };
  }, [enabled, mode, reducedMotion]);

  if (!enabled || reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30"
    />
  );
};
