import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/playfair-display/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Phelembe Design & Construction | Mbombela", template: "%s | Phelembe Design & Construction" },
  description: "House plan design and residential construction in Mbombela, Mpumalanga.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-ZA"><body><a className="skip-link" href="#main">Skip to content</a>{children}</body></html>;
}
