import { type CSSProperties, useEffect, useMemo, useRef } from "react";

const texturePaths = {
    color: "/textures_ferrys/Ferrys Red Draw Cartoon Chalk Handle Kid Grain Design.png",
    normal: "/textures_ferrys/Ferrys Red Draw Cartoon Chalk Handle Kid Grain Design (2).png",
    displacement: "/textures_ferrys/Ferrys Red Draw Cartoon Chalk Handle Kid Grain Design (3).png",
    ao: "/textures_ferrys/Ferrys Red Draw Cartoon Chalk Handle Kid Grain Design (4).png",
    alpha: "/textures_ferrys/Ferrys Red Draw Cartoon Chalk Handle Kid Grain Design (5).png",
} as const;

const FerrysTiltSticker = () => {
    const cardRef = useRef<HTMLDivElement | null>(null);
    const layers = useMemo(
        () => [
            {
                key: "color",
                src: texturePaths.color,
                className: "ferrys-tilt-layer-base",
                depth: 32,
            },
            {
                key: "normal",
                src: texturePaths.normal,
                className: "ferrys-tilt-layer-normal",
                depth: 38,
            },
            {
                key: "displacement",
                src: texturePaths.displacement,
                className: "ferrys-tilt-layer-depth",
                depth: 42,
            },
            {
                key: "ao",
                src: texturePaths.ao,
                className: "ferrys-tilt-layer-ao",
                depth: 36,
            },
            {
                key: "alpha",
                src: texturePaths.alpha,
                className: "ferrys-tilt-layer-alpha",
                depth: 40,
            },
        ],
        [],
    );

    useEffect(() => {
        const card = cardRef.current;
        if (!card) {
            return undefined;
        }

        const resetTilt = () => {
            card.style.setProperty("--tilt-x", "0deg");
            card.style.setProperty("--tilt-y", "0deg");
            card.style.setProperty("--glint-x", "50%");
            card.style.setProperty("--glint-y", "50%");
        };

        const handleMove = (event: PointerEvent) => {
            const rect = card.getBoundingClientRect();
            const offsetX = event.clientX - rect.left;
            const offsetY = event.clientY - rect.top;
            const percentX = offsetX / rect.width - 0.5;
            const percentY = offsetY / rect.height - 0.5;

            const tiltX = percentY * -10;
            const tiltY = percentX * 10;

            card.style.setProperty("--tilt-x", `${tiltX}deg`);
            card.style.setProperty("--tilt-y", `${tiltY}deg`);
            card.style.setProperty("--glint-x", `${offsetX}px`);
            card.style.setProperty("--glint-y", `${offsetY}px`);
        };

        card.addEventListener("pointermove", handleMove);
        card.addEventListener("pointerleave", resetTilt);
        resetTilt();

        return () => {
            card.removeEventListener("pointermove", handleMove);
            card.removeEventListener("pointerleave", resetTilt);
        };
    }, []);

    return (
        <div className="ferrys-tilt-shell" aria-hidden="true">
            <div ref={cardRef} className="ferrys-tilt-card">
                {layers.map((layer) => (
                    <img
                        key={layer.key}
                        src={layer.src}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className={`ferrys-tilt-layer ${layer.className}`}
                        style={{
                            "--layer-depth": `${layer.depth}px`,
                        } as CSSProperties}
                    />
                ))}
                <div className="ferrys-tilt-glint" />
            </div>
        </div>
    );
};

export default FerrysTiltSticker;
