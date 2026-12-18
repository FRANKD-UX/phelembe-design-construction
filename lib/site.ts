export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const asset = (path: string) => `${basePath}/assets/${path}`;
export const home = `${basePath}/`;
export const studio = `${home}house-studio/`;
export const whatsapp = (message: string) =>
  `https://wa.me/27720890679?text=${encodeURIComponent(message)}`;
export const quote = whatsapp("Hello Phelembe Design & Construction, I’d like to discuss a quotation for my home.");
export const tiktok = "https://www.tiktok.com/@phelembearchitect";

export const navigation = [
  ["Home", home],
  ["About", `${home}#about`],
  ["Architecture", `${home}#architecture`],
  ["Construction", `${home}#construction`],
  ["Projects", `${home}#projects`],
  ["House Studio", studio],
  ["Contact", `${home}#contact`],
] as const;
