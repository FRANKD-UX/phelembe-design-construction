import { MapPin } from "lucide-react";
import { quote, tiktok } from "../lib/site";
import { TikTok, WhatsApp } from "./brand-icons";
import { Wordmark } from "./site-header";

export function SiteFooter() {
  return <footer className="site-footer">
    <div className="shell footer-inner">
      <Wordmark />
      <span><MapPin aria-hidden size={19} /> Mbombela, Mpumalanga</span>
      <a href={quote}><WhatsApp /> 072 089 0679</a>
      <a href={tiktok}><TikTok /> <span>@phelembearchitect</span></a>
    </div>
  </footer>;
}
