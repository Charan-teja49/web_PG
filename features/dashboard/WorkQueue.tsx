"use client";
import { useState } from "react";
import { CheckCircle2, ClipboardList, ChevronRight } from "lucide-react";
import type { View } from "../workspace/model";
type Task = {
  id: string;
  page: string;
  kind: string;
  title: string;
  detail: string;
};
export default function WorkQueue({
  view,
  filter,
  open,
}: {
  view: View;
  filter: string;
  open: (page: string, id: string) => void;
}) {
  const { property: p, me } = view,
    staff = me.role !== "student",
    includes = (id: string) => filter === "all" || id === filter;
  const [kind, setKind] = useState("All"),
    [expanded, setExpanded] = useState(false);
  const tasks: Task[] = [
    ...(p.transfers || [])
      .filter(
        (t) =>
          t.status === "Pending" &&
          (includes(t.fromBlock) || includes(t.toBlock)),
      )
      .map((t) => ({
        id: t.id,
        page: "Room Transfers",
        kind: "Transfers",
        title: staff
          ? "Review " + t.name + "’s transfer"
          : "Track your room transfer",
        detail:
          t.fromName + " " + t.fromRoom + " to " + t.toName + " " + t.toRoom,
      })),
    ...(p.visits || [])
      .filter((v) => v.status === "Pending" && includes(v.block))
      .map((v) => ({
        id: v.id,
        page: "Visitor Register",
        kind: "Visitors",
        title: staff
          ? "Review visit from " + v.guest
          : "Track visit from " + v.guest,
        detail: v.resident + " · " + v.day,
      })),
    ...(p.rent || [])
      .filter((r) => !r.paidOn && includes(r.block))
      .map((r) => ({
        id: r.id,
        page: "Rent Ledger",
        kind: "Rent",
        title: "₹" + r.amount.toLocaleString("en-IN") + " rent due",
        detail: r.name + " · " + r.month,
      })),
    ...p.requests
      .filter((t) => t.status !== "Resolved" && includes(t.block))
      .map((t) => ({
        id: t.id,
        page: "Service Requests",
        kind: "Requests",
        title: t.title,
        detail: t.name + " · " + t.status,
      })),
  ];
  const available = ["All", ...new Set(tasks.map((t) => t.kind))],
    current = available.includes(kind) ? kind : "All",
    filtered = tasks.filter((t) => current === "All" || t.kind === current);
  return (
    <section className="surface work-queue">
      <div className="queue-head">
        <div>
          <ClipboardList size={19} />
          <h2>{staff ? "Work Queue" : "My Follow-ups"}</h2>
        </div>
        <span className="pill blue">{tasks.length} open</span>
      </div>
      {tasks.length > 0 && (
        <div className="queue-tabs" aria-label="Filter work queue">
          {available.map((k) => (
            <button
              aria-pressed={current === k}
              className={current === k ? "selected" : ""}
              onClick={() => {
                setKind(k);
                setExpanded(false);
              }}
              key={k}
            >
              {k}
            </button>
          ))}
        </div>
      )}
      {tasks.length ? (
        filtered.slice(0, expanded ? undefined : 4).map((t) => (
          <button
            className="queue-row"
            key={t.id}
            onClick={() => open(t.page, t.id)}
          >
            <span>
              <strong>{t.title}</strong>
              <small>{t.detail}</small>
            </span>
            <span>
              {t.kind}
              <ChevronRight size={15} />
            </span>
          </button>
        ))
      ) : (
        <div className="queue-clear">
          <CheckCircle2 size={18} />
          You’re up to date.
        </div>
      )}
      {filtered.length > 4 && (
        <button
          className="text-btn queue-more"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show fewer" : "Show all " + filtered.length}
        </button>
      )}
    </section>
  );
}
