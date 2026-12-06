import {
  applyAction,
  project,
  newProperty,
  field,
  type Member,
  type Property,
} from "@/features/workspace/model";
import {
  body,
  db,
  deny,
  digest,
  errors,
  identity,
  parsed,
  propertyRow,
  reply,
  token,
  writeProperty,
  type Row,
} from "@/server/access";
export const dynamic = "force-dynamic";
function view(row: Row, p: Property, me: Member) {
  const property = project(p, me);
  return {
    id: row.id,
    version: row.version,
    property,
    me: property.members.find((m) => m.id === me.id),
  };
}
const accessSql =
  "SELECT id,json_extract(data,'$.name') AS name FROM properties WHERE EXISTS(SELECT 1 FROM json_each(data,'$.members') m WHERE json_extract(m.value,'$.subject')=?) ORDER BY name";
export async function GET(req: Request) {
  try {
    const u = await identity(req);
    if (!u) return reply({ error: "Sign in with your PG account." }, 401);
    const id = new URL(req.url).searchParams.get("id");
    if (!id) {
      const rows = await db().prepare(accessSql).bind(u.id).all();
      const legacy = u.operator
        ? (
            await db()
              .prepare(
                "SELECT id,json_extract(data,'$.name') AS name FROM properties WHERE NOT EXISTS (SELECT 1 FROM json_each(data,'$.members') m WHERE json_extract(m.value,'$.subject') LIKE 'pg:%') ORDER BY name",
              )
              .all()
          ).results
        : [];
      return reply({
        user: { email: u.email, operator: !!u.operator },
        properties: rows.results,
        legacy,
      });
    }
    const row = await propertyRow(id);
    if (!row) return deny(403, "Property access is unavailable.");
    const p = parsed(row),
      me = p.members.find((m) => m.subject === u.id);
    if (!me) return deny(403, "Property access is unavailable.");
    return reply(view(row, p, me));
  } catch (e) {
    return errors(e);
  }
}
export async function POST(req: Request) {
  try {
    const u = await identity(req);
    if (!u) return deny(401, "Sign in with your PG account.");
    const data = await body(req);
    if (data.type === "create" || data.type === "restore") {
      if (!u.operator)
        return deny(403, "Only the platform owner can onboard a property.");
      const me: Member = {
        id: crypto.randomUUID(),
        email: u.email,
        subject: u.id,
        name: u.email.split("@")[0],
        role: "owner",
        block: "",
        room: "",
      };
      if (data.type === "restore") {
        const row = await propertyRow(String(data.propertyId));
        if (!row) return deny(404, "Previous property unavailable.");
        const p = parsed(row);
        if (p.members.some((m) => m.subject?.startsWith("pg:")))
          return deny(409, "Property already onboarded.");
        const previous = p.members.find((m) => m.email === u.email);
        if (previous) Object.assign(previous, me, { id: previous.id });
        else p.members.push(me);
        if (!(await writeProperty(row, p).run()).meta.changes)
          return deny(409, "Property changed. Retry.");
        return reply(
          view({ ...row, version: row.version + 1 }, p, previous || me),
        );
      }
      const p = newProperty(field(data.name, "property name"), me),
        id = crypto.randomUUID();
      await db()
        .prepare("INSERT INTO properties(id,data) VALUES(?,?)")
        .bind(id, JSON.stringify(p))
        .run();
      return reply(view({ id, version: 1, data: "" }, p, me), 201);
    }
    const row = await propertyRow(String(data.propertyId));
    if (!row) return deny(403, "Property access is unavailable.");
    const p = parsed(row),
      me = p.members.find((m) => m.subject === u.id);
    if (!me) return deny(403, "Property access is unavailable.");
    if (row.version !== data.version)
      return deny(
        409,
        "The property changed. Review the latest data and retry.",
      );
    const a = data.action;
    if (
      !a ||
      typeof a !== "object" ||
      !Object.values(a).every((v) => typeof v === "string")
    )
      return deny(400, "Invalid update.");
    let invitation: string | undefined;
    if (a.type === "invite") {
      const m = p.members.find((m) => m.id === a.id);
      if (
        !m ||
        m.subject?.startsWith("pg:") ||
        !(
          me.role === "owner" ||
          (me.role === "warden" && m.role === "student" && me.block === m.block)
        )
      )
        return deny(403, "Invitation unavailable.");
      const secret = token();
      m.invite = {
        hash: digest(secret),
        until: Date.now() + 72 * 3600000,
        by: me.id,
      };
      invitation = [row.id, m.id, secret].join(".");
    } else applyAction(p, me, a);
    if (!(await writeProperty(row, p).run()).meta.changes)
      return deny(
        409,
        "The property changed. Review the latest data and retry.",
      );
    return reply({
      ...view({ ...row, version: row.version + 1 }, p, me),
      invitation,
    });
  } catch (e) {
    return errors(e);
  }
}
