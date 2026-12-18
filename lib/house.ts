export const finishes = {
  Plaster: { wall: "#ded0bf", trim: "#58382d" },
  Brick: { wall: "#a36c52", trim: "#653e31" },
  Stone: { wall: "#a99a8c", trim: "#5b5149" },
  Timber: { wall: "#91715a", trim: "#524036" },
};

export type HouseConfig = {
  bedrooms: 2 | 3 | 4 | 5;
  storeys: 1 | 2;
  roof: "Flat" | "Pitched";
  finish: keyof typeof finishes;
  lighting: "Day" | "Night";
};

export const initialConfig: HouseConfig = { bedrooms: 3, storeys: 1, roof: "Flat", finish: "Plaster", lighting: "Day" };
export const floorHeight = 3.15;

export type Room = { name: string; kind: "bed" | "living" | "service" | "hall"; x: number; z: number; width: number; depth: number };

export function houseModel(config: HouseConfig) {
  const groundBeds = config.storeys === 1 ? config.bedrooms : 1;
  const upperBeds = config.bedrooms - groundBeds;
  const depth = 9.2;
  const width = Math.max(9.8, Math.max(groundBeds, upperBeds) * 2.95 + .45);
  const floors = Array.from({ length: config.storeys }, (_, index) => {
    const count = index === 0 ? groundBeds : upperBeds;
    const bedroomWidth = width / Math.max(2, count);
    const rooms: Room[] = Array.from({ length: count }, (_, position) => ({
      name: `Bedroom ${(index === 0 ? 1 : groundBeds + 1) + position}`,
      kind: "bed",
      x: position * bedroomWidth,
      z: 0,
      width: bedroomWidth,
      depth: 3.65,
    }));

    if (count === 1) rooms.push({ name: "Kitchen", kind: "living", x: bedroomWidth, z: 0, width: bedroomWidth, depth: 3.65 });

    const sideWidth = Math.max(3.1, width * .31);
    rooms.push(
      { name: "Hall", kind: "hall", x: 0, z: 3.65, width, depth: 1.35 },
      { name: index === 0 ? "Living & dining" : "Family lounge", kind: "living", x: 0, z: 5, width: width - sideWidth, depth: depth - 5 },
      { name: "Bath", kind: "service", x: width - sideWidth, z: 5, width: sideWidth, depth: 1.95 },
      { name: config.storeys === 2 ? "Stairs" : "Entry", kind: "service", x: width - sideWidth, z: 6.95, width: sideWidth, depth: depth - 6.95 },
    );

    return { name: index ? "Upper floor" : "Ground floor", rooms };
  });

  return { ...config, width, depth, floors };
}

export type HouseModel = ReturnType<typeof houseModel>;

export function quoteMessage(config: HouseConfig) {
  return [
    "Hello Phelembe Design & Construction, I’d like a quotation for this House Studio concept.",
    "",
    `Bedrooms: ${config.bedrooms}`,
    `Storeys: ${config.storeys}`,
    `Roof: ${config.roof}`,
    `Exterior finish: ${config.finish}`,
    `Lighting preview: ${config.lighting}`,
  ].join("\n");
}
