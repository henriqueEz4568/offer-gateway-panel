import { beforeEach, describe, expect, it, vi } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";
import { formatDateTime } from "@/lib/format";
import { canManageTenant, isSuperAdmin } from "@/lib/roles";
import { getCredentialState } from "@/lib/status";
import type { User, UserRole } from "@/lib/types";
import {
  credentialFields,
  pickCredentials,
  validateCredentials,
  validateSlug,
} from "@/lib/validation";

const messages = dictionaries.en.validation;

function makeUser(role: UserRole, status: User["status"] = "active"): User {
  return {
    id: "user-id",
    dbId: 1,
    name: "User",
    email: "user@example.com",
    tenant: { id: "tenant-id", name: "Loja", slug: "loja", status: "active" },
    role,
    status,
    created: "2026-01-01T00:00:00.000Z",
    modified: "2026-01-01T00:00:00.000Z",
  };
}

describe("roles", () => {
  it("only the super admin manages tenants", () => {
    expect(isSuperAdmin(makeUser("super_admin"))).toBe(true);
    expect(isSuperAdmin(makeUser("tenant_admin"))).toBe(false);
    expect(isSuperAdmin(null)).toBe(false);
  });

  it("admins change tenant resources and members only read", () => {
    expect(canManageTenant(makeUser("super_admin"))).toBe(true);
    expect(canManageTenant(makeUser("tenant_admin"))).toBe(true);
    expect(canManageTenant(makeUser("tenant_member"))).toBe(false);
    expect(canManageTenant(makeUser("tenant_admin", "disabled"))).toBe(false);
    expect(canManageTenant(undefined)).toBe(false);
  });
});

describe("credential validation", () => {
  it("lists the fields the API requires for each provider", () => {
    expect(credentialFields.telegram.fields).toEqual(["botToken"]);
    expect(credentialFields.shopee.fields).toEqual(["appId", "appSecret"]);
    expect(credentialFields.discord.required).toBe("any");
  });

  it("requires every field of the provider", () => {
    expect(validateCredentials("shopee", { appId: "1" }, messages)).toBe(
      "Fill in: appSecret.",
    );
    expect(
      validateCredentials("shopee", { appId: "1", appSecret: "x" }, messages),
    ).toBeNull();
    expect(validateCredentials("telegram", { botToken: "  " }, messages)).toBe(
      "Fill in: botToken.",
    );
  });

  it("accepts any of the discord fields", () => {
    expect(validateCredentials("discord", {}, messages)).toBe(
      "Fill in at least one of: botToken, webhookUrl.",
    );
    expect(
      validateCredentials("discord", { webhookUrl: "https://x" }, messages),
    ).toBeNull();
  });

  it("sends only trimmed fields of the selected provider", () => {
    expect(
      pickCredentials("telegram", { botToken: " 1:abc ", apiKey: "other" }),
    ).toEqual({ botToken: "1:abc" });
    expect(pickCredentials("discord", { botToken: "", webhookUrl: "u" })).toEqual({
      webhookUrl: "u",
    });
  });

  it("validates tenant slugs like the API", () => {
    expect(validateSlug("minha-loja", messages)).toBeNull();
    expect(validateSlug("Minha Loja", messages)).toBe(messages.slug);
    expect(validateSlug("loja-", messages)).toBe(messages.slug);
  });
});

describe("display helpers", () => {
  it("shows credential state", () => {
    expect(getCredentialState(false, dictionaries["pt-BR"].status.credential)).toEqual({
      label: "Inativa",
      variant: "neutral",
    });
  });

  it("formats dates and handles missing values", () => {
    expect(formatDateTime("2026-01-02T15:04:00.000Z", "en")).toMatch(/1\/2\/26|2\/1\/26/);
    expect(formatDateTime(undefined, "en")).toBe("—");
    expect(formatDateTime("not a date", "en")).toBe("—");
  });
});

