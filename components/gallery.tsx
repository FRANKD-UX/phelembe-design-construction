"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Maximize2, X } from "lucide-react";
import { asset } from "../lib/site";

export type GalleryItem = { image: string; title: string; alt: string; credit: string };

export function Gallery({ items }: { items: GalleryItem[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const active = items[index];

  function step(by: number) {
    setIndex((current) => (current + by + items.length) % items.length);
  }

  return <>
    <div className="gallery-grid">
      {items.map((item, i) => <figure key={item.image}>
        <button className="gallery-image" aria-label={`Enlarge ${item.title}`} onClick={(event) => {
          trigger.current = event.currentTarget;
          setIndex(i);
          dialog.current?.showModal();
        }}>
          <Image src={asset(item.image)} alt={item.alt} fill sizes="(max-width: 680px) 100vw, 33vw" />
          <span><Maximize2 aria-hidden size={17} /></span>
        </button>
        <figcaption><h3>{item.title}</h3><p>{item.credit}</p></figcaption>
      </figure>)}
    </div>
    <dialog ref={dialog} className="lightbox" aria-labelledby="lightbox-title" onClose={() => trigger.current?.focus()}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") step(1);
        if (event.key === "ArrowLeft") step(-1);
      }}>
      <div className="lightbox-panel">
        <button className="icon-button lightbox-close" aria-label="Close image" autoFocus onClick={() => dialog.current?.close()}><X aria-hidden /></button>
        {active && <>
          <div className="lightbox-image"><Image src={asset(active.image)} alt={active.alt} fill sizes="90vw" /></div>
          <div className="lightbox-caption">
            <div aria-live="polite"><h3 id="lightbox-title">{active.title}</h3><p>{active.credit}</p></div>
            <div className="actions">
              <button className="icon-button" aria-label="Previous image" onClick={() => step(-1)}><ArrowLeft aria-hidden /></button>
              <button className="icon-button" aria-label="Next image" onClick={() => step(1)}><ArrowRight aria-hidden /></button>
            </div>
          </div>
        </>}
      </div>
    </dialog>
  </>;
}
