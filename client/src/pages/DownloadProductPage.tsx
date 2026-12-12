import { useLocation, useParams, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { sanitize } from "@/lib/sanitize";
import { ArrowLeft, CheckCircle2, Download, FileText, Loader2 } from "lucide-react";
import { useMemo } from "react";
import { RenderBlock } from "@/pages/lms/CourseLanding";
import type { Block } from "@/components/BlockPreview";

/**
 * A digital download has two separate public pages:
 *
 * - Sales landing page, /downloads/:slug — built in the landing page editor
 *   ("Landing Page" tab → Open Full Builder). It sells the product and never
 *   lists the files. Buyers who already own it get a link to their download page.
 *   Falls back to a simple layout from the product settings when no blocks exist.
 *
 * - Download page, /downloads/:slug/files — what buyers get after purchase,
 *   edited in the "Download Page" tab: content blocks above and below the
 *   file list. Only buyers (or free products for signed-in users) can open it.
 *
 * Admins add ?preview=admin to see either page whatever the product's status.
 */
function parseBlocks(value: unknown): Block[] {
  if (!value) return [];
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed)
      ? parsed.filter((b: any) => b && typeof b.id === "string" && typeof b.type === "string" && b.data && typeof b.data === "object")
      : [];
  } catch {
    return [];
  }
}

function formatSize(bytes?: number | null) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">{children}</div>;
}

