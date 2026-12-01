import { z } from "zod";
import { AiError, countMaterial } from "@/lib/ai";
import { deliveryVerdict, pileVolumeM3, toMeters, volumeUnits, type PileShape } from "@/lib/materials";
import { ImagesField, badRequest, firstIssue } from "@/lib/request";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({
  images: ImagesField,
  material: z.string().min(1).max(100),
  expected: z.number().positive().nullable().optional(),
  unitSize: z.string().max(200).optional(),
  notes: z.string().max(1000).optional(),
  pile: z
    .object({
      shape: z.enum(["box", "cone", "mound"]),
      length: z.number().positive(),
      width: z.number().positive(),
      height: z.number().positive(),
      unit: z.enum(["m", "ft"]),
    })
    .nullable()
    .optional(),
});

export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return badRequest(firstIssue(parsed.error));
    body = parsed.data;
  } catch {
    return badRequest("Request body must be JSON");
  }

  // Measured pile dimensions give a calculated volume that doesn't depend on the AI.
  let measuredVolume = null;
  if (body.pile) {
    const { shape, length, width, height, unit } = body.pile;
    measuredVolume = volumeUnits(
      pileVolumeM3(shape as PileShape, toMeters(length, unit), toMeters(width, unit), toMeters(height, unit)),
    );
  }

  try {
    const ai = await countMaterial({ images: body.images, materialLabel: body.material, unitSize: body.unitSize, notes: body.notes });
    const expected = body.expected ?? null;
    const aiVolume = ai.measure === "volume" ? volumeUnits(ai.estimated_quantity) : null;
    // Tape-measured dimensions beat a photo guess, so judge the delivery on them when given (±8% for heap shape).
    const basis = measuredVolume ? "measured" : "photo";
    const est = measuredVolume ? measuredVolume.m3 : ai.estimated_quantity;
    const verdict = measuredVolume
      ? deliveryVerdict(expected, est * 0.92, est, est * 1.08)
      : deliveryVerdict(expected, ai.range_low, est, ai.range_high);
    const shortBy = expected ? Math.max(0, expected - est) : null;
    return Response.json({ ai, expected, verdict, basis, shortBy, aiVolume, measuredVolume });
  } catch (err) {
    if (err instanceof AiError) return Response.json({ error: err.message, measuredVolume }, { status: err.status });
    console.error(err);
    return Response.json({ error: "Something went wrong analysing the photo." }, { status: 500 });
  }
}
