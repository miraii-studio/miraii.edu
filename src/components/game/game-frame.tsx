"use client";

import { useRef } from "react";

/** Kontainer iframe 16:9 responsif untuk game Unity WebGL, dengan tombol layar penuh. */
export function GameFrame({ url, title }: { url: string; title: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div>
      <div ref={ref} className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
        <iframe
          src={url}
          title={title}
          className="absolute inset-0 h-full w-full"
          loading="lazy"
          allow="fullscreen; autoplay; gamepad; clipboard-write"
          allowFullScreen
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-forms"
        />
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
        <span>Jika game tidak tampil, pastikan hosting mengizinkan embed (iframe).</span>
        <button type="button" className="btn-secondary" onClick={() => ref.current?.requestFullscreen?.()}>
          Layar penuh
        </button>
      </div>
    </div>
  );
}
