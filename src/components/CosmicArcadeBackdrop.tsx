import { useEffect, useState } from 'react';

interface PixelSprite {
  x: string;
  y: string;
  kind: 'dot' | 'cross' | 'diamond' | 'flake';
  color: string;
  size: number;
  delay: string;
  depth: 1 | 2;
}

const PIXEL_SPRITES: PixelSprite[] = [
  { x: '6%', y: '14%', kind: 'cross', color: '#E9D5FF', size: 11, delay: '0s', depth: 1 },
  { x: '14%', y: '28%', kind: 'dot', color: '#99F6E4', size: 4, delay: '0.7s', depth: 2 },
  { x: '22%', y: '11%', kind: 'diamond', color: '#C4B5FD', size: 9, delay: '1.4s', depth: 1 },
  { x: '31%', y: '37%', kind: 'dot', color: '#FDE68A', size: 4, delay: '2.1s', depth: 2 },
  { x: '42%', y: '16%', kind: 'flake', color: '#DDD6FE', size: 11, delay: '0.4s', depth: 1 },
  { x: '52%', y: '9%', kind: 'dot', color: '#FFFFFF', size: 4, delay: '1.8s', depth: 2 },
  { x: '63%', y: '21%', kind: 'cross', color: '#99F6E4', size: 10, delay: '1.1s', depth: 1 },
  { x: '74%', y: '13%', kind: 'dot', color: '#C4B5FD', size: 4, delay: '2.5s', depth: 2 },
  { x: '84%', y: '25%', kind: 'diamond', color: '#FDE68A', size: 9, delay: '0.9s', depth: 1 },
  { x: '93%', y: '17%', kind: 'flake', color: '#E9D5FF', size: 11, delay: '1.9s', depth: 1 },
  { x: '9%', y: '56%', kind: 'diamond', color: '#A78BFA', size: 9, delay: '1.3s', depth: 2 },
  { x: '20%', y: '66%', kind: 'dot', color: '#FFFFFF', size: 4, delay: '0.3s', depth: 1 },
  { x: '36%', y: '52%', kind: 'cross', color: '#C4B5FD', size: 10, delay: '2.4s', depth: 2 },
  { x: '68%', y: '54%', kind: 'flake', color: '#99F6E4', size: 11, delay: '1.6s', depth: 1 },
  { x: '80%', y: '62%', kind: 'dot', color: '#FDE68A', size: 4, delay: '0.6s', depth: 2 },
  { x: '91%', y: '57%', kind: 'cross', color: '#DDD6FE', size: 10, delay: '2.2s', depth: 1 },
  { x: '13%', y: '82%', kind: 'dot', color: '#99F6E4', size: 4, delay: '1.0s', depth: 2 },
  { x: '48%', y: '78%', kind: 'diamond', color: '#C4B5FD', size: 9, delay: '0.2s', depth: 1 },
  { x: '86%', y: '83%', kind: 'dot', color: '#FFFFFF', size: 4, delay: '1.7s', depth: 2 },
];

