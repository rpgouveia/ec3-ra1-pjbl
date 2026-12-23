import { BOOK_LIMITS } from "../types/book";
import { addAuthor } from "../utils/authors";
import "../styles/AuthorsInput.css";

interface AuthorsInputProps {
    id: string;
    authors: string[];
    draft: string;
    suggestions: string[];
    onAuthorsChange: (authors: string[]) => void;
    onDraftChange: (draft: string) => void;
}

export default function AuthorsInput({
    id,
    authors,
    draft,
    suggestions,
    onAuthorsChange,
    onDraftChange,
}: AuthorsInputProps) {
    const listId = `${id}-suggestions`;
    const hintId = `${id}-hint`;
    const full = authors.length >= BOOK_LIMITS.authors;
    const available = suggestions.filter(
        (name) => !authors.some((a) => a.toLowerCase() === name.toLowerCase()),
    );

    const add = () => {
        onAuthorsChange(addAuthor(authors, draft));
        onDraftChange("");
    };

    const remove = (index: number) => onAuthorsChange(authors.filter((_, i) => i !== index));

    return (
        <div className="authors-input">
            {authors.length > 0 && (
                <ul className="authors-list" aria-label="Autores adicionados">
                    {authors.map((name, index) => (
                        <li key={name.toLowerCase()} className="author-chip">
                            <span>{name}</span>
                            <button type="button" onClick={() => remove(index)} aria-label={`Remover ${name}`}>
                                ×
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            <div className="authors-entry">
                <input
                    id={id}
                    value={draft}
                    onChange={(e) => onDraftChange(e.target.value)}
                    onKeyDown={(e) => {
                        // Enter adiciona o autor em vez de enviar o formulario.
                        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            add();
                        }
                    }}
                    list={listId}
                    maxLength={BOOK_LIMITS.authorName}
                    placeholder={full ? "Limite de autores atingido" : "Ex: Monte Cook"}
                    disabled={full}
                    autoComplete="off"
                    aria-describedby={hintId}
                />
                <button type="button" onClick={add} disabled={full || !draft.trim()}>
                    Adicionar
                </button>
            </div>

            <datalist id={listId}>
                {available.map((name) => (
                    <option key={name} value={name} />
                ))}
            </datalist>

            <span id={hintId} className="authors-hint">
                Digite um nome e aperte Enter ou "Adicionar". Até {BOOK_LIMITS.authors} autores.
            </span>
        </div>
    );
}
