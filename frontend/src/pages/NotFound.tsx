import { Link } from "react-router-dom";
import "../styles/Home.css";

// Rota "*": qualquer endereco que nenhuma outra rota atendeu.
export default function NotFound() {
    return (
        <main className="home" aria-label="Página não encontrada">
            <h1 className="home-title">Página não encontrada</h1>
            <p className="home-description">O endereço que você abriu não existe ou foi removido.</p>
            <Link to="/" className="home-button">Voltar para o início</Link>
        </main>
    );
}
