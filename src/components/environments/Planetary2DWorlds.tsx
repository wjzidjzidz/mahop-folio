import { useEffect, useRef } from 'react';
import type { PlanetKind } from '../../utils/journeyLogic';

interface Planetary2DWorldsProps {
  activePlanet: PlanetKind;
  reducedMotion: boolean;
  parallaxRef: React.MutableRefObject<number>;
  interiorVisibleRef?: React.MutableRefObject<boolean>;
}

export interface Planetary2DSingleWorldProps {
  planet: PlanetKind;
  reducedMotion: boolean;
  parallaxRef: React.MutableRefObject<number>;
  activeRef: React.MutableRefObject<boolean>;
}

export const PLANET_2D_HALO_PALETTES: Record<
  PlanetKind,
  { glowInner: string; glowOuter: string; arcHex: string }
> = {
  mercury: {
    glowInner: 'rgba(229, 184, 139, 0.34)',
    glowOuter: 'rgba(144, 133, 132, 0.16)',
    arcHex: '#E5B88B',
  },
  uranus: {
    glowInner: 'rgba(174, 213, 210, 0.36)',
    glowOuter: 'rgba(19, 104, 150, 0.18)',
    arcHex: '#AED5D2',
  },
  pluto: {
    glowInner: 'rgba(182, 196, 210, 0.30)',
    glowOuter: 'rgba(69, 70, 68, 0.18)',
    arcHex: '#B6C4D2',
  },
  mars: {
    glowInner: 'rgba(232, 127, 62, 0.38)',
    glowOuter: 'rgba(107, 17, 17, 0.20)',
    arcHex: '#E87F3E',
  },
};

/**
 * Lightweight 2D Canvas atmospheric drift layer adapted uniquely per planet:
 * - Mercury: rising incandescent mineral embers & thermal motes
 * - Uranus: suspended translucent cyan ice prisms gliding horizontally
 * - Pluto: sparse, slow cryogenic frost grains conveying vast stillness
 * - Mars: sweeping diagonal iron-oxide dust current & warm ochre motes
 * Automatically suspends its rAF loop whenever activeRef.current === false and wakes
 * instantaneously on 'mahop:p2d-worlds-visibility'.
 */
