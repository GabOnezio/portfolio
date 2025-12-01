import { useEffect, useMemo, useState } from "react";

interface AnimatedHeroStickerProps {
    frames: string[];
    alt: string;
    className?: string;
    frameDurationMs?: number;
}

const preloadImage = (src: string) => {
    const image = new Image();
    image.src = src;
};

const AnimatedHeroSticker = ({
    frames,
    alt,
    className,
    frameDurationMs = 220,
}: AnimatedHeroStickerProps) => {
    const orderedFrames = useMemo(
        () => frames.filter(Boolean),
        [frames],
    );
    const [frameIndex, setFrameIndex] = useState(0);

    useEffect(() => {
        orderedFrames.forEach((src) => preloadImage(src));
    }, [orderedFrames]);

    useEffect(() => {
        if (orderedFrames.length <= 1) {
            return undefined;
        }
        const id = window.setInterval(() => {
            setFrameIndex((prev) => (prev + 1) % orderedFrames.length);
        }, frameDurationMs);

        return () => {
            window.clearInterval(id);
        };
    }, [orderedFrames, frameDurationMs]);

    const currentSrc = orderedFrames[frameIndex] ?? orderedFrames[0] ?? "";

    return (
        <img
            src={currentSrc}
            alt={alt}
            className={className}
            loading="eager"
            aria-live="off"
        />
    );
};

export default AnimatedHeroSticker;
