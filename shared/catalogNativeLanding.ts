import { buildCatalogLandingBlocks, type CatalogLandingDraft, type CatalogLandingItem, type CatalogLandingGenerationContext } from "./catalogLanding";

const plain = (value:unknown) => String(value ?? "").replace(/<br\s*\/?\s*>/gi,"\n").replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'");
export type CatalogNativeBlock = { id:string; type:"banner"|"html"|"image"|"cta"|"catalog_comparison"; visible:boolean; data:Record<string,any> };
/** Converts only freshly generated blocks. Existing page blocks are never migrated. */
export function toCatalogNativeLandingBlocks(blocks:ReadonlyArray<{id:string;type:string;data:Record<string,any>}>, draft?:CatalogLandingDraft):CatalogNativeBlock[] {
  return blocks.map(block => {
    const d = structuredClone(block.data);
    const base = {id:block.id,visible:true};
    switch(block.type) {
      case "hero": return {...base,type:"banner",data:{...d,catalogNativeSection:true,
        headline:draft?.headline ?? plain(d.headline), subtext:draft?.introduction ?? plain(d.subheadline),
        backgroundType:d.bgType,backgroundColor:d.bgColor,gradientDirection:d.gradientDir,
        alignment:d.align,inlineMediaPosition:d.inlineMediaPlacement,
        ctaText:"Explore selected resources",ctaUrl:`#${String(block.id).replace(/_1$/,"")}_resources`,
        ctaBgColor:"#ffffff",ctaTextColor:"#0b1d35"}};
      case "text": return {...base,type:"html",data:{...d,catalogNativeSection:true,backgroundColor:d.bgColor}};
      case "image": return {...base,type:"image",data:{...d,catalogNativeSection:true,
        imageUrl:d.url,imageAlt:d.alt,alignment:d.align,backgroundColor:d.bgColor}};
      case "cta_standalone": return {...base,type:"cta",data:{...d,catalogNativeSection:true,
        headline:String(d.headline ?? "").replace(/<[^>]*>/g, "").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'"),
        ctaUrl:d.ctaLink,ctaBgColor:d.ctaColor,backgroundColor:d.bgColor,alignment:d.align,textColor:"#0b1d35"}};
      case "comparison_table": return {...base,type:"catalog_comparison",data:{...d,
        orgId:(d.catalogLandingGeneration as {orgId?:number}|undefined)?.orgId ??
          ((d.columns as Array<{itemRef?:{orgId?:number}}> |undefined)?.[0]?.itemRef?.orgId),
        catalogModule:true}};
      default: throw new Error("Unsupported generated comparison block.");
    }
  });
}
export function buildCatalogNativeLandingBlocks(draft:CatalogLandingDraft,sources:CatalogLandingItem[],prefix:string,context?:CatalogLandingGenerationContext,schoolAccent?:string) {
  return toCatalogNativeLandingBlocks(buildCatalogLandingBlocks(draft,sources,prefix,context,schoolAccent),draft)
    .map(block => ({...block,data:{...block.data,orgId:sources[0].orgId}}));
}
