/* ==========================================================================
   MI SETUP PC
   Fase de diseño: los datos viven en SETUP_DATA (ejemplo). Cuando exista la API,
   basta con reemplazar ese objeto por la respuesta del servidor con la misma forma.
   ========================================================================== */

const SETUP_DATA = {
    // Piezas dentro del gabinete. "part3d" enlaza cada pieza con su modelo en el visor.
    torre: [
        { id: "cpu", slot: "Procesador", icon: "bi-cpu", marca: "AMD", logo: "amd", modelo: "Ryzen 7 7800X3D", estado: "INSTALADO", precio: 1690, consumo: 120, fecha: "2025-03-14", part3d: "cpu",
          specs: { "Núcleos / hilos": "8 / 16", "Frecuencia": "4.2 – 5.0 GHz", "Caché L3": "96 MB 3D V-Cache", "Socket": "AM5" },
          historia: "El salto a AM5. La caché 3D marcó la diferencia en los juegos que más horas me acompañan." },
        { id: "gpu", slot: "Tarjeta gráfica", icon: "bi-gpu-card", marca: "NVIDIA", logo: "nvidia", modelo: "GeForce RTX 4070 SUPER", estado: "INSTALADO", precio: 2799, consumo: 220, fecha: "2024-11-02", part3d: "gpu",
          specs: { "VRAM": "12 GB GDDR6X", "Ensambladora": "MSI Ventus 3X", "Conector": "16-pin 12VHPWR", "Objetivo": "1440p alto" },
          historia: "La pieza que más esperé. Llegó para que el monitor de 165 Hz por fin tuviera sentido." },
        { id: "mobo", slot: "Placa madre", icon: "bi-motherboard", marca: "ASUS", logo: "rog", modelo: "ROG Strix B650-A Gaming WiFi", estado: "INSTALADO", precio: 1050, consumo: 45, fecha: "2025-03-14", part3d: "mobo",
          specs: { "Chipset": "AMD B650", "Formato": "ATX", "Ranuras M.2": "3 (PCIe 4.0)", "Red": "Wi-Fi 6E · 2.5 GbE" },
          historia: "Blanca y sobria, con Wi-Fi integrado para no depender del cable en el cuarto." },
        { id: "ram", slot: "Memoria RAM", icon: "bi-memory", marca: "Corsair", logo: "corsair", modelo: "Vengeance RGB 32 GB (2×16)", estado: "INSTALADO", precio: 480, consumo: 10, fecha: "2025-03-14", part3d: "ram",
          specs: { "Tipo": "DDR5", "Velocidad": "6000 MT/s · CL30", "Perfil": "AMD EXPO", "Iluminación": "RGB" },
          historia: "El punto dulce de DDR5 para AM5: rápida, estable y con un toque de luz." },
        { id: "ssd", slot: "Almacenamiento", icon: "bi-device-ssd", marca: "Kingston", logo: "kingston", modelo: "KC3000 2 TB NVMe", estado: "INSTALADO", precio: 520, consumo: 8, fecha: "2025-03-14", part3d: "ssd",
          specs: { "Interfaz": "PCIe 4.0 ×4", "Lectura": "7000 MB/s", "Uso": "Sistema y juegos", "Disipador": "Placa madre" },
          historia: "Toda la biblioteca a un par de segundos de distancia." },
        { id: "cooler", slot: "Refrigeración", icon: "bi-fan", marca: "DeepCool", logo: "deepcool", modelo: "AK620 Digital", estado: "INSTALADO", precio: 330, consumo: 5, fecha: "2025-03-20", part3d: "cooler",
          specs: { "Tipo": "Aire · doble torre", "Ventiladores": "2 × 120 mm", "Pantalla": "Temperatura en vivo", "TDP soportado": "260 W" },
          historia: "Aire antes que líquido: silencioso, sin mantenimiento y con la temperatura siempre a la vista." },
        { id: "psu", slot: "Fuente de poder", icon: "bi-plug", marca: "Corsair", logo: "corsair", modelo: "RM850e", estado: "INSTALADO", precio: 520, consumo: 0, capacidad: 850, fecha: "2024-11-02", part3d: "psu",
          specs: { "Potencia": "850 W", "Certificación": "80 PLUS Gold", "Modular": "Total", "ATX": "3.0 · PCIe 5.0" },
          historia: "Margen de sobra para la gráfica actual y para la siguiente." },
        { id: "case", slot: "Gabinete", icon: "bi-pc", marca: "NZXT", logo: "nzxt", modelo: "H5 Flow", estado: "INSTALADO", precio: 390, consumo: 6, fecha: "2025-03-14", part3d: "case",
          specs: { "Formato": "Media torre ATX", "Panel": "Vidrio templado", "Ventiladores": "4 × 120 mm", "Flujo": "Frontal perforado" },
          historia: "Vidrio lateral para ver el camino por dentro y frente perforado para que respire." }
    ],

    // Pantallas, control, audio y captura.
    perifericos: [
        { id: "monitor-main", grupo: "PANTALLA", slot: "Monitor principal", icon: "bi-display", marca: "LG", logo: "lg", modelo: "UltraGear 27GR75Q", estado: "INSTALADO", precio: 1199, fecha: "2024-06-20", part3d: "monitor-main",
          specs: { "Tamaño": "27\" IPS", "Resolución": "2560 × 1440", "Frecuencia": "165 Hz", "Respuesta": "1 ms GtG" },
          historia: "El primer salto a 1440p y alta frecuencia. Ya no hay vuelta atrás." },
        { id: "monitor-side", grupo: "PANTALLA", slot: "Monitor secundario", icon: "bi-window-sidebar", marca: "Samsung", logo: "samsung", modelo: "S24 Essential", estado: "INSTALADO", precio: 480, fecha: "2022-02-10", part3d: "monitor-side",
          specs: { "Tamaño": "24\" IPS", "Resolución": "1920 × 1080", "Frecuencia": "75 Hz", "Uso": "Guías, chat y música" },
          historia: "Fue el principal. Hoy acompaña de lado con guías, Discord y la música." },
        { id: "keyboard", grupo: "CONTROL", slot: "Teclado", icon: "bi-keyboard", marca: "Logitech", logo: "logitech", modelo: "G Pro X TKL", estado: "INSTALADO", precio: 690, fecha: "2024-12-24", part3d: "keyboard",
          specs: { "Formato": "TKL", "Switches": "GX Brown táctil", "Conexión": "Lightspeed / BT", "Iluminación": "RGB" },
          historia: "Sin teclado numérico para dejarle espacio al mouse." },
        { id: "mouse", grupo: "CONTROL", slot: "Mouse", icon: "bi-mouse", marca: "Logitech", logo: "logitech", modelo: "G502 X Plus", estado: "INSTALADO", precio: 520, fecha: "2024-12-24", part3d: "mouse",
          specs: { "Sensor": "HERO 25K", "Conexión": "Lightspeed", "Peso": "106 g", "Botones": "13 programables" },
          historia: "El clásico de siempre, ahora sin cable." },
        { id: "mousepad", grupo: "CONTROL", slot: "Mousepad", icon: "bi-square", marca: "SteelSeries", logo: "steelseries", modelo: "QcK Heavy XXL", estado: "INSTALADO", precio: 160, fecha: "2023-08-05", part3d: "mousepad",
          specs: { "Tamaño": "900 × 400 mm", "Grosor": "6 mm", "Superficie": "Tela micro-tejida", "Base": "Goma antideslizante" },
          historia: "Cubre todo el escritorio y lo protege." },
        { id: "headset", grupo: "AUDIO", slot: "Audífonos", icon: "bi-headphones", marca: "HyperX", logo: "hyperx", modelo: "Cloud II Wireless", estado: "INSTALADO", precio: 450, fecha: "2023-12-20", part3d: "headset",
          specs: { "Audio": "7.1 virtual", "Batería": "30 h", "Conexión": "2.4 GHz", "Micrófono": "Desmontable" },
          historia: "Cómodos para sesiones largas, incluso de noche." },
        { id: "mic", grupo: "CAPTURA", slot: "Micrófono", icon: "bi-mic", marca: "HyperX", logo: "hyperx", modelo: "QuadCast S", estado: "INSTALADO", precio: 560, fecha: "2024-03-10", part3d: "mic",
          specs: { "Patrones": "4 polares", "Conexión": "USB-C", "Montaje": "Brazo articulado", "Extra": "Tap-to-mute" },
          historia: "Para las partidas con amigos y, algún día, para grabar." },
        { id: "speakers", grupo: "AUDIO", slot: "Parlantes", icon: "bi-speaker", marca: "Logitech", logo: "logitech", modelo: "Z407", estado: "INSTALADO", precio: 330, fecha: "2022-07-15", part3d: "speakers",
          specs: { "Potencia": "80 W pico", "Subwoofer": "Sí", "Conexión": "BT / 3.5 mm / USB", "Control": "Dial inalámbrico" },
          historia: "Para cuando no quiero aislarme con los audífonos." },
        { id: "webcam", grupo: "CAPTURA", slot: "Cámara", icon: "bi-webcam", marca: "Logitech", logo: "logitech", modelo: "C920s", estado: "INSTALADO", precio: 260, fecha: "2021-09-01", part3d: "webcam",
          specs: { "Resolución": "1080p 30 fps", "Enfoque": "Automático", "Privacidad": "Tapa física", "Montaje": "Sobre monitor" },
          historia: "Llegó con las clases virtuales y se quedó." }
    ],

    // Zonas del cuarto. "hotspot" ubica el número sobre el plano (porcentaje del SVG).
    zonas: [
        { id: "desk", nombre: "Escritorio", icon: "bi-easel2", hotspot: { x: 30, y: 16 }, part3d: "desk",
          resumen: "La base de todo: espacio para dos pantallas y la torre a la mano.",
          items: [
              { nombre: "Escritorio recto", detalle: "170 × 70 cm · tablero negro mate", estado: "LISTO" },
              { nombre: "Brazo para monitor", detalle: "Doble, a gas", estado: "PLANEADO" },
              { nombre: "Bandeja de cables", detalle: "Bajo el tablero", estado: "LISTO" }
          ] },
        { id: "chair", nombre: "Silla y ergonomía", icon: "bi-person-arms-up", hotspot: { x: 24, y: 40 }, part3d: "chair",
          resumen: "Donde paso más horas que en cualquier otro lugar del cuarto.",
          items: [
              { nombre: "Silla ergonómica", detalle: "Soporte lumbar y apoyabrazos 3D", estado: "LISTO" },
              { nombre: "Reposapiés", detalle: "Inclinación regulable", estado: "PLANEADO" }
          ] },
        { id: "light", nombre: "Iluminación", icon: "bi-lightbulb", hotspot: { x: 52, y: 6 }, part3d: "led",
          resumen: "Luz indirecta para cuidar la vista y darle carácter al rincón.",
          items: [
              { nombre: "Tira LED tras el escritorio", detalle: "Ámbar cálido · 2 m", estado: "LISTO" },
              { nombre: "Lámpara de escritorio", detalle: "Luz neutra regulable", estado: "LISTO" },
              { nombre: "Barra de luz para monitor", detalle: "Sin reflejos en pantalla", estado: "PLANEADO" }
          ] },
        { id: "power", nombre: "Energía", icon: "bi-plug", hotspot: { x: 5, y: 35 }, part3d: "ups",
          resumen: "Protección ante los cortes y picos de luz.",
          items: [
              { nombre: "UPS 1000 VA", detalle: "≈ 10 min de respaldo", estado: "LISTO" },
              { nombre: "Regleta con supresor", detalle: "6 tomas · 2 USB", estado: "LISTO" }
          ] },
        { id: "network", nombre: "Red", icon: "bi-router", hotspot: { x: 5, y: 49 }, part3d: "router",
          resumen: "Conexión estable para jugar en línea sin sorpresas.",
          items: [
              { nombre: "Router TP-Link Archer AX55", detalle: "Wi-Fi 6 · en el estante", estado: "LISTO" },
              { nombre: "Cable Cat 6 a la torre", detalle: "Menor latencia que Wi-Fi", estado: "PLANEADO" }
          ] },
        { id: "ambient", nombre: "Ambiente", icon: "bi-flower1", hotspot: { x: 92, y: 26 }, part3d: "shelf",
          resumen: "Lo que hace que el rincón se sienta propio.",
          items: [
              { nombre: "Estante de colección", detalle: "Juegos físicos y figuras", estado: "LISTO" },
              { nombre: "Planta", detalle: "Junto a la ventana", estado: "LISTO" },
              { nombre: "Paneles acústicos", detalle: "Para el micrófono", estado: "PLANEADO" }
          ] }
    ],

    ergonomia: [
        { texto: "Monitor a la altura de los ojos", detalle: "El borde superior al nivel de la mirada.", cumple: true },
        { texto: "Distancia ojos–pantalla de 50 a 70 cm", detalle: "Aproximadamente un brazo extendido.", cumple: true },
        { texto: "Codos a 90° sobre el escritorio", detalle: "Hombros relajados al teclear.", cumple: true },
        { texto: "Soporte lumbar", detalle: "La espalda baja apoyada en el respaldo.", cumple: true },
        { texto: "Pies apoyados en el suelo", detalle: "O sobre un reposapiés.", cumple: false },
        { texto: "Luz que no se refleja en la pantalla", detalle: "Ventana a un lado, no detrás.", cumple: true },
        { texto: "Pausa activa cada hora", detalle: "Regla 20-20-20 para la vista.", cumple: false }
    ],

    // Dinero ya separado para las mejoras.
    ahorroMejoras: 520,

    // Plan de mejoras. "impacto" va de 1 a 5; "ver3d" abre el visor en la escena y pieza indicadas.
    mejoras: [
        { nombre: "Brazo doble para monitores", area: "CUARTO", prioridad: "ALTA", precio: 260, impacto: 4, icon: "bi-arrows-move",
          motivo: "Libera unos 30 cm de escritorio y deja ambas pantallas a la altura de los ojos.", reemplaza: "Bases de los monitores", ver3d: { mode: "room", focus: "desk" } },
        { nombre: "Cable Cat 6 hasta la torre", area: "CUARTO", prioridad: "ALTA", precio: 45, impacto: 3, icon: "bi-ethernet",
          motivo: "Ping estable en partidas competitivas, sin depender del Wi-Fi.", ver3d: { mode: "room", focus: "router" } },
        { nombre: "Segundo SSD NVMe 2 TB", area: "TORRE", prioridad: "MEDIA", precio: 480, impacto: 3, icon: "bi-device-ssd",
          motivo: "La biblioteca no deja de crecer: juegos aparte del sistema.", ver3d: { mode: "tower", focus: "ssd" } },
        { nombre: "Reposapiés ergonómico", area: "CUARTO", prioridad: "MEDIA", precio: 120, impacto: 3, icon: "bi-person-arms-up",
          motivo: "Cierra el único punto pendiente del checklist ergonómico.", ver3d: { mode: "room", focus: "chair" } },
        { nombre: "Monitor OLED 27\" 240 Hz", area: "PERIFÉRICOS", prioridad: "BAJA", precio: 3200, impacto: 5, icon: "bi-display",
          motivo: "Negros reales y más fluidez. El LG actual pasaría a ser el secundario.", reemplaza: "Samsung S24 (secundario)", ver3d: { mode: "room", focus: "monitor-main" } },
        { nombre: "Paneles acústicos", area: "CUARTO", prioridad: "BAJA", precio: 220, impacto: 2, icon: "bi-soundwave",
          motivo: "Menos eco en el cuarto: mejor audio del micrófono.", ver3d: { mode: "room", focus: "shelf" } }
    ]
};

