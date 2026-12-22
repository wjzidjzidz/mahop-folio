import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MATERIAL_SWATCHES, type MaterialSwatch } from '../../data/content';
import { PortfolioImage } from '../PortfolioImage';
import { MaterialModal } from '../MaterialModal';
import { AboutSection } from './AboutSection';
import { useExhibitionStage } from '../../context/ExhibitionStageContext';
import {
  classifyDeviceTier,
  computeAboutRevealState,
  computeMaterialSampleState,
  computePuzzleTileMaskState,
  getMappedMaterialSwatches,
  smoothStep,
} from '../../utils/journeyLogic';
import { generateJigsawLayout } from '../../utils/puzzleGeometry';
import { PORTFOLIO_ASSETS } from '../../data/portfolioAssets';
import { readBrowserDeviceInputs } from '../three/webglProbe';
import { useIsCompactViewport, useReducedMotion } from '../../hooks/useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface MaterialTableSectionProps {
  continuousAboutTransition?: boolean;
  showMovementTag?: boolean;
}

export function MaterialTableSection({
  continuousAboutTransition = false,
  showMovementTag = true,
}: MaterialTableSectionProps) {
  const mappedSwatches = useMemo(
    () => getMappedMaterialSwatches(MATERIAL_SWATCHES),
    []
  );

  const stageRef = useRef<HTMLElement>(null);
  const triggerElRef = useRef<HTMLElement | null>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const aboutLayerRef = useRef<HTMLDivElement>(null);
  const aboutInnerRef = useRef<HTMLDivElement>(null);
  const boardLayerRef = useRef<HTMLDivElement>(null);
  const swatchRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pieceRefs = useRef<(SVGPathElement | null)[]>([]);
  const progressRef = useRef<number>(0);
  const lastAboutRevealedRef = useRef<boolean>(false);

  const [selectedSwatch, setSelectedSwatch] = useState<MaterialSwatch | null>(null);
  const [aboutRevealed, setAboutRevealed] = useState<boolean>(false);

  const reducedMotion = useReducedMotion();
  const isCompact = useIsCompactViewport();
  const { setEnvironmentState } = useExhibitionStage();
  const [isDesktop] = useState<boolean>(() => {
    const inputs = readBrowserDeviceInputs();
    return (
      classifyDeviceTier(
        inputs.viewportWidth,
        inputs.isCoarsePointer,
        inputs.maxTouchPoints,
        inputs.viewportHeight
      ) === 'desktop'
    );
  });

  // Keep true 24-piece interlocking jigsaw chamber active across mobile, tablet, and desktop
  const useUnifiedScrollChamber = continuousAboutTransition && !reducedMotion;

  const jigsawLayout = useMemo(
    () => (isCompact ? generateJigsawLayout(4, 6, 100, 100) : generateJigsawLayout(6, 4, 100, 100)),
    [isCompact]
  );

  // Preload & decode the About artwork early so revealing puzzle pieces never shows a slow-loading image
  useEffect(() => {
    if (!useUnifiedScrollChamber || typeof Image === 'undefined') return;
    const aboutSrc = PORTFOLIO_ASSETS.about.primary.src;
    if (!aboutSrc) return;
    const img = new Image();
    img.src = aboutSrc;
    img.decode?.().catch(() => {});
  }, [useUnifiedScrollChamber]);

  // Direct DOM updater: drives all 24 interlocking puzzle pieces, 24 swatches, header, and About reveal
  // with ZERO React setState re-renders per scroll frame.
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const applyProgress = (p: number) => {
      progressRef.current = p;

      const headerEl = headerRef.current;
      if (headerEl) {
        headerEl.style.opacity = String(Number((1 - smoothStep(0.18, 0.45, p)).toFixed(3)));
      }

      if (boardLayerRef.current) {
        boardLayerRef.current.style.pointerEvents = p > 0.78 ? 'none' : 'auto';
      }

      const pieces = jigsawLayout.pieces;
      const total = mappedSwatches.length;
      for (let i = 0; i < total; i++) {
        const swatchEl = swatchRefs.current[i];
        if (swatchEl) {
          const vs = computeMaterialSampleState(i, total, p, false);
          swatchEl.style.opacity = String(vs.opacity);
          swatchEl.style.transform = `translate3d(0, ${vs.translateY}px, 0) scale(${vs.scale})`;
          swatchEl.style.pointerEvents = vs.isInteractive ? 'auto' : 'none';
          const shouldDisable = !vs.isInteractive;
          if (swatchEl.disabled !== shouldDisable) {
            swatchEl.disabled = shouldDisable;
            swatchEl.tabIndex = vs.isInteractive ? 0 : -1;
          }
        }

        const piece = pieces[i];
        const pathEl = pieceRefs.current[i];
        if (piece && pathEl) {
          const tile = computePuzzleTileMaskState(piece.index, total, p, false);
          const liftT = smoothStep(0.0, 0.92, tile.revealProgress);
          const dx = piece.scatterX * liftT;
          const dy = piece.scatterY * liftT;
          const rot = piece.scatterRotateDeg * liftT;
          const sc = 1 - 0.14 * liftT;
          const borderOp =
            p <= 0.08
              ? 0.08
              : Number(
                  Math.min(
                    0.44,
                    tile.veilOpacity * (0.14 + 0.34 * Math.sin(tile.revealProgress * Math.PI + 0.15))
                  ).toFixed(3)
                );

          pathEl.style.opacity = String(tile.veilOpacity);
          pathEl.style.strokeOpacity = String(borderOp);
          pathEl.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) rotate(${rot.toFixed(
            2
          )}deg) scale(${sc.toFixed(3)})`;
        }
      }

      const aboutState = computeAboutRevealState(p, false, false);
      if (aboutLayerRef.current) {
        aboutLayerRef.current.style.pointerEvents = aboutState.isRevealed ? 'auto' : 'none';
      }
      if (aboutInnerRef.current) {
        const innerOpacity = Math.max(aboutState.headingOpacity, aboutState.illustrationOpacity, aboutState.textOpacity);
        aboutInnerRef.current.style.opacity = String(innerOpacity);
        aboutInnerRef.current.style.transform = `translate3d(0, ${(aboutState.translateY * 0.4).toFixed(2)}px, 0)`;
      }

      if (lastAboutRevealedRef.current !== aboutState.isRevealed) {
        lastAboutRevealedRef.current = aboutState.isRevealed;
        setAboutRevealed(aboutState.isRevealed);
      }
    };

    const ctx = gsap.context(() => {
      // Strictly pause and hide WebGL once user enters Material Table / About / Footer —
      // even after a fast jump or scrollbar drag past MAH★P and Aurora.
      ScrollTrigger.create({
        trigger: stageEl,
        start: isDesktop ? 'top 45%' : 'top 78%',
        end: 'bottom top',
        onEnter: () => setEnvironmentState('ambient-archive', 0, 0, 0),
        onEnterBack: () => setEnvironmentState('ambient-archive', 0, 0, 0),
        onLeave: () => setEnvironmentState('ambient-archive', 0, 0, 0),
        onRefresh: (self) => {
          if (self.isActive || window.scrollY >= self.start) {
            setEnvironmentState('ambient-archive', 0, 0, 0);
          }
        },
      });

      if (useUnifiedScrollChamber) {
        applyProgress(0);
        ScrollTrigger.create({
          trigger: stageEl,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          onUpdate: (self) => {
            applyProgress(self.progress);
          },
          onRefresh: (self) => {
            applyProgress(self.progress);
          },
        });
      }
    }, stageRef);

    // Also guard against jumping directly below #material-table (e.g. straight to footer)
    const ensurePausedIfBelow = () => {
      const rect = stageEl.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.85) {
        setEnvironmentState('ambient-archive', 0, 0, 0);
      }
    };
    ensurePausedIfBelow();

    return () => ctx.revert();
  }, [isDesktop, useUnifiedScrollChamber, jigsawLayout, mappedSwatches.length, setEnvironmentState]);

  const handleOpenSwatch = (swatch: MaterialSwatch, target: HTMLElement) => {
    triggerElRef.current = target;
    setSelectedSwatch(swatch);
  };

  const handleCloseModal = () => {
    setSelectedSwatch(null);
  };

  const renderSpecimenBoard = (isInteractiveProgress: boolean) => (
    <div
      className={`w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-14 ${
        isInteractiveProgress
          ? 'h-full flex flex-col justify-between md:justify-center pt-[84px] pb-3 sm:pt-[88px] sm:pb-6 md:pt-16 md:pb-6'
          : ''
      }`}
    >
      <div
        ref={headerRef}
        className={`flex flex-col sm:flex-row sm:items-end justify-between ${
          isInteractiveProgress
            ? 'gap-1 sm:gap-3 mb-2 sm:mb-5 shrink-0'
            : 'gap-2 sm:gap-3 mb-6 sm:mb-10'
        }`}
      >
        <div>
          <span className="font-mono text-[9px] sm:text-[10px] tracking-[0.18em] sm:tracking-[0.32em] uppercase text-[#B8B5B1] block mb-1 sm:mb-1.5 leading-snug md:leading-normal">
            {showMovementTag ? 'Textile Specimen Table · 24 Mapped Swatches' : 'Curated Textile Archive · 24 Mapped Swatches'}
          </span>
          <h2
            className={`font-display uppercase tracking-tighter leading-[0.84] text-[#F5F3EF] ${
              isInteractiveProgress ? 'text-[1.7rem] sm:text-5xl lg:text-6xl' : 'text-[2.65rem] sm:text-7xl lg:text-8xl'
            }`}
          >
            MATERIAL TABLE
          </h2>
        </div>
        <p className="font-serif italic text-xs sm:text-base text-[#B8B5B1] leading-snug md:leading-normal">
          Click any specimen to inspect plate texture
        </p>
      </div>

      {/* Unboxed Museum Specimen Board — Strictly 24 Mapped Records */}
      <div
        data-testid="material-table-grid"
        className={`grid grid-cols-4 md:grid-cols-6 items-stretch md:items-center ${
          isInteractiveProgress
            ? 'flex-1 min-h-0 content-center gap-x-2.5 gap-y-1 sm:gap-x-5 sm:gap-y-3 md:flex-none md:gap-x-6 md:gap-y-3.5'
            : 'gap-x-3 gap-y-5 sm:gap-x-7 sm:gap-y-8'
        }`}
      >
        {mappedSwatches.map((swatch, index) => {
          if (!swatch.image) return null;

          return (
            <button
              key={swatch.id}
              ref={(el) => {
                swatchRefs.current[index] = el;
              }}
              type="button"
              data-testid={`material-swatch-${String(index + 1).padStart(2, '0')}`}
              onClick={(e) => handleOpenSwatch(swatch, e.currentTarget)}
              aria-label={`Inspect ${swatch.label}: ${swatch.textureHint}`}
              className="group relative flex flex-col items-center justify-center text-center min-h-[44px] w-full touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5F3EF] focus-visible:outline-offset-4 will-change-transform"
            >
              <div
                className={`w-full flex items-center justify-center ${
                  isInteractiveProgress
                    ? isCompact
                      ? 'p-0.5 h-[clamp(36px,7.2svh,72px)]'
                      : 'p-1 h-[11vh] max-h-[106px]'
                    : 'p-1.5 sm:p-2 aspect-square sm:aspect-auto sm:h-36 md:h-44'
                }`}
              >
                <PortfolioImage
                  asset={swatch.image}
                  eager={isDesktop}
                  decoding={isDesktop ? 'sync' : 'async'}
                  className="max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-300 group-hover:scale-[1.06]"
                />
              </div>
              <span className="mt-1 font-mono text-[9px] sm:text-[10px] leading-none tracking-[0.2em] text-[#B8B5B1]/75 group-hover:text-[#F5F3EF] md:leading-normal">
                {String(index + 1).padStart(2, '0')}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const revealedStaticState = useMemo(
    () => computeAboutRevealState(1, false, true),
    []
  );

  if (useUnifiedScrollChamber) {
    return (
      <>
        <section
          ref={stageRef}
          id="material-table"
          data-testid="section-material-table"
          className="relative z-20 w-full bg-black text-[#F5F3EF] min-h-[225svh] md:min-h-[240vh]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-20 z-30 bg-gradient-to-b from-[#09080A] to-transparent"
          />
          <div className="sticky top-0 h-[100svh] w-full overflow-hidden flex items-center justify-center">
            {/* Layer 1: Authentic Preloaded About Composition waiting underneath */}
            <div
              ref={aboutLayerRef}
              className="absolute inset-0 z-10 flex items-center justify-center"
              style={{
                pointerEvents: aboutRevealed ? 'auto' : 'none',
              }}
            >
              <div ref={aboutInnerRef} className="w-full h-full will-change-transform">
                <AboutSection
                  revealState={{ ...revealedStaticState, isRevealed: aboutRevealed }}
                  embeddedInChamber={true}
                />
              </div>
            </div>

            {/* Layer 2: Authentic 24-Piece Interlocking SVG Jigsaw Mask over About */}
            <div
              aria-hidden="true"
              data-testid="about-puzzle-mask-grid"
              data-puzzle-layout={isCompact ? '4x6' : '6x4'}
              className="pointer-events-none absolute inset-0 z-15 flex items-center justify-center overflow-hidden"
            >
              <svg
                className="w-full h-full block"
                viewBox={`0 0 ${jigsawLayout.viewBoxWidth} ${jigsawLayout.viewBoxHeight}`}
                preserveAspectRatio="xMidYMid slice"
              >
                {jigsawLayout.pieces.map((piece, idx) => (
                  <path
                    key={piece.index}
                    ref={(el) => {
                      pieceRefs.current[idx] = el;
                    }}
                    data-puzzle-tile={String(piece.index + 1).padStart(2, '0')}
                    data-puzzle-piece="interlocking"
                    d={piece.path}
                    fill="#060608"
                    stroke="#F5F3EF"
                    strokeOpacity={0.08}
                    strokeWidth={0.95}
                    strokeLinejoin="round"
                    style={{
                      transformOrigin: `${piece.centerX}px ${piece.centerY}px`,
                    }}
                  />
                ))}
              </svg>
            </div>

            {/* Layer 3: Foreground 24-Swatch Specimen Board Dismantling Organically */}
            <div ref={boardLayerRef} className="relative z-20 w-full h-full">
              {renderSpecimenBoard(true)}
            </div>
          </div>
        </section>

        <MaterialModal
          swatch={selectedSwatch}
          onClose={handleCloseModal}
          triggerElement={triggerElRef.current}
        />
      </>
    );
  }

  return (
    <>
      <section
        ref={stageRef}
        id="material-table"
        data-testid="section-material-table"
        className={`relative z-20 w-full text-[#F5F3EF] ${
          continuousAboutTransition ? 'bg-black pt-20 pb-10' : 'bg-transparent pt-24 sm:pt-36 pb-20 sm:pb-36'
        }`}
      >
        {renderSpecimenBoard(false)}
      </section>

      {continuousAboutTransition && <AboutSection immediateReveal={true} />}

      <MaterialModal
        swatch={selectedSwatch}
        onClose={handleCloseModal}
        triggerElement={triggerElRef.current}
      />
    </>
  );
}
