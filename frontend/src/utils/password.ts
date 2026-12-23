// Igual ao Supabase Auth ("minimum_password_length" e "password_requirements" em
// supabase/config.jsonc e no painel do projeto remoto): minimo de 10, com letras e numeros.
// A regra que vale e a do servidor; esta so evita uma ida a rede e explica o que falta.
export const PASSWORD_MIN_LENGTH = 10;

export const PASSWORD_HINT = `Mínimo de ${PASSWORD_MIN_LENGTH} caracteres, com letras (a–z) e números.`;

const LENGTH_MESSAGE = `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`;
const CHARACTERS_MESSAGE = "A senha precisa ter letras (a–z) e números.";

// O servidor so conta como letra A-Z e a-z (sem acentos). Usar a mesma definicao evita
// aceitar aqui uma senha que o servidor recusaria.
export function validatePassword(password: string): string | null {
    if (password.length < PASSWORD_MIN_LENGTH) return LENGTH_MESSAGE;
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return CHARACTERS_MESSAGE;
    return null;
}

// Mensagem para o erro weak_password do servidor, a partir dos motivos que ele devolve.
export function weakPasswordMessage(reasons: readonly string[] = []): string {
    if (reasons.includes("length")) return LENGTH_MESSAGE;
    if (reasons.includes("characters")) return CHARACTERS_MESSAGE;
    return `A senha é fraca. ${PASSWORD_HINT}`;
}
