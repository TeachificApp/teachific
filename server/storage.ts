/**
 * Storage abstraction layer — any S3-compatible object store.
 *
 * Option A: AWS S3 or any S3-compatible service (Cloudflare R2, Backblaze B2, …)
 *    Required: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET, AWS_REGION
 *              (use AWS_REGION=auto for Cloudflare R2)
 *    Optional: AWS_S3_ENDPOINT     (e.g. https://<account>.r2.cloudflarestorage.com)
 *              AWS_S3_PUBLIC_URL   (public CDN/custom-domain prefix, e.g. https://files.course360.app)
 *              AWS_S3_FORCE_PATH_STYLE=true (some S3-compatible services need it)
 *
 * Option B: reuse the existing Cloudflare R2 credentials
 *    CF_R2_ACCOUNT_ID, CF_R2_ACCESS_KEY_ID, CF_R2_SECRET_ACCESS_KEY, CF_R2_BUCKET_NAME
 *    Optional: CF_R2_PUBLIC_URL
 *
 * Files without a public URL prefix are served through the app at /storage/<key>,
 * which redirects to a short-lived signed URL. Legacy /manus-storage/<key> links
 * (from before the move off Manus) are served by the same route, so existing
 * database values keep working once the files are copied into the new bucket
 * (see scripts/migrate-manus-storage.mjs).
 */

import type { S3Client as S3ClientType } from "@aws-sdk/client-s3";

