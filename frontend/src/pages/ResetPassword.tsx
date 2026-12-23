import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { ClipLoader } from "react-spinners";
import { isAuthWeakPasswordError } from "@supabase/supabase-js";
import { supabase } from "../services/supabase";
import { useAuth } from "../hooks/useAuth";
import { PASSWORD_HINT, PASSWORD_MIN_LENGTH, validatePassword, weakPasswordMessage } from "../utils/password";
import Spinner from "../components/Spinner";
import "../styles/Auth.css";

// Erros do updateUser que a tela explica. Os outros caem na mensagem generica.
const RESET_ERRORS: Record<string, string> = {
    same_password: "A nova senha precisa ser diferente da atual.",
    // Sessao comum (sem link de recuperacao): o servidor exige a senha atual.
    current_password_required: "Para redefinir a senha, use o link enviado por e-mail.",
    reauthentication_needed: "Por segurança, peça um novo link de redefinição.",
    session_not_found: "O link expirou. Peça um novo link de redefinição.",
};

export default function ResetPassword() {
    // O link do e-mail cria uma sessao de recuperacao assim que o app carrega.
    // A tela depende da sessao (sempre entregue pelo INITIAL_SESSION), e nao do evento
    // PASSWORD_RECOVERY, que pode acontecer antes de o AuthProvider se inscrever.
    const { session, loading } = useAuth();
    const navigate = useNavigate();

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    if (loading) return <main className="auth"><Spinner message="Verificando link..." delay={300} /></main>;

    if (!session) {
        return (
            <main className="auth" aria-label="Link inválido">
                <h1>Link inválido ou expirado</h1>
                <p className="auth-text">O link de redefinição não é mais válido. Peça um novo para continuar.</p>
                <Link to="/forgot-password" className="auth-link">Pedir um novo link</Link>
            </main>
        );
    }

    const validate = (): boolean => {
        const errors: Record<string, string> = {};
        const passwordError = validatePassword(password);
        if (passwordError) errors.password = passwordError;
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
            const { error } = await supabase.auth.updateUser({ password });

            if (error) {
                if (isAuthWeakPasswordError(error)) {
                    toast.error(weakPasswordMessage(error.reasons));
                } else {
                    toast.error((error.code && RESET_ERRORS[error.code]) || "Não foi possível alterar a senha.");
                }
                return;
            }

            toast.success("Senha alterada com sucesso!");
            navigate("/books", { replace: true });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="auth" aria-label="Criar nova senha">
            <h1>Criar nova senha</h1>

            <form onSubmit={handleSubmit} noValidate>
                <fieldset disabled={submitting}>
                    <div className="auth-group">
                        <label htmlFor="password">Nova senha</label>
                        <input
                            id="password"
                            type="password"
                            autoComplete="new-password"
                            minLength={PASSWORD_MIN_LENGTH}
                            value={password}
                            onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
                            aria-required="true"
                            aria-invalid={!!fieldErrors.password}
                            aria-describedby={fieldErrors.password ? "password-hint password-error" : "password-hint"}
                        />
                        <span className="auth-hint" id="password-hint">{PASSWORD_HINT}</span>
                        {fieldErrors.password && <span className="auth-error" id="password-error" role="alert">{fieldErrors.password}</span>}
                    </div>

                    <div className="auth-group">
                        <label htmlFor="confirmPassword">Confirmar nova senha</label>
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
                                Salvando...
                            </span>
                        ) : "Salvar nova senha"}
                    </button>
                </footer>
            </form>
        </main>
    );
}
