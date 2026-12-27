import { useState } from "react";
import { Plus } from "lucide-react";
import { DataTable } from "@/components/common";
import { Button } from "@/components/ui";
import { useHasRole } from "@/hooks";
import { CAN_MANAGE } from "@/lib/transferRules";
import { RecordForm, type FormField } from "./RecordForm";

interface AssetSectionProps<T> {
  /** One of these things, as in "Tank". */
  name: string;
  records: T[];
  columns: { key: string; header: string; cell: (row: T) => React.ReactNode; className?: string }[];
  /** What to fill in besides the code and the name. */
  fields: FormField[];
  add: (values: Record<string, unknown>) => Promise<unknown>;
}

/** Everything of one kind at a terminal, with a form to add another. */
export function AssetSection<T extends { id: string; code: string; name: string }>({
  name,
  records,
  columns,
  fields,
  add,
}: AssetSectionProps<T>) {
  const canManage = useHasRole(CAN_MANAGE);
  const [isAdding, setIsAdding] = useState(false);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-foreground">
          {name}s ({records.length})
        </h2>
        {canManage && !isAdding && (
          <Button size="sm" onClick={() => setIsAdding(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Add {name}
          </Button>
        )}
      </div>
      {isAdding && (
        <RecordForm
          fields={[{ name: "code", label: "Code" }, { name: "name", label: "Name" }, ...fields]}
          submitLabel={`Add ${name}`}
          save={add}
          onDone={() => setIsAdding(false)}
        />
      )}
      <DataTable
        data={records}
        emptyMessage={`No ${name.toLowerCase()}s yet`}
        columns={[
          {
            key: "code",
            header: name,
            cell: (row) => (
              <>
                <p className="font-semibold text-foreground">{row.code}</p>
                <p className="text-xs text-muted-foreground">{row.name}</p>
              </>
            ),
          },
          ...columns,
        ]}
      />
    </section>
  );
}