function PlanetAtmosphereParticles({
  planet,
  reducedMotion,
  parallaxRef,
  interiorVisibleRef,
}: {
  planet: PlanetKind;
  reducedMotion: boolean;
  parallaxRef: React.MutableRefObject<number>;
  interiorVisibleRef?: React.MutableRefObject<boolean>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Pre-bake glow sprites once to eliminate per-frame createRadialGradient allocations
    const makeSprite = (stops: Array<[number, string]>) => {
      const sp = document.createElement('canvas');
      sp.width = 32;
      sp.height = 32;
      const sCtx = sp.getContext('2d');
      if (sCtx) {
        const g = sCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
        stops.forEach(([off, col]) => g.addColorStop(off, col));
        sCtx.fillStyle = g;
        sCtx.fillRect(0, 0, 32, 32);
      }
      return sp;
    };

    const sprites =
      planet === 'mercury'
        ? [
            makeSprite([
              [0, 'rgba(255, 198, 128, 0.95)'],
              [0.5, 'rgba(217, 138, 78, 0.45)'],
              [1, 'rgba(0,0,0,0)'],
            ]),
            makeSprite([
              [0, 'rgba(228, 214, 206, 0.8)'],
              [1, 'rgba(0,0,0,0)'],
            ]),
          ]
        : planet === 'mars'
          ? [
              makeSprite([
                [0, 'rgba(232, 127, 62, 0.9)'],
                [1, 'rgba(0,0,0,0)'],
              ]),
              makeSprite([
                [0, 'rgba(198, 141, 104, 0.8)'],
                [1, 'rgba(0,0,0,0)'],
              ]),
            ]
          : null;

    let rafId = 0;
    let docHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(parent.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(parent.clientHeight * dpr));
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const count = planet === 'pluto' ? 28 : 42;
    const particles = Array.from({ length: count }, (_, i) => ({
      xNorm: ((i * 67 + 19) % 97) / 97,
      yNorm: ((i * 43 + 11) % 89) / 89,
      size: 1.2 + (i % 4) * 0.95,
      speed: 0.22 + (i % 5) * 0.11,
      phase: i * 1.13,
      variant: i % 3,
    }));

    const start = performance.now();

    const draw = (now: number) => {
      rafId = 0;
      const isVisible = interiorVisibleRef ? interiorVisibleRef.current : true;
      if (!isVisible || docHidden) {
        return;
      }
      const elapsed = reducedMotion ? 0 : (now - start) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      const pScroll = reducedMotion ? 0 : parallaxRef.current;
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        let px = pt.xNorm * w;
        let py = pt.yNorm * h;

        if (planet === 'mercury') {
          px += Math.sin(elapsed * pt.speed * 1.5 + pt.phase) * 14;
          py = (pt.yNorm * h - elapsed * 24 * pt.speed - pScroll * 95 + h * 3) % h;
          const alpha = 0.22 + (Math.sin(elapsed * 2.1 + pt.phase) * 0.14 + 0.14);
          const r = pt.size * 3.4;
          if (sprites) {
            ctx.globalAlpha = Math.max(0.05, Math.min(1, alpha));
            ctx.drawImage(pt.variant === 0 ? sprites[0] : sprites[1], px - r, py - r, r * 2, r * 2);
          }
        } else if (planet === 'uranus') {
          px = (pt.xNorm * w + elapsed * 14 * pt.speed + pScroll * 55 + w * 2) % w;
          py += Math.sin(elapsed * pt.speed + pt.phase) * 10 - pScroll * 40;
          py = ((py % h) + h) % h;
          const alpha = 0.18 + Math.cos(elapsed * 1.2 + pt.phase) * 0.09;
          const s = pt.size * 2.6;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(pt.phase + elapsed * 0.18);
          ctx.fillStyle =
            pt.variant === 0
              ? `rgba(174, 213, 210, ${alpha})`
              : `rgba(149, 191, 188, ${alpha * 0.78})`;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.65, 0);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.65, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (planet === 'pluto') {
          px = (pt.xNorm * w + Math.sin(elapsed * 0.25 + pt.phase) * 6 + w) % w;
          py = (pt.yNorm * h + elapsed * 4 * pt.speed - pScroll * 38 + h * 2) % h;
          const alpha = 0.16 + Math.sin(elapsed * 0.6 + pt.phase) * 0.08;
          ctx.fillStyle =
            pt.variant === 0
              ? `rgba(182, 196, 210, ${alpha})`
              : `rgba(142, 146, 150, ${alpha * 0.85})`;
          ctx.beginPath();
          ctx.arc(px, py, pt.size * 1.35, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Mars: diagonal windborne ochre & terracotta dust stream
          px = (pt.xNorm * w + elapsed * 28 * pt.speed + pScroll * 80 + w * 2) % w;
          py = (pt.yNorm * h + elapsed * 7 * pt.speed - pScroll * 45 + h * 2) % h;
          const alpha = 0.2 + Math.sin(elapsed * 1.4 + pt.phase) * 0.1;
          const r = pt.size * 3.1;
          if (sprites) {
            ctx.globalAlpha = Math.max(0.05, Math.min(1, alpha));
            ctx.drawImage(pt.variant === 0 ? sprites[0] : sprites[1], px - r, py - r, r * 2, r * 2);
          }
        }
      }
      ctx.globalAlpha = 1;

      if (!reducedMotion && !docHidden && (interiorVisibleRef ? interiorVisibleRef.current : true)) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const syncVis = () => {
      docHidden = document.visibilityState === 'hidden';
      const isVisible = interiorVisibleRef ? interiorVisibleRef.current : true;
      if (reducedMotion) {
        if (isVisible) draw(performance.now());
      } else if (!docHidden && isVisible) {
        if (!rafId) rafId = window.requestAnimationFrame(draw);
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    document.addEventListener('visibilitychange', syncVis);
    window.addEventListener('mahop:p2d-worlds-visibility', syncVis);
    syncVis();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', syncVis);
      window.removeEventListener('mahop:p2d-worlds-visibility', syncVis);
    };
  }, [planet, reducedMotion, parallaxRef, interiorVisibleRef]);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
}

function Mercury2DWorld({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div data-testid="planet-2d-world-mercury" className="absolute inset-0 overflow-hidden bg-[#070505]">
      {/* Multi-stop scorched solar sky & graphite zenith */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #050404 0%, #170F0B 44%, #3D2012 72%, #110B09 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 72% 20%, rgba(255, 224, 178, 0.42) 0%, rgba(217, 138, 78, 0.24) 24%, rgba(144, 133, 132, 0.1) 46%, rgba(8, 6, 6, 0) 72%)',
        }}
      />

      {/* Luminous scorched solar disc & delicate coronal ring */}
      <div
        className="absolute top-[6%] right-[4%] w-[46vw] max-w-[290px] aspect-square flex items-center justify-center"
        style={{
          transform: 'translate3d(calc(var(--p2d-parallax, 0) * -28px), calc(var(--p2d-parallax, 0) * 18px), 0)',
        }}
      >
        <div
          className="w-full h-full rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(255,248,230,0.92) 0%, rgba(255,214,162,0.52) 18%, rgba(224,132,68,0.22) 42%, rgba(0,0,0,0) 74%)',
          }}
        />
        <div className="absolute inset-[34%] rounded-full bg-[#FFF7E6]/80 blur-[2px]" />
      </div>

      {/* Heat-shimmer mirage ribbons across mid-horizon */}
      <svg
        className={`absolute inset-x-0 top-[26%] w-full h-[34%] ${reducedMotion ? '' : 'animate-mercury-shimmer'}`}
        viewBox="0 0 800 320"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="p2d-mercury-heat-a" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#908584" stopOpacity="0" />
            <stop offset="32%" stopColor="#F2CCA4" stopOpacity="0.32" />
            <stop offset="68%" stopColor="#E08B4A" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#908584" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M-20,118 Q180,78 380,124 T820,108" fill="none" stroke="url(#p2d-mercury-heat-a)" strokeWidth="2" />
        <path d="M-20,192 Q210,162 430,204 T820,186" fill="none" stroke="url(#p2d-mercury-heat-a)" strokeWidth="1.4" strokeDasharray="24 12" />
      </svg>

      {/* Multi-plane basalt monoliths, crater rims & sunlit bronze ridges */}
      <svg
        className="absolute inset-0 w-full h-full opacity-95"
        viewBox="0 0 600 1000"
        preserveAspectRatio="xMidYMid slice"
        style={{
          transform: 'translate3d(0, calc(var(--p2d-parallax, 0) * -40px), 0)',
        }}
      >
        <defs>
          <linearGradient id="p2d-mercury-shard-lit" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#DFCFC4" stopOpacity="0.72" />
            <stop offset="50%" stopColor="#7C6E69" stopOpacity="0.64" />
            <stop offset="100%" stopColor="#1B1615" stopOpacity="0.96" />
          </linearGradient>
          <linearGradient id="p2d-mercury-shard-dark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#5C524F" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#0E0B0B" stopOpacity="0.98" />
          </linearGradient>
          <linearGradient id="p2d-mercury-ridge-far" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3B2B23" />
            <stop offset="100%" stopColor="#110C0B" />
          </linearGradient>
          <linearGradient id="p2d-mercury-ridge-near" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2A2322" />
            <stop offset="100%" stopColor="#070505" />
          </linearGradient>
        </defs>

        {/* Sculptural split-facet orbiting basalt shards */}
        <g opacity="0.82">
          <polygon points="74,218 118,160 124,238" fill="url(#p2d-mercury-shard-lit)" />
          <polygon points="74,218 124,238 82,272" fill="url(#p2d-mercury-shard-dark)" />
        </g>
        <g opacity="0.78">
          <polygon points="484,296 548,238 532,338" fill="url(#p2d-mercury-shard-lit)" />
          <polygon points="484,296 532,338 468,358" fill="url(#p2d-mercury-shard-dark)" />
        </g>
        <g opacity="0.62">
          <polygon points="88,528 142,478 130,572" fill="url(#p2d-mercury-shard-lit)" />
          <polygon points="88,528 130,572 72,566" fill="url(#p2d-mercury-shard-dark)" />
        </g>

        {/* Far hazy crater rim */}
        <path d="M0,656 L68,618 L142,642 L228,588 L314,634 L406,574 L498,626 L600,592 L600,1000 L0,1000 Z" fill="url(#p2d-mercury-ridge-far)" opacity="0.88" />
        <path d="M0,656 L68,618 L142,642 L228,588 L314,634 L406,574 L498,626 L600,592" fill="none" stroke="#E5B88B" strokeOpacity="0.42" strokeWidth="1.2" />

        {/* Mid jagged mineral ridge */}
        <path d="M0,722 L84,682 L176,718 L272,658 L368,708 L468,650 L548,688 L600,668 L600,1000 L0,1000 Z" fill="#1A1514" />
        <path d="M176,718 L272,658 L368,708 L468,650" fill="none" stroke="#D99B66" strokeOpacity="0.38" strokeWidth="1.3" />

        {/* Foreground obsidian volcanic plateau with crater depression */}
        <path d="M0,796 L108,738 L198,778 L294,718 L394,764 L498,704 L600,746 L600,1000 L0,1000 Z" fill="url(#p2d-mercury-ridge-near)" />
        <ellipse cx="292" cy="836" rx="112" ry="22" fill="#0E0A09" stroke="#C89E78" strokeOpacity="0.22" strokeWidth="1" />
        <path d="M294,718 L348,742 L394,764" fill="none" stroke="#F0C79C" strokeOpacity="0.34" strokeWidth="1.2" />
      </svg>
    </div>
  );
}

