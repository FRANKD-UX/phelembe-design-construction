"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { ArrowRight, Pause, Play, PlayCircle } from "lucide-react";
import { asset } from "../lib/site";

const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribe(callback: () => void) {
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

export function Hero() {
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia(motionQuery).matches, () => false);
  const [override, setOverride] = useState<boolean>();
  const [sequence, setSequence] = useState(0);
  const playing = override ?? !reduced;
  const still = reduced && override === undefined;

  function replay() {
    setSequence((value) => value + 1);
    setOverride(true);
  }

  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-media">
      <div className="hero-layers" aria-hidden="true" data-still={still ? true : undefined} data-motion-opt-in={override !== undefined ? true : undefined}>
        <Image src={asset("hero/wireframe-residence.webp")} alt="" fill preload sizes="100vw" />
        <div key={sequence} className="hero-reveal" data-playing={playing}>
          <Image src={asset("hero/finished-residence.webp")} alt="" fill preload sizes="100vw" />
        </div>
      </div>
    </div>
    <div className="shell hero-inner">
      <div className="hero-copy">
        <p className="eyebrow">Architecture / Design / Construction</p>
        <h1 id="hero-title">From the first line.<br />To the <em>last brick.</em></h1>
        <p className="hero-tagline">Building dreams into reality.</p>
        <p className="hero-description">House plans and residential construction in Mbombela, Mpumalanga.</p>
        <div className="actions">
          <a className="button primary" href="#projects">Explore Our Projects <ArrowRight aria-hidden size={17} /></a>
          <button className="button outline" onClick={replay}><PlayCircle aria-hidden size={18} /> Watch the Process</button>
        </div>
      </div>
    </div>
    <div className="hero-caption">
      <span>Illustrative concept</span>
      <button type="button" onClick={() => setOverride(!playing)} aria-label={playing ? "Pause hero animation" : "Play hero animation"}>
        {playing ? <Pause aria-hidden size={16} /> : <Play aria-hidden size={16} />}
      </button>
    </div>
  </section>;
}
