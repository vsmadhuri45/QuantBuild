import { z } from "zod";

const MAX_IMAGES = 4;
const MAX_IMAGE_B64 = 5 * 1024 * 1024; // Anthropic limit per image (base64 length)

export const ImagesField = z
  .array(
    z.object({
      mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
      data: z.string().min(100).max(MAX_IMAGE_B64),
    }),
  )
  .min(1, "Add at least one photo")
  .max(MAX_IMAGES, `Up to ${MAX_IMAGES} photos`);

export function badRequest(message: string) {
  return Response.json({ error: message }, { status: 400 });
}

export function firstIssue(err: z.ZodError) {
  const issue = err.issues[0];
  return issue ? `${issue.path.join(".") || "request"}: ${issue.message}` : "Invalid request";
}
