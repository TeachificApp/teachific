/**
 * In-page checkout block: frames the school's own checkout page for one item
 * inside the current page, so buyers finish the purchase without leaving.
 *
 * - The item defaults to the product the page is about (course sales page,
 *   download page, webinar page, a lesson's course…) and can be changed in
 *   the block settings.
 * - Payment runs through the school's own Stripe (Connect or own gateway) via
 *   the hosted checkout page, which also shows the school's checkout terms.
 * - On editor canvases it shows a preview card instead of a live form.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Lock, ShoppingCart, ExternalLink } from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  IN_PAGE_CHECKOUT_HEIGHT_MESSAGE, IN_PAGE_CHECKOUT_TYPE_LABELS, IN_PAGE_CHECKOUT_CONTENT_TYPES,
  chooseInPageCheckoutSrc, type InPageCheckoutBlockData, type InPageCheckoutContentType,
} from "@/lib/inPageCheckout";
import { isLiveCheckoutPage, usePageCheckoutProduct, type PageCheckoutProduct } from "@/lib/pageCheckoutProduct";

function pickedProduct(data: InPageCheckoutBlockData): PageCheckoutProduct | null {
  if (data.contentType && data.slug && (IN_PAGE_CHECKOUT_CONTENT_TYPES as readonly string[]).includes(data.contentType)) {
    return { contentType: data.contentType, slug: data.slug };
  }
  return null;
}

export function InPageCheckoutBlock({ data }: { data: InPageCheckoutBlockData }) {
  const pageProduct = usePageCheckoutProduct();
  const picked = pickedProduct(data);
  const product = picked ?? pageProduct;
  const live = isLiveCheckoutPage();
  const maxWidth = data.maxWidth && data.maxWidth > 0 ? data.maxWidth : undefined;
  const minHeight = Math.max(320, Math.min(2400, Number(data.minHeight) || 720));

  if (!live) return <InPageCheckoutEditorPreview data={data} usesPageProduct={!picked} maxWidth={maxWidth} />;

  if (!product) {
    return (
      <section className="py-8 px-4">
        <div className="mx-auto rounded-xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-sm text-gray-500" style={{ maxWidth }}>
          Checkout isn't set up for this section yet.
        </div>
      </section>
    );
  }
  return <InPageCheckoutFrame product={product} heading={data.heading} minHeight={minHeight} maxWidth={maxWidth} />;
}

function InPageCheckoutFrame({ product, heading, minHeight, maxWidth }: { product: PageCheckoutProduct; heading?: string; minHeight: number; maxWidth?: number }) {
  const input = product.slug
    ? { contentType: product.contentType as InPageCheckoutContentType, slug: product.slug }
    : { pickerType: product.pickerType ?? product.contentType, id: product.id ?? 0 };
  const { data: target, isLoading, error } = trpc.lmsCheckout.getInPageCheckoutTarget.useQuery(input as any, { retry: false, staleTime: 5 * 60_000 });
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(minHeight);
  const [loaded, setLoaded] = useState(false);
  const src = useMemo(() => target ? chooseInPageCheckoutSrc(target) : null, [target]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return;
      const msg = event.data;
      if (msg && typeof msg === "object" && msg.type === IN_PAGE_CHECKOUT_HEIGHT_MESSAGE && Number.isFinite(msg.height)) {
        setHeight(Math.max(240, Math.min(6000, Math.ceil(msg.height))));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <section className="py-8 px-4" data-testid="in-page-checkout">
      <div className="mx-auto" style={{ maxWidth }}>
        {heading && <h2 className="text-2xl font-bold text-gray-900 mb-4 text-center">{heading}</h2>}
        {isLoading ? (
          <div className="flex items-center justify-center rounded-xl border bg-white" style={{ height: minHeight }}>
            <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
          </div>
        ) : error || !target || !src ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-sm text-gray-500">
            This item isn't available for checkout right now.
          </div>
        ) : !target.isAvailable ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-sm text-gray-500">
            {target.title} isn't on sale yet.
          </div>
        ) : (
          <div className="relative">
            {!loaded && (
              <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/70">
                <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
              </div>
            )}
            <iframe
              ref={frameRef}
              src={src}
              title={`Checkout — ${target.title}`}
              allow="payment *"
              onLoad={() => setLoaded(true)}
              className="w-full rounded-xl border-0 bg-transparent block"
              style={{ height, transition: "height 150ms ease-out" }}
            />
            <p className="mt-2 text-center text-[11px] text-gray-400">
              Trouble loading?{" "}
              <a href={src.replace(/[?&]embed=1/, "")} target="_blank" rel="noopener noreferrer" className="underline">Open checkout in a new tab</a>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function InPageCheckoutEditorPreview({ data, usesPageProduct, maxWidth }: { data: InPageCheckoutBlockData; usesPageProduct: boolean; maxWidth?: number }) {
  const typeLabel = data.contentType ? IN_PAGE_CHECKOUT_TYPE_LABELS[data.contentType as InPageCheckoutContentType] : null;
  return (
    <section className="py-8 px-4">
      <div className="mx-auto rounded-xl border-2 border-dashed border-teal-300 bg-teal-50/60 p-6" style={{ maxWidth }}>
        {data.heading && <h2 className="text-xl font-bold text-gray-900 mb-3 text-center">{data.heading}</h2>}
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-teal-600 p-2 text-white"><ShoppingCart size={18} /></div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900">In-page checkout</p>
            <p className="text-xs text-gray-600 mt-0.5">
              {usesPageProduct
                ? "Sells this page's product. Change it in the block settings."
                : <>Sells <strong>{data.itemTitle || data.slug}</strong>{typeLabel ? ` (${typeLabel})` : ""}.</>}
            </p>
            <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
              <Lock size={11} /> The live page shows the school's checkout form here — buyers pay without leaving the page.
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 opacity-60 pointer-events-none select-none" aria-hidden>
          <div className="h-8 rounded bg-white border" />
          <div className="h-8 rounded bg-white border" />
          <div className="col-span-2 h-8 rounded bg-white border" />
          <div className="col-span-2 h-10 rounded bg-teal-600" />
        </div>
      </div>
    </section>
  );
}

/** Editor settings shared by every page builder. */
export function InPageCheckoutSettings({ data, onChange }: { data: InPageCheckoutBlockData; onChange: (patch: Partial<InPageCheckoutBlockData>) => void }) {
  const { data: items, isLoading } = trpc.lmsCheckoutAdmin.listInPageCheckoutItems.useQuery(undefined, { staleTime: 60_000, retry: false });
  const value = data.contentType && data.slug ? `${data.contentType}::${data.slug}` : "";
  const grouped = useMemo(() => {
    const map = new Map<string, NonNullable<typeof items>>();
    for (const item of items ?? []) {
      const list = map.get(item.contentType) ?? [];
      list.push(item);
      map.set(item.contentType, list);
    }
    return Array.from(map.entries());
  }, [items]);
  const selectedMissing = value && items && !items.some(i => `${i.contentType}::${i.slug}` === value);

  return (
    <div className="space-y-3">
      <div className="text-xs text-teal-700 bg-teal-50 border border-teal-200 rounded p-2 leading-relaxed">
        <strong>In-page checkout</strong> puts the school's checkout form right on this page, so buyers never leave it.
        Paid items charge through the school's own Stripe; free items get instant access. The school's checkout terms show on the form.
      </div>
      <div>
        <label className="text-xs text-gray-500 block mb-1">Item to sell</label>
        <select
          value={value}
          onChange={e => {
            const next = e.target.value;
            if (!next) { onChange({ contentType: "", slug: "", itemTitle: "" }); return; }
            const [contentType, slug] = next.split("::");
            const item = items?.find(i => i.contentType === contentType && i.slug === slug);
            onChange({ contentType: contentType as InPageCheckoutContentType, slug, itemTitle: item?.title ?? "" });
          }}
          className="w-full h-8 text-xs rounded border border-gray-200 px-2 bg-white"
          data-testid="in-page-checkout-item"
        >
          <option value="">This page's product (default)</option>
          {selectedMissing && <option value={value}>{data.itemTitle || data.slug}</option>}
          {grouped.map(([type, list]) => (
            <optgroup key={type} label={IN_PAGE_CHECKOUT_TYPE_LABELS[type as InPageCheckoutContentType] ?? type}>
              {list.map(item => (
                <option key={`${item.contentType}::${item.slug}`} value={`${item.contentType}::${item.slug}`}>
                  {item.title} — {item.price > 0 ? `$${item.price.toFixed(2)}` : "Free"}{item.isLive ? "" : " (not published)"}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <p className="text-[10px] text-gray-400 mt-1">
          {isLoading ? "Loading your items…" : "Leave on the default to sell the course, download or webinar this page belongs to."}
        </p>
      </div>
      <div>
        <label className="text-xs text-gray-500 block mb-1">Heading (optional)</label>
        <input
          value={data.heading ?? ""}
          onChange={e => onChange({ heading: e.target.value })}
          placeholder="e.g. Complete your order"
          className="w-full h-8 text-xs rounded border border-gray-200 px-2"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs text-gray-500 block mb-1">Starting height (px)</label>
          <input type="number" min={320} max={2400} value={data.minHeight ?? 720}
            onChange={e => onChange({ minHeight: Number(e.target.value) || 720 })}
            className="w-full h-8 text-xs rounded border border-gray-200 px-2" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Max width (px, 0 = full)</label>
          <input type="number" min={0} max={2400} value={data.maxWidth ?? 1100}
            onChange={e => onChange({ maxWidth: Number(e.target.value) || 0 })}
            className="w-full h-8 text-xs rounded border border-gray-200 px-2" />
        </div>
      </div>
      <p className="text-[10px] text-gray-400 flex items-center gap-1"><ExternalLink size={10} /> The form grows to fit automatically on the live page.</p>
    </div>
  );
}
