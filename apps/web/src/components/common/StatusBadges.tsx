import { Badge, type BadgeProps } from "@/components/ui";
import type { Parcel, Tank, VesselCall } from "@/lib/types";

type StatusStyles<Status extends string> = Record<Status, { label: string; variant: BadgeProps["variant"] }>;

export const VESSEL_STATUS: StatusStyles<VesselCall["status"]> = {
  SCHEDULED: { label: "Scheduled", variant: "planned" },
  ARRIVED: { label: "Arrived", variant: "info" },
  BERTHED: { label: "Berthed", variant: "success" },
  OPERATIONS: { label: "Operations", variant: "active" },
  COMPLETED: { label: "Completed", variant: "completed" },
  DEPARTED: { label: "Departed", variant: "secondary" },
};

export const PARCEL_STATUS: StatusStyles<Parcel["status"]> = {
  NOMINATED: { label: "Nominated", variant: "planned" },
  ALLOCATED: { label: "Tank allocated", variant: "info" },
  TRANSFERRING: { label: "Transferring", variant: "active" },
  COMPLETED: { label: "Completed", variant: "completed" },
  CANCELLED: { label: "Cancelled", variant: "terminated" },
};

export const TANK_STATUS: StatusStyles<Tank["status"]> = {
  AVAILABLE: { label: "Available", variant: "success" },
  ALLOCATED: { label: "Allocated", variant: "info" },
  IN_USE: { label: "In use", variant: "active" },
  CLEANING: { label: "Cleaning", variant: "warning" },
  MAINTENANCE: { label: "Maintenance", variant: "warning" },
  OUT_OF_SERVICE: { label: "Out of service", variant: "destructive" },
};

interface StatusProps<Status extends string> {
  status: Status;
  styles: StatusStyles<Status>;
}

export function StatusBadge<Status extends string>({ status, styles }: StatusProps<Status>) {
  return (
    <Badge variant={styles[status].variant} className="whitespace-nowrap">
      {styles[status].label}
    </Badge>
  );
}

/** How many records have each status, without the statuses nothing has. */
export function StatusCounts<Status extends string>({
  records,
  styles,
}: {
  records: { status: Status }[];
  styles: StatusStyles<Status>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {(Object.keys(styles) as Status[]).map((status) => {
        const count = records.filter((record) => record.status === status).length;
        if (count === 0) return null;
        return (
          <Badge key={status} variant={styles[status].variant} className="py-1">
            {count} {styles[status].label}
          </Badge>
        );
      })}
    </div>
  );
}
