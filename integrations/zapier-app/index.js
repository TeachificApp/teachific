/**
 * Course360 app for Zapier (Zapier Platform CLI).
 *
 * Every school connects its own Zapier account by pasting one of its own
 * Course360 API keys (Integrations → API Keys). The key decides the school, so
 * one published app serves every school.
 *
 * Publish once from this folder:  npm install && zapier login && zapier register "Course360" && zapier push
 */
const BASE = process.env.COURSE360_API_URL || "https://course360.app/api/v1";

const authentication = {
  type: "custom",
  fields: [{ key: "apiKey", label: "Course360 API key", required: true, type: "password", helpText: "In Course360 go to Integrations → API Keys and create a key for your school." }],
  test: { url: `${BASE}/me` },
  connectionLabel: "{{name}}",
};

const addAuth = (request, z, bundle) => {
  if (bundle.authData.apiKey) request.headers.Authorization = `Bearer ${bundle.authData.apiKey}`;
  return request;
};

const handleErrors = (response, z) => {
  if (response.status === 401) throw new z.errors.Error("Your Course360 API key is invalid or was revoked.", "AuthenticationError", 401);
  if (response.status === 403) throw new z.errors.Error(response.json?.message || "Your Course360 plan doesn't include Zapier.", "Forbidden", 403);
  if (response.status >= 400) throw new z.errors.Error(response.json?.message || `Course360 error ${response.status}`, "ApiError", response.status);
  return response;
};

const EVENTS = [
  ["new_enrollment", "New Enrollment", "Triggers when a student is enrolled in a course."],
  ["course_completed", "Course Completed", "Triggers when a student completes a course."],
  ["lesson_completed", "Lesson Completed", "Triggers when a student completes a lesson."],
  ["new_order", "New Order", "Triggers when someone buys a course or product."],
  ["form_submitted", "Form Submitted", "Triggers when a form is submitted."],
  ["new_member", "New Member", "Triggers when someone joins your school."],
];

const hookTrigger = ([event, label, description]) => ({
  key: event,
  noun: label.split(" ").slice(-1)[0],
  display: { label, description },
  operation: {
    type: "hook",
    performSubscribe: async (z, bundle) => (await z.request({ url: `${BASE}/hooks`, method: "POST", body: { target_url: bundle.targetUrl, event } })).json,
    performUnsubscribe: async (z, bundle) => (await z.request({ url: `${BASE}/hooks/${bundle.subscribeData.id}`, method: "DELETE" })).json,
    perform: (z, bundle) => {
      const body = bundle.cleanedRequest || {};
      const data = body.data || body;
      return [{ id: `${event}-${data.enrollment_id || data.order_id || data.submission_id || data.user_id || ""}-${body.timestamp || Date.now()}`, event, occurred_at: body.timestamp, ...data }];
    },
    performList: async (z, bundle) => (await z.request({ url: `${BASE}/triggers/${event}` })).json,
    sample: { id: 1, event, user_email: "learner@example.com", user_name: "Jane Doe", course_id: 42, course_title: "Introduction to Wound Care" },
  },
});

const courseList = {
  key: "course_list",
  noun: "Course",
  display: { label: "Course list", description: "Lists courses for dropdowns.", hidden: true },
  operation: { perform: async (z) => (await z.request({ url: `${BASE}/courses` })).json, sample: { id: 1, title: "Course" } },
};

const enrollStudent = {
  key: "enroll_student",
  noun: "Enrollment",
  display: { label: "Enroll Student", description: "Enrolls a person in a course (creates their student account if needed)." },
  operation: {
    inputFields: [
      { key: "course_id", label: "Course", required: true, dynamic: "course_list.id.title" },
      { key: "email", label: "Student email", required: true },
      { key: "name", label: "Student name" },
      { key: "send_email", label: "Send enrollment email", type: "boolean", default: "true" },
    ],
    perform: async (z, bundle) => (await z.request({ url: `${BASE}/enrollments`, method: "POST", body: { ...bundle.inputData, send_email: bundle.inputData.send_email !== "false" && bundle.inputData.send_email !== false } })).json,
    sample: { id: 1, enrollment_id: 1, user_id: 10, already_enrolled: false, new_account: true },
  },
};

const findStudent = {
  key: "find_student",
  noun: "Student",
  display: { label: "Find Student", description: "Finds a student or member by email or name." },
  operation: {
    inputFields: [{ key: "q", label: "Email or name", required: true }],
    perform: async (z, bundle) => (await z.request({ url: `${BASE}/members`, params: { q: bundle.inputData.q } })).json,
    sample: { id: 10, email: "learner@example.com", name: "Jane Doe", role: "user", enrollments: 2 },
  },
};

module.exports = {
  version: require("./package.json").version,
  platformVersion: require("zapier-platform-core").version,
  authentication,
  beforeRequest: [addAuth],
  afterResponse: [handleErrors],
  triggers: { ...Object.fromEntries(EVENTS.map(e => [e[0], hookTrigger(e)])), course_list: courseList },
  creates: { enroll_student: enrollStudent },
  searches: { find_student: findStudent },
};
