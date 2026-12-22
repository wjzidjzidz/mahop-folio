import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  computePlanetary2DTransitionState,
  PLANET_SEQUENCE,
  PROJECT_ENVIRONMENTS,
  stepMobilePlanetaryScrubState,
  type DeviceTier,
  type EnvironmentSceneId,
  type MobilePlanetaryScrubState,
  type PlanetKind,
} from '../../utils/journeyLogic';
import { isPlanetAssetsReady } from '../../utils/planetaryAssetLoader';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useExhibitionStage } from '../../context/ExhibitionStageContext';
import {
  PLANET_2D_HALO_PALETTES,
  Planetary2DSingleWorld,
} from './Planetary2DWorlds';

interface Planetary2DUniverseProps {
  sceneId: EnvironmentSceneId;
  scrollProgressRef: React.MutableRefObject<number>;
  active: boolean;
  deviceTier?: DeviceTier;
}

interface Planet2DSlotSpec {
  id: PlanetKind;
  restXPercent: number;
  restYPercent: number;
  sizeClamp: string;
  veilTint: string;
}

const PLANET_SLOTS: Planet2DSlotSpec[] = [
  {
    id: 'mercury',
    restXPercent: 25,
    restYPercent: 31,
    sizeClamp: 'clamp(74px, 21vw, 134px)',
    veilTint: 'radial-gradient(circle, rgba(229,184,139,0.52) 0%, rgba(144,133,132,0.28) 48%, rgba(8,6,6,0) 78%)',
  },
  {
    id: 'uranus',
    restXPercent: 75,
    restYPercent: 32,
    sizeClamp: 'clamp(82px, 23vw, 146px)',
    veilTint: 'radial-gradient(circle, rgba(174,213,210,0.55) 0%, rgba(19,104,150,0.28) 50%, rgba(3,9,12,0) 78%)',
  },
  {
    id: 'pluto',
    restXPercent: 27,
    restYPercent: 67,
    sizeClamp: 'clamp(68px, 19vw, 122px)',
    veilTint: 'radial-gradient(circle, rgba(182,196,210,0.48) 0%, rgba(69,70,68,0.28) 50%, rgba(4,5,7,0) 78%)',
  },
  {
    id: 'mars',
    restXPercent: 74,
    restYPercent: 66,
    sizeClamp: 'clamp(82px, 23vw, 144px)',
    veilTint: 'radial-gradient(circle, rgba(232,127,62,0.56) 0%, rgba(107,17,17,0.32) 50%, rgba(8,3,2,0) 78%)',
  },
];

const PLANET_SLOT_BY_ID: Record<PlanetKind, Planet2DSlotSpec> = {
  mercury: PLANET_SLOTS[0],
  uranus: PLANET_SLOTS[1],
  pluto: PLANET_SLOTS[2],
  mars: PLANET_SLOTS[3],
};

