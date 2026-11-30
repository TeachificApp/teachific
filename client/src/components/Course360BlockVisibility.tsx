import {
  createContext,
  useEffect,
  useId,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import {
  formatCourse360LocalDateTime,
  getCourse360VisibilityIssue,
  isCourse360BlockVisible,
  isCourse360VisibilityTimestamp,
  nextCourse360VisibilityBoundary,
  parseCourse360LocalDateTime,
} from "@shared/course360BlockVisibility";

const DAY_MS = 86_400_000;
const MAX_TIMEOUT_MS = 2_147_483_647;

function scheduleRecord(
  data: Record<string, unknown>
): Record<string, unknown> {
  const value = data.visibilitySchedule;
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Controlled, block-local editor only. No persistence, filtering, or network calls. */
export function Course360BlockVisibilitySettings({
  data,
  onChange,
}: {
  data: Record<string, unknown>;
  onChange: (data: Record<string, unknown>) => void;
}) {
  const id = useId();
  // Compose rapid events before a controlled parent's next render without ever
  // mutating its data. A new parent snapshot is authoritative (including undo).
  const latest = useRef(data);
  const previousProp = useRef(data);
  if (previousProp.current !== data) {
    latest.current = data;
    previousProp.current = data;
  }
  const schedule = scheduleRecord(data);
  const mode = data.visibilitySchedule === undefined ? "always" : schedule.mode;
  const issue = getCourse360VisibilityIssue(data);
  const timezone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";
  const descriptionId = `${id}-description`;
  const issueId = `${id}-issue`;
  const inputClass =
    "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#0b1d35] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--org-accent,#24abbc)]";

  function updateSchedule(changes: Record<string, unknown>) {
    const snapshot = latest.current;
    const next = {
      ...snapshot,
      visibilitySchedule: { ...scheduleRecord(snapshot), ...changes },
    };
    latest.current = next;
    onChange(next);
  }

  function chooseMode(nextMode: "always" | "range") {
    const previous = scheduleRecord(latest.current);
    if (nextMode === "always") {
      updateSchedule({ mode: "always" });
      return;
    }
    const now = Date.now();
    const hasStart = Object.prototype.hasOwnProperty.call(previous, "startsAt");
    const hasEnd = Object.prototype.hasOwnProperty.call(previous, "endsAt");
    const start = hasStart ? previous.startsAt : now;
    updateSchedule({
      mode: "range",
      startsAt: start,
      endsAt: hasEnd
        ? previous.endsAt
        : (isCourse360VisibilityTimestamp(start) ? start : now) + DAY_MS,
    });
  }

  return (
    <fieldset
      className="space-y-3 rounded-lg border bg-white p-4 text-[#0b1d35]"
      style={{ borderColor: "var(--org-primary, #24abbc)" }}
      aria-describedby={`${descriptionId}${issue ? ` ${issueId}` : ""}`}
    >
      <legend className="px-1 text-sm font-semibold">
        Published visibility
      </legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name={`${id}-mode`}
            value="always"
            checked={mode === "always"}
            onChange={() => chooseMode("always")}
            className="accent-[var(--org-primary,#24abbc)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--org-accent,#24abbc)]"
          />
          Always show
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name={`${id}-mode`}
            value="range"
            checked={mode === "range"}
            onChange={() => chooseMode("range")}
            className="accent-[var(--org-primary,#24abbc)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--org-accent,#24abbc)]"
          />
          Set date range
        </label>
      </div>
      {mode === "range" && (
        <div className="space-y-3">
          <span className="inline-block rounded bg-cyan-50 px-2 py-1 text-xs font-medium text-[#0b1d35]">
            Scheduled date range
          </span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm" htmlFor={`${id}-start`}>
              <span className="block font-medium">Start date and time</span>
              <input
                id={`${id}-start`}
                type="datetime-local"
                step="60"
                required
                className={inputClass}
                value={formatCourse360LocalDateTime(schedule.startsAt)}
                aria-invalid={Boolean(issue)}
                aria-describedby={`${descriptionId}${issue ? ` ${issueId}` : ""}`}
                onChange={event =>
                  updateSchedule({
                    startsAt: parseCourse360LocalDateTime(
                      event.currentTarget.value
                    ),
                  })
                }
              />
            </label>
            <label className="space-y-1 text-sm" htmlFor={`${id}-end`}>
              <span className="block font-medium">Removal date and time</span>
              <input
                id={`${id}-end`}
                type="datetime-local"
                step="60"
                required
                className={inputClass}
                value={formatCourse360LocalDateTime(schedule.endsAt)}
                aria-invalid={Boolean(issue)}
                aria-describedby={`${descriptionId}${issue ? ` ${issueId}` : ""}`}
                onChange={event =>
                  updateSchedule({
                    endsAt: parseCourse360LocalDateTime(
                      event.currentTarget.value
                    ),
                  })
                }
              />
            </label>
          </div>
          <p className="text-xs text-slate-600">
            Times shown in {timezone} (your browser timezone); saved as UTC. The
            default removal is 24 hours after the start and can be edited.
          </p>
          <p className="text-xs text-slate-600">
            Defaults keep the exact current time; fields display minutes.
            Editing a date sets seconds to zero. Nonexistent daylight-saving
            times are invalid; repeated times use the earlier occurrence.
          </p>
        </div>
      )}
      <p id={descriptionId} className="text-xs text-slate-600">
        Only the published display is scheduled. Start is inclusive; removal is
        exclusive. Your block and editor content remain saved and editable. This
        is not access protection.
      </p>
      {issue && (
        <p id={issueId} role="alert" className="text-sm text-red-700">
          {issue} Invalid date ranges stay hidden on published pages until
          corrected.
        </p>
      )}
    </fieldset>
  );
}

/**
 * Call unconditionally at a public renderer's top level, never after other hooks
 * or in a variable-length loop. Prefer the boundary below for safe composition.
 * Presentation only: no resource authorization or progress/access side effects.
 */
export function useCourse360PublishedBlockVisibility(
  data: Record<string, unknown>
): boolean {
  const [, refresh] = useReducer((value: number) => value + 1, 0);
  const schedule = scheduleRecord(data);
  const issue = getCourse360VisibilityIssue(data);
  const active = schedule.mode === "range" && issue === null;
  const startsAt = active ? (schedule.startsAt as number) : null;
  const endsAt = active ? (schedule.endsAt as number) : null;

  useEffect(() => {
    // Always/missing/invalid schedules have no clock-driven transitions and do
    // not allocate timers or global listeners.
    if (startsAt === null || endsAt === null) return;
    const snapshot = {
      visibilitySchedule: { mode: "range", startsAt, endsAt },
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;

    function synchronize() {
      if (disposed) return;
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      const now = Date.now();
      refresh();
      const boundary = nextCourse360VisibilityBoundary(snapshot, now);
      if (boundary !== null) {
        // Browsers overflow larger delays. Chain bounded chunks instead of
        // polling or firing early; recompute the actual clock on every wakeup.
        timer = setTimeout(
          synchronize,
          Math.min(MAX_TIMEOUT_MS, Math.max(1, boundary - now))
        );
      }
    }

    document.addEventListener("visibilitychange", synchronize);
    window.addEventListener("focus", synchronize);
    synchronize();
    return () => {
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
      document.removeEventListener("visibilitychange", synchronize);
      window.removeEventListener("focus", synchronize);
    };
  }, [startsAt, endsAt]);

  // Consult new props and the clock during the render itself, not a stale
  // effect snapshot: hidden descendants must never mount before filtering.
  return isCourse360BlockVisible(data, Date.now());
}

/** Opt-in signal for shared previews: the editor default stays unscheduled. */
export const Course360PublishedVisibilityContext =
  createContext<boolean>(false);

/** Published surfaces only. Never wrap the editor or delete/filter source data. */
export function Course360PublishedBlockBoundary({
  data,
  children,
}: {
  data: Record<string, unknown>;
  children: ReactNode;
}) {
  const visible = useCourse360PublishedBlockVisibility(data);
  return visible ? (
    <Course360PublishedVisibilityContext.Provider value={true}>
      {children}
    </Course360PublishedVisibilityContext.Provider>
  ) : null;
}

/** Identifies the settings instance already decorated by the editor wrapper. */
export const Course360BlockVisibilityEditorContext = createContext<
  string | null
>(null);

/**
 * Additive editor integration point. This never consults the visibility clock:
 * even expired/invalid block content and nested settings remain fully editable.
 */
export function Course360BlockVisibilityEditor({
  blockId,
  data,
  onChange,
  children,
}: {
  blockId: string;
  data: Record<string, unknown>;
  onChange: (data: Record<string, unknown>) => void;
  children: ReactNode;
}) {
  return (
    <Course360BlockVisibilityEditorContext.Provider value={blockId}>
      <Course360BlockVisibilitySettings data={data} onChange={onChange} />
      {children}
    </Course360BlockVisibilityEditorContext.Provider>
  );
}
