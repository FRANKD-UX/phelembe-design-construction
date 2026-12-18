"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { home, navigation, quote } from "../lib/site";
import { WhatsApp } from "./brand-icons";

export function Wordmark() {
  return <Link className="wordmark" href="/" aria-label="Phelembe Design & Construction home">
    <span>Phelembe</span><small>Design &amp; Construction</small>
  </Link>;
}

export function SiteHeader({ onStudio = false }: { onStudio?: boolean }) {
  const [open, setOpen] = useState(false);
  return <header className="site-header">
    <div className="shell header-inner">
      <Wordmark />
      <button className="menu-toggle" type="button" aria-expanded={open} aria-controls="main-nav"
        aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>
        {open ? <X aria-hidden /> : <Menu aria-hidden />}
      </button>
      <nav id="main-nav" aria-label="Main navigation" data-open={open} onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          document.querySelector<HTMLButtonElement>(".menu-toggle")?.focus();
        }
      }}>
        {navigation.map(([label, href]) => <a key={label} href={href} onClick={() => setOpen(false)}
          aria-current={(!onStudio && href === home) || (onStudio && label === "House Studio") ? "page" : undefined}>{label}</a>)}
      </nav>
      <a className="button whatsapp header-quote" href={quote}><WhatsApp /> <span>Get a Quote</span></a>
    </div>
  </header>;
}
