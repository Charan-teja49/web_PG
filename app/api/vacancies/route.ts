import { db, errors, reply } from "@/server/access";
import { emptyRooms } from "@/features/workspace/vacancies";
import type { Property } from "@/features/workspace/model";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const rows = await db()
      .prepare(
        "SELECT data FROM properties WHERE EXISTS(SELECT 1 FROM json_each(data,'$.rooms') r WHERE json_extract(r.value,'$.listed')=1)",
      )
      .all<{ data: string }>();
    return reply({
      rooms: rows.results.flatMap((row) =>
        emptyRooms(JSON.parse(row.data) as Property),
      ),
    });
  } catch (e) {
    return errors(e);
  }
}
