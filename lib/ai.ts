import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

// All AI calls run on the server. The API key is read from ANTHROPIC_API_KEY and never sent to the browser.

export const MODEL = "claude-opus-5-5";

export type UploadedImage = { mediaType: "image/jpeg" | "image/png" | "image/webp"; data: string };

let client: Anthropic | null = null;
function getClient() {
  if (!client) client = new Anthropic();
  return client;
}

export function isMock() {
  return process.env.MOCK_AI === "1";
}

export class AiError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

async function runVision<T extends z.ZodType>(opts: {
  system: string;
  images: UploadedImage[];
  prompt: string;
  schema: T;
}): Promise<z.infer<T>> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new AiError("The server has no ANTHROPIC_API_KEY set. Add it to .env.local (or set MOCK_AI=1 to try the app with sample results).", 500);
  }
  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "high", format: zodOutputFormat(opts.schema) },
      // If the model declines a request, the API retries it on a fallback model automatically.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: opts.system,
      messages: [
        {
          role: "user",
          content: [
            ...opts.images.map((img, i) => [
              { type: "text" as const, text: `Photo ${i + 1}:` },
              { type: "image" as const, source: { type: "base64" as const, media_type: img.mediaType, data: img.data } },
            ]).flat(),
            { type: "text" as const, text: opts.prompt },
          ],
        },
      ],
    });
    if (response.stop_reason === "refusal") {
      throw new AiError("The AI declined to analyse this photo. Try a different photo.", 422);
    }
    if (response.stop_reason === "max_tokens" || !response.parsed_output) {
      throw new AiError("The AI response was incomplete. Please try again.");
    }
    return response.parsed_output as z.infer<T>;
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (err instanceof Anthropic.RateLimitError) throw new AiError("Too many requests right now. Wait a minute and try again.", 429);
    if (err instanceof Anthropic.AuthenticationError) throw new AiError("The server's Anthropic API key is invalid.", 500);
    if (err instanceof Anthropic.BadRequestError) throw new AiError(`The AI rejected the request: ${err.message}`, 400);
    if (err instanceof Anthropic.APIError) throw new AiError(`AI service error: ${err.message}`);
    throw err;
  }
}

// ---------- Delivery count ----------

export const CountSchema = z.object({
  material_detected: z.string().describe("What material is actually in the photo, e.g. '6 inch hollow concrete blocks'"),
  matches_selected_material: z.boolean().describe("False if the photo does not show the material the user said it shows"),
  measure: z.enum(["count", "volume", "weight_bags"]).describe("count for discrete items (blocks, bricks, rods), volume for loose material (sand, aggregate), weight_bags for cement bags"),
  unit: z.string().describe("Unit of the estimate: 'pieces', 'bags', 'm3'"),
  estimated_quantity: z.number().describe("Best single estimate of the TOTAL quantity, including items hidden inside the stack"),
  range_low: z.number().describe("Plausible lower bound"),
  range_high: z.number().describe("Plausible upper bound"),
  visible_count: z.number().nullable().describe("Number of items individually visible, if counting discrete items"),
  stack_rows: z.number().nullable().describe("For a regular stack: items along the length"),
  stack_columns: z.number().nullable().describe("For a regular stack: items along the depth"),
  stack_layers: z.number().nullable().describe("For a regular stack: number of layers high"),
  number_of_stacks: z.number().nullable(),
  method: z.string().describe("One or two sentences on how the total was worked out, in plain language"),
  uncertainty: z.string().describe("What makes this estimate uncertain: hidden sides, gaps, broken pieces, perspective"),
  confidence: z.enum(["low", "medium", "high"]),
  photo_tips: z.array(z.string()).describe("Up to 3 short tips for a photo that would give a better count"),
});
export type CountResult = z.infer<typeof CountSchema>;

const COUNT_SYSTEM = `You help people on Indian and other construction sites check whether a delivery of building materials is complete, by estimating quantity from photos.

How to count:
- Discrete items (hollow blocks, bricks, solid blocks, pavers, cement bags, steel rods): stacks are usually regular. Count the items along each visible edge (rows along the length, columns along the depth, layers high) and multiply, then add any loose or partial layers. If several photos show different sides, use them together to work out the hidden dimension. Count carefully, edge by edge; do not guess from the overall size.
- Loose material (sand, aggregate, gravel): estimate volume in cubic metres. Use any reference dimensions the user gives, or known objects in the photo (a standard brick is about 23 cm long, a cement bag about 70 cm, a person about 1.7 m, a tractor trolley is often about 3 m × 1.8 m), and say which reference you used.
- Watch for hollow stacks (gaps in the middle), broken pieces, items from a different batch, and stacks that are only partly visible.
- Give an honest range. If you cannot see enough to count, say so with low confidence and a wide range rather than inventing precision.
- Never just echo the quantity the user expects. Judge only from the photos.`;

export async function countMaterial(input: {
  images: UploadedImage[];
  materialLabel: string;
  unitSize?: string;
  notes?: string;
}): Promise<CountResult> {
  if (isMock()) return mockCount(input.materialLabel);
  const lines = [
    `The user says this is: ${input.materialLabel}.`,
    input.unitSize ? `Known size of one item or reference: ${input.unitSize}.` : "",
    input.notes ? `Extra information from the user: ${input.notes}` : "",
    "Estimate the total quantity delivered.",
  ].filter(Boolean);
  return runVision({ system: COUNT_SYSTEM, images: input.images, prompt: lines.join("\n"), schema: CountSchema });
}

