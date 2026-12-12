/* ==========================================================================
   MI SETUP PC · VISOR 3D
   Escenas procedurales (sin modelos externos): la torre por dentro y el cuarto.
   Cada pieza seleccionable lleva userData.partId, que coincide con "part3d"
   en los datos de setup.js.
   ========================================================================== */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";

const AMBER = 0xf2b134;
const IVORY = 0xedeae3;

/** Desde dónde se mira cada pieza al seleccionarla (dirección desde la pieza hacia la cámara). */
const VIEWS = {
    tower: {
        default: [-1, 0.35, 0.8],
        mobo: [-1, 0.15, 0.3], cpu: [-1, 0.25, 0.4], cooler: [-1, 0.3, 0.75], ram: [-1, 0.25, 0.65],
        ssd: [-1, 0.35, 0.35], gpu: [-1, 0.12, 0.6], psu: [-1, 0.35, 0.6], case: [-1, 0.35, 0.95]
    },
    room: {
        default: [0.3, 0.3, 1],
        led: [0.2, 0.15, 1], desk: [0.5, 0.5, 1], mousepad: [0, 1, 0.8], keyboard: [0.15, 0.9, 0.8], mouse: [0.6, 0.6, 0.8],
        "monitor-main": [0.25, 0.12, 1], "monitor-side": [-0.3, 0.12, 1], webcam: [0.2, 0.12, 1], case: [-0.9, 0.3, 0.9],
        speakers: [1, 0.3, 0.7], headset: [0.8, 0.3, 0.8], mic: [0.6, 0.2, 1], chair: [1, 0.4, 0],
        ups: [0.5, 0.45, 1], shelf: [0.25, 0.1, 1], router: [0.2, 0.35, 1], plant: [-0.3, 0.25, 1], bed: [-0.7, 0.7, 0.9]
    }
};

/* ---------- Materiales y primitivas ---------- */
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({
    color,
    roughness: o.r ?? 0.55,
    metalness: o.m ?? 0.2,
    emissive: o.e ?? 0x000000,
    emissiveIntensity: o.ei ?? 1,
    transparent: o.t ?? false,
    opacity: o.o ?? 1,
    map: o.map ?? null,
    emissiveMap: o.emap ?? null,
    side: o.side ?? THREE.FrontSide,
    depthWrite: o.dw ?? true
});

function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent?.add(m);
    return m;
}

const box = (w, h, d, material, parent, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), material, parent, x, y, z);
const rbox = (w, h, d, material, parent, x, y, z, radius = Math.min(w, h, d) * 0.18) =>
    mesh(new RoundedBoxGeometry(w, h, d, 3, radius), material, parent, x, y, z);
const cyl = (rt, rb, h, material, parent, x, y, z, seg = 28) =>
    mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material, parent, x, y, z);

function plane(w, h, material, parent, x, y, z) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    m.position.set(x, y, z);
    parent?.add(m);
    return m;
}

/** Cilindro entre dos puntos (brazos, cables rígidos, patas). */
function rod(a, b, radius, material, parent) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const length = start.distanceTo(end);
    const m = cyl(radius, radius, length, material, parent, 0, 0, 0, 14);
    m.position.copy(start).lerp(end, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
    return m;
}

