import { createContext, useContext, type ReactNode } from "react";
import {
  Course360PublishedBlockBoundary,
  Course360PublishedVisibilityContext,
} from "@/components/Course360BlockVisibility";

/** The exact block instance whose original renderer is already inside a boundary. */
export const Course360BlockVisibilityRenderContext = createContext<object | null>(null);

/**
 * Shared BlockPreview serves authors and learners. Decorate every block instance
 * once, but consult the schedule only on an explicitly published surface. Each
 * nested child gets its own boundary; editor previews never allocate timers or
 * hide invalid/out-of-window content. This adapter has no persistence, progress,
 * completion, enrollment, or other access-control side effects.
 */
export function Course360BlockVisibilityRender({ block, children }: {
  block: { data: Record<string, unknown> };
  children: ReactNode;
}) {
  const published = useContext(Course360PublishedVisibilityContext);
  const content = (
    <Course360BlockVisibilityRenderContext.Provider value={block}>
      {children}
    </Course360BlockVisibilityRenderContext.Provider>
  );
  return published
    ? <Course360PublishedBlockBoundary data={block.data ?? {}}>{content}</Course360PublishedBlockBoundary>
    : content;
}
