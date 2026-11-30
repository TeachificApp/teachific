import { createContext, type ReactNode } from "react";
import { Course360PublishedBlockBoundary } from "./Course360BlockVisibility";

/** Keep utility dispatch lazy: hidden blocks never execute their old renderer. */
export function Course360PublishedBlockContent({ render }: { render: () => ReactNode }) {
  return <>{render()}</>;
}

/** Public-only adapter for legacy PageBuilder's data-bearing block schema. */
export function course360PublishedRenderer<T extends { id?: string; data?: Record<string, unknown> }>(
  render: (block: T) => ReactNode,
) {
  return (block: T) => (
    <Course360PublishedBlockBoundary key={block.id} data={block.data ?? {}}>
      <Course360PublishedBlockContent render={() => render(block)} />
    </Course360PublishedBlockBoundary>
  );
}

/** Object identity, not serialized IDs: siblings can legitimately share an ID. */
export const Course360PublishedBlockInstanceContext = createContext<object | null>(null);

/**
 * Public custom renderers use separate outer/inner React instances. The outer
 * instance always calls only useContext; the inner instance retains every old
 * hook and handler. Visibility transitions unmount/mount the inner instance,
 * rather than changing the hook count of an existing instance. Nested blocks
 * get an independent boundary because their object identity differs.
 */
export function Course360PublishedBlockInstance({ block, children }: {
  block: { data?: Record<string, unknown> };
  children: ReactNode;
}) {
  return (
    <Course360PublishedBlockBoundary data={block.data ?? {}}>
      <Course360PublishedBlockInstanceContext.Provider value={block}>
        {children}
      </Course360PublishedBlockInstanceContext.Provider>
    </Course360PublishedBlockBoundary>
  );
}
