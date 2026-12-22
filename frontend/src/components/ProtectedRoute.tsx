import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import Spinner from "./Spinner";

// Conforto de uso, nao seguranca: quem tem o JS na mao pula esta checagem.
// Quem protege os dados e o RLS no banco.
export default function ProtectedRoute() {
    const { session, loading } = useAuth();
    const location = useLocation();

    if (loading) {
        // Sem sessao salva, a verificacao leva poucos ms: o spinner so aparece se demorar
        // (por exemplo, renovando um token expirado pela rede). Assim a tela nao pisca.
        return <main><Spinner message="Verificando sessão..." delay={300} /></main>;
    }

    if (!session) {
        // A origem vai no state do Router, nao na URL.
        return <Navigate to="/login" replace state={{ from: location }} />;
    }

    return <Outlet />;
}
