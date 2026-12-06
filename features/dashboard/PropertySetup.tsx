import { Check, Building2, BedDouble, Users } from "lucide-react";
import type { Property } from "../workspace/model";
export default function PropertySetup({
  property: p,
  open,
}: {
  property: Property;
  open: (page: string) => void;
}) {
  const steps = [
    {
      title: "Add blocks",
      done: !!p.blocks.length,
      page: "Blocks",
      Icon: Building2,
    },
    {
      title: "Configure rooms",
      done: !!p.rooms?.length,
      page: "Rooms & Floors",
      Icon: BedDouble,
    },
    {
      title: "Invite your team or students",
      done: p.members.some((m) => m.role !== "owner" && m.enrolled),
      page: "Members",
      Icon: Users,
    },
  ];
  const complete = steps.filter((s) => s.done).length;
  if (complete === steps.length) return null;
  return (
    <section className="surface launch-steps">
      <div className="row">
        <h2>Property Setup</h2>
        <small>{complete} of 3 complete</small>
      </div>
      <div>
        {steps.map(({ title, done, page, Icon }) => (
          <button
            className={done ? "done" : ""}
            key={page}
            onClick={() => open(page)}
          >
            {done ? <Check size={17} /> : <Icon size={17} />} {title}
          </button>
        ))}
      </div>
    </section>
  );
}