/* ---------- Utilidades ---------- */
const currency = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN", maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat("es-PE", { day: "2-digit", month: "short", year: "numeric" });
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const formatDate = (iso) => (iso ? dateFormat.format(new Date(`${iso}T00:00:00`)) : "Sin fecha");
const logoUrl = (logo) => (logo ? `/images/logos/${logo}.svg` : "");
const allParts = () => [...SETUP_DATA.torre, ...SETUP_DATA.perifericos];
const findPart = (id) => allParts().find((p) => p.id === id || p.part3d === id) ?? null;
const findZone = (id) => SETUP_DATA.zonas.find((z) => z.id === id || z.part3d === id) ?? null;

const STATUS_CLASS = { INSTALADO: "completado", PLANEADO: "deseado", LISTO: "completado" };

function brandMark(part, size = "") {
    const fallback = `<i class="bi ${escapeHtml(part.icon)}" aria-hidden="true"></i>`;
    if (!part.logo) return `<span class="setup-brand ${size}">${fallback}</span>`;
    return `<span class="setup-brand ${size}"><img src="${logoUrl(part.logo)}" alt="" loading="lazy" data-fallback-icon="${escapeHtml(part.icon)}" /></span>`;
}

function bindLogoFallbacks(root) {
    root.querySelectorAll("img[data-fallback-icon]").forEach((img) => {
        img.addEventListener("error", () => {
            img.replaceWith(Object.assign(document.createElement("i"), { className: `bi ${img.dataset.fallbackIcon}` }));
        }, { once: true });
    });
}

