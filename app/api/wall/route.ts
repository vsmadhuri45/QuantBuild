import { z } from "zod";
import { AiError, analyseWall } from "@/lib/ai";
import { UNIT_PRESETS, estimateWall, presetById, toMeters, type UnitPreset } from "@/lib/materials";
import { ImagesField, badRequest, firstIssue } from "@/lib/request";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({
  images: ImagesField,
  lengthUnit: z.enum(["m", "ft"]),
  length: z.number().positive().nullable().optional(),
  height: z.number().positive().nullable().optional(),
  thicknessMm: z.number().positive().max(1000).nullable().optional(), // null = let the AI guess
  unitPreset: z.string().nullable().optional(), // null = let the AI decide
  mortarRatio: z.number().min(2).max(10).default(6), // 1:N
  plasterSides: z.union([z.literal(0), z.literal(1), z.literal(2)]).default(0),
  notes: z.string().max(1000).optional(),
});

function pickPreset(aiType: string, heightMm: number | null): UnitPreset {
  if (aiType === "brick") {
    return heightMm && heightMm < 85 ? presetById("brick_traditional")! : presetById("brick_modular")!;
  }
  if (aiType === "aac_block") return presetById("aac_8in")!;
  if (aiType === "solid_block") return presetById("solid_8in")!;
  if (aiType === "hollow_block") return presetById("hollow_6in")!;
  return presetById("brick_traditional")!;
}

export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return badRequest(firstIssue(parsed.error));
    body = parsed.data;
  } catch {
    return badRequest("Request body must be JSON");
  }
  if (body.unitPreset && !presetById(body.unitPreset)) return badRequest(`Unknown unit type. Use one of: ${UNIT_PRESETS.map((p) => p.id).join(", ")}`);

  const lengthM = body.length ? toMeters(body.length, body.lengthUnit) : undefined;
  const heightM = body.height ? toMeters(body.height, body.lengthUnit) : undefined;

  try {
    const ai = await analyseWall({ images: body.images, lengthM, heightM, notes: body.notes });

    const unit = body.unitPreset ? presetById(body.unitPreset)! : pickPreset(ai.unit_type, ai.estimated_unit_height_mm);
    const finalLength = lengthM ?? ai.estimated_length_m;
    const finalHeight = heightM ?? ai.estimated_height_m;
    const thicknessMm = body.thicknessMm ?? ai.estimated_wall_thickness_mm ?? unit.widthMm;

    const warnings: string[] = [];
    if (!lengthM || !heightM) warnings.push("Wall size was estimated from the photo, not measured. Enter the real length and height for a much better estimate.");
    if (ai.plastered) warnings.push("The wall looks plastered or painted, so the unit type and count are guesses.");
    if (ai.unit_type === "stone" || ai.unit_type === "unknown") warnings.push("This doesn't look like a brick or block wall, so the formulas below may not apply.");

    if (!finalLength || !finalHeight) {
      return Response.json({ ai, unit, estimate: null, warnings: [...warnings, "Couldn't work out the wall size from the photo. Please enter the length and height."] });
    }

    const estimate = estimateWall({
      lengthM: finalLength,
      heightM: finalHeight,
      thicknessM: thicknessMm / 1000,
      unit,
      openings: ai.openings.map((o) => ({ label: o.label, widthM: o.width_m, heightM: o.height_m, count: o.count })),
      mortarCement: 1,
      mortarSand: body.mortarRatio,
      unitWastagePct: 5,
      plasterSides: body.plasterSides,
      plasterThicknessMm: 12,
      plasterCement: 1,
      plasterSand: 4,
    });

    return Response.json({
      ai,
      unit,
      dimensions: { lengthM: finalLength, heightM: finalHeight, thicknessMm, measured: Boolean(lengthM && heightM) },
      estimate,
      warnings,
    });
  } catch (err) {
    if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
    console.error(err);
    return Response.json({ error: "Something went wrong analysing the photo." }, { status: 500 });
  }
}
