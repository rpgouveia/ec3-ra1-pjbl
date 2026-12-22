import { useEffect, useState } from "react";
import { ClipLoader } from "react-spinners";
import type { SpinnerProps } from "../types/spinner";
import "../styles/Spinner.css";

export default function Spinner({ message = "Carregando...", delay = 0 }: SpinnerProps) {
    const [visible, setVisible] = useState(delay === 0);

    useEffect(() => {
        if (delay === 0) return;
        const timer = setTimeout(() => setVisible(true), delay);
        return () => clearTimeout(timer);
    }, [delay]);

    if (!visible) return null;

    return (
        <div className="spinner-container">
            <ClipLoader color="#e0e0e0" size={40} />
            <span className="spinner-message">{message}</span>
        </div>
    );
}
