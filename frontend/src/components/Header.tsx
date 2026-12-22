import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { supabase } from "../services/supabase";
import { useAuth } from "../hooks/useAuth";
import "../styles/Header.css";

export default function Header() {
    const { user, loading } = useAuth();
    const navigate = useNavigate();

    const handleSignOut = async () => {
        // "local" encerra so esta sessao; o padrao "global" derrubaria todos os dispositivos.
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) {
            toast.error("Erro ao sair.");
            return;
        }
        navigate("/", { replace: true });
    };

    return (
        <header className="header">
            <Link to="/" className="header-logo" aria-label="Ir para página inicial">RPG Shelf</Link>
            {!loading && (
                <nav aria-label="Navegação principal">
                    {user ? (
                        <>
                            <Link to="/books">Estante</Link>
                            <Link to="/books/new">Cadastrar Livro</Link>
                            <span className="header-user" title={user.email}>{user.email}</span>
                            <button type="button" className="header-signout" onClick={handleSignOut}>
                                Sair
                            </button>
                        </>
                    ) : (
                        <>
                            <Link to="/login">Entrar</Link>
                            <Link to="/signup">Criar conta</Link>
                        </>
                    )}
                </nav>
            )}
        </header>
    );
}
