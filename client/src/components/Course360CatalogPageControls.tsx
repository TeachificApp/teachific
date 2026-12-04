import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CatalogLandingPageDialog } from "./CatalogLandingPageDialog";
import { useCourse360CatalogScope } from "@/hooks/useCourse360CatalogScope";
import { useCourse360CatalogTarget } from "@/hooks/useCourse360CatalogTarget";
import { findCatalogLandingGroups, replaceCatalogLandingGroup, type CatalogLandingBlock, type CatalogLandingGroup } from "@shared/catalogLandingRegeneration";
import { toCatalogNativeLandingBlocks } from "@shared/catalogNativeLanding";
import type { Block } from "./BlockPreview";

type Props<T extends CatalogLandingBlock> = {
  pageTitle:string; blocks:T[]; expectedOrgId:number|null; targetCourseId?:number; targetPageId?:number;
  native?:boolean; disabled?:boolean;
  onUpdateBlocks:(update:(previous:T[])=>T[])=>void;
};
export function Course360CatalogPageControls<T extends CatalogLandingBlock>(props:Props<T>) {
  const scope = useCourse360CatalogScope(props.expectedOrgId);
  const target = useCourse360CatalogTarget([props.expectedOrgId, props.targetCourseId, props.targetPageId, props.native]);
  return <Controls key={`${scope.key}:${target.key}`} {...props} ready={scope.ready} isScopeCurrent={() => target.isCurrent() && (scope.isCurrent?.() ?? scope.ready)} />;
}
function Controls<T extends CatalogLandingBlock>(props:Props<T> & {ready:boolean;isScopeCurrent:()=>boolean}) {
  const [open,setOpen] = useState(false);
  const [regeneration,setRegeneration] = useState<CatalogLandingGroup|null>(null);
  const [groupId,setGroupId] = useState("");
  const live = useRef(props);
  live.current = props;
  const groups = useMemo(()=>findCatalogLandingGroups(props.blocks).filter(group=>
    group.seed && group.seed.items.every(item=>item.orgId === props.expectedOrgId)),[props.blocks,props.expectedOrgId]);
  const selected = groups.find(group=>group.id === groupId) ?? groups[0];
  const disabled = !!props.disabled || !props.ready;
  function commit(added:Block[], snapshot?:CatalogLandingGroup) {
    const state = live.current;
    if (!state.ready || !state.isScopeCurrent() || state.disabled || !state.expectedOrgId) throw new Error("The editor or organization changed. Your current content is unchanged.");
    const replacement = (state.native ? toCatalogNativeLandingBlocks(added).map(block=>({...block,data:{...block.data,orgId:state.expectedOrgId}})) : added) as T[];
    const checkSize = (blocks:T[]) => {
      if (state.native && new TextEncoder().encode(JSON.stringify(blocks)).byteLength > 60000)
        throw new Error("The combined native page exceeds its existing storage capacity. Reduce the comparison selection or shorten summaries. Current blocks and the reviewed draft are unchanged.");
    };
    if (snapshot) {
      const result = replaceCatalogLandingGroup(state.blocks,snapshot,replacement);
      if (!result.ok) throw new Error(result.error);
      checkSize(result.blocks);
      if (!window.confirm("Replace only the selected comparison sections with this reviewed draft? Their current copy and layout will be replaced. All other blocks and page SEO remain unchanged. Save is still required."))
        throw new Error("Replacement cancelled. Your current content and reviewed draft are retained.");
    } else {
      checkSize([...state.blocks,...replacement]);
    }
    return new Promise<void>((resolve,reject)=>state.onUpdateBlocks(previous=>{
      if (!state.isScopeCurrent()) {
        queueMicrotask(()=>reject(new Error("The active organization changed. Existing content is unchanged.")));
        return previous;
      }
      const result = snapshot ? replaceCatalogLandingGroup(previous,snapshot,replacement) :
        {ok:true as const,blocks:[...previous,...replacement]};
      if (result.ok) {
        try { checkSize(result.blocks); }
        catch (error) { queueMicrotask(()=>reject(error)); return previous; }
      }
      queueMicrotask(()=>result.ok ? resolve() : reject(new Error(result.error)));
      return result.ok ? result.blocks : previous;
    }));
  }
  return <>
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Button type="button" variant="outline" disabled={disabled} onClick={()=>setOpen(true)} className="min-h-11 border-cyan-200 text-[#0b1d35] hover:bg-cyan-50">Compare items</Button>
      {groups.length > 1 && <select aria-label="Comparison to regenerate" value={selected?.id ?? ""} disabled={disabled} onChange={event=>setGroupId(event.target.value)} className="min-h-11 max-w-48 rounded border border-cyan-200 px-2 text-sm">{groups.map(group=><option value={group.id} key={group.id}>{group.seed?.title}</option>)}</select>}
      {selected && <Button type="button" variant="outline" disabled={disabled} onClick={()=>setRegeneration(selected)} className="min-h-11 border-cyan-200 text-[#0b1d35] hover:bg-cyan-50">Regenerate comparison</Button>}
    </div>
    {open && props.expectedOrgId && <CatalogLandingPageDialog expectedOrgId={props.expectedOrgId} targetCourseId={props.targetCourseId} targetPageId={props.targetPageId} initialTitle={props.pageTitle} onClose={()=>setOpen(false)} applyDisabled={disabled} applyLabel="Add Comparison Sections" onApply={async added=>{await commit(added);setOpen(false);}} />}
    {regeneration && props.expectedOrgId && <CatalogLandingPageDialog expectedOrgId={props.expectedOrgId} targetCourseId={props.targetCourseId} targetPageId={props.targetPageId} initialTitle={regeneration.seed?.title ?? props.pageTitle} initialDetails={regeneration.seed?.details} initialAudience={regeneration.seed?.audience} initialGoal={regeneration.seed?.goal} initialGroup={regeneration} regeneration onClose={()=>setRegeneration(null)} applyDisabled={disabled} applyLabel="Apply Regenerated Comparison" onApply={async added=>{await commit(added,regeneration);setRegeneration(null);}} />}
  </>;
}
