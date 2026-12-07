/**
 * POST /api/rehost-pasted-images
 *
 * Takes pasted rich-text HTML, uploads embedded base64 images and copies remote images
 * (ChatGPT and other sites) into the app's storage, returning HTML that points at our copies.
 */
import { Router, Request, Response } from "express";
import { z } from "zod";
import { authenticateRequest } from "./authHelper";
import { processRichTextHtml } from "./lib/processRichTextHtml";
import { rehostRemoteImages } from "./lib/rehostRemoteImages";

const router = Router();

const bodySchema = z.object({
  html: z.string().min(1).max(50_000_000),
  context: z.string().max(64).optional(),
});

router.post("/", async (req: Request, res: Response) => {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request body" });
      return;
    }
    const context = parsed.data.context ?? "rich-text";
    const withDataImages = (await processRichTextHtml(parsed.data.html, context)) ?? "";
    const result = await rehostRemoteImages(withDataImages, context);
    res.json(result);
  } catch (err: any) {
    console.error("[rehost-pasted-images]", err);
    res.status(500).json({ error: err?.message ?? "Image copy failed" });
  }
});

export default router;
