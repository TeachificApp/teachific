import { useParams, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { sanitize } from "@/lib/sanitize";
import { Download, FileText, Loader2 } from "lucide-react";
import { useMemo } from "react";
import { RenderBlock } from "@/pages/lms/CourseLanding";
import type { Block } from "@/components/BlockPreview";

/**
 * Public page for a digital download at /downloads/:slug, plus the buyer's
 * file list at /downloads/:slug/files. The admin "Preview" link opens
 * /downloads/:slug?preview=admin, which shows the page and files to school
 * admins whatever the product's status.
 *
 * When the school has built a page in the landing page editor, that page is
 * shown. The simple layout from the product settings is only the fallback for
 * products with no landing page blocks.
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

function FileList({ productId, preview }: { productId: number; preview: boolean }) {
  const files = trpc.downloadsLearner.getDownloadFiles.useQuery({ productId, preview }, { retry: false });
  if (files.isLoading) return <p className="text-sm text-gray-500">Loading files…</p>;
  if (files.error) return null;
  const list = files.data?.files ?? [];
  if (!list.length) return <p className="text-sm text-gray-500">No files have been added yet.</p>;
  return (
    <ul className="divide-y rounded-lg border bg-white">
      {list.map((f: any) => (
        <li key={f.id} className="flex items-center justify-between gap-3 p-3">
          <span className="flex items-center gap-2 text-sm text-gray-800"><FileText className="h-4 w-4 text-gray-400" />{f.fileName}</span>
          <a href={f.fileUrl} className="inline-flex items-center gap-1 text-sm font-medium text-[var(--org-primary,#189aa1)] hover:underline">
            <Download className="h-4 w-4" /> Download
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function DownloadProductPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const search = useSearch();
  const preview = new URLSearchParams(search).get("preview") === "admin";
  const { user } = useAuth();
  const productQuery = trpc.downloadsPublic.getBySlug.useQuery({ slug, preview }, { retry: false });
  const product: any = productQuery.data;
  const blocks = useMemo(() => parseBlocks(product?.landingBlocks), [product?.landingBlocks]);
  const purchased = trpc.downloadsLearner.hasPurchased.useQuery(
    { productId: product?.id ?? 0 },
    { enabled: !!user && !!product?.id, retry: false },
  );

  if (productQuery.isLoading) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>;
  }
  if (!product) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 p-6 text-center">
        <h1 className="text-2xl font-semibold text-gray-900">Download not found</h1>
        <p className="text-gray-500">This download doesn't exist or isn't available yet.</p>
      </div>
    );
  }

  const isFree = product.isFree || !Number(product.price);
  const canSeeFiles = preview || purchased.data?.purchased || (isFree && !!user);
  const headline = product.landingHeadline || product.title;
  const body = product.landingBody || product.description;
  const checkoutHref = `/checkout/download/${encodeURIComponent(product.slug)}`;
  const priceLabel = isFree ? "Free" : `$${Number(product.price).toFixed(2)}`;
  const previewBanner = preview && (
    <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
      Preview{product.status && product.status !== "published" ? ` (status: ${product.status}, not visible to the public yet)` : ""}
    </div>
  );
  const filesSection = canSeeFiles && (
    <section className="mx-auto mt-6 max-w-3xl space-y-3 px-4 pb-10">
      <h2 className="text-lg font-semibold text-gray-900">Your files</h2>
      <FileList productId={product.id} preview={preview} />
    </section>
  );

  if (blocks.length > 0) {
    const onBuy = () => {
      if (canSeeFiles) {
        document.getElementById("download-files")?.scrollIntoView({ behavior: "smooth" });
        return;
      }
      window.location.href = checkoutHref;
    };
    return (
      <div className="min-h-screen bg-white">
        {previewBanner}
        {blocks.map(block => (
          <RenderBlock
            key={block.id}
            block={block}
            course={{ ...product, orgId: product.orgId }}
            onEnroll={onBuy}
            enrolling={false}
            ctaText={canSeeFiles ? "View your files" : isFree ? "Get it free" : "Buy now"}
            price={priceLabel}
            slug={product.slug}
            user={user as any}
          />
        ))}
        <div id="download-files">{filesSection}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {previewBanner}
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
            {!canSeeFiles && (
              <div className="flex items-center gap-4 pt-2">
                <span className="text-2xl font-semibold text-gray-900">{priceLabel}</span>
                <Button asChild size="lg"><a href={checkoutHref}>{isFree ? "Get it free" : "Buy now"}</a></Button>
              </div>
            )}
          </div>
        </div>
        {canSeeFiles && (
          <section className="mt-6 space-y-3">
            <h2 className="text-lg font-semibold text-gray-900">Your files</h2>
            <FileList productId={product.id} preview={preview} />
          </section>
        )}
      </main>
    </div>
  );
}