/* ---------- Resumen ---------- */
function renderSummary() {
    const installed = allParts().filter((p) => p.estado === "INSTALADO");
    const roomItems = SETUP_DATA.zonas.reduce((total, zone) => total + zone.items.filter((i) => i.estado === "LISTO").length, 0);
    const investment = installed.reduce((total, p) => total + (p.precio ?? 0), 0);
    const draw = SETUP_DATA.torre.reduce((total, p) => total + (p.consumo ?? 0), 0);
    const next = SETUP_DATA.mejoras[0];

    const set = (key, value) => { const el = document.querySelector(`[data-setup-summary="${key}"]`); if (el) el.textContent = value; };
    set("piezas", installed.length + roomItems);
    set("piezasDetalle", `${SETUP_DATA.torre.length} en la torre · ${SETUP_DATA.perifericos.length} periféricos · ${roomItems} del cuarto`);
    set("inversion", currency.format(investment));
    set("consumo", `${draw} W`);
    set("upgrade", next?.nombre ?? "Por definir");
    set("upgradeDetalle", next ? `${currency.format(next.precio)} · prioridad ${next.prioridad.toLowerCase()}` : "en el horizonte");
}

/* ---------- Tarjetas de piezas ---------- */
function partCard(part, index) {
    const status = STATUS_CLASS[part.estado] ?? "";
    const highlight = Object.entries(part.specs ?? {}).slice(0, 2)
        .map(([k, v]) => `<li><small>${escapeHtml(k)}</small><span>${escapeHtml(v)}</span></li>`).join("");

    return `
        <article class="setup-part card" tabindex="0" role="button" data-part-id="${escapeHtml(part.id)}" data-group="${escapeHtml(part.grupo ?? "")}"
                 aria-label="Ver ficha de ${escapeHtml(part.modelo)}" style="--stagger:${index}">
            <header class="setup-part__top">
                <span class="setup-part__slot"><i class="bi ${escapeHtml(part.icon)}" aria-hidden="true"></i> ${escapeHtml(part.slot)}</span>
                <span class="gaming-status-badge gaming-status-badge--${status}">${escapeHtml(part.estado)}</span>
            </header>
            <div class="setup-part__identity">
                ${brandMark(part)}
                <div>
                    <small>${escapeHtml(part.marca)}</small>
                    <h3>${escapeHtml(part.modelo)}</h3>
                </div>
            </div>
            <ul class="setup-part__specs">${highlight}</ul>
            <footer class="setup-part__footer">
                <strong>${part.precio != null ? currency.format(part.precio) : "Sin importe"}</strong>
                <span class="setup-part__actions">
                    ${part.part3d ? `<button type="button" class="setup-part__3d" data-part-3d="${escapeHtml(part.id)}" aria-label="Ver ${escapeHtml(part.modelo)} en 3D"><i class="bi bi-badge-3d" aria-hidden="true"></i></button>` : ""}
                    <i class="bi bi-arrow-up-right" aria-hidden="true"></i>
                </span>
            </footer>
        </article>`;
}

