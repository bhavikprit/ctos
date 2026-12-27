"use client";

import { DataTable, LoadState } from "@/components/common";
import { Badge } from "@/components/ui";
import { useProducts } from "@/hooks";
import { withUnit } from "@/lib/transferDisplay";
import type { ProductSummary } from "@/lib/types";

const COLUMNS = [
  {
    key: "product",
    header: "Product",
    cell: (row: ProductSummary) => (
      <div className="flex items-center gap-3">
        <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: row.color }} />
        <div>
          <p className="font-semibold text-foreground">{row.name}</p>
          <p className="text-xs text-muted-foreground font-mono">{row.code}</p>
        </div>
      </div>
    ),
  },
  {
    key: "hazard",
    header: "Hazard",
    cell: (row: ProductSummary) =>
      row.hazardClass ? (
        <Badge variant="destructive" className="whitespace-nowrap">
          Class {row.hazardClass}
        </Badge>
      ) : (
        "—"
      ),
  },
  {
    key: "flash",
    header: "Flash point",
    cell: (row: ProductSummary) => withUnit(row.flashPoint, "°C"),
  },
  {
    key: "density",
    header: "Density",
    cell: (row: ProductSummary) => withUnit(row.density, " kg/m³"),
    className: "hidden md:table-cell",
  },
  {
    key: "temperature",
    header: "Handling range",
    cell: (row: ProductSummary) => `${row.minTemp ?? "—"} to ${withUnit(row.maxTemp, "°C")}`,
    className: "hidden md:table-cell",
  },
  {
    key: "tanks",
    header: "Approved tanks",
    cell: (row: ProductSummary) => row._count.tankProducts,
    className: "hidden sm:table-cell",
  },
];

export default function ProductsPage() {
  const query = useProducts();
  if (!query.data) return <LoadState what="Products" query={query} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Products</h1>
        <p className="text-sm text-muted-foreground mt-0.5">{query.data.length} products handled at this terminal</p>
      </div>
      <DataTable
        data={query.data}
        columns={COLUMNS}
        searchPlaceholder="Search products by name or code..."
        searchKey={(row) => `${row.name} ${row.code}`}
      />
    </div>
  );
}