export type ObjectStorageConfig = {
  bucket: string;
  region: string;
  endpoint?: string;
  forcePathStyle: boolean;
  publicUrl?: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export const STORAGE_APP_PATH_PREFIX = "/storage/";
export const LEGACY_STORAGE_APP_PATH_PREFIX = "/manus-storage/";

export function resolveObjectStorageConfig(env: Record<string, string | undefined> = process.env): ObjectStorageConfig | undefined {
  const trim = (v?: string) => v?.trim() || undefined;
  // Railway storage buckets name these AWS_S3_BUCKET_NAME / AWS_ENDPOINT_URL / AWS_DEFAULT_REGION.
  env = {
    ...env,
    AWS_S3_BUCKET: trim(env.AWS_S3_BUCKET) ?? trim(env.AWS_S3_BUCKET_NAME),
    AWS_S3_ENDPOINT: trim(env.AWS_S3_ENDPOINT) ?? trim(env.AWS_ENDPOINT_URL),
    AWS_REGION: trim(env.AWS_REGION) ?? trim(env.AWS_DEFAULT_REGION),
  };
  if (trim(env.AWS_ACCESS_KEY_ID) && trim(env.AWS_SECRET_ACCESS_KEY) && trim(env.AWS_S3_BUCKET) && (trim(env.AWS_REGION) || trim(env.AWS_S3_ENDPOINT))) {
    return {
      bucket: trim(env.AWS_S3_BUCKET)!,
      region: trim(env.AWS_REGION) || "auto",
      endpoint: trim(env.AWS_S3_ENDPOINT),
      forcePathStyle: env.AWS_S3_FORCE_PATH_STYLE === "true",
      publicUrl: trim(env.AWS_S3_PUBLIC_URL)?.replace(/\/+$/, ""),
      accessKeyId: trim(env.AWS_ACCESS_KEY_ID)!,
      secretAccessKey: trim(env.AWS_SECRET_ACCESS_KEY)!,
    };
  }
  if (trim(env.CF_R2_ACCOUNT_ID) && trim(env.CF_R2_ACCESS_KEY_ID) && trim(env.CF_R2_SECRET_ACCESS_KEY) && trim(env.CF_R2_BUCKET_NAME)) {
    return {
      bucket: trim(env.CF_R2_BUCKET_NAME)!,
      region: "auto",
      endpoint: `https://${trim(env.CF_R2_ACCOUNT_ID)}.r2.cloudflarestorage.com`,
      forcePathStyle: false,
      publicUrl: trim(env.CF_R2_PUBLIC_URL)?.replace(/\/+$/, ""),
      accessKeyId: trim(env.CF_R2_ACCESS_KEY_ID)!,
      secretAccessKey: trim(env.CF_R2_SECRET_ACCESS_KEY)!,
    };
  }
  return undefined;
}

export function isObjectStorageConfigured(): boolean {
  return !!resolveObjectStorageConfig();
}

function requireConfig(): ObjectStorageConfig {
  const config = resolveObjectStorageConfig();
  if (!config) {
    throw new Error(
      "No storage backend configured. Set AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY/AWS_REGION/AWS_S3_BUCKET " +
      "(plus AWS_S3_ENDPOINT for Cloudflare R2 or another S3-compatible service)."
    );
  }
  return config;
}

export async function createObjectStorageClient(config = requireConfig()): Promise<S3ClientType> {
  const { S3Client } = await import("@aws-sdk/client-s3");
  return new S3Client({
    region: config.region,
    ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    ...(config.forcePathStyle ? { forcePathStyle: true } : {}),
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
}

// ─── Shared helpers ───────────────────────────────────────────────────────────

function normalizeKey(relKey: string): string {
  return relKey.replace(/^\/+/, "");
}

function encodeKeyPath(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

/** If `url` is an app storage path (/storage/<key> or legacy /manus-storage/<key>), return the key. */
export function storageKeyFromAppPath(url: string): string | undefined {
  for (const prefix of [STORAGE_APP_PATH_PREFIX, LEGACY_STORAGE_APP_PATH_PREFIX]) {
    if (url.startsWith(prefix)) {
      const raw = url.slice(prefix.length).split(/[?#]/)[0];
      try {
        const key = decodeURIComponent(raw);
        return key && !key.split("/").some(p => p === ".." || p === ".") ? key : undefined;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export function buildStoragePublicUrl(key: string, config = requireConfig()): string {
  if (config.publicUrl) return `${config.publicUrl}/${key}`;
  if (!config.endpoint) return `https://${config.bucket}.s3.${config.region}.amazonaws.com/${key}`;
  // Private S3-compatible bucket without a public domain: serve through the app.
  return `${STORAGE_APP_PATH_PREFIX}${encodeKeyPath(key)}`;
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
): Promise<{ key: string; url: string }> {
  const config = requireConfig();
  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  const client = await createObjectStorageClient(config);
  const key = normalizeKey(relKey);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: typeof data === "string" ? Buffer.from(data) : data,
      ContentType: contentType,
    })
  );
  return { key, url: buildStoragePublicUrl(key, config) };
}

export async function storagePutStream(
  relKey: string,
  filePath: string,
  contentType = "application/octet-stream"
): Promise<{ key: string; url: string }> {
  const config = requireConfig();
  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  const { createReadStream, statSync } = await import("fs");
  const client = await createObjectStorageClient(config);
  const key = normalizeKey(relKey);
  const fileSize = statSync(filePath).size;
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: createReadStream(filePath),
      ContentType: contentType,
      ContentLength: fileSize,
    })
  );
  return { key, url: buildStoragePublicUrl(key, config) };
}

/** Returns a signed (1 hour) download URL for the key. */
export async function storageGet(
  relKey: string
): Promise<{ key: string; url: string }> {
  const config = requireConfig();
  const { GetObjectCommand } = await import("@aws-sdk/client-s3");
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
  const client = await createObjectStorageClient(config);
  const key = normalizeKey(relKey);
  const url = await getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: config.bucket, Key: key }),
    { expiresIn: 3600 }
  );
  return { key, url };
}

/**
 * Generate a presigned PUT URL for direct browser-to-storage uploads.
 * Returns { uploadUrl, fileUrl, key }.
 */
export async function storagePresignedPut(
  relKey: string,
  contentType = "application/octet-stream",
  expiresIn = 3600
): Promise<{ uploadUrl: string; fileUrl: string; key: string }> {
  const key = normalizeKey(relKey);
  const config = requireConfig();
  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
  const client = await createObjectStorageClient(config);
  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: config.bucket, Key: key, ContentType: contentType }),
    { expiresIn }
  );
  return { uploadUrl, fileUrl: buildStoragePublicUrl(key, config), key };
}

export async function storageDelete(relKey: string): Promise<void> {
  const key = normalizeKey(relKey);
  try {
    const config = requireConfig();
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await createObjectStorageClient(config);
    await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
  } catch {
    // Ignore delete errors — file may already be gone
  }
}
