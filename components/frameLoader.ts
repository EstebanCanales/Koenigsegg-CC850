// Carga de frames para las secuencias de scroll.
// Elige un tamaño según la pantalla y la conexión, y descarga los frames
// en segundo plano con pocas descargas a la vez, empezando por los más
// cercanos al frame visible. No borra frames ya cargados, así que al
// subir no se vuelve a descargar nada.

export type FrameSize = 'lg' | 'sm';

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

export function frameUrl(dir: string, size: FrameSize, frameNumber: number): string {
  return `${dir}/${size}/frame_${String(frameNumber).padStart(4, '0')}.webp`;
}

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

  // Siguiente frame a pedir: el más cercano al visible, con preferencia
  // por los que vienen adelante en el scroll.
  const nextIndex = () => {
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < count; i++) {
      if (requested[i]) continue;
      const score = i >= focus ? i - focus : (focus - i) * 2;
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
