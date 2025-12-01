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
    return (
        <div className="app">
            <InteractiveGridBackground />
            <FerrysCrabRaid />
            <VisionShroudOverlay />

            <main
                className="hero hero-standalone"
                aria-label="Ilustração Mecoding in Space"
            >
                <div className="hero-visual">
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
