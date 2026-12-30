import { useEffect, useRef, useState } from 'react';
import { Database } from 'lucide-react';
import type { BreachesResponse, BreachRecord, ThemeId } from '../types';
import { formatCompactPt, formatDatePt, formatNumberPt } from '../utils/format';
import heroShieldSantaImg from '../assets/images/vigia_icon_santa_1798551035345.jpg';

interface HeroShieldVisualProps {
  catalog: BreachesResponse | null;
  onSelectBreach: (breach: BreachRecord) => void;
  theme: ThemeId;
}

interface OrbitLight {
  rx: number;
  ry: number;
  rotDeg: number;
  oy: number;
  angleDeg: number;
  color: string;
  glow: string;
  phase: number;
}

const CX = 310;
const CY = 186;

const ORBITS = [
  { rx: 274, ry: 82, rotDeg: -8, oy: 6 },
  { rx: 256, ry: 74, rotDeg: 11, oy: 16 },
  { rx: 214, ry: 58, rotDeg: -2, oy: 24 },
];

// Place every ornament light mathematically RIGHT ON one of the elliptical orbits
function orbitPoint(rx: number, ry: number, rotDeg: number, oy: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  const rot = (rotDeg * Math.PI) / 180;
  const lx = Math.cos(rad) * rx;
  const ly = Math.sin(rad) * ry;
  return {
    x: CX + lx * Math.cos(rot) - ly * Math.sin(rot),
    y: CY + oy + lx * Math.sin(rot) + ly * Math.cos(rot),
  };
}

const LIGHTS: OrbitLight[] = [
  // Emerald, crimson, amber festive dots sitting cleanly on the orbits
  { ...ORBITS[0], angleDeg: 148, color: '#34d399', glow: 'rgba(52, 211, 153, 0.72)', phase: 0.3 },
  { ...ORBITS[1], angleDeg: 122, color: '#f87171', glow: 'rgba(248, 113, 113, 0.68)', phase: 1.7 },
  { ...ORBITS[2], angleDeg: 98, color: '#fbbf24', glow: 'rgba(251, 191, 36, 0.65)', phase: 3.1 },
  { ...ORBITS[1], angleDeg: 28, color: '#34d399', glow: 'rgba(52, 211, 153, 0.72)', phase: 2.2 },
  { ...ORBITS[0], angleDeg: -12, color: '#f87171', glow: 'rgba(248, 113, 113, 0.68)', phase: 4.3 },
  // Lavender anchor nodes connected to the 3 real metric callout lines
  { ...ORBITS[0], angleDeg: 214, color: '#e9d5ff', glow: 'rgba(167, 139, 250, 0.85)', phase: 0.9 },
  { ...ORBITS[1], angleDeg: -34, color: '#e9d5ff', glow: 'rgba(167, 139, 250, 0.85)', phase: 2.6 },
  { ...ORBITS[0], angleDeg: 64, color: '#e9d5ff', glow: 'rgba(167, 139, 250, 0.82)', phase: 3.9 },
];

const ANCHOR_LEFT = orbitPoint(ORBITS[0].rx, ORBITS[0].ry, ORBITS[0].rotDeg, ORBITS[0].oy, 214);
const ANCHOR_RIGHT = orbitPoint(ORBITS[1].rx, ORBITS[1].ry, ORBITS[1].rotDeg, ORBITS[1].oy, -34);
const ANCHOR_BOTTOM = orbitPoint(ORBITS[0].rx, ORBITS[0].ry, ORBITS[0].rotDeg, ORBITS[0].oy, 64);

const SNOWFLAKES = [
  { x: 186, y: 42, r: 4.5 },
  { x: 562, y: 58, r: 5 },
  { x: 576, y: 248, r: 5.5 },
  { x: 66, y: 242, r: 4.8 },
];