function Uranus2DWorld({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div data-testid="planet-2d-world-uranus" className="absolute inset-0 overflow-hidden bg-[#02080B]">
      {/* Deep frozen methane cyan gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #02080B 0%, #07202A 46%, #134654 74%, #041016 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 24% 22%, rgba(196, 240, 238, 0.34) 0%, rgba(28, 118, 158, 0.22) 38%, rgba(2, 8, 11, 0) 76%)',
        }}
      />

      {/* Oblique translucent multi-band rings & silk aurora ribbons (parallax wrapper isolated from idle drift) */}
      <div
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{
          transform: 'translate3d(0, calc(var(--p2d-parallax, 0) * -28px), 0)',
        }}
      >
      <svg
        className={`absolute inset-0 w-full h-full opacity-92 ${reducedMotion ? '' : 'animate-uranus-aurora'}`}
        viewBox="0 0 600 1000"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="p2d-uranus-ring" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#AED5D2" stopOpacity="0" />
            <stop offset="30%" stopColor="#E4FCFA" stopOpacity="0.62" />
            <stop offset="68%" stopColor="#89BEB9" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#136896" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="p2d-uranus-veil-a" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#D6FAF7" stopOpacity="0" />
            <stop offset="45%" stopColor="#9FE4E0" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#136896" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="p2d-crystal-lit" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E6FBFA" stopOpacity="0.44" />
            <stop offset="100%" stopColor="#3B8998" stopOpacity="0.16" />
          </linearGradient>
        </defs>

        {/* Sweeping aurora silk curtains */}
        <path d="M-40,180 C110,90 280,260 470,130 C540,86 610,130 660,110 L660,360 C500,420 290,260 -40,390 Z" fill="url(#p2d-uranus-veil-a)" />
        <path d="M-60,420 C160,330 340,490 660,350 L660,550 C410,640 180,490 -60,590 Z" fill="url(#p2d-uranus-veil-a)" opacity="0.62" />

        {/* Tilted layered ice arcs */}
        <g transform="rotate(-24 300 410)">
          <ellipse cx="300" cy="410" rx="450" ry="110" fill="none" stroke="url(#p2d-uranus-ring)" strokeWidth="2.8" />
          <ellipse cx="300" cy="410" rx="392" ry="86" fill="none" stroke="#DDF7F5" strokeOpacity="0.34" strokeWidth="1" strokeDasharray="14 10" />
          <ellipse cx="300" cy="410" rx="512" ry="138" fill="none" stroke="#95BFBC" strokeOpacity="0.24" strokeWidth="1.4" />
          <ellipse cx="300" cy="410" rx="342" ry="68" fill="none" stroke="#AED5D2" strokeOpacity="0.22" strokeWidth="0.9" />
        </g>

        {/* Suspended translucent faceted ice prisms */}
        <g>
          <polygon points="104,288 128,236 130,338" fill="url(#p2d-crystal-lit)" stroke="#E4FBF9" strokeOpacity="0.45" strokeWidth="0.9" />
          <polygon points="128,236 152,288 130,338" fill="#1D667A" fillOpacity="0.28" stroke="#AED5D2" strokeOpacity="0.32" strokeWidth="0.8" />
        </g>
        <g>
          <polygon points="464,218 494,158 494,268" fill="url(#p2d-crystal-lit)" stroke="#E4FBF9" strokeOpacity="0.42" strokeWidth="0.9" />
          <polygon points="494,158 522,218 494,268" fill="#16566E" fillOpacity="0.3" stroke="#95BFBC" strokeOpacity="0.3" strokeWidth="0.8" />
        </g>
      </svg>
      </div>

      {/* Glacial crystalline horizon dunes */}
      <svg
        className="absolute bottom-0 inset-x-0 w-full h-[36%] opacity-95"
        viewBox="0 0 600 360"
        preserveAspectRatio="none"
        style={{
          transform: 'translate3d(0, calc(var(--p2d-parallax, 0) * -20px), 0)',
        }}
      >
        <defs>
          <linearGradient id="p2d-ice-far" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1E5262" />
            <stop offset="100%" stopColor="#071922" />
          </linearGradient>
          <linearGradient id="p2d-ice-near" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0C2A36" />
            <stop offset="100%" stopColor="#02080B" />
          </linearGradient>
        </defs>
        <path d="M0,132 Q140,74 285,126 T600,98 L600,360 L0,360 Z" fill="url(#p2d-ice-far)" />
        <path d="M0,132 Q140,74 285,126 T600,98" fill="none" stroke="#CBECE9" strokeOpacity="0.46" strokeWidth="1.4" />
        <path d="M0,214 Q180,162 372,208 T600,184 L600,360 L0,360 Z" fill="url(#p2d-ice-near)" />
        <path d="M0,214 Q180,162 372,208 T600,184" fill="none" stroke="#9FE4E0" strokeOpacity="0.34" strokeWidth="1.1" />
        {/* Sharp glacial crystal spires along ridge */}
        <polygon points="92,226 112,158 134,226" fill="#2A6E7E" opacity="0.58" />
        <polygon points="446,204 468,136 488,204" fill="#327A8B" opacity="0.52" />
      </svg>
    </div>
  );
}

