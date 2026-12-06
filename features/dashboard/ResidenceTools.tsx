"use client";
import { useState } from "react";
import { BedDouble, Plus, Pencil, Utensils, CalendarDays } from "lucide-react";
import { Modal } from "./Editor";
import type { View, Action, Room, Meal } from "../workspace/model";
const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export function ResidenceTools({
  page,
  view,
  filter,
  save,
}: {
  page: string;
  view: View;
  filter: string;
  save: (a: Action) => Promise<void>;
}) {
  const { property: p, me } = view,
    staff = me.role !== "student",
    scope = (b: string) => filter === "all" || b === filter;
  const [floor, setFloor] = useState("");
  const [form, setForm] = useState(false),
    [room, setRoom] = useState<Room>(),
    [meal, setMeal] = useState<Meal>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const block = (id: string) =>
    p.blocks.find((b) => b.id === id)?.name || "Block";
  const rooms = (p.rooms || []).filter((r) => scope(r.block)),
    visits = (p.visits || []).filter((v) => scope(v.block)),
    meals = (p.meals || [])
      .filter((m) => scope(m.block))
      .sort((a, b) => days.indexOf(a.day) - days.indexOf(b.day));
  const floors = Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  const activeFloor = floors.includes(floor) ? floor : "";
  const visibleRooms = rooms.filter(
    (r) => !activeFloor || r.floor === activeFloor,
  );
  const title =
      page === "Rooms & Floors"
        ? "Room"
        : page === "Weekly Menu"
          ? "Weekly menu"
          : "Visitor request",
    action =
      page === "Rooms & Floors"
        ? "room"
        : page === "Weekly Menu"
          ? "meal"
          : "visit";
  const show = (r?: Room, m?: Meal) => {
    setRoom(r);
    setMeal(m);
    setError("");
    setForm(true);
  };
  const canAdd = page === "Visitor Register" ? !staff : staff,
    blocked = page !== "Visitor Register" && !p.blocks.length;
  const selectBlock = (
    <label>
      Block
      <select
        name="block"
        defaultValue={
          room?.block ||
          meal?.block ||
          (filter !== "all" ? filter : p.blocks[0]?.id)
        }
      >
        {p.blocks.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
  async function change(id: string, status: string) {
    setBusy(true);
    setError("");
    try {
      await save({ type: "visitStatus", id, status });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      {canAdd && (
        <div className="tool-action">
          <button className="solid" disabled={blocked} onClick={() => show()}>
            <Plus size={16} />
            {page === "Rooms & Floors"
              ? "Add room"
              : page === "Weekly Menu"
                ? "Set daily menu"
                : "Request a visit"}
          </button>
          {page === "Rooms & Floors" && rooms.length > 0 && (
            <select
              className="status-select"
              aria-label="Inventory floor"
              value={activeFloor}
              onChange={(e) => setFloor(e.target.value)}
            >
              <option value="">All floors</option>
              {floors.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          )}
          {blocked && <small>Add a block to get started.</small>}
        </div>
      )}
      {error && !form && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {page === "Rooms & Floors" &&
        (rooms.length ? (
          <div className="inventory-grid">
            {visibleRooms.map((r) => {
              const used = p.members.filter(
                (m) =>
                  m.role === "student" &&
                  m.room.toLowerCase() === r.number.toLowerCase() &&
                  m.block === r.block,
              ).length;
              return (
                <article key={r.id} className="surface room-item">
                  <div className="row">
                    <span className={"pill " + (used ? "amber" : "green")}>
                      {used === 0
                        ? "Empty"
                        : used === r.beds
                          ? "Full"
                          : "Partly occupied"}
                    </span>
                    <button
                      aria-label={"Edit room " + r.number}
                      className="icon-btn"
                      onClick={() => show(r)}
                    >
                      <Pencil size={16} />
                    </button>
                  </div>
                  <h3>Room {r.number}</h3>
                  <small>
                    {block(r.block)} · {r.floor}
                  </small>
                  <p>
                    <BedDouble size={16} />
                    {used} of {r.beds} beds occupied
                  </p>
                  <strong>
                    {r.rent
                      ? "₹" +
                        r.rent.toLocaleString("en-IN") +
                        " per bed / month"
                      : "Rent on request"}
                  </strong>
                  <small>
                    {r.listed ? "Public when empty" : "Private listing"}
                  </small>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="empty surface">
            No rooms configured for this selection.
          </p>
        ))}
      {page === "Visitor Register" &&
        (visits.length ? (
          <div className="inventory-grid">
            {visits.map((v) => (
              <article
                className="surface room-item"
                id={"item-" + v.id}
                key={v.id}
              >
                <span className="pill blue">{v.status}</span>
                <h3>{v.guest}</h3>
                <p>
                  <CalendarDays size={16} />
                  {v.day}
                </p>
                <small>
                  Visiting {v.resident} · {block(v.block)}
                </small>
                {staff && (
                  <div className="visit-actions">
                    {{
                      Pending: ["Approved", "Declined"],
                      Approved: ["Checked in"],
                      "Checked in": ["Checked out"],
                      Declined: [],
                      "Checked out": [],
                    }[v.status].map((s) => (
                      <button
                        key={s}
                        disabled={busy}
                        className="outline"
                        onClick={() => change(v.id, s)}
                      >
                        {
                          {
                            Approved: "Approve",
                            Declined: "Decline",
                            "Checked in": "Check in",
                            "Checked out": "Check out",
                          }[s as "Approved"]
                        }
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="empty surface">
            No visitor requests for this selection.
          </p>
        ))}
      {page === "Weekly Menu" &&
        (meals.length ? (
          <div className="inventory-grid">
            {meals.map((m) => (
              <article key={m.id} className="surface room-item">
                <div className="row">
                  <Utensils size={20} />
                  {staff && (
                    <button
                      className="icon-btn"
                      aria-label={"Edit " + m.day + " menu"}
                      onClick={() => show(undefined, m)}
                    >
                      <Pencil size={16} />
                    </button>
                  )}
                </div>
                <h3>{m.day}</h3>
                <small>{block(m.block)}</small>
                <dl>
                  {(["breakfast", "lunch", "dinner"] as const).map((k) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{m[k]}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty surface">
            The PG team has not posted a menu for this selection yet.
          </p>
        ))}
      {form && (
        <Modal
          title={title}
          onClose={() => {
            if (!busy) setForm(false);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const a = Object.fromEntries(
                new FormData(e.currentTarget),
              ) as Action;
              setBusy(true);
              setError("");
              try {
                await save({
                  ...a,
                  type: action,
                  id: room?.id || meal?.id || "",
                });
                setForm(false);
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {page !== "Visitor Register" && selectBlock}
            {page === "Rooms & Floors" && (
              <>
                <label>
                  Floor
                  <input
                    name="floor"
                    placeholder="First floor"
                    required
                    defaultValue={room?.floor}
                    maxLength={30}
                  />
                </label>
                <label>
                  Room number
                  <input
                    name="number"
                    required
                    defaultValue={room?.number}
                    maxLength={24}
                  />
                </label>
                <label>
                  Bed capacity
                  <input
                    name="beds"
                    type="number"
                    required
                    min="1"
                    max="100"
                    defaultValue={room?.beds || 1}
                  />
                </label>
                <label>
                  Monthly rent per bed (₹)
                  <input
                    name="rent"
                    type="number"
                    min="0"
                    max="1000000"
                    required
                    defaultValue={room?.rent || 0}
                  />
                </label>
                <label className="check-label">
                  <input
                    type="checkbox"
                    name="listed"
                    value="yes"
                    defaultChecked={room?.listed}
                  />
                  Show this room publicly when empty
                </label>
              </>
            )}
            {page === "Weekly Menu" && (
              <>
                <label>
                  Day
                  <select name="day" defaultValue={meal?.day || days[0]}>
                    {days.map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </label>
                {(["breakfast", "lunch", "dinner"] as const).map((k) => (
                  <label className="meal-label" key={k}>
                    {k}
                    <input
                      required
                      name={k}
                      defaultValue={meal?.[k]}
                      maxLength={200}
                    />
                  </label>
                ))}
              </>
            )}
            {page === "Visitor Register" && (
              <>
                <label>
                  Visitor name
                  <input required name="guest" maxLength={90} />
                </label>
                <label>
                  Date of visit
                  <input
                    required
                    type="date"
                    name="day"
                    min={new Date().toLocaleDateString("en-CA")}
                  />
                </label>
              </>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="dialog-actions">
              <button
                type="button"
                disabled={busy}
                className="outline"
                onClick={() => setForm(false)}
              >
                Cancel
              </button>
              <button className="solid" disabled={busy}>
                {busy
                  ? "Saving…"
                  : page === "Visitor Register"
                    ? "Submit request"
                    : "Save"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