export function HeroShieldVisual({ catalog, onSelectBreach, theme }: HeroShieldVisualProps) {
  const backdropRef = useRef<HTMLCanvasElement | null>(null);
  const [alphaShieldUrl, setAlphaShieldUrl] = useState<string | null>(null);
  const isLight = theme === 'light';
  const latest = catalog?.breaches[0] ?? null;

  // Convert the pitch-black background of hero_shield_santa into TRUE alpha transparency once on mount
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 640;
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, size, size);
        const imageData = ctx.getImageData(0, 0, size, size);
        const d = imageData.data;

        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const peak = Math.max(r, g, b);

          if (peak <= 12) {
            d[i + 3] = 0;
          } else {
            // Smooth luminance-to-alpha un-premultiplication so glowing dots stay vivid and crisp
            const aNorm = Math.min(1, Math.max(0, (peak - 12) / 52));
            const smooth = aNorm * aNorm * (3 - 2 * aNorm);
            d[i + 3] = Math.round(smooth * 255);
            // Slight lift so soft edges never turn muddy
            const boost = Math.min(1.18, 1 / Math.max(0.55, Math.sqrt(smooth)));
            d[i] = Math.min(255, Math.round(r * boost));
            d[i + 1] = Math.min(255, Math.round(g * boost));
            d[i + 2] = Math.min(255, Math.round(b * boost));
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const dataUrl = off.toDataURL('image/png');
        if (!cancelled) setAlphaShieldUrl(dataUrl);
      } catch {
        if (!cancelled) setAlphaShieldUrl(heroShieldSantaImg);
      }
    };
    img.onerror = () => {
      if (!cancelled) setAlphaShieldUrl(heroShieldSantaImg);
    };
    img.src = heroShieldSantaImg;
    return () => {
      cancelled = true;
    };
  }, []);

  // Draw the crisp wide halftone purple aura, dotted orbital rings, twinkling lights, and curved leader lines
  useEffect(() => {
    const canvas = backdropRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 620;
    const H = 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const dotRgb = isLight ? '109, 40, 217' : '139, 92, 246';
    const orbitColor = isLight ? 'rgba(109, 40, 217, 0.28)' : 'rgba(206, 194, 255, 0.44)';
    const lineColor = isLight ? 'rgba(109, 40, 217, 0.35)' : 'rgba(226, 220, 255, 0.52)';
    const dotCapColor = isLight ? '#4f46e5' : '#f6f4ff';

    const drawSnowflake = (x: number, y: number, r: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = isLight ? 'rgba(99, 102, 241, 0.42)' : 'rgba(230, 226, 255, 0.55)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, r);
        ctx.moveTo(0, r * 0.55);
        ctx.lineTo(-r * 0.28, r * 0.78);
        ctx.moveTo(0, r * 0.55);
        ctx.lineTo(r * 0.28, r * 0.78);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawOrbit = (rx: number, ry: number, rotDeg: number, oy: number) => {
      ctx.save();
      ctx.translate(CX, CY + oy);
      ctx.rotate((rotDeg * Math.PI) / 180);
      const count = 175;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const px = Math.cos(a) * rx;
        const py = Math.sin(a) * ry;
        const depth = (Math.sin(a) + 1) * 0.5;
        ctx.fillStyle = orbitColor;
        ctx.globalAlpha = 0.22 + depth * 0.62;
        ctx.beginPath();
        ctx.arc(px, py, 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    };

    const render = (t: number) => {
      ctx.clearRect(0, 0, W, H);

      // 1. Subtle wide violet pixel halftone aura fading softly toward edges & strongest near bottom
      for (let y = 16; y < H - 8; y += 7) {
        for (let x = 14; x < W - 14; x += 7) {
          const dx = (x - CX) / 292;
          const dy = (y - (CY + 30)) / 168;
          const dist = Math.hypot(dx, dy);
          if (dist > 1.0) continue;
          const alpha = Math.pow(1 - dist, 1.55) * (isLight ? 0.12 : 0.36);
          if (alpha < 0.025) continue;
          const sz = 1.6 + (1 - dist) * 1.1;
          ctx.fillStyle = `rgba(${dotRgb}, ${alpha.toFixed(3)})`;
          ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
        }
      }

      // 2. Three wide delicate tilted dotted elliptical orbits
      for (const o of ORBITS) {
        drawOrbit(o.rx, o.ry, o.rotDeg, o.oy);
      }

      // 3. Curved leader lines connecting cleanly to the real metrics
      ctx.save();
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 1.1;

      // Top-left leader: from under "bases indexadas" down into ANCHOR_LEFT
      ctx.beginPath();
      ctx.moveTo(64, 14);
      ctx.quadraticCurveTo(54, 72, ANCHOR_LEFT.x, ANCHOR_LEFT.y);
      ctx.stroke();

      // Top-right leader: from under "registros expostos" down into ANCHOR_RIGHT
      ctx.beginPath();
      ctx.moveTo(520, 18);
      ctx.quadraticCurveTo(568, 56, ANCHOR_RIGHT.x, ANCHOR_RIGHT.y);
      ctx.stroke();

      // Bottom leader: from ANCHOR_BOTTOM curving smoothly toward the latest breach badge
      ctx.beginPath();
      ctx.moveTo(ANCHOR_BOTTOM.x, ANCHOR_BOTTOM.y);
      ctx.quadraticCurveTo(ANCHOR_BOTTOM.x + 8, 304, 368, 344);
      ctx.stroke();

      ctx.fillStyle = dotCapColor;
      for (const [ax, ay] of [
        [64, 14],
        [520, 18],
        [368, 344],
      ]) {
        ctx.beginPath();
        ctx.arc(ax, ay, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 4. Twinkling colored ornament lights locked mathematically onto the orbits
      for (const l of LIGHTS) {
        const pt = orbitPoint(l.rx, l.ry, l.rotDeg, l.oy, l.angleDeg);
        const pulse = 0.8 + 0.2 * Math.sin(t * 2.0 + l.phase);
        const grad = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, 18 * pulse);
        grad.addColorStop(0, l.glow);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 18 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = l.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Delicate snowflakes scattered sparingly
      for (const sf of SNOWFLAKES) {
        drawSnowflake(sf.x, sf.y, sf.r);
      }
    };

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      render(0);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      render((now - start) / 1000);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isLight]);

  return (
    <div className="w-full max-w-[580px] mx-auto flex flex-col">
      {/* Top flanking real live metrics — crisp spacing, never overlaps the Santa hat */}
      <div className="flex items-start justify-between gap-4 px-2 sm:px-3 mb-1">
        <div>
          <p
            className="text-2xl sm:text-3xl lg:text-[2.4rem] font-semibold tabular-nums tracking-[-0.03em] leading-none"
            style={{ color: 'var(--text-primary)' }}
          >
            {catalog ? formatNumberPt(catalog.stats.totalBreaches) : '—'}
          </p>
          <p className="text-xs sm:text-sm theme-muted mt-1">bases indexadas</p>
        </div>

        <div className="text-right">
          <p
            className="text-2xl sm:text-3xl lg:text-[2.4rem] font-semibold tabular-nums tracking-[-0.03em] leading-none"
            style={{ color: 'var(--text-primary)' }}
          >
            {catalog ? formatCompactPt(catalog.stats.totalExposedAccounts) : '—'}
          </p>
          <div className="flex items-center justify-end gap-2 mt-1 text-xs sm:text-sm">
            <span className="theme-muted">registros expostos</span>
            <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Ao vivo</span>
            </span>
          </div>
          {catalog && (
            <p
              className="text-[11px] sm:text-xs font-medium mt-0.5 tabular-nums"
              style={{ color: 'var(--accent-lavender)' }}
            >
              +{formatNumberPt(catalog.stats.breachesLast12Months)} / 12 meses
            </p>
          )}
        </div>
      </div>

      {/* Layered wide orbit canvas + studio-quality alpha-transparent Santa halftone shield */}
      <div className="relative w-full aspect-[620/360] select-none pointer-events-none flex items-center justify-center">
        <canvas ref={backdropRef} className="w-full h-full block" aria-hidden="true" />

        {/* Centerpiece shield extracted to true RGBA alpha — zero black rectangle anywhere */}
        <div
          className={`absolute inset-0 flex items-center justify-center ${
            isLight ? 'rounded-full' : ''
          }`}
        >
          {isLight && (
            <div
              className="w-[46%] aspect-square rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(24,18,50,0.92) 0%, rgba(45,30,90,0.72) 55%, transparent 78%)',
              }}
              aria-hidden="true"
            />
          )}
          <img
            src={alphaShieldUrl || heroShieldSantaImg}
            alt="Logo VigiaOSINT em pixels LED luminosos com lupa, circuitos e gorro de Natal"
            referrerPolicy="no-referrer"
            className={`absolute w-[48%] max-w-[285px] aspect-square object-contain transition-opacity duration-300 ${
              alphaShieldUrl ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              filter: isLight
                ? 'drop-shadow(0 12px 24px rgba(24, 18, 50, 0.25))'
                : 'drop-shadow(0 0 28px rgba(139, 92, 246, 0.28))',
            }}
          />
        </div>
      </div>

      {/* Bottom real latest-breach circular callout sitting cleanly beneath the shield tip */}
      {latest && (
        <button
          type="button"
          onClick={() => onSelectBreach(latest)}
          className="group self-center mt-1 inline-flex items-center gap-3 pr-2 py-1 rounded-full transition-opacity hover:opacity-100 opacity-95 text-left"
        >
          <span
            className="w-11 h-11 rounded-full border flex items-center justify-center shrink-0 transition-colors group-hover:border-[var(--border-strong)]"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-surface) 90%, transparent)',
              borderColor: 'var(--border-strong)',
              color: 'var(--accent-lavender)',
            }}
          >
            <Database className="w-5 h-5" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-xs sm:text-sm">
              <strong
                className="font-semibold tabular-nums"
                style={{ color: 'var(--text-primary)' }}
              >
                {formatNumberPt(latest.pwnCount)}
              </strong>{' '}
              <span className="theme-muted">registros expostos</span>
            </span>
            <span className="text-xs font-medium text-rose-400 mt-0.5 truncate max-w-[230px]">
              {latest.title} · {formatDatePt(latest.breachDate)}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
