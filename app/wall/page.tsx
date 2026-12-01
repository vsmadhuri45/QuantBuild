"use client";
import { useState } from "react";
import { PhotoPicker } from "@/components/PhotoPicker";
import { fmt, type PreparedImage } from "@/lib/image-client";
import { UNIT_PRESETS } from "@/lib/materials";

const THICKNESS_OPTIONS = [
  { value: "", label: "Not sure (guess from photo)" },
  { value: "115", label: '4.5 inch / 115 mm (half brick)' },
  { value: "230", label: '9 inch / 230 mm (full brick)' },
  { value: "100", label: '4 inch / 100 mm block' },
  { value: "150", label: '6 inch / 150 mm block' },
  { value: "200", label: '8 inch / 200 mm block' },
];

type WallResponse = {
  ai: {
    unit_type: string;
    unit_description: string;
    plastered: boolean;
    courses_counted: number | null;
    units_per_course: number | null;
    openings: { label: string; width_m: number; height_m: number; count: number }[];
    notes: string;
    confidence: "low" | "medium" | "high";
  };
  unit: { label: string };
  dimensions?: { lengthM: number; heightM: number; thicknessMm: number; measured: boolean };
  estimate: null | {
    grossAreaM2: number;
    openingsAreaM2: number;
    netAreaM2: number;
    wallVolumeM3: number;
    units: number;
    unitsNoWastage: number;
    mortarCementBags: number;
    mortarSandM3: number;
    plasterCementBags: number;
    plasterSandM3: number;
    totalCementBags: number;
    totalSandM3: number;
    totalSandCft: number;
    totalSandBrass: number;
    assumptions: string[];
  };
  warnings: string[];
};

