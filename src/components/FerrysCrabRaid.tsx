import { useEffect, useRef, useState } from "react";

const FERRY_IMAGE = "/Ferrys_fix_bugs_and_leaks.png";
const BUG_IMAGE = "/pace Invaders Transparent Background.png";

const MAX_FERRYS = 4;
const RENDER_INTERVAL_MS = 1000 / 30;
const TARGET_TIMEOUT_MS = 10000;
const MIN_SPAWN_MS = 6000;
const MAX_SPAWN_MS = 10000;
const CARRIED_BUG_SIZE = 42;

interface BugTarget {
    id: string;
    x: number;
    y: number;
    assignedTo: string | null;
    lastSeen: number;
}

interface CarryingBug {
    id: string;
    offsetX: number;
    offsetY: number;
    rotation: number;
    spin: number;
    size: number;
}

interface Ferry {
    id: string;
    x: number;
    y: number;
    rotation: number;
    speed: number;
    dragSpeed: number;
    targetId: string | null;
    state: "hunting" | "dragging" | "escaping";
    exitX: number;
    exitY: number;
    headingX: number;
    headingY: number;
    size: number;
    carrying?: CarryingBug;
    remove?: boolean;
}

interface RenderFerry {
    id: string;
    x: number;
    y: number;
    rotation: number;
    size: number;
    state: Ferry["state"];
    carrying?: {
        id: string;
        x: number;
        y: number;
        rotation: number;
        size: number;
    };
}

type ShipSnapshot = Array<{
    id: string;
    x: number;
    y: number;
}>;

const randomBetween = (min: number, max: number) => Math.random() * (max - min) + min;
const isOffscreen = (x: number, y: number, width: number, height: number, margin = 220) =>
    x < -margin || x > width + margin || y < -margin || y > height + margin;