function Pluto2DWorld({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div data-testid="planet-2d-world-pluto" className="absolute inset-0 overflow-hidden bg-[#030407]">
      {/* Vast deep cryogenic void */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #020306 0%, #09101B 48%, #1C293D 74%, #05070B 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 68% 24%, rgba(182, 202, 226, 0.24) 0%, rgba(72, 82, 98, 0.14) 38%, rgba(3, 4, 7, 0) 76%)',
        }}
      />

      {/* Sculptural towering companion moon Charon (parallax wrapper isolated from idle drift) */}
      <div
        className="absolute top-[10%] right-[11%] w-24 h-24 sm:w-32 sm:h-32 pointer-events-none"
        style={{
          transform: 'translate3d(calc(var(--p2d-parallax, 0) * -22px), 0, 0)',
        }}
      >
        <div
          className={`relative w-full h-full ${
            reducedMotion ? '' : 'animate-planetary-drift-slow'
          }`}
        >
        <div
          className="absolute inset-[-22%] rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(182,206,235,0.28) 0%, rgba(0,0,0,0) 70%)',
          }}
        />
        <svg viewBox="0 0 120 120" className="relative w-full h-full">
          <defs>
            <radialGradient id="p2d-charon-world" cx="34%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#E0E8F2" />
              <stop offset="40%" stopColor="#94A0B0" />
              <stop offset="76%" stopColor="#3B424D" />
              <stop offset="100%" stopColor="#101318" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="60" r="52" fill="url(#p2d-charon-world)" stroke="#C6D6E8" strokeOpacity="0.45" strokeWidth="1" />
          <circle cx="46" cy="48" r="9" fill="#464E59" opacity="0.44" />
          <circle cx="72" cy="70" r="12" fill="#2A3038" opacity="0.48" />
          <circle cx="76" cy="42" r="5" fill="#CBD7E4" opacity="0.34" />
          <path d="M36,78 Q62,70 86,86" fill="none" stroke="#626D7C" strokeOpacity="0.4" strokeWidth="2" />
        </svg>
        </div>
      </div>

      {/* Tombaugh pale nitrogen-frost basin glow (radial gradient, zero CSS blur filter) */}
      <div
        className="absolute bottom-[20%] left-[8%] w-[78vw] max-w-[420px] h-36 rounded-full opacity-65"
        style={{
          background: 'radial-gradient(ellipse, rgba(186, 206, 228, 0.34) 0%, rgba(186, 206, 228, 0.1) 42%, rgba(0, 0, 0, 0) 74%)',
        }}
      />

      {/* Crisp celestial curvature, far peaks & layered slate frost plains */}
      <svg
        className="absolute inset-0 w-full h-full opacity-96"
        viewBox="0 0 600 1000"
        preserveAspectRatio="xMidYMid slice"
        style={{
          transform: 'translate3d(0, calc(var(--p2d-parallax, 0) * -32px), 0)',
        }}
      >
        <defs>
          <linearGradient id="p2d-pluto-far" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2A3444" />
            <stop offset="100%" stopColor="#0D1118" />
          </linearGradient>
          <linearGradient id="p2d-pluto-glacier" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3B4452" />
            <stop offset="55%" stopColor="#141922" />
            <stop offset="100%" stopColor="#05070A" />
          </linearGradient>
        </defs>

        {/* Minimal delicate orbital horizon arc */}
        <ellipse cx="300" cy="1050" rx="530" ry="446" fill="none" stroke="#C0CFE0" strokeOpacity="0.24" strokeWidth="1.2" />

        {/* Distant serrated nitrogen-ice range */}
        <path d="M0,646 L76,608 L152,638 L244,588 L334,634 L428,582 L516,628 L600,602 L600,1000 L0,1000 Z" fill="url(#p2d-pluto-far)" opacity="0.88" />
        <path d="M0,646 L76,608 L152,638 L244,588 L334,634 L428,582 L516,628 L600,602" fill="none" stroke="#C4D4E6" strokeOpacity="0.38" strokeWidth="1.1" />

        {/* Mid cryogenic valley ridge */}
        <path d="M0,718 L98,676 L194,712 L292,664 L394,704 L496,658 L600,694 L600,1000 L0,1000 Z" fill="#181F2A" />
        <path d="M98,676 L194,712 L292,664" fill="none" stroke="#D8E4F2" strokeOpacity="0.28" strokeWidth="1" />

        {/* Foreground dark slate glacier basin */}
        <path d="M0,786 L128,738 L248,772 L374,724 L488,764 L600,736 L600,1000 L0,1000 Z" fill="url(#p2d-pluto-glacier)" />
        <path d="M0,786 L128,738 L248,772 L374,724" fill="none" stroke="#E2ECF8" strokeOpacity="0.32" strokeWidth="1.2" />
      </svg>
    </div>
  );
}

