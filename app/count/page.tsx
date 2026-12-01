"use client";
import { useState } from "react";
import { PhotoPicker } from "@/components/PhotoPicker";
import { fmt, type PreparedImage } from "@/lib/image-client";
import { PILE_SHAPES, type PileShape } from "@/lib/materials";

type Material = { id: string; label: string; loose: boolean; unitHint?: string; expectedLabel: string };

const MATERIALS: Material[] = [
  { id: "hollow", label: "Hollow concrete blocks", loose: false, unitHint: "e.g. 6 inch (400×150×200 mm)", expectedLabel: "Blocks ordered" },
  { id: "solid", label: "Solid concrete blocks", loose: false, unitHint: "e.g. 400×200×200 mm", expectedLabel: "Blocks ordered" },
  { id: "brick", label: "Bricks", loose: false, unitHint: "e.g. 9×4×3 inch", expectedLabel: "Bricks ordered" },
  { id: "aac", label: "AAC blocks", loose: false, unitHint: "e.g. 600×200×150 mm", expectedLabel: "Blocks ordered" },
  { id: "cement", label: "Cement bags", loose: false, unitHint: "e.g. 50 kg bags", expectedLabel: "Bags ordered" },
  { id: "steel", label: "Steel rods / TMT bars", loose: false, unitHint: "e.g. 12 mm, 12 m long", expectedLabel: "Rods ordered" },
  { id: "sand", label: "Sand", loose: true, expectedLabel: "Volume ordered (cubic feet)" },
  { id: "aggregate", label: "Aggregate / jelly / gravel", loose: true, expectedLabel: "Volume ordered (cubic feet)" },
  { id: "other", label: "Something else", loose: false, expectedLabel: "Quantity ordered" },
];

type Volume = { m3: number; cft: number; brass: number };
type CountResponse = {
  ai: {
    material_detected: string;
    matches_selected_material: boolean;
    measure: "count" | "volume" | "weight_bags";
    unit: string;
    estimated_quantity: number;
    range_low: number;
    range_high: number;
    visible_count: number | null;
    stack_rows: number | null;
    stack_columns: number | null;
    stack_layers: number | null;
    number_of_stacks: number | null;
    method: string;
    uncertainty: string;
    confidence: "low" | "medium" | "high";
    photo_tips: string[];
  };
  expected: number | null;
  verdict: "short" | "possibly_short" | "ok" | "over" | "no_expected";
  basis: "measured" | "photo";
  shortBy: number | null;
  aiVolume: Volume | null;
  measuredVolume: Volume | null;
};

const CFT_PER_M3 = 35.3147;

