import type { Tables } from "./database.types";

export const BOOK_STATUSES = ["Quero", "Tenho", "Lendo", "Lido"] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

// O check do banco limita os valores, mas o gen types nao gera uniao para check: o tipo vem como string.
export const isBookStatus = (value: string): value is BookStatus =>
    (BOOK_STATUSES as readonly string[]).includes(value);

// Iguais aos check de supabase/migrations/*_create_books.sql
export const BOOK_LIMITS = {
    title: 255,
    system: 100,
    publisher: 255,
    author: 255,
    edition: 50,
    notes: 5000,
} as const;

// Linha como o banco devolve: inclui id, user_id, created_at e null nos opcionais.
export type Book = Tables<"books">;

// O que o formulario edita: so as 7 colunas com GRANT de insert e update, todas como texto.
export interface BookFormValues {
    title: string;
    system: string;
    publisher: string;
    author: string;
    edition: string;
    status: BookStatus;
    notes: string;
}
