import { create } from "zustand";
import { browserStorage } from "@/lib/browserStorage";
import type { User } from "@/lib/types";

interface AuthStore {
  user: User | null;
  /** False until the saved session has been looked up, which only the browser can do. */
  isRestored: boolean;
  restore: () => void;
  login: (user: User, token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  isRestored: false,
  restore: () => {
    let user: User | null = null;
    try {
      if (browserStorage.get("ctos_token")) user = JSON.parse(browserStorage.get("ctos_user") ?? "null");
    } catch {
      // Unreadable, so sign in again.
    }
    set({ user, isRestored: true });
  },
  login: (user, token) => {
    browserStorage.set("ctos_token", token);
    browserStorage.set("ctos_user", JSON.stringify(user));
    set({ user, isRestored: true });
  },
  logout: () => {
    browserStorage.remove("ctos_token");
    browserStorage.remove("ctos_user");
    set({ user: null });
  },
}));

interface SidebarStore {
  isCollapsed: boolean;
  toggle: () => void;
  setCollapsed: (collapsed: boolean) => void;
}

export const useSidebarStore = create<SidebarStore>((set) => ({
  isCollapsed: false,
  toggle: () => set((state) => ({ isCollapsed: !state.isCollapsed })),
  setCollapsed: (collapsed) => set({ isCollapsed: collapsed }),
}));
