"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { useDemoMode } from "@/lib/demoMode";

/** Says that the data is made up, and offers a fresh start. */
export function DemoBanner() {
  const isDemo = useDemoMode();
  const router = useRouter();
  const queryClient = useQueryClient();
  if (!isDemo) return null;

  async function reset() {
    const { resetData } = await import("@/lib/demo/store");
    resetData();
    router.push("/dashboard");
    await queryClient.invalidateQueries();
  }

  return (
    <div className="flex items-center justify-between gap-3 bg-blue-50 border-b border-blue-100 px-4 sm:px-6 py-2 text-xs text-blue-900 print:hidden">
      <p>
        <span className="font-semibold">Demo with made-up data.</span> Everything you change stays in your browser.
      </p>
      <button
        onClick={reset}
        className="flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 font-medium hover:bg-blue-100 transition-colors"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Reset demo
      </button>
    </div>
  );
}
