import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const m = vi.hoisted(() => ({
  update: vi.fn(), del: vi.fn(), move: vi.fn(), copy: vi.fn(), success: vi.fn(), error: vi.fn(),
  mutation: (fn: (input: unknown) => void) => () => ({
    isPending: false,
    mutate: (input: unknown, opts?: { onSuccess?: () => void }) => { fn(input); opts?.onSuccess?.(); },
  }),
}));
vi.mock("sonner", () => ({ toast: { success: m.success, error: m.error } }));
vi.mock("@/hooks/useOrgScope", () => ({ useOrgScope: () => ({ orgId: 17 }) }));
vi.mock("@/lib/trpc", () => ({ trpc: { lmsAdmin: {
  bulkUpdateLessons: { useMutation: m.mutation(i => m.update(i)) },
  bulkDeleteLessons: { useMutation: m.mutation(i => m.del(i)) },
  bulkMoveLessons: { useMutation: m.mutation(i => m.move(i)) },
  bulkCopyLessons: { useMutation: m.mutation(i => m.copy(i)) },
  listCourses: { useQuery: () => ({ data: { courses: [{ id: 5, orgId: 17, title: "This course", type: "course" }] } }) },
  getCourse: { useQuery: () => ({ data: { id: 5, orgId: 17, sections: [{ id: 50, title: "Week 1" }] } }) },
} } }));

import { useLessonSelection, LessonBulkActionsBar, LessonRowCheckbox, SelectAllCheckbox } from "./LessonBulkActions";

const LESSONS = [
  { id: 1, title: "Intro" }, { id: 2, title: "Setup" }, { id: 3, title: "Basics" }, { id: 4, title: "Wrap up" },
];

function Harness({ onDone = () => {} }: { onDone?: () => void }) {
  const selection = useLessonSelection(LESSONS.map(l => l.id));
  return (
    <div>
      <SelectAllCheckbox ids={LESSONS.map(l => l.id)} selection={selection} label="Select all lessons" />
      {LESSONS.map(l => <LessonRowCheckbox key={l.id} lessonId={l.id} title={l.title} selection={selection} />)}
      <LessonBulkActionsBar courseId={5} sections={[{ id: 50, title: "Week 1" }]} selection={selection} onDone={onDone} />
    </div>
  );
}

const box = (title: string) => screen.getByRole("checkbox", { name: `Select lesson ${title}` });

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("lesson bulk actions", () => {
  it("hides the action bar until a lesson is selected", () => {
    render(<Harness />);
    expect(screen.queryByRole("toolbar", { name: "Bulk lesson actions" })).toBeNull();
    fireEvent.click(box("Setup"));
    expect(screen.getByText("1 lesson selected")).toBeTruthy();
  });

  it("selects a range with shift-click and everything with select all", () => {
    render(<Harness />);
    fireEvent.click(box("Intro"));
    fireEvent.click(box("Basics"), { shiftKey: true });
    expect(screen.getByText("3 lessons selected")).toBeTruthy();
    expect(box("Wrap up").getAttribute("data-state")).toBe("unchecked");
    expect(screen.getByRole("checkbox", { name: "Select all lessons" }).getAttribute("data-state")).toBe("indeterminate");
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all lessons" }));
    expect(screen.getByText("4 lessons selected")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all lessons" }));
    expect(screen.queryByRole("toolbar")).toBeNull();
  });

  it("sends publish, draft and preview changes for the selected lessons in curriculum order", () => {
    const onDone = vi.fn();
    render(<Harness onDone={onDone} />);
    fireEvent.click(box("Basics"));
    fireEvent.click(box("Intro"));
    fireEvent.click(screen.getByRole("button", { name: /Publish/ }));
    expect(m.update).toHaveBeenLastCalledWith({ courseId: 5, lessonIds: [1, 3], lessonStatus: "published" });
    fireEvent.click(screen.getByRole("button", { name: /Set as draft/ }));
    expect(m.update).toHaveBeenLastCalledWith({ courseId: 5, lessonIds: [1, 3], lessonStatus: "draft" });
    fireEvent.click(screen.getByRole("button", { name: /Set as preview/ }));
    expect(m.update).toHaveBeenLastCalledWith({ courseId: 5, lessonIds: [1, 3], isPreview: true });
    fireEvent.click(screen.getByRole("button", { name: /Remove preview/ }));
    expect(m.update).toHaveBeenLastCalledWith({ courseId: 5, lessonIds: [1, 3], isPreview: false });
    expect(onDone).toHaveBeenCalledTimes(4);
  });

  it("asks before deleting and clears the selection afterwards", () => {
    render(<Harness />);
    fireEvent.click(box("Setup"));
    fireEvent.click(box("Wrap up"));
    fireEvent.click(screen.getByRole("button", { name: /^Delete$/ }));
    expect(m.del).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete 2 lessons" }));
    expect(m.del).toHaveBeenCalledWith({ courseId: 5, lessonIds: [2, 4] });
    expect(screen.queryByRole("toolbar")).toBeNull();
  });

  it("copies the selection to the chosen course and section", () => {
    render(<Harness />);
    fireEvent.click(box("Intro"));
    fireEvent.click(screen.getByRole("button", { name: /^Copy$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Copy 1 lesson" }));
    expect(m.copy).toHaveBeenCalledWith({ courseId: 5, lessonIds: [1], targetCourseId: 5, targetSectionId: null });
  });
});
