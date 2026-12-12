/**
 * NotificationBell — platform admin notifications in the app header.
 *
 * Shows the unread count from admin_notifications and the latest entries,
 * with a link to the full list at /admin/notifications. Only site admins and
 * owners can read these notifications, so the bell renders nothing for
 * anyone else.
 */
import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { Bell, BellRing, CheckCheck, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";

const PLATFORM_ADMIN_ROLES = new Set(["site_admin", "site_owner"]);

export default function NotificationBell() {
  const { user } = useAuth();
  const canSee = PLATFORM_ADMIN_ROLES.has(String((user as any)?.role ?? ""));
  if (!canSee) return null;
  return <AdminNotificationBell />;
}

function AdminNotificationBell() {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const utils = trpc.useUtils();

  const { data: unreadCount = 0 } = trpc.adminNotifications.unreadCount.useQuery(undefined, {
    refetchInterval: 60_000,
  });
  const { data } = trpc.adminNotifications.list.useQuery(
    { limit: 10, offset: 0 },
    { enabled: open },
  );
  const notifications = data?.notifications ?? [];

  const refresh = () => {
    utils.adminNotifications.unreadCount.invalidate();
    utils.adminNotifications.list.invalidate();
  };
  const markRead = trpc.adminNotifications.markRead.useMutation({ onSuccess: refresh });
  const markAllRead = trpc.adminNotifications.markAllRead.useMutation({ onSuccess: refresh });
  const dismiss = trpc.adminNotifications.delete.useMutation({ onSuccess: refresh });

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        panelRef.current && !panelRef.current.contains(e.target as Node) &&
        bellRef.current && !bellRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={bellRef}
        onClick={() => setOpen(v => !v)}
        className={cn(
          "relative p-2 rounded-lg transition-colors",
          open
            ? "bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] text-[var(--org-primary)]"
            : "text-gray-500 hover:text-[var(--org-primary)] hover:bg-gray-50",
        )}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
      >
        {unreadCount > 0 ? (
          <BellRing className="w-5 h-5 text-[var(--org-primary)]" />
        ) : (
          <Bell className="w-5 h-5" />
        )}
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-[var(--org-primary)] text-white text-[10px] font-bold flex items-center justify-center px-1">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          className="absolute right-0 top-full mt-2 w-96 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-2xl border border-gray-100 z-50 overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-gray-800 text-sm">Notifications</span>
              {unreadCount > 0 && (
                <Badge variant="secondary" className="text-xs px-1.5 py-0">{unreadCount} new</Badge>
              )}
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  onClick={() => markAllRead.mutate()}
                  className="text-xs text-gray-500 hover:text-[var(--org-primary)] flex items-center gap-1 px-2 py-1 rounded hover:bg-gray-50"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600"
                aria-label="Close notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto" style={{ maxHeight: "400px" }}>
            {notifications.length === 0 ? (
              <div className="py-10 text-center px-6">
                <Bell className="w-6 h-6 mx-auto mb-2 text-gray-300" />
                <p className="text-sm font-medium text-gray-700">No notifications yet</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-50">
                {notifications.map(n => (
                  <div
                    key={n.id}
                    className={cn("px-4 py-3 hover:bg-gray-50 cursor-pointer group", !n.isRead && "bg-gray-50/60")}
                    onClick={() => !n.isRead && markRead.mutate({ id: n.id })}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className={cn("text-xs font-semibold leading-snug line-clamp-2", n.isRead ? "text-gray-600" : "text-gray-900")}>
                        {n.title}
                      </p>
                      <button
                        onClick={e => { e.stopPropagation(); dismiss.mutate({ id: n.id }); }}
                        className="flex-shrink-0 p-0.5 rounded text-gray-300 hover:text-gray-500 opacity-0 group-hover:opacity-100"
                        aria-label="Dismiss notification"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    {n.content && <p className="text-xs text-gray-500 mt-1 line-clamp-2">{n.content}</p>}
                    <div className="flex items-center justify-between mt-1.5">
                      <span className="text-xs text-gray-400">
                        {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                      </span>
                      {!n.isRead && <span className="w-2 h-2 rounded-full bg-[var(--org-primary)]" />}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-gray-100 px-4 py-2.5 text-center">
            <Link href="/admin/notifications" onClick={() => setOpen(false)} className="text-xs font-medium text-[var(--org-primary)] hover:underline">
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
