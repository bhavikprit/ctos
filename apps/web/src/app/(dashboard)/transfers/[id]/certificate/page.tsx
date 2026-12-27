"use client";

import { useParams } from "next/navigation";
import { FileText, Printer } from "lucide-react";
import { FormError, LoadState, SubPageHeader } from "@/components/common";
import { SignaturePanel } from "@/components/transfers/SignaturePanel";
import { Button } from "@/components/ui";
import { useHasRole, useSave, useTransfer } from "@/hooks";
import { api } from "@/lib/api";
import { TRANSFER_TYPES, endLabel, formatDateTime, measured } from "@/lib/transferDisplay";
import {
  CAN_SUPERVISE,
  EXPANSION_PER_C,
  certificateFigures,
  factsFrom,
  formatNumber,
  involvesShip,
  reconcile,
} from "@/lib/transferRules";
import type { Certificate, TransferDetail } from "@/lib/types";

export default function CertificatePage() {
  const { id } = useParams<{ id: string }>();
  const query = useTransfer(id);
  if (!query.data) return <LoadState what="Transfer" query={query} />;
  const transfer = query.data;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <SubPageHeader
        title="Quantity Certificate"
        description={transfer.transferNumber}
        backHref={`/transfers/${id}`}
        backLabel="Back to transfer"
        actions={
          transfer.certificate && (
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="w-4 h-4 mr-2" />
              Print or Save as PDF
            </Button>
          )
        }
      />
      {transfer.certificate ? (
        <CertificateView certificate={transfer.certificate} transfer={transfer} />
      ) : (
        <NoCertificate transfer={transfer} />
      )}
    </div>
  );
}

function NoCertificate({ transfer }: { transfer: TransferDetail }) {
  const canGenerate = useHasRole(CAN_SUPERVISE);
  const generate = useSave(() => api.generateCertificate(transfer.id));
  const { problem } = certificateFigures(factsFrom(transfer), transfer.parcel?.product);

  return (
    <div className="bg-white rounded-xl border border-border p-8 sm:p-12 text-center space-y-4">
      <FileText className="w-16 h-16 text-muted-foreground/20 mx-auto" />
      <h2 className="text-lg font-semibold text-foreground">No Certificate Yet</h2>
      <p className="text-sm text-muted-foreground max-w-md mx-auto">
        {problem ?? "The certificate is filled in from the closing readings and corrected to 15°C."}
      </p>
      {canGenerate && (
        <Button size="lg" onClick={() => generate.mutate(undefined)} disabled={Boolean(problem) || generate.isPending}>
          <FileText className="w-4 h-4 mr-2" />
          Generate Certificate
        </Button>
      )}
      <FormError error={generate.error} />
    </div>
  );
}

function CertificateView({ certificate, transfer }: { certificate: Certificate; transfer: TransferDetail }) {
  const { facts, shoreLabel, shipLabel } = measured(transfer);
  const { comparisons } = reconcile(facts);
  const product = transfer.parcel?.product;
  const expansion = product && EXPANSION_PER_C[product.code];

  const info: [string, React.ReactNode][] = [
    ["Product", product?.name ?? "—"],
    ["Type", TRANSFER_TYPES[transfer.type]],
    ["From", endLabel(transfer, "source")],
    ["To", endLabel(transfer, "dest")],
    ["Started", formatDateTime(transfer.startTime)],
    ["Finished", formatDateTime(transfer.endTime)],
  ];
  const quantities: [string, string][] = [
    [`${shoreLabel}, as measured`, `${formatNumber(certificate.grossVolumeM3)} m³`],
    ["Temperature of the product", `${formatNumber(certificate.temperatureC)}°C`],
    ["Density", `${formatNumber(certificate.density)} kg/m³`],
    ["Volume at 15°C", `${formatNumber(certificate.netVolume15C)} m³`],
  ];

  return (
    <article className="bg-white rounded-xl border border-border overflow-hidden print:border-0">
      <header className="bg-slate-800 text-white p-6 flex items-center justify-between gap-4 print:bg-white print:text-black print:border-b print:border-black print:px-0">
        <div>
          <h2 className="text-lg font-bold">QUANTITY CERTIFICATE</h2>
          <p className="text-sm text-slate-300 print:text-black mt-1">Chemical Terminal Product Transfer</p>
        </div>
        <p className="font-mono font-bold text-right">{transfer.transferNumber}</p>
      </header>

      <section className="p-6 border-b border-border print:px-0">
        <dl className="grid grid-cols-2 sm:grid-cols-3 print:grid-cols-3 gap-4">
          {info.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-sm font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="p-6 border-b border-border print:px-0">
        <h3 className="text-sm font-semibold text-foreground mb-3">Quantity</h3>
        <dl className="divide-y divide-border text-sm">
          {quantities.map(([label, value], index) => (
            <div key={label} className="py-2.5 flex justify-between gap-4">
              <dt className={index === quantities.length - 1 ? "font-semibold" : "text-muted-foreground"}>{label}</dt>
              <dd className={index === quantities.length - 1 ? "font-mono font-bold" : "font-mono"}>{value}</dd>
            </div>
          ))}
        </dl>
        {expansion !== undefined && (
          <p className="mt-3 text-xs text-muted-foreground">
            Corrected with an approximate expansion of {formatNumber(expansion * 100, 3)}% per °C. Custody transfer needs
            the certified tables for the product.
          </p>
        )}
      </section>

      <section className="p-6 border-b border-border print:px-0">
        <h3 className="text-sm font-semibold text-foreground mb-3">Compared with the other figures</h3>
        <dl className="divide-y divide-border text-sm">
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-muted-foreground">{involvesShip(transfer.type) ? "Bill of lading" : "Planned"}</dt>
            <dd className="font-mono">{formatNumber(transfer.plannedVolume)} m³</dd>
          </div>
          {facts.shipVolumeM3 !== null && (
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-muted-foreground">{shipLabel}</dt>
              <dd className="font-mono">{formatNumber(facts.shipVolumeM3)} m³</dd>
            </div>
          )}
          {comparisons.map(({ label, differencePct, withinTolerance }) => (
            <div key={label} className="py-2.5 flex justify-between gap-4">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-mono">
                {differencePct}% <span className="font-sans">{withinTolerance ? "within tolerance" : "outside tolerance"}</span>
              </dd>
            </div>
          ))}
        </dl>
        {transfer.variance?.explanation && (
          <p className="mt-3 text-sm text-foreground">Explanation: {transfer.variance.explanation}</p>
        )}
      </section>

      <section className="p-6 print:px-0">
        <h3 className="text-sm font-semibold text-foreground mb-3">Signatures</h3>
        <SignaturePanel
          terminal={{ name: certificate.terminalSignatory }}
          vessel={{ name: certificate.vesselSignatory }}
          blocker={null}
          sign={(party, name) => api.signCertificate(certificate.id, party, name)}
        />
        {certificate.signedAt && (
          <p className="mt-3 text-sm text-muted-foreground">Signed by both sides on {formatDateTime(certificate.signedAt)}.</p>
        )}
      </section>
    </article>
  );
}