// ---------- Wall analysis ----------

export const WallSchema = z.object({
  unit_type: z.enum(["brick", "hollow_block", "solid_block", "aac_block", "stone", "unknown"]),
  unit_description: z.string().describe("e.g. 'red clay bricks in English bond'"),
  plastered: z.boolean().describe("True if the units are hidden under plaster or paint so they can't be counted"),
  estimated_unit_length_mm: z.number().nullable(),
  estimated_unit_height_mm: z.number().nullable(),
  estimated_wall_thickness_mm: z.number().nullable().describe("Best guess from visible edges, openings or the unit type; null if no clue"),
  courses_counted: z.number().nullable().describe("Number of horizontal courses (rows of units) from bottom to top of the wall"),
  units_per_course: z.number().nullable().describe("Units along one full course"),
  estimated_length_m: z.number().nullable().describe("Wall length, using user dimensions if given, else derived from unit counts"),
  estimated_height_m: z.number().nullable(),
  openings: z.array(
    z.object({
      label: z.string().describe("door, window, ventilator, gap"),
      width_m: z.number(),
      height_m: z.number(),
      count: z.number(),
    }),
  ),
  notes: z.string().describe("Anything that affects the estimate: partial photo, pillars or beams (concrete, not masonry), mixed materials"),
  confidence: z.enum(["low", "medium", "high"]),
});
export type WallAnalysis = z.infer<typeof WallSchema>;

const WALL_SYSTEM = `You analyse photos of masonry walls so the materials used to build them can be calculated.

Report what you see; do not calculate cement or sand yourself.
- Identify the unit type (brick, hollow concrete block, solid block, AAC block, stone) and estimate one unit's size.
- Count the horizontal courses from bottom to top, and the units along one full course. Count carefully.
- Use counts as a ruler: height ≈ courses × (unit height + 10 mm joint), length ≈ units per course × (unit length + 10 mm joint). If the user gives the wall's real dimensions, use those and use your counts only to check them.
- List door, window and other openings with their size, scaled from the wall dimensions.
- Concrete columns, beams and lintels are not masonry; mention them in notes.
- If the wall is plastered or painted so units can't be seen, say so and give low confidence.`;

export async function analyseWall(input: {
  images: UploadedImage[];
  lengthM?: number;
  heightM?: number;
  notes?: string;
}): Promise<WallAnalysis> {
  if (isMock()) return mockWall(input.lengthM, input.heightM);
  const lines = [
    input.lengthM ? `Wall length measured by the user: ${input.lengthM.toFixed(2)} m.` : "The user did not give the wall length.",
    input.heightM ? `Wall height measured by the user: ${input.heightM.toFixed(2)} m.` : "The user did not give the wall height.",
    input.notes ? `Extra information from the user: ${input.notes}` : "",
    "Describe this wall for a materials estimate.",
  ].filter(Boolean);
  return runVision({ system: WALL_SYSTEM, images: input.images, prompt: lines.join("\n"), schema: WallSchema });
}

// ---------- Sample results for MOCK_AI=1 ----------

function mockCount(materialLabel: string): CountResult {
  const loose = /sand|aggregate|gravel|jelly|metal/i.test(materialLabel);
  if (loose) {
    return {
      material_detected: "River sand heap (sample result)",
      matches_selected_material: true,
      measure: "volume",
      unit: "m3",
      estimated_quantity: 2.8,
      range_low: 2.3,
      range_high: 3.3,
      visible_count: null,
      stack_rows: null,
      stack_columns: null,
      stack_layers: null,
      number_of_stacks: 1,
      method: "Sample result: heap about 3.2 m long, 2.2 m wide and 1.1 m high, treated as a rounded mound.",
      uncertainty: "The back of the heap is not visible and the ground may not be level.",
      confidence: "medium",
      photo_tips: ["Put a tape measure or a brick next to the heap for scale", "Take a second photo from the side"],
    };
  }
  return {
    material_detected: "6 inch hollow concrete blocks (sample result)",
    matches_selected_material: true,
    measure: "count",
    unit: "pieces",
    estimated_quantity: 456,
    range_low: 440,
    range_high: 468,
    visible_count: 152,
    stack_rows: 8,
    stack_columns: 6,
    stack_layers: 10,
    number_of_stacks: 1,
    method: "Sample result: 8 blocks along the front × 6 deep × 10 layers = 480, minus a partial top layer of about 24 missing blocks.",
    uncertainty: "The back corner is hidden, so the depth of 6 is inferred from the side photo.",
    confidence: "medium",
    photo_tips: ["Photograph two sides of the stack so depth can be counted", "Stand far enough back to see the top layer"],
  };
}

function mockWall(lengthM?: number, heightM?: number): WallAnalysis {
  return {
    unit_type: "brick",
    unit_description: "Red clay bricks, about 230×110×75 mm, in English bond (sample result)",
    plastered: false,
    estimated_unit_length_mm: 230,
    estimated_unit_height_mm: 75,
    estimated_wall_thickness_mm: 230,
    courses_counted: 35,
    units_per_course: 16,
    estimated_length_m: lengthM ?? 3.84,
    estimated_height_m: heightM ?? 2.98,
    openings: [{ label: "window", width_m: 1.2, height_m: 1.2, count: 1 }],
    notes: "Sample result. A concrete lintel above the window is not counted as brickwork.",
    confidence: "medium",
  };
}
