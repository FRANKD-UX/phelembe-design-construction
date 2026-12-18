import { type Furniture } from "./document";
import { furnitureQuad, furnitureTransform } from "./furniture";

type Form = "bed" | "cabinet" | "sofa" | "corner sofa" | "table" | "chair" | "appliance" | "counter" | "sink" | "bath" | "shower" | "toilet" | "shelves" | "vehicle";
export type CatalogueEntry = { id: string; name: string; width: number; depth: number; height: number; form: Form };
const entry = (id: string, name: string, width: number, depth: number, height: number, form: Form): CatalogueEntry => ({ id, name, width, depth, height, form });
export const catalogue = [
  { category: "Bedroom", objects: [entry("single-bed", "Single bed", 990, 1990, 850, "bed"), entry("double-bed", "Double bed", 1440, 1990, 950, "bed"), entry("queen-bed", "Queen bed", 1600, 2130, 970, "bed"), entry("king-bed", "King bed", 1900, 2130, 1050, "bed"), entry("bedside-table", "Bedside table", 470, 420, 530, "cabinet"), entry("wardrobe", "Wardrobe", 1450, 610, 2050, "cabinet"), entry("dresser", "Dresser", 1050, 500, 875, "cabinet")] },
  { category: "Living room", objects: [entry("two-seater", "Two-seater sofa", 1580, 920, 850, "sofa"), entry("three-seater", "Three-seater sofa", 2070, 940, 850, "sofa"), entry("corner-sofa", "L-shaped sofa", 2560, 1720, 890, "corner sofa"), entry("armchair", "Armchair", 880, 860, 960, "sofa"), entry("coffee-table", "Coffee table", 1050, 590, 410, "table"), entry("tv-unit", "TV unit", 1600, 420, 560, "cabinet")] },
  { category: "Kitchen", objects: [entry("base-cabinets", "Base cabinets", 1200, 600, 900, "counter"), entry("wall-cabinets", "Wall cabinets", 1200, 340, 680, "cabinet"), entry("kitchen-island", "Kitchen island", 1700, 930, 940, "counter"), entry("refrigerator", "Refrigerator", 780, 690, 1770, "appliance"), entry("stove", "Stove", 600, 640, 910, "appliance"), entry("oven", "Oven", 600, 590, 615, "appliance"), entry("sink", "Sink cabinet", 960, 630, 900, "sink"), entry("countertops", "Countertops", 1650, 620, 920, "table")] },
  { category: "Dining", objects: [entry("dining-table", "Dining table", 1640, 960, 760, "table"), entry("dining-chair", "Dining chair", 480, 550, 920, "chair")] },
  { category: "Bathroom", objects: [entry("toilet", "Toilet", 430, 720, 815, "toilet"), entry("basin", "Basin", 575, 450, 850, "sink"), entry("bathtub", "Bathtub", 790, 1690, 570, "bath"), entry("shower", "Shower", 930, 930, 2050, "shower"), entry("vanity", "Vanity", 960, 490, 880, "sink")] },
  { category: "Office", objects: [entry("desk", "Desk", 1460, 720, 750, "table"), entry("office-chair", "Office chair", 630, 640, 1030, "chair"), entry("bookshelf", "Bookshelf", 930, 390, 1780, "shelves")] },
  { category: "Garage", objects: [entry("vehicle", "Conceptual vehicle", 1830, 4500, 1470, "vehicle"), entry("workbench", "Workbench", 1630, 690, 940, "table"), entry("storage-cabinet", "Storage cabinet", 960, 510, 1770, "cabinet")] },
];
const byId = new Map(catalogue.flatMap(({ objects }) => objects.map((object) => [object.id, object])));
export const catalogueObject = (id: string) => byId.get(id);

