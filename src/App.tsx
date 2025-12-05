import { useEffect, useRef, useState } from "react";
import AnimatedHeroSticker from "./components/AnimatedHeroSticker";
import InteractiveGridBackground from "./components/InteractiveGridBackground";
import FloatingFerrysSticker from "./components/FloatingFerrysSticker";
import FerrysCrabRaid from "./components/FerrysCrabRaid";
import VisionShroudOverlay from "./components/VisionShroudOverlay";
import "./App.css";

const HERO_FRAMES = [
    "/Mecodinginspace_eye_opened_finger_coding.png",
    "/Mecodinginspace_eye_opened.png",
    "/Mecodinginspace_eye_super_opened_finger_coding.png",
    "/Mecodinginspace_eye_super_opened_finger_light_eye1.png",
    "/Mecodinginspace_eye_super_opened_finger_light_eye2.png",
    "/Mecodinginspace_eye_super_opened_finger_light_eye3.png",
    "/Mecodinginspace_eye_super_opened_finger.png",
    "/Mecodinginspace.png",
];

function App() {
    const [isDarkTheme, setIsDarkTheme] = useState(true);
    const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
    const pulseRafRef = useRef<number | null>(null);

    useEffect(() => {
        const btn = toggleBtnRef.current;
        if (!btn) return;

        const animate = (timestamp: number) => {
            const rect = btn.getBoundingClientRect();
            const x = rect.left + rect.width / 2 + window.scrollX;
            const y = rect.top + rect.height / 2 + window.scrollY;

            const baseRadius = isDarkTheme ? 125 : 40; // sol (claro) ilumina mais, lua menos
            const amplitude = isDarkTheme ? 45 : 15;   // variação sem chegar a zero
            const speed = 0.003; // oscilação suave
            const pulse = 0.5 + 0.5 * Math.sin(timestamp * speed);
            const radius = baseRadius + amplitude * pulse;

            window.dispatchEvent(
                new CustomEvent("grid:reveal-spot", {
                    detail: { x, y, radius },
                }),
            );

            window.dispatchEvent(
                new CustomEvent("grid:brush-stroke", {
                    detail: { x, y, strength: 1, radius },
                }),
            );

            pulseRafRef.current = requestAnimationFrame(animate);
        };

        pulseRafRef.current = requestAnimationFrame(animate);

        return () => {
            if (pulseRafRef.current) {
                cancelAnimationFrame(pulseRafRef.current);
            }
        };
    }, [isDarkTheme]);

    const toggleTheme = () => {
        setIsDarkTheme((prev) => !prev);
    };

    return (
        <div className={`app ${isDarkTheme ? "theme-dark" : "theme-light"}`}>
            <button
                ref={toggleBtnRef}
                className="theme-toggle-btn"
                onClick={toggleTheme}
                aria-label={isDarkTheme ? "Ativar tema claro" : "Ativar tema escuro"}
            >
                <img
                    src={isDarkTheme ? "/day_theme_website.png" : "/night_theme_website.png"}
                    alt={isDarkTheme ? "Ícone de dia" : "Ícone de noite"}
                    className="theme-icon"
                />
            </button>
            <InteractiveGridBackground isDarkTheme={isDarkTheme} />
            <FerrysCrabRaid />
            <VisionShroudOverlay isDarkTheme={isDarkTheme} />

            <main
                className="hero hero-standalone"
                aria-label="Ilustração Mecoding in Space"
            >
                <div className="hero-visual">
                    <img
                        src="/Floor.png"
                        alt="Chão holográfico"
                        aria-hidden="true"
                        className="hero-floor"
                    />
                    <div className="hero-sticker-wrapper">
                        <AnimatedHeroSticker
                            frames={HERO_FRAMES}
                            alt="Pessoa programando em um cenário espacial"
                            className="hero-sticker"
                            frameDurationMs={260}
                        />
                        <img
                            src="/hatch_nataline_me_portfolio.png"
                            alt="Touca natalina"
                            aria-hidden="true"
                            className="hero-santa-hat"
                        />
                    </div>
                </div>

                <aside className="hero-hologram" aria-hidden="true">
                    <FloatingFerrysSticker />
                </aside>

            </main>
        </div>
    );
}

export default App;
