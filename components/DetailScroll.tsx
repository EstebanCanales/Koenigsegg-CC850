'use client';
import { useEffect, useRef, useState } from 'react';
import {
  createFrameLoader,
  detectFrameFormat,
  frameUrl,
  pickFrameSize,
  type FrameLoader,
} from './frameLoader';

interface DetailScrollProps {
  /** Carpeta de la secuencia, por ejemplo /frames/video2 (con subcarpetas lg y sm). */
  path: string;
  startFrame: number;
  endFrame: number;
  height?: string;
  dynamicTitles?: string[];
  subtitle?: string;
}

export default function DetailScroll({
  path,
  startFrame,
  endFrame,
  height = '400vh',
  dynamicTitles,
  subtitle,
}: DetailScrollProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const loaderRef = useRef<FrameLoader | null>(null);
  const redrawRef = useRef<(() => void) | null>(null);
  const [isPrimed, setIsPrimed] = useState(false);
  const [currentTitleIdx, setCurrentTitleIdx] = useState(0);

  const totalFrames = endFrame - startFrame + 1;

  useEffect(() => {
    setIsPrimed(false);
    let cancelled = false;
    let loader: FrameLoader | null = null;

    detectFrameFormat().then((format) => {
      if (cancelled) return;
      const size = pickFrameSize();
      loader = createFrameLoader({
        count: totalFrames,
        urlFor: (index) => frameUrl(path, size, format, startFrame + index),
        onLoad: (index) => {
          if (index === 0) setIsPrimed(true);
          redrawRef.current?.();
        },
      });
      loaderRef.current = loader;
    });

    return () => {
      cancelled = true;
      loader?.destroy();
      loaderRef.current = null;
    };
  }, [path, startFrame, totalFrames]);

  useEffect(() => {
    if (!isPrimed) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    const loader = loaderRef.current;
    const firstFrame = loader?.get(0);
    if (!canvas || !container || !loader || !firstFrame) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = firstFrame.naturalWidth;
    canvas.height = firstFrame.naturalHeight;

    let isActive = false;
    let ticking = false;
    let renderedFrame = -1;

    const render = () => {
      const rect = container.getBoundingClientRect();
      const windowH = window.innerHeight;

      let progress = -rect.top / Math.max(1, rect.height - windowH);
      progress = Math.max(0, Math.min(1, progress));

      if (dynamicTitles && dynamicTitles.length > 0) {
        const idx = Math.min(Math.floor(progress * dynamicTitles.length), dynamicTitles.length - 1);
        setCurrentTitleIdx((prev) => (prev === idx ? prev : idx));
      }

      const targetFrame = Math.min(Math.floor(progress * (totalFrames - 1)), totalFrames - 1);
      loader.setFocus(targetFrame);

      const frameToDraw = loader.nearestLoaded(targetFrame);
      const frame = loader.get(frameToDraw);
      if (frame && frameToDraw !== renderedFrame) {
        renderedFrame = frameToDraw;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
      }
    };

    const onScroll = () => {
      if (!isActive || ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        render();
        ticking = false;
      });
    };

    const onResize = () => {
      if (!isActive) return;
      render();
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isActive = Boolean(entry?.isIntersecting);
        if (isActive) {
          render();
        }
      },
      { rootMargin: '350px 0px 350px 0px' },
    );

    observer.observe(container);

    // Esta secuencia está más abajo: empieza a bajar el resto de frames
    // cuando la sección se acerca, para no competir con el hero.
    const fillObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          loader.fill();
          fillObserver.disconnect();
        }
      },
      { rootMargin: '200% 0px 200% 0px' },
    );
    fillObserver.observe(container);

    render();

    redrawRef.current = onScroll;
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    return () => {
      redrawRef.current = null;
      fillObserver.disconnect();
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [isPrimed, path, startFrame, totalFrames, dynamicTitles]);

  return (
    <div ref={containerRef} className="relative w-full bg-[#F3F4F3]" style={{ height }}>
      <div className="sticky top-0 w-full h-screen flex items-center justify-center overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 z-0 w-full h-full object-cover mix-blend-multiply"></canvas>

        <div className="absolute inset-0 z-20 p-12 md:p-24 pointer-events-none flex flex-col justify-start">
          {subtitle && (
            <p className="text-[11px] tracking-[0.4em] uppercase font-bold opacity-40 mb-4">{subtitle}</p>
          )}

          <div className="relative h-32 overflow-hidden">
            {dynamicTitles?.map((title, index) => (
              <h4
                key={title}
                className={`absolute top-0 left-0 text-5xl md:text-8xl italic leading-none transition-all duration-1000 ease-in-out transform ${
                  index === currentTitleIdx
                    ? 'opacity-90 translate-y-0'
                    : index < currentTitleIdx
                      ? 'opacity-0 -translate-y-8'
                      : 'opacity-0 translate-y-8'
                }`}
              >
                {title}
              </h4>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
