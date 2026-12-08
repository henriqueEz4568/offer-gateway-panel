import type { Dictionary } from "@/i18n/dictionaries";
import type { ProviderType } from "./types";

type Messages = Dictionary["validation"];

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^\d{10,15}$/;

export function required(value: string, label: string, messages: Messages) {
  if (!value.trim()) {
    return messages.required(label);
  }

  return null;
}

export function validateEmail(value: string, messages: Messages) {
  if (!emailRegex.test(value.trim())) {
    return messages.email;
  }

  return null;
}

export function validatePositiveInteger(
  value: string,
  label: string,
  messages: Messages,
) {
  if (!value.trim()) {
    return null;
  }

  const number = Number(value);

  if (!Number.isInteger(number) || number <= 0) {
    return messages.positiveInteger(label);
  }

  return null;
}

export function validateBrazilPhone(value: string, messages: Messages) {
  if (!phoneRegex.test(value.trim())) {
    return messages.phone;
  }

  return null;
}

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Slug de tenant: letras minúsculas, números e hífens (mesma regra da API). */
export function validateSlug(value: string, messages: Messages) {
  if (!slugRegex.test(value.trim())) {
    return messages.slug;
  }

  return null;
}

/**
 * Campos de `credentials` por provedor, na ordem exibida no formulário.
 * `required: "any"` significa que basta preencher um dos campos do grupo.
 */
export const credentialFields: Record<
  ProviderType,
  { fields: string[]; required: "all" | "any" }
> = {
  shopee: { fields: ["appId", "appSecret"], required: "all" },
  openai: { fields: ["apiKey"], required: "all" },
  telegram: { fields: ["botToken"], required: "all" },
  discord: { fields: ["botToken", "webhookUrl"], required: "any" },
  evolution: { fields: ["apiKey"], required: "all" },
};

/** Campos preenchidos (sem espaços nas pontas) do provedor informado. */
export function pickCredentials(
  provider: ProviderType,
  values: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    credentialFields[provider].fields
      .map((field) => [field, values[field]?.trim() ?? ""])
      .filter(([, value]) => value),
  );
}

/** Mensagem de erro quando faltam campos obrigatórios, senão `null`. */
export function validateCredentials(
  provider: ProviderType,
  values: Record<string, string>,
  messages: Messages,
) {
  const { fields, required } = credentialFields[provider];
  const filled = Object.keys(pickCredentials(provider, values));

  if (required === "any") {
    return filled.length > 0 ? null : messages.credentialsAny(fields.join(", "));
  }

  const missing = fields.filter((field) => !filled.includes(field));
  return missing.length ? messages.credentialsMissing(missing.join(", ")) : null;
}

/** API message when present (shown as sent by the API), otherwise `fallback`. */
export function formatApiError(error: unknown, fallback: string) {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof error.response === "object" &&
    error.response !== null &&
    "data" in error.response
  ) {
    const data = error.response.data as { message?: string | string[] };

    if (Array.isArray(data.message)) {
      return data.message.join(" ");
    }

    if (data.message) {
      return data.message;
    }
  }

  return fallback;
}
