import {
  Account,
  bindings,
  body,
  cookie,
  db,
  deny,
  digest,
  equal,
  errors,
  hashPassword,
  identity,
  limit,
  parsed,
  propertyRow,
  reply,
  sessionToken,
  signIn,
  token,
  validPass,
  writeProperty,
} from "@/server/access";
import { field, newProperty, type Member } from "@/features/workspace/model";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const a = await body(req);
    if (a.type === "logout") {
      await db()
        .prepare("DELETE FROM sessions WHERE digest=?")
        .bind(digest(sessionToken(req)))
        .run();
      return reply({ ok: true }, 200, { "Set-Cookie": cookie(req, "", 0) });
    }
    const email = field(a.email, "email", 254).toLowerCase();
    await limit(req, email);
    const account = await db()
      .prepare("SELECT * FROM accounts WHERE email=?")
      .bind(email)
      .first<Account>();
    if (
      a.type === "login" ||
      a.type === "activate" ||
      a.type === "bootstrap" ||
      a.type === "recover" ||
      a.type === "password"
    )
      validPass(a.password);
    else return deny(400, "Unknown account operation.");
    const verify = async (password: string) => {
      const h = await hashPassword(
        password,
        account?.salt || "courtyard-members",
      );
      return !!account && equal(h, account.verifier);
    };
    if (a.type === "login") {
      if (!(await verify(a.password)))
        return deny(401, "Email or password is incorrect.");
      const membership = await db()
        .prepare(
          "SELECT 1 FROM properties p,json_each(p.data,'$.members') m WHERE json_extract(m.value,'$.subject')=? LIMIT 1",
        )
        .bind(account!.id)
        .first();
      if (!membership)
        return deny(403, "Your membership is inactive. Contact your PG team.");
      return signIn(req, account!.id, {}, account!.verifier);
    }
    if (a.type === "recover" || a.type === "password") {
      if (!account) return deny(403, "Unable to verify this account.");
      if (a.type === "recover") {
        if (
          !equal(digest(field(a.code, "recovery code", 100)), account.recovery)
        )
          return deny(403, "Unable to verify this account.");
      } else if (
        (await identity(req))?.id !== account.id ||
        typeof a.current !== "string" ||
        a.current.length > 128 ||
        !(await verify(a.current))
      )
        return deny(403, "Current password is incorrect.");
      const salt = token(),
        recovery = token(),
        hash = await hashPassword(a.password, salt);
      const updated = await db().batch([
        db()
          .prepare(
            "UPDATE accounts SET salt=?,verifier=?,recovery=? WHERE id=? AND verifier=? AND recovery=?",
          )
          .bind(
            salt,
            hash,
            digest(recovery),
            account.id,
            account.verifier,
            account.recovery,
          ),
        db()
          .prepare(
            "DELETE FROM sessions WHERE account=? AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND verifier=?)",
          )
          .bind(account.id, account.id, hash),
      ]);
      if (!updated[0].meta.changes)
        return deny(409, "Account changed. Try again.");
      return signIn(req, account.id, { recovery }, hash);
    }
    const code = field(a.code, "invitation", 300);
    if (a.type === "bootstrap") {
      if (
        account ||
        !bindings().OWNER_SETUP_DIGEST ||
        email !== bindings().OWNER_EMAIL?.toLowerCase() ||
        !equal(digest(code), bindings().OWNER_SETUP_DIGEST!)
      )
        return deny(403, "This setup link is unavailable.");
      const id = "pg:" + crypto.randomUUID(),
        salt = token(),
        recovery = token(),
        name = field(a.name, "owner name");
      const me: Member = {
        id: crypto.randomUUID(),
        subject: id,
        email,
        name,
        role: "owner",
        block: "",
        room: "",
      };
      const p = newProperty(a.propertyName, me);
      await db().batch([
        db()
          .prepare("INSERT INTO accounts VALUES(?,?,?,?,?,1)")
          .bind(
            id,
            email,
            salt,
            await hashPassword(a.password, salt),
            digest(recovery),
          ),
        db()
          .prepare("INSERT INTO properties(id,data) VALUES(?,?)")
          .bind(crypto.randomUUID(), JSON.stringify(p)),
      ]);
      return signIn(req, id, { recovery });
    }
    const [pid, mid, secret] = code.split(".");
    const row = await propertyRow(pid);
    if (!row) return deny(403, "Invitation invalid or expired.");
    const p = parsed(row),
      m = p.members.find((m) => m.id === mid);
    if (
      !m ||
      !secret ||
      m.email !== email ||
      !m.invite ||
      m.invite.until < Date.now() ||
      !equal(digest(secret), m.invite.hash) ||
      m.subject?.startsWith("pg:")
    )
      return deny(403, "Invitation invalid or expired.");
    const issuer = p.members.find((person) => person.id === m.invite?.by);
    if (
      !issuer ||
      !(
        issuer.role === "owner" ||
        (issuer.role === "warden" &&
          m.role === "student" &&
          issuer.block === m.block)
      )
    )
      return deny(403, "Ask the current property team for a new invitation.");
    if (account && !(await verify(a.password)))
      return deny(
        401,
        "Enter the current password for this email to accept the invitation.",
      );
    const id = account?.id || "pg:" + crypto.randomUUID(),
      salt = token(),
      recovery = token();
    m.subject = id;
    delete m.invite;
    const commands = [];
    if (!account)
      commands.push(
        db()
          .prepare(
            "INSERT INTO accounts(id,email,salt,verifier,recovery,operator) SELECT ?,?,?,?,?,0 WHERE EXISTS(SELECT 1 FROM properties WHERE id=? AND version=?)",
          )
          .bind(
            id,
            email,
            salt,
            await hashPassword(a.password, salt),
            digest(recovery),
            pid,
            row.version,
          ),
      );
    commands.push(writeProperty(row, p));
    const updated = await db().batch(commands);
    if (!updated.at(-1)?.meta.changes)
      return deny(409, "Membership changed. Reopen the invitation and retry.");
    return signIn(req, id, account ? {} : { recovery }, account?.verifier);
  } catch (e) {
    return errors(e);
  }
}