function renderTower() {
    const grid = document.getElementById("setup-tower-grid");
    grid.innerHTML = SETUP_DATA.torre.map(partCard).join("");
    bindLogoFallbacks(grid);
}

function renderPeripherals(filter = "TODOS") {
    const grid = document.getElementById("setup-peripheral-grid");
    const items = SETUP_DATA.perifericos.filter((p) => filter === "TODOS" || p.grupo === filter);
    grid.innerHTML = items.map(partCard).join("");
    bindLogoFallbacks(grid);
    document.getElementById("setup-peripheral-count").textContent = `${items.length} ${items.length === 1 ? "periférico" : "periféricos"}`;
}

/* ---------- Salud del build ---------- */
function renderBuildHealth() {
    const psu = SETUP_DATA.torre.find((p) => p.capacidad);
    const draw = SETUP_DATA.torre.reduce((total, p) => total + (p.consumo ?? 0), 0);
    const capacity = psu?.capacidad ?? 0;
    const ratio = capacity ? Math.min(draw / capacity, 1) : 0;
    const fill = document.getElementById("setup-power-fill");
    fill.style.width = `${Math.round(ratio * 100)}%`;
    fill.dataset.level = ratio > 0.8 ? "high" : ratio > 0.6 ? "mid" : "ok";
    document.getElementById("setup-power-label").textContent = `${draw} W / ${capacity} W`;
    document.getElementById("setup-power-hint").textContent = ratio <= 0.6
        ? `Margen de ${capacity - draw} W: la fuente trabaja en su zona más eficiente.`
        : "La fuente trabaja cerca de su límite: considera más margen.";

    const checks = [
        { ok: true, text: "CPU y placa madre", detail: "Socket AM5 en ambos" },
        { ok: true, text: "Memoria", detail: "DDR5 con perfil EXPO soportado" },
        { ok: true, text: "Gráfica en el gabinete", detail: "267 mm de 365 mm disponibles" },
        { ok: true, text: "Disipador en el gabinete", detail: "160 mm de 165 mm de altura" },
        { ok: ratio <= 0.6, text: "Margen de la fuente", detail: `${Math.round((1 - ratio) * 100)} % libre en carga máxima` }
    ];
    document.getElementById("setup-compat-list").innerHTML = checks.map((c) => `
        <li class="${c.ok ? "is-ok" : "is-warn"}">
            <i class="bi ${c.ok ? "bi-check2-circle" : "bi-exclamation-circle"}" aria-hidden="true"></i>
            <span><strong>${escapeHtml(c.text)}</strong><small>${escapeHtml(c.detail)}</small></span>
        </li>`).join("");

    const total = SETUP_DATA.torre.reduce((sum, p) => sum + (p.precio ?? 0), 0);
    const sorted = [...SETUP_DATA.torre].sort((a, b) => (b.precio ?? 0) - (a.precio ?? 0));
    const top = sorted.slice(0, 3);
    const rest = sorted.slice(3).reduce((sum, p) => sum + (p.precio ?? 0), 0);
    const slices = [...top.map((p) => ({ label: p.slot, value: p.precio })), { label: "Resto", value: rest }];
    document.getElementById("setup-invest-split").innerHTML = `
        <div class="setup-split__bar">${slices.map((s, i) => `<span data-slice="${i}" style="flex:${s.value}" title="${escapeHtml(s.label)}"></span>`).join("")}</div>
        <ul class="setup-split__legend">${slices.map((s, i) => `
            <li><i data-slice="${i}"></i><span>${escapeHtml(s.label)}</span><strong>${Math.round((s.value / total) * 100)} %</strong></li>`).join("")}
        </ul>`;
}