export default function WallPage() {
  const [images, setImages] = useState<PreparedImage[]>([]);
  const [lengthUnit, setLengthUnit] = useState<"m" | "ft">("ft");
  const [length, setLength] = useState("");
  const [height, setHeight] = useState("");
  const [thickness, setThickness] = useState("");
  const [unitPreset, setUnitPreset] = useState("");
  const [mortarRatio, setMortarRatio] = useState("6");
  const [plasterSides, setPlasterSides] = useState("0");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WallResponse | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!images.length) return setError("Add at least one photo first.");
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch("/api/wall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          images: images.map(({ mediaType, data }) => ({ mediaType, data })),
          lengthUnit,
          length: Number(length) > 0 ? Number(length) : null,
          height: Number(height) > 0 ? Number(height) : null,
          thicknessMm: thickness ? Number(thickness) : null,
          unitPreset: unitPreset || null,
          mortarRatio: Number(mortarRatio),
          plasterSides: Number(plasterSides),
          notes: notes || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Request failed");
      setResult(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1>Estimate a wall</h1>
      <p className="lead">Photograph a wall to estimate the bricks or blocks, cement and sand used to build it.</p>

      <form onSubmit={submit} className="stack">
        <section className="card">
          <h2 className="step">1. Photo of the wall</h2>
          <PhotoPicker images={images} onChange={setImages} max={3} hint="Face the wall straight on and fit the whole wall in the frame. Unplastered walls work best." />
        </section>

        <section className="card">
          <h2 className="step">2. Wall size <em className="muted">(strongly recommended)</em></h2>
          <div className="row2">
            <label className="field">
              <span>Length</span>
              <input inputMode="decimal" value={length} onChange={(e) => setLength(e.target.value)} placeholder={lengthUnit === "ft" ? "e.g. 12" : "e.g. 3.6"} />
            </label>
            <label className="field">
              <span>Height</span>
              <input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} placeholder={lengthUnit === "ft" ? "e.g. 10" : "e.g. 3"} />
            </label>
          </div>
          <div className="toggle" role="radiogroup" aria-label="Measurement unit">
            {(["ft", "m"] as const).map((u) => (
              <button key={u} type="button" role="radio" aria-checked={lengthUnit === u} className={lengthUnit === u ? "on" : ""} onClick={() => setLengthUnit(u)}>
                {u === "ft" ? "Feet" : "Metres"}
              </button>
            ))}
          </div>
          <p className="hint">Without these, the size is guessed by counting brick rows in the photo, which is much less accurate.</p>
        </section>

        <details className="card">
          <summary><h2 className="step inline">3. Details <em className="muted">(optional)</em></h2></summary>
          <label className="field">
            <span>Brick / block type</span>
            <select value={unitPreset} onChange={(e) => setUnitPreset(e.target.value)}>
              <option value="">Detect from photo</option>
              {UNIT_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Wall thickness</span>
            <select value={thickness} onChange={(e) => setThickness(e.target.value)}>
              {THICKNESS_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Mortar mix (cement : sand)</span>
            <select value={mortarRatio} onChange={(e) => setMortarRatio(e.target.value)}>
              <option value="4">1 : 4 (strong)</option>
              <option value="5">1 : 5</option>
              <option value="6">1 : 6 (most common)</option>
              <option value="8">1 : 8 (lean)</option>
            </select>
          </label>
          <label className="field">
            <span>Include plaster?</span>
            <select value={plasterSides} onChange={(e) => setPlasterSides(e.target.value)}>
              <option value="0">No plaster</option>
              <option value="1">12 mm plaster, one side</option>
              <option value="2">12 mm plaster, both sides</option>
            </select>
          </label>
          <label className="field">
            <span>Anything else?</span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. there is a door on the far left that is cut off in the photo" />
          </label>
        </details>

        <button type="submit" className="btn btn-primary btn-big" disabled={loading || !images.length}>
          {loading ? "Analysing wall… (up to a minute)" : "Estimate materials"}
        </button>
        {error && <p className="error">{error}</p>}
      </form>

      {result && <WallResult r={result} lengthUnit={lengthUnit} />}
    </>
  );
}

function WallResult({ r, lengthUnit }: { r: WallResponse; lengthUnit: "m" | "ft" }) {
  const { ai, estimate: e, dimensions: d } = r;
  const len = (m: number) => (lengthUnit === "ft" ? `${fmt(m / 0.3048, 1)} ft` : `${fmt(m, 2)} m`);
  const area = (m2: number) => (lengthUnit === "ft" ? `${fmt(m2 * 10.7639)} sq ft` : `${fmt(m2, 1)} m²`);
  const unitWord = ai.unit_type === "brick" ? "Bricks" : "Blocks";

  return (
    <section className="result" aria-live="polite">
      {r.warnings.map((w, i) => <p key={i} className="warning">{w}</p>)}

      {e && (
        <>
          <div className="tiles">
            <div className="tile">
              <div className="tile-label">{unitWord}</div>
              <div className="tile-value">{fmt(Math.ceil(e.units))}</div>
              <div className="tile-sub">incl. 5% wastage ({fmt(Math.round(e.unitsNoWastage))} laid)</div>
            </div>
            <div className="tile">
              <div className="tile-label">Cement</div>
              <div className="tile-value">{fmt(e.totalCementBags, 1)} <span className="unit">bags</span></div>
              <div className="tile-sub">50 kg bags</div>
            </div>
            <div className="tile">
              <div className="tile-label">Sand</div>
              <div className="tile-value">{fmt(e.totalSandCft)} <span className="unit">cft</span></div>
              <div className="tile-sub">{fmt(e.totalSandM3, 2)} m³ · {fmt(e.totalSandBrass, 2)} brass</div>
            </div>
          </div>
          <span className={`badge conf-${ai.confidence}`}>{ai.confidence} confidence</span>

          {(e.plasterCementBags > 0) && (
            <div className="card">
              <h3>Split</h3>
              <p>Masonry mortar: {fmt(e.mortarCementBags, 1)} bags cement, {fmt(e.mortarSandM3 * 35.3147)} cft sand</p>
              <p>Plaster: {fmt(e.plasterCementBags, 1)} bags cement, {fmt(e.plasterSandM3 * 35.3147)} cft sand</p>
            </div>
          )}
        </>
      )}

      <div className="card">
        <h3>What we saw</h3>
        <p>{ai.unit_description}</p>
        {ai.courses_counted && <p><b>Rows counted:</b> {ai.courses_counted}{ai.units_per_course ? `, about ${ai.units_per_course} per row` : ""}</p>}
        {d && (
          <p>
            <b>Wall:</b> {len(d.lengthM)} × {len(d.heightM)}, {d.thicknessMm} mm thick {d.measured ? "(your measurements)" : "(estimated from photo)"}
          </p>
        )}
        {e && <p><b>Area:</b> {area(e.grossAreaM2)}{e.openingsAreaM2 > 0 ? `, minus ${area(e.openingsAreaM2)} of openings = ${area(e.netAreaM2)}` : ""}</p>}
        {ai.openings.length > 0 && (
          <ul>{ai.openings.map((o, i) => <li key={i}>{o.count} × {o.label}, about {len(o.width_m)} × {len(o.height_m)}</li>)}</ul>
        )}
        <p className="muted">{ai.notes}</p>
        <p className="muted"><b>Calculated as:</b> {r.unit.label}</p>
      </div>

      {e && (
        <details className="card">
          <summary><h3 className="inline">Assumptions</h3></summary>
          <ul>{e.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
        </details>
      )}

      <p className="disclaimer">This is an estimate. Real usage varies with workmanship, joint thickness and wastage on site.</p>
    </section>
  );
}
