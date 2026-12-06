"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Action, View } from "../workspace/model";
type PropertyOption = { id: string; name: string };
type Session = {
  user: { email: string; operator: boolean };
  properties: PropertyOption[];
  legacy: PropertyOption[];
};
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    cache: "no-store",
    credentials: "same-origin",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok)
    throw Object.assign(
      new Error(data.error || "Unable to complete this request."),
      { status: res.status },
    );
  return data;
}
export function useWorkspace() {
  const [view, setView] = useState<View | null>(null),
    [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(false),
    [issue, setIssue] = useState("");
  const selected = useRef(""),
    generation = useRef(0);
  const select = useCallback(async (id: string) => {
    const run = ++generation.current;
    const v = await api<View>("/api/workspace?id=" + encodeURIComponent(id));
    if (run !== generation.current) return;
    selected.current = id;
    sessionStorage.setItem("courtyard.property", id);
    setView(v);
    setIssue("");
  }, []);
  const load = useCallback(async () => {
    try {
      const s = await api<Session>("/api/workspace");
      setSession(s);
      const id =
        s.properties.find(
          (x) => x.id === sessionStorage.getItem("courtyard.property"),
        )?.id || s.properties[0]?.id;
      if (id) await select(id);
      else {
        selected.current = "";
        setView(null);
        setIssue(
          "Your account has no active PG membership. Contact your PG team.",
        );
      }
    } catch (e) {
      if ((e as { status: number }).status !== 401)
        setIssue((e as Error).message);
      selected.current = "";
      setSession(null);
      setView(null);
    } finally {
      setReady(true);
    }
  }, [select]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    let active = true;
    async function refresh() {
      const id = selected.current,
        run = generation.current;
      if (document.hidden || !id) return;
      try {
        const v = await api<View>("/api/workspace?id=" + id);
        if (active && selected.current === id && run === generation.current) {
          setView((old) => (old && old.version > v.version ? old : v));
          setIssue("");
        }
      } catch (e) {
        if (!active || selected.current !== id) return;
        if ([401, 403].includes((e as { status: number }).status)) {
          setView(null);
          await load();
        } else setIssue("Live refresh interrupted. Retrying…");
      }
    }
    const t = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(t);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);
  async function mutate(action: Action) {
    if (!view) throw new Error("Sign in to continue.");
    try {
      const v = await api<View & { invitation?: string }>("/api/workspace", {
        propertyId: view.id,
        version: view.version,
        action,
      });
      if (selected.current === v.id)
        setView((old) => (old && old.version > v.version ? old : v));
      return v.invitation;
    } catch (e) {
      if ((e as { status: number }).status === 409) await select(view.id);
      throw e;
    }
  }
  async function provision(type: "restore" | "create", value: string) {
    const v = await api<View>("/api/workspace", {
      type,
      ...(type === "create" ? { name: value } : { propertyId: value }),
    });
    sessionStorage.setItem("courtyard.property", v.id);
    await load();
  }
  async function logout() {
    await api("/api/account", { type: "logout" });
    location.replace("/");
  }
  return {
    view,
    session,
    ready,
    issue,
    select,
    mutate,
    create: (name: string) => provision("create", name),
    restore: (id: string) => provision("restore", id),
    logout,
    load,
  };
}
