import { useEffect, useRef } from "react";

const BRUSH_RADIUS = 50;
const BRUSH_MAX_LIFE = 1600; // ms
const EXPLOSION_RADIUS = 140;
const EXPLOSION_MAX_LIFE = 900;

interface Stroke {
    x: number;
    y: number;
    radius: number;
    life: number;
    maxLife: number;
}

interface VisionShroudOverlayProps {
    isDarkTheme?: boolean;
}

const VisionShroudOverlay = ({ isDarkTheme = true }: VisionShroudOverlayProps) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
    const strokesRef = useRef<Stroke[]>([]);
    const rafRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number | null>(null);
    const dimsRef = useRef({ width: 0, height: 0 });
    const themeRef = useRef<boolean>(isDarkTheme);

    useEffect(() => {
        themeRef.current = isDarkTheme;
    }, [isDarkTheme]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return undefined;
        }
        const ctx = canvas.getContext("2d");
        if (!ctx) {
            return undefined;
        }
        ctxRef.current = ctx;

        const updateSize = () => {
            const doc = document.documentElement;
            const body = document.body;
            const width = Math.max(
                window.innerWidth,
                doc.scrollWidth,
                doc.clientWidth,
                body.scrollWidth,
            );
            const height = Math.max(
                window.innerHeight,
                doc.scrollHeight,
                doc.clientHeight,
                body.scrollHeight ?? doc.clientHeight,
            );
            const ratio = window.devicePixelRatio || 1;
            canvas.width = width * ratio;
            canvas.height = height * ratio;
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.scale(ratio, ratio);
            dimsRef.current = { width, height };
        };

        const addStroke = (x: number, y: number, radius: number, maxLife: number) => {
            strokesRef.current.push({ x, y, radius, life: 0, maxLife });
        };

        const handleBrushStroke = (event: Event) => {
            const custom = event as CustomEvent<{
                x?: number;
                y?: number;
                strength?: number;
                radius?: number;
            }>;
            const { x, y, strength = 1, radius } = custom.detail ?? {};
            if (typeof x !== "number" || typeof y !== "number") {
                return;
            }
            const baseRadius = radius ?? BRUSH_RADIUS;
            const scale = 0.75 + 0.35 * Math.min(1, Math.max(0, strength));
            addStroke(x, y, baseRadius * scale, BRUSH_MAX_LIFE);
        };

        const handleExplosion = (event: Event) => {
            const custom = event as CustomEvent<{ x?: number; y?: number }>;
            const { x, y } = custom.detail ?? {};
            if (typeof x !== "number" || typeof y !== "number") {
                return;
            }
            addStroke(x, y, EXPLOSION_RADIUS, EXPLOSION_MAX_LIFE);
        };

        const draw = (timestamp: number) => {
            rafRef.current = requestAnimationFrame(draw);
            const ctxCurrent = ctxRef.current;
            if (!ctxCurrent) {
                return;
            }
            const { width, height } = dimsRef.current;
            if (!width || !height) {
                return;
            }
            const prev = lastTimeRef.current ?? timestamp;
            const delta = timestamp - prev;
            lastTimeRef.current = timestamp;

            ctxCurrent.globalCompositeOperation = "source-over";
            ctxCurrent.clearRect(0, 0, width, height);
            const shroudColor = themeRef.current
                ? "rgba(2, 4, 12, 0.92)"
                : "rgba(255, 255, 255, 0.92)";
            ctxCurrent.fillStyle = shroudColor;
            ctxCurrent.fillRect(0, 0, width, height);

            ctxCurrent.globalCompositeOperation = "destination-out";

            const strokes = strokesRef.current;
            for (const stroke of strokes) {
                stroke.life += delta;
                const remaining = 1 - stroke.life / stroke.maxLife;
                if (remaining <= 0) {
                    continue;
                }
                const outerRadius = stroke.radius * (1 + 0.2 * (1 - remaining));
                const innerRadius = outerRadius * 0.25;
                const gradient = ctxCurrent.createRadialGradient(
                    stroke.x,
                    stroke.y,
                    innerRadius,
                    stroke.x,
                    stroke.y,
                    outerRadius,
                );
                gradient.addColorStop(0, `rgba(0, 0, 0, ${0.9 * remaining})`);
                gradient.addColorStop(0.5, `rgba(0, 0, 0, ${0.5 * remaining})`);
                gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
                ctxCurrent.fillStyle = gradient;
                ctxCurrent.beginPath();
                ctxCurrent.arc(stroke.x, stroke.y, outerRadius, 0, Math.PI * 2);
                ctxCurrent.fill();
            }

            ctxCurrent.globalCompositeOperation = "source-over";
            strokesRef.current = strokes.filter((stroke) => stroke.life < stroke.maxLife);
        };

        updateSize();
        window.addEventListener("resize", updateSize);
        window.addEventListener("grid:brush-stroke", handleBrushStroke as EventListener);
        window.addEventListener("grid:explosion", handleExplosion as EventListener);
        rafRef.current = requestAnimationFrame(draw);

        return () => {
            if (rafRef.current) {
                cancelAnimationFrame(rafRef.current);
            }
            window.removeEventListener("resize", updateSize);
            window.removeEventListener(
                "grid:brush-stroke",
                handleBrushStroke as EventListener,
            );
            window.removeEventListener("grid:explosion", handleExplosion as EventListener);
        };
    }, []);

    return <canvas ref={canvasRef} className="vision-shroud" aria-hidden="true" />;
};

export default VisionShroudOverlay;
