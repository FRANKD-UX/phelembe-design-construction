import Image from "next/image";
import { ArrowRight, Box, ChevronRight, DraftingCompass, House, Layers3, MapPin, Ruler } from "lucide-react";
import { SiteHeader } from "../components/site-header";
import { SiteFooter } from "../components/site-footer";
import { Hero } from "../components/hero";
import { Gallery } from "../components/gallery";
import { WhatsApp } from "../components/brand-icons";
import { asset, quote, studio, whatsapp } from "../lib/site";

const services = [
  { id: "architecture", title: "Architectural Design", icon: DraftingCompass, image: "architectural-drafting.webp",
    alt: "Illustrative house plans laid out on a timber drafting desk",
    copy: "House plans shaped around your site, your household and the way you want to live.", action: "Discuss your house plans" },
  { id: "construction", title: "Residential Construction", icon: House, image: "construction-site.webp",
    alt: "Illustration of a residential brick structure under construction",
    copy: "Residential construction that takes your home from drawings to built form.", action: "Discuss your build" },
];

const concepts = [
  { image: "concepts/luxury-residence.webp", title: "Contemporary Residence", alt: "Two-storey home with timber screens overlooking a pool" },
  { image: "concepts/family-home.webp", title: "Family Home", alt: "Single-storey home with a pitched roof and stone entry" },
  { image: "concepts/multi-unit.webp", title: "Multi-Unit Living", alt: "A row of contemporary townhouses with timber screens" },
].map((entry) => ({ ...entry, credit: "Illustrative design concept" }));

const process = [
  { icon: Ruler, title: "Concept & Design", copy: "Translate your ideas into a house plan." },
  { icon: Layers3, title: "Build & Construct", copy: "Bring the design into built form." },
  { icon: House, title: "Move In", copy: "Make the finished space your own." },
];

export default function HomePage() {
  return <>
    <SiteHeader />
    <main id="main">
      <Hero />
      <section id="about" className="process" aria-label="About Phelembe and the design-to-build process">
        <ol className="shell process-list">
          {process.map(({ icon: Icon, title, copy }, i) => <li key={title}>
            <Icon aria-hidden className="process-icon" strokeWidth={1.25} />
            <div><h2>{title}</h2><p>{copy}</p></div>
            {i < process.length - 1 && <ChevronRight aria-hidden className="process-arrow" size={19} />}
          </li>)}
        </ol>
      </section>
      <section className="shell section services" aria-labelledby="services-title">
        <div className="section-heading">
          <h2 id="services-title">What We Do</h2>
          <p>House plans and home building in Mbombela.</p>
        </div>
        <div className="services-grid">
          {services.map(({ id, title, icon: Icon, image, alt, copy, action }) => <article className="service" id={id} key={id}>
            <div className="service-copy">
              <Icon size={26} strokeWidth={1.4} aria-hidden />
              <h3>{title}</h3><p>{copy}</p>
              <a href={whatsapp(`Hello Phelembe Design & Construction, I’d like to discuss ${id === "architecture" ? "house plans" : "residential construction"}.`)} className="text-link">{action} <ArrowRight size={15} aria-hidden /></a>
            </div>
            <div className="service-image"><Image src={asset(`services/${image}`)} alt={alt} fill sizes="(max-width: 700px) 40vw, 24vw" /></div>
          </article>)}
        </div>
      </section>
      <section className="shell" aria-labelledby="studio-title">
        <div className="studio-feature">
          <div className="feature-copy">
            <p className="eyebrow">Interactive home configurator</p>
            <h2 id="studio-title">The House Studio</h2>
            <p>Shape a home concept around your needs. Change the layout, roof and finishes, then see how they work together.</p>
            <ul className="feature-modes">
              <li><Box aria-hidden /> 3D model</li><li><Ruler aria-hidden /> Floor plan</li><li><Layers3 aria-hidden /> Exploded view</li>
            </ul>
            <a className="button primary" href={studio}>Open House Studio <ArrowRight size={17} aria-hidden /></a>
          </div>
          <div className="feature-image"><Image src={asset("studio/studio-feature.webp")} alt="Illustrative architectural model blending a rendered home and wireframe" fill sizes="(max-width: 700px) 100vw, 58vw" /></div>
        </div>
      </section>
      <section id="projects" className="shell section" aria-labelledby="projects-title">
        <div className="section-heading">
          <h2 id="projects-title">Architectural Design Concepts</h2>
          <p>Explore three approaches to residential design.</p>
        </div>
        <Gallery items={concepts} />
      </section>
      <section id="contact" className="consultation">
        <div className="shell consultation-inner">
          <div>
            <p className="eyebrow"><MapPin size={16} aria-hidden /> Mbombela, Mpumalanga</p>
            <h2>Ready to build your dream home?</h2>
            <p>Tell us what you have in mind for your house plans or home build.</p>
          </div>
          <a className="button whatsapp" href={quote}><WhatsApp /> Request a Consultation</a>
        </div>
      </section>
    </main>
    <SiteFooter />
  </>;
}
