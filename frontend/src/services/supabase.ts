import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    throw new Error(
        "Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY em frontend/.env.local (veja .env.example).",
    );
}

// Use apenas a chave publishable: tudo que comeca com VITE_ vai para o navegador.
// Quem protege os dados sao o GRANT e o RLS do banco, nao esta chave.
export const supabase = createClient(supabaseUrl, supabaseKey);
