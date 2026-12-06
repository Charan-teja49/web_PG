"use client";
import { useState, useEffect } from "react";
import {
  ReceiptText,
  ArrowRightLeft,
  Utensils,
  CalendarCheck,
  LayoutDashboard,
  Building2,
  Users,
  Wrench,
  Megaphone,
  Settings2,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  Menu,
  Bell,
  Plus,
  CalendarDays,
  BedDouble,
  Ellipsis,
  Pencil,
  Trash2,
  Search,
  DoorOpen,
  SlidersHorizontal,
  Grid2X2,
} from "lucide-react";
import PublicPortal, { AccountForm } from "../portal/PublicPortal";
import { ResidenceTools } from "./ResidenceTools";
import RentLedger from "./RentLedger";
import RoomTransfers from "./RoomTransfers";
import WorkQueue from "./WorkQueue";
import PropertySetup from "./PropertySetup";
import { useWorkspace } from "./use-workspace";
import { Editor, Modal, type Edit } from "./Editor";
import {
  images,
  statuses,
  type Ticket,
  type Block,
  type Action,
} from "../workspace/model";
const nav = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Blocks", icon: Building2 },
  { name: "Members", icon: Users },
  { name: "Rooms & Floors", icon: BedDouble },
  { name: "Room Transfers", icon: ArrowRightLeft },
  { name: "Visitor Register", icon: CalendarCheck },
  { name: "Rent Ledger", icon: ReceiptText },
  { name: "Weekly Menu", icon: Utensils },
  { name: "Service Requests", icon: Wrench },
  { name: "Notices", icon: Megaphone },
  { name: "Settings", icon: Settings2 },
];
const shortDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
const initials = (s: string) =>
  s
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
const palette = ["#dce9e2", "#efe5cd", "#e2e6f2", "#f4e3d9"];
export default function Dashboard() {
  const service = useWorkspace();
  const [invite, setInvite] = useState<{
    mode: "activate" | "bootstrap";
    code: string;
    email: string;
  }>();
  const [publicPage, setPublicPage] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.hash.slice(1));
    const mode = q.has("activate")
      ? "activate"
      : q.has("bootstrap")
        ? "bootstrap"
        : null;
    if (mode) {
      setInvite({ mode, code: q.get(mode) || "", email: q.get("email") || "" });
      history.replaceState(null, "", location.pathname);
    }
    setPublicPage(new URLSearchParams(location.search).has("rooms"));
  }, []);
  if (!service.ready)
    return (
      <div className="portal-loading" role="status">
        Opening Courtyard…
      </div>
    );
  if (invite || publicPage || !service.view || !service.session)
    return (
      <PublicPortal
        member={!!service.view}
        invite={invite}
        issue={service.issue}
        onDone={() => location.replace("/")}
      />
    );
  return (
    <MemberDashboard
      key={service.view.id + service.view.me.role}
      service={service}
      view={service.view}
      session={service.session}
    />
  );
}
function MemberDashboard({
  service,
  view,
  session,
}: {
  service: ReturnType<typeof useWorkspace>;
  view: NonNullable<ReturnType<typeof useWorkspace>["view"]>;
  session: NonNullable<ReturnType<typeof useWorkspace>["session"]>;
}) {
  const { property: p, me } = view;
  const [link, setLink] = useState(""),
    [changePassword, setChangePassword] = useState(false);
  const [page, setPage] = useState("Overview"),
    [drawer, setDrawer] = useState(false),
    [panel, setPanel] = useState(""),
    [edit, setEdit] = useState<Edit | null>(null);
  const [filter, setFilter] = useState("all"),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("All statuses"),
    [message, setMessage] = useState(""),
    [today, setToday] = useState("");
  const [busy, setBusy] = useState(false);
  const [focusItem, setFocusItem] = useState("");
  useEffect(() => {
    if (!focusItem) return;
    const item = document.getElementById("item-" + focusItem);
    if (item) {
      item.tabIndex = -1;
      item.focus({ preventScroll: true });
      item.scrollIntoView({ block: "center" });
    }
  }, [page, focusItem]);
  const owner = me.role === "owner",
    staff = me.role !== "student";
  const available = nav.filter((x) =>
    x.name === "Settings"
      ? owner
      : x.name === "Members" ||
          x.name === "Blocks" ||
          x.name === "Rooms & Floors"
        ? staff
        : true,
  );
  function go(name: string) {
    setFocusItem("");
    setPage(name);
    setDrawer(false);
    setPanel("");
    setQuery("");
    setStatus("All statuses");
  }
  useEffect(() => {
    setFilter("all");
    go("Overview");
  }, [view.id, me.role, me.id]);
  useEffect(() => {
    setToday(
      new Date().toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    );
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (!drawer) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [drawer]);
  const scope = (id: string) => filter === "all" || id === filter;
  const blocks = p.blocks.filter((b) => scope(b.id)),
    residents = p.members.filter((m) => m.role === "student" && scope(m.block)),
    tickets = p.requests.filter((t) => scope(t.block));
  const notices = p.notices.filter((n) => !n.block || scope(n.block)),
    beds = blocks.reduce((s, b) => s + b.capacity, 0),
    rate = beds ? Math.round((residents.length / beds) * 100) : 0;
  const blockName = (id: string) =>
    p.blocks.find((b) => b.id === id)?.name || "All blocks";
  async function save(a: Action) {
    if (a.type === "create") {
      await service.create(a.name);
      setPanel("");
    } else await service.mutate(a);
    setMessage(
      a.type === "create"
        ? "Property created. Add your first block."
        : "Changes saved.",
    );
  }
  async function changeStatus(t: Ticket, value: string) {
    setBusy(true);
    try {
      await service.mutate({ type: "status", id: t.id, status: value });
      setMessage("Request updated.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function blockCard(b: Block) {
    const used = p.members.filter(
      (m) => m.role === "student" && m.block === b.id,
    ).length;
    return (
      <article className="block-card" key={b.id}>
        <div className="block-photo">
          <img src={images[b.image % 3]} alt="" />
          <span className="photo-tag">
            <span className={used === b.capacity ? "full-dot" : "dot"} />
            {used === b.capacity ? "Full" : "Accepting residents"}
          </span>
        </div>
        <div className="block-info">
          <div className="row">
            <h3>{b.name}</h3>
            <button
              className="icon-btn small"
              aria-label={"View " + b.name}
              onClick={() => {
                setFilter(b.id);
                go("Members");
              }}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="bed-line">
            <BedDouble size={16} />
            <span>
              {used} of {b.capacity} beds occupied
            </span>
            <strong>{Math.round((used / b.capacity) * 100)}%</strong>
          </div>
          <div className="track">
            <i style={{ width: (used / b.capacity) * 100 + "%" }} />
          </div>
          {page === "Blocks" && owner && (
            <button
              className="text-btn block-edit"
              onClick={() => setEdit({ type: "block", block: b })}
            >
              <Pencil size={14} /> Edit block
            </button>
          )}
        </div>
      </article>
    );
  }
  const section = (title: string, target: string, caption?: string) => (
    <div className="section-head">
      <div>
        <h2>{title}</h2>
        {caption && <p>{caption}</p>}
      </div>
      <button className="text-btn" onClick={() => go(target)}>
        View all <ChevronRight size={15} />
      </button>
    </div>
  );
  function requestList(items: Ticket[], editable: boolean) {
    return items.length ? (
      <div className="ticket-list">
        {items.map((t) => (
          <div className="ticket" id={"item-" + t.id} key={t.id}>
            <span className="ticket-icon">
              <Wrench size={18} />
            </span>
            <div className="ticket-main">
              <strong>{t.title}</strong>
              <small>
                {blockName(t.block)} · {t.name} · {shortDate(t.date)}
              </small>
            </div>
            {editable && staff ? (
              <select
                aria-label={"Status of " + t.title}
                className="status-select"
                disabled={busy}
                value={t.status}
                onChange={(e) => void changeStatus(t, e.target.value)}
              >
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            ) : (
              <span
                className={
                  "pill " +
                  (t.status === "Open"
                    ? "amber"
                    : t.status === "Resolved"
                      ? "green"
                      : "blue")
                }
              >
                {t.status}
              </span>
            )}
          </div>
        ))}
      </div>
    ) : (
      <p className="empty">No requests to show.</p>
    );
  }
  const addButton = (label: string, action: () => void) => (
    <button className="solid" onClick={action}>
      <Plus size={17} />
      {label}
    </button>
  );
  return (
    <div className="shell">
      {drawer && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside className={drawer ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <img src="/favicon.svg" alt="" />
          <span>Courtyard</span>
          <button
            className="mobile-only icon-btn"
            aria-label="Close navigation"
            onClick={() => setDrawer(false)}
          >
            <PanelLeftClose size={20} />
          </button>
        </div>
        <button
          className="property-switch"
          onClick={() => {
            setDrawer(false);
            setPanel("workspace");
          }}
        >
          <span className="property-icon">
            <Building2 size={20} />
          </span>
          <span>
            <small>Current property</small>
            <strong>{p.name}</strong>
          </span>
          <ChevronDown size={14} />
        </button>
        <div className="nav-label">Workspace</div>
        <nav aria-label="Workspace">
          {available
            .filter((x) => x.name !== "Settings")
            .map(({ name, icon: Icon }) => (
              <button
                key={name}
                className={page === name ? "nav-item active" : "nav-item"}
                onClick={() => go(name)}
                aria-current={page === name ? "page" : undefined}
              >
                <Icon size={19} />
                {name}
                {name === "Service Requests" &&
                  p.requests.some((t) => t.status !== "Resolved") && (
                    <span className="count">
                      {p.requests.filter((t) => t.status !== "Resolved").length}
                    </span>
                  )}
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          {owner && (
            <button
              className={"nav-item " + (page === "Settings" ? "active" : "")}
              onClick={() => go("Settings")}
            >
              <Settings2 size={18} />
              Property settings
            </button>
          )}
          <button
            className="account"
            onClick={() => {
              setDrawer(false);
              setPanel("account");
            }}
          >
            <span className="avatar">{initials(me.name)}</span>
            <span>
              <strong>{me.name}</strong>
              <small>{p.labels[me.role]}</small>
            </span>
            <Ellipsis size={18} />
          </button>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <button
            className="mobile-only icon-btn"
            onClick={() => setDrawer(true)}
            aria-label="Open navigation"
          >
            <Menu size={21} />
          </button>
          <div className="crumb">
            <Grid2X2 size={15} />
            <span>Workspace</span>
            <span>/</span>
            <b>{page}</b>
          </div>
          <div className="top-actions">
            <a className="text-btn" href="/?rooms=1">
              Public rooms
            </a>
            <button
              className="icon-btn"
              onClick={() => go("Notices")}
              aria-label="Open notices"
            >
              <Bell size={19} />
            </button>
            <button
              className="avatar top-avatar"
              onClick={() => setPanel("account")}
              aria-label="Account and access"
            >
              {initials(me.name)}
            </button>
          </div>
        </header>
        <main>
          {service.issue && (
            <p className="error" role="status">
              {service.issue}
            </p>
          )}
          {page === "Overview" ? (
            <>
              <section className="hero">
                <div className="hero-image" aria-hidden="true" />
                <div className="hero-content">
                  <div className="hero-date">
                    <CalendarDays size={14} />
                    {today}
                  </div>
                  <h1>{staff ? "Property overview" : "My residence"}</h1>
                  <p>
                    {staff
                      ? "Occupancy, residents and daily operations at a glance."
                      : p.name +
                        " · " +
                        blockName(me.block) +
                        " · Room " +
                        me.room}
                  </p>
                </div>
              </section>
              {owner && <PropertySetup property={p} open={go} />}
              {staff && (
                <>
                  <div className="overview-heading">
                    <h2>At a glance</h2>
                    <label className="filter">
                      <SlidersHorizontal size={14} />
                      <select
                        aria-label="Filter by block"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      >
                        <option value="all">All blocks</option>
                        {p.blocks.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="metrics">
                    {[
                      {
                        name: "Total residents",
                        value: residents.length,
                        icon: Users,
                        hint: "Currently checked in",
                        color: "mint",
                      },
                      {
                        name: "Bed occupancy",
                        value: rate + "%",
                        icon: BedDouble,
                        hint: residents.length + " of " + beds + " beds filled",
                        color: "sage",
                      },
                      {
                        name: "Available beds",
                        value: beds - residents.length,
                        icon: DoorOpen,
                        hint:
                          "Across " +
                          blocks.length +
                          " " +
                          (blocks.length === 1 ? "block" : "blocks"),
                        color: "sand",
                      },
                      {
                        name: "Open requests",
                        value: tickets.filter((t) => t.status !== "Resolved")
                          .length,
                        icon: Wrench,
                        hint: "Awaiting resolution",
                        color: "peach",
                      },
                    ].map(({ name, value, icon: Icon, hint, color }) => (
                      <div className="metric" key={name}>
                        <div className="metric-top">
                          <span>{name}</span>
                          <i className={color}>
                            <Icon size={18} />
                          </i>
                        </div>
                        <strong>{value}</strong>
                        <small>{hint}</small>
                      </div>
                    ))}
                  </div>
                  {section("Property blocks", "Blocks")}
                  <div className="block-grid">
                    {blocks.slice(0, 3).map(blockCard)}
                  </div>
                  {!blocks.length && (
                    <div className="empty">
                      No blocks yet.{" "}
                      {owner && (
                        <button
                          className="text-btn"
                          onClick={() => setEdit({ type: "block" })}
                        >
                          Add your first block
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
              {!staff && (
                <div className="overview-heading">
                  <h2>Service desk</h2>
                  {addButton("New request", () => setEdit({ type: "request" }))}
                </div>
              )}
              <WorkQueue
                view={view}
                filter={filter}
                open={(name, id) => {
                  go(name);
                  setFocusItem(id);
                }}
              />
              <div className="lower-grid">
                <section className="surface">
                  {section(
                    staff ? "Recent requests" : "My requests",
                    "Service Requests",
                  )}
                  {requestList(tickets.slice(0, 3), false)}
                </section>
                <section className="surface">
                  {section("Notice board", "Notices")}
                  {notices.length ? (
                    <div className="notice-preview">
                      <span className="notice-icon">
                        <Megaphone size={19} />
                      </span>
                      <small>
                        {shortDate(notices[0].date)} ·{" "}
                        {blockName(notices[0].block)}
                      </small>
                      <h3>{notices[0].title}</h3>
                      <p>{notices[0].body}</p>
                    </div>
                  ) : (
                    <p className="empty">No notices yet.</p>
                  )}
                </section>
              </div>
            </>
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">{p.name}</div>
                  <h1>
                    {page === "Members"
                      ? "Member Directory"
                      : page === "Settings"
                        ? "Property settings"
                        : page}
                  </h1>
                </div>
                {page === "Blocks" &&
                  owner &&
                  addButton("Add block", () => setEdit({ type: "block" }))}
                {page === "Members" &&
                  addButton("Add member", () => setEdit({ type: "member" }))}
                {page === "Service Requests" &&
                  addButton("New request", () => setEdit({ type: "request" }))}
                {page === "Notices" &&
                  staff &&
                  addButton("Post notice", () => setEdit({ type: "notice" }))}
              </div>
              {staff && page !== "Settings" && (
                <div className="toolbar">
                  <label className="filter">
                    <SlidersHorizontal size={15} />
                    <select
                      aria-label="Filter by block"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      <option value="all">All blocks</option>
                      {p.blocks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {page === "Members" && (
                    <label className="search">
                      <Search size={16} />
                      <input
                        placeholder="Search name, room or email"
                        aria-label="Search directory"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>
                  )}
                  {page === "Service Requests" && (
                    <select
                      className="status-select"
                      aria-label="Filter by status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                    >
                      {["All statuses", ...statuses].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  )}
                </div>
              )}
              {page === "Room Transfers" && (
                <RoomTransfers view={view} filter={filter} save={save} />
              )}
              {page === "Rent Ledger" && (
                <RentLedger view={view} filter={filter} save={save} />
              )}
              {["Rooms & Floors", "Visitor Register", "Weekly Menu"].includes(
                page,
              ) && (
                <ResidenceTools
                  key={page}
                  page={page}
                  view={view}
                  filter={filter}
                  save={save}
                />
              )}
              {page === "Blocks" && (
                <div className="block-grid">
                  {blocks.map(blockCard)}
                  {!blocks.length && (
                    <p className="empty">No blocks in this view.</p>
                  )}
                </div>
              )}
              {page === "Members" && (
                <section className="surface">
                  <div className="list-head">
                    <h2>Students and staff</h2>
                  </div>
                  {(() => {
                    const list = p.members.filter(
                      (m) =>
                        scope(m.block) &&
                        [m.name, m.room, m.email]
                          .join(" ")
                          .toLowerCase()
                          .includes(query.toLowerCase()),
                    );
                    return list.length ? (
                      list.map((m, i) => (
                        <div className="member-row" key={m.id}>
                          <span
                            className="avatar"
                            style={{ background: palette[i % 4] }}
                          >
                            {initials(m.name)}
                          </span>
                          <div className="member-name">
                            <strong>{m.name}</strong>
                            <small>{m.email}</small>
                          </div>
                          <div className="member-place">
                            <b>{p.labels[m.role]}</b>
                            <small>
                              {blockName(m.block)}
                              {m.room && " · Room " + m.room}
                            </small>
                          </div>
                          {(owner || m.role === "student") && (
                            <div className="member-tools">
                              {!m.enrolled && (
                                <button
                                  className="outline"
                                  onClick={async () => {
                                    try {
                                      const invitation = await service.mutate({
                                        type: "invite",
                                        id: m.id,
                                      });
                                      if (invitation)
                                        setLink(
                                          location.origin +
                                            "/#activate=" +
                                            encodeURIComponent(invitation) +
                                            "&email=" +
                                            encodeURIComponent(m.email),
                                        );
                                    } catch (e) {
                                      setMessage((e as Error).message);
                                    }
                                  }}
                                >
                                  Invite
                                </button>
                              )}
                              <button
                                className="icon-btn"
                                aria-label={"Edit " + m.name}
                                onClick={() =>
                                  setEdit({ type: "member", member: m })
                                }
                              >
                                <Pencil size={16} />
                              </button>
                              {m.id !== me.id && (
                                <button
                                  className="icon-btn"
                                  aria-label={"Remove " + m.name}
                                  onClick={() =>
                                    setEdit({ type: "remove", member: m })
                                  }
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="empty">No matching members.</p>
                    );
                  })()}
                </section>
              )}
              {page === "Service Requests" && (
                <section className="surface">
                  {requestList(
                    tickets.filter(
                      (t) => status === "All statuses" || t.status === status,
                    ),
                    true,
                  )}
                </section>
              )}
              {page === "Notices" && (
                <div className="notice-grid">
                  {notices.map((n) => (
                    <article className="surface notice-full" key={n.id}>
                      <div className="notice-meta">
                        <Megaphone size={18} />
                        {blockName(n.block)} · {shortDate(n.date)}
                      </div>
                      <h2>{n.title}</h2>
                      <p>{n.body}</p>
                      <small>Posted by {n.author}</small>
                    </article>
                  ))}
                  {!notices.length && <p className="empty">No notices yet.</p>}
                </div>
              )}
              {page === "Settings" && owner && (
                <section className="surface settings-card">
                  <div className="row">
                    <h2>Workspace details</h2>
                    <button
                      className="outline"
                      onClick={() => setEdit({ type: "settings" })}
                    >
                      <Pencil size={15} /> Edit
                    </button>
                  </div>
                  <dl>
                    {[
                      ["Property name", p.name],
                      ["Property-wide administrator", p.labels.owner],
                      ["Block administrator", p.labels.warden],
                      ["Student or tenant", p.labels.student],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </>
          )}
        </main>
      </div>
      {edit && (
        <Editor
          edit={edit}
          view={view}
          onClose={() => setEdit(null)}
          onSave={save}
        />
      )}
      {link && (
        <Modal title="Member invitation" onClose={() => setLink("")}>
          <div className="panel-content">
            <p>
              Share this private link directly with the approved member. It
              expires in 72 hours. Issuing another link replaces it.
            </p>
            <input
              aria-label="Invitation link"
              readOnly
              value={link}
              onFocus={(e) => e.target.select()}
            />
            <button
              className="solid"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setMessage("Invitation copied.");
                } catch {
                  setMessage("Select and copy the link above.");
                }
              }}
            >
              Copy link
            </button>
          </div>
        </Modal>
      )}
      {changePassword && (
        <AccountForm
          initial="password"
          email={session.user.email}
          close={() => setChangePassword(false)}
          done={() => location.replace("/")}
        />
      )}
      {!!panel && !edit && !changePassword && (
        <Modal
          title={panel === "account" ? "Account & access" : "Switch workspace"}
          onClose={() => setPanel("")}
        >
          <div className="panel-content">
            <p className="help">{session.user.email}</p>
            {session.properties.map((x) => (
              <button
                className="workspace-option"
                key={x.id}
                onClick={async () => {
                  try {
                    await service.select(x.id);
                    go("Overview");
                  } catch (e) {
                    setMessage((e as Error).message);
                  }
                }}
              >
                <Building2 size={16} />
                {x.name}
              </button>
            ))}
            {session.user.operator && (
              <>
                <button
                  className="outline"
                  onClick={() => setEdit({ type: "create" })}
                >
                  <Plus size={16} />
                  Create a property
                </button>
                {session.legacy.length > 0 && (
                  <>
                    <h3>Previous properties</h3>
                    <p className="help">
                      Restore a property to review its roster and invite
                      approved members.
                    </p>
                    {session.legacy.map((x) => (
                      <button
                        className="workspace-option"
                        key={x.id}
                        onClick={async () => {
                          try {
                            await service.restore(x.id);
                            go("Overview");
                          } catch (e) {
                            setMessage((e as Error).message);
                          }
                        }}
                      >
                        Restore {x.name}
                      </button>
                    ))}
                  </>
                )}
              </>
            )}
            <div className="account-actions">
              <button
                className="text-btn"
                onClick={() => setChangePassword(true)}
              >
                Change password
              </button>
              <button
                className="outline"
                onClick={async () => {
                  try {
                    await service.logout();
                  } catch (e) {
                    setMessage((e as Error).message);
                  }
                }}
              >
                Sign out
              </button>
            </div>
          </div>
        </Modal>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </div>
  );
}