const FerrysCrabRaid = () => {
    const [renderFerrys, setRenderFerrys] = useState<RenderFerry[]>([]);

    const dimsRef = useRef({ width: 0, height: 0 });
    const ferrysRef = useRef<Ferry[]>([]);
    const bugsRef = useRef<Map<string, BugTarget>>(new Map());
    const ferryCounterRef = useRef(0);
    const rafRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number | null>(null);
    const spawnTimerRef = useRef(0);
    const nextSpawnAtRef = useRef<number>(MIN_SPAWN_MS + Math.random() * (MAX_SPAWN_MS - MIN_SPAWN_MS));
    const renderAccumulatorRef = useRef(0);

    useEffect(() => {
        if (typeof window === "undefined") {
            return undefined;
        }

        const updateViewport = () => {
            dimsRef.current = {
                width: window.innerWidth,
                height: window.innerHeight,
            };
        };

        const handleSnapshot = (event: Event) => {
            const custom = event as CustomEvent<ShipSnapshot>;
            const detail = custom.detail ?? [];
            const now = performance.now();
            const incomingIds = new Set(detail.map((ship) => ship.id));
            const map = bugsRef.current;

            detail.forEach((ship) => {
                const existing = map.get(ship.id);
                if (existing) {
                    existing.x = ship.x;
                    existing.y = ship.y;
                    existing.lastSeen = now;
                } else {
                    map.set(ship.id, {
                        id: ship.id,
                        x: ship.x,
                        y: ship.y,
                        assignedTo: null,
                        lastSeen: now,
                    });
                }
            });

            for (const [id, bug] of map) {
                if (!incomingIds.has(id) && !bug.assignedTo) {
                    map.delete(id);
                }
            }
        };

        const requestShipRemoval = (shipId: string) => {
            window.dispatchEvent(
                new CustomEvent("grid:removeShip", { detail: { id: shipId } }),
            );
        };

        const detachBug = (bugId: string) => {
            const bug = bugsRef.current.get(bugId);
            if (bug) {
                bug.assignedTo = null;
                bugsRef.current.delete(bugId);
            }
        };

        const releaseCurrentTarget = (ferry: Ferry) => {
            if (!ferry.targetId) {
                return;
            }
            const bug = bugsRef.current.get(ferry.targetId);
            if (bug && bug.assignedTo === ferry.id) {
                bug.assignedTo = null;
            }
            ferry.targetId = null;
        };

        const claimBugForFerry = (ferry: Ferry, bug: BugTarget) => {
            if (bug.assignedTo && bug.assignedTo !== ferry.id) {
                return false;
            }
            releaseCurrentTarget(ferry);
            ferry.targetId = bug.id;
            bug.assignedTo = ferry.id;
            return true;
        };

        const findNearestBug = (
            x: number,
            y: number,
            ferryId?: string,
        ): { bug: BugTarget | null; distance: number } => {
            let nearest: BugTarget | null = null;
            let bestDist = Number.POSITIVE_INFINITY;
            for (const bug of bugsRef.current.values()) {
                if (bug.assignedTo && bug.assignedTo !== ferryId) {
                    continue;
                }
                const dist = Math.hypot(bug.x - x, bug.y - y);
                if (dist < bestDist) {
                    bestDist = dist;
                    nearest = bug;
                }
            }
            return { bug: nearest, distance: bestDist };
        };

        const planEscapeVector = (ferry: Ferry) => {
            const { width, height } = dimsRef.current;
            const exitMargin = 260;
            const edge = Math.floor(Math.random() * 4);

            if (edge === 0) {
                ferry.exitX = -exitMargin;
                ferry.exitY = randomBetween(0, height);
            } else if (edge === 1) {
                ferry.exitX = width + exitMargin;
                ferry.exitY = randomBetween(0, height);
            } else if (edge === 2) {
                ferry.exitX = randomBetween(0, width);
                ferry.exitY = -exitMargin;
            } else {
                ferry.exitX = randomBetween(0, width);
                ferry.exitY = height + exitMargin;
            }

            const dx = ferry.exitX - ferry.x;
            const dy = ferry.exitY - ferry.y;
            const dist = Math.hypot(dx, dy) || 1;
            ferry.headingX = dx / dist;
            ferry.headingY = dy / dist;
            ferry.rotation = Math.atan2(ferry.headingY, ferry.headingX);
        };

        const spawnFerryForBug = (bug: BugTarget) => {
            const { width, height } = dimsRef.current;
            const margin = 200;
            const side = Math.floor(Math.random() * 4);
            let x = randomBetween(0, width);
            let y = randomBetween(0, height);

            if (side === 0) {
                x = -margin;
            } else if (side === 1) {
                x = width + margin;
            } else if (side === 2) {
                y = -margin;
            } else {
                y = height + margin;
            }

            const id = `ferry-${String(ferryCounterRef.current + 1).padStart(2, "0")}`;
            ferryCounterRef.current += 1;

            const ferry: Ferry = {
                id,
                x,
                y,
                rotation: 0,
                speed: randomBetween(32, 44),
                dragSpeed: randomBetween(46, 60),
                targetId: bug.id,
                state: "hunting",
                exitX: 0,
                exitY: 0,
                headingX: 0,
                headingY: 0,
                size: randomBetween(60, 88),
            };

            ferrysRef.current.push(ferry);
            bug.assignedTo = ferry.id;
        };

        const attemptSpawnFerry = () => {
            if (ferrysRef.current.length >= MAX_FERRYS) {
                return;
            }
            const availableBug = Array.from(bugsRef.current.values()).find(
                (bug) => !bug.assignedTo,
            );
            if (!availableBug) {
                return;
            }
            spawnFerryForBug(availableBug);
        };

        const captureBug = (ferry: Ferry, bug: BugTarget) => {
            detachBug(bug.id);
            requestShipRemoval(bug.id);
            planEscapeVector(ferry);
            ferry.state = "dragging";
            ferry.carrying = {
                id: bug.id,
                offsetX: randomBetween(-6, 6),
                offsetY: randomBetween(-6, 6),
                rotation: 0,
                spin: (Math.random() > 0.5 ? 1 : -1) * randomBetween(0.2, 0.6),
                size: CARRIED_BUG_SIZE,
            };
        };

        const abandonBug = (ferry: Ferry) => {
            releaseCurrentTarget(ferry);
            ferry.state = "escaping";
            planEscapeVector(ferry);
        };

        const tick = (timestamp: number) => {
            rafRef.current = window.requestAnimationFrame(tick);
            const last = lastTimeRef.current ?? timestamp;
            const delta = timestamp - last;
            const deltaSeconds = delta / 1000;
            lastTimeRef.current = timestamp;

            spawnTimerRef.current += delta;
            if (spawnTimerRef.current >= nextSpawnAtRef.current) {
                attemptSpawnFerry();
                spawnTimerRef.current = 0;
                nextSpawnAtRef.current = MIN_SPAWN_MS + Math.random() * (MAX_SPAWN_MS - MIN_SPAWN_MS);
            }

            const { width, height } = dimsRef.current;
            const ferrys = ferrysRef.current;

            for (const ferry of ferrys) {
                if (ferry.carrying) {
                    ferry.carrying.rotation += ferry.carrying.spin * deltaSeconds;
                }

                if (ferry.state === "hunting") {
                    const { bug: nearestBug } = findNearestBug(
                        ferry.x,
                        ferry.y,
                        ferry.id,
                    );
                    if (!nearestBug || timestamp - nearestBug.lastSeen > TARGET_TIMEOUT_MS) {
                        abandonBug(ferry);
                        continue;
                    }

                    if (!ferry.targetId || ferry.targetId !== nearestBug.id) {
                        claimBugForFerry(ferry, nearestBug);
                    }

                    const dx = nearestBug.x - ferry.x;
                    const dy = nearestBug.y - ferry.y;
                    const dist = Math.hypot(dx, dy) || 1;
                    ferry.headingX = dx / dist;
                    ferry.headingY = dy / dist;
                    ferry.rotation = Math.atan2(ferry.headingY, ferry.headingX);
                    const step = ferry.speed * deltaSeconds;

                    if (dist <= Math.max(28, step + 20)) {
                        captureBug(ferry, nearestBug);
                        continue;
                    }

                    ferry.x += ferry.headingX * step;
                    ferry.y += ferry.headingY * step;
                } else if (ferry.state === "dragging") {
                    const dx = ferry.exitX - ferry.x;
                    const dy = ferry.exitY - ferry.y;
                    const dist = Math.hypot(dx, dy) || 1;
                    ferry.headingX = dx / dist;
                    ferry.headingY = dy / dist;
                    ferry.rotation = Math.atan2(ferry.headingY, ferry.headingX);
                    const step = ferry.dragSpeed * deltaSeconds;

                    if (dist <= step) {
                        ferry.x = ferry.exitX;
                        ferry.y = ferry.exitY;
                        ferry.state = "escaping";
                    } else {
                        ferry.x += ferry.headingX * step;
                        ferry.y += ferry.headingY * step;
                    }
                } else if (ferry.state === "escaping") {
                    const step = ferry.dragSpeed * deltaSeconds;
                    ferry.x += ferry.headingX * step;
                    ferry.y += ferry.headingY * step;
                    if (isOffscreen(ferry.x, ferry.y, width, height)) {
                        ferry.remove = true;
                    }
                }
            }

            ferrysRef.current = ferrys.filter((ferry) => !ferry.remove);

            renderAccumulatorRef.current += delta;
            if (renderAccumulatorRef.current >= RENDER_INTERVAL_MS) {
                renderAccumulatorRef.current = 0;
                setRenderFerrys(
                    ferrysRef.current.map((ferry) => ({
                        id: ferry.id,
                        x: ferry.x,
                        y: ferry.y,
                        rotation: ferry.rotation,
                        size: ferry.size,
                        state: ferry.state,
                        carrying: ferry.carrying
                            ? {
                                  id: ferry.carrying.id,
                                  x: ferry.x + ferry.carrying.offsetX,
                                  y: ferry.y + ferry.carrying.offsetY,
                                  rotation: ferry.carrying.rotation,
                                  size: ferry.carrying.size,
                              }
                            : undefined,
                    })),
                );
            }
        };

        updateViewport();
        window.addEventListener("resize", updateViewport);
        window.addEventListener(
            "grid:spaceships-snapshot",
            handleSnapshot as EventListener,
        );
        rafRef.current = window.requestAnimationFrame(tick);

        return () => {
            if (rafRef.current) {
                cancelAnimationFrame(rafRef.current);
            }
            window.removeEventListener("resize", updateViewport);
            window.removeEventListener(
                "grid:spaceships-snapshot",
                handleSnapshot as EventListener,
            );
        };
    }, []);

    return (
        <div className="crab-raid-layer" aria-hidden="true">
            {renderFerrys
                .filter((ferry) => ferry.carrying)
                .map((ferry) => (
                    <img
                        key={`carry-${ferry.carrying?.id ?? ferry.id}`}
                        src={BUG_IMAGE}
                        alt="Bug capturado sendo arrastado"
                        className="raid-sprite captured-bug-sprite"
                        style={{
                            width: `${ferry.carrying?.size ?? CARRIED_BUG_SIZE}px`,
                            transform: `translate3d(${ferry.carrying?.x ?? 0}px, ${
                                ferry.carrying?.y ?? 0
                            }px, 0) translate(-50%, -50%) rotate(${
                                ferry.carrying?.rotation ?? 0
                            }rad)`,
                        }}
                    />
                ))}

            {renderFerrys.map((ferry) => (
                <img
                    key={ferry.id}
                    src={FERRY_IMAGE}
                    alt="Caranguejo Ferrys caçando bugs"
                    className="raid-sprite ferry-sprite"
                    data-state={ferry.state}
                    style={{
                        width: `${ferry.size}px`,
                        transform: `translate3d(${ferry.x}px, ${ferry.y}px, 0) translate(-50%, -50%) rotate(${ferry.rotation}rad)`,
                    }}
                />
            ))}
        </div>
    );
};

export default FerrysCrabRaid;
