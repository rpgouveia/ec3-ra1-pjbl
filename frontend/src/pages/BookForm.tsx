import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { toast } from "react-toastify";
import { ClipLoader } from "react-spinners";
import { getBookById, createBook, updateBook, hasErrorCode, NotFoundError } from "../services/api";
import { BOOK_LIMITS, BOOK_STATUSES, isBookStatus, type Book, type BookFormValues } from "../types/book";
import { parseBookId } from "../utils/bookId";
import Spinner from "../components/Spinner";
import "../styles/BookForm.css";

const emptyValues: BookFormValues = {
    title: "",
    system: "",
    publisher: "",
    author: "",
    edition: "",
    status: "Quero",
    notes: "",
};

// O banco guarda null nos opcionais; o formulario trabalha com texto.
const toFormValues = (book: Book): BookFormValues => ({
    title: book.title,
    system: book.system,
    publisher: book.publisher ?? "",
    author: book.author ?? "",
    edition: book.edition,
    status: isBookStatus(book.status) ? book.status : "Quero",
    notes: book.notes ?? "",
});

export default function BookForm() {
    const { id } = useParams();
    const isEditing = id !== undefined;
    const bookId = isEditing ? parseBookId(id) : null;

    const [values, setValues] = useState<BookFormValues>(emptyValues);
    const [loading, setLoading] = useState(isEditing && bookId !== null);
    // id invalido nem consulta o banco: cai direto em "Livro nao encontrado".
    const [notFound, setNotFound] = useState(isEditing && bookId === null);
    const [submitting, setSubmitting] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (bookId === null) return;
        const controller = new AbortController();

        const fetchBook = async () => {
            try {
                const data = await getBookById(bookId, controller.signal);
                if (controller.signal.aborted) return;
                if (data) setValues(toFormValues(data));
                else setNotFound(true);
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

    const validate = (): boolean => {
        const errors: Record<string, string> = {};

        if (!values.title.trim()) errors.title = "Título é obrigatório.";
        if (!values.system.trim()) errors.system = "Sistema é obrigatório.";
        if (!values.edition.trim()) errors.edition = "Edição é obrigatória.";

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setValues((prev) => ({ ...prev, [name]: value }));
        setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    };

    const handleSubmit = async (e: React.SubmitEvent) => {
        e.preventDefault();

        if (!validate()) return;

        try {
            setSubmitting(true);
            if (bookId !== null) {
                await updateBook(bookId, values);
                toast.success("Livro atualizado com sucesso!");
            } else {
                await createBook(values);
                toast.success("Livro cadastrado com sucesso!");
                setValues(emptyValues);
            }
        } catch (error: unknown) {
            if (hasErrorCode(error, "23505")) {
                toast.warning("Este livro já está cadastrado.");
            } else if (hasErrorCode(error, "23514")) {
                toast.error("Verifique os campos: algum valor é inválido.");
            } else if (error instanceof NotFoundError) {
                toast.error("Livro não encontrado");
            } else {
                console.error(error);
                toast.error("Erro ao salvar livro.");
            }
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) return <main className="bookform"><Spinner message="Carregando livro..." /></main>;
    if (notFound) return <main className="bookform"><p>Livro não encontrado.</p></main>;

    return (
        <main className="bookform" aria-label={isEditing ? "Editar livro" : "Cadastrar livro"}>
            <h1>{isEditing ? "Editar Livro" : "Cadastrar Livro"}</h1>

            <form onSubmit={handleSubmit} noValidate>
                <fieldset disabled={submitting}>
                    <div className="form-group">
                        <label htmlFor="title">Título *</label>
                        <input
                            id="title"
                            name="title"
                            value={values.title}
                            onChange={handleChange}
                            maxLength={BOOK_LIMITS.title}
                            placeholder="Ex: Player's Handbook"
                            aria-required="true"
                            aria-invalid={!!fieldErrors.title}
                            aria-describedby={fieldErrors.title ? "title-error" : undefined}
                        />
                        {fieldErrors.title && <span className="field-error" id="title-error" role="alert">{fieldErrors.title}</span>}
                    </div>

                    <div className="form-group">
                        <label htmlFor="system">Sistema *</label>
                        <input
                            id="system"
                            name="system"
                            value={values.system}
                            onChange={handleChange}
                            maxLength={BOOK_LIMITS.system}
                            placeholder="Ex: D&D 5e"
                            aria-required="true"
                            aria-invalid={!!fieldErrors.system}
                            aria-describedby={fieldErrors.system ? "system-error" : undefined}
                        />
                        {fieldErrors.system && <span className="field-error" id="system-error" role="alert">{fieldErrors.system}</span>}
                    </div>

                    <div className="form-group">
                        <label htmlFor="publisher">Editora</label>
                        <input
                            id="publisher"
                            name="publisher"
                            value={values.publisher}
                            onChange={handleChange}
                            maxLength={BOOK_LIMITS.publisher}
                            placeholder="Ex: Wizards of the Coast"
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="author">Autor</label>
                        <input
                            id="author"
                            name="author"
                            value={values.author}
                            onChange={handleChange}
                            maxLength={BOOK_LIMITS.author}
                            placeholder="Ex: Jeremy Crawford"
                        />
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label htmlFor="edition">Edição *</label>
                            <input
                                id="edition"
                                name="edition"
                                value={values.edition}
                                onChange={handleChange}
                                maxLength={BOOK_LIMITS.edition}
                                placeholder="Ex: 5ª Edição"
                                aria-required="true"
                                aria-invalid={!!fieldErrors.edition}
                                aria-describedby={fieldErrors.edition ? "edition-error" : undefined}
                            />
                            {fieldErrors.edition && <span className="field-error" id="edition-error" role="alert">{fieldErrors.edition}</span>}
                        </div>

                        <div className="form-group">
                            <label htmlFor="status">Status</label>
                            <select
                                id="status"
                                name="status"
                                value={values.status}
                                onChange={handleChange}
                            >
                                {BOOK_STATUSES.map((status) => (
                                    <option key={status} value={status}>
                                        {status}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="form-group">
                        <label htmlFor="notes">Notas</label>
                        <textarea
                            id="notes"
                            name="notes"
                            value={values.notes}
                            onChange={handleChange}
                            maxLength={BOOK_LIMITS.notes}
                            placeholder="Observações sobre o livro..."
                            rows={4}
                        />
                    </div>
                </fieldset>

                <footer className="form-actions">
                    <button type="submit" disabled={submitting} aria-busy={submitting}>
                        {submitting ? (
                            <span className="btn-loading">
                                <ClipLoader color="#0f0f0f" size={16} />
                                Salvando...
                            </span>
                        ) : (
                            isEditing ? "Salvar Alterações" : "Cadastrar"
                        )}
                    </button>
                    <Link to="/books" className="form-cancel">Voltar</Link>
                </footer>
            </form>
        </main>
    );
}
