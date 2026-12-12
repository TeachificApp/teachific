import { trpc } from "@/lib/trpc";

/**
 * Whether CME is on for the active school. A platform admin turns it on per
 * school, and only for Pro and above; until then CME fields and tabs stay hidden
 * for everyone, platform admins included.
 */
export function useSchoolCme(enabled = true): boolean {
  const { data } = trpc.cme.getCmeStatus.useQuery({}, { enabled, staleTime: 60_000, retry: false });
  return data?.enabled === true;
}
