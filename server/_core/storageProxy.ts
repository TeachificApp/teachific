import type { Express, Request, Response } from "express";
import { storageGet, isObjectStorageConfigured } from "../storage";

/**
 * Serve stored files through short-lived signed URLs from the configured
 * object store. `/storage/<key>` is the current path; `/manus-storage/<key>`
 * is kept so links saved before the move off Manus keep working (the files
 * are copied to the same keys by scripts/migrate-manus-storage.mjs).
 */
export function registerStorageProxy(app: Express) {
  const handler = async (req: Request, res: Response) => {
    const key = (req.params as Record<string, string>)[0];
    if (!key || key.split("/").some(p => p === ".." || p === ".")) {
      res.status(400).send("Missing storage key");
      return;
    }
    if (!isObjectStorageConfigured()) {
      res.status(500).send("Storage not configured");
      return;
    }
    try {
      const { url } = await storageGet(key);
      res.set("Cache-Control", "private, max-age=300");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err instanceof Error ? err.message : err);
      res.status(502).send("Storage proxy error");
    }
  };
  app.get("/storage/*", handler);
  app.get("/manus-storage/*", handler);
}
