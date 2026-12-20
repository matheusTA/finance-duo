import axios, { isAxiosError } from "axios";

/** Single HTTP client for the local API. */
export const http = axios.create({ baseURL: "/api" });

/** Message to show for a failed request (the API sends { error } in Portuguese). */
export function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const data = error.response?.data as { error?: string } | undefined;
    return data?.error ?? "Não foi possível falar com o servidor.";
  }
  return error instanceof Error ? error.message : String(error);
}
