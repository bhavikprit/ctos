"use client";

import { useState } from "react";
import { CheckCircle2, FileSignature } from "lucide-react";
import { FormError } from "@/components/common";
import { Button, Input } from "@/components/ui";
import { useHasRole, useSave } from "@/hooks";
import { formatDateTime } from "@/lib/transferDisplay";
import { CAN_SUPERVISE, type SigningParty } from "@/lib/transferRules";
import { useAuthStore } from "@/stores";

interface Signature {
  name: string | null;
  signedAt?: string | null;
}

interface SignaturePanelProps {
  terminal: Signature;
  vessel: Signature;
  /** Why nobody can sign yet, or null when they can. */
  blocker: string | null;
  sign: (party: SigningParty, name?: string) => Promise<unknown>;
}

/** Both sides sign the same record: the terminal as whoever is logged in, the ship's officer by name. */
export function SignaturePanel({ terminal, vessel, blocker, sign }: SignaturePanelProps) {
  const user = useAuthStore((state) => state.user);
  const canSign = useHasRole(CAN_SUPERVISE) && !blocker;
  const [officer, setOfficer] = useState("");
  const save = useSave(({ party, name }: { party: SigningParty; name?: string }) => sign(party, name));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4">
        <SignatureBox title="Terminal representative" signature={terminal}>
          {canSign && (
            <Button
              size="sm"
              variant="success"
              disabled={save.isPending}
              onClick={() => save.mutate({ party: "terminal" })}
              className="h-9 print:hidden"
            >
              <FileSignature className="w-4 h-4 mr-2" />
              Sign as {user?.name}
            </Button>
          )}
        </SignatureBox>
        <SignatureBox title="Ship's officer" signature={vessel}>
          {canSign && (
            <form
              className="flex gap-2 print:hidden"
              onSubmit={(event) => {
                event.preventDefault();
                save.mutate({ party: "vessel", name: officer });
              }}
            >
              <Input
                value={officer}
                onChange={(event) => setOfficer(event.target.value)}
                placeholder="Officer's name"
                aria-label="Name of the ship's officer"
                className="h-9 min-w-0"
                required
              />
              <Button size="sm" variant="success" disabled={save.isPending} className="h-9">
                Sign
              </Button>
            </form>
          )}
        </SignatureBox>
      </div>
      {blocker && !(terminal.name && vessel.name) && <p className="text-sm text-muted-foreground">{blocker}</p>}
      <FormError error={save.error} />
    </div>
  );
}

function SignatureBox({
  title,
  signature,
  children,
}: {
  title: string;
  signature: Signature;
  children: React.ReactNode;
}) {
  return (
    <div className="p-4 border border-border rounded-lg">
      <p className="text-xs text-muted-foreground mb-2">{title}</p>
      {signature.name ? (
        <div className="flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0 text-emerald-600" />
          <div>
            <p className="font-medium text-sm">{signature.name}</p>
            {signature.signedAt && (
              <p className="text-xs text-muted-foreground">{formatDateTime(signature.signedAt)}</p>
            )}
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground italic mb-2">Awaiting signature</p>
          {children}
        </>
      )}
    </div>
  );
}
