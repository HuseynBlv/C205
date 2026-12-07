import { DoorOpen } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequireAdmin } from "@/components/admin/require-admin";
import { PreviewNotice } from "@/components/shared/preview-notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { fixtureAvailability } from "@/lib/fixtures/data";
import { useFixtures, ROOM_TIMEZONE } from "@/lib/config";
import { getCurrentProfile, isActiveAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import {
  CreateBlockForm,
  PublishAvailabilityForm,
} from "@/app/(app)/admin/availability/availability-forms";
import { MonthlyPublishForm } from "@/app/(app)/admin/availability/monthly-publish-form";
import { RemoveRangeDialog } from "@/app/(app)/admin/availability/remove-range-dialog";
import { EditWindowDialog } from "@/app/(app)/admin/availability/edit-window-dialog";
import { EditBlockDialog } from "@/app/(app)/admin/availability/edit-block-dialog";
import { RemoveButton } from "@/app/(app)/admin/availability/remove-button";
import type { Tables } from "@/lib/supabase/database.types";
import { hasEnded } from "@/lib/booking/timezone";

function formatDate(dateStr: string) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatRange(startsAt: string, endsAt: string) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: ROOM_TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return `${fmt.format(new Date(startsAt))} – ${fmt.format(new Date(endsAt))}`;
}

async function RealAvailability({ roomId }: { roomId: string }) {
  const supabase = await createClient();
  const [{ data: windows, error: windowsError }, { data: blocks, error: blocksError }] = await Promise.all([
    supabase
      .from("availability_windows")
      .select("*")
      .eq("room_id", roomId)
      .order("starts_at", { ascending: true }),
    supabase
      .from("blocked_intervals")
      .select("*")
      .eq("room_id", roomId)
      .order("starts_at", { ascending: true }),
  ]);

  if (windowsError || blocksError) {
    return <ErrorState description="We couldn't load availability just now." />;
  }

  // Past entries can't affect any booking any more — listed separately,
  // read-only, so the list leads with what's actually upcoming.
  const allWindows = (windows ?? []) as Tables<"availability_windows">[];
  const allBlocks = (blocks ?? []) as Tables<"blocked_intervals">[];
  const windowRows = allWindows.filter((w) => !hasEnded(w.ends_at));
  const blockRows = allBlocks.filter((b) => !hasEnded(b.ends_at));
  const pastRows = [
    ...allWindows.filter((w) => hasEnded(w.ends_at)).map((w) => ({ id: w.id, title: w.label ?? "Availability window", kind: "Open" as const, starts_at: w.starts_at, ends_at: w.ends_at })),
    ...allBlocks.filter((b) => hasEnded(b.ends_at)).map((b) => ({ id: b.id, title: b.reason, kind: "Blocked" as const, starts_at: b.starts_at, ends_at: b.ends_at })),
  ].sort((a, b) => b.starts_at.localeCompare(a.starts_at));

  return (
    <div className="space-y-6">
      <MonthlyPublishForm roomId={roomId} />

      {/* Full width, stacked — not a side-by-side 2-column grid. Each form
          below lays out three fields plus a submit button in one row past
          the sm breakpoint (see availability-forms.tsx); at a real 2-up
          layout, each form only ever had roughly half the page's width to
          do that in, which was never enough room — the datetime inputs
          and submit button were pushed past the visible page with no
          horizontal scroll to reach them. Tailwind's responsive prefixes
          react to the full viewport width, not this container's own
          (rendered) width, so there's no breakpoint that could have fixed
          this while keeping the two forms side by side. */}
      <div className="space-y-4">
        <PublishAvailabilityForm roomId={roomId} />
        <CreateBlockForm roomId={roomId} />
        <RemoveRangeDialog roomId={roomId} />
      </div>

      {windowRows.length === 0 && blockRows.length === 0 ? (
        <EmptyState
          icon={DoorOpen}
          title="No upcoming availability published"
          description="Publish open hours for C205 so authorized users can submit requests."
        />
      ) : (
        <div className="space-y-3">
          {windowRows.map((w) => (
            <Card key={w.id}>
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {w.label ?? "Availability window"}
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {formatRange(w.starts_at, w.ends_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">Open</Badge>
                  <EditWindowDialog window={w} roomId={roomId} />
                  <RemoveButton id={w.id} kind="window" roomId={roomId} startsAt={w.starts_at} endsAt={w.ends_at} />
                </div>
              </CardContent>
            </Card>
          ))}
          {blockRows.map((b) => (
            <Card key={b.id}>
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-sm font-medium text-foreground">{b.reason}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {formatRange(b.starts_at, b.ends_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="destructive">Blocked</Badge>
                  <EditBlockDialog block={b} roomId={roomId} />
                  <RemoveButton id={b.id} kind="block" roomId={roomId} startsAt={b.starts_at} endsAt={b.ends_at} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {pastRows.length > 0 ? (
        <details>
          <summary className="cursor-pointer text-sm text-muted-foreground">
            Past availability and blocks ({pastRows.length})
          </summary>
          <div className="mt-3 space-y-2">
            {pastRows.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 text-sm text-muted-foreground">
                <span className="min-w-0">
                  <span className="font-medium">{r.title}</span> · {formatRange(r.starts_at, r.ends_at)}
                </span>
                <Badge variant="outline">{r.kind}</Badge>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

export default async function AdminAvailabilityPage() {
  if (useFixtures) {
    return (
      <RequireAdmin>
        <PageHeader
          title="Availability"
          description="Publish monthly open hours and block dates or hours for C205."
          actions={
            <Button size="sm" disabled>
              Publish availability
            </Button>
          }
        />
        <PreviewNotice>
          Fixture preview — set NEXT_PUBLIC_USE_FIXTURES=false to publish
          and block real availability.
        </PreviewNotice>

        {fixtureAvailability.length === 0 ? (
          <EmptyState
            icon={DoorOpen}
            title="No availability published"
            description="Publish open hours for C205 so authorized users can submit requests."
          />
        ) : (
          <div className="space-y-3">
            {fixtureAvailability.map((window) => (
              <Card key={window.id}>
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm font-medium text-foreground">{formatDate(window.date)}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {window.isBlocked
                        ? (window.note ?? "Blocked")
                        : `${window.startTime}–${window.endTime}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={window.isBlocked ? "destructive" : "secondary"}>
                      {window.isBlocked ? "Blocked" : "Open"}
                    </Badge>
                    <Button size="sm" variant="outline" disabled>
                      Edit
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </RequireAdmin>
    );
  }

  const profile = await getCurrentProfile();
  const admin = isActiveAdmin(profile);
  const supabase = await createClient();
  const { data: room } = await supabase.from("rooms").select("id").eq("code", "C205").single();

  return (
    <RequireAdmin isAdmin={admin}>
      <AutoRefresh />
      <PageHeader
        title="Availability"
        description="Publish open hours and block dates or hours for C205."
      />
      {room ? (
        <RealAvailability roomId={room.id} />
      ) : (
        <EmptyState icon={DoorOpen} title="Room not found" description="" />
      )}
    </RequireAdmin>
  );
}
