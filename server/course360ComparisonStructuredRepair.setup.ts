import { beforeEach, afterEach, vi } from "vitest";
import net from "node:net";
import tls from "node:tls";
import http from "node:http";
import https from "node:https";
import dns from "node:dns";

const deny = () => { throw new Error("Network forbidden in isolated comparison structured-output repair tests"); };
beforeEach(() => {
  for (const name of Object.keys(process.env)) {
    if (/(?:API_KEY|API_TOKEN|SECRET|PASSWORD|DATABASE_URL|DB_URL|MYSQL_URL|SMTP_URL|REDIS_URL)$/.test(name)) delete process.env[name];
  }
  for (const name of ["OPENAI_MODEL", "OPENAI_BASE_URL", "OPENAI_API_BASE", "BUILT_IN_FORGE_API_URL", "FORGE_API_URL"]) delete process.env[name];
  vi.spyOn(net, "connect").mockImplementation(deny);
  vi.spyOn(net, "createConnection").mockImplementation(deny);
  vi.spyOn(net.Socket.prototype, "connect").mockImplementation(deny);
  vi.spyOn(tls, "connect").mockImplementation(deny);
  vi.spyOn(http, "request").mockImplementation(deny);
  vi.spyOn(http, "get").mockImplementation(deny);
  vi.spyOn(https, "request").mockImplementation(deny);
  vi.spyOn(https, "get").mockImplementation(deny);
  vi.spyOn(dns, "lookup").mockImplementation(deny);
  vi.stubGlobal("fetch", vi.fn(deny));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