/* ---------- Cuarto ---------- */
function renderRoom() {
    const hotspots = document.getElementById("setup-plan-hotspots");
    hotspots.innerHTML = SETUP_DATA.zonas.map((zone, i) => `
        <button type="button" class="setup-hotspot" data-zone="${zone.id}" style="left:${zone.hotspot.x}%;top:${zone.hotspot.y}%"
                aria-label="Zona ${i + 1}: ${escapeHtml(zone.nombre)}">
            <span>${i + 1}</span><em>${escapeHtml(zone.nombre)}</em>
        </button>`).join("");

    document.getElementById("setup-zones").innerHTML = SETUP_DATA.zonas.map((zone, i) => {
        const ready = zone.items.filter((item) => item.estado === "LISTO").length;
        return `
        <article class="setup-zone card" id="setup-zone-${zone.id}" data-zone-card="${zone.id}">
            <header class="setup-zone__header">
                <span class="setup-zone__index">${String(i + 1).padStart(2, "0")}</span>
                <span class="setup-zone__icon"><i class="bi ${zone.icon}" aria-hidden="true"></i></span>
                <div>
                    <h3>${escapeHtml(zone.nombre)}</h3>
                    <small>${ready} de ${zone.items.length} listos</small>
                </div>
                <button type="button" class="setup-part__3d" data-zone-3d="${zone.id}" aria-label="Ver ${escapeHtml(zone.nombre)} en el cuarto 3D"><i class="bi bi-badge-3d" aria-hidden="true"></i></button>
            </header>
            <p>${escapeHtml(zone.resumen)}</p>
            <ul class="setup-zone__items">
                ${zone.items.map((item) => `
                    <li class="${item.estado === "LISTO" ? "is-ready" : "is-planned"}">
                        <i class="bi ${item.estado === "LISTO" ? "bi-check2" : "bi-hourglass-split"}" aria-hidden="true"></i>
                        <span><strong>${escapeHtml(item.nombre)}</strong><small>${escapeHtml(item.detalle)}</small></span>
                    </li>`).join("")}
            </ul>
        </article>`;
    }).join("");

    const ergo = SETUP_DATA.ergonomia;
    const done = ergo.filter((e) => e.cumple).length;
    const pct = Math.round((done / ergo.length) * 100);
    document.getElementById("setup-ergo-score").innerHTML = `
        <span class="setup-ring" style="--value:${pct}"><strong>${done}/${ergo.length}</strong></span>`;
    document.getElementById("setup-ergo-list").innerHTML = ergo.map((e) => `
        <li class="${e.cumple ? "is-ok" : "is-warn"}">
            <i class="bi ${e.cumple ? "bi-check-circle-fill" : "bi-circle"}" aria-hidden="true"></i>
            <span><strong>${escapeHtml(e.texto)}</strong><small>${escapeHtml(e.detalle)}</small></span>
        </li>`).join("");
}

