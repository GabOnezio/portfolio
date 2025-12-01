import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const FloatingFerrysSticker: React.FC = () => {
    const containerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return undefined;
        }

        const width = container.clientWidth || 640;
        const height = container.clientHeight || 420;

        const scene = new THREE.Scene();
        scene.background = null;

        const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 50);
        camera.position.set(0, 0.2, 3.6);

        const renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true,
        });
        renderer.setSize(width, height);
        renderer.setPixelRatio(window.devicePixelRatio || 1);
        renderer.shadowMap.enabled = false;
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        container.appendChild(renderer.domElement);

        const renderScene = () => {
            renderer.render(scene, camera);
        };

        const controls = new OrbitControls(camera, renderer.domElement);

        controls.enableDamping = true;

        controls.dampingFactor = 0.08;

        controls.enablePan = false;

        controls.enableZoom = false;

        controls.autoRotate = true;
        controls.autoRotateSpeed = -0.45;
        controls.minPolarAngle = THREE.MathUtils.degToRad(72);
        controls.maxPolarAngle = THREE.MathUtils.degToRad(102);
        controls.minAzimuthAngle = THREE.MathUtils.degToRad(-22);
        controls.maxAzimuthAngle = THREE.MathUtils.degToRad(22);
        controls.target.set(0, 0.18, 0);

        const ambient = new THREE.AmbientLight(0xffffff, 0.45);
        scene.add(ambient);

        const keyLight = new THREE.SpotLight(
            0xffffff,
            1.1,
            15,
            Math.PI / 5,
            0.35,
            1.8,
        );
        keyLight.position.set(3.5, 5.4, 4.2);
        keyLight.castShadow = true;
        scene.add(keyLight);

        const rimLight = new THREE.PointLight(0x66aaff, 0.8, 12);
        rimLight.position.set(-3.8, -1.5, -4.6);
        scene.add(rimLight);

        const stickerGroup = new THREE.Group();
        scene.add(stickerGroup);
        const loadingManager = new THREE.LoadingManager(() => {
            renderScene();
        });
        const loader = new THREE.TextureLoader(loadingManager);
        const texturePaths = {
            color: "/textures_ferrys/Ferrys Red Draw Cartoon Chalk Handle Kid Grain Design.png",
            normal: "/textures_ferrys/Ferrys Red Draw Cartoon Chalk Handle Kid Grain Design (2).png",
            displacement:
                "/textures_ferrys/Ferrys Red Draw Cartoon Chalk Handle Kid Grain Design (3).png",
            ao: "/textures_ferrys/Ferrys Red Draw Cartoon Chalk Handle Kid Grain Design (4).png",
            alpha: "/textures_ferrys/Ferrys Red Draw Cartoon Chalk Handle Kid Grain Design (5).png",
        } as const;

        const colorTexture = loader.load(encodeURI(texturePaths.color));
        colorTexture.colorSpace = THREE.SRGBColorSpace;
        const normalTexture = loader.load(encodeURI(texturePaths.normal));
        const displacementTexture = loader.load(
            encodeURI(texturePaths.displacement),
        );
        const aoTexture = loader.load(encodeURI(texturePaths.ao));
        const alphaTexture = loader.load(encodeURI(texturePaths.alpha));

        const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
        [
            colorTexture,
            normalTexture,
            displacementTexture,
            aoTexture,
            alphaTexture,
        ].forEach((texture) => {
            texture.anisotropy = maxAnisotropy;
            texture.wrapS = THREE.ClampToEdgeWrapping;
            texture.wrapT = THREE.ClampToEdgeWrapping;
        });

        const stickerGeometry = new THREE.PlaneGeometry(1.9, 1.9, 256, 256);
        const stickerMaterial = new THREE.MeshStandardMaterial({
            map: colorTexture,
            normalMap: normalTexture,
            displacementMap: displacementTexture,
            displacementScale: 0.12,
            aoMap: aoTexture,
            alphaMap: alphaTexture,
            transparent: true,
            alphaTest: 0.45,
            depthWrite: false,
            metalness: 0.12,
            roughness: 0.7,
            side: THREE.FrontSide,
        });

        const stickerMesh = new THREE.Mesh(stickerGeometry, stickerMaterial);
        stickerMesh.castShadow = false;
        stickerMesh.receiveShadow = false;

        const uvAttribute = stickerGeometry.attributes.uv;
        stickerGeometry.setAttribute(
            "uv2",
            new THREE.Float32BufferAttribute(
                uvAttribute.array as ArrayLike<number>,
                2,
            ),
        );
        stickerGroup.add(stickerMesh);

        stickerGroup.position.y = 0.18;
        stickerGroup.scale.setScalar(0.78);
        stickerGroup.rotation.set(0, 0, 0);

        let frameId = 0;

        const animate = () => {
            frameId = requestAnimationFrame(animate);
            controls.update();
            renderer.render(scene, camera);
        };

        animate();

        const handleResize = () => {
            if (!container) {
                return;
            }
            const newWidth = container.clientWidth || width;
            const newHeight = container.clientHeight || height;
            camera.aspect = newWidth / newHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(newWidth, newHeight);
            renderScene();
        };

        window.addEventListener("resize", handleResize);

        return () => {
            cancelAnimationFrame(frameId);
            window.removeEventListener("resize", handleResize);
            controls.dispose();
            renderer.dispose();
            container.removeChild(renderer.domElement);

            stickerGeometry.dispose();
            stickerMaterial.dispose();
            colorTexture.dispose();
            normalTexture.dispose();
            displacementTexture.dispose();
            aoTexture.dispose();
            alphaTexture.dispose();
        };
    }, []);

    return (
        <div className="sticker-shell">
            <div ref={containerRef} className="sticker-canvas" />
        </div>
    );
};

export default FloatingFerrysSticker;
