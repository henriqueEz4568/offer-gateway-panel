import type {
  ChannelType,
  Credential,
  ImportGroupsResponse,
  Instance,
  OfferGroup,
  ProviderType,
  ResetGroupsResponse,
  SendOfferResponse,
  Tenant,
  TenantStatus,
} from "@/lib/types";
import {
  PLACEHOLDER_IMAGE,
  counters,
  credentials,
  evolutionGroups,
  instances,
  offerGroups,
  offers,
  tenants,
  user,
} from "./data";

type Params = Record<string, string | undefined>;
type Body = Record<string, unknown>;

/** Erro HTTP simulado: o adapter devolve o status e a mensagem como a API. */
export class MockHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function matches(text: string, search?: string) {
  return !search || text.toLowerCase().includes(search.toLowerCase());
}

function now() {
  return new Date().toISOString();
}

function newId() {
  return globalThis.crypto.randomUUID();
}

function asBoolean(value: unknown) {
  return value === true || value === "true";
}

function paginate<T>(items: T[], params: Params) {
  const page = Number(params.page) || 1;
  const limit = Number(params.limit) || 20;

  return items.slice((page - 1) * limit, page * limit);
}

function login() {
  return { access_token: "mock-token" };
}

function me() {
  return user;
}

function listOffers(params: Params) {
  return paginate(
    offers.filter(
      (offer) =>
        (!params.id || offer.id === params.id) &&
        matches(offer.productName, params.search),
    ),
    params,
  );
}

function sendOffer(body: Body): SendOfferResponse {
  const offer =
    offers.find((item) => item.id === String(body.offerId)) ?? offers[0];

  return {
    sent: true,
    instanceName: String(body.instance_name ?? instances[0]?.name ?? "mock"),
    description: "Oferta enviada em modo release (dados fictícios).",
    offer,
  };
}

function listInstances(params: Params) {
  return instances.filter(
    (instance) =>
      (!params.id || String(instance.id) === params.id) &&
      (!params.external_id || instance.externalId === params.external_id) &&
      matches(instance.name, params.name),
  );
}

function createInstance(body: Body) {
  counters.instanceId += 1;

  const instance: Instance = {
    id: counters.instanceId,
    externalId: `mock-instance-${counters.instanceId}`,
    tenant: user.tenant,
    type: String(body.type ?? "connection"),
    name: String(body.name ?? `instancia-${counters.instanceId}`),
    number: typeof body.number === "number" ? body.number : undefined,
    token: `mock-token-${counters.instanceId}`,
    connection: { status: "close" },
    created: now(),
    modified: now(),
    removed: null,
  };

  instances.push(instance);
  return instance;
}

function connectInstance(id: number) {
  const instance = instances.find((item) => item.id === id) ?? instances[0];

  instance.connection = {
    status: "connecting",
    base64: PLACEHOLDER_IMAGE,
    pairingCode: "ABCD-1234",
  };
  return instance;
}

function deleteInstance(id: number) {
  const index = instances.findIndex((item) => item.id === id);

  if (index !== -1) {
    instances.splice(index, 1);
  }

  return {};
}

function listEvolutionGroups(params: Params) {
  if (params.source === "evolution") {
    return evolutionGroups.filter((group) => matches(group.subject, params.search));
  }

  return offerGroups;
}

function findOfferGroup(id: string) {
  const group = offerGroups.find((item) => item.id === id);

  if (!group) throw new MockHttpError(404, "Offer group not found");
  return group;
}

function saveWhatsappGroup(groupId: string, isEnabled: boolean) {
  const existing = offerGroups.find(
    (group) => group.channel === "whatsapp" && group.externalId === groupId,
  );

  if (existing) return { group: existing, created: false };

  const evolution = evolutionGroups.find((group) => group.id === groupId);
  const instance = instances[0];
  counters.offerGroupId += 1;

  const group: OfferGroup = {
    id: newId(),
    dbId: counters.offerGroupId,
    externalId: groupId,
    channel: "whatsapp",
    name: evolution?.subject ?? groupId,
    isEnabled,
    tenant: user.tenant,
    instance: instance && {
      dbId: instance.id,
      externalId: instance.externalId,
      name: instance.name,
    },
    created: now(),
    modified: now(),
  };

  offerGroups.push(group);
  return { group, created: true };
}

function linkGroup(groupId: string, body: Body) {
  return saveWhatsappGroup(groupId, asBoolean(body.is_enabled)).group;
}

