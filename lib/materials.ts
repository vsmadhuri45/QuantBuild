// Deterministic quantity formulas. The AI reads the photo; these functions do the math,
// so the numbers are reproducible and the assumptions are visible to the user.

export const M3_TO_CFT = 35.3147;
export const CFT_PER_BRASS = 100; // 1 brass = 100 cubic feet (common unit for sand in India)
export const CEMENT_BAG_KG = 50;
export const CEMENT_DENSITY_KG_M3 = 1440;
export const FT_TO_M = 0.3048;

export type LengthUnit = "m" | "ft";

export function toMeters(value: number, unit: LengthUnit): number {
  return unit === "ft" ? value * FT_TO_M : value;
}

// ---------- Masonry units ----------

export type UnitPreset = {
  id: string;
  label: string;
  kind: "brick" | "hollow_block" | "solid_block" | "aac_block";
  lengthMm: number;
  widthMm: number; // thickness of the unit (into the wall)
  heightMm: number;
  jointMm: number;
};

export const UNIT_PRESETS: UnitPreset[] = [
  { id: "brick_modular", label: "Modular brick 190×90×90 mm", kind: "brick", lengthMm: 190, widthMm: 90, heightMm: 90, jointMm: 10 },
  { id: "brick_traditional", label: "Traditional brick 230×110×75 mm (9×4.5×3 in)", kind: "brick", lengthMm: 230, widthMm: 110, heightMm: 75, jointMm: 10 },
  { id: "hollow_8in", label: "Hollow block 8 in (400×200×200 mm)", kind: "hollow_block", lengthMm: 400, widthMm: 200, heightMm: 200, jointMm: 10 },
  { id: "hollow_6in", label: "Hollow block 6 in (400×150×200 mm)", kind: "hollow_block", lengthMm: 400, widthMm: 150, heightMm: 200, jointMm: 10 },
  { id: "hollow_4in", label: "Hollow block 4 in (400×100×200 mm)", kind: "hollow_block", lengthMm: 400, widthMm: 100, heightMm: 200, jointMm: 10 },
  { id: "solid_8in", label: "Solid concrete block 8 in (400×200×200 mm)", kind: "solid_block", lengthMm: 400, widthMm: 200, heightMm: 200, jointMm: 10 },
  { id: "aac_8in", label: "AAC block 600×200×200 mm", kind: "aac_block", lengthMm: 600, widthMm: 200, heightMm: 200, jointMm: 10 },
];

export function presetById(id: string): UnitPreset | undefined {
  return UNIT_PRESETS.find((p) => p.id === id);
}

// ---------- Wall estimate ----------

export type Opening = { label: string; widthM: number; heightM: number; count: number };

export type WallInput = {
  lengthM: number;
  heightM: number;
  thicknessM: number;
  unit: Pick<UnitPreset, "lengthMm" | "widthMm" | "heightMm" | "jointMm" | "kind">;
  openings: Opening[];
  mortarCement: number; // ratio parts, e.g. 1 in 1:6
  mortarSand: number; // e.g. 6 in 1:6
  unitWastagePct: number; // e.g. 5
  plasterSides: 0 | 1 | 2;
  plasterThicknessMm: number; // e.g. 12
  plasterCement: number;
  plasterSand: number;
};

export type WallResult = {
  grossAreaM2: number;
  openingsAreaM2: number;
  netAreaM2: number;
  wallVolumeM3: number;
  wythes: number;
  unitsNoWastage: number;
  units: number;
  mortarWetM3: number;
  mortarDryM3: number;
  mortarCementBags: number;
  mortarSandM3: number;
  plasterAreaM2: number;
  plasterDryM3: number;
  plasterCementBags: number;
  plasterSandM3: number;
  totalCementBags: number;
  totalSandM3: number;
  totalSandCft: number;
  totalSandBrass: number;
  assumptions: string[];
};

const DRY_VOLUME_FACTOR = 1.33; // wet mortar -> dry ingredients (bulking + voids + minor wastage)

function cementBagsFromDry(dryM3: number, c: number, s: number) {
  const cementM3 = (dryM3 * c) / (c + s);
  return (cementM3 * CEMENT_DENSITY_KG_M3) / CEMENT_BAG_KG;
}

function sandFromDry(dryM3: number, c: number, s: number) {
  return (dryM3 * s) / (c + s);
}