export default function CountPage() {
  const [images, setImages] = useState<PreparedImage[]>([]);
  const [materialId, setMaterialId] = useState("hollow");
  const [otherName, setOtherName] = useState("");
  const [expected, setExpected] = useState("");
  const [unitSize, setUnitSize] = useState("");
  const [notes, setNotes] = useState("");
  const [usePile, setUsePile] = useState(false);
  const [pile, setPile] = useState({ shape: "box" as PileShape, length: "", width: "", height: "", unit: "ft" as "m" | "ft" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CountResponse | null>(null);

  const material = MATERIALS.find((m) => m.id === materialId)!;
  const pileReady = usePile && Number(pile.length) > 0 && Number(pile.width) > 0 && Number(pile.height) > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!images.length) return setError("Add at least one photo first.");
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const exp = Number(expected) > 0 ? Number(expected) : null;
      const res = await fetch("/api/count", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          images: images.map(({ mediaType, data }) => ({ mediaType, data })),
          material: material.id === "other" ? otherName || "unknown construction material" : material.label,
          // Loose material: the user enters cubic feet; the AI reports cubic metres.
          expected: exp != null && material.loose ? exp / CFT_PER_M3 : exp,
          unitSize: unitSize || undefined,
          notes: [notes, pileReady ? `Measured ${pile.shape} dimensions: ${pile.length} × ${pile.width} × ${pile.height} ${pile.unit}` : ""].filter(Boolean).join("\n") || undefined,
          pile: pileReady ? { shape: pile.shape, length: Number(pile.length), width: Number(pile.width), height: Number(pile.height), unit: pile.unit } : null,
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
      <h1>Check a delivery</h1>
      <p className="lead">Photograph what was delivered. We estimate the quantity and compare it with what you ordered.</p>

      <form onSubmit={submit} className="stack">
        <section className="card">
          <h2 className="step">1. Photos</h2>
          <PhotoPicker images={images} onChange={setImages} hint="Up to 4 photos. Photograph the front and one side of each stack so hidden rows can be counted." />
        </section>

        <section className="card">
          <h2 className="step">2. What was delivered</h2>
          <label className="field">
            <span>Material</span>
            <select value={materialId} onChange={(e) => { setMaterialId(e.target.value); setResult(null); }}>
              {MATERIALS.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </label>
          {material.id === "other" && (
            <label className="field">
              <span>Name of material</span>
              <input value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder="e.g. paver blocks" />
            </label>
          )}
          <label className="field">
            <span>{material.expectedLabel} <em>(optional)</em></span>
            <input inputMode="decimal" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder={material.loose ? "e.g. 100" : "e.g. 500"} />
            {material.loose && <small>1 brass = 100 cubic feet ≈ 2.83 m³</small>}
          </label>
          {!material.loose && (
            <label className="field">
              <span>Size of one piece <em>(optional)</em></span>
              <input value={unitSize} onChange={(e) => setUnitSize(e.target.value)} placeholder={material.unitHint} />
            </label>
          )}

          {material.loose && (
            <div className="subcard">
              <label className="check">
                <input type="checkbox" checked={usePile} onChange={(e) => setUsePile(e.target.checked)} />
                <span>I can measure the heap or truck load <em>(much more accurate)</em></span>
              </label>
              {usePile && (
                <>
                  <label className="field">
                    <span>Shape</span>
                    <select value={pile.shape} onChange={(e) => setPile({ ...pile, shape: e.target.value as PileShape })}>
                      {PILE_SHAPES.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                    <small>{PILE_SHAPES.find((s) => s.id === pile.shape)?.help}</small>
                  </label>
                  <div className="row3">
                    {(["length", "width", "height"] as const).map((k) => (
                      <label key={k} className="field">
                        <span>{k[0].toUpperCase() + k.slice(1)}</span>
                        <input inputMode="decimal" value={pile[k]} onChange={(e) => setPile({ ...pile, [k]: e.target.value })} />
                      </label>
                    ))}
                  </div>
                  <UnitToggle value={pile.unit} onChange={(u) => setPile({ ...pile, unit: u })} />
                </>
              )}
            </div>
          )}

          <label className="field">
            <span>Anything else? <em>(optional)</em></span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. two stacks, the second one is behind the first" />
          </label>
        </section>

        <button type="submit" className="btn btn-primary btn-big" disabled={loading || !images.length}>
          {loading ? "Counting… (up to a minute)" : "Estimate quantity"}
        </button>
        {error && <p className="error">{error}</p>}
      </form>

      {result && <CountResult r={result} loose={material.loose} />}
    </>
  );
}

function UnitToggle({ value, onChange }: { value: "m" | "ft"; onChange: (u: "m" | "ft") => void }) {
  return (
    <div className="toggle" role="radiogroup" aria-label="Measurement unit">
      {(["ft", "m"] as const).map((u) => (
        <button key={u} type="button" role="radio" aria-checked={value === u} className={value === u ? "on" : ""} onClick={() => onChange(u)}>
          {u === "ft" ? "Feet" : "Metres"}
        </button>
      ))}
    </div>
  );
}

const VERDICT_TEXT: Record<CountResponse["verdict"], { title: string; cls: string }> = {
  short: { title: "Looks short", cls: "bad" },
  possibly_short: { title: "Might be short. Recount to be sure", cls: "warn" },
  ok: { title: "Looks complete", cls: "good" },
  over: { title: "Looks like more than you ordered", cls: "good" },
  no_expected: { title: "Estimate", cls: "neutral" },
};

function CountResult({ r, loose }: { r: CountResponse; loose: boolean }) {
  const { ai } = r;
  const v = VERDICT_TEXT[r.verdict];
  const isVolume = ai.measure === "volume";
  const show = (n: number) => (isVolume || loose ? `${fmt(n * CFT_PER_M3)} cft` : fmt(n));
  const measured = r.basis === "measured" && r.measuredVolume;
  const expectedShown = r.expected != null ? show(r.expected) : null;

  return (
    <section className="result" aria-live="polite">
      <div className={`verdict ${v.cls}`}>
        <div className="verdict-title">{v.title}</div>
        {measured ? (
          <>
            <div className="big-number">≈ {show(r.measuredVolume!.m3)}</div>
            <div className="range">From your measurements. The photo alone suggested {show(ai.estimated_quantity)}.</div>
          </>
        ) : (
          <>
            <div className="big-number">
              ≈ {show(ai.estimated_quantity)} {!isVolume && !loose && <span className="unit">{ai.unit}</span>}
            </div>
            <div className="range">Likely between {show(ai.range_low)} and {show(ai.range_high)}</div>
          </>
        )}
        {expectedShown && (
          <div className="compare">
            Ordered: <b>{expectedShown}</b>
            {r.shortBy != null && r.shortBy > 0 && (r.verdict === "short" || r.verdict === "possibly_short") && (
              <> · Possibly short by about <b>{show(r.shortBy)}</b></>
            )}
          </div>
        )}
        {!measured && <span className={`badge conf-${ai.confidence}`}>{ai.confidence} confidence</span>}
      </div>

      {!ai.matches_selected_material && (
        <p className="error">The photo looks like {ai.material_detected}, not what you selected. Check the material and try again.</p>
      )}

      {r.measuredVolume && (
        <div className="card">
          <h3>From your measurements</h3>
          <p className="big-number small">{fmt(r.measuredVolume.cft)} cft</p>
          <p className="muted">{fmt(r.measuredVolume.m3, 2)} m³ · {fmt(r.measuredVolume.brass, 2)} brass. Calculated from the dimensions you entered, and usually more reliable than the photo estimate.</p>
        </div>
      )}
      {r.aiVolume && (
        <p className="muted">Photo estimate in other units: {fmt(r.aiVolume.m3, 2)} m³ · {fmt(r.aiVolume.brass, 2)} brass</p>
      )}

      <div className="card">
        <h3>How it was counted</h3>
        <p><b>Seen in photo:</b> {ai.material_detected}</p>
        {ai.stack_rows && ai.stack_columns && ai.stack_layers && (
          <p><b>Stack:</b> {ai.stack_rows} along × {ai.stack_columns} deep × {ai.stack_layers} high{ai.number_of_stacks && ai.number_of_stacks > 1 ? ` (${ai.number_of_stacks} stacks)` : ""}</p>
        )}
        {ai.visible_count != null && <p><b>Individually visible:</b> {fmt(ai.visible_count)}</p>}
        <p>{ai.method}</p>
        <p className="muted"><b>Why it might be off:</b> {ai.uncertainty}</p>
      </div>

      {ai.photo_tips.length > 0 && (
        <div className="card">
          <h3>For a better count</h3>
          <ul>{ai.photo_tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </div>
      )}

      <p className="disclaimer">This is an estimate from photos. Before refusing payment, count a few rows by hand to confirm.</p>
    </section>
  );
}