function importGroups(body: Body): ImportGroupsResponse {
  const results = evolutionGroups.map((group) =>
    saveWhatsappGroup(group.id, asBoolean(body.is_enabled)),
  );
  const created = results.filter((result) => result.created).length;

  return {
    total: results.length,
    created,
    existing: results.length - created,
    groups: results.map((result) => result.group),
  };
}

function resetGroups(): ResetGroupsResponse {
  const results = evolutionGroups.map((group) => saveWhatsappGroup(group.id, false));
  const created = results.filter((result) => result.created).length;

  return {
    total: results.length,
    created,
    updated: results.length - created,
    groups: results.map((result) => result.group),
  };
}

function listOfferGroups(params: Params) {
  return paginate(
    offerGroups.filter(
      (group) =>
        (!params.channel || group.channel === params.channel) &&
        (params.is_enabled === undefined ||
          group.isEnabled === asBoolean(params.is_enabled)) &&
        (!params.instance_id || String(group.instance?.dbId) === params.instance_id),
    ),
    params,
  );
}

function createOfferGroup(body: Body): OfferGroup {
  const channel = body.channel as ChannelType;
  const externalId = String(body.external_id ?? "");

  if (
    offerGroups.some(
      (group) => group.channel === channel && group.externalId === externalId,
    )
  ) {
    throw new MockHttpError(
      409,
      "An offer group with this channel and external_id already exists",
    );
  }

  const credential = credentials.find((item) => item.id === body.credential_id);
  const instance = instances.find((item) => item.id === body.instance_id);

  if (channel !== "whatsapp" && credential?.provider !== channel) {
    throw new MockHttpError(400, `${channel} offer group requires a ${channel} credential`);
  }

  counters.offerGroupId += 1;

  const group: OfferGroup = {
    id: newId(),
    dbId: counters.offerGroupId,
    externalId,
    channel,
    name: String(body.name ?? externalId),
    isEnabled: asBoolean(body.is_enabled),
    tenant: user.tenant,
    credential: credential && {
      id: credential.id,
      dbId: credential.dbId,
      provider: credential.provider,
      label: credential.label,
    },
    instance: instance && {
      dbId: instance.id,
      externalId: instance.externalId,
      name: instance.name,
    },
    settings: body.settings as OfferGroup["settings"],
    created: now(),
    modified: now(),
  };

  offerGroups.unshift(group);
  return group;
}

function updateOfferGroup(id: string, body: Body) {
  const group = findOfferGroup(id);

  if (typeof body.name === "string") group.name = body.name;
  if (body.settings !== undefined) {
    group.settings = (body.settings ?? undefined) as OfferGroup["settings"];
  }
  if (typeof body.is_enabled === "boolean") group.isEnabled = body.is_enabled;

  group.modified = now();
  return group;
}

function deleteOfferGroup(id: string) {
  const index = offerGroups.indexOf(findOfferGroup(id));
  offerGroups.splice(index, 1);
  return {};
}

function findCredential(id: string) {
  const credential = credentials.find((item) => item.id === id);

  if (!credential) throw new MockHttpError(404, "Credential not found");
  return credential;
}

function listCredentials(params: Params) {
  return paginate(
    credentials.filter(
      (credential) =>
        (!params.provider || credential.provider === params.provider) &&
        (params.is_active === undefined ||
          credential.isActive === asBoolean(params.is_active)),
    ),
    params,
  );
}

function createCredential(body: Body): Credential {
  const provider = body.provider as ProviderType;
  const label = String(body.label ?? "default");

  if (
    credentials.some(
      (credential) => credential.provider === provider && credential.label === label,
    )
  ) {
    throw new MockHttpError(
      409,
      "A credential with this provider and label already exists",
    );
  }

  counters.credentialId += 1;

  // Os segredos (`body.credentials`) são descartados: a API nunca os devolve.
  const credential: Credential = {
    id: newId(),
    dbId: counters.credentialId,
    provider,
    label,
    tenant: user.tenant,
    baseUrl: typeof body.base_url === "string" ? body.base_url : undefined,
    isActive: body.is_active === undefined ? true : asBoolean(body.is_active),
    created: now(),
    modified: now(),
  };

  credentials.unshift(credential);
  return credential;
}

function updateCredential(id: string, body: Body) {
  const credential = findCredential(id);

  if (typeof body.label === "string") credential.label = body.label;
  if (body.base_url !== undefined) {
    credential.baseUrl = typeof body.base_url === "string" ? body.base_url : undefined;
  }
  if (typeof body.is_active === "boolean") credential.isActive = body.is_active;

  credential.modified = now();
  return credential;
}