const BAKED_SPHERE_CACHE: Partial<Record<PlanetKind, HTMLCanvasElement>> = {};

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function bakePlanetSphereCanvas(id: PlanetKind, size = 256): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (BAKED_SPHERE_CACHE[id]) return BAKED_SPHERE_CACHE[id]!;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const r = size * 0.44;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Base directional illumination gradient per planet
  const baseGrad = ctx.createRadialGradient(
    cx - r * 0.36,
    cy - r * 0.34,
    r * 0.08,
    cx + r * 0.08,
    cy + r * 0.1,
    r * 1.15
  );
  if (id === 'mercury') {
    baseGrad.addColorStop(0, '#E8DDD6');
    baseGrad.addColorStop(0.28, '#B8ABA6');
    baseGrad.addColorStop(0.58, '#6B605E');
    baseGrad.addColorStop(0.84, '#2D2727');
    baseGrad.addColorStop(1, '#0F0D0D');
  } else if (id === 'uranus') {
    baseGrad.addColorStop(0, '#EEFCFB');
    baseGrad.addColorStop(0.28, '#B3DEDB');
    baseGrad.addColorStop(0.58, '#68A4A8');
    baseGrad.addColorStop(0.84, '#1B5266');
    baseGrad.addColorStop(1, '#081A22');
  } else if (id === 'pluto') {
    baseGrad.addColorStop(0, '#D4DDE6');
    baseGrad.addColorStop(0.32, '#8F9AA6');
    baseGrad.addColorStop(0.64, '#474C52');
    baseGrad.addColorStop(0.88, '#202328');
    baseGrad.addColorStop(1, '#0C0E11');
  } else {
    baseGrad.addColorStop(0, '#FFC08A');
    baseGrad.addColorStop(0.26, '#E88342');
    baseGrad.addColorStop(0.58, '#9F3218');
    baseGrad.addColorStop(0.85, '#4A120A');
    baseGrad.addColorStop(1, '#190503');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle surface grain / mineral striations
  const seed = id === 'mercury' ? 11 : id === 'uranus' ? 23 : id === 'pluto' ? 37 : 53;
  if (id === 'uranus') {
    // Silky banded methane atmosphere clouds
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.38);
    for (let b = -8; b <= 8; b++) {
      const by = b * (r * 0.13);
      const bh = r * (0.04 + hash2(b, 1, seed) * 0.06);
      const g = ctx.createLinearGradient(-r, by, r, by);
      const light = b % 2 === 0;
      g.addColorStop(0, 'rgba(220,250,248,0)');
      g.addColorStop(0.3, light ? 'rgba(232,253,251,0.18)' : 'rgba(14,74,104,0.22)');
      g.addColorStop(0.65, light ? 'rgba(195,235,233,0.12)' : 'rgba(24,108,136,0.18)');
      g.addColorStop(1, 'rgba(8,26,34,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, by, r * 1.18, bh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (id === 'mercury') {
    // Multi-scale sculptural impact craters with sunlit rims & shadowed floors
    for (let i = 0; i < 42; i++) {
      const a = hash2(i, 1, seed) * Math.PI * 2;
      const dist = Math.sqrt(hash2(i, 2, seed)) * r * 0.88;
      const x = cx + Math.cos(a) * dist;
      const y = cy + Math.sin(a) * dist;
      const cr = r * (0.03 + Math.pow(hash2(i, 3, seed), 2) * 0.14);
      const floor = ctx.createRadialGradient(x + cr * 0.25, y + cr * 0.25, cr * 0.1, x, y, cr);
      floor.addColorStop(0, 'rgba(24,20,20,0.52)');
      floor.addColorStop(0.7, 'rgba(48,42,42,0.38)');
      floor.addColorStop(1, 'rgba(232,216,204,0.24)');
      ctx.fillStyle = floor;
      ctx.beginPath();
      ctx.ellipse(x, y, cr, cr * 0.86, a * 0.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(238,220,204,0.24)';
      ctx.lineWidth = Math.max(0.6, cr * 0.08);
      ctx.beginPath();
      ctx.arc(x - cr * 0.06, y - cr * 0.06, cr * 0.94, Math.PI * 0.85, Math.PI * 1.75);
      ctx.stroke();
    }
  } else if (id === 'pluto') {
    // Tombaugh pale nitrogen-ice heart plain + dark tholin basalt patches
    ctx.save();
    ctx.fillStyle = 'rgba(214,226,238,0.34)';
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.02, cy + r * 0.18);
    ctx.bezierCurveTo(cx - r * 0.38, cy - r * 0.06, cx - r * 0.24, cy - r * 0.42, cx + r * 0.02, cy - r * 0.2);
    ctx.bezierCurveTo(cx + r * 0.32, cy - r * 0.44, cx + r * 0.46, cy - r * 0.04, cx + r * 0.02, cy + r * 0.18);
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < 26; i++) {
      const a = hash2(i, 4, seed) * Math.PI * 2;
      const dist = Math.sqrt(hash2(i, 5, seed)) * r * 0.86;
      const x = cx + Math.cos(a) * dist;
      const y = cy + Math.sin(a) * dist;
      const rad = r * (0.04 + hash2(i, 6, seed) * 0.12);
      const patch = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const dark = i % 2 === 0;
      patch.addColorStop(0, dark ? 'rgba(34,36,40,0.42)' : 'rgba(202,216,230,0.22)');
      patch.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = patch;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Mars: dark basalt maria, dust swirls & glowing volcanic rift veins
    for (let i = 0; i < 22; i++) {
      const a = hash2(i, 7, seed) * Math.PI * 2;
      const dist = Math.sqrt(hash2(i, 8, seed)) * r * 0.84;
      const x = cx + Math.cos(a) * dist;
      const y = cy + Math.sin(a) * dist;
      const rad = r * (0.08 + hash2(i, 9, seed) * 0.22);
      const maria = ctx.createRadialGradient(x, y, 0, x, y, rad);
      maria.addColorStop(0, i % 3 === 0 ? 'rgba(255,180,122,0.26)' : 'rgba(72,16,8,0.42)');
      maria.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = maria;
      ctx.beginPath();
      ctx.ellipse(x, y, rad * 1.4, rad * 0.72, (i % 5) * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Incandescent magma canyon veins
    ctx.strokeStyle = 'rgba(255, 138, 62, 0.72)';
    ctx.shadowColor = '#FF5E1E';
    ctx.shadowBlur = 7;
    ctx.lineWidth = Math.max(1.2, size * 0.008);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.62, cy - r * 0.06);
    ctx.bezierCurveTo(cx - r * 0.18, cy - r * 0.22, cx + r * 0.16, cy + r * 0.08, cx + r * 0.56, cy - r * 0.04);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(42, 8, 4, 0.68)';
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1.4, size * 0.01);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.42, cy + r * 0.26);
    ctx.lineTo(cx - r * 0.06, cy + r * 0.18);
    ctx.lineTo(cx + r * 0.34, cy + r * 0.34);
    ctx.stroke();
  }

  // Tactile mineral micro-grain across the sphere
  for (let i = 0; i < 480; i++) {
    const x = cx + (hash2(i, 12, seed) * 2 - 1) * r;
    const y = cy + (hash2(i, 13, seed) * 2 - 1) * r;
    const bright = hash2(i, 14, seed) > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,250,245,0.06)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // Deep terminator shadow crescent on far limb
  const shadowGrad = ctx.createRadialGradient(
    cx - r * 0.38,
    cy - r * 0.32,
    r * 0.45,
    cx + r * 0.18,
    cy + r * 0.18,
    r * 1.15
  );
  shadowGrad.addColorStop(0, 'rgba(0,0,0,0)');
  shadowGrad.addColorStop(0.68, 'rgba(0,0,0,0.22)');
  shadowGrad.addColorStop(1, 'rgba(0,0,0,0.82)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle atmospheric Fresnel rim highlight
  const rimColor =
    id === 'mercury'
      ? 'rgba(232,196,158,0.48)'
      : id === 'uranus'
        ? 'rgba(196,245,242,0.62)'
        : id === 'pluto'
          ? 'rgba(182,202,226,0.44)'
          : 'rgba(255,156,92,0.62)';
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = r * 0.06;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.99, Math.PI * 0.88, Math.PI * 1.72);
  ctx.stroke();

  ctx.restore();
  BAKED_SPHERE_CACHE[id] = canvas;
  return canvas;
}

