const DEFAULT_PATH = "/books";
const AUTH_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password"];

// A pagina de origem chega pelo state do React Router (nunca pela URL).
// Mesmo assim, so aceitamos caminho interno: comeca com "/" e nao com "//" ou "/\".
export function getRedirectPath(state: unknown): string {
    const from = (state as { from?: { pathname?: unknown; search?: unknown; hash?: unknown } } | null)?.from;
    const { pathname, search, hash } = from ?? {};

    if (typeof pathname !== "string" || !/^\/(?![/\\])/.test(pathname) || AUTH_PATHS.includes(pathname)) {
        return DEFAULT_PATH;
    }

    return pathname + (typeof search === "string" ? search : "") + (typeof hash === "string" ? hash : "");
}
