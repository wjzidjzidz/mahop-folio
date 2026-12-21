import { PORTFOLIO_ASSETS } from '../data/portfolioAssets';
import { OPTIMIZED_ASSET_VARIANTS } from '../data/optimizedAssetMap';
import type { EnvironmentSceneId, PlanetKind } from './journeyLogic';

type ReadinessListener = (planet: PlanetKind) => void;

const CHAPTER_INDEX_BY_PLANET: Record<PlanetKind, number> = {
  mercury: 0,
  uranus: 1,
  pluto: 2,
  mars: 3,
};

const readyPlanets = new Set<PlanetKind>();
const inFlightPreloads = new Map<PlanetKind, Promise<void>>();
const preloadStartedAt = new Map<PlanetKind, number>();
const listeners = new Set<ReadinessListener>();

let cachedWebpSupport: boolean | null = null;
let cachedAvifSupport: boolean | null = null;
let avifProbePromise: Promise<boolean> | null = null;

function detectWebpSync(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === 'undefined') {
    cachedWebpSupport = false;
    return false;
  }
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    cachedWebpSupport = c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

function detectAvifOnce(): Promise<boolean> {
  if (cachedAvifSupport !== null) return Promise.resolve(cachedAvifSupport);
  if (avifProbePromise) return avifProbePromise;
  if (typeof Image === 'undefined') {
    cachedAvifSupport = false;
    return Promise.resolve(false);
  }
  avifProbePromise = new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => {
      cachedAvifSupport = img.width > 0 && img.height > 0;
      resolve(cachedAvifSupport);
    };
    img.onerror = () => {
      cachedAvifSupport = false;
      resolve(false);
    };
    // Minimal 1x1 lossless AVIF frame
    img.src =
      'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A=';
  });
  return avifProbePromise;
}

function resolvePreferredAssetUrl(src: string, useCompact640: boolean, avifOk: boolean): string {
  const variants = OPTIMIZED_ASSET_VARIANTS[src];
  if (!variants) return src;
  if (avifOk && variants.avif) {
    return useCompact640 && variants.avif640 ? variants.avif640 : variants.avif;
  }
  if (detectWebpSync() && variants.webp) {
    return useCompact640 && variants.webp640 ? variants.webp640 : variants.webp;
  }
  return src;
}

function preloadAndDecodeUrl(url: string): Promise<void> {
  if (typeof Image === 'undefined') return Promise.resolve();
  return new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    };
    img.onerror = finish;
    img.src = url;
    if (img.complete) {
      if (typeof img.decode === 'function') {
        img.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    }
  });
}

function notifyReady(planet: PlanetKind) {
  if (readyPlanets.has(planet)) return;
  readyPlanets.add(planet);
  listeners.forEach((cb) => cb(planet));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mahop:planet-ready', { detail: planet }));
  }
}

/**
 * Progressively preloads & decodes a planetary chapter's primary visual plates & cutouts
 * shortly before they enter view so cross-dissolves never show half-decoded frames.
 */
export function preloadPlanetAssets(planet: PlanetKind): Promise<void> {
  if (readyPlanets.has(planet)) return Promise.resolve();
  const existing = inFlightPreloads.get(planet);
  if (existing) return existing;

  preloadStartedAt.set(planet, typeof performance !== 'undefined' ? performance.now() : Date.now());

  const chapter = PORTFOLIO_ASSETS.letoile.chapters[CHAPTER_INDEX_BY_PLANET[planet]];
  if (!chapter) {
    notifyReady(planet);
    return Promise.resolve();
  }

  const useCompact640 = typeof window !== 'undefined' && window.innerWidth <= 767;
  // Priority 1: main planetary plate + first two cutouts (must decode before reveal)
  const primaryAssets = [chapter.plate, ...chapter.models.slice(0, 2)];
  // Priority 2: remaining lookbook model, illustration, and knit swatches
  const secondaryAssets = [...chapter.models.slice(2), chapter.illustration, ...chapter.swatches];

  const task = (async () => {
    const avifOk = await detectAvifOnce();
    const primaryPromise = Promise.all(
      primaryAssets.map((a) => preloadAndDecodeUrl(resolvePreferredAssetUrl(a.src, useCompact640, avifOk)))
    );
    // Bounded failsafe timeout so slow/offline networks never stall navigation
    await Promise.race([
      primaryPromise,
      new Promise<void>((resolve) => {
        setTimeout(resolve, 650);
      }),
    ]);
    notifyReady(planet);

    // Quietly warm secondary chapter assets right behind primary decode
    secondaryAssets.forEach((a) => {
      void preloadAndDecodeUrl(resolvePreferredAssetUrl(a.src, useCompact640, avifOk));
    });
  })();

  inFlightPreloads.set(planet, task);
  return task;
}

/**
 * Triggers non-blocking lookahead preloading for the active scene's immediate planetary neighbors.
 */
export function preloadAdjacentPlanets(sceneId: EnvironmentSceneId): void {
  switch (sceneId) {
    case 'letoile-overview':
      void preloadPlanetAssets('mercury');
      break;
    case 'mercury':
      void preloadPlanetAssets('mercury');
      void preloadPlanetAssets('uranus');
      break;
    case 'uranus':
      void preloadPlanetAssets('uranus');
      void preloadPlanetAssets('pluto');
      void preloadPlanetAssets('mercury');
      break;
    case 'pluto':
      void preloadPlanetAssets('pluto');
      void preloadPlanetAssets('mars');
      void preloadPlanetAssets('uranus');
      break;
    case 'mars':
      void preloadPlanetAssets('mars');
      void preloadPlanetAssets('pluto');
      break;
    default:
      break;
  }
}

/**
 * Checks whether a planet's primary assets are decoded (or if preload hasn't stalled beyond safety cap).
 * If not yet triggered, triggers lookahead preload immediately and returns false until ready/timeout.
 */
export function isPlanetAssetsReady(planet: PlanetKind): boolean {
  if (readyPlanets.has(planet)) return true;
  const started = preloadStartedAt.get(planet);
  if (started !== undefined) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - started >= 650) {
      notifyReady(planet);
      return true;
    }
    return false;
  }
  void preloadPlanetAssets(planet);
  return false;
}

export function subscribePlanetReadiness(listener: ReadinessListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
