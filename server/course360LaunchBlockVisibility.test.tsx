// @vitest-environment jsdom
import React, { useContext, useEffect, useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  formatCourse360LocalDateTime,
  getCourse360VisibilityIssue,
  isCourse360BlockVisible,
  isCourse360VisibilityTimestamp,
  nextCourse360VisibilityBoundary,
  parseCourse360LocalDateTime,
} from "../shared/course360BlockVisibility";
import {
  Course360BlockVisibilityEditor,
  Course360BlockVisibilityEditorContext,
  Course360BlockVisibilitySettings,
  Course360PublishedBlockBoundary,
  Course360PublishedVisibilityContext,
  useCourse360PublishedBlockVisibility,
} from "../client/src/components/Course360BlockVisibility";

const NOW = Date.parse("2026-11-30T18:53:42.123Z");
const DAY = 86_400_000;
const MAX_TIMEOUT = 2_147_483_647;
const MAX_DATE = 8_640_000_000_000_000;
const range = (startsAt: unknown = NOW, endsAt: unknown = NOW + DAY) => ({
  visibilitySchedule: { mode: "range", startsAt, endsAt },
});

// The existing focused suite uses fork workers. Isolate DST fixtures from the
// caller's timezone and restore the inherited value without reading env files.
const originalTimezone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "America/New_York";
});
afterAll(() => {
  if (originalTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimezone;
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Course360 pure published visibility contract", () => {
  it("defaults missing metadata to always and never reads legacy/manual visibility keys", () => {
    for (const data of [
      {},
      { title: "Retained source" },
      { visibility: "hidden", hidden: true, isHidden: true },
    ]) {
      expect(isCourse360BlockVisible(data, NOW)).toBe(true);
      expect(nextCourse360VisibilityBoundary(data, NOW)).toBeNull();
      expect(getCourse360VisibilityIssue(data)).toBeNull();
    }
    expect(
      isCourse360BlockVisible(
        {
          visibilitySchedule: {
            mode: "always",
            startsAt: null,
            endsAt: "bad",
            other: "retained",
          },
        },
        NOW
      )
    ).toBe(true);
  });

  it("uses an inclusive start and exclusive removal instant with no grace period", () => {
    const data = range(NOW, NOW + 1000);
    expect(isCourse360BlockVisible(data, NOW - 1)).toBe(false);
    expect(isCourse360BlockVisible(data, NOW)).toBe(true);
    expect(isCourse360BlockVisible(data, NOW + 999)).toBe(true);
    expect(isCourse360BlockVisible(data, NOW + 1000)).toBe(false);
    expect(isCourse360BlockVisible(data, NOW + 1001)).toBe(false);
  });

  it("returns the next strictly future boundary", () => {
    const data = range(NOW, NOW + 1000);
    expect(nextCourse360VisibilityBoundary(data, NOW - 1)).toBe(NOW);
    expect(nextCourse360VisibilityBoundary(data, NOW)).toBe(NOW + 1000);
    expect(nextCourse360VisibilityBoundary(data, NOW + 999)).toBe(NOW + 1000);
    expect(nextCourse360VisibilityBoundary(data, NOW + 1000)).toBeNull();
    expect(nextCourse360VisibilityBoundary(data, NOW + 1001)).toBeNull();
    expect(
      nextCourse360VisibilityBoundary(
        {
          visibilitySchedule: {
            mode: "always",
            startsAt: NOW + 1,
            endsAt: NOW + 2,
          },
        },
        NOW
      )
    ).toBeNull();
  });

  it.each([
    [
      "missing start",
      { visibilitySchedule: { mode: "range", endsAt: NOW + DAY } },
    ],
    ["missing end", { visibilitySchedule: { mode: "range", startsAt: NOW } }],
    ["empty end", range(NOW, null)],
    ["empty start", range(null, NOW + DAY)],
    ["string timestamps", range(String(NOW), NOW + DAY)],
    ["NaN", range(NaN, NOW + DAY)],
    ["positive infinity", range(NOW, Infinity)],
    ["negative infinity", range(-Infinity, NOW + DAY)],
    ["fraction", range(NOW + 0.5, NOW + DAY)],
    ["unsafe integer", range(NOW, Number.MAX_SAFE_INTEGER + 1)],
    ["above date bounds", range(NOW, MAX_DATE + 1)],
    ["below date bounds", range(-MAX_DATE - 1, NOW)],
    ["equal dates", range(NOW, NOW)],
    ["reverse dates", range(NOW + DAY, NOW)],
    ["null schedule", { visibilitySchedule: null }],
    ["array schedule", { visibilitySchedule: [] }],
    ["unknown mode", { visibilitySchedule: { mode: "sometimes" } }],
    [
      "missing mode",
      { visibilitySchedule: { startsAt: NOW, endsAt: NOW + DAY } },
    ],
  ])(
    "fails hidden without timers for explicit malformed metadata: %s",
    (_label, data) => {
      expect(isCourse360BlockVisible(data, NOW)).toBe(false);
      expect(nextCourse360VisibilityBoundary(data, NOW)).toBeNull();
      expect(getCourse360VisibilityIssue(data)).toBeTypeOf("string");
    }
  );

  it("accepts the exact JavaScript date bounds and zero/negative timestamps", () => {
    expect(isCourse360VisibilityTimestamp(MAX_DATE)).toBe(true);
    expect(isCourse360VisibilityTimestamp(-MAX_DATE)).toBe(true);
    expect(isCourse360BlockVisible(range(-MAX_DATE, MAX_DATE), 0)).toBe(true);
    expect(isCourse360BlockVisible(range(0, 1), 0)).toBe(true);
    expect(isCourse360BlockVisible(range(-2, -1), -2)).toBe(true);
  });

  it("fails range evaluation safely for nonfinite clocks and never mutates frozen data", () => {
    const data = Object.freeze({
      title: "Source",
      visibilitySchedule: Object.freeze({
        mode: "range",
        startsAt: NOW,
        endsAt: NOW + DAY,
      }),
    });
    for (const now of [NaN, Infinity, -Infinity]) {
      expect(isCourse360BlockVisible(data, now)).toBe(false);
      expect(nextCourse360VisibilityBoundary(data, now)).toBeNull();
    }
    expect(isCourse360BlockVisible(data, NOW)).toBe(true);
    expect(nextCourse360VisibilityBoundary(data, NOW)).toBe(NOW + DAY);
    expect(getCourse360VisibilityIssue(data)).toBeNull();
    expect(data.visibilitySchedule).toEqual({
      mode: "range",
      startsAt: NOW,
      endsAt: NOW + DAY,
    });
  });
});

describe("strict local date inputs (focused runner timezone: America/New_York)", () => {
  it("converts local date/time to UTC numbers and formats in the actual timezone", () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(
      "America/New_York"
    );
    const timestamp = parseCourse360LocalDateTime("2026-11-30T13:53");
    expect(timestamp).toBe(Date.parse("2026-11-30T18:53:00Z"));
    expect(formatCourse360LocalDateTime(timestamp)).toBe("2026-11-30T13:53");
    expect(formatCourse360LocalDateTime(NOW)).toBe("2026-11-30T13:53");
    expect(NOW % 60000).not.toBe(0);
    expect(formatCourse360LocalDateTime(null)).toBe("");
    expect(formatCourse360LocalDateTime(NaN)).toBe("");
    expect(formatCourse360LocalDateTime(MAX_DATE)).toBe("");
  });

  it.each([
    "",
    "2026-11-30",
    "2026-11-30T13:53Z",
    "2026-11-30T13:53:00",
    "2026-2-01T01:01",
    "2026-02-29T01:01",
    "2026-04-31T01:01",
    "2026-00-30T13:53",
    "2026-13-01T00:00",
    "2026-11-00T00:00",
    "2026-11-30T24:00",
    "2026-11-30T13:60",
    "0000-01-01T00:00",
    " 2026-11-30T13:53",
  ])("rejects invalid/normalized/non-minute local input %s", value => {
    expect(parseCourse360LocalDateTime(value)).toBeNull();
  });

  it("supports leap days and early years without normalizing them into 1900", () => {
    expect(
      formatCourse360LocalDateTime(
        parseCourse360LocalDateTime("2028-02-29T12:30")
      )
    ).toBe("2028-02-29T12:30");
    expect(
      formatCourse360LocalDateTime(
        parseCourse360LocalDateTime("0099-01-01T12:30")
      )
    ).toBe("0099-01-01T12:30");
  });

  it("rejects the spring-forward gap and chooses the earlier fall-back occurrence", () => {
    expect(parseCourse360LocalDateTime("2026-03-08T02:30")).toBeNull();
    expect(parseCourse360LocalDateTime("2026-03-08T03:30")).toBe(
      Date.parse("2026-03-08T07:30:00Z")
    );
    expect(parseCourse360LocalDateTime("2026-11-01T01:30")).toBe(
      Date.parse("2026-11-01T05:30:00Z")
    );
    // Both UTC occurrences display the same local minute; formatting never mutates them.
    expect(
      formatCourse360LocalDateTime(Date.parse("2026-11-01T06:30:00Z"))
    ).toBe("2026-11-01T01:30");
  });
});

