import { useState } from "react";
import { FormError } from "@/components/common";
import { Button, Field, Input, Select } from "@/components/ui";
import { useProducts, useSave } from "@/hooks";
import { api } from "@/lib/api";

export function AddParcelForm({ vesselCallId, onDone }: { vesselCallId: string; onDone: () => void }) {
  const products = useProducts();
  const [form, setForm] = useState({ productId: "", nominatedVolume: "", owner: "", qualitySpec: "" });
  const set = (event: { target: { name: string; value: string } }) =>
    setForm({ ...form, [event.target.name]: event.target.value });
  const add = useSave(
    () => api.createParcel(vesselCallId, { ...form, nominatedVolume: Number(form.nominatedVolume) }),
    onDone
  );

  return (
    <form
      className="p-4 sm:p-5 border-b border-border bg-muted/20 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        add.mutate(undefined);
      }}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Field label="Product">
          <Select name="productId" value={form.productId} onChange={set} required>
            <option value="" disabled>
              Choose a product
            </option>
            {products.data?.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Volume (m³)">
          <Input
            type="number"
            step="any"
            min="0"
            name="nominatedVolume"
            value={form.nominatedVolume}
            onChange={set}
            required
          />
        </Field>
        <Field label="Owner (optional)">
          <Input name="owner" value={form.owner} onChange={set} />
        </Field>
        <Field label="Quality spec (optional)">
          <Input name="qualitySpec" value={form.qualitySpec} onChange={set} />
        </Field>
      </div>
      <FormError error={add.error ?? products.error} />
      <div className="flex gap-3">
        <Button disabled={add.isPending}>Add Parcel</Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