function Planet2DArtwork({ id }: { id: PlanetKind }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const dest = canvasRef.current;
    if (!dest) return;
    const baked = bakePlanetSphereCanvas(id, 256);
    if (!baked) return;
    dest.width = 256;
    dest.height = 256;
    const ctx = dest.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 256, 256);
      ctx.drawImage(baked, 0, 0);
    }
  }, [id]);

  const glowColor =
    id === 'mercury'
      ? 'rgba(229,184,139,0.28)'
      : id === 'uranus'
        ? 'rgba(149,191,188,0.34)'
        : id === 'pluto'
          ? 'rgba(156,178,204,0.24)'
          : 'rgba(232,127,62,0.34)';

  return (
    <div className="relative w-full h-full flex items-center justify-center" aria-hidden="true">
      {/* Soft radial atmospheric bloom behind planet */}
      <div
        className="absolute inset-[-14%] rounded-full pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${glowColor} 0%, rgba(0,0,0,0) 68%)`,
        }}
      />

      {/* Back half of Uranus oblique crystal rings */}
      {id === 'uranus' && (
        <svg viewBox="0 0 220 220" className="absolute inset-[-18%] w-[136%] h-[136%] overflow-visible pointer-events-none">
          <g transform="rotate(-24 110 110)">
            <path d="M12,110 A98,24 0 0,1 208,110" fill="none" stroke="#AED5D2" strokeOpacity="0.46" strokeWidth="3.2" />
            <path d="M24,110 A86,18 0 0,1 196,110" fill="none" stroke="#E4FBF9" strokeOpacity="0.28" strokeWidth="1.2" />
          </g>
        </svg>
      )}

      {/* Pre-baked sculptural textured planet sphere */}
      <canvas ref={canvasRef} className="relative z-10 w-full h-full block" />

      {/* Front half of rings & orbital moonlets/shards */}
      <svg viewBox="0 0 200 200" className="absolute inset-[-16%] z-20 w-[132%] h-[132%] overflow-visible pointer-events-none">
        {id === 'uranus' && (
          <g transform="rotate(-24 100 100)">
            <path d="M12,100 A88,21 0 0,0 188,100" fill="none" stroke="#D8F8F5" strokeOpacity="0.62" strokeWidth="2.8" />
            <path d="M24,100 A76,16 0 0,0 176,100" fill="none" stroke="#95BFBC" strokeOpacity="0.38" strokeWidth="1.1" />
          </g>
        )}
        {id === 'mercury' && (
          <>
            <polygon points="18,46 30,36 33,52 22,58" fill="#B8AFAF" opacity="0.72" />
            <polygon points="168,144 182,134 176,154" fill="#D98A4E" opacity="0.62" />
            <ellipse cx="100" cy="100" rx="86" ry="22" transform="rotate(14 100 100)" fill="none" stroke="#C89E78" strokeOpacity="0.26" strokeWidth="0.9" strokeDasharray="8 14" />
          </>
        )}
        {id === 'pluto' && (
          <g>
            <defs>
              <radialGradient id="p2d-charon-orb" cx="35%" cy="32%" r="70%">
                <stop offset="0%" stopColor="#DDE6F0" />
                <stop offset="55%" stopColor="#7C8692" />
                <stop offset="100%" stopColor="#1A1D22" />
              </radialGradient>
            </defs>
            <circle cx="164" cy="48" r="14" fill="url(#p2d-charon-orb)" stroke="#C8D6E6" strokeOpacity="0.45" strokeWidth="0.8" />
            <circle cx="161" cy="46" r="3" fill="#323840" opacity="0.48" />
          </g>
        )}
        {id === 'mars' && (
          <>
            <circle cx="166" cy="54" r="3.4" fill="#E89A64" opacity="0.82" />
            <circle cx="32" cy="146" r="2.6" fill="#C68D68" opacity="0.65" />
          </>
        )}
      </svg>
    </div>
  );
}

