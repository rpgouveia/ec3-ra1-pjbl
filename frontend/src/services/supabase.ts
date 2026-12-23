import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database.types";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    throw new Error(
        "Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY em frontend/.env.local (veja .env.example).",
    );
}

// Use apenas a chave publishable: tudo que comeca com VITE_ vai para o navegador.
// Quem protege os dados sao o GRANT e o RLS do banco, nao esta chave.
// <Database> vem de "npm run gen:types": as consultas passam a conhecer colunas e tipos.
export const supabase = createClient<Database>(supabaseUrl, supabaseKey);
