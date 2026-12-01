import type { Course360PrivateTool } from "@shared/course360PublicOffering";

export type Course360PrivateToolRoute = { app: Course360PrivateTool; sales: boolean; recovery: boolean };
/** Exact product families only: never match /quiz-creator or tenant course slugs. */
export function course360PrivateToolRoute(pathname: string, forcedApp?: Course360PrivateTool): Course360PrivateToolRoute | null {
  if (forcedApp) return { app: forcedApp, sales: false, recovery: false };
  const match = /^\/(studio|creator)(-pro)?(?:\/|$)/.exec(pathname);
  if (!match) return null;
  const app = match[1] as Course360PrivateTool;
  return { app, sales: !!match[2], recovery: pathname === `/${app}/billing` || pathname === `/${app}/billing/` };
}
