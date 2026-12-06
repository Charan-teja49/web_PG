"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  categories,
  roles,
  type Action,
  type Block,
  type Member,
  type View,
} from "../workspace/model";
export type Edit = {
  type:
    | "block"
    | "member"
    | "notice"
    | "request"
    | "settings"
    | "create"
    | "remove";
  block?: Block;
  member?: Member;
};
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        <button
          className="icon-btn"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Editor({
  edit,
  view,
  onSave,
  onClose,
}: {
  edit: Edit;
  view: View;
  onSave: (a: Action) => Promise<void>;
  onClose: () => void;
}) {
  const { property: p, me } = view,
    m = edit.member,
    b = edit.block;
  const [role, setRole] = useState(m?.role || "student"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [assignment, setAssignment] = useState(
    m?.block || b?.id || p.blocks[0]?.id || "",
  );
  const choices = (p.rooms || []).filter((r) => r.block === assignment);
  const safeClose = () => {
    if (!busy) onClose();
  };
  const title = {
    block: b ? "Edit block" : "Add a block",
    member: m ? "Edit member" : "Add a resident or team member",
    notice: "Post a notice",
    request: "New service request",
    settings: "Property settings",
    create: "Create a property",
    remove: "Remove member",
  }[edit.type];
  const input = (
    label: string,
    name: string,
    value = "",
    type = "text",
    max = 90,
  ) => (
    <label>
      {label}
      <input
        name={name}
        defaultValue={value}
        type={type}
        maxLength={max}
        required
        min={type === "number" ? 1 : undefined}
        max={type === "number" ? 2000 : undefined}
      />
    </label>
  );
  const blockSelect = (global: boolean = false) => (
    <label>
      Block
      <select
        name="block"
        onChange={(e) => setAssignment(e.target.value)}
        defaultValue={m?.block || b?.id || (!global ? p.blocks[0]?.id : "")}
        required={!global}
      >
        {global && <option value="">All blocks</option>}
        {p.blocks.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
  const needsBlock =
    (edit.type === "member" && role !== "owner") || edit.type === "request";
  return (
    <Modal title={title} onClose={safeClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setError("");
          setBusy(true);
          const fields = Object.fromEntries(
            new FormData(e.currentTarget),
          ) as Action;
          try {
            await onSave({
              ...fields,
              type: edit.type,
              id: m?.id || b?.id || "",
            });
            onClose();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Could not save.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {edit.type === "create" && (
          <>
            {input("PG or property name", "name")}
            <p className="help">
              You’ll be the first property owner. Add your blocks, then give
              your team and residents access.
            </p>
          </>
        )}
        {edit.type === "settings" && (
          <>
            {input("Property name", "name", p.name)}
            <h3>Role display names</h3>
            {roles.map((r) => (
              <div key={r}>
                {input(
                  {
                    owner: "Property-wide administrator",
                    warden: "Block administrator",
                    student: "Student or tenant",
                  }[r],
                  r,
                  p.labels[r],
                  "text",
                  30,
                )}
              </div>
            ))}
          </>
        )}
        {edit.type === "block" && (
          <>
            {input("Block name", "name", b?.name)}
            {input(
              "Bed capacity",
              "capacity",
              b ? String(b.capacity) : "",
              "number",
            )}
          </>
        )}
        {edit.type === "member" && (
          <>
            {input("Full name", "name", m?.name)}
            {input("Sign-in email", "email", m?.email, "email", 254)}
            <label>
              Access role
              <select
                name="role"
                value={role}
                onChange={(e) => setRole(e.target.value as Member["role"])}
              >
                {(me.role === "owner" ? roles : (["student"] as const)).map(
                  (r) => (
                    <option value={r} key={r}>
                      {p.labels[r]}
                    </option>
                  ),
                )}
              </select>
            </label>
            {role !== "owner" && blockSelect()}
            {role === "student" &&
              (choices.length ? (
                <label>
                  Room number
                  <select
                    key={assignment}
                    name="room"
                    defaultValue={m?.block === assignment ? m?.room : undefined}
                    required
                  >
                    {m?.block === assignment &&
                      m.room &&
                      !choices.some((r) => r.number === m.room) && (
                        <option>{m.room}</option>
                      )}
                    {choices.map((r) => (
                      <option key={r.id} value={r.number}>
                        {r.floor} · {r.number}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                input("Room number", "room", m?.room, "text", 24)
              ))}
            <p className="help">
              After saving, choose Invite in the directory and share the private
              activation link with this member.
            </p>
          </>
        )}
        {edit.type === "notice" && (
          <>
            {input("Title", "title")}
            {blockSelect(me.role === "owner")}
            <label>
              Notice
              <textarea required maxLength={1800} rows={4} name="body" />
            </label>
          </>
        )}
        {edit.type === "request" && (
          <>
            {input("What needs attention?", "title", "", "text", 160)}
            {blockSelect()}
            <label>
              Category
              <select name="category">
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {edit.type === "remove" && (
          <p>
            Remove {m?.name} from {p.name}? Their access and current bed
            assignment will end. Their previous service requests will stay on
            record.
          </p>
        )}
        {needsBlock && !p.blocks.length && (
          <p className="error">Add a block first.</p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button
            className="outline"
            type="button"
            onClick={safeClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            className="solid"
            disabled={busy || (needsBlock && !p.blocks.length)}
          >
            {busy
              ? "Saving…"
              : {
                  remove: "Remove member",
                  create: "Create property",
                  notice: "Post notice",
                  request: "Submit request",
                  member: m ? "Save changes" : "Add member",
                  block: b ? "Save changes" : "Add block",
                  settings: "Save settings",
                }[edit.type]}
          </button>
        </div>
      </form>
    </Modal>
  );
}