export function estimateWall(input: WallInput): WallResult {
  const { unit } = input;
  const l = unit.lengthMm / 1000;
  const w = unit.widthMm / 1000;
  const h = unit.heightMm / 1000;
  const j = unit.jointMm / 1000;

  const grossAreaM2 = input.lengthM * input.heightM;
  const openingsAreaM2 = input.openings.reduce((sum, o) => sum + o.widthM * o.heightM * o.count, 0);
  const netAreaM2 = Math.max(0, grossAreaM2 - openingsAreaM2);
  const wallVolumeM3 = netAreaM2 * input.thicknessM;

  // Number of units laid side by side through the wall thickness (e.g. a 9" brick wall = 2 wythes).
  const wythes = Math.max(1, Math.round((input.thicknessM + j) / (w + j)));
  const unitsNoWastage = (netAreaM2 * wythes) / ((l + j) * (h + j));
  const units = unitsNoWastage * (1 + input.unitWastagePct / 100);

  // Mortar fills whatever volume the units (gross volume) don't. Hollow cores are not filled.
  const unitsVolume = unitsNoWastage * l * w * h;
  // Bricks get +15% mortar for frog filling and joint wastage (standard practice).
  const mortarExtra = unit.kind === "brick" ? 1.15 : 1;
  const mortarWetM3 = Math.max(0, wallVolumeM3 - unitsVolume) * mortarExtra;
  const mortarDryM3 = mortarWetM3 * DRY_VOLUME_FACTOR;
  const mortarCementBags = cementBagsFromDry(mortarDryM3, input.mortarCement, input.mortarSand);
  const mortarSandM3 = sandFromDry(mortarDryM3, input.mortarCement, input.mortarSand);

  const plasterAreaM2 = netAreaM2 * input.plasterSides;
  const plasterWetM3 = plasterAreaM2 * (input.plasterThicknessMm / 1000);
  const plasterDryM3 = plasterWetM3 * DRY_VOLUME_FACTOR;
  const plasterCementBags = input.plasterSides ? cementBagsFromDry(plasterDryM3, input.plasterCement, input.plasterSand) : 0;
  const plasterSandM3 = input.plasterSides ? sandFromDry(plasterDryM3, input.plasterCement, input.plasterSand) : 0;

  const totalCementBags = mortarCementBags + plasterCementBags;
  const totalSandM3 = mortarSandM3 + plasterSandM3;

  const assumptions = [
    `Unit size ${unit.lengthMm}×${unit.widthMm}×${unit.heightMm} mm with ${unit.jointMm} mm mortar joints`,
    `${wythes} unit${wythes > 1 ? "s" : ""} across the ${Math.round(input.thicknessM * 1000)} mm wall thickness`,
    `Mortar ${input.mortarCement}:${input.mortarSand} (cement:sand), dry volume = wet × ${DRY_VOLUME_FACTOR}`,
    ...(unit.kind === "brick" ? ["15% extra mortar for frog filling and joint wastage"] : []),
    `${input.unitWastagePct}% extra units for breakage and cutting`,
    `Cement at ${CEMENT_DENSITY_KG_M3} kg/m³, ${CEMENT_BAG_KG} kg bags`,
  ];
  if (input.plasterSides) {
    assumptions.push(
      `Plaster ${input.plasterThicknessMm} mm on ${input.plasterSides} side${input.plasterSides > 1 ? "s" : ""}, mix ${input.plasterCement}:${input.plasterSand}`,
    );
  }
  if (unit.kind === "aac_block") {
    assumptions.push("AAC blocks are often laid with thin-bed adhesive instead of sand-cement mortar; if so, the mortar figures are too high");
  }

  return {
    grossAreaM2,
    openingsAreaM2,
    netAreaM2,
    wallVolumeM3,
    wythes,
    unitsNoWastage,
    units,
    mortarWetM3,
    mortarDryM3,
    mortarCementBags,
    mortarSandM3,
    plasterAreaM2,
    plasterDryM3,
    plasterCementBags,
    plasterSandM3,
    totalCementBags,
    totalSandM3,
    totalSandCft: totalSandM3 * M3_TO_CFT,
    totalSandBrass: (totalSandM3 * M3_TO_CFT) / CFT_PER_BRASS,
    assumptions,
  };
}

// ---------- Loose material (sand, aggregate) volume ----------

export type PileShape = "box" | "cone" | "mound";

export const PILE_SHAPES: { id: PileShape; label: string; factor: number; help: string }[] = [
  { id: "box", label: "Truck / trolley body (flat, level load)", factor: 1, help: "Length × width × height of the load inside the body" },
  { id: "mound", label: "Rounded heap on the ground", factor: Math.PI / 6, help: "Longest length, width across, and height at the top" },
  { id: "cone", label: "Pointed cone-shaped heap", factor: Math.PI / 12, help: "Base length, base width, and height at the peak" },
];

export function pileVolumeM3(shape: PileShape, lengthM: number, widthM: number, heightM: number): number {
  const s = PILE_SHAPES.find((p) => p.id === shape);
  if (!s) throw new Error(`Unknown shape ${shape}`);
  return s.factor * lengthM * widthM * heightM;
}

export function volumeUnits(m3: number) {
  const cft = m3 * M3_TO_CFT;
  return { m3, cft, brass: cft / CFT_PER_BRASS };
}

// ---------- Delivery check ----------

export type DeliveryVerdict = "short" | "possibly_short" | "ok" | "over" | "no_expected";

export function deliveryVerdict(expected: number | null, low: number, estimate: number, high: number): DeliveryVerdict {
  if (expected == null || !(expected > 0)) return "no_expected";
  if (high < expected) return "short";
  if (low > expected) return "over";
  if (estimate < expected) return "possibly_short";
  return "ok";
}