function focusZone(id) {
    document.querySelectorAll("[data-zone-card]").forEach((card) => card.classList.toggle("is-focused", card.dataset.zoneCard === id));
    document.querySelectorAll(".setup-hotspot").forEach((spot) => spot.classList.toggle("is-active", spot.dataset.zone === id));
    document.getElementById(`setup-zone-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/* ---------- Plan de mejoras ---------- */
const AREA_ICON = { TORRE: "bi-pc", "PERIFÉRICOS": "bi-keyboard", CUARTO: "bi-house-door" };

function renderUpgrades() {
    const upgrades = SETUP_DATA.mejoras;
    const total = upgrades.reduce((sum, item) => sum + item.precio, 0);
    const saved = Math.min(SETUP_DATA.ahorroMejoras, total);

    document.getElementById("setup-budget-total").textContent = currency.format(total);
    document.getElementById("setup-budget-saved-label").textContent = `${currency.format(saved)} · ${Math.round((saved / total) * 100)} %`;
    document.getElementById("setup-budget-saved-fill").style.width = `${(saved / total) * 100}%`;

    const budgetRows = (key, order, icon) => order.map((value) => {
        const items = upgrades.filter((item) => item[key] === value);
        const amount = items.reduce((sum, item) => sum + item.precio, 0);
        return `
            <li>
                <span class="setup-budget__label">${icon(value)}${escapeHtml(value)}<small>${items.length} ${items.length === 1 ? "mejora" : "mejoras"}</small></span>
                <span class="setup-budget__bar"><i style="width:${total ? (amount / total) * 100 : 0}%"></i></span>
                <strong>${currency.format(amount)}</strong>
            </li>`;
    }).join("");

    document.getElementById("setup-budget-priority").innerHTML = budgetRows("prioridad", ["ALTA", "MEDIA", "BAJA"],
        (value) => `<span class="setup-priority setup-priority--${value.toLowerCase()}" aria-hidden="true"></span>`);
    document.getElementById("setup-budget-area").innerHTML = budgetRows("area", ["TORRE", "PERIFÉRICOS", "CUARTO"],
        (value) => `<i class="bi ${AREA_ICON[value]}" aria-hidden="true"></i>`);

    let cumulative = 0;
    document.getElementById("setup-upgrade-grid").innerHTML = upgrades.map((item, index) => {
        cumulative += item.precio;
        const funded = cumulative <= SETUP_DATA.ahorroMejoras;
        return `
        <article class="setup-upgrade card setup-upgrade--${item.prioridad.toLowerCase()}" style="--stagger:${index}">
            <header class="setup-upgrade__top">
                <span class="setup-upgrade__icon"><i class="bi ${item.icon}" aria-hidden="true"></i></span>
                <span class="setup-upgrade__tags">
                    <span class="setup-upgrade__area"><i class="bi ${AREA_ICON[item.area]}" aria-hidden="true"></i> ${escapeHtml(item.area)}</span>
                    <span class="setup-priority setup-priority--${item.prioridad.toLowerCase()}">${item.prioridad}</span>
                </span>
            </header>
            <h3>${escapeHtml(item.nombre)}</h3>
            <p>${escapeHtml(item.motivo)}</p>
            <div class="setup-upgrade__impact" aria-label="Impacto ${item.impacto} de 5">
                <small>IMPACTO</small>
                <span>${Array.from({ length: 5 }, (_, i) => `<i class="${i < item.impacto ? "is-on" : ""}"></i>`).join("")}</span>
            </div>
            ${item.reemplaza ? `<span class="setup-upgrade__replaces"><i class="bi bi-arrow-left-right" aria-hidden="true"></i> Reemplaza: ${escapeHtml(item.reemplaza)}</span>` : ""}
            <footer class="setup-upgrade__footer">
                <span>
                    <strong>${currency.format(item.precio)}</strong>
                    <small class="${funded ? "is-funded" : ""}">${funded ? "Cubierto con el ahorro" : "Por ahorrar"}</small>
                </span>
                ${item.ver3d ? `<button type="button" class="setup-part__3d" data-upgrade-3d="${index}" aria-label="Ver dónde iría ${escapeHtml(item.nombre)} en 3D"><i class="bi bi-badge-3d" aria-hidden="true"></i></button>` : ""}
            </footer>
        </article>`;
    }).join("");
}

/* ---------- Espacios BI ---------- */
function mountBiSlots() {
    document.querySelectorAll("[data-bi-slot]").forEach((slot) => {
        const src = slot.dataset.biSrc?.trim();
        if (!src) return;
        const frame = slot.querySelector(".setup-bi__frame");
        frame.innerHTML = "";
        frame.append(Object.assign(document.createElement("iframe"), {
            src, title: slot.querySelector("h3")?.textContent ?? "Reporte BI", loading: "lazy", allowFullscreen: true
        }));
        slot.classList.add("is-connected");
        slot.querySelector(".setup-bi__status").innerHTML = '<i aria-hidden="true"></i> EN VIVO';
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
    const isTower = SETUP_DATA.torre.includes(part);

    document.getElementById("setup-part-kicker-icon").className = `bi ${part.icon}`;
    document.getElementById("setup-part-kicker").textContent = `${part.slot.toUpperCase()} / ${isTower ? "LA TORRE" : "PERIFÉRICOS"}`;
    document.getElementById("setup-part-title").textContent = part.modelo;
    document.getElementById("setup-part-subtitle").textContent = `${part.marca} · en el setup desde ${formatDate(part.fecha)}`;
    document.getElementById("setup-part-location").textContent = isTower ? "DENTRO DE LA TORRE" : "SOBRE EL ESCRITORIO";
    document.getElementById("setup-part-caption").textContent = part.precio != null ? currency.format(part.precio) : "";

    const brand = document.getElementById("setup-part-brand");
    brand.innerHTML = part.logo
        ? `<img src="${logoUrl(part.logo)}" alt="" data-fallback-icon="${escapeHtml(part.icon)}" />`
        : `<i class="bi ${escapeHtml(part.icon)}"></i>`;
    bindLogoFallbacks(brand);

    const status = document.getElementById("setup-part-status");
    status.className = `gaming-status-badge gaming-status-badge--${STATUS_CLASS[part.estado] ?? ""}`;
    status.textContent = part.estado;
    document.getElementById("setup-part-type").textContent = part.slot;

    const specs = {
        ...part.specs,
        "Fecha de compra": formatDate(part.fecha),
        ...(part.consumo ? { "Consumo estimado": `${part.consumo} W` } : {})
    };
    document.getElementById("setup-part-specs").innerHTML = Object.entries(specs).map(([k, v]) => `
        <div class="gaming-dialog__field"><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join("");
    document.querySelector("#setup-part-story span").textContent = part.historia ?? "";

    document.getElementById("setup-part-3d").hidden = !part.part3d;
    partModal.show();
}

/* ---------- Visor 3D (se carga sólo al abrirlo) ---------- */
const viewerModalEl = document.getElementById("setup-viewer-modal");
const viewerModal = bootstrap.Modal.getOrCreateInstance(viewerModalEl);
let viewer = null;
let viewerLoading = null;
let pendingViewer = { mode: "tower", focus: null };

const VIEWER_COPY = {
    tower: { title: "Mi torre en 3D", subtitle: "Arrastra para girar, rueda para acercar, clic en una pieza para inspeccionarla." },
    room: { title: "Mi cuarto en 3D", subtitle: "Recorre la estación tal como está en el cuarto. Clic en cada elemento para ver qué es." }
};

function openViewer(mode = "tower", focus = null) {
    pendingViewer = { mode, focus };
    if (viewerModalEl.classList.contains("show")) {
        applyViewerState();
    } else {
        viewerModal.show();
    }
}

function setModeButtons(mode) {
    document.querySelectorAll("[data-viewer-mode]").forEach((btn) => {
        const active = btn.dataset.viewerMode === mode;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
    });
    document.getElementById("setup-viewer-title").textContent = VIEWER_COPY[mode].title;
    document.getElementById("setup-viewer-subtitle").textContent = VIEWER_COPY[mode].subtitle;
    const explode = document.querySelector('[data-viewer-action="explode"]');
    explode.hidden = mode !== "tower";
}

async function ensureViewer() {
    if (viewer) return viewer;
    viewerLoading ??= import("./setup-viewer.js").then((module) => {
        viewer = module.createSetupViewer(document.getElementById("setup-viewer-stage"), {
            onSelect: renderSelection,
            onPartsChange: renderSceneParts,
            onHover: renderTooltip
        });
        return viewer;
    });
    return viewerLoading;
}

async function applyViewerState() {
    const { mode, focus } = pendingViewer;
    setModeButtons(mode);
    try {
        const instance = await ensureViewer();
        instance.setMode(mode);
        instance.resume();
        if (focus) instance.select(focus);
        document.getElementById("setup-viewer-loading").hidden = true;
    } catch (error) {
        console.error(error);
        const loading = document.getElementById("setup-viewer-loading");
        loading.hidden = false;
        loading.classList.add("is-error");
        loading.innerHTML = '<i class="bi bi-exclamation-triangle" aria-hidden="true"></i><span>No se pudo cargar el visor 3D. Revisa tu conexión y vuelve a intentarlo.</span>';
    }
}

function describe3dItem(id) {
    const part = findPart(id);
    if (part) return { title: part.modelo, kicker: part.slot, icon: part.icon, part, specs: part.specs };
    const zone = findZone(id);
    if (zone) return { title: zone.nombre, kicker: "Zona del cuarto", icon: zone.icon, zone };
    return null;
}

function renderSceneParts(parts, selectedId) {
    document.getElementById("setup-viewer-parts").innerHTML = parts.map((p) => {
        const info = describe3dItem(p.id);
        return `
        <button type="button" role="option" class="setup-viewer__part ${p.id === selectedId ? "is-active" : ""}" data-viewer-part="${p.id}" aria-selected="${p.id === selectedId}">
            <i class="bi ${info?.icon ?? "bi-box"}" aria-hidden="true"></i>
            <span>${escapeHtml(p.label)}${info && info.title !== p.label ? `<small>${escapeHtml(info.title)}</small>` : ""}</span>
        </button>`;
    }).join("");
}

function renderSelection(id, label) {
    const box = document.getElementById("setup-viewer-selected");
    document.querySelectorAll("[data-viewer-part]").forEach((btn) => {
        const active = btn.dataset.viewerPart === id;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
    });

    if (!id) {
        box.innerHTML = `
            <span class="gaming-dialog__section-label">PIEZA SELECCIONADA <i class="bi bi-cursor" aria-hidden="true"></i></span>
            <div class="setup-viewer__empty"><i class="bi bi-hand-index" aria-hidden="true"></i><p>Selecciona una pieza en la escena o en la lista para ver sus detalles.</p></div>`;
        return;
    }

    const info = describe3dItem(id);
    const specs = info?.specs ? Object.entries(info.specs).slice(0, 4) : [];
    const zoneItems = info?.zone ? info.zone.items : [];
    box.innerHTML = `
        <span class="gaming-dialog__section-label">PIEZA SELECCIONADA <i class="bi bi-cursor" aria-hidden="true"></i></span>
        <div class="setup-viewer__card">
            <span class="setup-viewer__card-kicker"><i class="bi ${info?.icon ?? "bi-box"}" aria-hidden="true"></i> ${escapeHtml((info?.kicker ?? "Elemento").toUpperCase())}</span>
            <h3>${escapeHtml(info?.title ?? label)}</h3>
            ${specs.length ? `<dl>${specs.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join("")}</dl>` : ""}
            ${zoneItems.length ? `<ul>${zoneItems.map((i) => `<li><i class="bi ${i.estado === "LISTO" ? "bi-check2" : "bi-hourglass-split"}" aria-hidden="true"></i>${escapeHtml(i.nombre)}</li>`).join("")}</ul>` : ""}
            ${!info ? `<p>${escapeHtml(label)} forma parte de la escena del cuarto.</p>` : ""}
            ${info?.part ? `<button type="button" class="btn gaming-btn gaming-btn--secondary w-100" data-open-part="${info.part.id}"><i class="bi bi-journal-text" aria-hidden="true"></i> Ver ficha completa</button>` : ""}
        </div>`;
}

const tooltip = document.getElementById("setup-viewer-tooltip");
function renderTooltip(hit) {
    if (!hit) { tooltip.hidden = true; return; }
    tooltip.hidden = false;
    tooltip.textContent = describe3dItem(hit.id)?.title ?? hit.label;
    tooltip.style.transform = `translate(${hit.x + 14}px, ${hit.y + 14}px)`;
}

viewerModalEl.addEventListener("shown.bs.modal", applyViewerState);
viewerModalEl.addEventListener("hidden.bs.modal", () => viewer?.pause());

/* ---------- Eventos ---------- */
document.addEventListener("click", (event) => {
    const open3d = event.target.closest("[data-open-viewer]");
    if (open3d) { openViewer(open3d.dataset.openViewer); return; }

    const part3d = event.target.closest("[data-part-3d]");
    if (part3d) {
        event.stopPropagation();
        const part = findPart(part3d.dataset.part3d);
        openViewer(SETUP_DATA.torre.includes(part) ? "tower" : "room", part.part3d);
        return;
    }

    const upgrade3d = event.target.closest("[data-upgrade-3d]");
    if (upgrade3d) {
        const target = SETUP_DATA.mejoras[Number(upgrade3d.dataset.upgrade3d)]?.ver3d;
        if (target) openViewer(target.mode, target.focus);
        return;
    }

    const zone3d = event.target.closest("[data-zone-3d]");
    if (zone3d) { openViewer("room", findZone(zone3d.dataset.zone3d)?.part3d); return; }

    const card = event.target.closest("[data-part-id]");
    if (card) { openPart(card.dataset.partId); return; }

    const hotspot = event.target.closest(".setup-hotspot");
    if (hotspot) { focusZone(hotspot.dataset.zone); return; }

    const mode = event.target.closest("[data-viewer-mode]");
    if (mode) { pendingViewer = { mode: mode.dataset.viewerMode, focus: null }; applyViewerState(); return; }

    const scenePart = event.target.closest("[data-viewer-part]");
    if (scenePart) { viewer?.select(scenePart.dataset.viewerPart); return; }

    const action = event.target.closest("[data-viewer-action]");
    if (action && viewer) {
        const name = action.dataset.viewerAction;
        if (name === "reset") { viewer.reset(); return; }
        const next = action.getAttribute("aria-pressed") !== "true";
        action.setAttribute("aria-pressed", String(next));
        if (name === "explode") viewer.setExploded(next);
        if (name === "rotate") viewer.setAutoRotate(next);
        if (name === "lights") viewer.setLights(next);
        return;
    }

    const openPartBtn = event.target.closest("[data-open-part]");
    if (openPartBtn) {
        viewerModal.hide();
        viewerModalEl.addEventListener("hidden.bs.modal", () => openPart(openPartBtn.dataset.openPart), { once: true });
        return;
    }

    const filter = event.target.closest("[data-peripheral-filter]");
    if (filter) {
        document.querySelectorAll("[data-peripheral-filter]").forEach((btn) => btn.classList.toggle("is-active", btn === filter));
        renderPeripherals(filter.dataset.peripheralFilter);
    }
});

document.addEventListener("keydown", (event) => {
    const card = event.target.closest?.("[data-part-id]");
    if (card && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        openPart(card.dataset.partId);
    }
});

document.getElementById("setup-part-3d").addEventListener("click", () => {
    if (!currentPart) return;
    const mode = SETUP_DATA.torre.includes(currentPart) ? "tower" : "room";
    const focus = currentPart.part3d;
    partModal.hide();
    partModalEl.addEventListener("hidden.bs.modal", () => openViewer(mode, focus), { once: true });
});

/* ---------- Inicio ---------- */
renderSummary();
renderTower();
renderBuildHealth();
renderPeripherals();
renderRoom();
renderUpgrades();
mountBiSlots();
