import { ApiError } from "@/lib/apiError";
import { browserStorage } from "@/lib/browserStorage";
import { API_BASE_URL, fallBackToSampleData, isDemoMode } from "@/lib/demoMode";
import type { SigningParty } from "@/lib/transferRules";
import type {
  ActivityEvent,
  BerthSummary,
  Certificate,
  Checklist,
  Page,
  ParcelWithProduct,
  ProductSummary,
  TankDetail,
  TankRecommendation,
  TankSummary,
  TimelineEvent,
  Transfer,
  TransferDetail,
  TransferSummary,
  User,
  VesselCallDetail,
  VesselCallSummary,
} from "@/lib/types";
import { useAuthStore } from "@/stores";

type RequestOptions = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
};

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const { method = "GET", body, headers = {} } = options;
    const token = browserStorage.get("ctos_token");

    if (isDemoMode()) {
      const { answerDemoRequest } = await import("@/lib/demo/server");
      try {
        return (await answerDemoRequest(method, endpoint, body, token)) as T;
      } catch (error) {
        throw this.checkSession(error);
      }
    }

    const config: RequestInit = {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    };

    if (body) {
      config.body = JSON.stringify(body);
    }

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${endpoint}`, config);
    } catch {
      throw new ApiError(0, "The CTOS server did not answer. Check your connection and try again.");
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      const message = error.message || error.error || `The server answered with an error (${response.status}).`;
      throw this.checkSession(new ApiError(response.status, message));
    }

    if (response.status === 204) return {} as T;
    return response.json();
  }

  /** A session the server no longer accepts ends here, which leads back to the sign-in page. */
  private checkSession(error: unknown): unknown {
    if (error instanceof ApiError && error.status === 401) useAuthStore.getState().logout();
    return error;
  }

  // Auth
  async login(userId: string) {
    return this.request<{ token: string; user: User }>("/auth/login", {
      method: "POST",
      body: { userId },
    });
  }

  async getMe() {
    return this.request<{ user: any }>("/auth/me");
  }

  async getUsers(): Promise<User[]> {
    try {
      return await this.request<User[]>("/auth/users");
    } catch (error) {
      // Nobody is signed in yet, so this is the one safe moment to switch to sample data.
      if (error instanceof ApiError && error.status === 0 && fallBackToSampleData()) {
        return this.request<User[]>("/auth/users");
      }
      throw error;
    }
  }

  // Vessel Calls
  async getVesselCalls(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : "";
    return this.request<Page<VesselCallSummary>>(`/vessel-calls${query}`);
  }

  async getVesselCall(id: string) {
    return this.request<VesselCallDetail>(`/vessel-calls/${id}`);
  }

  async createVesselCall(data: any) {
    return this.request<VesselCallSummary>("/vessel-calls", { method: "POST", body: data });
  }

  async updateVesselCall(id: string, data: any) {
    return this.request<any>(`/vessel-calls/${id}`, { method: "PUT", body: data });
  }

  // Parcels
  async getParcels(vesselCallId: string) {
    return this.request<any[]>(`/vessel-calls/${vesselCallId}/parcels`);
  }

  async getVesselCallParcels(vesselCallId: string) {
    return this.getParcels(vesselCallId);
  }

  async createParcel(vesselCallId: string, data: any) {
    return this.request<ParcelWithProduct>(`/vessel-calls/${vesselCallId}/parcels`, { method: "POST", body: data });
  }

  async updateParcel(id: string, data: any) {
    return this.request<any>(`/parcels/${id}`, { method: "PUT", body: data });
  }

  // Tanks
  async getTanks(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : "";
    return this.request<TankSummary[]>(`/tanks${query}`);
  }

  async getTank(id: string) {
    return this.request<TankDetail>(`/tanks/${id}`);
  }

  async recommendTanks(data: { productId: string; volume: number }) {
    return this.request<TankRecommendation[]>("/tanks/recommend", { method: "POST", body: data });
  }

  async allocateTank(parcelId: string, tankId: string) {
    return this.request<ParcelWithProduct>(`/parcels/${parcelId}/allocate-tank`, {
      method: "POST",
      body: { tankId },
    });
  }

  // Transfers
  async getTransfers(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : "";
    return this.request<Page<TransferSummary>>(`/transfers${query}`);
  }

  async getTransfer(id: string) {
    return this.request<TransferDetail>(`/transfers/${id}`);
  }

  async createTransfer(
    data: Pick<
      Transfer,
      "parcelId" | "type" | "sourceType" | "sourceId" | "destType" | "destId" | "plannedVolume"
    >
  ) {
    return this.request<Transfer>("/transfers", { method: "POST", body: data });
  }

  async updateTransferStatus(id: string, status: string, reason?: string) {
    return this.request<Transfer>(`/transfers/${id}/status`, {
      method: "PUT",
      body: { status, reason },
    });
  }

  async emergencyStop(id: string, reason: string) {
    return this.request<Transfer>(`/transfers/${id}/emergency-stop`, {
      method: "POST",
      body: { reason },
    });
  }

  // Flow Rate
  async recordFlowRate(transferId: string, flowRateOrData: number | { flowRate: number; segmentId?: string }) {
    const body = typeof flowRateOrData === "number" ? { flowRate: flowRateOrData } : flowRateOrData;
    return this.request<any>(`/transfers/${transferId}/flow-rate`, {
      method: "POST",
      body,
    });
  }

  // Ullage
  async recordUllage(
    transferId: string,
    data: { tankId: string; readingType: string; value: number; temperature: number | null }
  ) {
    return this.request<any>(`/transfers/${transferId}/ullage`, {
      method: "POST",
      body: data,
    });
  }

  async getUllageReadings(transferId: string) {
    return this.request<any[]>(`/transfers/${transferId}/ullage`);
  }

  // Ship Figures
  async recordShipFigure(transferId: string, data: { volume: number }) {
    return this.request<any>(`/transfers/${transferId}/ship-figures`, {
      method: "POST",
      body: data,
    });
  }

  async getVariance(transferId: string) {
    return this.request<any>(`/transfers/${transferId}/variance`);
  }

  // ISGOTT
  async getIsgottChecklist(transferId: string) {
    return this.request<Checklist>(`/transfers/${transferId}/isgott`);
  }

  async createIsgottChecklist(transferId: string) {
    return this.request<Checklist>(`/transfers/${transferId}/isgott`, { method: "POST" });
  }

  async updateIsgottItem(
    checklistId: string,
    itemId: string,
    data: { status: Checklist["items"][number]["status"]; comment?: string | null }
  ) {
    return this.request<Checklist["items"][number]>(`/isgott/${checklistId}/items/${itemId}`, {
      method: "PUT",
      body: data,
    });
  }

  /** The terminal signs as the person logged in. For the vessel, pass its officer's name. */
  async signIsgottChecklist(checklistId: string, party: SigningParty, name?: string) {
    return this.request<Checklist>(`/isgott/${checklistId}/sign`, { method: "POST", body: { party, name } });
  }

  // Events
  async getTransferEvents(transferId: string) {
    return this.request<TimelineEvent[]>(`/transfers/${transferId}/events`);
  }

  // Communications
  async addCommunication(transferId: string, data: any) {
    return this.request<any>(`/transfers/${transferId}/communications`, {
      method: "POST",
      body: typeof data === "string" ? { message: data } : data,
    });
  }

  async getCommunications(transferId: string) {
    return this.request<any[]>(`/transfers/${transferId}/communications`);
  }

  // Certificate
  async generateCertificate(transferId: string) {
    return this.request<Certificate>(`/transfers/${transferId}/certificate`, { method: "POST" });
  }

  /** The terminal signs as the person logged in. For the vessel, pass its officer's name. */
  async signCertificate(certificateId: string, party: SigningParty, name?: string) {
    return this.request<Certificate>(`/certificates/${certificateId}/sign`, {
      method: "POST",
      body: { party, name },
    });
  }

  // Transfer Closure
  async completeTransfer(id: string, data: any) {
    return this.request<any>(`/transfers/${id}/complete`, { method: "POST", body: data });
  }

  async closeTransfer(id: string) {
    return this.request<Transfer>(`/transfers/${id}/close`, { method: "POST" });
  }

  async explainVariance(id: string, data: { category: string; explanation: string }) {
    return this.request<any>(`/transfers/${id}/variance-explain`, {
      method: "POST",
      body: data,
    });
  }

  // Products
  async getProducts() {
    return this.request<ProductSummary[]>("/products");
  }

  async getProduct(id: string) {
    return this.request<any>(`/products/${id}`);
  }

  async createProduct(data: any) {
    return this.request<any>("/products", { method: "POST", body: data });
  }

  async updateProduct(id: string, data: any) {
    return this.request<any>(`/products/${id}`, { method: "PATCH", body: data });
  }

  async deleteProduct(id: string) {
    return this.request<void>(`/products/${id}`, { method: "DELETE" });
  }

  // Berths
  async getBerths() {
    return this.request<BerthSummary[]>("/berths");
  }

  async getBerth(id: string) {
    return this.request<any>(`/berths/${id}`);
  }

  // Activity
  async getActivityLog(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : "";
    return this.request<ActivityEvent[]>(`/activity${query}`);
  }

  // Dashboard
  async getDashboardStats() {
    return this.request<any>("/dashboard/stats");
  }

  // Notifications
  async getNotifications() {
    return this.request<any[]>("/notifications");
  }

  async markNotificationRead(id: string) {
    return this.request<void>(`/notifications/${id}/read`, { method: "POST" });
  }

  async markAllNotificationsRead() {
    return this.request<void>("/notifications/read-all", { method: "POST" });
  }

  // Settings
  async getSettings() {
    return this.request<any>("/settings");
  }

  async updateSettings(data: any) {
    return this.request<any>("/settings", { method: "PATCH", body: data });
  }

  // Terminals
  async getTerminals() {
    return this.request<any[]>("/terminals");
  }

  async getTerminal(id: string) {
    return this.request<any>(`/terminals/${id}`);
  }

  async createTerminal(data: any) {
    return this.request<any>("/terminals", { method: "POST", body: data });
  }

  async updateTerminal(id: string, data: any) {
    return this.request<any>(`/terminals/${id}`, { method: "PATCH", body: data });
  }

  async deleteTerminal(id: string) {
    return this.request<void>(`/terminals/${id}`, { method: "DELETE" });
  }

  // Terminal infrastructure
  async addTankToTerminal(terminalId: string, data: any) {
    return this.request<any>(`/terminals/${terminalId}/tanks`, { method: "POST", body: data });
  }

  async addPipelineToTerminal(terminalId: string, data: any) {
    return this.request<any>(`/terminals/${terminalId}/pipelines`, { method: "POST", body: data });
  }

  async addBerthToTerminal(terminalId: string, data: any) {
    return this.request<any>(`/terminals/${terminalId}/berths`, { method: "POST", body: data });
  }

  async addPumpToTerminal(terminalId: string, data: any) {
    return this.request<any>(`/terminals/${terminalId}/pumps`, { method: "POST", body: data });
  }

  async addValveToTerminal(terminalId: string, data: any) {
    return this.request<any>(`/terminals/${terminalId}/valves`, { method: "POST", body: data });
  }
}

export const api = new ApiClient(API_BASE_URL);
