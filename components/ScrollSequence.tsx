'use client';
import { useEffect, useRef, useState } from 'react';
import {
  createFrameLoader,
  detectFrameFormat,
  frameUrl,
  pickFrameSize,
  type FrameLoader,
} from './frameLoader';

const FRAME_COUNT = 233;
const FRAME_DIR = '/frames/video1';

export default function ScrollSequence() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const loaderRef = useRef<FrameLoader | null>(null);
  const redrawRef = useRef<(() => void) | null>(null);
  const [isPrimed, setIsPrimed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let loader: FrameLoader | null = null;

    detectFrameFormat().then((format) => {
      if (cancelled) return;
      const size = pickFrameSize();
      loader = createFrameLoader({
        count: FRAME_COUNT,
        urlFor: (index) => frameUrl(FRAME_DIR, size, format, index + 1),
        onLoad: (index) => {
          if (index === 0) setIsPrimed(true);
          // Si llega un frame que faltaba, se vuelve a dibujar sin esperar al scroll.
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
  }, []);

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
    let currentFrame = -1;

    const render = () => {
      const scrollY = window.scrollY;
      const windowH = window.innerHeight;
      const rect = container.getBoundingClientRect();
      const sectionTop = rect.top + scrollY;
      const sectionScrollSpan = Math.max(1, rect.height - windowH);

      let progress = (scrollY - sectionTop) / sectionScrollSpan;
      progress = Math.max(0, Math.min(1, progress));

      const ANIMATION_END = 0.85;
      const animProgress = Math.min(progress / ANIMATION_END, 1);
      const targetFrame = Math.min(Math.floor(animProgress * FRAME_COUNT), FRAME_COUNT - 1);

      loader.setFocus(targetFrame);

      const frameToDraw = loader.nearestLoaded(targetFrame);
      const frame = loader.get(frameToDraw);
      if (frame && currentFrame !== frameToDraw) {
        currentFrame = frameToDraw;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
      }

      const FADE_START = 0.94;
      let opacity = 1;
      if (progress > FADE_START) {
        opacity = 1 - (progress - FADE_START) / (1 - FADE_START);
      }
      canvas.style.opacity = opacity.toString();

      const t1 = document.getElementById('title-1');
      const t2 = document.getElementById('title-2');
      const t3 = document.getElementById('title-3');

      if (t1) {
        let t1Opacity = 1;
        if (animProgress > 0.2) t1Opacity = 1 - (animProgress - 0.2) / 0.1;
        t1.style.opacity = Math.max(0, t1Opacity).toString();
      }

      if (t2) {
        let t2Opacity = 0;
        if (animProgress > 0.35 && animProgress < 0.65) {
          t2Opacity = Math.min((animProgress - 0.35) / 0.1, 1);
          if (animProgress > 0.55) t2Opacity = 1 - (animProgress - 0.55) / 0.1;
        }
        t2.style.opacity = t2Opacity.toString();
      }

      if (t3) {
        const t3Opacity = animProgress > 0.7 ? Math.min((animProgress - 0.7) / 0.15, 1) : 0;
        t3.style.opacity = (t3Opacity * opacity).toString();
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
      { rootMargin: '400px 0px 400px 0px' },
    );

    observer.observe(container);

    // El hero está arriba: se baja toda la secuencia desde ya.
    loader.fill();
    render();

    redrawRef.current = onScroll;
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    return () => {
      redrawRef.current = null;
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [isPrimed]);

  return (
    <div ref={containerRef} className="relative w-full h-[700vh] bg-[#F3F4F3]">
      <div className="sticky top-0 w-full h-screen overflow-hidden flex items-center justify-center">
        <canvas
          ref={canvasRef}
          className={`absolute top-0 left-0 w-full h-full object-contain z-0 mix-blend-multiply transition-opacity duration-1000 ${
            isPrimed ? 'opacity-100' : 'opacity-0'
          }`}
        ></canvas>

        <div className="pointer-events-none absolute inset-y-0 left-0 z-1 w-[22vw] bg-linear-to-r from-[#F3F4F3] via-[#F3F4F3]/50 to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-1 w-[22vw] bg-linear-to-l from-[#F3F4F3] via-[#F3F4F3]/50 to-transparent" />

        <div className="relative z-10 w-full h-full pointer-events-none p-12 md:p-24 text-[#111111]">
          <div id="title-1" className="absolute top-32 left-0 w-full text-center">
            <h1 className="text-4xl md:text-8xl font-serif tracking-tight leading-none mb-4">
              Tactile <span className="italic">Reality.</span>
            </h1>
            <p className="text-[11px] font-serif tracking-[0.4em] uppercase font-bold opacity-40">Engineering Emotion</p>
          </div>

          <div id="title-2" className="absolute top-40 left-12 md:left-24 text-left opacity-0">
            <h2 className="text-3xl md:text-6xl font-serif tracking-tight leading-none mb-4">
              The 50 Year <br />
              <span className="italic text-[0.8em]">Manifesto.</span>
            </h2>
            <p className="text-[11px] font-serif tracking-[0.4em] uppercase font-bold opacity-40">Resurrecting the Manual</p>
          </div>

          <div id="title-3" className="absolute top-1/4 right-12 md:right-24 text-right opacity-0">
            <h2 className="text-4xl md:text-7xl font-serif tracking-tighter text-[#111111] leading-[0.8] mb-8">
              Absolute
              <br />
              <span className="italic">Link.</span>
            </h2>
            <div className="flex flex-col items-end">
              <p className="text-[11px] font-serif tracking-[0.4em] uppercase mb-4 font-bold border-b border-[#111111]/10 pb-2 opacity-40">Ängelholm Sweden</p>
              <p className="text-lg md:text-xl font-serif tracking-tight font-light max-w-xs leading-relaxed italic text-right opacity-60">
                A mechanical masterpiece that possesses a heart, a soul, and a gear lever.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
