import { catalogLandingButtonUrlSchema, catalogLandingImageUrlSchema } from "@shared/catalogLanding";
import { sanitize } from "@/lib/sanitize";

const text = (value:unknown) => typeof value === "string" ? value : "";
const color = (value:unknown,fallback:string) => typeof value === "string" && /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
function link(value:unknown) {
  if (typeof value === "string" && /^#[A-Za-z0-9_-]+$/.test(value)) return value;
  const result = catalogLandingButtonUrlSchema.safeParse(value);
  return result.success ? result.data : undefined;
}
/** Opt-in rendering for freshly generated native blocks; historical layouts are unchanged. */
export function CatalogNativePageSection({block}:{block:{id:string;type:string;data:Record<string,any>}}) {
  const d = block.data;
  const background = color(d.backgroundColor,"#eafbfd");
  const cta = link(d.ctaUrl);
  const image = catalogLandingImageUrlSchema.safeParse(d.inlineMediaUrl ?? d.imageUrl);
  if (block.type === "html") return <section className="min-w-0 max-w-full overflow-hidden px-3 py-4 sm:px-6" style={{backgroundColor:background}}><div className="min-w-0 max-w-full [overflow-wrap:anywhere] [&_a]:underline" dangerouslySetInnerHTML={{__html:sanitize(text(d.html))}} /></section>;
  if (block.type === "image") {
    const content = image.success ? <img src={image.data} alt={text(d.imageAlt)} loading="lazy" className="mx-auto max-h-80 w-full max-w-lg rounded-xl bg-black object-contain" /> : null;
    const href = link(d.linkUrl);
    return <section className="min-w-0 px-4 py-6" style={{backgroundColor:background}}>{href ? <a href={href}>{content}</a> : content}</section>;
  }
  if (block.type === "banner") return <section className="min-w-0 px-5 py-10 sm:px-8 sm:py-14" style={{background:`linear-gradient(to bottom right, ${color(d.gradientFrom,"#0b1d35")}, ${color(d.gradientTo,"#24abbc")})`,color:color(d.textColor,"#ffffff")}}><div className="mx-auto grid min-w-0 max-w-6xl items-center gap-8 md:grid-cols-2"><div className="min-w-0 [overflow-wrap:anywhere]"><h1 className="whitespace-pre-line text-3xl font-bold leading-tight sm:text-4xl">{text(d.headline)}</h1><p className="mt-5 whitespace-pre-line text-base leading-7">{text(d.subtext)}</p>{cta && <a href={cta} className="mt-6 inline-flex min-h-11 max-w-full items-center rounded-lg px-5 py-3 font-semibold" style={{backgroundColor:color(d.ctaBgColor,"#ffffff"),color:color(d.ctaTextColor,"#0b1d35")}}>{text(d.ctaText)}</a>}</div>{image.success && <img src={image.data} alt="Selected resource" loading="lazy" className="mx-auto max-h-80 w-full rounded-xl bg-black object-contain" />}</div></section>;
  return <section className="min-w-0 px-5 py-8 text-center [overflow-wrap:anywhere]" style={{backgroundColor:background,color:color(d.textColor,"#0b1d35")}}><h2 className="text-xl font-semibold">{text(d.headline)}</h2><p className="mt-3 text-sm leading-6">{text(d.subtext)}</p>{cta && <a href={cta} className="mt-5 inline-flex min-h-11 max-w-full items-center rounded-lg px-5 py-3 font-semibold" style={{backgroundColor:color(d.ctaBgColor,"#24abbc"),color:color(d.ctaTextColor,"#0b1d35")}}>{text(d.ctaText)}</a>}</section>;
}
