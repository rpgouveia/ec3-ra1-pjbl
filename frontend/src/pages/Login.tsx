import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { ClipLoader } from "react-spinners";
import { isAuthApiError } from "@supabase/supabase-js";
import { supabase } from "../services/supabase";
import { useAuth } from "../hooks/useAuth";
import { getRedirectPath } from "../utils/redirect";
import Spinner from "../components/Spinner";
import "../styles/Auth.css";

export default function Login() {
    const { session, loading } = useAuth();
    const location = useLocation();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    if (loading) return <main className="auth"><Spinner message="Verificando sessão..." delay={300} /></main>;

    // Depois do login, o onAuthStateChange atualiza a sessao e esta linha redireciona.
    if (session) return <Navigate to={getRedirectPath(location.state)} replace />;

    const validate = (): boolean => {
        const errors: Record<string, string> = {};
        if (!email.trim()) errors.email = "E-mail é obrigatório.";
        if (!password) errors.password = "Senha é obrigatória.";
        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e: React.SubmitEvent) => {
        e.preventDefault();
        if (!validate()) return;

        try {
            setSubmitting(true);
            const { error } = await supabase.auth.signInWithPassword({
                email: email.trim(),
                password,
            });

            if (error) {
                // Credencial errada: mensagem unica, sem dizer se o e-mail existe.
                // Rede, limite de tentativas ou erro do servidor nao revelam nada sobre a conta.
                const isCredentialError =
                    isAuthApiError(error) && error.status < 500 && error.status !== 429;
                toast.error(
                    isCredentialError
                        ? "E-mail ou senha inválidos"
                        : "Não foi possível entrar agora. Tente novamente.",
                );
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="auth" aria-label="Entrar">
            <h1>Entrar</h1>

            <form onSubmit={handleSubmit} noValidate>
                <fieldset disabled={submitting}>
                    <div className="auth-group">
                        <label htmlFor="email">E-mail</label>
                        <input
                            id="email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => { setEmail(e.target.value); setFieldErrors((p) => ({ ...p, email: "" })); }}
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
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => { setPassword(e.target.value); setFieldErrors((p) => ({ ...p, password: "" })); }}
                            aria-required="true"
                            aria-invalid={!!fieldErrors.password}
                            aria-describedby={fieldErrors.password ? "password-error" : undefined}
                        />
                        {fieldErrors.password && <span className="auth-error" id="password-error" role="alert">{fieldErrors.password}</span>}
                    </div>
                </fieldset>

                <footer className="auth-actions">
                    <button type="submit" disabled={submitting} aria-busy={submitting}>
                        {submitting ? (
                            <span className="btn-loading">
                                <ClipLoader color="#0f0f0f" size={16} />
                                Entrando...
                            </span>
                        ) : "Entrar"}
                    </button>
                    {/* Repassa o state para o cadastro voltar a mesma pagina de origem */}
                    <Link to="/signup" state={location.state} className="auth-link">Criar conta</Link>
                </footer>
            </form>

            <p className="auth-extra">
                <Link to="/forgot-password" state={location.state} className="auth-link">Esqueci minha senha</Link>
            </p>
        </main>
    );
}