function Mars2DWorld({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div data-testid="planet-2d-world-mars" className="absolute inset-0 overflow-hidden bg-[#080302]">
      {/* Warm ochre-to-terracotta atmospheric sky */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #090302 0%, #2B0D06 44%, #7A2F16 74%, #1A0704 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 76% 20%, rgba(255, 198, 138, 0.42) 0%, rgba(232, 127, 62, 0.28) 28%, rgba(154, 48, 22, 0.14) 50%, rgba(8, 3, 2, 0) 76%)',
        }}
      />

      {/* Directional warm atmospheric light shaft */}
      <div
        className="absolute -top-24 right-[-20%] w-[120%] h-[80%] opacity-42"
        style={{
          background:
            'linear-gradient(125deg, rgba(232,127,62,0) 18%, rgba(255,172,102,0.32) 48%, rgba(198,141,104,0.1) 70%, rgba(0,0,0,0) 90%)',
          transform: 'translate3d(calc(var(--p2d-parallax, 0) * -26px), 0, 0)',
        }}
      />

      {/* Sweeping moving iron-oxide dust currents */}
      <svg
        className={`absolute inset-x-0 top-[20%] w-full h-[46%] ${reducedMotion ? '' : 'animate-mars-dust'}`}
        viewBox="0 0 800 420"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="p2d-mars-dust-band" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E87F3E" stopOpacity="0" />
            <stop offset="42%" stopColor="#F59A56" stopOpacity="0.28" />
            <stop offset="76%" stopColor="#C68D68" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#6B1111" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M-60,120 C180,75 440,175 860,92 L860,192 C480,254 220,162 -60,210 Z" fill="url(#p2d-mars-dust-band)" />
        <path d="M-40,290 C220,248 480,334 840,268 L840,342 C520,388 210,318 -40,356 Z" fill="url(#p2d-mars-dust-band)" opacity="0.76" />
      </svg>

      {/* Stratified sandstone canyon mesas, wind dunes & glowing magma fissures */}
      <svg
        className="absolute inset-0 w-full h-full opacity-96"
        viewBox="0 0 600 1000"
        preserveAspectRatio="xMidYMid slice"
        style={{
          transform: 'translate3d(0, calc(var(--p2d-parallax, 0) * -40px), 0)',
        }}
      >
        <defs>
          <linearGradient id="p2d-mars-mesa-far" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#7C2E18" />
            <stop offset="55%" stopColor="#3B1209" />
            <stop offset="100%" stopColor="#160604" />
          </linearGradient>
          <linearGradient id="p2d-mars-mesa-near" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3B140B" />
            <stop offset="100%" stopColor="#080302" />
          </linearGradient>
        </defs>

        {/* Stratified far canyon mesas */}
        <path d="M0,656 L72,656 L104,592 L198,592 L232,650 L348,650 L382,580 L488,580 L524,640 L600,636 L600,1000 L0,1000 Z" fill="url(#p2d-mars-mesa-far)" />
        {/* Geological strata striations */}
        <path d="M92,616 L210,616 M84,634 L218,634 M368,608 L502,608 M360,626 L512,626" stroke="#C68D68" strokeOpacity="0.28" strokeWidth="1.2" />
        {/* Sunlit amber mesa caps */}
        <path d="M104,592 L198,592 M382,580 L488,580" stroke="#FFB276" strokeOpacity="0.62" strokeWidth="1.8" />

        {/* Foreground sweeping wind-sculpted terracotta dunes */}
        <path d="M0,742 Q158,684 316,742 T600,710 L600,1000 L0,1000 Z" fill="url(#p2d-mars-mesa-near)" />
        <path d="M0,742 Q158,684 316,742 T600,710" fill="none" stroke="#E5A276" strokeOpacity="0.44" strokeWidth="1.4" />
        <path d="M0,806 Q210,758 424,804 T600,782 L600,1000 L0,1000 Z" fill="#160604" />

        {/* Branching glowing volcanic magma fissure (dual-layer glow, zero SVG blur filter overhead) */}
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M116,858 L184,838 L244,872 L322,850 L398,886 L464,870" stroke="#FF5A1F" strokeOpacity="0.2" strokeWidth="10" />
          <path d="M116,858 L184,838 L244,872 L322,850 L398,886 L464,870" stroke="#FF7A32" strokeOpacity="0.38" strokeWidth="4.8" />
          <path d="M116,858 L184,838 L244,872 L322,850 L398,886 L464,870" stroke="#FFC48C" strokeOpacity="0.88" strokeWidth="1.6" />
          <path d="M244,872 L272,906 L316,920" stroke="#FF6B28" strokeOpacity="0.26" strokeWidth="5.2" />
          <path d="M244,872 L272,906 L316,920" stroke="#FFB26E" strokeOpacity="0.72" strokeWidth="1.3" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Persistent single-planet 2D world layer used inside the cross-dissolve stack so
 * planets remain mounted without unmounting/remounting flashes during scroll transitions.
 */
export function Planetary2DSingleWorld({
  planet,
  reducedMotion,
  parallaxRef,
  activeRef,
}: Planetary2DSingleWorldProps) {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {planet === 'mercury' && <Mercury2DWorld reducedMotion={reducedMotion} />}
      {planet === 'uranus' && <Uranus2DWorld reducedMotion={reducedMotion} />}
      {planet === 'pluto' && <Pluto2DWorld reducedMotion={reducedMotion} />}
      {planet === 'mars' && <Mars2DWorld reducedMotion={reducedMotion} />}
      <PlanetAtmosphereParticles
        planet={planet}
        reducedMotion={reducedMotion}
        parallaxRef={parallaxRef}
        interiorVisibleRef={activeRef}
      />
    </div>
  );
}

export function Planetary2DWorlds({
  activePlanet,
  reducedMotion,
  parallaxRef,
  interiorVisibleRef,
}: Planetary2DWorldsProps) {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {activePlanet === 'mercury' && <Mercury2DWorld reducedMotion={reducedMotion} />}
      {activePlanet === 'uranus' && <Uranus2DWorld reducedMotion={reducedMotion} />}
      {activePlanet === 'pluto' && <Pluto2DWorld reducedMotion={reducedMotion} />}
      {activePlanet === 'mars' && <Mars2DWorld reducedMotion={reducedMotion} />}
      <PlanetAtmosphereParticles
        planet={activePlanet}
        reducedMotion={reducedMotion}
        parallaxRef={parallaxRef}
        interiorVisibleRef={interiorVisibleRef}
      />
    </div>
  );
}
