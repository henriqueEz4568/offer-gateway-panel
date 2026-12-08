import { AxiosError, type AxiosAdapter } from "axios";

// Liga o modo release somente com NEXT_PUBLIC_NODE_ENV="release".
// Qualquer outro valor (ou a variável ausente) chama a API real.
export function isMock() {
  return process.env.NEXT_PUBLIC_NODE_ENV === "release";
}

export const mockAdapter: AxiosAdapter = async (config) => {
  // Import dinâmico: as rotas e os dados só são carregados em modo release.
  const { MockHttpError, handleRoute } = await import("./routes");

  const method = (config.method ?? "get").toUpperCase();
  const url = new URL(config.url ?? "/", "http://mock");
  // Como numa query string real: tudo vira texto e valores ausentes somem.
  const params: Record<string, string> = Object.fromEntries(
    Object.entries({
      ...Object.fromEntries(url.searchParams),
      ...config.params,
    })
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => [key, String(value)]),
  );
  const body = typeof config.data === "string" ? JSON.parse(config.data) : {};

  let result: unknown;

  try {
    // Rota não mapeada também passa: GET devolve lista vazia, o resto {}.
    result =
      handleRoute(method, url.pathname, params, body) ??
      (method === "GET" ? [] : {});
  } catch (error) {
    if (!(error instanceof MockHttpError)) throw error;

    // Mesmo formato de erro da API, para `formatApiError` mostrar a mensagem.
    const data = { statusCode: error.status, message: error.message };
    throw new AxiosError(error.message, undefined, config, undefined, {
      data,
      status: error.status,
      statusText: error.message,
      headers: {},
      config,
    });
  }

  return {
    data: result,
    status: 200,
    statusText: "OK",
    headers: { "content-type": "application/json" },
    config,
  };
};
