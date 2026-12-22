import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { ClipLoader } from "react-spinners";
import { supabase } from "../services/supabase";
import { useAuth } from "../hooks/useAuth";
import { getRedirectPath } from "../utils/redirect";
import Spinner from "../components/Spinner";
import "../styles/Auth.css";

// Igual ao "minimum_password_length" de supabase/config.jsonc.
// A regra que vale e a do servidor; esta so evita uma ida a rede.
const MIN_PASSWORD_LENGTH = 8;

const SIGNUP_ERRORS: Record<string, string> = {
    weak_password: `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    user_already_exists: "Este e-mail já está cadastrado. Tente entrar.",
    email_exists: "Este e-mail já está cadastrado. Tente entrar.",
    email_address_invalid: "E-mail inválido.",
    over_request_rate_limit: "Muitas tentativas. Aguarde e tente novamente.",
    over_email_send_rate_limit: "Muitas tentativas. Aguarde e tente novamente.",
    signup_disabled: "O cadastro está desativado no momento.",
};

export default function SignUp() {
    const { session, loading } = useAuth();
    const location = useLocation();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [checkEmail, setCheckEmail] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    if (loading) return <main className="auth"><Spinner message="Verificando sessão..." delay={300} /></main>;

    // Com a confirmacao de e-mail desligada, o signUp ja devolve a sessao e esta linha redireciona.
    if (session) return <Navigate to={getRedirectPath(location.state)} replace />;

    const validate = (): boolean => {
        const errors: Record<string, string> = {};
        if (!email.trim()) errors.email = "E-mail é obrigatório.";
        if (password.length < MIN_PASSWORD_LENGTH) {
            errors.password = `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
        }
        if (confirmPassword !== password) errors.confirmPassword = "As senhas não conferem.";
        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const clearError = (name: string) => setFieldErrors((p) => ({ ...p, [name]: "" }));

    const handleSubmit = async (e: React.SubmitEvent) => {
        e.preventDefault();
        if (!validate()) return;

        try {
            setSubmitting(true);
            const { data, error } = await supabase.auth.signUp({
                email: email.trim(),
                password,
            });

            if (error) {
                toast.error((error.code && SIGNUP_ERRORS[error.code]) || "Não foi possível criar a conta.");
                return;
            }

            // Sem sessao = confirmacao de e-mail ligada (padrao do projeto remoto).
            if (!data.session) setCheckEmail(true);
        } finally {
            setSubmitting(false);
        }
    };

    if (checkEmail) {
        return (
            <main className="auth" aria-label="Confirme seu e-mail">
                <h1>Confira seu e-mail</h1>
                <p className="auth-text" role="status">
                    Enviamos um link de confirmação para <strong>{email.trim()}</strong>.
                    Depois de confirmar, é só entrar.
                </p>
                <Link to="/login" state={location.state} className="auth-link">Ir para o login</Link>
            </main>
        );
    }

    return (
        <main className="auth" aria-label="Criar conta">
            <h1>Criar conta</h1>

            <form onSubmit={handleSubmit} noValidate>
                <fieldset disabled={submitting}>
                    <div className="auth-group">
                        <label htmlFor="email">E-mail</label>
                        <input
                            id="email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => { setEmail(e.target.value); clearError("email"); }}
                            aria-required="true"
                            aria-invalid={!!fieldErrors.email}
                            aria-describedby={fieldErrors.email ? "email-error" : undefined}
                        />
                        {fieldErrors.email && <span className="auth-error" id="email-error" role="alert">{fieldErrors.email}</span>}
                    </div>

                    <div className="auth-group">
                        <label htmlFor="password">Senha</label>
                        <input
                            id="password"
                            type="password"
                            autoComplete="new-password"
                            minLength={MIN_PASSWORD_LENGTH}
                            value={password}
                            onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
                            aria-required="true"
                            aria-invalid={!!fieldErrors.password}
                            aria-describedby={fieldErrors.password ? "password-hint password-error" : "password-hint"}
                        />
                        <span className="auth-hint" id="password-hint">Mínimo de {MIN_PASSWORD_LENGTH} caracteres.</span>
                        {fieldErrors.password && <span className="auth-error" id="password-error" role="alert">{fieldErrors.password}</span>}
                    </div>

                    <div className="auth-group">
                        <label htmlFor="confirmPassword">Confirmar senha</label>
                        <input
                            id="confirmPassword"
                            type="password"
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => { setConfirmPassword(e.target.value); clearError("confirmPassword"); }}
                            aria-required="true"
                            aria-invalid={!!fieldErrors.confirmPassword}
                            aria-describedby={fieldErrors.confirmPassword ? "confirm-error" : undefined}
                        />
                        {fieldErrors.confirmPassword && <span className="auth-error" id="confirm-error" role="alert">{fieldErrors.confirmPassword}</span>}
                    </div>
                </fieldset>

                <footer className="auth-actions">
                    <button type="submit" disabled={submitting} aria-busy={submitting}>
                        {submitting ? (
                            <span className="btn-loading">
                                <ClipLoader color="#0f0f0f" size={16} />
                                Criando...
                            </span>
                        ) : "Criar conta"}
                    </button>
                    <Link to="/login" state={location.state} className="auth-link">Já tenho conta</Link>
                </footer>
            </form>
        </main>
    );
}
