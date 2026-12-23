// Converte o :id da rota. "abc", "0", "-1", "1.5" ou "1e3" viram null e nem chegam ao banco.
export function parseBookId(param: string | undefined): number | null {
    if (!param || !/^[1-9]\d{0,15}$/.test(param)) return null;
    const id = Number(param);
    return Number.isSafeInteger(id) ? id : null;
}
