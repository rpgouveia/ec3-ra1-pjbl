import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { ClipLoader } from "react-spinners";
import { supabase } from "../services/supabase";
import "../styles/Auth.css";

export default function ForgotPassword() {
    const location = useLocation();

    const [email, setEmail] = useState("");
    const [fieldError, setFieldError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [sent, setSent] = useState(false);

    const handleSubmit = async (e: React.SubmitEvent) => {
        e.preventDefault();
        if (!email.trim()) {
            setFieldError("E-mail é obrigatório.");
            return;
        }

        try {
            setSubmitting(true);
            // O link do e-mail volta para /reset-password. O endereco precisa estar nas
            // Redirect URLs do Auth (local: config.jsonc; remoto: painel do Supabase).
            const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
                redirectTo: `${window.location.origin}/reset-password`,
            });

            if (error) {
                if (error.code === "email_address_invalid") {
                    setFieldError("E-mail inválido.");
                } else if (error.status === 429 || error.code === "over_email_send_rate_limit") {
                    toast.error("Muitas solicitações. Aguarde alguns minutos e tente de novo.");
                } else {
                    toast.error("Não foi possível enviar o link agora. Tente novamente.");
                }
                return;
            }

            // Mesma resposta exista a conta ou nao: a tela nao revela quais e-mails estao cadastrados.
            setSent(true);
        } finally {
            setSubmitting(false);
        }
    };

    if (sent) {
        return (
            <main className="auth" aria-label="Link enviado">
                <h1>Confira seu e-mail</h1>
                <p className="auth-text" role="status">
                    Se houver uma conta com <strong>{email.trim()}</strong>, enviamos um link para redefinir a senha.
                    Confira também a caixa de spam.
                </p>
                <Link to="/login" state={location.state} className="auth-link">Voltar para o login</Link>
            </main>
        );
    }

    return (
        <main className="auth" aria-label="Esqueci minha senha">
            <h1>Esqueci minha senha</h1>
            <p className="auth-text">Informe o e-mail da sua conta. Enviaremos um link para você criar uma senha nova.</p>

            <form onSubmit={handleSubmit} noValidate>
                <fieldset disabled={submitting}>
                    <div className="auth-group">
                        <label htmlFor="email">E-mail</label>
                        <input
                            id="email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => { setEmail(e.target.value); setFieldError(""); }}
                            aria-required="true"
                            aria-invalid={!!fieldError}
                            aria-describedby={fieldError ? "email-error" : undefined}
                        />
                        {fieldError && <span className="auth-error" id="email-error" role="alert">{fieldError}</span>}
                    </div>
                </fieldset>

                <footer className="auth-actions">
                    <button type="submit" disabled={submitting} aria-busy={submitting}>
                        {submitting ? (
                            <span className="btn-loading">
                                <ClipLoader color="#0f0f0f" size={16} />
                                Enviando...
                            </span>
                        ) : "Enviar link"}
                    </button>
                    <Link to="/login" state={location.state} className="auth-link">Voltar para o login</Link>
                </footer>
            </form>
        </main>
    );
}
