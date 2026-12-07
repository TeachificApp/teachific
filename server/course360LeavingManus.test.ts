import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveObjectStorageConfig, buildStoragePublicUrl, storageKeyFromAppPath } from "./storage";
import { isAuthorizedCronRequest } from "./_core/cronAuth";
import { createHeartbeatJob } from "./_core/heartbeat";

describe("object storage configuration", () => {
  it("uses AWS_* with an optional S3-compatible endpoint (e.g. Cloudflare R2)", () => {
    const config = resolveObjectStorageConfig({ AWS_ACCESS_KEY_ID: "a", AWS_SECRET_ACCESS_KEY: "b", AWS_S3_BUCKET: "bucket", AWS_REGION: "auto", AWS_S3_ENDPOINT: "https://acct.r2.cloudflarestorage.com" });
    expect(config).toMatchObject({ bucket: "bucket", region: "auto", endpoint: "https://acct.r2.cloudflarestorage.com" });
    expect(buildStoragePublicUrl("org-1/a b.png", config)).toBe("/storage/org-1/a%20b.png");
  });
  it("keeps AWS public URLs and CDN prefixes", () => {
    const aws = resolveObjectStorageConfig({ AWS_ACCESS_KEY_ID: "a", AWS_SECRET_ACCESS_KEY: "b", AWS_S3_BUCKET: "bucket", AWS_REGION: "us-east-1" });
    expect(buildStoragePublicUrl("k.png", aws)).toBe("https://bucket.s3.us-east-1.amazonaws.com/k.png");
    const cdn = resolveObjectStorageConfig({ AWS_ACCESS_KEY_ID: "a", AWS_SECRET_ACCESS_KEY: "b", AWS_S3_BUCKET: "bucket", AWS_REGION: "auto", AWS_S3_ENDPOINT: "https://r2", AWS_S3_PUBLIC_URL: "https://files.example.test/" });
    expect(buildStoragePublicUrl("k.png", cdn)).toBe("https://files.example.test/k.png");
  });
  it("falls back to the existing CF_R2_* variables and is unset otherwise", () => {
    expect(resolveObjectStorageConfig({ CF_R2_ACCOUNT_ID: "acct", CF_R2_ACCESS_KEY_ID: "a", CF_R2_SECRET_ACCESS_KEY: "b", CF_R2_BUCKET_NAME: "r2bucket" })).toMatchObject({ bucket: "r2bucket", endpoint: "https://acct.r2.cloudflarestorage.com" });
    expect(resolveObjectStorageConfig({ BUILT_IN_FORGE_API_KEY: "x", BUILT_IN_FORGE_API_URL: "https://forge" })).toBeUndefined();
  });
  it("maps both the new and the legacy app storage paths to keys", () => {
    expect(storageKeyFromAppPath("/storage/org-1/a%20b.png?x=1")).toBe("org-1/a b.png");
    expect(storageKeyFromAppPath("/manus-storage/LOGO_d33d81b9.png")).toBe("LOGO_d33d81b9.png");
    expect(storageKeyFromAppPath("/manus-storage/../secret")).toBeUndefined();
    expect(storageKeyFromAppPath("https://example.test/storage/x")).toBeUndefined();
  });
});

describe("scheduling without Manus", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("hands out local task ids without any network call", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const job = await createHeartbeatJob({ name: "email-campaign-1", cron: "0 0 0 1 1 *", path: "/api/scheduled/send-email-campaign" }, "");
    expect(job.taskUid).toMatch(/^local-email-campaign-1-/);
    expect(fetchSpy).not.toHaveBeenCalled();
    await expect(createHeartbeatJob({ name: "x", cron: "", path: "/elsewhere" }, "")).rejects.toThrow();
  });
  it("accepts external cron calls only with the configured secret", () => {
    const secret = "s".repeat(32);
    expect(isAuthorizedCronRequest({ headers: { authorization: `Bearer ${secret}` } } as any, {})).toBe(false);
    expect(isAuthorizedCronRequest({ headers: { authorization: `Bearer ${secret}` } } as any, { COURSE360_CRON_SECRET: secret })).toBe(true);
    expect(isAuthorizedCronRequest({ headers: { authorization: "Bearer wrong" } } as any, { COURSE360_CRON_SECRET: secret })).toBe(false);
    expect(isAuthorizedCronRequest({ headers: { authorization: "Bearer short" } } as any, { COURSE360_CRON_SECRET: "short" })).toBe(false);
  });
});
