import { BOOK_LIMITS } from "../types/book";

// Mesma regra da funcao save_book: sem espaco nas pontas, sem vazio, sem repetido
// (sem diferenciar maiusculas) e no maximo 10. O banco confere de novo; aqui e conforto.
export function addAuthor(authors: string[], raw: string): string[] {
    const name = raw.trim();
    if (!name || authors.length >= BOOK_LIMITS.authors) return authors;
    if (authors.some((a) => a.toLowerCase() === name.toLowerCase())) return authors;
    return [...authors, name];
}
