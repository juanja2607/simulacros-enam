import React, { useEffect, useState } from 'react';
import { X, ZoomIn } from 'lucide-react';

interface QuestionImageProps {
  src: string;
  alt?: string;
  className?: string;
}

export const QuestionImage: React.FC<QuestionImageProps> = ({
  src,
  alt = 'Imagen clínica de la pregunta',
  className = '',
}) => {
  const [zoomed, setZoomed] = useState(false);

  const resolvedSrc = (() => {
    if (!src.startsWith('/') || src.startsWith('//')) return src;
    const base = import.meta.env.BASE_URL || './';
    return `${base.endsWith('/') ? base : `${base}/`}${src.replace(/^\/+/, '')}`;
  })();

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomed]);

  return (
    <>
      <div className={`mt-4 ${className}`}>
        <button
          type="button"
          onClick={() => setZoomed(true)}
          title="Ampliar imagen"
          className="group relative inline-block max-w-full cursor-zoom-in overflow-hidden rounded-lg border border-slate-200 bg-white p-2 text-left transition-colors hover:border-[#1B3B5F] dark:border-slate-700 dark:hover:border-[#8AB4E8]"
        >
          <img
            src={resolvedSrc}
            alt={alt}
            loading="lazy"
            className="max-h-72 w-auto max-w-full rounded object-contain"
          />
          <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 group-hover:text-[#1B3B5F] dark:text-slate-600 dark:group-hover:text-[#1B3B5F]">
            <ZoomIn className="h-3.5 w-3.5" />
            Clic para ampliar
          </span>
        </button>
      </div>

      {zoomed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de la imagen clínica"
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(ev) => ev.stopPropagation()}
            className="relative max-h-[92vh] max-w-[92vw] overflow-auto rounded-xl border border-slate-700 bg-white p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomed(false)}
              aria-label="Cerrar vista ampliada"
              className="absolute top-2.5 right-2.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={resolvedSrc}
              alt={alt}
              className="max-h-[85vh] w-auto max-w-full rounded object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
};