/**
 * Unified Pure-2D Planetary Experience Stage (zero Three.js / WebGL).
 * Drives the entire scroll-linked planetary journey on phones & fallback tablets:
 * - Gateway Hero horizon rise -> 4-planet L'Étoile overview
 * - Chosen planet focus & expansion -> expanding geometric silhouette / iris portal
 * - Persistent 4-world cross-dissolve stack executing smooth Orbital Atmosphere Cross-Dissolves
 *   across Mercury <-> Uranus <-> Pluto <-> Mars with dual-palette atmospheric halo & zero flash.
 */
export function Planetary2DUniverse({
  sceneId,
  scrollProgressRef,
  active,
  deviceTier = 'phone',
}: Planetary2DUniverseProps) {
  const reducedMotion = useReducedMotion();
  const { activeSceneRef, planetJourneyRef, planetaryTransitionModeRef } = useExhibitionStage();
  const rootRef = useRef<HTMLDivElement>(null);
  const exteriorLayerRef = useRef<HTMLDivElement>(null);
  const overviewInnerOrbitRef = useRef<SVGEllipseElement>(null);
  const portalRingRef = useRef<HTMLDivElement>(null);
  const interiorClipRef = useRef<HTMLDivElement>(null);
  const portalVeilRef = useRef<HTMLDivElement>(null);

  const orbitalHaloOutRef = useRef<HTMLDivElement>(null);
  const orbitalHaloInRef = useRef<HTMLDivElement>(null);
  const orbitalHaloArcRef = useRef<SVGSVGElement>(null);
  const orbitalHaloArcPathRef = useRef<SVGPathElement>(null);

  const planetRefs = useRef<Record<PlanetKind, HTMLDivElement | null>>({
    mercury: null,
    uranus: null,
    pluto: null,
    mars: null,
  });
  const worldLayerRefs = useRef<Record<PlanetKind, HTMLDivElement | null>>({
    mercury: null,
    uranus: null,
    pluto: null,
    mars: null,
  });

  const mercuryActiveRef = useRef<boolean>(false);
  const uranusActiveRef = useRef<boolean>(false);
  const plutoActiveRef = useRef<boolean>(false);
  const marsActiveRef = useRef<boolean>(false);
  const worldActiveMap = useMemo(
    () => ({
      mercury: mercuryActiveRef,
      uranus: uranusActiveRef,
      pluto: plutoActiveRef,
      mars: marsActiveRef,
    }),
    []
  );

  const parallaxRef = useRef(0);
  const mercuryParallaxRef = useRef<number>(0);
  const uranusParallaxRef = useRef<number>(0);
  const plutoParallaxRef = useRef<number>(0);
  const marsParallaxRef = useRef<number>(0);
  const planetParallaxRefMap = useMemo(
    () => ({
      mercury: mercuryParallaxRef,
      uranus: uranusParallaxRef,
      pluto: plutoParallaxRef,
      mars: marsParallaxRef,
    }),
    []
  );

  const lastVeilPlanetRef = useRef<PlanetKind | null>(null);
  const lastHaloPairRef = useRef<string>('');

  const scrubStateRef = useRef<MobilePlanetaryScrubState>({
    sceneId: activeSceneRef.current || sceneId,
    progress: scrollProgressRef.current,
  });

  const starPins = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        x: ((i * 61 + 17) % 94) + 3,
        y: ((i * 37 + 11) % 92) + 4,
        r: i % 5 === 0 ? 1.5 : 0.9,
        opacity: 0.2 + (i % 4) * 0.14,
      })),
    []
  );

  // Auto-settling smooth scrubbing & cross-dissolve loop (zero React state re-renders or
  // effect teardown/restart across chapter seams). Reads activeSceneRef atomically alongside
  // scrollProgressRef and planetaryTransitionModeRef so a scene transition never evaluates
  // the new chapter's progress against the previous chapter's stale React sceneId prop.
  useLayoutEffect(() => {
    if (!active) return;
    let rafId = 0;
    let lastTime = performance.now();

    const applyFrame = () => {
      rafId = 0;
      const now = performance.now();
      const dtSec = Math.max(0.001, Math.min(0.05, (now - lastTime) / 1000));
      lastTime = now;

      const targetScene = activeSceneRef.current;
      const targetProgress = scrollProgressRef.current;
      const isDirectFlight = planetJourneyRef.current.active;
      const mode = isDirectFlight ? 'overview' : planetaryTransitionModeRef.current;

      const nextScrub =
        deviceTier === 'phone'
          ? stepMobilePlanetaryScrubState(
              scrubStateRef.current,
              targetScene,
              targetProgress,
              dtSec,
              reducedMotion,
              isDirectFlight
            )
          : { sceneId: targetScene, progress: targetProgress };

      scrubStateRef.current = nextScrub;

      const effectiveProgress = nextScrub.progress;
      const st = computePlanetary2DTransitionState(
        nextScrub.sceneId,
        effectiveProgress,
        reducedMotion,
        mode
      );

      parallaxRef.current = st.worldParallaxProgress;

      if (rootRef.current) {
        const root = rootRef.current;
        const parallaxStr = String(st.worldParallaxProgress);
        if (root.style.getPropertyValue('--p2d-parallax') !== parallaxStr) {
          root.style.setProperty('--p2d-parallax', parallaxStr);
        }
        if (root.getAttribute('data-planetary-scene') !== nextScrub.sceneId) {
          root.setAttribute('data-planetary-scene', nextScrub.sceneId);
        }
        if (root.getAttribute('data-scrub-scene') !== nextScrub.sceneId) {
          root.setAttribute('data-scrub-scene', nextScrub.sceneId);
        }
        const progStr = effectiveProgress.toFixed(4);
        if (root.getAttribute('data-scrub-progress') !== progStr) {
          root.setAttribute('data-scrub-progress', progStr);
        }
        const irisStr = String(Math.round(st.portalIrisRadiusPercent));
        if (root.getAttribute('data-portal-iris') !== irisStr) {
          root.setAttribute('data-portal-iris', irisStr);
        }
        const intOpStr = String(st.interiorWorldOpacity);
        if (root.getAttribute('data-interior-opacity') !== intOpStr) {
          root.setAttribute('data-interior-opacity', intOpStr);
        }
        const dissolveActiveStr = st.dissolve.active ? 'true' : 'false';
        if (root.getAttribute('data-dissolve-active') !== dissolveActiveStr) {
          root.setAttribute('data-dissolve-active', dissolveActiveStr);
        }
        const dissolveTStr = st.dissolve.dissolveT.toFixed(3);
        if (root.getAttribute('data-dissolve-t') !== dissolveTStr) {
          root.setAttribute('data-dissolve-t', dissolveTStr);
        }
        const pairStr =
          st.dissolve.active && st.dissolve.outgoingPlanet && st.dissolve.incomingPlanet
            ? `${st.dissolve.outgoingPlanet}-${st.dissolve.incomingPlanet}`
            : 'none';
        if (root.getAttribute('data-dissolve-pair') !== pairStr) {
          root.setAttribute('data-dissolve-pair', pairStr);
        }
      }

      const sceneAccent = PROJECT_ENVIRONMENTS[nextScrub.sceneId]?.accentHex || '#F5F3EF';
      if (overviewInnerOrbitRef.current) {
        overviewInnerOrbitRef.current.setAttribute('stroke', sceneAccent);
      }

      if (exteriorLayerRef.current) {
        exteriorLayerRef.current.style.opacity = String(st.exteriorOpacity);
        exteriorLayerRef.current.style.visibility = st.exteriorOpacity > 0.01 ? 'visible' : 'hidden';
        exteriorLayerRef.current.style.transform = `translate3d(0, ${st.overviewLiftYPercent}%, 0) scale(${st.overviewScale})`;
      }

      for (let i = 0; i < PLANET_SLOTS.length; i++) {
        const slot = PLANET_SLOTS[i];
        const el = planetRefs.current[slot.id];
        if (!el) continue;

        const isFocused = st.focusPlanet === slot.id;
        const shiftT = isFocused ? st.planetShiftToCenter : 0;
        const x = slot.restXPercent + (50 - slot.restXPercent) * shiftT;
        const y = slot.restYPercent + (48 - slot.restYPercent) * shiftT;
        const scale = isFocused
          ? st.planetFocusScale[slot.id] * (1 + (st.portalExpandScale - 1) * 0.28)
          : st.planetFocusScale[slot.id];

        el.style.left = `${x.toFixed(2)}%`;
        el.style.top = `${y.toFixed(2)}%`;
        el.style.opacity = String(st.planetFadeOpacity[slot.id]);
        el.style.transform = `translate3d(-50%, -50%, 0) scale(${scale.toFixed(3)})`;
      }

      if (portalRingRef.current) {
        const ringVisible = Boolean(st.focusPlanet) && st.portalExpandScale > 1.02 && st.exteriorOpacity > 0.02;
        portalRingRef.current.style.opacity = ringVisible
          ? String(Number((st.exteriorOpacity * 0.65).toFixed(3)))
          : '0';
        portalRingRef.current.style.borderColor = sceneAccent;
        portalRingRef.current.style.boxShadow = `0 0 38px ${sceneAccent}44, inset 0 0 24px ${sceneAccent}28`;
        portalRingRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${st.portalExpandScale.toFixed(
          3
        )})`;
      }

      const interiorShown = st.interiorWorldOpacity > 0.015;
      if (interiorClipRef.current) {
        interiorClipRef.current.style.opacity = String(st.interiorWorldOpacity);
        interiorClipRef.current.style.visibility = interiorShown ? 'visible' : 'hidden';
        const openFull = mode === 'sequential' && (st.dissolve.active || st.portalIrisRadiusPercent >= 144);
        interiorClipRef.current.style.clipPath = openFull
          ? 'none'
          : st.focusPlanet
            ? `circle(${st.portalIrisRadiusPercent.toFixed(1)}% at 50% 48%)`
            : 'circle(0% at 50% 48%)';
      }

      // Drive all 4 persistent 2D world layers simultaneously for smooth Orbital Atmosphere Cross-Dissolve
      let visChanged = false;
      for (let i = 0; i < PLANET_SEQUENCE.length; i++) {
        const p = PLANET_SEQUENCE[i];
        const layerEl = worldLayerRefs.current[p];
        const planetParallax = st.planetParallaxProgress[p];
        planetParallaxRefMap[p].current = planetParallax;

        let layerOp = 0;
        let layerScale = 1;
        let layerShiftY = 0;
        let layerZ = 1;

        if (interiorShown) {
          if (st.dissolve.active && st.dissolve.outgoingPlanet && st.dissolve.incomingPlanet) {
            if (p === st.dissolve.outgoingPlanet) {
              layerOp = st.dissolve.outgoingOpacity;
              layerScale = st.dissolve.outgoingScale;
              layerShiftY = st.dissolve.outgoingShiftYPercent;
              layerZ = 3;
            } else if (p === st.dissolve.incomingPlanet) {
              layerOp = st.dissolve.incomingOpacity;
              layerScale = st.dissolve.incomingScale;
              layerShiftY = st.dissolve.incomingShiftYPercent;
              layerZ = 2;
            }
          } else if (p === st.focusPlanet) {
            layerOp = 1;
            layerScale = 1;
            layerShiftY = 0;
            layerZ = 2;
          }
        }

        const isActive = layerOp > 0.015 && interiorShown;
        if (worldActiveMap[p].current !== isActive) {
          worldActiveMap[p].current = isActive;
          visChanged = true;
        }

        if (layerEl) {
          const parallaxStr = planetParallax.toFixed(4);
          if (layerEl.style.getPropertyValue('--p2d-parallax') !== parallaxStr) {
            layerEl.style.setProperty('--p2d-parallax', parallaxStr);
          }
          layerEl.style.opacity = layerOp.toFixed(4);
          layerEl.style.visibility = isActive ? 'visible' : 'hidden';
          layerEl.style.zIndex = String(layerZ);
          layerEl.style.transform = `translate3d(0, ${layerShiftY.toFixed(2)}%, 0) scale(${layerScale.toFixed(4)})`;
          const activeAttr = isActive ? 'true' : 'false';
          if (layerEl.getAttribute('data-world-active') !== activeAttr) {
            layerEl.setAttribute('data-world-active', activeAttr);
          }
        }
      }

      if (visChanged && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mahop:p2d-worlds-visibility'));
      }

      // Dual-palette Orbital Atmosphere Halo bridging outgoing & incoming planets
      if (
        st.dissolve.active &&
        st.dissolve.outgoingPlanet &&
        st.dissolve.incomingPlanet &&
        interiorShown &&
        st.dissolve.haloOpacity > 0.005
      ) {
        const pairKey = `${st.dissolve.outgoingPlanet}-${st.dissolve.incomingPlanet}`;
        const outPal = PLANET_2D_HALO_PALETTES[st.dissolve.outgoingPlanet];
        const inPal = PLANET_2D_HALO_PALETTES[st.dissolve.incomingPlanet];

        if (lastHaloPairRef.current !== pairKey) {
          lastHaloPairRef.current = pairKey;
          if (orbitalHaloOutRef.current) {
            orbitalHaloOutRef.current.style.background = `radial-gradient(ellipse at 50% 42%, ${outPal.glowInner} 0%, ${outPal.glowOuter} 44%, rgba(0,0,0,0) 78%)`;
          }
          if (orbitalHaloInRef.current) {
            orbitalHaloInRef.current.style.background = `radial-gradient(ellipse at 50% 56%, ${inPal.glowInner} 0%, ${inPal.glowOuter} 44%, rgba(0,0,0,0) 78%)`;
          }
        }

        if (orbitalHaloOutRef.current) {
          orbitalHaloOutRef.current.style.opacity = (
            (1 - st.dissolve.haloColorMix) *
            st.dissolve.haloOpacity
          ).toFixed(4);
        }
        if (orbitalHaloInRef.current) {
          orbitalHaloInRef.current.style.opacity = (
            st.dissolve.haloColorMix *
            st.dissolve.haloOpacity
          ).toFixed(4);
        }
        if (orbitalHaloArcRef.current && orbitalHaloArcPathRef.current) {
          orbitalHaloArcRef.current.style.opacity = (st.dissolve.haloOpacity * 0.72).toFixed(4);
          orbitalHaloArcPathRef.current.setAttribute(
            'stroke',
            st.dissolve.haloColorMix >= 0.5 ? inPal.arcHex : outPal.arcHex
          );
        }
      } else {
        if (orbitalHaloOutRef.current) orbitalHaloOutRef.current.style.opacity = '0';
        if (orbitalHaloInRef.current) orbitalHaloInRef.current.style.opacity = '0';
        if (orbitalHaloArcRef.current) orbitalHaloArcRef.current.style.opacity = '0';
      }

      if (portalVeilRef.current) {
        if (st.focusPlanet && lastVeilPlanetRef.current !== st.focusPlanet) {
          lastVeilPlanetRef.current = st.focusPlanet;
          portalVeilRef.current.style.background = PLANET_SLOT_BY_ID[st.focusPlanet].veilTint;
        }
        portalVeilRef.current.style.opacity = String(st.portalVeilOpacity);
      }

      const settled =
        nextScrub.sceneId === targetScene &&
        Math.abs(nextScrub.progress - targetProgress) < 0.0008 &&
        !isDirectFlight;

      if (!reducedMotion && !settled) {
        rafId = window.requestAnimationFrame(applyFrame);
      }
    };

    const scheduleTick = () => {
      if (!rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(applyFrame);
      }
    };

    applyFrame();
    window.addEventListener('mahop:env-progress', scheduleTick);
    window.addEventListener('mahop:planet-ready', scheduleTick);
    window.addEventListener('scroll', scheduleTick, { passive: true });
    window.addEventListener('resize', scheduleTick, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('mahop:env-progress', scheduleTick);
      window.removeEventListener('mahop:planet-ready', scheduleTick);
      window.removeEventListener('scroll', scheduleTick);
      window.removeEventListener('resize', scheduleTick);
    };
  }, [
    active,
    deviceTier,
    activeSceneRef,
    scrollProgressRef,
    planetJourneyRef,
    planetaryTransitionModeRef,
    reducedMotion,
    worldActiveMap,
    planetParallaxRefMap,
  ]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-testid="planetary-2d-universe"
      data-planetary-scene={sceneId}
      className="pointer-events-none absolute inset-0 overflow-hidden bg-black"
    >
      {/* Distant Cosmic Starfield & Subtle Orbital Constellation */}
      <svg
        className="absolute inset-0 w-full h-full opacity-75"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {starPins.map((star, idx) => (
          <circle
            key={idx}
            cx={star.x}
            cy={star.y}
            r={star.r * 0.16}
            fill="#F5F3EF"
            opacity={star.opacity}
          />
        ))}
      </svg>

      {/* Layer A: 4-Planet Orbital System + Focus & Silhouette Expansion */}
      <div ref={exteriorLayerRef} className="absolute inset-0 will-change-transform">
        <svg
          className="absolute inset-0 w-full h-full opacity-25"
          viewBox="0 0 400 700"
          preserveAspectRatio="xMidYMid slice"
        >
          <ellipse cx="200" cy="340" rx="164" ry="225" fill="none" stroke="#F5F3EF" strokeWidth="0.6" strokeDasharray="3 9" />
          <ellipse
            ref={overviewInnerOrbitRef}
            cx="200"
            cy="340"
            rx="112"
            ry="152"
            fill="none"
            stroke="#F5F3EF"
            strokeOpacity="0.45"
            strokeWidth="0.6"
          />
        </svg>

        {PLANET_SLOTS.map((slot) => (
          <div
            key={slot.id}
            ref={(el) => {
              planetRefs.current[slot.id] = el;
            }}
            data-planet-2d-orb={slot.id}
            className="absolute will-change-transform"
            style={{
              left: `${slot.restXPercent}%`,
              top: `${slot.restYPercent}%`,
              width: slot.sizeClamp,
              height: slot.sizeClamp,
              transform: 'translate3d(-50%, -50%, 0)',
            }}
          >
            <Planet2DArtwork id={slot.id} />
          </div>
        ))}

        {/* Expanding Geometric Portal Ring around Focused Planet */}
        <div
          ref={portalRingRef}
          className="absolute left-1/2 top-[48%] w-36 h-36 rounded-full border will-change-transform"
          style={{ opacity: 0 }}
        />
      </div>

      {/* Layer B: Persistent Multi-World Stage for Orbital Atmosphere Cross-Dissolve */}
      <div
        ref={interiorClipRef}
        className="absolute inset-0 bg-black overflow-hidden will-change-[clip-path,opacity]"
        style={{ opacity: 0, visibility: 'hidden', clipPath: 'circle(0% at 50% 48%)' }}
      >
        {PLANET_SEQUENCE.map((planet) => (
          <div
            key={planet}
            ref={(el) => {
              worldLayerRefs.current[planet] = el;
            }}
            data-planet-world-layer={planet}
            data-world-active="false"
            className="absolute inset-[-4%] overflow-hidden will-change-[transform,opacity] pointer-events-none"
            style={{ opacity: 0, visibility: 'hidden', zIndex: 1 }}
          >
            <Planetary2DSingleWorld
              planet={planet}
              reducedMotion={reducedMotion}
              parallaxRef={planetParallaxRefMap[planet]}
              activeRef={worldActiveMap[planet]}
            />
          </div>
        ))}

        {/* Dual-Palette Orbital Atmosphere Halo (radial tint blend + delicate orbital arc, zero CSS blur) */}
        <div
          ref={orbitalHaloOutRef}
          data-testid="orbital-halo-outgoing"
          className="absolute inset-0 z-10 pointer-events-none will-change-[opacity]"
          style={{ opacity: 0 }}
        />
        <div
          ref={orbitalHaloInRef}
          data-testid="orbital-halo-incoming"
          className="absolute inset-0 z-10 pointer-events-none will-change-[opacity]"
          style={{ opacity: 0 }}
        />
        <svg
          ref={orbitalHaloArcRef}
          viewBox="0 0 600 1000"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 z-10 w-full h-full pointer-events-none will-change-[opacity]"
          style={{ opacity: 0 }}
        >
          <path
            ref={orbitalHaloArcPathRef}
            d="M-40,560 Q300,380 640,560"
            fill="none"
            stroke="#F5F3EF"
            strokeOpacity="0.48"
            strokeWidth="1.2"
            strokeDasharray="6 10"
          />
        </svg>
      </div>

      {/* Layer C: Atmospheric Portal Crossing Bloom Veil */}
      <div
        ref={portalVeilRef}
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: 0,
          background:
            'radial-gradient(circle, rgba(245,243,239,0.28) 0%, rgba(0,0,0,0) 75%)',
        }}
      />
    </div>
  );
}
