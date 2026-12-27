import Link from "next/link";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Droplets,
  FileText,
  Gauge,
  MessageSquare,
  Pause,
  Play,
  Shield,
  Ship,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { formatDateTime } from "@/lib/transferDisplay";
import { statusWords } from "@/lib/transferRules";
import type { ActivityEvent, TimelineEvent } from "@/lib/types";

const EVENT_ICONS: Record<string, LucideIcon> = {
  TRANSFER_CREATED: FileText,
  TRANSFER_STARTED: Play,
  TRANSFER_PAUSED: Pause,
  TRANSFER_RESUMED: Play,
  TRANSFER_COMPLETED: CheckCircle2,
  TRANSFER_TERMINATED: XCircle,
  FLOW_RATE_CHANGE: Gauge,
  ULLAGE_READING: Droplets,
  SHIP_FIGURE_RECORDED: Ship,
  ALARM_TRIGGERED: AlertTriangle,
  VARIANCE_ALERT: AlertTriangle,
  EMERGENCY_STOP: AlertOctagon,
  CHECKLIST_COMPLETED: Shield,
  CHECKLIST_SIGNED: Shield,
  CERTIFICATE_GENERATED: FileText,
  CERTIFICATE_SIGNED: FileText,
  ROUTE_CONFIRMED: ArrowRightLeft,
  COMMUNICATION: MessageSquare,
};

/** What happened, newest first. Names the transfer when the events come from several. */
export function EventList({ events }: { events: (TimelineEvent | ActivityEvent)[] }) {
  if (events.length === 0) {
    return (
      <div className="p-8 text-center">
        <Clock className="w-8 h-8 text-muted-foreground/20 mx-auto mb-2" />
        <p className="text-sm text-muted-foreground">No events yet</p>
      </div>
    );
  }
  return (
    <ol className="p-4">
      {events.map((event, index) => {
        const Icon = EVENT_ICONS[event.eventType] ?? Clock;
        return (
          <li key={event.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                <Icon className="w-4 h-4 text-muted-foreground" />
              </div>
              {index < events.length - 1 && <div className="w-px flex-1 bg-border min-h-[16px]" />}
            </div>
            <div className="pb-4 min-w-0">
              <p className="text-sm font-medium text-foreground">
                <span className="inline-block first-letter:uppercase">{statusWords(event.eventType)}</span>
                {"transfer" in event && (
                  <Link href={`/transfers/${event.transfer.id}`} className="ml-2 font-normal text-primary hover:underline whitespace-nowrap">
                    {event.transfer.transferNumber}
                  </Link>
                )}
              </p>
              {event.notes && <p className="text-xs text-muted-foreground mt-0.5">{event.notes}</p>}
              <p className="text-xs text-muted-foreground mt-1">
                {formatDateTime(event.timestamp)}
                {event.user && ` · ${event.user.name}`}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
