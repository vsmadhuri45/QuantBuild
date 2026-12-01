import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateWall, pileVolumeM3, deliveryVerdict, presetById, volumeUnits } from "./materials.ts";

const base = {
  openings: [],
  mortarCement: 1,
  mortarSand: 6,
  unitWastagePct: 0,
  plasterSides: 0 as const,
  plasterThicknessMm: 12,
  plasterCement: 1,
  plasterSand: 4,
};

test("1 m³ of modular brickwork needs 500 bricks", () => {
  const r = estimateWall({ ...base, lengthM: 1, heightM: 1, thicknessM: 0.2, unit: presetById("brick_modular")! });
  assert.equal(r.wythes, 2);
  assert.ok(Math.abs(r.unitsNoWastage - 100) < 1e-6); // 0.2 m³ × 500 per m³
});

test("standard brick wall per m³ matches textbook numbers", () => {
  // 10 m² of 230 mm wall with traditional bricks
  const r = estimateWall({ ...base, lengthM: 5, heightM: 2, thicknessM: 0.23, unit: presetById("brick_traditional")! });
  const perM3 = r.unitsNoWastage / r.wallVolumeM3;
  assert.ok(perM3 > 400 && perM3 < 520, `bricks per m³ ${perM3}`);
  const mortarShare = r.mortarWetM3 / r.wallVolumeM3;
  assert.ok(mortarShare > 0.18 && mortarShare < 0.32, `mortar share ${mortarShare}`);
});

test("openings reduce area, plaster adds cement", () => {
  const unit = presetById("hollow_6in")!;
  const a = estimateWall({ ...base, lengthM: 4, heightM: 3, thicknessM: 0.15, unit });
  const b = estimateWall({ ...base, lengthM: 4, heightM: 3, thicknessM: 0.15, unit, openings: [{ label: "door", widthM: 1, heightM: 2, count: 1 }] });
  assert.equal(b.netAreaM2, 10);
  assert.ok(b.units < a.units);
  const c = estimateWall({ ...base, lengthM: 4, heightM: 3, thicknessM: 0.15, unit, plasterSides: 2 });
  assert.ok(c.totalCementBags > a.totalCementBags);
  assert.equal(a.wythes, 1);
  assert.ok(Math.abs(a.unitsNoWastage - 12 / (0.41 * 0.21)) < 1e-6);
});

test("pile volumes", () => {
  assert.equal(pileVolumeM3("box", 2, 1, 0.5), 1);
  assert.ok(Math.abs(pileVolumeM3("cone", 2, 2, 1) - Math.PI / 3) < 1e-9);
  assert.ok(Math.abs(volumeUnits(1).cft - 35.3147) < 1e-6);
});

test("delivery verdicts", () => {
  assert.equal(deliveryVerdict(500, 430, 450, 470), "short");
  assert.equal(deliveryVerdict(500, 470, 490, 520), "possibly_short");
  assert.equal(deliveryVerdict(500, 480, 505, 530), "ok");
  assert.equal(deliveryVerdict(500, 510, 520, 540), "over");
  assert.equal(deliveryVerdict(null, 1, 2, 3), "no_expected");
});
