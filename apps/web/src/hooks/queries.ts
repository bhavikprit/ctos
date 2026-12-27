"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Role } from "@/lib/transferRules";
import { useAuthStore } from "@/stores";

export function useVesselCalls() {
  return useQuery({ queryKey: ["vessel-calls"], queryFn: () => api.getVesselCalls({ limit: "100" }) });
}

export function useVesselCall(id: string) {
  return useQuery({ queryKey: ["vessel-calls", id], queryFn: () => api.getVesselCall(id) });
}

export function useTransfers() {
  return useQuery({ queryKey: ["transfers"], queryFn: () => api.getTransfers({ limit: "100" }) });
}

export function useTransfer(id: string) {
  return useQuery({ queryKey: ["transfers", id], queryFn: () => api.getTransfer(id) });
}

export function useTanks() {
  return useQuery({ queryKey: ["tanks"], queryFn: () => api.getTanks() });
}

export function useTank(id: string) {
  return useQuery({ queryKey: ["tanks", id], queryFn: () => api.getTank(id) });
}

export function useProducts() {
  return useQuery({ queryKey: ["products"], queryFn: () => api.getProducts() });
}

export function useBerths() {
  return useQuery({ queryKey: ["berths"], queryFn: () => api.getBerths() });
}

export function useTerminals() {
  return useQuery({ queryKey: ["terminals"], queryFn: () => api.getTerminals() });
}

export function useTerminal(id: string) {
  return useQuery({ queryKey: ["terminals", id], queryFn: () => api.getTerminal(id) });
}

export function useUsers() {
  return useQuery({ queryKey: ["users"], queryFn: () => api.getUsers() });
}

export function useActivity(limit: number) {
  return useQuery({ queryKey: ["activity", limit], queryFn: () => api.getActivityLog({ limit: String(limit) }) });
}

/**
 * Saves a change and refreshes everything on screen. One change to a transfer
 * can also change its tank, its parcel and its ship.
 */
export function useSave<Input, Result>(
  save: (input: Input) => Promise<Result>,
  onSaved?: (result: Result) => void
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries();
      onSaved?.(result);
    },
  });
}

/** Whether the signed-in person has one of these roles. */
export function useHasRole(roles: Role[]): boolean {
  const role = useAuthStore((state) => state.user?.role);
  return role !== undefined && roles.includes(role);
}
