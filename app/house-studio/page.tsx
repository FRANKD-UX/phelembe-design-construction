import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { HouseStudio } from "../../components/house-studio";
import { SiteHeader } from "../../components/site-header";
import { SiteFooter } from "../../components/site-footer";
import { home } from "../../lib/site";

export const metadata: Metadata = { title: "House Studio", description: "Configure and visualise a conceptual house in 3D, floor plan and exploded views." };

export default function StudioPage() {
  return <>
    <SiteHeader onStudio />
    <main id="main" className="shell studio-page">
      <a href={home} className="text-link studio-back"><ArrowLeft aria-hidden size={16} /> Back to home</a>
      <h1>House Studio</h1>
      <p>Explore a home concept in 3D, plan and exploded views.</p>
      <HouseStudio />
      <p className="studio-disclaimer">For conceptual visualisation. The studio does not produce approved construction drawings.</p>
    </main>
    <SiteFooter />
  </>;
}
