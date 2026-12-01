// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const m = vi.hoisted(() => ({ quiz: {} as any, dirty: false, status: {} as any, destinations: [] as any[], published: true, save: vi.fn(), create: vi.fn(), queries: vi.fn(), refreshScope: vi.fn(), refreshDestinations: vi.fn(), refreshPublication: vi.fn() }));
vi.mock("@/quiz-creator/store/quizStore", () => { const hook = Object.assign(() => ({ quiz: m.quiz }), { getState: () => ({ quiz: m.quiz, isDirty: m.dirty }) }); return { useQuizStore: hook }; });
vi.mock("@/quiz-creator/lib/useQuizCurrentCloudSave", () => ({ useQuizCurrentCloudSave: () => ({ saveCurrent: m.save }) }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  billing: { getAppSubscription: { useQuery: (...args: unknown[]) => { m.queries(...args); return { data: m.status, refetch: m.refreshScope }; } } },
  lmsAdmin: { listCoursesWithSections: { useQuery: () => ({ data: m.destinations, refetch: m.refreshDestinations }) }, createLesson: { useMutation: () => ({ mutateAsync: m.create }) } },
  quizMaker: { getPublishStatus: { useQuery: () => ({ data: { isPublished: m.published }, refetch: m.refreshPublication }) } },
} }));
import { Course360QuizCoursePublish } from "../client/src/components/Course360QuizCoursePublish";
beforeEach(() => {
  vi.clearAllMocks(); m.quiz = { meta: { id: "draft-a", cloudId: 17, nativeRevision: 2, title: "Saved quiz" }, questions: [] }; m.dirty = false; m.published = true; m.status = { orgId: 7, isActive: true };
  m.destinations = [{ id: 1, orgId: 7, title: "My school course", sections: [{ id: 2, courseId: 1, orgId: 7, title: "My section" }, { id: 9, courseId: 1, orgId: 8, title: "Foreign section" }] }, { id: 11, orgId: 8, title: "Foreign course", sections: [] }];
  m.save.mockResolvedValue(17); m.create.mockResolvedValue({ id: 21 });
  m.refreshScope.mockImplementation(async () => ({ data: m.status })); m.refreshDestinations.mockImplementation(async () => ({ data: m.destinations })); m.refreshPublication.mockImplementation(async () => ({ data: { isPublished: m.published } }));
});
afterEach(cleanup);
function open() { fireEvent.click(screen.getByRole("button", { name: "Add quiz to a course" })); }
function choose() { fireEvent.change(screen.getByLabelText("Course"), { target: { value: "1" } }); }
function submit() { return screen.getByRole("button", { name: "Add as a new quiz lesson" }); }

describe("explicit native Quiz Creator course assignment", () => {
  it("does not mount course or billing queries before the action is opened", () => {
    render(<Course360QuizCoursePublish />); expect(m.queries).not.toHaveBeenCalled(); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("filters foreign school courses and sections and creates one native scoped lesson after saving current edits", async () => {
    render(<Course360QuizCoursePublish />); open();
    expect(screen.queryByRole("option", { name: "Foreign course" })).toBeNull(); choose();
    expect(screen.queryByRole("option", { name: "Foreign section" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Section"), { target: { value: "2" } }); fireEvent.click(submit());
    await waitFor(() => expect(m.create).toHaveBeenCalledWith({ courseId: 1, sectionId: 2, title: "Saved quiz", type: "quiz", standaloneQuizId: 17 }));
    expect(m.save.mock.invocationCallOrder[0]).toBeLessThan(m.create.mock.invocationCallOrder[0]);
    expect(screen.getByRole("link", { name: "Open course curriculum" }).getAttribute("href")).toBe("/lms/courses/1/curriculum");
  });
  it("supports deliberate top-level assignment without a section", async () => {
    render(<Course360QuizCoursePublish />); open(); choose(); fireEvent.click(submit());
    await waitFor(() => expect(m.create).toHaveBeenCalledWith({ courseId: 1, title: "Saved quiz", type: "quiz", standaloneQuizId: 17 }));
  });
  it.each(["unpublished", "unsaved", "branching", "draw", "inactive"])("blocks unsupported or unready %s assignment without mutating quiz publication", reason => {
    if (reason === "unpublished") m.published = false;
    if (reason === "unsaved") m.quiz.meta.cloudId = undefined;
    if (reason === "branching") m.quiz.meta.branchingEnabled = true;
    if (reason === "draw") m.quiz.meta.drawConfig = { enabled: true };
    if (reason === "inactive") m.status.isActive = false;
    render(<Course360QuizCoursePublish />); open(); choose();
    expect((submit() as HTMLButtonElement).disabled).toBe(true); fireEvent.click(submit()); expect(m.create).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled();
  });
  it("retains a dirty draft and stops if current save rejects", async () => {
    m.dirty = true; m.save.mockRejectedValue(new Error("New edits were made while saving"));
    render(<Course360QuizCoursePublish />); open(); choose(); fireEvent.click(submit());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("New edits")); expect(m.create).not.toHaveBeenCalled(); expect(m.dirty).toBe(true);
  });
  it.each(["school", "destination", "publication", "workspace"])("rechecks fresh %s state after save", async reason => {
    m.save.mockImplementation(async () => { if (reason === "school") m.status = { orgId: 8, isActive: true }; if (reason === "destination") m.destinations = []; if (reason === "publication") m.published = false; if (reason === "workspace") m.quiz = { ...m.quiz, meta: { ...m.quiz.meta, id: "draft-b" } }; return 17; });
    render(<Course360QuizCoursePublish />); open(); choose(); fireEvent.click(submit());
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy()); expect(m.create).not.toHaveBeenCalled();
  });
  it("blocks same-tick duplicate requests", async () => {
    let resolve!: (value: number) => void; m.save.mockImplementation(() => new Promise(done => { resolve = done; }));
    render(<Course360QuizCoursePublish />); open(); choose(); const button = submit(); fireEvent.click(button); fireEvent.click(button);
    expect(m.save).toHaveBeenCalledTimes(1); await act(async () => { resolve(17); }); expect(m.create).toHaveBeenCalledTimes(1);
  });
  it("does not create after the assignment dialog is unmounted during save", async () => {
    let resolve!: (value: number) => void; m.save.mockImplementation(() => new Promise(done => { resolve = done; }));
    const view = render(<Course360QuizCoursePublish />); open(); choose(); fireEvent.click(submit()); view.unmount();
    await act(async () => { resolve(17); }); expect(m.create).not.toHaveBeenCalled();
  });
});
