import { supabase } from "./supabase";
import type { Book, BookFormValues, BookWithAuthors } from "../types/book";
import type { Database } from "../types/database.types";

// "Livro nao encontrado": nao existe ou o RLS escondeu (nao e do usuario).
// Chega de dois jeitos: zero linhas numa consulta direta, ou PT404 lancado pela funcao save_book.
export class NotFoundError extends Error {
    constructor() {
        super("Livro não encontrado");
        this.name = "NotFoundError";
    }
}

// Compara o SQLSTATE do Postgres (23505, 23514, 42501, PT404...) sem depender da classe do erro.
export function hasErrorCode(error: unknown, code: string): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

type SaveBookArgs = Database["public"]["Functions"]["save_book"]["Args"];

// Vazio vira "ausente": a funcao usa o default null (e, na edicao, limpa o campo).
const optional = (value: string) => value.trim() || undefined;

// Argumentos da save_book a partir do formulario. id, user_id e created_at nunca saem daqui:
// o banco preenche pelos defaults e o GRANT por coluna recusaria com 42501.
function toPayload(values: BookFormValues): Omit<SaveBookArgs, "p_id"> {
    return {
        p_title: values.title.trim(),
        p_system: values.system.trim(),
        p_publisher: optional(values.publisher),
        p_edition: values.edition.trim(),
        p_status: values.status,
        p_notes: optional(values.notes),
        p_authors: values.authors,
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
// Os autores vem na mesma consulta, pelas chaves estrangeiras de book_authors.
export async function getBookById(id: number, signal?: AbortSignal): Promise<BookWithAuthors | null> {
    let query = supabase
        .from("books")
        .select("*, book_authors(position, authors(name))")
        .eq("id", id)
        .order("position", { referencedTable: "book_authors" });
    if (signal) query = query.abortSignal(signal);

    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) return null;

    const { book_authors, ...book } = data;
    return { ...book, authors: book_authors.map((link) => link.authors.name) };
}

// Autores ja cadastrados pelo usuario (o RLS filtra), para o autocompletar.
export async function getAuthors(signal?: AbortSignal): Promise<string[]> {
    let query = supabase.from("authors").select("name").order("name");
    if (signal) query = query.abortSignal(signal);

    const { data, error } = await query;
    if (error) throw error;
    return data.map((author) => author.name);
}

// Livro e autores numa unica transacao, pela funcao save_book.
export async function createBook(values: BookFormValues): Promise<Book> {
    const { data, error } = await supabase.rpc("save_book", toPayload(values));

    if (error) throw error;
    return data;
}

export async function updateBook(id: number, values: BookFormValues): Promise<Book> {
    const { data, error } = await supabase.rpc("save_book", { ...toPayload(values), p_id: id });

    // A funcao lanca PT404 (HTTP 404) quando o update nao encontra o livro: nao existe ou o RLS
    // escondeu. P0002 e o codigo da versao anterior da funcao; aceitar os dois deixa o frontend
    // funcionando mesmo antes de a migration chegar ao banco remoto.
    if (hasErrorCode(error, "PT404") || hasErrorCode(error, "P0002")) throw new NotFoundError();
    if (error) throw error;
    return data;
}

export async function deleteBook(id: number): Promise<void> {
    const { data, error } = await supabase.from("books").delete().eq("id", id).select("id");

    if (error) throw error;
    if (data.length === 0) throw new NotFoundError();
}