function deleteCredential(id: string) {
  const credential = findCredential(id);

  credentials.splice(credentials.indexOf(credential), 1);

  // Como na API: os grupos que usam a credencial são excluídos junto.
  for (let index = offerGroups.length - 1; index >= 0; index -= 1) {
    if (offerGroups[index].credential?.id === id) offerGroups.splice(index, 1);
  }

  return {};
}

function findTenant(id: string) {
  const tenant = tenants.find((item) => item.id === id);

  if (!tenant) throw new MockHttpError(404, "Tenant not found");
  return tenant;
}

function currentTenant(): Tenant {
  const tenant = findTenant(user.tenant.id);

  return {
    ...tenant,
    offerGroups: offerGroups.map((group) => {
      const { tenant: _tenant, ...rest } = group;
      void _tenant;
      return rest;
    }),
  };
}

function listTenants(params: Params) {
  return paginate(
    tenants.filter((tenant) => !params.status || tenant.status === params.status),
    params,
  );
}

function createTenant(body: Body): Tenant {
  const slug = String(body.slug ?? "");

  if (tenants.some((tenant) => tenant.slug === slug)) {
    throw new MockHttpError(409, "Tenant slug already exists");
  }

  counters.tenantId += 1;

  const tenant: Tenant = {
    id: newId(),
    dbId: counters.tenantId,
    name: String(body.name ?? slug),
    slug,
    status: (body.status as TenantStatus) ?? "active",
    plan: typeof body.plan === "string" ? body.plan : undefined,
    offerGroups: [],
    created: now(),
    modified: now(),
  };

  tenants.push(tenant);
  return tenant;
}

function updateTenant(id: string, body: Body) {
  const tenant = findTenant(id);

  if (typeof body.name === "string") tenant.name = body.name;
  if (body.plan !== undefined) {
    tenant.plan = typeof body.plan === "string" ? body.plan : undefined;
  }
  if (body.status === "active" || body.status === "suspended") {
    tenant.status = body.status;
  }

  tenant.modified = now();
  return tenant;
}

function deleteTenant(id: string) {
  const tenant = findTenant(id);

  if (tenant.slug === "default" || tenant.id === user.tenant.id) {
    throw new MockHttpError(409, "The default tenant cannot be deleted");
  }

  tenants.splice(tenants.indexOf(tenant), 1);
  return { deleted: true };
}

// Devolve undefined quando a rota não é mockada (o adapter devolve um padrão).
export function handleRoute(
  method: string,
  path: string,
  params: Params,
  body: Body,
): unknown {
  const route = `${method} ${path}`;

  if (route === "POST /auth/login") return login();
  if (route === "GET /users/me") return me();
  if (route === "GET /offers") return listOffers(params);
  if (route === "POST /offers/send-offer") return sendOffer(body);
  if (route === "GET /instances") return listInstances(params);
  if (route === "POST /instances") return createInstance(body);
  if (route === "POST /instances/import") return instances;
  if (route === "GET /evolution/groups") return listEvolutionGroups(params);
  if (route === "POST /evolution/groups/import") return importGroups(body);
  if (route === "POST /evolution/groups/reset") return resetGroups();
  if (route === "GET /offer-groups") return listOfferGroups(params);
  if (route === "POST /offer-groups") return createOfferGroup(body);
  if (route === "GET /credentials") return listCredentials(params);
  if (route === "POST /credentials") return createCredential(body);
  if (route === "GET /tenants/current") return currentTenant();
  if (route === "GET /tenants") return listTenants(params);
  if (route === "POST /tenants") return createTenant(body);

  const connection = route.match(/^POST \/instances\/(\d+)\/connection$/);
  if (connection) return connectInstance(Number(connection[1]));

  const remove = route.match(/^DELETE \/instances\/(\d+)$/);
  if (remove) return deleteInstance(Number(remove[1]));

  const link = route.match(/^POST \/evolution\/groups\/([^/]+)\/link$/);
  if (link) return linkGroup(decodeURIComponent(link[1]), body);

  const resource = route.match(
    /^(GET|PATCH|DELETE) \/(offer-groups|credentials|tenants)\/([^/]+)$/,
  );

  if (resource) {
    const [, verb, collection, id] = resource;

    if (collection === "offer-groups") {
      if (verb === "GET") return findOfferGroup(id);
      if (verb === "PATCH") return updateOfferGroup(id, body);
      return deleteOfferGroup(id);
    }

    if (collection === "credentials") {
      if (verb === "GET") return findCredential(id);
      if (verb === "PATCH") return updateCredential(id, body);
      return deleteCredential(id);
    }

    if (verb === "GET") return findTenant(id);
    if (verb === "PATCH") return updateTenant(id, body);
    return deleteTenant(id);
  }

  return undefined;
}
