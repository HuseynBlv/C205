"use client";

import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/states/empty-state";
import { History } from "lucide-react";
import { ROOM_TIMEZONE } from "@/lib/config";

export interface AuditEventRow {
  id: number;
  occurredAt: string;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  entityTable: string;
  entityId: string;
  reason: string | null;
  /** Only meaningful for profile events (status/role changes). */
  beforeStatus: string | null;
  afterStatus: string | null;
  beforeRole: string | null;
  afterRole: string | null;
  subjectName: string | null;
}

type Category =
  | "ALL"
  | "reservations"
  | "availability_windows"
  | "blocked_intervals"
  | "profiles"
  | "usg_notification_recipients"
  | "app_settings";

const CATEGORY_LABELS: Record<Category, string> = {
  ALL: "All",
  reservations: "Reservations",
  availability_windows: "Availability",
  blocked_intervals: "Blocks",
  profiles: "Accounts",
  usg_notification_recipients: "Notifications",
  app_settings: "Settings",
};

const ACTION_LABELS: Record<string, string> = {
  RESERVATION_SUBMITTED: "Reservation submitted",
  RESERVATION_CREATED_MANUALLY: "Reservation booked manually",
  RESERVATION_APPROVED: "Reservation approved",
  RESERVATION_REJECTED: "Reservation rejected",
  RESERVATION_CANCELLED: "Reservation cancelled",
  RESERVATION_MODIFIED: "Reservation modified",
  RESERVATION_DECIDED: "Reservation decided",
  RESERVATION_ARCHIVED: "Reservation archived",
  RESERVATION_UNARCHIVED: "Reservation restored from archive",
  RESERVATION_DELETED_PERMANENTLY: "Reservation permanently deleted",
  AVAILABILITY_PUBLISHED: "Availability published",
  AVAILABILITY_UPDATED: "Availability updated",
  AVAILABILITY_REMOVED: "Availability removed",
  AVAILABILITY_MONTH_PUBLISHED: "Monthly availability published",
  AVAILABILITY_RANGE_REMOVED: "Availability removed for a date range",
  BLOCK_CREATED: "Block created",
  BLOCK_UPDATED: "Block updated",
  BLOCK_REMOVED: "Block removed",
  ACCOUNT_STATUS_CHANGED: "Account status changed",
  ROLE_CHANGED: "Role changed",
  ADMIN_BOOTSTRAPPED: "First administrator set up",
  SETTINGS_UPDATED: "Settings updated",
  NOTIFICATION_RECIPIENT_ADDED: "Notification email added",
  NOTIFICATION_RECIPIENT_REMOVED: "Notification email removed",
  EMAIL_WORKER_SECRET_ROTATED: "Email worker secret rotated",
};

/** "RESERVATION_ARCHIVED" → "Reservation archived" — a readable fallback
 * for any action code added later without a label above. */
function humanize(code: string) {
  const words = code.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What the event was about: the account's name for profile events, the
 * full value for non-UUID ids (e.g. a notification email), and a short
 * reference for everything else. */
function describeSubject(e: AuditEventRow) {
  if (e.entityTable === "profiles" && e.subjectName) return e.subjectName;
  if (!UUID_RE.test(e.entityId)) return e.entityId;
  return `${CATEGORY_LABELS[e.entityTable as Category] ?? e.entityTable} #${e.entityId.slice(0, 8)}`;
}

function titleCase(value: string) {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

/** "Pending → Active" for status/role changes, null otherwise. */
function describeChange(e: AuditEventRow) {
  if (e.action === "ACCOUNT_STATUS_CHANGED" && e.afterStatus) {
    return e.beforeStatus ? `${titleCase(e.beforeStatus)} → ${titleCase(e.afterStatus)}` : titleCase(e.afterStatus);
  }
  if (e.action === "ROLE_CHANGED" && e.afterRole) {
    return e.beforeRole ? `${titleCase(e.beforeRole)} → ${titleCase(e.afterRole)}` : titleCase(e.afterRole);
  }
  return null;
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: ROOM_TIMEZONE,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function AuditList({ events }: { events: AuditEventRow[] }) {
  const [category, setCategory] = useState<Category>("ALL");

  const categories = useMemo(() => {
    const present = new Set<Category>(["ALL"]);
    for (const e of events) present.add(e.entityTable as Category);
    return (Object.keys(CATEGORY_LABELS) as Category[]).filter((c) => present.has(c));
  }, [events]);

  const filtered = category === "ALL" ? events : events.filter((e) => e.entityTable === category);

  return (
    <div className="space-y-4">
      <Tabs value={category} onValueChange={(v) => setCategory(v as Category)}>
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0 sm:w-fit sm:bg-muted sm:p-[3px]">
          {categories.map((c) => (
            <TabsTrigger key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {filtered.length === 0 ? (
        <EmptyState icon={History} title="No activity yet" description="Administrative and reservation actions will appear here." />
      ) : (
        <div className="space-y-2">
          {filtered.map((e) => (
            <Card key={e.id}>
              <CardContent className="flex flex-col gap-1 p-3.5 sm:flex-row sm:items-baseline sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {ACTION_LABELS[e.action] ?? humanize(e.action)}
                    {describeChange(e) ? `: ${describeChange(e)}` : ""}
                  </p>
                  <p className="text-xs break-words text-muted-foreground">
                    {e.actorName ?? "System"}
                    {e.actorRole ? ` (${titleCase(e.actorRole)})` : ""} · {describeSubject(e)}
                    {e.reason ? ` · ${e.reason}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{formatDate(e.occurredAt)}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
