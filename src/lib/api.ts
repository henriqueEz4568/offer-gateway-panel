import axios from "axios";
import { getToken, logout } from "./auth";
import { isMock, mockAdapter } from "@/mock";
import { getApiUrl } from "./env";
import type {
  ChannelType,
  CreateCredentialPayload,
  CreateOfferGroupPayload,
  CreateTenantPayload,
  Credential,
  EvolutionGroup,
  ImportGroupsResponse,
  Instance,
  Offer,
  OfferGroup,
  ProviderType,
  ResetGroupsResponse,
  SendOfferPayload,
  SendOfferResponse,
  Tenant,
  TenantStatus,
  UpdateCredentialPayload,
  UpdateOfferGroupPayload,
  UpdateTenantPayload,
  User,
} from "./types";

function buildBaseUrl() {
  // Em modo release nada vai para a API, então a URL não é obrigatória.
  if (isMock()) {
    return "";
  }

  const baseUrl = getApiUrl();

  if (
    typeof window !== "undefined" &&
    window.location.protocol === "https:" &&
    baseUrl.startsWith("http://")
  ) {
    return "/api/proxy";
  }

  return baseUrl;
}

function createInstance() {
  return axios.create({
    adapter: isMock() ? mockAdapter : undefined,
    baseURL: buildBaseUrl(),
    headers: {
      "Content-Type": "application/json",
    },
  });
}

export const api = createInstance();
const publicApi = createInstance();

api.interceptors.request.use((config) => {
  const token = getToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      logout();
    }

    return Promise.reject(error);
  },
);

export const authApi = {
  async login(payload: { email: string; password: string }) {
    const { data } = await publicApi.post<{ access_token: string }>(
      "/auth/login",
      payload,
    );
    return data;
  },
  async me() {
    const { data } = await api.get<User>("/users/me");
    return data;
  },
};

export const offersApi = {
  async list(params: {
    provider_id?: string;
    id?: string;
    search?: string;
    limit?: number;
    page?: number;
  }) {
    const { data } = await api.get<Offer[]>("/offers", { params });
    return data;
  },
  async send(payload: SendOfferPayload) {
    const { data } = await api.post<SendOfferResponse>("/offers/send-offer", payload);
    return data;
  },
};

export const instancesApi = {
  async list(params: {
    source?: "database" | "evolution";
    id?: string;
    external_id?: string;
    name?: string;
  }) {
    const { data } = await api.get<Instance[]>("/instances", { params });
    return data;
  },
  async create(payload: { name: string; type?: string; number?: number }) {
    const { data } = await api.post<Instance>("/instances", payload);
    return data;
  },
  async importAll() {
    const { data } = await api.post<Instance[]>("/instances/import");
    return data;
  },
  async connect(id: number) {
    const { data } = await api.post<Instance>(`/instances/${id}/connection`);
    return data;
  },
  async delete(id: number) {
    await api.delete(`/instances/${id}`);
  },
};

type Pagination = { page?: number; limit?: number };

/** Grupos vindos da Evolution API (WhatsApp): consulta, importação e vínculo. */
export const groupsApi = {
  async listEvolution(params: { instance_name?: string; search?: string }) {
    const { data } = await api.get<EvolutionGroup[]>("/evolution/groups", {
      params: { ...params, source: "evolution" },
    });
    return data;
  },
  async importAll(
    payload: { instance_name?: string; is_enabled?: boolean },
    params?: { search?: string },
  ) {
    const { data } = await api.post<ImportGroupsResponse>(
      "/evolution/groups/import",
      payload,
      { params },
    );
    return data;
  },
  async reset(payload: { instance_name?: string }) {
    const { data } = await api.post<ResetGroupsResponse>(
      "/evolution/groups/reset",
      payload,
    );
    return data;
  },
  async link(
    groupId: string,
    payload: { instance_name?: string; is_enabled?: boolean },
  ) {
    const { data } = await api.post<OfferGroup>(
      `/evolution/groups/${encodeURIComponent(groupId)}/link`,
      payload,
    );
    return data;
  },
};

/** Destinos de envio do tenant (WhatsApp, Telegram e Discord). */
export const offerGroupsApi = {
  async list(
    params: {
      channel?: ChannelType;
      is_enabled?: boolean;
      instance_id?: number;
    } & Pagination = {},
  ) {
    const { data } = await api.get<OfferGroup[]>("/offer-groups", { params });
    return data;
  },
  async create(payload: CreateOfferGroupPayload) {
    const { data } = await api.post<OfferGroup>("/offer-groups", payload);
    return data;
  },
  async update(id: string, payload: UpdateOfferGroupPayload) {
    const { data } = await api.patch<OfferGroup>(`/offer-groups/${id}`, payload);
    return data;
  },
  async delete(id: string) {
    await api.delete(`/offer-groups/${id}`);
  },
};

/** Credenciais de provedores do tenant (a API nunca devolve os segredos). */
export const credentialsApi = {
  async list(
    params: { provider?: ProviderType; is_active?: boolean } & Pagination = {},
  ) {
    const { data } = await api.get<Credential[]>("/credentials", { params });
    return data;
  },
  async create(payload: CreateCredentialPayload) {
    const { data } = await api.post<Credential>("/credentials", payload);
    return data;
  },
  async update(id: string, payload: UpdateCredentialPayload) {
    const { data } = await api.patch<Credential>(`/credentials/${id}`, payload);
    return data;
  },
  async delete(id: string) {
    await api.delete(`/credentials/${id}`);
  },
};

/** Gestão de tenants (somente super admin, exceto `current`). */
export const tenantsApi = {
  async current() {
    const { data } = await api.get<Tenant>("/tenants/current");
    return data;
  },
  async list(params: { status?: TenantStatus } & Pagination = {}) {
    const { data } = await api.get<Tenant[]>("/tenants", { params });
    return data;
  },
  async create(payload: CreateTenantPayload) {
    const { data } = await api.post<Tenant>("/tenants", payload);
    return data;
  },
  async update(id: string, payload: UpdateTenantPayload) {
    const { data } = await api.patch<Tenant>(`/tenants/${id}`, payload);
    return data;
  },
  async delete(id: string) {
    await api.delete(`/tenants/${id}`);
  },
};
