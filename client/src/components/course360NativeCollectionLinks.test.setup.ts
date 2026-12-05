import { vi } from "vitest";
const deny = () => { throw new Error("Network/provider/DB access is forbidden in native collection link fixtures"); };
for (const key of Object.keys(process.env)) {
  if (/KEY|SECRET|TOKEN|PASSWORD|DATABASE|SMTP|SENDGRID|STRIPE|FORGE|OAUTH|CREDENTIAL|MYSQL|AWS|SESSION|COOKIE/i.test(key)) delete process.env[key];
}
vi.stubGlobal("fetch", deny);
vi.stubGlobal("WebSocket", class { constructor() { deny(); } });
vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(deny);
vi.mock("node:http", async importOriginal => ({ ...(await importOriginal<object>()), request: deny, get: deny }));
vi.mock("node:https", async importOriginal => ({ ...(await importOriginal<object>()), request: deny, get: deny }));
vi.mock("node:net", async importOriginal => ({ ...(await importOriginal<object>()), connect: deny, createConnection: deny }));
vi.mock("mysql2/promise", () => ({ createPool: deny, createConnection: deny, default: { createPool: deny, createConnection: deny } }));
