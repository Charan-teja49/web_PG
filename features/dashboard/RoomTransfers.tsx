"use client";
import { useState } from "react";
import { ArrowRightLeft, Plus } from "lucide-react";
import { Modal } from "./Editor";
import type { Action, View } from "../workspace/model";
export default function RoomTransfers({
  view,
  filter,
  save,
}: {
  view: View;
  filter: string;
  save: (a: Action) => Promise<void>;
}) {
  const { property: p, me } = view,
    staff = me.role !== "student",
    options = p.transferOptions || [],
    transfers = (p.transfers || []).filter(
      (t) => filter === "all" || filter === t.fromBlock || filter === t.toBlock,
    );
  const [form, setForm] = useState(false),
    [target, setTarget] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState("");
  const chosen = options.find((r) => r.id === target),
    pending = transfers.some((t) => t.status === "Pending");
  async function submit(a: Action) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await save(a);
      setForm(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const list = transfers.filter((t) => !status || t.status === status);
  return (
    <section>
      <div className="tool-action">
        {!staff && (
          <button
            className="solid"
            disabled={pending || !options.length}
            onClick={() => {
              setTarget(options[0]?.id || "");
              setError("");
              setForm(true);
            }}
          >
            <Plus size={16} />
            Request transfer
          </button>
        )}
        <select
          className="status-select"
          aria-label="Transfer status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {["", "Pending", "Approved", "Declined", "Cancelled"].map((s) => (
            <option key={s} value={s}>
              {s || "All statuses"}
            </option>
          ))}
        </select>
      </div>
      {!staff && !options.length && !pending && (
        <p className="help">
          No other configured room currently has a free bed.
        </p>
      )}
      {error && !form && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {list.length ? (
        <div className="inventory-grid">
          {list.map((t) => (
            <article
              key={t.id}
              id={"item-" + t.id}
              className="surface room-item"
            >
              <div className="row">
                <ArrowRightLeft size={18} />
                <span
                  className={
                    "pill " + (t.status === "Pending" ? "amber" : "green")
                  }
                >
                  {t.status}
                </span>
              </div>
              <h3>{t.name}</h3>
              <dl>
                <div>
                  <dt>Current at request</dt>
                  <dd>
                    {t.fromName} · {t.fromRoom}
                  </dd>
                </div>
                <div>
                  <dt>Requested</dt>
                  <dd>
                    {t.toName} · {t.toRoom}
                  </dd>
                </div>
              </dl>
              <p>{t.reason}</p>
              <small>
                {t.decidedBy
                  ? t.decidedBy + " · " + t.decidedOn.slice(0, 10)
                  : "Requested " + t.created.slice(0, 10)}
              </small>
              {t.status === "Pending" && (
                <div className="visit-actions">
                  {(staff ? ["Approved", "Declined"] : ["Cancelled"]).map(
                    (value) => (
                      <button
                        key={value}
                        className={value === "Approved" ? "solid" : "outline"}
                        disabled={busy}
                        onClick={() =>
                          submit({
                            type: "transferDecision",
                            id: t.id,
                            status: value,
                          })
                        }
                      >
                        {value === "Approved"
                          ? "Approve & move"
                          : value === "Declined"
                            ? "Decline"
                            : "Cancel request"}
                      </button>
                    ),
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="empty surface">No room transfers for this selection.</p>
      )}
      {form && (
        <Modal
          title="Request a room transfer"
          onClose={() => {
            if (!busy) setForm(false);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit({
                type: "transfer",
                target,
                reason: String(
                  new FormData(e.currentTarget).get("reason") || "",
                ),
              });
            }}
          >
            <label>
              Available room
              <select
                required
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                {options.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.blockName} · {r.floor} · Room {r.number}
                  </option>
                ))}
              </select>
            </label>
            {chosen && (
              <p className="help">
                {chosen.beds}-sharing ·{" "}
                {chosen.rent
                  ? "₹" +
                    chosen.rent.toLocaleString("en-IN") +
                    " per bed / month"
                  : "Rent on request"}
              </p>
            )}
            <label>
              Reason
              <textarea required name="reason" rows={3} maxLength={400} />
            </label>
            <p className="help">
              Your current room stays assigned until staff approve the move. The
              PG Owner reviews transfers between blocks.
            </p>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button className="solid" disabled={busy}>
              Submit transfer request
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