/** Normalized architectural props. Dimensions remain fully defined by the document. */
export function furnitureSolids(item: Furniture) {
  const shape = catalogueObject(item.catalogueId)?.form;
  const origin = furnitureTransform(item);
  const solids: { polygon: ReturnType<typeof furnitureQuad>; material: string; base: number; top: number }[] = [];
  const floor = item.catalogueId === "wall-cabinets" ? 1450 : 15;
  const main = item.material;
  function box(x: number, y: number, w: number, d: number, low: number, high: number, material = main) {
    solids.push({ polygon: furnitureQuad(origin, (x - .5) * item.width, (y - .5) * item.depth, (x + w - .5) * item.width, (y + d - .5) * item.depth),
      base: floor + low * item.height, top: floor + high * item.height, material });
  }
  function legs(height: number, span = .13) {
    for (const x of [.05, .95 - span]) for (const y of [.06, .94 - span]) box(x, y, span, span, 0, height, "timber");
  }
  switch (shape) {
    case "bed":
      box(0, .075, 1, .925, 0, .3); box(.035, .12, .93, .85, .3, .53, "plaster"); box(0, 0, 1, .075, 0, 1);
      box(.12, .145, .76, .18, .53, .63, "paint"); box(.055, .415, .89, .54, .53, .615); break;
    case "sofa": case "corner sofa": {
      const span = shape === "corner sofa" ? .56 : 1;
      box(0, 0, 1, span, 0, .34); box(.14, .13 * span, .72, .75 * span, .34, .51);
      box(0, 0, 1, .17 * span, .34, 1); box(0, .17 * span, .14, .83 * span, .34, .72); box(.86, .17 * span, .14, .83 * span, .34, .72);
      if (span < 1) { box(.65, span, .35, 1 - span, 0, .34); box(.66, span, .33, .975 - span, .34, .51); }
      break;
    }
    case "table": legs(.87); box(0, 0, 1, 1, .87, 1); break;
    case "chair": legs(.46, .1); box(0, 0, 1, 1, .46, .55); box(.08, .025, .84, .14, .55, 1); break;
    case "counter": case "sink":
      box(.025, 0, .95, .94, 0, shape === "sink" ? .78 : .9);
      if (shape === "sink") {
        box(0, 0, .23, 1, .78, .89, "stone"); box(.77, 0, .23, 1, .78, .89, "stone");
        box(.23, 0, .54, .18, .78, .89, "stone"); box(.23, .82, .54, .18, .78, .89, "stone");
        box(.23, .18, .54, .64, .78, .805, "metal"); box(.48, .06, .035, .095, .89, 1, "metal");
      } else box(0, 0, 1, 1, .9, 1, "stone");
      break;
    case "bath":
      box(0, 0, 1, 1, 0, .19, "plaster");
      box(0, 0, .12, 1, .19, 1); box(.88, 0, .12, 1, .19, 1); box(.12, 0, .76, .13, .19, 1); box(.12, .87, .76, .13, .19, 1); break;
    case "shower":
      box(0, 0, 1, 1, 0, .04); box(0, 0, .033, 1, .04, 1, "glass"); box(.033, 0, .967, .033, .04, 1, "glass");
      box(.96, 0, .04, .72, .04, 1, "glass"); break;
    case "toilet":
      box(.19, .4, .62, .4, 0, .38, "plaster"); box(.09, .28, .82, .67, .38, .55, "paint"); box(.08, 0, .84, .27, 0, 1); break;
    case "shelves":
      box(0, 0, .075, 1, 0, 1); box(.925, 0, .075, 1, 0, 1);
      for (const height of [0, .23, .48, .73, .95]) box(.075, 0, .85, 1, height, height + .05);
      break;
    case "vehicle":
      box(.06, 0, .88, 1, .15, .58); box(.15, .25, .7, .51, .58, .92, "glass"); box(.16, .31, .68, .39, .92, 1);
      for (const x of [0, .87]) for (const y of [.15, .73]) box(x, y, .13, .15, 0, .43, "metal");
      break;
    case "appliance":
      box(.025, 0, .95, .95, 0, 1); box(.065, .95, .87, .05, .07, .9, "metal"); box(.65, .96, .22, .04, .9, .96, "glass"); break;
    default:
      box(.035, 0, .93, .94, 0, .94); box(0, 0, 1, 1, .94, 1); box(.08, .94, .41, .035, .07, .91); box(.51, .94, .41, .035, .07, .91);
      box(.39, .975, .065, .025, .53, .66, "metal"); box(.545, .975, .065, .025, .53, .66, "metal");
  }
  return solids;
}
