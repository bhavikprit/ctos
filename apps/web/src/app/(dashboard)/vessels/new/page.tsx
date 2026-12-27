"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ship } from "lucide-react";
import { FormError, SubPageHeader } from "@/components/common";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { useBerths, useHasRole, useSave } from "@/hooks";
import { api } from "@/lib/api";
import { CAN_PLAN } from "@/lib/transferRules";

export default function NewVesselCallPage() {
  const router = useRouter();
  const canPlan = useHasRole(CAN_PLAN);
  const berths = useBerths();
  const [form, setForm] = useState({ vesselName: "", imoNumber: "", eta: "", agent: "", berthId: "", notes: "" });
  const set = (event: { target: { name: string; value: string } }) =>
    setForm({ ...form, [event.target.name]: event.target.value });

  const create = useSave(
    () => {
      // Fields left empty are not sent.
      const filledIn = Object.fromEntries(Object.entries(form).filter(([, value]) => value.trim() !== ""));
      return api.createVesselCall({ ...filledIn, eta: new Date(form.eta).toISOString() });
    },
    (call) => router.push(`/vessels/${call.id}`)
  );

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <SubPageHeader
        title="New Vessel Call"
        description="Register a new vessel arrival"
        backHref="/vessels"
        backLabel="Back to vessel calls"
      />
      {!canPlan ? (
        <p className="bg-white rounded-xl border border-border p-6 text-sm text-muted-foreground">
          Vessel calls are planned by an admin, a terminal manager or a planner.
        </p>
      ) : (
        <form
          className="bg-white rounded-xl border border-border p-4 sm:p-6 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate(undefined);
          }}
        >
          <Field label="Vessel name">
            <Input name="vesselName" value={form.vesselName} onChange={set} placeholder="For example MT Northern Star" required />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Expected arrival">
              <Input type="datetime-local" name="eta" value={form.eta} onChange={set} required />
            </Field>
            <Field label="Berth (optional)">
              <Select name="berthId" value={form.berthId} onChange={set}>
                <option value="">Decide later</option>
                {berths.data?.map((berth) => (
                  <option key={berth.id} value={berth.id}>
                    {berth.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="IMO number (optional)">
              <Input name="imoNumber" value={form.imoNumber} onChange={set} placeholder="7 digits" />
            </Field>
            <Field label="Agent (optional)">
              <Input name="agent" value={form.agent} onChange={set} placeholder="The ship's agent" />
            </Field>
          </div>
          <Field label="Notes (optional)">
            <Textarea name="notes" value={form.notes} onChange={set} rows={3} />
          </Field>
          <FormError error={create.error} />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => router.push("/vessels")}>
              Cancel
            </Button>
            <Button disabled={create.isPending}>
              <Ship className="w-4 h-4 mr-2" />
              {create.isPending ? "Creating..." : "Create Vessel Call"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
