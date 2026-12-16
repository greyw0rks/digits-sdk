export class DigitsError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "DigitsError";
  }
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const maxBodyBytes = 256 * 1024;

async function readJson(response: Response): Promise<unknown> {
  const length = response.headers.get("content-length");
  if (length !== null && Number(length) > maxBodyBytes) {
    void response.body?.cancel().catch(() => {});
    throw new DigitsError(
      502,
      "RESPONSE_TOO_LARGE",
      "Registry response is too large.",
    );
  }
  const reader = response.body?.getReader();
  if (!reader)
    throw new DigitsError(
      502,
      "INVALID_RESPONSE",
      "Missing registry response.",
    );
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBodyBytes)
        throw new DigitsError(
          502,
          "RESPONSE_TOO_LARGE",
          "Registry response is too large.",
        );
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode());
  } catch (error) {
    if (error instanceof DigitsError) throw error;
    throw new DigitsError(
      502,
      "INVALID_RESPONSE",
      "Could not read the registry response.",
    );
  } finally {
    void reader.cancel().catch(() => {});
  }
}

export async function requestGateway(
  base: string,
  path: string,
  body?: object,
) {
  let response: Response;
  try {
    response = await fetch(base + "/v1/" + path, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(18000),
      ...(body === undefined
        ? {}
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
  } catch {
    throw new DigitsError(
      503,
      "UNAVAILABLE",
      "Registry unavailable. Retry to verify.",
    );
  }
  const data = await readJson(response);
  if (!isObject(data))
    throw new DigitsError(
      502,
      "INVALID_RESPONSE",
      "Invalid registry response.",
    );
  if (!response.ok)
    throw new DigitsError(
      response.status,
      typeof data.code === "string" ? data.code : "REQUEST_FAILED",
      typeof data.error === "string" ? data.error : "Registry unavailable.",
    );
  return data;
}
