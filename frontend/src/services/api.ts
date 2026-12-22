import { supabase } from "./supabase";
import type { Book, BookFormValues } from "../types/book";
import type { TablesInsert } from "../types/database.types";

// Zero linhas em update/delete: o livro nao existe ou o RLS escondeu (nao e do usuario).
// O Supabase nao devolve erro nesses casos, so uma lista vazia.
export class NotFoundError extends Error {
    constructor() {
        super("Livro não encontrado");
        this.name = "NotFoundError";
    }
}

// Compara o SQLSTATE do Postgres (23505, 23514, 42501...) sem depender da classe do erro.
export function hasErrorCode(error: unknown, code: string): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

type BookPayload = Pick<
    TablesInsert<"books">,
    "title" | "system" | "publisher" | "author" | "edition" | "status" | "notes"
>;

const optional = (value: string) => value.trim() || null;

// So as 7 colunas do formulario. id, user_id e created_at nunca saem daqui:
// o banco preenche pelos defaults e o GRANT por coluna recusaria com 42501.
function toPayload(values: BookFormValues): BookPayload {
    return {
        title: values.title.trim(),
        system: values.system.trim(),
        publisher: optional(values.publisher),
        author: optional(values.author),
        edition: values.edition.trim(),
        status: values.status,
        notes: optional(values.notes),
    };
}

export async function getBooks(signal?: AbortSignal): Promise<Book[]> {
    let query = supabase.from("books").select("*").order("created_at", { ascending: false });
    if (signal) query = query.abortSignal(signal);

    const { data, error } = await query;
    if (error) throw error;
    return data;
}

// null: o livro nao existe ou o RLS escondeu. Para o usuario, as duas coisas sao "nao encontrado".
export async function getBookById(id: number, signal?: AbortSignal): Promise<Book | null> {
    let query = supabase.from("books").select("*").eq("id", id);
    if (signal) query = query.abortSignal(signal);

    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    return data;
}

export async function createBook(values: BookFormValues): Promise<Book> {
    const { data, error } = await supabase
        .from("books")
        .insert(toPayload(values))
        .select()
        .single();

    if (error) throw error;
    return data;
}

// TODO(Renato): implementar o updateBook. Contrato:
// - enviar so toPayload(values): nada de id, user_id ou created_at
// - filtrar pelo id e usar .select() para saber se alguma linha mudou
// - error: lancar o proprio error (o BookForm trata 23505 e 23514)
// - zero linhas (nao existe ou o RLS bloqueou): lancar new NotFoundError()
// - devolver o Book atualizado
export async function updateBook(id: number, values: BookFormValues): Promise<Book> {
    void id;
    void values;
    throw new Error("updateBook ainda não implementado (TODO da Fase 3).");
}

export async function deleteBook(id: number): Promise<void> {
    const { data, error } = await supabase.from("books").delete().eq("id", id).select("id");

    if (error) throw error;
    if (data.length === 0) throw new NotFoundError();
}
