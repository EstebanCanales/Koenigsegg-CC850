// Carga de frames para las secuencias de scroll.
// Elige tamaño (pantalla y conexión) y formato (AVIF si el navegador lo
// soporta, si no WebP). Descarga en segundo plano con pocas descargas a la
// vez: primero los frames junto al visible, luego un frame de cada 8, de
// cada 4, de cada 2 y al final el resto. Así con internet lento la
// animación ya se puede recorrer completa mientras se rellenan los huecos.
// No borra frames ya cargados, así que al subir no se descarga nada.

export type FrameSize = 'lg' | 'sm';
export type FrameFormat = 'avif' | 'webp';

// AVIF de 1x1 px: si el navegador lo decodifica, se usa AVIF.
const AVIF_PROBE =
  'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAIQAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAAQAAAAEAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAKW1kYXQSAAoIGAAGiAhoNCAyExlHh4Yhh5555oAAAJBAyRxgimo=';

let formatPromise: Promise<FrameFormat> | null = null;

export function detectFrameFormat(): Promise<FrameFormat> {
  if (typeof window === 'undefined') return Promise.resolve('webp');
  if (!formatPromise) {
    formatPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img.naturalWidth > 0 ? 'avif' : 'webp');
      img.onerror = () => resolve('webp');
      img.src = AVIF_PROBE;
    });
  }
  return formatPromise;
}

type NetworkInfo = { saveData?: boolean; effectiveType?: string };

export function pickFrameSize(): FrameSize {
  if (typeof window === 'undefined') return 'lg';
  const connection = (navigator as Navigator & { connection?: NetworkInfo }).connection;
  const slowNetwork =
    connection?.saveData === true ||
    ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '');
  if (slowNetwork) return 'sm';
  return window.innerWidth < 900 ? 'sm' : 'lg';
}

export function frameUrl(
  dir: string,
  size: FrameSize,
  format: FrameFormat,
  frameNumber: number,
): string {
  return `${dir}/${size}/frame_${String(frameNumber).padStart(4, '0')}.${format}`;
}

// 0 = un frame de cada 8, 1 = de cada 4, 2 = de cada 2, 3 = el resto.
function detailLevel(index: number): number {
  if (index % 8 === 0) return 0;
  if (index % 4 === 0) return 1;
  if (index % 2 === 0) return 2;
  return 3;
}

const NEAR = 6;

interface FrameLoaderOptions {
  count: number;
  urlFor: (index: number) => string;
  onLoad?: (index: number) => void;
  concurrency?: number;
}

export interface FrameLoader {
  get: (index: number) => HTMLImageElement | undefined;
  nearestLoaded: (index: number) => number;
  setFocus: (index: number) => void;
  /** Empieza a bajar toda la secuencia en segundo plano. */
  fill: () => void;
  destroy: () => void;
}

export function createFrameLoader({
  count,
  urlFor,
  onLoad,
  concurrency = 4,
}: FrameLoaderOptions): FrameLoader {
  const images: (HTMLImageElement | undefined)[] = new Array(count);
  const requested = new Uint8Array(count);
  const failures = new Uint8Array(count);
  let inFlight = 0;
  let focus = 0;
  let filling = false;
  let alive = true;

  const load = (index: number) => {
    requested[index] = 1;
    inFlight += 1;
    const img = new Image();
    img.decoding = 'async';
    const done = () => {
      inFlight -= 1;
      if (alive) pump();
    };
    img.onload = () => {
      if (!alive) return;
      images[index] = img;
      onLoad?.(index);
      done();
    };
    img.onerror = () => {
      // Se reintenta un par de veces; después se usa el frame cercano.
      failures[index] += 1;
      if (failures[index] < 3) requested[index] = 0;
      done();
    };
    img.src = urlFor(index);
  };

  // Siguiente frame a pedir: los vecinos del visible van primero; después,
  // de lo grueso a lo fino, y dentro de cada nivel el más cercano (con
  // preferencia por los que vienen adelante en el scroll).
  const nextIndex = () => {
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < count; i++) {
      if (requested[i]) continue;
      const distance = i >= focus ? i - focus : (focus - i) * 2;
      const score = distance <= NEAR ? distance : (detailLevel(i) + 1) * count * 2 + distance;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  };

  const pump = () => {
    while (filling && inFlight < concurrency) {
      const index = nextIndex();
      if (index < 0) return;
      load(index);
    }
  };

  // El primer frame siempre sale primero, solo.
  load(0);

  return {
    get: (index) => images[index],
    nearestLoaded: (target) => {
      if (images[target]) return target;
      for (let offset = 1; offset < count; offset++) {
        const left = target - offset;
        if (left >= 0 && images[left]) return left;
        const right = target + offset;
        if (right < count && images[right]) return right;
      }
      return 0;
    },
    setFocus: (index) => {
      focus = Math.max(0, Math.min(count - 1, index));
      pump();
    },
    fill: () => {
      if (filling) return;
      filling = true;
      pump();
    },
    destroy: () => {
      alive = false;
    },
  };
}
