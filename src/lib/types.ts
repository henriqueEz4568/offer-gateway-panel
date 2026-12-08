export type ApiError = {
  statusCode?: number;
  message?: string | string[];
};

export type UserRole = "super_admin" | "tenant_admin" | "tenant_member";

export type TenantStatus = "active" | "suspended" | "pending";

/** Resumo do tenant que acompanha outros recursos. `id` é o uuid. */
export type TenantSummary = {
  id: string;
  dbId?: number;
  name: string;
  slug: string;
  status: TenantStatus;
};

export type Tenant = TenantSummary & {
  plan?: string;
  offerGroups: Omit<OfferGroup, "tenant">[];
  created: string;
  modified: string;
  removed?: string | null;
};

export type User = {
  id: string;
  dbId: number;
  name: string;
  email: string;
  tenant: TenantSummary;
  role: UserRole;
  status: "active" | "disabled";
  created: string;
  modified: string;
};

export type Provider = {
  id: string;
  name: string;
};

export type Offer = {
  id: string;
  provider: Provider;
  productName: string;
  comissionRate: number;
  priceDiscountRate: number;
  imageUrl: string;
  amount: number;
  amountToReceive: number;
  active: boolean;
  url: string;
  created: string;
  modified: string;
};

export type SendOfferPayload = {
  offerId: string;
  to: string;
  delay?: number;
  instance_name?: string;
};

export type SendOfferResponse = {
  sent: boolean;
  instanceName: string;
  description: string;
  offer: Offer;
};

export type Instance = {
  id: number;
  externalId: string;
  tenant?: TenantSummary;
  type: string;
  name: string;
  number?: number;
  token: string;
  connection?: {
    status: string;
    pairingCode?: string;
    code?: string;
    base64?: string;
    count?: number;
  };
  created: string;
  modified: string;
  removed?: string | null;
};

export type EvolutionGroup = {
  id: string;
  subject: string;
  name: string;
};

export type ChannelType = "whatsapp" | "telegram" | "discord";

export type ProviderType =
  | "shopee"
  | "openai"
  | "telegram"
  | "discord"
  | "evolution";

/** Credencial de provedor. A API nunca devolve o conteúdo de `credentials`. */
export type CredentialSummary = {
  id: string;
  dbId?: number;
  provider: ProviderType;
  label: string;
};

export type Credential = CredentialSummary & {
  tenant: TenantSummary;
  baseUrl?: string;
  isActive: boolean;
  lastValidatedAt?: string;
  created: string;
  modified: string;
  removed?: string | null;
};

/**
 * Destino de envio do tenant (grupo de WhatsApp, chat do Telegram ou canal do
 * Discord). `id` é o uuid; `externalId` é o id no provedor.
 */
export type OfferGroup = {
  id: string;
  dbId?: number;
  externalId: string;
  channel: ChannelType;
  name: string;
  isEnabled: boolean;
  tenant: TenantSummary;
  credential?: CredentialSummary;
  instance?: { dbId?: number; externalId: string; name: string };
  settings?: Record<string, unknown>;
  created: string;
  modified: string;
  removed?: string | null;
};

export type ImportGroupsResponse = {
  total: number;
  created: number;
  existing: number;
  groups: OfferGroup[];
};

export type ResetGroupsResponse = {
  total: number;
  created: number;
  updated: number;
  groups: OfferGroup[];
};

export type CreateOfferGroupPayload = {
  channel: ChannelType;
  external_id: string;
  name: string;
  instance_id?: number;
  credential_id?: string;
  settings?: Record<string, unknown>;
  is_enabled?: boolean;
};

export type UpdateOfferGroupPayload = {
  name?: string;
  settings?: Record<string, unknown> | null;
  is_enabled?: boolean;
};

export type CreateCredentialPayload = {
  provider: ProviderType;
  label?: string;
  credentials: Record<string, string>;
  base_url?: string;
  is_active?: boolean;
};

export type UpdateCredentialPayload = {
  label?: string;
  credentials?: Record<string, string>;
  base_url?: string | null;
  is_active?: boolean;
};

export type CreateTenantPayload = {
  name: string;
  slug: string;
  status?: TenantStatus;
  plan?: string;
};

export type UpdateTenantPayload = {
  name?: string;
  plan?: string | null;
  status?: "active" | "suspended";
};