/** Buyer's download page: Download Page blocks above and below the file list. */
function DownloadFilesPage({ product, preview, salesHref }: { product: any; preview: boolean; salesHref: string }) {
  const { user, loading } = useAuth();
  const files = trpc.downloadsLearner.getDownloadFiles.useQuery(
    { productId: product.id, preview },
    { enabled: !!user, retry: false },
  );
  const full: any = files.data?.product;
  const blocksAbove = useMemo(() => parseBlocks(full?.memberPageBlocksAbove), [full?.memberPageBlocksAbove]);
  const blocksBelow = useMemo(() => parseBlocks(full?.memberPageBlocksBelow), [full?.memberPageBlocksBelow]);

  if (loading || (user && files.isLoading)) {
    return <Centered><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></Centered>;
  }
  if (!user || files.error) {
    return (
      <Centered>
        <h1 className="text-2xl font-semibold text-gray-900">{product.title}</h1>
        <p className="max-w-md text-gray-500">
          {!user ? "Sign in with the account you bought this with to see your files." : "This download page is for buyers of this product."}
        </p>
        <Button asChild variant="outline"><a href={salesHref}>View the product page</a></Button>
      </Centered>
    );
  }

  const list = files.data?.files ?? [];
  const renderBlocks = (blocks: Block[]) => blocks.map(block => (
    <RenderBlock
      key={block.id}
      block={block}
      course={product}
      onEnroll={() => document.getElementById("download-files")?.scrollIntoView({ behavior: "smooth" })}
      enrolling={false}
      ctaText="Download your files"
      price=""
      slug={product.slug}
      user={user as any}
    />
  ));

  return (
    <div className="min-h-screen bg-white">
      {renderBlocks(blocksAbove)}
      <section id="download-files" className="mx-auto max-w-3xl space-y-3 px-4 py-10">
        {blocksAbove.length === 0 && <h1 className="text-2xl font-bold text-gray-900">{product.title}</h1>}
        <h2 className="text-lg font-semibold text-gray-900">Your files</h2>
        {list.length === 0 ? (
          <p className="text-sm text-gray-500">No files have been added yet.</p>
        ) : (
          <ul className="divide-y rounded-lg border bg-white">
            {list.map((f: any) => (
              <li key={f.id} className="flex items-center justify-between gap-3 p-3">
                <span className="flex items-center gap-2 text-sm text-gray-800">
                  <FileText className="h-4 w-4 text-gray-400" />{f.fileName}
                  {f.fileSize ? <span className="text-xs text-gray-400">{formatSize(f.fileSize)}</span> : null}
                </span>
                <a href={f.fileUrl} className="inline-flex items-center gap-1 text-sm font-medium text-[var(--org-primary,#189aa1)] hover:underline">
                  <Download className="h-4 w-4" /> Download
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      {renderBlocks(blocksBelow)}
    </div>
  );
}

export default function DownloadProductPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [location] = useLocation();
  const isFilesPage = location.replace(/\/+$/, "").endsWith("/files");
  const search = useSearch();
  const preview = new URLSearchParams(search).get("preview") === "admin";
  const { user } = useAuth();
  const productQuery = trpc.downloadsPublic.getBySlug.useQuery({ slug, preview }, { retry: false });
  const product: any = productQuery.data;
  const purchased = trpc.downloadsLearner.hasPurchased.useQuery(
    { productId: product?.id ?? 0 },
    { enabled: !!user && !!product?.id && !isFilesPage, retry: false },
  );
  const blocks = useMemo(() => parseBlocks(product?.landingBlocks), [product?.landingBlocks]);

  if (productQuery.isLoading) {
    return <Centered><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></Centered>;
  }
  if (!product) {
    return (
      <Centered>
        <h1 className="text-2xl font-semibold text-gray-900">Download not found</h1>
        <p className="text-gray-500">This download doesn't exist or isn't available yet.</p>
      </Centered>
    );
  }

  const previewQuery = preview ? "?preview=admin" : "";
  const salesHref = `/downloads/${encodeURIComponent(product.slug)}${previewQuery}`;
  const filesHref = `/downloads/${encodeURIComponent(product.slug)}/files${previewQuery}`;
  const previewBanner = preview && (
    <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
      Preview of the {isFilesPage ? "download page" : "sales landing page"}
      {product.status && product.status !== "published" ? ` (status: ${product.status}, not visible to the public yet)` : ""}
      {" · "}
      <a className="font-medium underline" href={isFilesPage ? salesHref : filesHref}>
        View the {isFilesPage ? "sales landing page" : "download page"}
      </a>
    </div>
  );

  if (isFilesPage) {
    return <>{previewBanner}<DownloadFilesPage product={product} preview={preview} salesHref={salesHref} /></>;
  }

  const isFree = product.isFree || !Number(product.price);
  const ownsIt = !!purchased.data?.purchased || (isFree && !!user);
  const headline = product.landingHeadline || product.title;
  const body = product.landingBody || product.description;
  const checkoutHref = `/checkout/download/${encodeURIComponent(product.slug)}`;
  const priceLabel = isFree ? "Free" : `$${Number(product.price).toFixed(2)}`;
  const ownerBar = ownsIt && !preview && (
    <div className="flex flex-wrap items-center justify-center gap-3 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
      <CheckCircle2 className="h-4 w-4" /> You have access to this download.
      <a href={filesHref} className="font-semibold underline">Go to your download page</a>
    </div>
  );

  if (blocks.length > 0) {
    const onBuy = () => { window.location.href = ownsIt ? filesHref : checkoutHref; };
    return (
      <div className="min-h-screen bg-white">
        {previewBanner}
        {ownerBar}
        {blocks.map(block => (
          <RenderBlock
            key={block.id}
            block={block}
            course={product}
            onEnroll={onBuy}
            enrolling={false}
            ctaText={ownsIt ? "Go to your download page" : isFree ? "Get it free" : "Buy now"}
            price={priceLabel}
            slug={product.slug}
            user={user as any}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {previewBanner}
      {ownerBar}
      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          {product.thumbnailUrl && (
            <img src={product.thumbnailUrl} alt="" className="max-h-96 w-full object-cover" />
          )}
          <div className="space-y-4 p-6 sm:p-8">
            <h1 className="text-3xl font-bold text-gray-900">{headline}</h1>
            {product.subtitle && <p className="text-lg text-gray-600">{product.subtitle}</p>}
            {body && (
              <div className="prose max-w-none text-gray-700" dangerouslySetInnerHTML={{ __html: sanitize(body) }} />
            )}
            {Array.isArray(product.files) && product.files.length > 0 && (
              <p className="text-sm text-gray-500">
                Includes {product.files.length} file{product.files.length === 1 ? "" : "s"}
                {product.files.length === 1 && product.files[0].fileSize ? ` (${formatSize(product.files[0].fileSize)})` : ""}
              </p>
            )}
            <div className="flex items-center gap-4 pt-2">
              {ownsIt ? (
                <Button asChild size="lg"><a href={filesHref}><ArrowLeft className="mr-1 h-4 w-4 rotate-180" />Go to your download page</a></Button>
              ) : (
                <>
                  <span className="text-2xl font-semibold text-gray-900">{priceLabel}</span>
                  <Button asChild size="lg"><a href={checkoutHref}>{isFree ? "Get it free" : "Buy now"}</a></Button>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
