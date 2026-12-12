/* ==========================================================================
   MI SETUP PC · INTERACCIÓN
   La página la arma el servidor (SetupService + vistas Razor). Este script solo
   maneja las pestañas, la ficha de cada pieza y el visor 3D. Los datos de las
   piezas llegan serializados desde C# en #setup-data.
   ========================================================================== */

const SETUP_DATA = JSON.parse(document.getElementById("setup-data").textContent);

/* ---------- Utilidades ---------- */
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const allParts = () => [...SETUP_DATA.torre, ...SETUP_DATA.perifericos];
const findPart = (id) => allParts().find((p) => p.id === id) ?? allParts().find((p) => p.part3d === id) ?? null;
const findZone = (id) => SETUP_DATA.zonas.find((z) => z.id === id || z.part3d === id) ?? null;
const sceneFor = (part) => (part?.area === "TORRE" ? "tower" : "room");

/* ---------- Pestañas ---------- */
function selectTab(name) {
    document.querySelectorAll("[data-tab]").forEach((tab) => {
        const active = tab.dataset.tab === name;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
        document.getElementById(tab.getAttribute("aria-controls")).hidden = !active;
    });
}

/* ---------- Ficha de pieza ---------- */
const partModalEl = document.getElementById("setup-part-modal");
const partModal = bootstrap.Modal.getOrCreateInstance(partModalEl);
let currentPart = null;

function openPart(id) {
    const part = findPart(id);
    if (!part) return;
    currentPart = part;

    document.getElementById("setup-part-kicker-icon").className = `bi ${part.icono}`;
    document.getElementById("setup-part-kicker").textContent = `${part.slot.toUpperCase()} / ${part.area === "TORRE" ? "MI PC GAMER" : "PERIFÉRICOS"}`;
    document.getElementById("setup-part-title").textContent = part.modelo;
    document.getElementById("setup-part-subtitle").textContent = [part.marca, `en el setup desde ${part.fechaTexto}`].filter(Boolean).join(" · ");
    document.getElementById("setup-part-location").textContent = part.ubicacion;
    document.getElementById("setup-part-caption").textContent = part.precioTexto;

    const brand = document.getElementById("setup-part-brand");
    brand.classList.toggle("setup-part__brand--photo", Boolean(part.imagenUrl));
    brand.classList.toggle("setup-part__brand--logo", !part.imagenUrl && Boolean(part.logoUrl));
    brand.innerHTML = part.imagenUrl
        ? `<img src="${escapeHtml(part.imagenUrl)}" alt="${escapeHtml(part.modelo)}" />`
        : part.logoUrl
            ? `<img src="${escapeHtml(part.logoUrl)}" alt="" />`
            : `<i class="bi ${escapeHtml(part.icono)}"></i>`;

    const status = document.getElementById("setup-part-status");
    status.className = `gaming-status-badge gaming-status-badge--${part.estadoClase}`;
    status.textContent = part.estado;
    document.getElementById("setup-part-type").textContent = part.slot;

    document.getElementById("setup-part-specs").innerHTML = part.ficha.map((spec) => `
        <div class="gaming-dialog__field"><dt>${escapeHtml(spec.etiqueta)}</dt><dd>${escapeHtml(spec.valor)}</dd></div>`).join("");

    const story = document.getElementById("setup-part-story");
    story.hidden = !part.historia;
    story.previousElementSibling.hidden = !part.historia;
    story.querySelector("span").textContent = part.historia ?? "";

    document.getElementById("setup-part-3d").hidden = !part.part3d;
    partModal.show();
}

/* ---------- Visores 3D ---------- */
// Si dos piezas comparten modelo 3D (por ejemplo, dos SSD), manda la que se abrió.
const openedParts = new Map();
const VIEWER_SRC = document.getElementById("setup-hub").dataset.viewerSrc;
const DEFAULT_PART = { tower: "gpu", room: "monitor-main" };

function describe3dItem(id) {
    const part = findPart(openedParts.get(id) ?? id);
    if (part) return { title: part.modelo, kicker: part.slot, icon: part.icono, part, specs: part.specs };
    const zone = findZone(id);
    if (zone) return { title: zone.nombre, kicker: "Zona del cuarto", icon: zone.icono, zone };
    return null;
}

