"use client";
// The photo grid, and a lightbox built on <dialog> so focus and Escape come for free.
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { mediaSrc } from "@/lib/catalog/media";

export default function Gallery({ keys, title }: { keys: string[]; title: string }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const shots = keys.map((k, i) => ({ k, src: mediaSrc(k), alt: `${title}, photo ${i + 1} of ${keys.length}` }));
  const open = (i: number) => { setAt(i); dlg.current?.showModal(); };
  const step = (d: number) => setAt((a) => (a + d + shots.length) % shots.length);

  useEffect(() => {
    const el = dlg.current;
    if (!el) return;
    const key = (e: KeyboardEvent) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); };
    el.addEventListener("keydown", key);
    return () => el.removeEventListener("keydown", key);
  });

  return (
    <>
      <div className="gallery">
        {shots.slice(0, 5).map((s, i) => (
          <button key={s.k + i} type="button" className={`gallery__cell${i === 0 ? " is-lead" : ""}`} onClick={() => open(i)} aria-label={`Open ${s.alt}`}>
            {s.src
              ? <Image src={s.src} alt="" fill sizes={i === 0 ? "(max-width: 860px) 100vw, 60vw" : "(max-width: 860px) 50vw, 20vw"} priority={i === 0} />
              : <span className="photo__pending"><em>Photo pending</em></span>}
            {i === 4 && shots.length > 5 && <span className="gallery__more nums">+{shots.length - 5}</span>}
          </button>
        ))}
        {shots.some((s) => s.src) && <p className="gallery__note">Sample imagery, generated for this preview. Not a photo of a real property.</p>}
      </div>
      <dialog ref={dlg} className="lightbox" aria-label={`${title} photos`} onClick={(e) => { if (e.target === e.currentTarget) dlg.current?.close(); }}>
        <figure>
          {shots[at].src
            ? <Image src={shots[at].src!} alt={shots[at].alt} fill sizes="100vw" />
            : <span className="photo__pending"><em>Photo pending</em></span>}
          <figcaption className="nums">{at + 1} / {shots.length}</figcaption>
        </figure>
        <button type="button" className="lightbox__nav is-prev" onClick={() => step(-1)} aria-label="Previous photo">‹</button>
        <button type="button" className="lightbox__nav is-next" onClick={() => step(1)} aria-label="Next photo">›</button>
        <button type="button" className="lightbox__close" onClick={() => dlg.current?.close()} aria-label="Close photos">Close</button>
      </dialog>
    </>
  );
}