function SettingsHarness({
  initial,
  changed = () => undefined,
}: {
  initial: Record<string, unknown>;
  changed?: (data: Record<string, unknown>) => void;
}) {
  const [data, setData] = useState(initial);
  return (
    <Course360BlockVisibilitySettings
      data={data}
      onChange={next => {
        changed(next);
        setData(next);
      }}
    />
  );
}

function dateField(label: "Start date and time" | "Removal date and time") {
  return screen.getByLabelText(label) as HTMLInputElement;
}

describe("block-local controlled scheduling editor", () => {
  it("is an accessible no-write Always show control by default", () => {
    const change = vi.fn();
    render(
      <Course360BlockVisibilitySettings
        data={{ title: "Retained" }}
        onChange={change}
      />
    );
    expect(
      screen.getByRole("group", { name: "Published visibility" })
    ).toBeTruthy();
    expect(
      (screen.getByRole("radio", { name: "Always show" }) as HTMLInputElement)
        .checked
    ).toBe(true);
    expect(screen.queryByLabelText("Start date and time")).toBeNull();
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByText(/not access protection/)).toBeTruthy();
  });

  it("captures exact current milliseconds and editable +24h end only on enable", () => {
    const change = vi.fn();
    const nested = Object.freeze({ text: "Retained child" });
    const original = Object.freeze({
      title: "Retained title",
      hidden: true,
      visibility: "manual",
      nested,
    });
    render(<SettingsHarness initial={original} changed={change} />);
    fireEvent.click(screen.getByRole("radio", { name: "Set date range" }));
    const next = change.mock.calls[0][0];
    expect(next).toEqual({
      ...original,
      visibilitySchedule: { mode: "range", startsAt: NOW, endsAt: NOW + DAY },
    });
    expect(next).not.toBe(original);
    expect(next.nested).toBe(nested);
    expect(original).not.toHaveProperty("visibilitySchedule");
    expect(dateField("Start date and time").value).toBe("2026-11-30T13:53");
    expect(dateField("Removal date and time").value).toBe("2026-12-01T13:53");
    expect(screen.getByText(/America\/New_York/)).toBeTruthy();
    expect(screen.getByText(/earlier occurrence/)).toBeTruthy();
    expect(dateField("Removal date and time").disabled).toBe(false);
  });

  it("stores UTC numbers on date edits, null on empty input, and helpful errors", () => {
    const change = vi.fn();
    render(<SettingsHarness initial={range()} changed={change} />);
    fireEvent.change(dateField("Removal date and time"), {
      target: { value: "2026-12-02T10:20" },
    });
    expect(change.mock.lastCall?.[0].visibilitySchedule.endsAt).toBe(
      Date.parse("2026-12-02T15:20:00Z")
    );
    fireEvent.change(dateField("Removal date and time"), {
      target: { value: "" },
    });
    const invalid = change.mock.lastCall?.[0];
    expect(invalid.visibilitySchedule.endsAt).toBeNull();
    expect(JSON.parse(JSON.stringify(invalid))).toEqual(invalid);
    expect(isCourse360BlockVisible(invalid, NOW)).toBe(false);
    expect(screen.getByRole("alert").textContent).toContain("removal");
    expect(
      dateField("Removal date and time").getAttribute("aria-invalid")
    ).toBe("true");
    fireEvent.change(dateField("Removal date and time"), {
      target: { value: "2026-12-03T10:20" },
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("explains end-before-start and keeps invalid schedules editable", () => {
    const change = vi.fn();
    render(<SettingsHarness initial={range()} changed={change} />);
    fireEvent.change(dateField("Start date and time"), {
      target: { value: "" },
    });
    expect(change.mock.lastCall?.[0].visibilitySchedule.startsAt).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("start");
    fireEvent.change(dateField("Start date and time"), {
      target: { value: "2026-12-05T10:20" },
    });
    expect(screen.getByRole("alert").textContent).toContain("after the start");
    expect(dateField("Start date and time").disabled).toBe(false);
  });

  it("preserves retained range milliseconds, malformed values, extra metadata, and unrelated data across toggles", () => {
    const schedule = Object.freeze({
      mode: "range",
      startsAt: NOW,
      endsAt: NOW + DAY,
      custom: { label: "Keep me" },
    });
    const original = Object.freeze({
      title: "Keep source",
      children: ["a"],
      visibilitySchedule: schedule,
    });
    const change = vi.fn();
    render(<SettingsHarness initial={original} changed={change} />);
    fireEvent.click(screen.getByRole("radio", { name: "Always show" }));
    const always = change.mock.lastCall?.[0];
    expect(always.visibilitySchedule).toEqual({ ...schedule, mode: "always" });
    expect(always.children).toBe(original.children);
    vi.setSystemTime(NOW + DAY);
    fireEvent.click(screen.getByRole("radio", { name: "Set date range" }));
    expect(change.mock.lastCall?.[0]).toEqual(original);
    expect(change.mock.lastCall?.[0].visibilitySchedule).not.toBe(schedule);
    fireEvent.change(dateField("Removal date and time"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Always show" }));
    fireEvent.click(screen.getByRole("radio", { name: "Set date range" }));
    expect(change.mock.lastCall?.[0].visibilitySchedule.endsAt).toBeNull();
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("composes rapid controls without stale snapshots and accepts authoritative parent changes", () => {
    const change = vi.fn();
    const original = Object.freeze({ ...range(), title: "A" });
    const ui = render(
      <Course360BlockVisibilitySettings data={original} onChange={change} />
    );
    fireEvent.change(dateField("Start date and time"), {
      target: { value: "2026-12-02T10:20" },
    });
    const editedStart = change.mock.lastCall?.[0].visibilitySchedule.startsAt;
    fireEvent.change(dateField("Removal date and time"), {
      target: { value: "2026-12-03T10:20" },
    });
    expect(change.mock.lastCall?.[0].visibilitySchedule).toEqual({
      mode: "range",
      startsAt: editedStart,
      endsAt: Date.parse("2026-12-03T15:20:00Z"),
    });
    const incoming = {
      ...range(NOW + DAY, NOW + DAY * 2),
      title: "Authoritative B",
    };
    ui.rerender(
      <Course360BlockVisibilitySettings data={incoming} onChange={change} />
    );
    fireEvent.click(screen.getByRole("radio", { name: "Always show" }));
    expect(change.mock.lastCall?.[0]).toEqual({
      ...incoming,
      visibilitySchedule: { ...incoming.visibilitySchedule, mode: "always" },
    });
    expect(original.visibilitySchedule).toEqual(range().visibilitySchedule);
  });

  it("updates only the selected block data with independent radio groups", () => {
    const original = Object.freeze([
      Object.freeze({ id: "a", data: Object.freeze({ title: "A" }) }),
      Object.freeze({ id: "b", data: Object.freeze({ title: "B" }) }),
    ]);
    let saved: readonly { id: string; data: Record<string, unknown> }[] =
      original;
    function Blocks() {
      const [blocks, setBlocks] =
        useState<readonly { id: string; data: Record<string, unknown> }[]>(
          original
        );
      return (
        <>
          {blocks.map(block => (
            <section key={block.id} aria-label={`Block ${block.id}`}>
              <Course360BlockVisibilitySettings
                data={block.data}
                onChange={data =>
                  setBlocks(previous => {
                    saved = previous.map(item =>
                      item.id === block.id ? { ...item, data } : item
                    );
                    return saved;
                  })
                }
              />
            </section>
          ))}
        </>
      );
    }
    render(<Blocks />);
    const a = within(screen.getByRole("region", { name: "Block a" }));
    const b = within(screen.getByRole("region", { name: "Block b" }));
    fireEvent.click(a.getByRole("radio", { name: "Set date range" }));
    expect(saved[0].data).toHaveProperty("visibilitySchedule");
    expect(saved[1]).toBe(original[1]);
    expect(saved[1].data).not.toHaveProperty("visibilitySchedule");
    expect(
      (b.getByRole("radio", { name: "Always show" }) as HTMLInputElement)
        .checked
    ).toBe(true);
    expect(
      a.getByRole("radio", { name: "Set date range" }).getAttribute("name")
    ).not.toBe(
      b.getByRole("radio", { name: "Set date range" }).getAttribute("name")
    );
  });

  it("recovers unknown metadata by selecting an explicit mode", () => {
    render(
      <SettingsHarness initial={{ visibilitySchedule: null, title: "Keep" }} />
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Always show" }));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Set date range" }));
    expect(dateField("Start date and time").value).toBe("2026-11-30T13:53");
  });

  it("never reparses a saved later fall-back occurrence just by rendering or toggling", () => {
    const startsAt = Date.parse("2026-11-01T06:30:00.123Z");
    const change = vi.fn();
    render(
      <SettingsHarness
        initial={range(startsAt, startsAt + DAY)}
        changed={change}
      />
    );
    expect(dateField("Start date and time").value).toBe("2026-11-01T01:30");
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: "Always show" }));
    fireEvent.click(screen.getByRole("radio", { name: "Set date range" }));
    expect(change.mock.lastCall?.[0].visibilitySchedule.startsAt).toBe(
      startsAt
    );
  });
});

describe("live public-only boundary", () => {
  it("opts visible public descendants into a separate context without affecting editor defaults", () => {
    function ContextReader({ label }: { label: string }) {
      const published = useContext(Course360PublishedVisibilityContext);
      return (
        <span>
          {label}: {published ? "published" : "editor"}
        </span>
      );
    }
    const ui = render(
      <>
        <ContextReader label="Outside" />
        <Course360PublishedBlockBoundary data={{}}>
          <ContextReader label="Inside" />
        </Course360PublishedBlockBoundary>
      </>
    );
    expect(screen.getByText("Outside: editor")).toBeTruthy();
    expect(screen.getByText("Inside: published")).toBeTruthy();
    ui.rerender(
      <Course360PublishedBlockBoundary data={range(NOW + 1000, NOW + 2000)}>
        <ContextReader label="Future" />
      </Course360PublishedBlockBoundary>
    );
    expect(screen.queryByText("Future: published")).toBeNull();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText("Future: published")).toBeTruthy();
  });

  it("shows and removes while open at the exact instants without initially mounting hidden effects", () => {
    const mount = vi.fn();
    const unmount = vi.fn();
    function ProgressChild() {
      mount();
      useEffect(() => () => unmount(), []);
      return <span>Published lesson</span>;
    }
    const data = Object.freeze(range(NOW + 1000, NOW + 2000));
    render(
      <Course360PublishedBlockBoundary data={data}>
        <ProgressChild />
      </Course360PublishedBlockBoundary>
    );
    expect(mount).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(999));
    expect(screen.queryByText("Published lesson")).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText("Published lesson")).toBeTruthy();
    expect(mount).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(999));
    expect(unmount).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByText("Published lesson")).toBeNull();
    expect(unmount).toHaveBeenCalledTimes(1);
    expect(data.visibilitySchedule).toEqual(
      range(NOW + 1000, NOW + 2000).visibilitySchedule
    );
  });

  it("does not mount expired or invalid child content", () => {
    const renderChild = vi.fn();
    function Child() {
      renderChild();
      return <span>Must not mount</span>;
    }
    const ui = render(
      <Course360PublishedBlockBoundary data={range(NOW - 1000, NOW)}>
        <Child />
      </Course360PublishedBlockBoundary>
    );
    expect(renderChild).not.toHaveBeenCalled();
    ui.rerender(
      <Course360PublishedBlockBoundary data={range(NOW, null)}>
        <Child />
      </Course360PublishedBlockBoundary>
    );
    expect(renderChild).not.toHaveBeenCalled();
  });

  it("re-evaluates new data during render and clears old scheduled work", () => {
    const mount = vi.fn();
    function Child() {
      mount();
      return <span>New data child</span>;
    }
    const ui = render(
      <Course360PublishedBlockBoundary data={range(NOW + 5000, NOW + 10000)}>
        <Child />
      </Course360PublishedBlockBoundary>
    );
    expect(mount).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    ui.rerender(
      <Course360PublishedBlockBoundary data={range(NOW + 10000, NOW + 20000)}>
        <Child />
      </Course360PublishedBlockBoundary>
    );
    act(() => vi.advanceTimersByTime(5000));
    expect(mount).not.toHaveBeenCalled();
    ui.rerender(
      <Course360PublishedBlockBoundary data={{}}>
        <Child />
      </Course360PublishedBlockBoundary>
    );
    expect(screen.getByText("New data child")).toBeTruthy();
    expect(vi.getTimerCount()).toBe(0);
    ui.rerender(
      <Course360PublishedBlockBoundary data={range(NOW + 10000, NOW + 20000)}>
        <Child />
      </Course360PublishedBlockBoundary>
    );
    expect(screen.queryByText("New data child")).toBeNull();
  });

  it("chunks very long timeouts instead of overflowing or showing early", () => {
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    render(
      <Course360PublishedBlockBoundary
        data={range(NOW + MAX_TIMEOUT + 5000, NOW + MAX_TIMEOUT + 6000)}
      >
        <span>Long wait</span>
      </Course360PublishedBlockBoundary>
    );
    expect(setTimeoutSpy).toHaveBeenLastCalledWith(
      expect.any(Function),
      MAX_TIMEOUT
    );
    act(() => vi.advanceTimersByTime(MAX_TIMEOUT));
    expect(screen.queryByText("Long wait")).toBeNull();
    expect(setTimeoutSpy).toHaveBeenLastCalledWith(expect.any(Function), 5000);
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByText("Long wait")).toBeTruthy();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText("Long wait")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("corrects suspended/background tabs on visibilitychange or focus, including backward clock jumps", () => {
    render(
      <Course360PublishedBlockBoundary data={range(NOW + 1000, NOW + 2000)}>
        <span>Wake child</span>
      </Course360PublishedBlockBoundary>
    );
    vi.setSystemTime(NOW + 1500);
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.getByText("Wake child")).toBeTruthy();
    vi.setSystemTime(NOW + 3000);
    fireEvent.focus(window);
    expect(screen.queryByText("Wake child")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    vi.setSystemTime(NOW - 500);
    fireEvent.focus(window);
    expect(vi.getTimerCount()).toBe(1);
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByText("Wake child")).toBeTruthy();
    vi.setSystemTime(NOW + 5000);
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.queryByText("Wake child")).toBeNull();
  });

  it("allocates no timeouts or visibility/focus listeners for missing, always, or invalid schedules", () => {
    const documentAdd = vi.spyOn(document, "addEventListener");
    const windowAdd = vi.spyOn(window, "addEventListener");
    const timeout = vi.spyOn(globalThis, "setTimeout");
    const ui = render(
      <Course360PublishedBlockBoundary data={{}}>
        <span>Always child</span>
      </Course360PublishedBlockBoundary>
    );
    expect(screen.getByText("Always child")).toBeTruthy();
    ui.rerender(
      <Course360PublishedBlockBoundary
        data={{ visibilitySchedule: { mode: "always" } }}
      >
        <span>Always child</span>
      </Course360PublishedBlockBoundary>
    );
    ui.rerender(
      <Course360PublishedBlockBoundary data={range(NOW, null)}>
        <span>Invalid child</span>
      </Course360PublishedBlockBoundary>
    );
    expect(
      documentAdd.mock.calls.filter(([type]) => type === "visibilitychange")
    ).toHaveLength(0);
    expect(
      windowAdd.mock.calls.filter(([type]) => type === "focus")
    ).toHaveLength(0);
    expect(timeout).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("intersects nested schedules and does not mount a nested child early", () => {
    const child = vi.fn();
    function Child() {
      child();
      return <span>Nested child</span>;
    }
    render(
      <Course360PublishedBlockBoundary data={range(NOW + 1000, NOW + 4000)}>
        <Course360PublishedBlockBoundary data={range(NOW + 2000, NOW + 5000)}>
          <Child />
        </Course360PublishedBlockBoundary>
      </Course360PublishedBlockBoundary>
    );
    expect(child).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(child).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(2);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText("Nested child")).toBeTruthy();
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.queryByText("Nested child")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the exact listeners and outstanding timeout on unmount", () => {
    const documentAdd = vi.spyOn(document, "addEventListener");
    const documentRemove = vi.spyOn(document, "removeEventListener");
    const windowAdd = vi.spyOn(window, "addEventListener");
    const windowRemove = vi.spyOn(window, "removeEventListener");
    const timeout = vi.spyOn(globalThis, "setTimeout");
    const ui = render(
      <Course360PublishedBlockBoundary data={range(NOW + 1000, NOW + 2000)}>
        <span>Cleanup child</span>
      </Course360PublishedBlockBoundary>
    );
    const visibilityListener = documentAdd.mock.calls.find(
      ([type]) => type === "visibilitychange"
    )?.[1];
    const focusListener = windowAdd.mock.calls.find(
      ([type]) => type === "focus"
    )?.[1];
    expect(visibilityListener).toBeTypeOf("function");
    expect(focusListener).toBeTypeOf("function");
    expect(vi.getTimerCount()).toBe(1);
    ui.unmount();
    expect(documentRemove).toHaveBeenCalledWith(
      "visibilitychange",
      visibilityListener
    );
    expect(windowRemove).toHaveBeenCalledWith("focus", focusListener);
    expect(vi.getTimerCount()).toBe(0);
    const count = timeout.mock.calls.length;
    fireEvent.focus(window);
    fireEvent(document, new Event("visibilitychange"));
    act(() => vi.advanceTimersByTime(DAY));
    expect(timeout).toHaveBeenCalledTimes(count);
  });

  it("exposes the optional hook without changing hook counts when metadata changes", () => {
    function HookConsumer({ data }: { data: Record<string, unknown> }) {
      const visible = useCourse360PublishedBlockVisibility(data);
      const [text] = useState("Hook child");
      return visible ? <span>{text}</span> : null;
    }
    const ui = render(<HookConsumer data={{}} />);
    expect(screen.getByText("Hook child")).toBeTruthy();
    ui.rerender(<HookConsumer data={range(NOW + 1000, NOW + 2000)} />);
    expect(screen.queryByText("Hook child")).toBeNull();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText("Hook child")).toBeTruthy();
    ui.rerender(<HookConsumer data={{}} />);
    expect(screen.getByText("Hook child")).toBeTruthy();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("additive editor context wrapper", () => {
  it("keeps invalid/expired source editable and scopes nested settings IDs independently", () => {
    const change = vi.fn();
    function ContextReader({ label }: { label: string }) {
      const id = useContext(Course360BlockVisibilityEditorContext);
      return (
        <span>
          {label}: {id ?? "none"}
        </span>
      );
    }
    render(
      <>
        <ContextReader label="Outside" />
        <Course360BlockVisibilityEditor
          blockId="outer"
          data={range(NOW - DAY, NOW - 1)}
          onChange={change}
        >
          <ContextReader label="Outer" />
          <textarea
            aria-label="Retained outer content"
            defaultValue="Editable saved source"
          />
          <Course360BlockVisibilityEditor
            blockId="inner"
            data={range(NOW, null)}
            onChange={change}
          >
            <ContextReader label="Inner" />
            <textarea
              aria-label="Retained inner content"
              defaultValue="Editable nested source"
            />
          </Course360BlockVisibilityEditor>
          <ContextReader label="Restored outer" />
        </Course360BlockVisibilityEditor>
      </>
    );
    expect(screen.getByText("Outside: none")).toBeTruthy();
    expect(screen.getByText("Outer: outer")).toBeTruthy();
    expect(screen.getByText("Inner: inner")).toBeTruthy();
    expect(screen.getByText("Restored outer: outer")).toBeTruthy();
    expect(
      screen.getAllByRole("group", { name: "Published visibility" })
    ).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Retained outer content"), {
      target: { value: "Still editable" },
    });
    expect(
      (screen.getByLabelText("Retained outer content") as HTMLTextAreaElement)
        .value
    ).toBe("Still editable");
    expect(
      (screen.getByLabelText("Retained inner content") as HTMLTextAreaElement)
        .value
    ).toBe("Editable nested source");
    expect(change).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
