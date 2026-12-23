import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { getBookById, deleteBook, NotFoundError } from "../services/api";
import type { BookWithAuthors } from "../types/book";
import { parseBookId } from "../utils/bookId";
import Spinner from "../components/Spinner";
import "../styles/BookDetails.css";

export default function BookDetails() {
    const { id } = useParams();
    const bookId = parseBookId(id);
    const navigate = useNavigate();

    const [book, setBook] = useState<BookWithAuthors | null>(null);
    // id invalido nem consulta o banco: cai direto em "Livro nao encontrado".
    const [loading, setLoading] = useState(bookId !== null);
    const [showConfirm, setShowConfirm] = useState(false);

    useEffect(() => {
        if (bookId === null) return;
        const controller = new AbortController();

        const fetchBook = async () => {
            try {
                const data = await getBookById(bookId, controller.signal);
                if (controller.signal.aborted) return;
                setBook(data);
            } catch {
                if (controller.signal.aborted) return;
                toast.error("Erro ao carregar livro.");
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        };

        fetchBook();
        return () => controller.abort();
    }, [bookId]);

    const handleDelete = async () => {
        if (bookId === null) return;
        try {
            await deleteBook(bookId);
            toast.success("Livro excluído com sucesso!");
            navigate("/books");
        } catch (error: unknown) {
            toast.error(error instanceof NotFoundError ? "Livro não encontrado" : "Erro ao excluir livro.");
            setShowConfirm(false);
        }
    };

    if (loading) return <main className="bookdetails"><Spinner message="Carregando livro..." /></main>;
    if (!book) return <main className="bookdetails"><p>Livro não encontrado.</p></main>;

    return (
        <main className="bookdetails" aria-label="Detalhes do livro">
            <Link to="/books" className="bookdetails-back" aria-label="Voltar para estante">
                ← Voltar para Estante
            </Link>

            <article className="bookdetails-card">
                <span className={`book-status status-${book.status?.toLowerCase()}`}>
                    {book.status}
                </span>

                <h1>{book.title}</h1>

                <section className="bookdetails-info" aria-label="Informações do livro">
                    <dl>
                        <div className="bookdetails-field">
                            <dt className="field-label">Sistema</dt>
                            <dd className="field-value">{book.system}</dd>
                        </div>

                        <div className="bookdetails-field">
                            <dt className="field-label">Editora</dt>
                            <dd className="field-value">{book.publisher || "—"}</dd>
                        </div>

                        <div className="bookdetails-field">
                            <dt className="field-label">{book.authors.length > 1 ? "Autores" : "Autor"}</dt>
                            <dd className="field-value">{book.authors.join(", ") || "—"}</dd>
                        </div>

                        <div className="bookdetails-field">
                            <dt className="field-label">Edição</dt>
                            <dd className="field-value">{book.edition || "—"}</dd>
                        </div>

                        <div className="bookdetails-field">
                            <dt className="field-label">Adicionado em</dt>
                            <dd className="field-value">
                                <time dateTime={book.created_at}>
                                    {new Date(book.created_at ?? "").toLocaleDateString("pt-BR")}
                                </time>
                            </dd>
                        </div>
                    </dl>
                </section>

                {book.notes && (
                    <section className="bookdetails-notes" aria-label="Notas sobre o livro">
                        <span className="field-label">Notas</span>
                        <p>{book.notes}</p>
                    </section>
                )}

                <footer className="bookdetails-actions">
                    <Link to={`/books/${book.id}/edit`} className="btn-edit" aria-label={`Editar ${book.title}`}>
                        Editar
                    </Link>
                    <button
                        className="btn-delete"
                        onClick={() => setShowConfirm(true)}
                        aria-label={`Excluir ${book.title}`}
                    >
                        Excluir
                    </button>
                </footer>
            </article>

            {showConfirm && (
                <div className="confirm-overlay" role="dialog" aria-modal="true" aria-label="Confirmar exclusão">
                    <div className="confirm-dialog">
                        <p>Tem certeza que deseja excluir <strong>{book.title}</strong>?</p>
                        <footer className="confirm-actions">
                            <button className="btn-confirm" onClick={handleDelete}>
                                Sim, excluir
                            </button>
                            <button className="btn-cancel" onClick={() => setShowConfirm(false)} autoFocus>
                                Cancelar
                            </button>
                        </footer>
                    </div>
                </div>
            )}
        </main>
    );
}