function canvasTexture(width, height, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d"), width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

/* ---------- Texturas ---------- */
const textures = {
    mesh: () => {
        const t = canvasTexture(64, 64, (ctx, w, h) => {
            ctx.fillStyle = "#17181c"; ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = "#050506";
            for (let y = 8; y < h; y += 16) for (let x = (y / 16) % 2 ? 16 : 8; x < w; x += 16) {
                ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill();
            }
        });
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(6, 12);
        return t;
    },
    game: () => canvasTexture(512, 288, (ctx, w, h) => {
        const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
        sky.addColorStop(0, "#1b1036"); sky.addColorStop(0.55, "#7a2f4f"); sky.addColorStop(1, "#f2b134");
        ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#ffe2a0"; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.6, 46, Math.PI, 0); ctx.fill();
        ctx.fillStyle = "#24132c";
        ctx.beginPath(); ctx.moveTo(0, h * 0.62);
        [[0.12, 0.48], [0.24, 0.57], [0.36, 0.44], [0.5, 0.58], [0.66, 0.42], [0.8, 0.55], [0.92, 0.47], [1, 0.62]]
            .forEach(([x, y]) => ctx.lineTo(w * x, h * y));
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#0b0712"; ctx.fillRect(0, h * 0.62, w, h);
        ctx.strokeStyle = "rgba(242,177,52,.85)"; ctx.lineWidth = 2;
        for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.62); ctx.lineTo(w * 0.5 + i * 90, h); ctx.stroke(); }
        for (let i = 1; i < 7; i++) { const y = h * 0.62 + (i * i) * 2.6; ctx.globalAlpha = 0.25 + i * 0.1; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#edeae3"; ctx.font = "bold 20px monospace"; ctx.fillText("EL CAMINO", 18, 32);
        ctx.fillStyle = "rgba(237,234,227,.6)"; ctx.font = "13px monospace"; ctx.fillText("KM-001 · 165 FPS", 18, 52);
        ctx.fillStyle = "rgba(242,177,52,.9)"; ctx.fillRect(w - 128, 20, 104, 6);
    }),
    side: () => canvasTexture(384, 224, (ctx, w, h) => {
        ctx.fillStyle = "#121318"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#0b0c10"; ctx.fillRect(0, 0, 70, h);
        for (let i = 0; i < 6; i++) { ctx.fillStyle = i === 1 ? "#f2b134" : "#2a2c33"; ctx.beginPath(); ctx.arc(35, 26 + i * 34, 13, 0, Math.PI * 2); ctx.fill(); }
        for (let i = 0; i < 8; i++) {
            ctx.fillStyle = "#2f313a"; ctx.beginPath(); ctx.arc(96, 24 + i * 25, 8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = i % 3 === 0 ? "#edeae3" : "#6b6e78"; ctx.fillRect(112, 18 + i * 25, 70 + ((i * 47) % 140), 5);
            ctx.fillStyle = "#3d4049"; ctx.fillRect(112, 27 + i * 25, 40 + ((i * 31) % 120), 4);
        }
    }),
    poster: () => canvasTexture(256, 360, (ctx, w, h) => {
        ctx.fillStyle = "#0b0b0e"; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(242,177,52,.9)"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.28); ctx.lineTo(w * 0.18, h * 0.78); ctx.moveTo(w * 0.5, h * 0.28); ctx.lineTo(w * 0.82, h * 0.78); ctx.stroke();
        ctx.setLineDash([8, 10]); ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.3); ctx.lineTo(w * 0.5, h * 0.78); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "#edeae3"; ctx.font = "bold 30px sans-serif"; ctx.textAlign = "center"; ctx.fillText("EL CAMINO", w / 2, h * 0.88);
        ctx.fillStyle = "#f2b134"; ctx.font = "12px monospace"; ctx.fillText("KM-001 · EN RUTA", w / 2, h * 0.94);
    }),
    label: (text, color = "#edeae3", bg = "#111215", size = 30) => canvasTexture(512, 64, (ctx, w, h) => {
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = color; ctx.font = `bold ${size}px monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(text, w / 2, h / 2 + 2);
    }),
    keys: () => canvasTexture(512, 180, (ctx, w, h) => {
        ctx.fillStyle = "#0c0c0f"; ctx.fillRect(0, 0, w, h);
        const rows = [15, 15, 14, 13, 12];
        rows.forEach((count, r) => {
            const keyW = (w - 20) / 15.5;
            for (let i = 0; i < count; i++) {
                const x = 10 + i * keyW + (r === 4 && i > 3 && i < 8 ? 0 : 0);
                const width = r === 4 && i === 4 ? keyW * 4.5 : keyW - 4;
                if (r === 4 && i > 4 && i < 8) continue;
                ctx.fillStyle = "#1d1e23"; ctx.fillRect(x, 10 + r * 33, width, 28);
                ctx.fillStyle = `rgba(242,177,52,${0.18 + (i / count) * 0.3})`; ctx.fillRect(x, 36 + r * 33, width, 2);
            }
        });
    }),
    night: () => canvasTexture(256, 320, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, "#0b1430"); g.addColorStop(0.7, "#1d2a52"); g.addColorStop(1, "#3a3a5c");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#f4f1e6"; ctx.beginPath(); ctx.arc(w * 0.72, h * 0.2, 16, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 9; i++) {
            const bw = 20 + ((i * 37) % 30); const bh = 50 + ((i * 53) % 110); const x = i * 30 - 6;
            ctx.fillStyle = "#0a0d1c"; ctx.fillRect(x, h - bh, bw, bh);
            ctx.fillStyle = "rgba(242,177,52,.75)";
            for (let k = 0; k < 6; k++) if ((i + k) % 3 === 0) ctx.fillRect(x + 4 + (k % 2) * 8, h - bh + 8 + k * 12, 3, 4);
        }
    }),
    rug: () => canvasTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = "#141418"; ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(242,177,52,.45)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 12, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "rgba(237,234,227,.08)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 24, 0, Math.PI * 2); ctx.stroke();
    }),
    floor: () => {
        const t = canvasTexture(256, 256, (ctx, w, h) => {
            ctx.fillStyle = "#1c1915"; ctx.fillRect(0, 0, w, h);
            for (let i = 0; i < 8; i++) {
                ctx.fillStyle = i % 2 ? "#201c17" : "#1a1713"; ctx.fillRect(0, i * 32, w, 31);
                ctx.fillStyle = "#121009"; ctx.fillRect(((i * 97) % w), i * 32, 2, 31);
            }
        });
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(3, 3);
        return t;
    },
    glow: () => canvasTexture(256, 128, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
        g.addColorStop(0, "rgba(242,177,52,.55)"); g.addColorStop(1, "rgba(242,177,52,0)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }),
    stage: () => canvasTexture(512, 512, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
        g.addColorStop(0, "#1b1a17"); g.addColorStop(0.6, "#0f0f11"); g.addColorStop(1, "#0b0b0e");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(242,177,52,.22)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.33, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([6, 10]); ctx.strokeStyle = "rgba(237,234,227,.1)";
        ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.43, 0, Math.PI * 2); ctx.stroke();
    })
};

/* ==========================================================================
   VISOR
   ========================================================================== */
export function createSetupViewer(container, { onSelect, onPartsChange, onHover, labelText, inline = false } = {}) {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.classList.add("setup-viewer__canvas");
    container.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0b0e);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.35;

    const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 200);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotateSpeed = 2;
    if (inline) {
        // Dentro de la página la rueda y el dedo deben seguir desplazándola:
        // el zoom se activa al hacer clic en la escena y se suelta al salir de ella.
        controls.enableZoom = false;
        renderer.domElement.style.touchAction = "pan-y";
        renderer.domElement.addEventListener("pointerdown", () => { controls.enableZoom = true; });
        container.addEventListener("pointerleave", () => { controls.enableZoom = false; });
    }

    /* ---------- Post-proceso: brillo (bloom) en LED, RGB y pantallas ---------- */
    // Render target con MSAA para no perder el antialiasing al pasar por el composer.
    const composerTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(renderer, composerTarget);
    composer.addPass(new RenderPass(scene, camera));
    // Umbral > 1: solo brilla lo que emite luz (HDR), no las superficies iluminadas.
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.35, 1.05);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    /* ---------- Etiquetas 3D (HTML sobre la escena) ---------- */
    const labelRenderer = new CSS2DRenderer();
    labelRenderer.domElement.className = "setup-viewer__labels";
    container.prepend(labelRenderer.domElement);

    const state = {
        mode: null,
        exploded: false,
        explodeT: 0,
        selected: null,
        lights: true,
        focus: false,
        labels: false,
        running: false,
        frame: 0,
        tween: null,
        selectedAt: 0,
        occluders: new Set(),
        refit: null
    };

    const rgbMaterials = [];
    const rotors = [];
    const scenes = {};

    const rgb = (color = AMBER, intensity = 2.2) => {
        const m = mat(0x111111, { e: color, ei: intensity, r: 0.4 });
        m.userData.rgbBase = intensity;
        rgbMaterials.push(m);
        return m;
    };

    /** Cada pieza recibe copias propias de sus materiales para resaltarla sin afectar a las demás. */
    function isolateMaterials(object) {
        const copies = new Map();
        object.traverse((child) => {
            if (!child.isMesh || child.userData.noPick) return;
            const original = child.material;
            if (!copies.has(original)) {
                const copy = original.clone();
                if (rgbMaterials.includes(original)) rgbMaterials.push(copy);
                copies.set(original, copy);
            }
            child.material = copies.get(original);
        });
    }

    /* ---------- Ventilador (eje Z) ---------- */
    function fan(size, parent, x, y, z, { ring = true } = {}) {
        const group = new THREE.Group();
        group.position.set(x, y, z);
        const frame = mat(0x0f0f12, { r: 0.6 });
        const r = size * 0.47;
        const shroud = mesh(new THREE.TorusGeometry(r, size * 0.03, 10, 40), frame, group);
        shroud.castShadow = false;
        if (ring) mesh(new THREE.TorusGeometry(r * 0.94, size * 0.012, 8, 40), rgb(AMBER, 2.4), group, 0, 0, size * 0.02);
        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sy]) => box(size * 0.12, size * 0.12, size * 0.08, frame, group, sx * r * 0.82, sy * r * 0.82, 0));
        const rotor = new THREE.Group();
        cyl(size * 0.13, size * 0.13, size * 0.09, mat(0x1b1c21, { r: 0.45, m: 0.4 }), rotor, 0, 0, 0).rotation.x = Math.PI / 2;
        const bladeMat = mat(0x18191d, { r: 0.5, t: true, o: 0.92 });
        for (let i = 0; i < 7; i++) {
            const blade = box(size * 0.3, size * 0.11, size * 0.012, bladeMat, null);
            blade.position.set(Math.cos((i / 7) * Math.PI * 2) * size * 0.26, Math.sin((i / 7) * Math.PI * 2) * size * 0.26, 0);
            blade.rotation.order = "ZXY";
            blade.rotation.set(0.35, 0, (i / 7) * Math.PI * 2);
            rotor.add(blade);
        }
        group.add(rotor);
        rotors.push(rotor);
        parent.add(group);
        return group;
    }

    /* ---------- Torre (unidades: decímetros) ---------- */
    function buildTowerModel({ interactive = true } = {}) {
        const tower = new THREE.Group();
        const parts = [];
        const register = (id, label, group, explode = [0, 0, 0]) => {
            isolateMaterials(group);
            group.userData.partId = interactive ? id : null;
            group.userData.base = group.position.clone();
            group.userData.explode = new THREE.Vector3(...explode);
            tower.add(group);
            parts.push({ id, label, object: group });
            return group;
        };

        const metal = mat(0x16171b, { m: 0.65, r: 0.42 });
        const white = mat(0xe6e4df, { m: 0.25, r: 0.45 });
        const dark = mat(0x0d0e11, { r: 0.7 });

        // Gabinete
        const chassis = new THREE.Group();
        box(2.3, 0.08, 4.4, metal, chassis, 0, 0.04, 0);
        box(2.3, 0.08, 4.4, metal, chassis, 0, 4.66, 0);
        box(0.06, 4.7, 4.4, metal, chassis, 1.12, 2.35, 0);
        box(2.3, 4.7, 0.06, metal, chassis, 0, 2.35, -2.17);
        box(2.3, 4.7, 0.1, mat(0xffffff, { map: textures.mesh(), m: 0.4, r: 0.6 }), chassis, 0, 2.35, 2.2);
        box(0.07, 4.7, 0.08, metal, chassis, -1.12, 2.35, 2.17);
        box(0.07, 4.7, 0.08, metal, chassis, -1.12, 2.35, -2.17);
        box(2.18, 0.05, 4.24, metal, chassis, 0, 1.0, 0);
        box(0.04, 0.9, 2.0, metal, chassis, -1.08, 0.55, 1.1);
        cyl(0.07, 0.07, 0.03, rgb(IVORY, 1.2), chassis, 0.6, 4.71, 1.8);
        [[0.8, 1.7], [-0.8, 1.7], [0.8, -1.7], [-0.8, -1.7]].forEach(([x, z]) => box(0.3, 0.12, 0.4, dark, chassis, x, -0.06, z));
        fan(1.2, chassis, 0, 2.3, 2.03);
        fan(1.2, chassis, 0, 3.55, 2.03);
        fan(1.2, chassis, 0.15, 3.6, -2.06);
        register("case", "Gabinete", chassis);

        // Vidrio lateral (no bloquea los clics hacia el interior)
        const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xaab8c8, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false });
        const glass = mesh(new THREE.BoxGeometry(0.02, 4.54, 4.26), glassMat, null, -1.13, 2.35, 0);
        glass.castShadow = false;
        glass.userData.noPick = true;
        const glassGroup = new THREE.Group();
        glassGroup.add(glass);
        glassGroup.userData.isGlass = true;
        glassGroup.userData.base = glassGroup.position.clone();
        glassGroup.userData.explode = new THREE.Vector3(-2.8, 0, 0);
        tower.add(glassGroup);

        // Placa madre
        const mobo = new THREE.Group();
        box(0.04, 3.05, 3.05, mat(0x17191d, { r: 0.75 }), mobo, 1.06, 2.575, -0.475);
        box(0.35, 0.9, 0.35, white, mobo, 0.87, 3.6, -1.8);
        box(0.22, 0.24, 1.15, white, mobo, 0.93, 3.98, -1.0);
        box(0.22, 0.95, 0.22, white, mobo, 0.93, 3.4, -1.45);
        box(0.08, 0.6, 0.6, white, mobo, 0.99, 1.5, 0.35);
        box(0.08, 0.05, 0.9, dark, mobo, 0.99, 2.55, -0.75);
        box(0.08, 0.05, 0.9, dark, mobo, 0.99, 1.88, -0.75);
        box(0.08, 0.05, 0.9, dark, mobo, 0.99, 1.32, -0.75);
        [0.1, 0.22, 0.34, 0.46].forEach((z) => box(0.08, 1.33, 0.05, mat(0x2a2c31), mobo, 0.99, 3.4, z));
        box(0.12, 0.5, 0.12, mat(0x222327), mobo, 0.96, 3.0, 0.95);
        const moboLabel = plane(0.9, 0.11, mat(0xffffff, { map: textures.label("ROG STRIX", "#e6e4df", "#17191d", 34), r: 0.8 }), mobo, 1.035, 1.15, -0.9);
        moboLabel.rotation.y = -Math.PI / 2;
        register("mobo", "Placa madre", mobo, [0.25, 0, 0]);

        // CPU
        const cpu = new THREE.Group();
        box(0.05, 0.52, 0.52, mat(0x2b2d33, { m: 0.6, r: 0.4 }), cpu, 1.01, 3.45, -0.75);
        box(0.05, 0.4, 0.4, mat(0xc8ccd2, { m: 0.95, r: 0.25 }), cpu, 0.975, 3.45, -0.75);
        const cpuLabel = plane(0.34, 0.12, mat(0xffffff, { map: textures.label("RYZEN 7", "#2b2d33", "#c8ccd2", 40), m: 0.6, r: 0.35 }), cpu, 0.948, 3.45, -0.75);
        cpuLabel.rotation.y = -Math.PI / 2;
        register("cpu", "Procesador", cpu, [-1.7, 0.6, 0.1]);

        // Disipador de doble torre
        const cooler = new THREE.Group();
        const fin = mat(0xb9bcc4, { m: 0.9, r: 0.32 });
        const copper = mat(0xb87333, { m: 1, r: 0.3 });
        box(0.12, 0.42, 0.42, mat(0xd9dbe0, { m: 1, r: 0.2 }), cooler, 0.9, 3.45, -0.75);
        [-1.07, -0.43].forEach((z) => {
            for (let i = 0; i < 24; i++) box(0.012, 1.2, 0.5, fin, cooler, 0.5 - i * 0.042, 3.45, z);
            [3.15, 3.45, 3.75].forEach((y) => rod([0.88, y, z], [-0.52, y, z], 0.03, copper, cooler));
        });
        fan(1.15, cooler, 0.0, 3.45, -0.75, { ring: false });
        fan(1.15, cooler, 0.0, 3.45, -0.1, { ring: false });
        box(0.06, 1.24, 1.3, mat(0x1a1b1f, { m: 0.7, r: 0.35 }), cooler, -0.56, 3.45, -0.75);
        const display = plane(0.85, 0.32, mat(0x000000, { emap: textures.label("62°C", "#f2b134", "#000000", 44), e: 0xffffff, ei: 1.4 }), cooler, -0.595, 3.45, -0.75);
        display.rotation.y = -Math.PI / 2;
        display.material.userData.rgbBase = 1.4;
        rgbMaterials.push(display.material);
        register("cooler", "Refrigeración", cooler, [-3.1, 0.9, 0.2]);

        // RAM
        const ram = new THREE.Group();
        const spreader = mat(0x1a1b1f, { m: 0.75, r: 0.35 });
        [0.22, 0.46].forEach((z) => {
            box(0.45, 1.33, 0.07, spreader, ram, 0.73, 3.4, z);
            box(0.07, 1.3, 0.075, rgb(0xffc35c, 2.6), ram, 0.48, 3.4, z);
        });
        register("ram", "Memoria RAM", ram, [-1.9, 0.4, 1.0]);

        // SSD M.2 con disipador
        const ssd = new THREE.Group();
        box(0.07, 0.28, 0.95, white, ssd, 0.99, 2.95, -0.55);
        box(0.072, 0.04, 0.95, mat(0x9da3ad, { m: 0.9, r: 0.3 }), ssd, 0.985, 2.95, -0.55);
        register("ssd", "Almacenamiento", ssd, [-1.4, -0.1, 0.7]);

        // GPU
        const gpu = new THREE.Group();
        const shroud = mat(0x1d1f24, { m: 0.55, r: 0.4 });
        box(1.25, 0.52, 3.0, shroud, gpu, 0.375, 2.23, -0.55);
        box(1.25, 0.03, 3.0, mat(0x2a2c31, { m: 0.8, r: 0.3 }), gpu, 0.375, 2.51, -0.55);
        box(0.03, 0.06, 2.6, mat(0x9da3ad, { m: 0.9, r: 0.25 }), gpu, -0.26, 2.42, -0.55);
        const gpuLabel = plane(1.35, 0.13, mat(0x000000, { emap: textures.label("GEFORCE RTX", "#edeae3", "#000000", 34), e: 0xffffff, ei: 1.2 }), gpu, -0.262, 2.24, -0.35);
        gpuLabel.rotation.y = -Math.PI / 2;
        gpuLabel.material.userData.rgbBase = 1.2;
        rgbMaterials.push(gpuLabel.material);
        box(0.06, 0.62, 0.9, metal, gpu, 0.98, 2.2, -2.06);
        box(0.12, 0.08, 0.22, mat(0x111214), gpu, -0.12, 2.55, 0.35);
        [-1.55, -0.55, 0.45].forEach((z) => fan(0.92, gpu, 0.375, 1.95, z, { ring: false }).rotation.x = Math.PI / 2);
        register("gpu", "Tarjeta gráfica", gpu, [-2.7, -0.4, 1.0]);

        // Fuente de poder
        const psu = new THREE.Group();
        box(1.5, 0.82, 1.4, mat(0x141518, { m: 0.5, r: 0.5 }), psu, 0.3, 0.53, -1.4);
        const psuLabel = plane(1.1, 0.14, mat(0xffffff, { map: textures.label("RM850e", "#edeae3", "#141518", 38), r: 0.6 }), psu, -0.452, 0.53, -1.4);
        psuLabel.rotation.y = -Math.PI / 2;
        register("psu", "Fuente de poder", psu, [-2.6, -0.1, -0.6]);

        // Cables (se ocultan en la vista explosionada)
        const cables = new THREE.Group();
        const cableMat = mat(0x0c0c0e, { r: 0.8 });
        const tube = (points, radius) => {
            const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
            mesh(new THREE.TubeGeometry(curve, 40, radius, 8), cableMat, cables);
        };
        tube([[0.0, 0.95, -0.9], [-0.35, 1.25, -0.2], [-0.25, 2.2, 0.4], [-0.12, 2.58, 0.35]], 0.05);
        tube([[0.85, 0.95, 0.6], [0.95, 1.6, 1.15], [0.96, 2.6, 1.05], [0.96, 3.0, 0.95]], 0.07);
        cables.userData.isCables = true;
        tower.add(cables);

        // Luz interior
        const glow = new THREE.PointLight(AMBER, 6, 5, 2);
        glow.position.set(-0.2, 3.2, 0.6);
        glow.userData.rgbBase = 6;
        tower.add(glow);

        return { tower, parts, glow };
    }

    function buildTowerScene() {
        const group = new THREE.Group();
        const { tower, parts, glow } = buildTowerModel();
        tower.position.y = 0.12;
        group.add(tower);

        const stage = mesh(new THREE.CircleGeometry(7, 64), mat(0xffffff, { map: textures.stage(), r: 0.9 }), group);
        stage.rotation.x = -Math.PI / 2;
        stage.castShadow = false;
        stage.userData.noPick = true;

        group.add(new THREE.HemisphereLight(0xbfc6d6, 0x0b0b0e, 0.9));
        const key = new THREE.DirectionalLight(0xffffff, 2.2);
        key.position.set(-6, 9, 6);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6, bottom: -2, near: 1, far: 30 });
        group.add(key);
        const rim = new THREE.DirectionalLight(AMBER, 1.3);
        rim.position.set(6, 4, -6);
        group.add(rim);

        return {
            group, parts, lights: [glow],
            camera: { position: new THREE.Vector3(-7.4, 5.4, 7.2), target: new THREE.Vector3(0, 2.3, 0) },
            limits: { min: 0.8, max: 24 }
        };
    }

    /* ---------- Cuarto (unidades: metros) ---------- */
    function buildRoomScene() {
        const group = new THREE.Group();
        const parts = [];
        const register = (id, label, object) => {
            isolateMaterials(object);
            object.userData.partId = id;
            group.add(object);
            parts.push({ id, label, object });
            return object;
        };

        const wall = mat(0x1a1a1f, { r: 0.95 });
        const black = mat(0x111114, { r: 0.5, m: 0.3 });
        const metal = mat(0x2a2b30, { m: 0.7, r: 0.35 });

        // Piso y paredes
        const floor = mesh(new THREE.PlaneGeometry(3.6, 3.0), mat(0xffffff, { map: textures.floor(), r: 0.85 }), group);
        floor.rotation.x = -Math.PI / 2;
        floor.castShadow = false;
        const back = mesh(new THREE.PlaneGeometry(3.6, 2.6), wall, group, 0, 1.3, -1.5);
        back.castShadow = false;
        const left = mesh(new THREE.PlaneGeometry(3.0, 2.6), wall, group, -1.8, 1.3, 0);
        left.rotation.y = Math.PI / 2;
        left.castShadow = false;
        box(3.6, 0.08, 0.015, metal, group, 0, 0.04, -1.492);
        box(0.015, 0.08, 3.0, metal, group, -1.792, 0.04, 0);

        // Puerta
        const door = plane(0.8, 2.0, mat(0x241f1a, { r: 0.8 }), group, -1.795, 1.0, 1.05);
        door.rotation.y = Math.PI / 2;
        box(0.03, 0.03, 0.12, mat(0xc8ccd2, { m: 1, r: 0.3 }), group, -1.78, 1.0, 0.75);

        // Ventana
        const windowGroup = new THREE.Group();
        plane(0.8, 1.1, mat(0x000000, { emap: textures.night(), e: 0xffffff, ei: 0.9 }), windowGroup, 1.25, 1.55, -1.497);
        box(0.86, 0.04, 0.05, metal, windowGroup, 1.25, 2.12, -1.48);
        box(0.86, 0.04, 0.08, metal, windowGroup, 1.25, 0.98, -1.47);
        box(0.04, 1.18, 0.05, metal, windowGroup, 0.83, 1.55, -1.48);
        box(0.04, 1.18, 0.05, metal, windowGroup, 1.67, 1.55, -1.48);
        box(0.02, 1.1, 0.03, metal, windowGroup, 1.25, 1.55, -1.48);
        group.add(windowGroup);

        // Póster
        plane(0.5, 0.7, mat(0xffffff, { map: textures.poster(), r: 0.7 }), group, -1.0, 1.82, -1.495);
        box(0.54, 0.74, 0.015, black, group, -1.0, 1.82, -1.5);

        // Tira LED + resplandor en la pared
        const led = new THREE.Group();
        box(1.6, 0.012, 0.012, rgb(AMBER, 3), led, -0.9, 0.8, -1.49);
        const glowPlane = plane(2.4, 1.1, new THREE.MeshBasicMaterial({ map: textures.glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), led, -0.9, 1.0, -1.488);
        glowPlane.userData.noPick = true;
        glowPlane.userData.isGlow = true;
        register("led", "Tira LED", led);
        const ledLights = [-1.35, -0.45].map((x) => {
            const light = new THREE.PointLight(AMBER, 1.6, 2.2, 2);
            light.position.set(x, 0.95, -1.38);
            light.userData.rgbBase = 1.6;
            group.add(light);
            return light;
        });

        // Escritorio
        const desk = new THREE.Group();
        rbox(1.7, 0.035, 0.7, mat(0x141417, { r: 0.6, m: 0.15 }), desk, -0.9, 0.74, -1.15, 0.012);
        [[-1.7, -0.84], [-0.1, -0.84], [-1.7, -1.45], [-0.1, -1.45]].forEach(([x, z]) => box(0.05, 0.72, 0.05, metal, desk, x, 0.36, z));
        box(1.6, 0.04, 0.04, metal, desk, -0.9, 0.62, -1.45);
        box(1.0, 0.07, 0.14, black, desk, -0.9, 0.67, -1.36);
        register("desk", "Escritorio", desk);

        // Mousepad, teclado y mouse
        const pad = new THREE.Group();
        rbox(0.904, 0.004, 0.404, mat(0x3a2c12, { r: 0.9 }), pad, -0.95, 0.758, -0.96, 0.0015);
        rbox(0.9, 0.005, 0.4, mat(0x0f0f12, { r: 0.95 }), pad, -0.95, 0.761, -0.96, 0.002);
        register("mousepad", "Mousepad", pad);

        const keyboard = new THREE.Group();
        rbox(0.36, 0.025, 0.125, black, keyboard, -1.1, 0.776, -0.97, 0.008);
        const keys = plane(0.345, 0.11, mat(0xffffff, { map: textures.keys(), emap: textures.keys(), e: 0xffffff, ei: 0.35, r: 0.6 }), keyboard, -1.1, 0.7895, -0.97);
        keys.rotation.x = -Math.PI / 2;
        keys.material.userData.rgbBase = 0.35;
        rgbMaterials.push(keys.material);
        register("keyboard", "Teclado", keyboard);

        const mouse = new THREE.Group();
        const shell = mesh(new THREE.SphereGeometry(1, 24, 16), black, mouse, -0.72, 0.775, -0.94);
        shell.scale.set(0.034, 0.02, 0.064);
        mesh(new THREE.SphereGeometry(0.006, 12, 8), rgb(AMBER, 2), mouse, -0.72, 0.792, -0.92);
        register("mouse", "Mouse", mouse);

        // Monitor principal
        const main = new THREE.Group();
        rbox(0.25, 0.015, 0.2, metal, main, -1.05, 0.765, -1.32, 0.005);
        box(0.04, 0.32, 0.03, metal, main, -1.05, 0.92, -1.39);
        rbox(0.615, 0.365, 0.03, black, main, -1.05, 1.13, -1.35, 0.008);
        plane(0.595, 0.335, mat(0x000000, { emap: textures.game(), e: 0xffffff, ei: 1.15 }), main, -1.05, 1.135, -1.334);
        register("monitor-main", "Monitor principal", main);
        const screenLight = new THREE.PointLight(0xd7b3ff, 0.9, 1.6, 2);
        screenLight.position.set(-1.05, 1.1, -1.0);
        group.add(screenLight);

        // Cámara web
        const cam = new THREE.Group();
        rbox(0.09, 0.03, 0.03, black, cam, -1.05, 1.33, -1.345, 0.01);
        mesh(new THREE.CircleGeometry(0.009, 16), mat(0x223355, { m: 0.9, r: 0.1 }), cam, -1.05, 1.33, -1.329);
        register("webcam", "Cámara", cam);

        // Monitor secundario (girado hacia la silla)
        const side = new THREE.Group();
        side.position.set(-0.52, 0, -1.25);
        side.rotation.y = -0.5;
        rbox(0.22, 0.015, 0.18, metal, side, 0, 0.765, 0, 0.005);
        box(0.035, 0.28, 0.03, metal, side, 0, 0.9, -0.05);
        rbox(0.54, 0.32, 0.028, black, side, 0, 1.08, -0.03, 0.008);
        plane(0.52, 0.29, mat(0x000000, { emap: textures.side(), e: 0xffffff, ei: 1.0 }), side, 0, 1.085, -0.015);
        register("monitor-side", "Monitor secundario", side);

        // Torre sobre el escritorio (misma maqueta, escala 1:10)
        const { tower, glow: towerGlow } = buildTowerModel({ interactive: false });
        Object.assign(towerGlow, { intensity: 0.35, distance: 0.6 });
        towerGlow.userData.rgbBase = 0.35;
        tower.scale.setScalar(0.1);
        tower.position.set(-0.22, 0.758, -1.22);
        const towerWrap = new THREE.Group();
        towerWrap.add(tower);
        register("case", "Mi PC gamer", towerWrap);

        // Parlantes
        const speakers = new THREE.Group();
        const speaker = rbox(0.09, 0.17, 0.1, black, speakers, -1.6, 0.845, -1.3, 0.02);
        speaker.rotation.y = 0.4;
        mesh(new THREE.CircleGeometry(0.03, 20), mat(0x26272c, { r: 0.9 }), speakers, -1.58, 0.86, -1.248).rotation.y = 0.4;
        rbox(0.22, 0.3, 0.26, black, speakers, -1.5, 0.15, -1.2, 0.02);
        register("speakers", "Parlantes", speakers);

        // Audífonos en su soporte
        const headset = new THREE.Group();
        cyl(0.05, 0.055, 0.012, metal, headset, -1.6, 0.762, -0.95);
        cyl(0.008, 0.008, 0.26, metal, headset, -1.6, 0.89, -0.95);
        const band = mesh(new THREE.TorusGeometry(0.085, 0.012, 10, 30, Math.PI), black, headset, -1.6, 0.94, -0.95);
        band.rotation.y = Math.PI / 2;
        [-1, 1].forEach((s) => {
            const cup = mesh(new THREE.SphereGeometry(1, 20, 14), black, headset, -1.6, 0.94, -0.95 + s * 0.085);
            cup.scale.set(0.045, 0.055, 0.025);
            mesh(new THREE.TorusGeometry(0.032, 0.004, 8, 24), rgb(AMBER, 1.6), headset, -1.6, 0.94, -0.95 + s * 0.112);
        });
        register("headset", "Audífonos", headset);

        // Micrófono con brazo articulado
        const mic = new THREE.Group();
        cyl(0.02, 0.02, 0.12, metal, mic, -1.72, 0.82, -1.42);
        rod([-1.72, 0.88, -1.42], [-1.55, 1.25, -1.2], 0.01, metal, mic);
        rod([-1.55, 1.25, -1.2], [-1.38, 1.12, -0.96], 0.01, metal, mic);
        cyl(0.03, 0.03, 0.15, mat(0x18191c, { r: 0.35, m: 0.5 }), mic, -1.38, 1.03, -0.96);
        mesh(new THREE.TorusGeometry(0.031, 0.006, 8, 24), rgb(0xff6a3d, 2), mic, -1.38, 1.0, -0.96).rotation.x = Math.PI / 2;
        register("mic", "Micrófono", mic);

        // Silla gamer
        const chair = new THREE.Group();
        chair.position.set(-1.0, 0, -0.38);
        chair.rotation.y = 0.12;
        const leather = mat(0x141417, { r: 0.55, m: 0.1 });
        const stitch = mat(0x6b4a14, { r: 0.6 });
        rbox(0.52, 0.09, 0.5, leather, chair, 0, 0.48, 0, 0.04);
        const backrest = rbox(0.5, 0.78, 0.09, leather, chair, 0, 0.95, 0.24, 0.04);
        backrest.rotation.x = 0.12;
        const head = rbox(0.28, 0.13, 0.08, leather, chair, 0, 1.36, 0.3, 0.04);
        head.rotation.x = 0.12;
        [-0.18, 0.18].forEach((x) => {
            const strip = box(0.04, 0.74, 0.092, stitch, chair, x, 0.95, 0.24);
            strip.rotation.x = 0.12;
            box(0.04, 0.092, 0.46, stitch, chair, x, 0.48, 0);
        });
        [-0.3, 0.3].forEach((x) => {
            box(0.03, 0.22, 0.03, metal, chair, x, 0.62, 0.05);
            rbox(0.07, 0.03, 0.26, leather, chair, x, 0.74, 0.02, 0.012);
        });
        cyl(0.03, 0.03, 0.26, metal, chair, 0, 0.32, 0);
        for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            const spoke = box(0.3, 0.035, 0.05, metal, null);
            spoke.position.set(Math.cos(a) * 0.15, 0.09, Math.sin(a) * 0.15);
            spoke.rotation.y = -a;
            chair.add(spoke);
            mesh(new THREE.SphereGeometry(0.03, 12, 8), black, chair, Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3);
        }
        register("chair", "Silla", chair);

        // Alfombra
        const rug = mesh(new THREE.CircleGeometry(0.85, 48), mat(0xffffff, { map: textures.rug(), r: 1 }), group, -0.95, 0.003, -0.35);
        rug.rotation.x = -Math.PI / 2;
        rug.castShadow = false;

        // Energía: UPS y regleta
        const ups = new THREE.Group();
        rbox(0.15, 0.25, 0.35, black, ups, -0.4, 0.125, -1.25, 0.01);
        mesh(new THREE.CircleGeometry(0.008, 12), rgb(0x4ade80, 2.5), ups, -0.4, 0.2, -1.074);
        rbox(0.3, 0.04, 0.06, mat(0xd8d6d0, { r: 0.6 }), ups, -0.75, 0.02, -1.42, 0.01);
        register("ups", "UPS y regleta", ups);

        // Estante con colección y router
        const shelf = new THREE.Group();
        const wood = mat(0x2a2118, { r: 0.75 });
        rbox(0.65, 0.025, 0.22, wood, shelf, 0.4, 1.15, -1.39, 0.006);
        rbox(0.65, 0.025, 0.22, wood, shelf, 0.4, 1.55, -1.39, 0.006);
        [0x1f3a6b, 0x7a1f24, 0xe8e6e0, 0x111114, 0x2f5a3a, 0x3b2f6b, 0x7a5a1f].forEach((color, i) => {
            box(0.016, 0.19, 0.135, mat(color, { r: 0.45 }), shelf, 0.14 + i * 0.022, 1.66, -1.39);
        });
        cyl(0.03, 0.04, 0.12, mat(0xe6e4df, { r: 0.4 }), shelf, 0.52, 1.62, -1.38);
        mesh(new THREE.SphereGeometry(0.035, 16, 12), mat(AMBER, { r: 0.35, m: 0.2 }), shelf, 0.52, 1.71, -1.38);
        box(0.05, 0.16, 0.12, mat(0x3a2f20), shelf, 0.64, 1.64, -1.39);
        register("shelf", "Estante", shelf);

        const router = new THREE.Group();
        rbox(0.2, 0.035, 0.13, black, router, 0.42, 1.18, -1.38, 0.01);
        [-0.08, -0.03, 0.03, 0.08].forEach((x, i) => {
            const antenna = cyl(0.005, 0.005, 0.13, black, router, 0.42 + x, 1.26, -1.44);
            antenna.rotation.z = (i - 1.5) * 0.12;
        });
        [-0.06, -0.03, 0, 0.03].forEach((x) => mesh(new THREE.CircleGeometry(0.004, 10), rgb(0x60a5fa, 2.4), router, 0.42 + x, 1.185, -1.314));
        register("router", "Router", router);

        // Planta
        const plant = new THREE.Group();
        cyl(0.12, 0.09, 0.26, mat(0x6b4a33, { r: 0.8 }), plant, 1.62, 0.13, -1.25);
        const leaf = mat(0x2f4a2a, { r: 0.7 });
        [[0, 0.42, 0, 0.13], [0.07, 0.36, 0.05, 0.1], [-0.07, 0.38, -0.04, 0.11], [0.02, 0.52, -0.03, 0.09]].forEach(([x, y, z, r]) => {
            const l = mesh(new THREE.SphereGeometry(r, 14, 10), leaf, plant, 1.62 + x, y, -1.25 + z);
            l.scale.y = 1.25;
        });
        register("plant", "Planta", plant);

        // Cama
        const bed = new THREE.Group();
        rbox(1.35, 0.25, 1.95, mat(0x1d1b19, { r: 0.8 }), bed, 1.1, 0.125, 0.55, 0.02);
        rbox(1.35, 0.6, 0.06, mat(0x1d1b19, { r: 0.8 }), bed, 1.1, 0.42, -0.43, 0.02);
        rbox(1.3, 0.18, 1.88, mat(0xb9b6ae, { r: 0.95 }), bed, 1.1, 0.34, 0.57, 0.05);
        rbox(1.33, 0.06, 1.2, mat(0x3a2a18, { r: 0.95 }), bed, 1.1, 0.44, 0.9, 0.03);
        [0.8, 1.4].forEach((x) => rbox(0.5, 0.1, 0.3, mat(0xd8d6d0, { r: 0.95 }), bed, x, 0.48, -0.18, 0.04));
        register("bed", "Cama", bed);

        // Iluminación general (noche, luz de luna por la ventana)
        group.add(new THREE.HemisphereLight(0x8899bb, 0x0b0b0e, 0.55));
        const moon = new THREE.DirectionalLight(0xa8c4ff, 0.9);
        moon.position.set(2.2, 3.5, -3.5);
        moon.target.position.set(0, 0, 0.4);
        moon.castShadow = true;
        moon.shadow.mapSize.set(1024, 1024);
        Object.assign(moon.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 12 });
        group.add(moon, moon.target);
        const fill = new THREE.PointLight(0xffe2b0, 0.8, 6, 2);
        fill.position.set(0.3, 2.4, 0.6);
        group.add(fill);

        return {
            group, parts, lights: [...ledLights, towerGlow],
            camera: { position: new THREE.Vector3(1.9, 1.95, 2.35), target: new THREE.Vector3(-0.55, 0.85, -0.85) },
            limits: { min: 0.12, max: 6.5, maxPolar: 1.48 }
        };
    }

    /* ---------- Selección y resaltado ---------- */
    const outline = new THREE.Box3Helper(new THREE.Box3(), AMBER);
    outline.visible = false;
    scene.add(outline);

    // Luz suave que acompaña a la cámara mientras se inspecciona una pieza.
    const inspectLight = new THREE.DirectionalLight(0xffffff, 0);
    scene.add(inspectLight, inspectLight.target);

    const current = () => scenes[state.mode];
    const findPart = (id) => current()?.parts.find((p) => p.id === id) ?? null;

    function forEachMaterial(object, fn) {
        object.traverse((child) => {
            if (!child.isMesh) return;
            (Array.isArray(child.material) ? child.material : [child.material]).forEach(fn);
        });
    }

    /* ---------- Encuadre ---------- */
    /** Caja de la pieza en el estado final de la vista (armada o explosionada), aunque la animación siga en curso. */
    function partBounds(part, t = state.mode === "tower" && state.exploded ? 1 : 0) {
        const { base, explode } = part.object.userData;
        if (!part.bounds) {
            part.object.updateWorldMatrix(true, true);
            part.bounds = new THREE.Box3();
            part.object.traverse((child) => {
                if (child.isMesh && !child.userData.isGlow) part.bounds.expandByObject(child, true);
            });
            if (base) part.bounds.translate(base.clone().sub(part.object.position));
        }
        const bounds = part.bounds.clone();
        return explode ? bounds.translate(explode.clone().multiplyScalar(t)) : bounds;
    }

    /** Posición de cámara desde la que la caja completa entra en pantalla, centrada. */
    function frameBox(bounds, direction, fill) {
        const target = bounds.getCenter(new THREE.Vector3());
        const toCamera = new THREE.Vector3(...direction).normalize();
        const right = new THREE.Vector3(0, 1, 0).cross(toCamera).normalize();
        const up = toCamera.clone().cross(right);
        const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * fill;
        const tanX = tanY * camera.aspect;
        let distance = 0;
        for (let i = 0; i < 8; i++) {
            const corner = new THREE.Vector3(
                i & 1 ? bounds.max.x : bounds.min.x,
                i & 2 ? bounds.max.y : bounds.min.y,
                i & 4 ? bounds.max.z : bounds.min.z
            ).sub(target);
            distance = Math.max(distance, corner.dot(toCamera) + Math.max(Math.abs(corner.dot(right)) / tanX, Math.abs(corner.dot(up)) / tanY));
        }
        const { min, max } = current().limits;
        return { target, position: target.clone().addScaledVector(toCamera, THREE.MathUtils.clamp(distance, min, max)) };
    }

    function framePart(part) {
        const views = VIEWS[state.mode];
        return frameBox(partBounds(part), views[part.id] ?? views.default, 0.66);
    }

    /** Vista general: la torre completa (armada o explosionada) o el cuarto. */
    function frameHome() {
        const s = current();
        if (state.mode === "tower") {
            const all = s.parts.reduce((bounds, part) => bounds.union(partBounds(part)), new THREE.Box3());
            return frameBox(all, s.camera.position.clone().sub(s.camera.target).toArray(), 0.78);
        }
        // En pantallas angostas la cámara se aleja para que el cuarto siga entrando.
        const offset = s.camera.position.clone().sub(s.camera.target).multiplyScalar(Math.max(1, 1.3 / camera.aspect));
        return { target: s.camera.target.clone(), position: s.camera.target.clone().add(offset.clampLength(s.limits.min, s.limits.max)) };
    }

    /** Lleva la cámara al encuadre y lo recuerda para repetirlo si cambia el tamaño del visor. */
    function applyFrame(getFrame, animate = true) {
        const { position, target } = getFrame();
        state.refit = getFrame;
        if (animate) {
            tweenCamera(position, target);
        } else {
            state.tween = null;
            camera.position.copy(position);
            controls.target.copy(target);
        }
        updateOccluders(position);
    }

    function partOf(object) {
        let node = object;
        while (node && !node.userData.partId) node = node.parent;
        return node?.userData.partId ?? null;
    }

    /** Piezas que tapan a la seleccionada vistas desde "eye": se ocultan para dejarla a la vista. */
    const occlusionRay = new THREE.Raycaster();
    function updateOccluders(eye) {
        state.occluders.clear();
        const part = state.selected && findPart(state.selected);
        if (!part) return;
        const goal = state.mode === "tower" && state.exploded ? 1 : 0;
        // Durante la animación las piezas aún no están en su sitio; se vuelve a calcular al terminar.
        if (state.mode === "tower" && Math.abs(state.explodeT - goal) > 0.02) return;

        const bounds = partBounds(part);
        const center = bounds.getCenter(new THREE.Vector3());
        const half = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.42);
        const blocked = new Map();
        current().group.updateWorldMatrix(true, true);
        for (let i = 0; i < 27; i++) {
            const point = new THREE.Vector3((i % 3) - 1, (Math.floor(i / 3) % 3) - 1, Math.floor(i / 9) - 1).multiply(half).add(center);
            const direction = point.clone().sub(eye);
            occlusionRay.far = direction.length();
            occlusionRay.set(eye, direction.normalize());
            const seen = new Set();
            for (const hit of occlusionRay.intersectObject(current().group, true)) {
                if (hit.object.userData.noPick) continue;
                const id = partOf(hit.object);
                if (id === part.id) break;
                if (id) seen.add(id);
            }
            seen.forEach((id) => blocked.set(id, (blocked.get(id) ?? 0) + 1));
        }
        blocked.forEach((count, id) => { if (count >= 2) state.occluders.add(id); });
    }

    const isDimmed = (part) => Boolean(state.selected) && part.id !== state.selected && (state.focus || state.occluders.has(part.id));

    function setHighlight(object, on) {
        forEachMaterial(object, (m) => {
            if (!m.emissive) return;
            if (on && m.userData.hlEmissive === undefined) {
                m.userData.hlEmissive = m.emissive.getHex();
                m.userData.hlIntensity = m.emissiveIntensity;
            }
            if (!on && m.userData.hlEmissive !== undefined) {
                m.emissive.setHex(m.userData.hlEmissive);
                m.emissiveIntensity = m.userData.hlIntensity;
                delete m.userData.hlEmissive;
                delete m.userData.hlIntensity;
            }
        });
    }

    /* ---------- Etiquetas ---------- */
    /** Crea una etiqueta por pieza, anclada sobre su caja; se mueve con ella al explosionar. */
    function buildLabels(s, mode) {
        const lift = mode === "room" ? 0.05 : 0.3;
        s.group.updateWorldMatrix(true, true);
        s.parts.forEach((part) => {
            const bounds = new THREE.Box3().setFromObject(part.object);
            if (bounds.isEmpty()) return;
            const top = new THREE.Vector3((bounds.min.x + bounds.max.x) / 2, bounds.max.y + lift, (bounds.min.z + bounds.max.z) / 2);

            const element = document.createElement("button");
            element.type = "button";
            element.className = "setup-viewer__label";
            element.textContent = labelText?.(part.id, part.label) ?? part.label;
            element.addEventListener("click", (event) => { event.stopPropagation(); select(part.id); });

            const label = new CSS2DObject(element);
            label.center.set(0.5, 1);
            label.position.copy(part.object.worldToLocal(top));
            label.visible = false;
            part.object.add(label);
            part.labelObject = label;
        });
    }

    /** El CSS2DRenderer no hereda la visibilidad del padre: se decide aquí cada cuadro. */
    function updateLabels() {
        Object.entries(scenes).forEach(([mode, s]) => s.parts.forEach((part) => {
            if (!part.labelObject) return;
            part.labelObject.visible = state.labels && mode === state.mode && part.object.visible && !isDimmed(part);
        }));
    }

    /** Separa las etiquetas que se pisan: baja cada una hasta encontrar un hueco libre. */
    const TOOLBAR_SPACE = 60;
    const projected = new THREE.Vector3();
    function spreadLabels() {
        if (!state.labels) return;
        const { clientWidth: w, clientHeight: h } = container;
        const placed = [];
        current().parts
            .filter((part) => part.labelObject?.visible)
            .map((part) => {
                const element = part.labelObject.element;
                projected.setFromMatrixPosition(part.labelObject.matrixWorld).project(camera);
                return { element, width: element.offsetWidth, height: element.offsetHeight, x: (projected.x + 1) * w / 2, y: (1 - projected.y) * h / 2 };
            })
            .sort((a, b) => a.y - b.y)
            .forEach((label) => {
                // "bottom" es el borde inferior de la etiqueta, que es donde está anclada.
                let bottom = Math.max(label.y, TOOLBAR_SPACE + label.height);
                for (const other of placed) {
                    const sameColumn = Math.abs(label.x - other.x) < (label.width + other.width) / 2 + 4;
                    if (sameColumn && bottom - label.height < other.bottom + 3 && bottom > other.bottom - other.height - 3) {
                        bottom = other.bottom + 3 + label.height;
                    }
                }
                label.element.style.marginTop = `${Math.round(bottom - label.y)}px`;
                placed.push({ ...label, bottom });
                placed.sort((a, b) => a.bottom - b.bottom);
            });
    }

    /** En el cuarto el giro va y vuelve por el lado abierto, para no pasar por detrás de las paredes. */
    function updateAutoRotate() {
        if (!controls.autoRotate) return;
        const speed = Math.abs(controls.autoRotateSpeed);
        if (state.mode === "tower") { controls.autoRotateSpeed = speed; return; }
        const angle = controls.getAzimuthalAngle();
        // Velocidad positiva: el ángulo disminuye.
        if (angle > 1.4) controls.autoRotateSpeed = speed;
        if (angle < -0.1) controls.autoRotateSpeed = -speed;
    }

    /* ---------- Aislar: atenúa todo menos la pieza seleccionada ---------- */
    function applyFade(part) {
        part.object.visible = part.fade > 0;
        forEachMaterial(part.object, (m) => {
            const base = (m.userData.fadeBase ??= { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite });
            const faded = part.fade < 0.999;
            const transparent = faded || base.transparent;
            if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
            m.depthWrite = faded ? false : base.depthWrite;
            m.opacity = base.opacity * part.fade;
        });
        part.object.traverse((child) => {
            if (!child.isMesh) return;
            child.userData.castShadowBase ??= child.castShadow;
            child.castShadow = part.fade > 0.5 && child.userData.castShadowBase;
        });
    }

    function updateFade(dt) {
        current().parts.forEach((part) => {
            // Lo que tapa a la pieza se oculta del todo; "Aislar" deja el resto como silueta.
            const goal = !isDimmed(part) ? 1 : state.occluders.has(part.id) ? 0 : 0.06;
            part.fade ??= 1;
            if (part.fade === goal) return;
            part.fade = Math.abs(goal - part.fade) < 0.01 || reduceMotion ? goal : part.fade + (goal - part.fade) * Math.min(dt * 8, 1);
            applyFade(part);
        });
    }

    function select(id, { animate = true } = {}) {
        const previous = state.selected && findPart(state.selected);
        if (previous) setHighlight(previous.object, false);
        previous?.labelObject?.element.classList.remove("is-active");

        const part = id ? findPart(id) : null;
        state.selected = part ? part.id : null;
        outline.visible = Boolean(part);
        part?.labelObject?.element.classList.add("is-active");

        state.occluders.clear();
        if (part) {
            state.selectedAt = performance.now();
            setHighlight(part.object, true);
            if (animate) applyFrame(() => framePart(part));
        }
        onSelect?.(state.selected, part?.label ?? null);
    }

    function tweenCamera(position, target, duration = 750) {
        state.tween = {
            fromPos: camera.position.clone(), toPos: position,
            fromTarget: controls.target.clone(), toTarget: target,
            start: performance.now(), duration: reduceMotion ? 1 : duration
        };
    }

    /* ---------- Modo ---------- */
    function setMode(mode) {
        if (state.mode === mode) return;
        if (state.selected) select(null);
        Object.values(scenes).forEach((s) => { s.group.visible = false; });
        const isNew = !scenes[mode];
        scenes[mode] ??= mode === "room" ? buildRoomScene() : buildTowerScene();
        const s = scenes[mode];
        if (!s.group.parent) scene.add(s.group);
        if (isNew) buildLabels(s, mode);
        s.group.visible = true;
        state.mode = mode;
        resize();

        controls.minDistance = s.limits.min;
        controls.maxDistance = s.limits.max;
        controls.maxPolarAngle = s.limits.maxPolar ?? Math.PI * 0.49;
        applyFrame(frameHome, false);
        camera.near = mode === "room" ? 0.02 : 0.1;
        camera.updateProjectionMatrix();
        scene.fog = mode === "room" ? null : new THREE.Fog(0x0b0b0e, 16, 34);

        setLights(state.lights);
        onPartsChange?.(s.parts.map(({ id, label }) => ({ id, label })), state.selected);
    }

    function setLights(on) {
        state.lights = on;
        rgbMaterials.forEach((m) => { m.emissiveIntensity = on ? m.userData.rgbBase : 0.06; });
        Object.values(scenes).forEach((s) => s.lights.forEach((light) => { light.intensity = on ? light.userData.rgbBase : 0; }));
        Object.values(scenes).forEach((s) => s.group.traverse((child) => {
            if (child.userData.isGlow) child.visible = on;
        }));
    }

    /* ---------- Interacción ---------- */
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDown = null;
    let hoverEvent = null;

    function pick(clientX, clientY) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObject(current().group, true);
        for (const hit of hits) {
            if (hit.object.userData.noPick || !hit.object.visible) continue;
            const part = findPart(partOf(hit.object));
            if (!part) return null;
            if (isDimmed(part)) continue; // lo atenuado no bloquea los clics
            return { ...part, x: clientX - rect.left, y: clientY - rect.top };
        }
        return null;
    }

    renderer.domElement.addEventListener("pointerdown", (e) => { pointerDown = { x: e.clientX, y: e.clientY }; });
    renderer.domElement.addEventListener("pointerup", (e) => {
        if (!pointerDown) return;
        const moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
        pointerDown = null;
        if (moved > 5) return;
        const hit = pick(e.clientX, e.clientY);
        select(hit ? hit.id : null);
    });
    renderer.domElement.addEventListener("pointermove", (e) => { hoverEvent = e; });
    renderer.domElement.addEventListener("pointerleave", () => {
        hoverEvent = null;
        renderer.domElement.style.cursor = "";
        onHover?.(null);
    });
    controls.addEventListener("start", () => { state.tween = null; state.refit = null; });

    /* ---------- Tamaño ---------- */
    function resize() {
        const { clientWidth: w, clientHeight: h } = container;
        if (!w || !h) return;
        renderer.setSize(w, h);
        composer.setSize(w, h);
        labelRenderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        if (state.mode && state.refit) applyFrame(state.refit, false);
    }
    new ResizeObserver(resize).observe(container);

    /* ---------- Bucle ---------- */
    const clock = new THREE.Clock();
    const checkedFrom = new THREE.Vector3();
    let checkedAt = 0;
    const ease = (t) => 1 - Math.pow(1 - t, 3);

    function tick() {
        if (!state.running) return;
        state.frame = requestAnimationFrame(tick);
        const dt = Math.min(clock.getDelta(), 0.2);
        const time = clock.elapsedTime;
        const s = current();

        // Vista explosionada
        if (state.mode === "tower") {
            const goal = state.exploded ? 1 : 0;
            state.explodeT += (goal - state.explodeT) * Math.min(dt * (reduceMotion ? 60 : 5), 1);
            if (Math.abs(goal - state.explodeT) < 0.001) state.explodeT = goal;
            const t = ease(state.explodeT);
            s.group.traverse((child) => {
                const { base, explode } = child.userData;
                if (base && explode) child.position.copy(base).addScaledVector(explode, t);
                if (child.userData.isCables) child.visible = state.explodeT < 0.05 && (!state.selected || state.selected === "case");
                if (child.userData.isGlass) child.visible = !state.occluders.has("case");
                if (child.userData.isGlass) child.children[0].material.opacity = 0.1 * (1 - t * 0.7);
            });
        }

        if (!reduceMotion && state.lights) rotors.forEach((rotor) => { rotor.rotation.z += dt * 9; });

        // Resaltado de la pieza seleccionada
        const selected = state.selected && findPart(state.selected);
        if (selected) {
            outline.box.copy(partBounds(selected, 0));
            const { base } = selected.object.userData;
            if (base) outline.box.translate(selected.object.position.clone().sub(base));
            // Destello al seleccionar que se apaga, para que la pieza se vea con sus colores reales.
            const pulse = 0.02 + 0.28 * Math.max(0, 1 - (performance.now() - state.selectedAt) / 900);
            forEachMaterial(selected.object, (m) => {
                if (m.userData.hlEmissive === undefined) return;
                if (m.userData.hlEmissive === 0x000000) { m.emissive.setHex(AMBER); m.emissiveIntensity = pulse; }
            });
        }

        // Transición de cámara
        if (state.tween) {
            const k = Math.min((performance.now() - state.tween.start) / state.tween.duration, 1);
            const e = ease(k);
            camera.position.lerpVectors(state.tween.fromPos, state.tween.toPos, e);
            controls.target.lerpVectors(state.tween.fromTarget, state.tween.toTarget, e);
            if (k === 1) state.tween = null;
        }

        // Al girar la cámara cambian las piezas que estorban
        if (selected && !state.tween && performance.now() - checkedAt > 250 && (state.mode === "tower" && state.explodeT % 1 !== 0 || !checkedFrom.equals(camera.position))) {
            checkedAt = performance.now();
            checkedFrom.copy(camera.position);
            updateOccluders(camera.position);
        }

        // Hover
        if (hoverEvent) {
            const hit = pick(hoverEvent.clientX, hoverEvent.clientY);
            renderer.domElement.style.cursor = hit ? "pointer" : "";
            onHover?.(hit ? { id: hit.id, label: hit.label, x: hit.x, y: hit.y } : null);
            hoverEvent = null;
        }

        updateFade(dt);
        updateLabels();
        updateAutoRotate();
        controls.update(dt); // con dt, el giro va igual de rápido en cualquier equipo
        inspectLight.intensity += ((selected ? 1.4 : 0) - inspectLight.intensity) * Math.min(dt * 6, 1);
        inspectLight.position.copy(camera.position);
        inspectLight.target.position.copy(controls.target);
        composer.render();
        labelRenderer.render(scene, camera);
        spreadLabels();
    }

    return {
        setMode,
        select: (id) => select(id),
        selected: () => state.selected,
        setExploded(on) {
            state.exploded = on;
            const part = state.selected && findPart(state.selected);
            applyFrame(part ? () => framePart(part) : frameHome);
        },
        setAutoRotate(on) { controls.autoRotate = on; },
        setLights,
        setFocus(on) { state.focus = on; },
        setLabels(on) { state.labels = on; },
        /** Devuelve la vista actual como PNG (data URL). Se renderiza y se lee en el mismo paso. */
        capture() {
            controls.update();
            composer.render();
            return renderer.domElement.toDataURL("image/png");
        },
        reset() {
            select(null, { animate: false });
            applyFrame(frameHome);
        },
        resume() {
            if (state.running) return;
            state.running = true;
            resize();
            clock.getDelta();
            tick();
        },
        pause() {
            state.running = false;
            cancelAnimationFrame(state.frame);
        }
    };
}
