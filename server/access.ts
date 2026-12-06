import { env } from "cloudflare:workers";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { InputError, type Property } from "@/features/workspace/model";
export const bindings = () =>
  env as unknown as {
    DB: D1Database;
    OWNER_SETUP_DIGEST?: string;
    OWNER_EMAIL?: string;
  };
export const db = () => bindings().DB;
export const token = () => randomBytes(32).toString("base64url");
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export const deny = (status: number, message: string): never => {
  throw new HttpError(status, message);
};
export const reply = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      ...headers,
    },
  });
export const errors = (e: unknown) =>
  e instanceof HttpError
    ? reply({ error: e.message }, e.status)
    : e instanceof InputError || e instanceof SyntaxError
      ? reply({ error: e.message }, 400)
      : reply(
          {
            error: "The service could not complete this request. Please retry.",
          },
          500,
        );
export async function body(req: Request) {
  if (
    req.headers.get("sec-fetch-site") === "cross-site" ||
    (req.headers.get("origin") &&
      req.headers.get("origin") !== new URL(req.url).origin)
  )
    deny(403, "Invalid request origin.");
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    deny(415, "JSON required.");
  const raw = await req.text();
  if (raw.length > 16000) deny(413, "Request too large.");
  const data = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data))
    deny(400, "Invalid request.");
  return data;
}
export type Account = {
  id: string;
  email: string;
  salt: string;
  verifier: string;
  recovery: string;
  operator: number;
};
export type Row = { id: string; version: number; data: string };
export async function propertyRow(id: string) {
  return db()
    .prepare("SELECT * FROM properties WHERE id=?")
    .bind(id)
    .first<Row>();
}
export function parsed(row: Row) {
  return JSON.parse(row.data) as Property;
}
export function writeProperty(row: Row, p: Property) {
  return db()
    .prepare(
      "UPDATE properties SET data=?,version=version+1 WHERE id=? AND version=?",
    )
    .bind(JSON.stringify(p), row.id, row.version);
}
export async function hashPassword(password: string, salt: string) {
  return new Promise<string>((resolve, reject) =>
    scrypt(
      password,
      salt,
      32,
      { N: 32768, r: 8, p: 3, maxmem: 48 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key.toString("hex"))),
    ),
  );
}
export function validPass(value: unknown): asserts value is string {
  if (typeof value !== "string" || value.length < 15 || value.length > 128)
    deny(400, "Use a password between 15 and 128 characters.");
}
export function equal(a: string, b: string) {
  return (
    a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
const cookieName = "courtyard_session";
export function sessionToken(req: Request) {
  return (
    (req.headers.get("cookie") || "")
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(cookieName + "="))
      ?.slice(cookieName.length + 1) || ""
  );
}
export async function identity(req: Request) {
  const value = sessionToken(req);
  if (!value) return null;
  return db()
    .prepare(
      "SELECT a.id,a.email,a.operator FROM sessions s JOIN accounts a ON a.id=s.account WHERE s.digest=? AND s.expires>?",
    )
    .bind(digest(value), Date.now())
    .first<Pick<Account, "id" | "email" | "operator">>();
}
export function cookie(req: Request, value: string, seconds: number) {
  return (
    cookieName +
    "=" +
    value +
    "; HttpOnly; Path=/; SameSite=Lax; Max-Age=" +
    seconds +
    (new URL(req.url).protocol === "https:" ? "; Secure" : "")
  );
}
export async function signIn(
  req: Request,
  account: string,
  extra: Record<string, string> = {},
  verifiedHash?: string,
) {
  const key = token(),
    now = Date.now();
  const issued = await db().batch([
    db().prepare("DELETE FROM sessions WHERE expires<=?").bind(now),
    db()
      .prepare(
        "INSERT INTO sessions SELECT ?,id,? FROM accounts WHERE id=? AND (? IS NULL OR verifier=?)",
      )
      .bind(
        digest(key),
        now + 43200000,
        account,
        verifiedHash ?? null,
        verifiedHash ?? null,
      ),
  ]);
  if (!issued[1].meta.changes)
    deny(409, "Your credentials changed. Please log in again.");
  return reply({ ok: true, ...extra }, 200, {
    "Set-Cookie": cookie(req, key, 43200),
  });
}
export async function limit(req: Request, email: string) {
  const now = Date.now(),
    period = Math.floor(now / 600000),
    ip = req.headers.get("cf-connecting-ip") || "shared";
  const buckets = [
    ["address:" + ip, 120],
    ["email:" + email, 16],
  ] as const;
  const results = await db().batch([
    db().prepare("DELETE FROM attempts WHERE expires<=?").bind(now),
    ...buckets.map(([key]) =>
      db()
        .prepare(
          "INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits",
        )
        .bind(digest(period + key), (period + 1) * 600000),
    ),
  ]);
  if (
    buckets.some(
      ([, max], i) =>
        Number((results[i + 1].results[0] as { hits: number })?.hits) > max,
    )
  )
    deny(429, "Too many attempts. Try again in ten minutes.");
}
