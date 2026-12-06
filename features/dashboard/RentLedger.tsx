"use client";
import { useState } from "react";
import { Plus, ReceiptText } from "lucide-react";
import { Modal } from "./Editor";
import type { Action, View, Rent } from "../workspace/model";
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
export default function RentLedger({
  view,
  filter,
  save,
}: {
  view: View;
  filter: string;
  save: (a: Action) => Promise<void>;
}) {
  const { me, property: p } = view,
    staff = me.role !== "student",
    residents = p.members.filter(
      (m) => m.role === "student" && (filter === "all" || m.block === filter),
    );
  const [form, setForm] = useState(false),
    [payment, setPayment] = useState<Rent>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [which, setWhich] = useState("");
  const charges = (p.rent || []).filter(
    (r) =>
      (filter === "all" || r.block === filter) &&
      (!which || (which === "paid") === !!r.paidOn),
  );
  async function submit(a: Action) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await save(a);
      setForm(false);
      setPayment(undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function receipt(r: Rent) {
    const text = [
      p.name,
      "Rent receipt",
      r.id,
      "Resident: " + r.name,
      "Room: " + r.room,
      "Billing month: " + r.month,
      "Amount received: INR " + r.amount,
      "Received on: " + r.paidOn.slice(0, 10),
      "Recorded by: " + r.receivedBy,
    ].join("\n");
    const url = URL.createObjectURL(
        new Blob([text], { type: "text/plain;charset=utf-8" }),
      ),
      a = document.createElement("a");
    a.href = url;
    a.download = "rent-" + r.month + "-" + r.id.slice(0, 8) + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section>
      <div className="tool-action">
        {staff && (
          <button
            disabled={!residents.length}
            className="solid"
            onClick={() => {
              setError("");
              setForm(true);
            }}
          >
            <Plus size={16} />
            Add rent charge
          </button>
        )}
        <select
          className="status-select"
          aria-label="Filter rent payments"
          value={which}
          onChange={(e) => setWhich(e.target.value)}
        >
          <option value="">All charges</option>
          <option value="due">Due</option>
          <option value="paid">Paid</option>
        </select>
      </div>
      {charges.length ? (
        <div className="inventory-grid">
          {charges.map((r) => (
            <article
              key={r.id}
              id={"item-" + r.id}
              className="surface room-item"
            >
              <div className="row">
                <ReceiptText size={18} />
                <span className={"pill " + (r.paidOn ? "green" : "amber")}>
                  {r.paidOn ? "Paid" : "Due"}
                </span>
              </div>
              <h3>{money(r.amount)}</h3>
              <p>
                {r.name} · Room {r.room}
              </p>
              <small>Billing month {r.month}</small>
              <div className="visit-actions">
                {r.paidOn ? (
                  <button className="outline" onClick={() => receipt(r)}>
                    Download receipt
                  </button>
                ) : (
                  staff && (
                    <button
                      className="outline"
                      onClick={() => {
                        setPayment(r);
                        setError("");
                      }}
                    >
                      Record payment
                    </button>
                  )
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="surface empty">No rent charges for this selection.</p>
      )}
      {form && (
        <Modal
          title="Add rent charge"
          onClose={() => {
            if (!busy) setForm(false);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit({
                type: "charge",
                ...(Object.fromEntries(
                  new FormData(e.currentTarget),
                ) as Action),
              });
            }}
          >
            <label>
              Resident
              <select name="member" required>
                {residents.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.room}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Billing month
              <input
                type="month"
                required
                name="month"
                defaultValue={new Date().toISOString().slice(0, 7)}
              />
            </label>
            <label>
              Amount (₹)
              <input
                type="number"
                min="1"
                max="1000000"
                name="amount"
                required
              />
            </label>
            {error && <p className="error">{error}</p>}
            <button className="solid" disabled={busy}>
              Save charge
            </button>
          </form>
        </Modal>
      )}
      {payment && (
        <Modal
          title="Record rent payment"
          onClose={() => {
            if (!busy) setPayment(undefined);
          }}
        >
          <div className="panel-content">
            <p>
              Confirm receipt of {money(payment.amount)} from {payment.name} for{" "}
              {payment.month}.
            </p>
            {error && <p className="error">{error}</p>}
            <div className="dialog-actions">
              <button
                className="outline"
                disabled={busy}
                onClick={() => setPayment(undefined)}
              >
                Cancel
              </button>
              <button
                className="solid"
                disabled={busy}
                onClick={() => submit({ type: "payment", id: payment.id })}
              >
                Confirm received
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
