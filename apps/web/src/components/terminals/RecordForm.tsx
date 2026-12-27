import { FormError } from "@/components/common";
import { Button, Field, Input, Select } from "@/components/ui";
import { useSave } from "@/hooks";

export interface FormField {
  name: string;
  label: string;
  /** The value is sent as a number. */
  isNumber?: boolean;
  isOptional?: boolean;
  options?: string[];
}

interface RecordFormProps {
  fields: FormField[];
  /** What the form starts with, when changing something that exists. */
  values?: Record<string, unknown>;
  submitLabel: string;
  save: (values: Record<string, unknown>) => Promise<unknown>;
  onDone: () => void;
}

/** A small form for a terminal or a piece of its equipment. */
export function RecordForm({ fields, values = {}, submitLabel, save, onDone }: RecordFormProps) {
  const saving = useSave(save, onDone);
  return (
    <form
      className="bg-white rounded-xl border border-border p-4 sm:p-5 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        saving.mutate(
          Object.fromEntries(
            fields.map(({ name, isNumber }) => [name, isNumber ? Number(form.get(name)) : form.get(name)])
          )
        );
      }}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {fields.map(({ name, label, isNumber, isOptional, options }) => {
          const defaultValue = String(values[name] ?? "");
          return (
            <Field key={name} label={isOptional ? `${label} (optional)` : label}>
              {options ? (
                <Select name={name} defaultValue={defaultValue || options[0]}>
                  {options.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </Select>
              ) : (
                <Input
                  name={name}
                  defaultValue={defaultValue}
                  required={!isOptional}
                  {...(isNumber && { type: "number", step: "any", min: "0" })}
                />
              )}
            </Field>
          );
        })}
      </div>
      <FormError error={saving.error} />
      <div className="flex gap-3">
        <Button disabled={saving.isPending}>{submitLabel}</Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export const TERMINAL_FIELDS: FormField[] = [
  { name: "name", label: "Terminal name" },
  { name: "code", label: "Terminal code" },
  { name: "location", label: "Location", isOptional: true },
  { name: "description", label: "Description", isOptional: true },
];
