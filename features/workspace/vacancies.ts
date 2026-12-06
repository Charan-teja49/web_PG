import type { Property } from "./model";
export type Vacancy = {
  id: string;
  property: string;
  block: string;
  floor: string;
  room: string;
  beds: number;
  rent: number;
};
export function emptyRooms(p: Property): Vacancy[] {
  const occupied = new Set(
    p.members
      .filter((m) => m.role === "student")
      .map((m) => JSON.stringify([m.block, m.room.toLowerCase()])),
  );
  return (p.rooms || [])
    .filter(
      (r) =>
        r.listed &&
        !occupied.has(JSON.stringify([r.block, r.number.toLowerCase()])),
    )
    .map((r) => ({
      id: r.id,
      property: p.name,
      block: p.blocks.find((b) => b.id === r.block)?.name || "",
      floor: r.floor,
      room: r.number,
      beds: r.beds,
      rent: r.rent,
    }));
}
