import type { Tables } from "./database.types";

export const BOOK_STATUSES = ["Quero", "Tenho", "Lendo", "Lido"] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

// O check do banco limita os valores, mas o gen types nao gera uniao para check: o tipo vem como string.
export const isBookStatus = (value: string): value is BookStatus =>
    (BOOK_STATUSES as readonly string[]).includes(value);

// Iguais aos check de supabase/migrations (create_books, create_authors e save_book).
export const BOOK_LIMITS = {
    title: 255,
    system: 100,
    publisher: 255,
    authorName: 255,
    authors: 10,
    edition: 50,
    notes: 5000,
} as const;

// Linha como o banco devolve: inclui id, user_id, created_at e null nos opcionais.
export type Book = Tables<"books">;

// Livro com os nomes dos autores, na ordem de book_authors.position.
export type BookWithAuthors = Book & { authors: string[] };

// O que o formulario edita. Os autores viram ligacoes em book_authors pela funcao save_book.
export interface BookFormValues {
    title: string;
    system: string;
    publisher: string;
    authors: string[];
    edition: string;
    status: BookStatus;
    notes: string;
}
