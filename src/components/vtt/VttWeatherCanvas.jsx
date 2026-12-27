import { useEffect, useRef } from 'react';

export const WEATHER_PRESETS = [
  { id: 'none',   label: 'Sin clima', icon: 'ph-sun',        color: '#c9a96e' },
  { id: 'dust',   label: 'Polvo',     icon: 'ph-sparkle',    color: '#fde68a' },
  { id: 'embers', label: 'Brasas',    icon: 'ph-flame',      color: '#fb923c' },
  { id: 'rain',   label: 'Lluvia',    icon: 'ph-cloud-rain', color: '#7dd3fc' },
  { id: 'snow',   label: 'Nieve',     icon: 'ph-snowflake',  color: '#e0f2fe' },
];

const EMBER_COLORS = ['#fb923c', '#fde047', '#f97316', '#fdba74'];

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function createParticles(weather, w, h) {
  if (weather === 'dust') {
    return Array.from({ length: 42 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: rand(0.9, 2.5),
      vx: rand(-8, 10),
      vy: rand(-6, 5),
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: rand(0.6, 1.5),
      baseAlpha: rand(0.14, 0.4),
    }));
  }
  if (weather === 'embers') {
    return Array.from({ length: 50 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: rand(1.1, 2.8),
      vx: rand(-14, 14),
      vy: rand(-46, -18),
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: rand(1.6, 3.2),
      alpha: rand(0.45, 0.95),
      color: EMBER_COLORS[Math.floor(Math.random() * EMBER_COLORS.length)],
    }));
  }
  if (weather === 'rain') {
    const drops = Array.from({ length: 110 }, () => ({
      kind: 'drop',
      x: Math.random() * (w + 160),
      y: Math.random() * h,
      len: rand(12, 24),
      speed: rand(460, 680),
      alpha: rand(0.22, 0.44),
    }));
    const splashes = Array.from({ length: 12 }, () => ({
      kind: 'splash',
      x: Math.random() * w,
      y: Math.random() * h,
      t: Math.random(),
      duration: rand(0.35, 0.65),
      maxR: rand(5, 11),
    }));
    return [...drops, ...splashes];
  }
  if (weather === 'snow') {
    return Array.from({ length: 70 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: rand(1.1, 3.2),
      vy: rand(22, 58),
      drift: rand(10, 28),
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: rand(0.8, 1.8),
      alpha: rand(0.3, 0.75),
    }));
  }
  return [];
}

/**
 * Lightweight 60fps ambient weather canvas overlay for the tactical map.
 * Respects prefers-reduced-motion and pauses when the tab is hidden.
 */
export default function VttWeatherCanvas({ weather = 'none', active = true }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!active || !weather || weather === 'none') return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const prefersReduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    let width = 1;
    let height = 1;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles = [];
    let rafId = 0;
    let lastTs = 0;
    let stopped = false;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = createParticles(weather, width, height);
    };

    const drawFrame = (dt) => {
      ctx.clearRect(0, 0, width, height);

      if (weather === 'dust') {
        for (const p of particles) {
          p.phase += p.phaseSpeed * dt;
          p.x += (p.vx + Math.sin(p.phase) * 6) * dt;
          p.y += (p.vy + Math.cos(p.phase * 0.8) * 4) * dt;
          if (p.x < -6) p.x = width + 6;
          else if (p.x > width + 6) p.x = -6;
          if (p.y < -6) p.y = height + 6;
          else if (p.y > height + 6) p.y = -6;

          const a = Math.max(0.12, Math.min(0.42, p.baseAlpha + Math.sin(p.phase * 1.3) * 0.1));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(245, 215, 145, ${a.toFixed(3)})`;
          ctx.fill();
        }
        return;
      }

      if (weather === 'embers') {
        for (const p of particles) {
          p.phase += p.phaseSpeed * dt;
          p.x += (p.vx + Math.sin(p.phase) * 18) * dt;
          p.y += p.vy * dt;
          if (p.y < -10) {
            p.y = height + rand(4, 24);
            p.x = Math.random() * width;
          }
          if (p.x < -12) p.x = width + 10;
          else if (p.x > width + 12) p.x = -10;

          const flicker = 0.72 + Math.sin(p.phase * 2.1) * 0.28;
          const a = Math.max(0.15, Math.min(1, p.alpha * flicker));
          ctx.save();
          ctx.globalAlpha = a;
          ctx.shadowBlur = 7;
          ctx.shadowColor = p.color;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        return;
      }

      if (weather === 'rain') {
        const slopeX = -0.26;
        ctx.lineCap = 'round';
        for (const p of particles) {
          if (p.kind === 'drop') {
            p.x += p.speed * slopeX * dt;
            p.y += p.speed * dt;
            if (p.y > height + 30 || p.x < -60) {
              p.y = -rand(10, 80);
              p.x = Math.random() * (width + 180);
            }
            ctx.strokeStyle = `rgba(186, 230, 253, ${p.alpha.toFixed(3)})`;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - p.len * 0.26, p.y + p.len);
            ctx.stroke();
          } else {
            p.t += dt / p.duration;
            if (p.t >= 1) {
              p.t = 0;
              p.x = Math.random() * width;
              p.y = Math.random() * height;
              p.maxR = rand(5, 11);
            }
            const r = p.maxR * p.t;
            const a = (1 - p.t) * 0.28;
            ctx.strokeStyle = `rgba(186, 230, 253, ${a.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, r, r * 0.45, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        return;
      }

      if (weather === 'snow') {
        for (const p of particles) {
          p.phase += p.phaseSpeed * dt;
          p.x += Math.sin(p.phase) * p.drift * dt;
          p.y += p.vy * dt;
          if (p.y > height + 8) {
            p.y = -rand(4, 18);
            p.x = Math.random() * width;
          }
          if (p.x < -8) p.x = width + 8;
          else if (p.x > width + 8) p.x = -8;

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(240, 249, 255, ${p.alpha.toFixed(3)})`;
          ctx.fill();
        }
      }
    };

    const tick = (ts) => {
      if (stopped || document.hidden) {
        rafId = 0;
        return;
      }
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      drawFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (stopped || prefersReduced || document.hidden || rafId) return;
      lastTs = 0;
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibility = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    resize();
    drawFrame(0);

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          resize();
          if (prefersReduced) drawFrame(0);
        })
      : null;
    ro?.observe(canvas);
    document.addEventListener('visibilitychange', onVisibility);
    startLoop();

    return () => {
      stopped = true;
      stopLoop();
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [weather, active]);

  if (!active || !weather || weather === 'none') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-[27]"
    />
  );
}