function PixelStarGlyph({ kind, color, size }: { kind: PixelSprite['kind']; color: string; size: number }) {
  if (kind === 'dot') {
    return (
      <svg width={size} height={size} viewBox="0 0 4 4" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="1" y="1" width="2" height="2" fill={color} />
      </svg>
    );
  }
  if (kind === 'cross') {
    return (
      <svg width={size} height={size} viewBox="0 0 5 5" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="0" width="1" height="5" fill={color} />
        <rect x="0" y="2" width="5" height="1" fill={color} />
        <rect x="2" y="2" width="1" height="1" fill="#FFFFFF" />
      </svg>
    );
  }
  if (kind === 'diamond') {
    return (
      <svg width={size} height={size} viewBox="0 0 5 5" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="0" width="1" height="1" fill={color} />
        <rect x="1" y="1" width="3" height="1" fill={color} />
        <rect x="0" y="2" width="5" height="1" fill={color} />
        <rect x="1" y="3" width="3" height="1" fill={color} />
        <rect x="2" y="4" width="1" height="1" fill={color} />
        <rect x="2" y="2" width="1" height="1" fill="#FFFFFF" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="3" y="0" width="1" height="7" fill={color} />
      <rect x="0" y="3" width="7" height="1" fill={color} />
      <rect x="1" y="1" width="1" height="1" fill={color} />
      <rect x="5" y="1" width="1" height="1" fill={color} />
      <rect x="1" y="5" width="1" height="1" fill={color} />
      <rect x="5" y="5" width="1" height="1" fill={color} />
      <rect x="3" y="3" width="1" height="1" fill="#FFFFFF" />
    </svg>
  );
}

export function CosmicArcadeBackdrop() {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;

    let rafId = 0;
    const onMove = (e: MouseEvent) => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        setTilt({ x: nx, y: ny });
        rafId = 0;
      });
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#05040b]"
      aria-hidden="true"
    >
      {/* 1. User's cosmic horizon wallpaper with 3D perspective & cropped/faded bottom edge */}
      <div
        className="absolute inset-0 transition-transform duration-300 ease-out will-change-transform"
        style={{
          transform: `perspective(1100px) rotateX(${(-tilt.y * 1.8).toFixed(2)}deg) rotateY(${(tilt.x * 2.2).toFixed(2)}deg) translate3d(${(-tilt.x * 12).toFixed(1)}px, ${(-tilt.y * 9).toFixed(1)}px, 0) scale(1.08)`,
        }}
      >
        <img
          src="/assets/aistudio/image_da7aaf8c.png"
          alt=""
          className="w-full h-[118%] -mt-[2%] object-cover object-[center_44%] opacity-95 wallpaper-horizon-crop select-none"
        />
      </div>

      {/* 2. Volumetric violet/cyan 3D nebula depth glow */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 78% 48% at 50% 60%, rgba(124, 58, 237, 0.28) 0%, rgba(109, 40, 217, 0.12) 44%, transparent 74%), radial-gradient(ellipse 46% 36% at 82% 24%, rgba(56, 189, 248, 0.12) 0%, transparent 70%)',
        }}
      />

      {/* 3. 3D Perspective Arcade Floor Grid with mouse-reactive depth tilt */}
      <div
        className="arcade-3d-floor-wrap transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${(-tilt.x * 14).toFixed(1)}px, 0, 0)`,
        }}
      >
        <div className="arcade-3d-floor-grid" />
      </div>

      {/* 4. Retro 8-bit pixel stars, crosses & snowflakes across 2 parallax planes */}
      <div
        className="absolute inset-0 transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${(-tilt.x * 18).toFixed(1)}px, ${(-tilt.y * 14).toFixed(1)}px, 0)`,
        }}
      >
        {PIXEL_SPRITES.filter((s) => s.depth === 1).map((s, idx) => (
          <div
            key={`d1-${idx}`}
            className="absolute arcade-pixel-twinkle"
            style={{ left: s.x, top: s.y, animationDelay: s.delay }}
          >
            <PixelStarGlyph kind={s.kind} color={s.color} size={s.size} />
          </div>
        ))}
      </div>

      <div
        className="absolute inset-0 transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${(-tilt.x * 8).toFixed(1)}px, ${(-tilt.y * 6).toFixed(1)}px, 0)`,
        }}
      >
        {PIXEL_SPRITES.filter((s) => s.depth === 2).map((s, idx) => (
          <div
            key={`d2-${idx}`}
            className="absolute arcade-pixel-twinkle opacity-85"
            style={{ left: s.x, top: s.y, animationDelay: s.delay }}
          >
            <PixelStarGlyph kind={s.kind} color={s.color} size={s.size} />
          </div>
        ))}
      </div>

      {/* 5. Subtle pixel-arcade CRT scanline + legibility vignette */}
      <div className="absolute inset-0 arcade-scanlines" />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(5,4,11,0.34) 0%, rgba(5,4,11,0.10) 42%, rgba(5,4,11,0.22) 72%, rgba(5,4,11,0.58) 100%)',
        }}
      />
    </div>
  );
}
