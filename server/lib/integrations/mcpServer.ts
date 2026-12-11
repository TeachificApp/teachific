/**
 * Course360 MCP server (Streamable HTTP, JSON responses, stateless).
 * Each request is bound to one school, either by a Claude OAuth token or by a
 * school API key, and every tool works only inside that school.
 */
import { getDb } from "../../db";
import {
  addLesson, addSection, createDraftCourse, enrollStudentByEmail, getCourseOutline, listCourses, listEnrollments,
  schoolSummary, searchMembers, textBlock,
} from "./schoolData";

export type McpSchool = { orgId: number; userId: number | null; via: "oauth" | "api_key" };

const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: Record<string, unknown>;
  run: (args: any, school: McpSchool) => Promise<unknown>;
};

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const int = (description: string) => ({ type: "integer", description });
const str = (description: string, maxLength = 500) => ({ type: "string", description, maxLength });
const read = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const write = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

async function database() {
  const db = await getDb();
  if (!db) throw new Error("Course360 database is unavailable. Try again shortly.");
  return db;
}

export const MCP_TOOLS: Tool[] = [
  {
    name: "get_school_overview", title: "School overview",
    description: "Name and headline numbers for the connected Course360 school: courses, students, enrollments, completions and enrollments in the last 30 days.",
    inputSchema: obj({}), annotations: read,
    run: async (_a, s) => schoolSummary(await database(), s.orgId),
  },
  {
    name: "list_courses", title: "List courses",
    description: "List the school's courses (newest first) with id, title, status (draft, public, hidden, private, archived) and price.",
    inputSchema: obj({ query: str("Optional text to match in the course title", 255), status: { type: "string", enum: ["draft", "public", "hidden", "private", "archived"] }, limit: int("Maximum results, 1-200 (default 50)") }),
    annotations: read,
    run: async (a, s) => listCourses(await database(), s.orgId, { query: a.query, status: a.status, limit: a.limit }),
  },
  {
    name: "get_course", title: "Get course outline",
    description: "Get one course's sections and lessons. Set include_lesson_text to also get each lesson's text (trimmed), e.g. to review or summarize the course.",
    inputSchema: obj({ course_id: int("Course id from list_courses"), include_lesson_text: { type: "boolean", description: "Include lesson text (default false)" } }, ["course_id"]),
    annotations: read,
    run: async (a, s) => getCourseOutline(await database(), s.orgId, a.course_id, { includeText: !!a.include_lesson_text }),
  },
  {
    name: "create_course", title: "Create a draft course",
    description: "Create a new DRAFT course in the school, optionally with sections and text lessons (lesson content is HTML: headings, paragraphs, lists, tables, links, images). The school reviews and publishes it in Course360; nothing is shown to students until then.",
    inputSchema: obj({
      title: str("Course title", 255),
      subtitle: str("Short subtitle", 500),
      description_html: str("Course description as HTML", 20000),
      sections: {
        type: "array", maxItems: 50, description: "Sections in order, each with lessons in order",
        items: obj({ title: str("Section title", 255), lessons: { type: "array", maxItems: 100, items: obj({ title: str("Lesson title", 255), html: str("Lesson content as HTML", 200000) }, ["title", "html"]) } }, ["title"]),
      },
    }, ["title"]),
    annotations: write,
    run: async (a, s) => {
      const db = await database();
      const course = await createDraftCourse(db, s.orgId, { title: a.title, subtitle: a.subtitle, description: a.description_html, createdByUserId: s.userId });
      let lessons = 0;
      for (const section of (a.sections ?? []) as { title: string; lessons?: { title: string; html: string }[] }[]) {
        const { id: sectionId } = await addSection(db, s.orgId, course.id, section.title);
        for (const lesson of section.lessons ?? []) {
          await addLesson(db, s.orgId, { courseId: course.id, sectionId, title: lesson.title, blocks: [textBlock(lesson.html)] });
          lessons++;
        }
      }
      return { course_id: course.id, slug: course.slug, status: "draft", sections: (a.sections ?? []).length, lessons, edit_path: `/lms/courses/${course.id}` };
    },
  },
  {
    name: "add_section", title: "Add a section",
    description: "Add a section (module) to the end of an existing course.",
    inputSchema: obj({ course_id: int("Course id"), title: str("Section title", 255) }, ["course_id", "title"]),
    annotations: write,
    run: async (a, s) => ({ section_id: (await addSection(await database(), s.orgId, a.course_id, a.title)).id }),
  },
  {
    name: "add_lesson", title: "Add a text lesson",
    description: "Add a text lesson (HTML content) to a course, optionally inside a section. Set draft=true to keep it hidden from students until the school publishes it.",
    inputSchema: obj({ course_id: int("Course id"), section_id: int("Section id from get_course (optional)"), title: str("Lesson title", 255), html: str("Lesson content as HTML", 200000), draft: { type: "boolean", description: "Create as a draft lesson (default false)" } }, ["course_id", "title", "html"]),
    annotations: write,
    run: async (a, s) => ({ lesson_id: (await addLesson(await database(), s.orgId, { courseId: a.course_id, sectionId: a.section_id ?? null, title: a.title, blocks: [textBlock(a.html)], draft: !!a.draft })).id }),
  },
  {
    name: "list_students", title: "Find students",
    description: "Search the school's members and students by name or email (newest first), with how many courses each is enrolled in.",
    inputSchema: obj({ query: str("Name or email to search for", 255), limit: int("Maximum results, 1-200 (default 25)") }),
    annotations: read,
    run: async (a, s) => searchMembers(await database(), s.orgId, { query: a.query, limit: a.limit }),
  },
  {
    name: "list_enrollments", title: "List enrollments",
    description: "Recent enrollments in the school, optionally for one course or only completed ones, with student, progress and dates.",
    inputSchema: obj({ course_id: int("Only this course (optional)"), completed_only: { type: "boolean", description: "Only completed enrollments" }, limit: int("Maximum results, 1-200 (default 25)") }),
    annotations: read,
    run: async (a, s) => listEnrollments(await database(), s.orgId, { courseId: a.course_id, completedOnly: !!a.completed_only, limit: a.limit }),
  },
  {
    name: "enroll_student", title: "Enroll a student",
    description: "Enroll a person in one of the school's courses by email. Creates their student account if they don't have one and sends the school's enrollment email unless send_email is false. Confirm with the user before enrolling.",
    inputSchema: obj({ course_id: int("Course id"), email: str("Student email", 320), name: str("Student name (optional)", 255), send_email: { type: "boolean", description: "Send the enrollment email (default true)" } }, ["course_id", "email"]),
    annotations: { ...write, openWorldHint: true },
    run: async (a, s) => enrollStudentByEmail(await database(), s.orgId, { courseId: a.course_id, email: a.email, name: a.name, source: "claude", sendEmail: a.send_email !== false }),
  },
];

type JsonRpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: any };

const rpcResult = (id: JsonRpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const rpcError = (id: JsonRpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

export async function handleMcpMessage(message: JsonRpc, school: McpSchool) {
  if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") return rpcError(message?.id, -32600, "Invalid request");
  const isNotification = message.id === undefined;
  switch (message.method) {
    case "initialize": {
      const requested = message.params?.protocolVersion;
      return rpcResult(message.id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(requested) ? requested : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "course360", title: "Course360", version: "1.0.0" },
        instructions: "Tools for one Course360 school (online courses). New courses are created as drafts for the school to review. Always confirm with the user before enrolling students.",
      });
    }
    case "ping":
      return rpcResult(message.id, {});
    case "tools/list":
      return rpcResult(message.id, { tools: MCP_TOOLS.map(({ run: _run, ...tool }) => tool) });
    case "tools/call": {
      const tool = MCP_TOOLS.find(t => t.name === message.params?.name);
      if (!tool) return rpcError(message.id, -32602, `Unknown tool: ${message.params?.name}`);
      try {
        const result = await tool.run(message.params?.arguments ?? {}, school);
        const structured = Array.isArray(result) ? { items: result } : result as Record<string, unknown>;
        return rpcResult(message.id, { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: structured, isError: false });
      } catch (e) {
        return rpcResult(message.id, { content: [{ type: "text", text: e instanceof Error ? e.message : "The tool failed." }], isError: true });
      }
    }
    default:
      if (isNotification || message.method.startsWith("notifications/")) return null;
      return rpcError(message.id, -32601, `Method not found: ${message.method}`);
  }
}