/** Une una escena 3D con su barra de botones, su lista y su panel (vista _SetupVisor). */
function createStage(mode) {
    const root = document.querySelector(`[data-viewer="${mode}"]`);
    const el = (name) => root.querySelector(`[data-viewer-el="${name}"]`);
    const button = (action) => root.querySelector(`[data-viewer-action="${action}"]`);
    let viewer = null;
    let loading = null;

    function load() {
        loading ??= import(VIEWER_SRC).then((module) => {
            viewer = module.createSetupViewer(el("stage"), {
                inline: mode === "room",
                onSelect: renderSelection,
                onPartsChange: renderParts,
                onHover: renderTooltip,
                labelText: (id, label) => describe3dItem(id)?.title ?? label
            });
            viewer.setMode(mode);
            el("loading").hidden = true;
            return viewer;
        }).catch((error) => {
            console.error(error);
            const box = el("loading");
            box.classList.add("is-error");
            box.innerHTML = '<i class="bi bi-exclamation-triangle" aria-hidden="true"></i><span>No se pudo cargar el visor 3D. Revisa tu conexión y recarga la página.</span>';
            return null;
        });
        return loading;
    }

    function renderParts(parts, selectedId) {
        el("parts").innerHTML = parts.map((p) => {
            const info = describe3dItem(p.id);
            return `
            <button type="button" role="option" class="setup-viewer__part ${p.id === selectedId ? "is-active" : ""}" data-viewer-part="${p.id}" aria-selected="${p.id === selectedId}">
                <i class="bi ${info?.icon ?? "bi-box"}" aria-hidden="true"></i>
                <span>${escapeHtml(p.label)}${info && info.title !== p.label ? `<small>${escapeHtml(info.title)}</small>` : ""}</span>
            </button>`;
        }).join("");
    }

    function renderSelection(id, label) {
        root.querySelectorAll("[data-viewer-part]").forEach((btn) => {
            const active = btn.dataset.viewerPart === id;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-selected", String(active));
        });

        const heading = '<span class="gaming-dialog__section-label">PIEZA SELECCIONADA <i class="bi bi-cursor" aria-hidden="true"></i></span>';
        if (!id) {
            // Sin pieza elegida no hay nada que aislar: el botón se apaga solo.
            button("focus").setAttribute("aria-pressed", "false");
            viewer?.setFocus(false);
            el("selected").innerHTML = `${heading}
                <div class="setup-viewer__empty"><i class="bi bi-hand-index" aria-hidden="true"></i><p>Selecciona una pieza en la escena o en la lista para ver sus detalles.</p></div>`;
            return;
        }

        const info = describe3dItem(id);
        const specs = info?.specs ? info.specs.slice(0, 4) : [];
        const zoneItems = info?.zone ? info.zone.items : [];
        el("selected").innerHTML = `${heading}
            <div class="setup-viewer__card">
                <span class="setup-viewer__card-kicker"><i class="bi ${info?.icon ?? "bi-box"}" aria-hidden="true"></i> ${escapeHtml((info?.kicker ?? "Elemento").toUpperCase())}</span>
                <h3>${escapeHtml(info?.title ?? label)}</h3>
                ${specs.length ? `<dl>${specs.map((spec) => `<div><dt>${escapeHtml(spec.etiqueta)}</dt><dd>${escapeHtml(spec.valor)}</dd></div>`).join("")}</dl>` : ""}
                ${zoneItems.length ? `<ul>${zoneItems.map((i) => `<li><i class="bi ${i.listo ? "bi-check2" : "bi-hourglass-split"}" aria-hidden="true"></i>${escapeHtml(i.nombre)}</li>`).join("")}</ul>` : ""}
                ${!info ? `<p>${escapeHtml(label)} forma parte de la escena del cuarto.</p>` : ""}
                ${info?.part ? `<button type="button" class="btn gaming-btn gaming-btn--secondary w-100" data-open-part="${info.part.id}"><i class="bi bi-journal-text" aria-hidden="true"></i> Ver ficha completa</button>` : ""}
            </div>`;
    }

    function renderTooltip(hit) {
        const tooltip = el("tooltip");
        tooltip.hidden = !hit;
        if (!hit) return;
        tooltip.textContent = describe3dItem(hit.id)?.title ?? hit.label;
        tooltip.style.transform = `translate(${hit.x + 14}px, ${hit.y + 14}px)`;
    }

    function runAction(control) {
        if (!viewer) return;
        const name = control.dataset.viewerAction;
        if (name === "reset") { viewer.reset(); return; }
        if (name === "capture") {
            const link = document.createElement("a");
            link.href = viewer.capture();
            link.download = `mi-setup-${mode === "room" ? "cuarto" : "pc"}.png`;
            link.click();
            return;
        }
        const next = control.getAttribute("aria-pressed") !== "true";
        control.setAttribute("aria-pressed", String(next));
        if (name === "explode") viewer.setExploded(next);
        if (name === "rotate") viewer.setAutoRotate(next);
        if (name === "lights") viewer.setLights(next);
        if (name === "labels") viewer.setLabels(next);
        if (name === "focus") {
            // Si aún no hay pieza elegida, empieza por la principal de la escena.
            if (next && !viewer.selected()) viewer.select(DEFAULT_PART[mode]);
            viewer.setFocus(next);
        }
    }

    root.addEventListener("click", (event) => {
        const scenePart = event.target.closest("[data-viewer-part]");
        if (scenePart) { viewer?.select(scenePart.dataset.viewerPart); return; }
        const action = event.target.closest("[data-viewer-action]");
        if (action) runAction(action);
    });

    return {
        root,
        load,
        async show(focus) {
            const instance = await load();
            if (focus) instance?.select(focus);
            else instance?.reset();
        },
        resume: async () => (await load())?.resume(),
        pause: () => viewer?.pause()
    };
}

