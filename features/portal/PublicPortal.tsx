"use client";
import { useEffect, useState } from "react";
import {
  BedDouble,
  Layers3,
  Building2,
  KeyRound,
  Search,
  Eye,
  EyeOff,
} from "lucide-react";
import { Modal } from "../dashboard/Editor";
import { api } from "../dashboard/use-workspace";
import type { Vacancy } from "../workspace/vacancies";
type Mode = "login" | "activate" | "bootstrap" | "recover" | "password";
export function AccountForm({
  initial = "login",
  code = "",
  email = "",
  done,
  close,
}: {
  initial?: Mode;
  code?: string;
  email?: string;
  done: () => void;
  close: () => void;
}) {
  const [mode, setMode] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [visible, setVisible] = useState(false),
    [recovery, setRecovery] = useState("");
  const title = {
    login: "Member login",
    activate: "Activate your invitation",
    bootstrap: "Set up your PG",
    recover: "Recover your account",
    password: "Change your password",
  }[mode];
  const dismiss = () => {
    if (!busy) {
      if (recovery) done();
      else close();
    }
  };
  return (
    <Modal
      title={recovery ? "Save your recovery code" : title}
      onClose={dismiss}
    >
      {recovery ? (
        <div className="panel-content">
          <p>
            Store this code with your password manager. It lets you reset your
            password if you lose access.
          </p>
          <input
            aria-label="Personal recovery code"
            readOnly
            value={recovery}
            onFocus={(e) => e.target.select()}
          />
          <button className="solid" onClick={done}>
            I’ve saved my code
          </button>
        </div>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            const a = Object.fromEntries(new FormData(e.currentTarget));
            try {
              const result = await api<{ recovery?: string }>("/api/account", {
                ...a,
                type: mode,
                code: code || a.code,
              });
              if (result.recovery) setRecovery(result.recovery);
              else done();
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <p className="help">
            {mode === "login"
              ? "Use the email and password registered with your PG."
              : mode === "activate"
                ? "Use the email your PG invited. Choose a password, or enter your existing Courtyard password."
                : mode === "recover"
                  ? "Use the personal recovery code saved when you activated your account."
                  : mode === "bootstrap"
                    ? "Choose the name of your first property and your owner password."
                    : "Enter your current password and choose a new one."}
          </p>
          {mode === "bootstrap" && (
            <>
              <label>
                Your name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={90}
                />
              </label>
              <label>
                Property name
                <input name="propertyName" required maxLength={90} />
              </label>
            </>
          )}
          <label>
            Email address
            <input
              type="email"
              name="email"
              defaultValue={email}
              autoComplete="username"
              required
              maxLength={254}
            />
          </label>
          {mode === "recover" && (
            <label>
              Recovery code
              <input name="code" required maxLength={100} />
            </label>
          )}
          {mode === "password" && (
            <label>
              Current password
              <input
                type="password"
                name="current"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </label>
          )}
          <label>
            {mode === "recover" || mode === "password"
              ? "New password"
              : "Password"}
            <span className="password-field">
              <input
                type={visible ? "text" : "password"}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                name="password"
                minLength={mode === "login" ? 1 : 15}
                maxLength={128}
                required
              />
              <button
                type="button"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </label>
          {mode !== "login" && (
            <p className="help">
              Use 15–128 characters. A few memorable words work well.
            </p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            {(mode === "login" || mode === "recover") && (
              <button
                type="button"
                className="text-btn"
                onClick={() => {
                  setError("");
                  setMode(mode === "login" ? "recover" : "login");
                }}
              >
                {mode === "login" ? "Forgot password?" : "Back to login"}
              </button>
            )}
            <button className="solid" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? "Log in"
                  : mode === "activate"
                    ? "Accept invitation"
                    : mode === "bootstrap"
                      ? "Create owner account"
                      : "Save new password"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
export default function PublicPortal({
  member = false,
  issue = "",
  invite,
  onDone,
}: {
  member?: boolean;
  issue?: string;
  invite?: { mode: "activate" | "bootstrap"; code: string; email: string };
  onDone: () => void;
}) {
  const [open, setOpen] = useState(!!invite),
    [rooms, setRooms] = useState<Vacancy[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [property, setProperty] = useState(""),
    [floor, setFloor] = useState(""),
    [sharing, setSharing] = useState(""),
    [budget, setBudget] = useState(""),
    [picked, setPicked] = useState<string[]>([]),
    [comparing, setComparing] = useState(false);
  const selection = rooms.filter((r) => picked.includes(r.id));
  function toggle(id: string) {
    setPicked((current) => {
      const active = current.filter((key) => rooms.some((r) => r.id === key));
      return active.includes(id)
        ? active.filter((key) => key !== id)
        : active.length < 3
          ? [...active, id]
          : active;
    });
  }
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const data = await api<{ rooms: Vacancy[] }>("/api/vacancies");
        if (active) {
          setRooms(data.rooms);
          setError("");
        }
      } catch {
        if (active) setError("Room availability is temporarily unavailable.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void refresh();
    const t = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(t);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const options = (arr: string[]) =>
    [...new Set(arr)]
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ));
  const filtered = rooms.filter(
    (r) =>
      (!property || r.property === property) &&
      (!floor || r.floor === floor) &&
      (!sharing || r.beds === Number(sharing)) &&
      (!budget || (r.rent > 0 && r.rent <= Number(budget))),
  );
  const groups = new Map<string, Vacancy[]>();
  for (const room of filtered) {
    const key = JSON.stringify([room.property, room.block, room.floor]);
    const group = groups.get(key);
    if (group) group.push(room);
    else groups.set(key, [room]);
  }
  return (
    <div className="public-site">
      <header className="public-nav">
        <a className="brand" href="/">
          <img src="/favicon.svg" alt="" />
          <span>Courtyard</span>
        </a>
        <button
          className="solid"
          onClick={() => (member ? location.assign("/") : setOpen(true))}
        >
          <KeyRound size={16} />
          {member ? "My dashboard" : "Member login"}
        </button>
      </header>
      <main className="public-main">
        <section className="public-hero">
          <div>
            <span className="public-kicker">
              <Building2 size={15} /> PG accommodation
            </span>
            <h1>Find your next room.</h1>
            <p>
              Explore empty rooms by property and floor. See the sharing
              capacity and monthly rent before you visit.
            </p>
            <a className="light-button" href="#rooms">
              <Search size={16} />
              Browse rooms
            </a>
          </div>
        </section>
        <section id="rooms" className="vacancies">
          <div className="section-head">
            <div>
              <h2>Available rooms</h2>
              <p>
                {loading
                  ? "Checking current availability…"
                  : filtered.length +
                    " empty " +
                    (filtered.length === 1 ? "room" : "rooms")}
              </p>
            </div>
          </div>
          <div className="public-filters">
            <label>
              Property
              <select
                value={property}
                onChange={(e) => {
                  setProperty(e.target.value);
                  setFloor("");
                }}
              >
                <option value="">All properties</option>
                {options(rooms.map((r) => r.property))}
              </select>
            </label>
            <label>
              Floor
              <select value={floor} onChange={(e) => setFloor(e.target.value)}>
                <option value="">All floors</option>
                {options(
                  rooms
                    .filter((r) => !property || r.property === property)
                    .map((r) => r.floor),
                )}
              </select>
            </label>
            <label>
              Room capacity
              <select
                value={sharing}
                onChange={(e) => setSharing(e.target.value)}
              >
                <option value="">Any sharing</option>
                {options(rooms.map((r) => String(r.beds)))}
              </select>
            </label>
            <label>
              Monthly budget (₹)
              <input
                type="number"
                min="0"
                placeholder="Any budget"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </label>
            {(property || floor || sharing || budget) && (
              <button
                className="text-btn"
                onClick={() => {
                  setProperty("");
                  setFloor("");
                  setSharing("");
                  setBudget("");
                }}
              >
                Clear filters
              </button>
            )}
          </div>
          {(error || issue) && (
            <p className="error" role="status">
              {error || issue}
            </p>
          )}
          {!loading && !error && !filtered.length && (
            <div className="empty-rooms">
              <BedDouble size={30} />
              <h3>
                {rooms.length
                  ? "No rooms match these filters"
                  : "No empty rooms listed yet"}
              </h3>
              <p>
                {rooms.length
                  ? "Try a different floor or room capacity."
                  : "New listings appear here when a PG publishes an empty room."}
              </p>
            </div>
          )}
          {Array.from(groups, ([group, list]) => (
            <section key={group} className="floor-group">
              <div className="floor-title">
                <Layers3 size={18} />
                <h3>
                  {list[0].property} · {list[0].block}
                </h3>
                <span>{list[0].floor}</span>
              </div>
              <div className="inventory-grid">
                {list.map((r) => (
                  <article key={r.id} className="surface room-item">
                    <span className="pill green">Empty room</span>
                    <h3>Room {r.room}</h3>
                    <p>
                      <BedDouble size={16} />
                      {r.beds}-sharing
                    </p>
                    <strong>
                      {r.rent
                        ? "₹" +
                          r.rent.toLocaleString("en-IN") +
                          " per bed / month"
                        : "Rent on request"}
                    </strong>
                    <label className="compare-check">
                      <input
                        type="checkbox"
                        checked={picked.includes(r.id)}
                        disabled={
                          !picked.includes(r.id) && selection.length >= 3
                        }
                        onChange={() => toggle(r.id)}
                      />
                      Compare room {r.room}
                    </label>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </section>
      </main>
      {selection.length > 0 && (
        <div className="compare-bar">
          <span>{selection.length} of 3 rooms selected</span>
          <button className="outline" onClick={() => setPicked([])}>
            Clear
          </button>
          <button
            className="solid"
            disabled={selection.length < 2}
            onClick={() => setComparing(true)}
          >
            Compare rooms
          </button>
        </div>
      )}
      {comparing && (
        <Modal title="Compare empty rooms" onClose={() => setComparing(false)}>
          <div className="panel-content">
            {selection.length < 2 ? (
              <p>
                Availability changed. Select at least two available rooms to
                compare.
              </p>
            ) : (
              <div className="comparison-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Room</th>
                      {selection.map((r) => (
                        <th scope="col" key={r.id}>
                          {r.room}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        "Property",
                        "Block",
                        "Floor",
                        "Capacity",
                        "Rent per bed / month",
                      ] as const
                    ).map((k) => (
                      <tr key={k}>
                        <th scope="row">{k}</th>
                        {selection.map((r) => (
                          <td key={r.id}>
                            {
                              {
                                Property: r.property,
                                Block: r.block,
                                Floor: r.floor,
                                Capacity: r.beds + " beds",
                                "Rent per bed / month": r.rent
                                  ? "₹" + r.rent.toLocaleString("en-IN")
                                  : "On request",
                              }[k]
                            }
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Modal>
      )}
      {open && (
        <AccountForm
          initial={invite?.mode}
          code={invite?.code}
          email={invite?.email}
          close={() => {
            setOpen(false);
            if (invite) location.replace("/");
          }}
          done={onDone}
        />
      )}
    </div>
  );
}
