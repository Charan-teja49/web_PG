export type Role = "owner" | "warden" | "student";
export type Member = {
  id: string;
  email: string;
  name: string;
  role: Role;
  block: string;
  room: string;
  subject?: string;
  enrolled?: boolean;
  invite?: { hash: string; until: number; by: string };
};
export type Block = {
  id: string;
  name: string;
  capacity: number;
  image: number;
};
export type Ticket = {
  id: string;
  title: string;
  category: string;
  block: string;
  by: string;
  name: string;
  status: "Open" | "In progress" | "Resolved";
  date: string;
};
export type Notice = {
  id: string;
  title: string;
  body: string;
  block: string;
  date: string;
  author: string;
};
export type Room = {
  id: string;
  block: string;
  floor: string;
  number: string;
  beds: number;
  rent: number;
  listed: boolean;
};
export type Visit = {
  id: string;
  by: string;
  block: string;
  resident: string;
  guest: string;
  day: string;
  status: "Pending" | "Approved" | "Declined" | "Checked in" | "Checked out";
};
export type Meal = {
  id: string;
  block: string;
  day: string;
  breakfast: string;
  lunch: string;
  dinner: string;
};
export type Rent = {
  id: string;
  member: string;
  name: string;
  block: string;
  room: string;
  month: string;
  amount: number;
  paidOn: string;
  receivedBy: string;
};
export type Transfer = {
  id: string;
  member: string;
  name: string;
  fromBlock: string;
  fromName: string;
  fromRoom: string;
  toBlock: string;
  toName: string;
  toRoom: string;
  target: string;
  reason: string;
  created: string;
  status: "Pending" | "Approved" | "Declined" | "Cancelled";
  decidedBy: string;
  decidedOn: string;
};
export type TransferOption = {
  id: string;
  block: string;
  blockName: string;
  floor: string;
  number: string;
  beds: number;
  rent: number;
};
export type Property = {
  transfers?: Transfer[];
  transferOptions?: TransferOption[];
  rent?: Rent[];
  rooms?: Room[];
  visits?: Visit[];
  meals?: Meal[];
  name: string;
  labels: Record<Role, string>;
  members: Member[];
  blocks: Block[];
  requests: Ticket[];
  notices: Notice[];
};
export type View = {
  property: Property;
  me: Member;
  version: number;
  id: string;
};
export type Action = Record<string, string>;
export const categories = ["Maintenance", "Housekeeping", "Internet", "Other"];
export const statuses = ["Open", "In progress", "Resolved"] as const;
export const images = [
  "/images/north.jpg",
  "/images/east.jpg",
  "/images/garden.jpg",
];
export const roles: Role[] = ["owner", "warden", "student"];
export class InputError extends Error {}
function fail(message: string): never {
  throw new InputError(message);
}
export function field(value: unknown, label: string, max = 90) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    fail("Enter a valid " + label + " (up to " + max + " characters).");
  return value.trim();
}
export function newProperty(name: string, owner: Member): Property {
  return {
    name: field(name, "property name"),
    labels: { owner: "PG Owner", warden: "Block Warden", student: "Student" },
    members: [owner],
    blocks: [],
    requests: [],
    notices: [],
  };
}
function safeMember(m: Member): Member {
  const { subject, invite, ...safe } = m;
  return { ...safe, enrolled: !!subject?.startsWith("pg:") };
}
function availableBeds(p: Property, r: Room) {
  return (
    r.beds -
    p.members.filter(
      (m) =>
        m.role === "student" &&
        m.block === r.block &&
        m.room.toLowerCase() === r.number.toLowerCase(),
    ).length
  );
}
export function project(p: Property, actor: Member): Property {
  const blockVisible = (block: string) =>
    actor.role === "owner" || block === actor.block;
  return {
    ...p,
    transfers: (p.transfers || []).filter((t) =>
      actor.role === "student"
        ? t.member === actor.id
        : actor.role === "owner" ||
          (t.fromBlock === actor.block && t.toBlock === actor.block),
    ),
    transferOptions:
      actor.role === "student"
        ? (p.rooms || [])
            .filter(
              (r) =>
                (r.block !== actor.block || r.number !== actor.room) &&
                availableBeds(p, r) > 0 &&
                (r.block === actor.block ||
                  p.members.filter(
                    (m) => m.role === "student" && m.block === r.block,
                  ).length <
                    (p.blocks.find((b) => b.id === r.block)?.capacity || 0)),
            )
            .map((r) => ({
              id: r.id,
              block: r.block,
              blockName: p.blocks.find((b) => b.id === r.block)?.name || "",
              floor: r.floor,
              number: r.number,
              beds: r.beds,
              rent: r.rent,
            }))
        : [],
    rooms: (p.rooms || []).filter(
      (r) =>
        blockVisible(r.block) &&
        (actor.role !== "student" || r.number === actor.room),
    ),
    visits: (p.visits || []).filter((v) =>
      actor.role === "student" ? v.by === actor.id : blockVisible(v.block),
    ),
    rent: (p.rent || []).filter((r) =>
      actor.role === "student" ? r.member === actor.id : blockVisible(r.block),
    ),
    meals: (p.meals || []).filter((m) => blockVisible(m.block)),
    blocks: p.blocks.filter((b) => blockVisible(b.id)),
    members: p.members
      .filter(
        (m) =>
          m.id === actor.id ||
          actor.role === "owner" ||
          (actor.role === "warden" &&
            blockVisible(m.block) &&
            m.role === "student"),
      )
      .map(safeMember),
    requests: p.requests.filter((t) =>
      actor.role === "student" ? t.by === actor.id : blockVisible(t.block),
    ),
    notices: p.notices.filter((n) => !n.block || blockVisible(n.block)),
  };
}
export function applyAction(p: Property, me: Member, a: Action) {
  const owner = me.role === "owner",
    staff = me.role !== "student";
  const id = () => crypto.randomUUID(),
    date = new Date().toISOString();
  const allowedBlock = (value: string) => {
    if (!p.blocks.some((b) => b.id === value) || (!owner && me.block !== value))
      fail("Choose a block you manage or belong to.");
    return value;
  };
  if (a.type === "transfer" && !staff) {
    const target = p.rooms?.find((r) => r.id === a.target);
    if (!target || availableBeds(p, target) < 1)
      fail("This room is no longer available.");
    if (target.block === me.block && target.number === me.room)
      fail("Choose a different room.");
    if (
      target.block !== me.block &&
      p.members.filter((m) => m.role === "student" && m.block === target.block)
        .length >= (p.blocks.find((b) => b.id === target.block)?.capacity || 0)
    )
      fail("The destination block is full.");
    const transfers = (p.transfers ??= []);
    if (transfers.some((t) => t.member === me.id && t.status === "Pending"))
      fail("You already have a pending room transfer.");
    transfers.unshift({
      id: id(),
      member: me.id,
      name: me.name,
      fromBlock: me.block,
      fromName: p.blocks.find((b) => b.id === me.block)!.name,
      fromRoom: me.room,
      toBlock: target.block,
      toName: p.blocks.find((b) => b.id === target.block)!.name,
      toRoom: target.number,
      target: target.id,
      reason: field(a.reason, "reason", 400),
      created: date,
      status: "Pending",
      decidedBy: "",
      decidedOn: "",
    });
  } else if (a.type === "transferDecision") {
    const t = p.transfers?.find((t) => t.id === a.id);
    if (!t || t.status !== "Pending")
      fail("This transfer is no longer pending.");
    if (a.status === "Cancelled") {
      if (t.member !== me.id)
        fail("Only the requester can cancel this transfer.");
    } else {
      if (!staff || !["Approved", "Declined"].includes(a.status))
        fail("This decision is unavailable.");
      allowedBlock(t.fromBlock);
      allowedBlock(t.toBlock);
      if (a.status === "Approved") {
        const m = p.members.find((m) => m.id === t.member),
          room = p.rooms?.find((r) => r.id === t.target);
        if (
          !m ||
          m.role !== "student" ||
          m.block !== t.fromBlock ||
          m.room !== t.fromRoom ||
          !room ||
          room.block !== t.toBlock ||
          room.number !== t.toRoom
        )
          fail(
            "The room assignment changed. Decline this request and ask for a new one.",
          );
        if (availableBeds(p, room) < 1)
          fail("The destination room is now full.");
        if (
          room.block !== m.block &&
          p.members.filter(
            (m) => m.role === "student" && m.block === room.block,
          ).length >= (p.blocks.find((b) => b.id === room.block)?.capacity || 0)
        )
          fail("The destination block is now full.");
        m.room = room.number;
        m.block = room.block;
      }
    }
    t.status = a.status as Transfer["status"];
    t.decidedBy = me.name;
    t.decidedOn = date;
  } else if (a.type === "charge" && staff) {
    const m = p.members.find((m) => m.id === a.member && m.role === "student");
    if (!m) fail("Choose a current resident.");
    allowedBlock(m.block);
    const month = field(a.month, "billing month", 7),
      amount = Number(a.amount);
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      amount > 1000000
    )
      fail("Enter a valid month and amount.");
    const ledger = (p.rent ??= []);
    if (ledger.some((r) => r.member === m.id && r.month === month))
      fail("A charge already exists for this resident and month.");
    ledger.unshift({
      id: id(),
      member: m.id,
      name: m.name,
      block: m.block,
      room: m.room,
      month,
      amount,
      paidOn: "",
      receivedBy: "",
    });
  } else if (a.type === "payment" && staff) {
    const charge = p.rent?.find((r) => r.id === a.id);
    if (!charge) fail("Charge unavailable.");
    allowedBlock(charge.block);
    if (charge.paidOn) fail("Payment was already recorded.");
    charge.paidOn = date;
    charge.receivedBy = me.name;
  } else if (a.type === "room" && staff) {
    const block = allowedBlock(a.block),
      number = field(a.number, "room number", 24),
      floor = field(a.floor, "floor", 30);
    const rooms = (p.rooms ??= []),
      current = rooms.find((r) => r.id === a.id);
    if (a.id && (!current || current.block !== block))
      fail("Room is unavailable.");
    if (
      current &&
      current.number !== number &&
      p.members.some(
        (m) =>
          m.block === block &&
          m.room === current.number &&
          m.role === "student",
      )
    )
      fail("Move current residents before renaming an occupied room.");
    if (
      rooms.some(
        (r) =>
          r.id !== a.id &&
          r.block === block &&
          r.number.toLowerCase() === number.toLowerCase(),
      )
    )
      fail("Room numbers must be unique within a block.");
    const beds = Number(a.beds),
      rent = Number(a.rent);
    if (
      !Number.isInteger(beds) ||
      beds < 1 ||
      beds > 100 ||
      !Number.isInteger(rent) ||
      rent < 0 ||
      rent > 1000000
    )
      fail("Enter a valid bed count and monthly rent.");
    if (
      beds <
      p.members.filter(
        (m) => m.role === "student" && m.block === block && m.room === number,
      ).length
    )
      fail("Capacity must cover current residents.");
    if (
      rooms
        .filter((r) => r.block === block && r.id !== a.id)
        .reduce((n, r) => n + r.beds, 0) +
        beds >
      p.blocks.find((b) => b.id === block)!.capacity
    )
      fail("Room beds exceed the block capacity.");
    const values = {
      block,
      floor,
      number,
      beds,
      rent,
      listed: a.listed === "yes",
    };
    if (current) Object.assign(current, values);
    else rooms.push({ id: id(), ...values });
  } else if (a.type === "visit" && me.role === "student") {
    const day = field(a.day, "visit date", 10);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      day < new Date(Date.now() - 86400000).toISOString().slice(0, 10)
    )
      fail("Choose a current or future date.");
    (p.visits ??= []).unshift({
      id: id(),
      by: me.id,
      block: me.block,
      resident: me.name,
      guest: field(a.guest, "visitor name"),
      day,
      status: "Pending",
    });
  } else if (a.type === "visitStatus" && staff) {
    const visit = p.visits?.find((v) => v.id === a.id);
    if (!visit) fail("Visit is unavailable.");
    allowedBlock(visit.block);
    const next: Record<string, string[]> = {
      Pending: ["Approved", "Declined"],
      Approved: ["Checked in"],
      "Checked in": ["Checked out"],
    };
    if (!next[visit.status]?.includes(a.status))
      fail("That visitor status is unavailable.");
    visit.status = a.status as Visit["status"];
  } else if (a.type === "meal" && staff) {
    const block = allowedBlock(a.block),
      day = field(a.day, "day", 10);
    if (
      ![
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
      ].includes(day)
    )
      fail("Choose a weekday.");
    const values = {
      block,
      day,
      breakfast: field(a.breakfast, "breakfast", 200),
      lunch: field(a.lunch, "lunch", 200),
      dinner: field(a.dinner, "dinner", 200),
    };
    const meals = (p.meals ??= []),
      existing = meals.find((m) => m.block === block && m.day === day);
    if (existing) Object.assign(existing, values);
    else meals.push({ id: id(), ...values });
  } else if (a.type === "settings" && owner) {
    p.name = field(a.name, "property name");
    for (const role of roles) p.labels[role] = field(a[role], "role name", 30);
  } else if (a.type === "block" && owner) {
    const block = a.id ? p.blocks.find((b) => b.id === a.id) : undefined;
    if (a.id && !block) fail("Block no longer exists.");
    const name = field(a.name, "block name"),
      capacity = Number(a.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 2000)
      fail("Capacity must be between 1 and 2,000 beds.");
    if (
      p.blocks.some(
        (b) => b.id !== a.id && b.name.toLowerCase() === name.toLowerCase(),
      )
    )
      fail("This block name is already in use.");
    if (
      capacity <
      p.members.filter((m) => m.block === a.id && m.role === "student").length
    )
      fail("Capacity must cover the current residents.");
    if (
      capacity <
      (p.rooms || [])
        .filter((r) => r.block === a.id)
        .reduce((n, r) => n + r.beds, 0)
    )
      fail("Capacity must cover the configured rooms.");
    if (block) Object.assign(block, { name, capacity });
    else
      p.blocks.push({
        id: id(),
        name,
        capacity,
        image: p.blocks.length % images.length,
      });
  } else if (a.type === "member" && staff) {
    const member = a.id ? p.members.find((m) => m.id === a.id) : undefined;
    if (a.id && !member) fail("Member no longer exists.");
    const role = a.role as Role;
    if (
      !roles.includes(role) ||
      (!owner &&
        (role !== "student" ||
          (member && (member.role !== "student" || member.block !== me.block))))
    )
      fail("Your role cannot make this change.");
    if (member?.id === me.id && role !== me.role)
      fail("Another property owner must change your role.");
    const name = field(a.name, "member name"),
      email = field(a.email, "email address", 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      fail("Enter a valid email address.");
    if (member?.subject && email !== member.email)
      fail("A signed-in member's email is linked to their account.");
    if (p.members.some((m) => m.id !== a.id && m.email === email))
      fail("This email already belongs to a member.");
    const block = role === "owner" ? "" : allowedBlock(a.block);
    const room = role === "student" ? field(a.room, "room number", 24) : "";
    if (
      role === "student" &&
      p.members.filter(
        (m) => m.id !== a.id && m.role === "student" && m.block === block,
      ).length >= p.blocks.find((b) => b.id === block)!.capacity
    )
      fail("This block is full.");
    if (role === "student") {
      const inventory = (p.rooms || []).filter((r) => r.block === block);
      const assigned = inventory.find((r) => r.number === room);
      if (
        inventory.length &&
        !assigned &&
        !(member?.room === room && member.block === block)
      )
        fail("Choose a configured room in this block.");
      if (
        assigned &&
        p.members.filter(
          (m) =>
            m.id !== a.id &&
            m.role === "student" &&
            m.block === block &&
            m.room === room,
        ).length >= assigned.beds
      )
        fail("This room is full.");
    }
    if (
      member &&
      (member.role !== role || member.block !== block || member.email !== email)
    )
      delete member.invite;
    const info = { name, email, role, block, room };
    if (member) Object.assign(member, info);
    else p.members.push({ id: id(), ...info });
  } else if (a.type === "remove" && staff) {
    const member = p.members.find((m) => m.id === a.id);
    if (
      !member ||
      member.id === me.id ||
      (!owner && (member.role !== "student" || member.block !== me.block))
    )
      fail("You cannot remove this member.");
    p.members = p.members.filter((m) => m.id !== member.id);
  } else if (a.type === "request") {
    const title = field(a.title, "request", 160),
      block = allowedBlock(a.block);
    if (!categories.includes(a.category)) fail("Choose a request category.");
    p.requests.unshift({
      id: id(),
      title,
      block,
      category: a.category,
      by: me.id,
      name: me.name,
      status: "Open",
      date,
    });
  } else if (a.type === "status" && staff) {
    const request = p.requests.find((t) => t.id === a.id);
    if (!request || !statuses.includes(a.status as Ticket["status"]))
      fail("Invalid request update.");
    allowedBlock(request.block);
    request.status = a.status as Ticket["status"];
  } else if (a.type === "notice" && staff) {
    const block = owner && !a.block ? "" : allowedBlock(a.block);
    p.notices.unshift({
      id: id(),
      title: field(a.title, "notice title"),
      body: field(a.body, "notice text", 1800),
      block,
      author: me.name,
      date,
    });
  } else fail("Your role cannot make this change.");
}