const towerStage = createStage("tower");
const roomStage = createStage("room");

/* ---------- Mi PC: en una ventana ---------- */
const viewerModalEl = document.getElementById("setup-viewer-modal");
const viewerModal = bootstrap.Modal.getOrCreateInstance(viewerModalEl);
let towerFocus = null;

viewerModalEl.addEventListener("shown.bs.modal", async () => {
    await towerStage.resume();
    // Si se cerró mientras cargaba, no queda dibujando en segundo plano.
    if (!viewerModalEl.classList.contains("show")) { towerStage.pause(); return; }
    towerStage.show(towerFocus);
});
viewerModalEl.addEventListener("hidden.bs.modal", () => towerStage.pause());

/* ---------- Mi cuarto: dentro de la página ---------- */
let roomNearby = false;

/** El cuarto solo se dibuja mientras está a la vista y no hay una ventana encima. */
async function syncRoom() {
    const shouldRun = () => roomNearby && !document.querySelector(".modal.show");
    if (shouldRun()) await roomStage.resume();
    if (!shouldRun()) roomStage.pause();
}
new IntersectionObserver(([entry]) => { roomNearby = entry.isIntersecting; syncRoom(); }, { rootMargin: "200px 0px" }).observe(roomStage.root);
document.addEventListener("shown.bs.modal", syncRoom);
document.addEventListener("hidden.bs.modal", syncRoom);

/** Abre "Mi PC" en su ventana o baja hasta el cuarto, y enfoca la pieza pedida. */
function openViewer(mode, focus = null) {
    if (mode === "room") {
        const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        roomStage.root.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" });
        roomStage.show(focus);
        return;
    }
    towerFocus = focus;
    viewerModal.show();
}

/* ---------- Eventos ---------- */
document.addEventListener("click", (event) => {
    const open3d = event.target.closest("[data-open-viewer]");
    if (open3d) { openViewer(open3d.dataset.openViewer); return; }

    const part3d = event.target.closest("[data-part-3d]");
    if (part3d) {
        const part = findPart(part3d.getAttribute("data-part-3d"));
        if (!part) return;
        openedParts.set(part.part3d, part.id);
        openViewer(sceneFor(part), part.part3d);
        return;
    }

    const zone3d = event.target.closest("[data-zone-3d]");
    if (zone3d) { openViewer("room", findZone(zone3d.getAttribute("data-zone-3d"))?.part3d); return; }

    const card = event.target.closest("[data-part-id]");
    if (card) { openPart(card.dataset.partId); return; }

    const openPartBtn = event.target.closest("[data-open-part]");
    if (openPartBtn) {
        const id = openPartBtn.dataset.openPart;
        if (viewerModalEl.classList.contains("show")) {
            viewerModalEl.addEventListener("hidden.bs.modal", () => openPart(id), { once: true });
            viewerModal.hide();
        } else {
            openPart(id);
        }
        return;
    }

    const tab = event.target.closest("[data-tab]");
    if (tab) selectTab(tab.dataset.tab);
});

document.addEventListener("keydown", (event) => {
    const tab = event.target.closest?.("[data-tab]");
    if (tab && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
        const tabs = [...document.querySelectorAll("[data-tab]")];
        const step = event.key === "ArrowRight" ? 1 : -1;
        const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
        selectTab(next.dataset.tab);
        next.focus();
        return;
    }

    const card = event.target.closest?.("[data-part-id]");
    if (card && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        openPart(card.dataset.partId);
    }
});

document.getElementById("setup-part-3d").addEventListener("click", () => {
    if (!currentPart) return;
    const mode = sceneFor(currentPart);
    const focus = currentPart.part3d;
    openedParts.set(focus, currentPart.id);
    partModal.hide();
    partModalEl.addEventListener("hidden.bs.modal", () => openViewer(mode, focus), { once: true });
});
