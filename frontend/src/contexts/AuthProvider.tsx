import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../services/supabase";
import { AuthContext } from "./AuthContext";

export default function AuthProvider({ children }: { children: ReactNode }) {
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Fonte unica da sessao. O primeiro evento e INITIAL_SESSION, com a sessao
        // salva no navegador (ou null). Depois vem SIGNED_IN, SIGNED_OUT e TOKEN_REFRESHED.
        // O callback precisa ser sincrono: um await de chamada ao Supabase aqui dentro
        // espera a mesma trava interna do cliente e pode travar o app.
        const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
            setSession(newSession);
            if (event === "INITIAL_SESSION") {
                setLoading(false);
            }
        });

        return () => data.subscription.unsubscribe();
    }, []);

    return (
        <AuthContext.Provider value={{ session, user: session?.user ?? null, loading }}>
            {children}
        </AuthContext.Provider>
    );
}
