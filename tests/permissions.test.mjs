import { emptyRooms } from "../features/workspace/vacancies.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyAction,
  newProperty,
  project,
} from "../features/workspace/model.ts";
function fixture() {
  const owner = {
    id: "owner",
    name: "Owner",
    role: "owner",
    block: "",
    email: "o@example.test",
    room: "",
    subject: "private-id",
  };
  const p = newProperty("Test PG", owner);
  for (const name of ["North", "South"])
    applyAction(p, owner, { type: "block", name, capacity: "2" });
  const [north, south] = p.blocks;
  for (const [name, role, block] of [
    ["Warden", "warden", north.id],
    ["Alpha", "student", north.id],
    ["Beta", "student", south.id],
  ]) {
    applyAction(p, owner, {
      type: "member",
      name,
      email: name + "@example.test",
      role,
      block,
      room: "102",
    });
  }
  return {
    p,
    owner,
    north,
    south,
    warden: p.members[1],
    alpha: p.members[2],
    beta: p.members[3],
  };
}
test("Warden stays inside their block and cannot grant owner access", () => {
  const { p, warden, beta, north, south } = fixture();
  assert.deepEqual(
    project(p, warden).blocks.map((b) => b.id),
    [north.id],
  );
  assert.ok(!project(p, warden).members.some((m) => m.id === beta.id));
  assert.throws(() => applyAction(p, warden, { type: "remove", id: beta.id }));
  assert.throws(() =>
    applyAction(p, warden, { type: "member", role: "owner" }),
  );
  assert.throws(() =>
    applyAction(p, warden, {
      type: "notice",
      block: south.id,
      title: "Other block",
      body: "Private",
    }),
  );
});
test("Residents only see their own requests and relevant notices", () => {
  const { p, owner, north, south, alpha, beta } = fixture();
  for (const m of [alpha, beta])
    applyAction(p, m, {
      type: "request",
      title: "Repair light",
      category: "Maintenance",
      block: m.block,
    });
  for (const block of ["", north.id, south.id])
    applyAction(p, owner, {
      type: "notice",
      title: "Update",
      body: "Details",
      block,
    });
  const student = project(p, alpha);
  assert.deepEqual(
    student.members.map((m) => m.id),
    [alpha.id],
  );
  assert.deepEqual(
    student.requests.map((t) => t.by),
    [alpha.id],
  );
  assert.deepEqual(
    student.notices.map((n) => n.block),
    [north.id, ""],
  );
  assert.throws(() =>
    applyAction(p, alpha, {
      type: "status",
      id: student.requests[0].id,
      status: "Resolved",
    }),
  );
  assert.throws(() =>
    applyAction(p, alpha, { type: "block", name: "New", capacity: "2" }),
  );
  assert.equal(project(p, owner).members[0].subject, undefined);
});
test("Transfers, capacity changes, access removal and role labels stay consistent", () => {
  const { p, owner, north, south, alpha, beta } = fixture();
  applyAction(p, owner, { ...alpha, type: "member", block: south.id });
  assert.throws(() =>
    applyAction(p, owner, {
      type: "block",
      id: south.id,
      name: "South",
      capacity: "1",
    }),
  );
  assert.throws(() =>
    applyAction(p, owner, {
      type: "member",
      name: "Extra",
      email: "x@example.test",
      room: "1",
      role: "student",
      block: south.id,
    }),
  );
  applyAction(p, owner, {
    ...beta,
    type: "member",
    role: "warden",
    block: north.id,
  });
  assert.equal(beta.room, "");
  applyAction(p, owner, { type: "remove", id: alpha.id });
  assert.equal(
    p.members.find((m) => m.id === alpha.id),
    undefined,
  );
  applyAction(p, owner, {
    type: "settings",
    name: "Custom PG",
    owner: "Director",
    warden: "Manager",
    student: "Tenant",
  });
  assert.equal(p.labels.warden, "Manager");
  assert.throws(() =>
    applyAction(p, owner, {
      ...owner,
      type: "member",
      role: "student",
      block: north.id,
      room: "1",
    }),
  );
});
test("Public inventory contains only listed rooms with no residents", () => {
  const { p, owner, alpha, north } = fixture();
  applyAction(p, owner, {
    type: "room",
    block: north.id,
    floor: "First",
    number: "102",
    beds: "1",
    rent: "5500",
    listed: "yes",
  });
  applyAction(p, owner, {
    type: "room",
    block: north.id,
    floor: "First",
    number: "103",
    beds: "1",
    rent: "5500",
    listed: "no",
  });
  assert.deepEqual(emptyRooms(p), []);
  applyAction(p, owner, { type: "remove", id: alpha.id });
  assert.deepEqual(emptyRooms(p), [
    {
      id: p.rooms[0].id,
      property: p.name,
      block: north.name,
      floor: "First",
      room: "102",
      beds: 1,
      rent: 5500,
    },
  ]);
});
test("Resident finance and visitor records are private and approvals are ordered", () => {
  const { p, owner, warden, alpha, beta } = fixture();
  applyAction(p, alpha, { type: "visit", guest: "Guest", day: "2099-01-01" });
  assert.throws(() =>
    applyAction(p, warden, {
      type: "visitStatus",
      id: p.visits[0].id,
      status: "Checked out",
    }),
  );
  applyAction(p, owner, {
    type: "charge",
    member: alpha.id,
    month: "2026-12",
    amount: "5000",
  });
  assert.throws(() =>
    applyAction(p, owner, {
      type: "charge",
      member: alpha.id,
      month: "2026-12",
      amount: "5000",
    }),
  );
  assert.throws(() =>
    applyAction(p, alpha, { type: "payment", id: p.rent[0].id }),
  );
  applyAction(p, warden, { type: "payment", id: p.rent[0].id });
  assert(project(p, alpha).rent[0].paidOn);
  assert.equal(project(p, beta).rent.length, 0);
  assert.equal(project(p, beta).visits.length, 0);
  alpha.invite = { hash: "private", until: 99, by: owner.id };
  assert.equal(
    project(p, owner).members.find((m) => m.id === alpha.id).invite,
    undefined,
  );
});
test("Cross-block moves need owner approval and update public rooms atomically", () => {
  const { p, owner, warden, north, south, alpha } = fixture();
  for (const b of [north, south])
    for (const number of ["102", "103"])
      applyAction(p, owner, {
        type: "room",
        block: b.id,
        number,
        floor: "First floor",
        beds: "1",
        rent: "5000",
        listed: "yes",
      });
  const target = p.rooms.find(
    (r) => r.block === south.id && r.number === "103",
  );
  applyAction(p, alpha, {
    type: "transfer",
    target: target.id,
    reason: "Closer to classes",
  });
  const t = p.transfers[0];
  assert.equal(alpha.room, "102");
  assert.throws(() =>
    applyAction(p, warden, {
      type: "transferDecision",
      id: t.id,
      status: "Approved",
    }),
  );
  assert.throws(() =>
    applyAction(p, alpha, {
      type: "transfer",
      target: target.id,
      reason: "Duplicate",
    }),
  );
  applyAction(p, owner, {
    type: "transferDecision",
    id: t.id,
    status: "Approved",
  });
  assert.deepEqual([alpha.block, alpha.room], [south.id, "103"]);
  assert(!emptyRooms(p).some((r) => r.id === target.id));
  assert(emptyRooms(p).some((r) => r.block === north.name && r.room === "102"));
  assert.throws(() =>
    applyAction(p, owner, {
      type: "transferDecision",
      id: t.id,
      status: "Approved",
    }),
  );
});
test("A later check-in cannot be displaced by an older transfer request", () => {
  const { p, owner, north, south, alpha } = fixture();
  applyAction(p, owner, {
    type: "room",
    block: south.id,
    number: "103",
    floor: "First floor",
    beds: "1",
    rent: "0",
    listed: "no",
  });
  applyAction(p, alpha, {
    type: "transfer",
    target: p.rooms[0].id,
    reason: "Move",
  });
  applyAction(p, owner, {
    type: "member",
    role: "student",
    block: south.id,
    room: "103",
    name: "New member",
    email: "new@example.test",
  });
  assert.throws(() =>
    applyAction(p, owner, {
      type: "transferDecision",
      id: p.transfers[0].id,
      status: "Approved",
    }),
  );
  assert.equal(alpha.block, north.id);
  applyAction(p, alpha, {
    type: "transferDecision",
    id: p.transfers[0].id,
    status: "Cancelled",
  });
  assert.equal(p.transfers[0].status, "Cancelled");
});