describe("release mode routes", () => {
  beforeEach(() => {
    // Os dados do mock ficam em memória no módulo: cada teste parte do zero.
    vi.resetModules();
  });

  async function loadRoutes() {
    return import("@/mock/routes");
  }

  it("returns the demo user with tenant and role", async () => {
    const { handleRoute } = await loadRoutes();

    expect(handleRoute("GET", "/users/me", {}, {})).toMatchObject({
      role: "super_admin",
      tenant: { slug: "default" },
    });
  });

  it("filters offer groups by channel and enabled flag", async () => {
    const { handleRoute } = await loadRoutes();

    const enabledWhatsapp = handleRoute(
      "GET",
      "/offer-groups",
      { channel: "whatsapp", is_enabled: "true" },
      {},
    ) as { channel: string; isEnabled: boolean }[];

    expect(enabledWhatsapp.length).toBeGreaterThan(0);
    expect(
      enabledWhatsapp.every((group) => group.channel === "whatsapp" && group.isEnabled),
    ).toBe(true);
  });

  it("creates, updates and deletes offer groups", async () => {
    const { handleRoute } = await loadRoutes();
    const [credential] = handleRoute("GET", "/credentials", {}, {}) as { id: string }[];

    const created = handleRoute("POST", "/offer-groups", {}, {
      channel: "telegram",
      external_id: "-100999",
      name: "Novo",
      credential_id: credential.id,
    }) as { id: string; isEnabled: boolean };

    expect(created.isEnabled).toBe(false);
    expect(
      handleRoute("PATCH", `/offer-groups/${created.id}`, {}, { is_enabled: true }),
    ).toMatchObject({ isEnabled: true });
    expect(handleRoute("DELETE", `/offer-groups/${created.id}`, {}, {})).toEqual({});
  });

  it("rejects duplicated groups and a credential of another provider", async () => {
    const { MockHttpError, handleRoute } = await loadRoutes();
    const [credential] = handleRoute("GET", "/credentials", {}, {}) as { id: string }[];

    expect(() =>
      handleRoute("POST", "/offer-groups", {}, {
        channel: "telegram",
        external_id: "-1006065977694",
        name: "Duplicado",
        credential_id: credential.id,
      }),
    ).toThrow(MockHttpError);
    expect(() =>
      handleRoute("POST", "/offer-groups", {}, {
        channel: "discord",
        external_id: "canal",
        name: "Discord",
        credential_id: credential.id,
      }),
    ).toThrow("discord offer group requires a discord credential");
  });

  it("never returns credential secrets", async () => {
    const { handleRoute } = await loadRoutes();

    const created = handleRoute("POST", "/credentials", {}, {
      provider: "openai",
      credentials: { apiKey: "sk-secret" },
    });

    expect(JSON.stringify(created)).not.toContain("sk-secret");
    expect(created).toMatchObject({ provider: "openai", label: "default", isActive: true });
  });

  it("deletes the groups of a deleted credential", async () => {
    const { handleRoute } = await loadRoutes();
    const [credential] = handleRoute("GET", "/credentials", {}, {}) as { id: string }[];

    handleRoute("DELETE", `/credentials/${credential.id}`, {}, {});

    const telegram = handleRoute("GET", "/offer-groups", { channel: "telegram" }, {});
    expect(telegram).toEqual([]);
  });

  it("protects the default tenant", async () => {
    const { MockHttpError, handleRoute } = await loadRoutes();
    const [defaultTenant] = handleRoute("GET", "/tenants", {}, {}) as { id: string }[];

    expect(() =>
      handleRoute("DELETE", `/tenants/${defaultTenant.id}`, {}, {}),
    ).toThrow(MockHttpError);
  });

  it("creates and suspends tenants", async () => {
    const { handleRoute } = await loadRoutes();

    const created = handleRoute("POST", "/tenants", {}, {
      name: "Nova",
      slug: "nova",
    }) as { id: string };

    expect(
      handleRoute("PATCH", `/tenants/${created.id}`, {}, { status: "suspended" }),
    ).toMatchObject({ status: "suspended" });
    expect(handleRoute("DELETE", `/tenants/${created.id}`, {}, {})).toEqual({
      deleted: true,
    });
  });

  it("links evolution groups as disabled whatsapp groups by default", async () => {
    const { handleRoute } = await loadRoutes();

    const linked = handleRoute(
      "POST",
      "/evolution/groups/120363000000000006@g.us/link",
      {},
      {},
    );

    expect(linked).toMatchObject({
      channel: "whatsapp",
      externalId: "120363000000000006@g.us",
      isEnabled: false,
      instance: { name: "instancia-principal" },
    });
  });
});
