(() => {
    'use strict';

    const root = document.getElementById('gaming-hub');
    const dataElement = document.getElementById('gaming-hub-data');
    if (!root || !dataElement || !window.bootstrap?.Modal) return;

    // ======================================================================
    // Estado y constantes
    // ======================================================================
    const SESSION_STORAGE_KEY = 'gamingHubActiveSession';
    const PAGE_SIZE = 9;
    const ACHIEVEMENTS_STORAGE_KEY = 'gamingHubAchievements';
    const API = '/api/gaming-hub';

    const STATUS = {
        PENDIENTE: { label: 'Pendiente', icon: 'bi-hourglass-split' },
        JUGANDO: { label: 'Jugando', icon: 'bi-play-circle' },
        COMPLETADO: { label: 'Completado', icon: 'bi-check2-circle' },
        ABANDONADO: { label: 'Abandonado', icon: 'bi-pause-circle' }
    };

    const STATUS_NOTES = {
        PENDIENTE: 'El juego volverá a tu lista de pendientes. Se conservan sus horas y avance.',
        JUGANDO: 'Si no tiene fecha de inicio, se registrará la de hoy.',
        COMPLETADO: 'El progreso quedará al 100 % y, si no tiene fecha de fin, se registrará la de hoy.',
        ABANDONADO: 'Quedará en pausa; podrás retomarlo cuando quieras con una sesión en vivo.'
    };

    const state = {
        data: parseInitialData(),
        search: '',
        page: 1,
        statusFilter: 'TODOS',
        selectedId: null,
        mode: 'details',
        confirm: null,
        session: null,
        sessionTimer: null,
        rouletteRun: 0,
        rouletteChoice: null,
        alertAction: null
    };

    const isAdmin = Boolean(state.data.esAdmin);

    // ======================================================================
    // Utilidades
    // ======================================================================
    function parseInitialData() {
        try {
            return JSON.parse(dataElement.textContent || '{}');
        } catch {
            return {};
        }
    }

    const $ = (selector, scope = document) => scope.querySelector(selector);
    const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    };

    const icon = (name) => {
        const node = el('i', `bi ${name}`);
        node.setAttribute('aria-hidden', 'true');
        return node;
    };

    const number = (value) => Number(value || 0);
    const formatHours = (hours) => `${number(hours).toLocaleString('es-PE', { maximumFractionDigits: 1 })} h`;
    const formatScore = (score) => (score === null || score === undefined ? 'Sin calificar' : `${number(score).toLocaleString('es-PE', { maximumFractionDigits: 1 })}/10`);

    const parseDate = (value) => {
        if (!value) return null;
        const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
        return year ? new Date(year, (month || 1) - 1, day || 1) : null;
    };

    const formatDate = (value, fallback = 'Por definir') => {
        const date = parseDate(value);
        return date ? date.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }) : fallback;
    };

    const todayIso = () => {
        const now = new Date();
        const offset = now.getTimezoneOffset() * 60000;
        return new Date(now.getTime() - offset).toISOString().slice(0, 10);
    };

    const formatTimer = (totalSeconds) => {
        const seconds = Math.max(0, Math.floor(totalSeconds));
        const hh = String(Math.floor(seconds / 3600)).padStart(2, '0');
        const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
        const ss = String(seconds % 60).padStart(2, '0');
        return `${hh}:${mm}:${ss}`;
    };

    const statusKey = (game) => (game?.estadoKey || 'PENDIENTE').toUpperCase();
    const isDesired = (game) => game?.estadoColeccion === 'DESEADO';

    const allGames = () => [...(state.data.biblioteca || []), ...(state.data.proximasAventuras || [])];
    const findGame = (id) => allGames().find((game) => game.idJuego === Number(id)) || null;
    const selectedGame = () => findGame(state.selectedId);

    function statusBadge(game, node = el('span')) {
        const key = isDesired(game) ? 'DESEADO' : statusKey(game);
        node.className = `gaming-status-badge gaming-status-badge--${key.toLowerCase()}`;
        node.replaceChildren(icon(isDesired(game) ? 'bi-stars' : STATUS[key]?.icon || 'bi-circle'), document.createTextNode(isDesired(game) ? 'Deseado' : STATUS[key]?.label || key));
        return node;
    }

    /** Los logos de /images/logos/ se muestran completos (contain) y no recortados como una portada. */
    const isLogoArt = (url) => typeof url === 'string' && url.startsWith('/images/logos/');

    function markLogoArt(img, container, url) {
        const logo = isLogoArt(url);
        img.classList.toggle('is-logo-art', logo);
        container?.classList.toggle('has-logo-art', logo);
    }

    function coverNode(game, className) {
        const wrapper = el('span', className);
        if (game?.imagenUrl) {
            const img = document.createElement('img');
            img.src = game.imagenUrl;
            img.alt = '';
            img.loading = 'lazy';
            img.addEventListener('error', () => img.replaceWith(icon('bi-controller')), { once: true });
            markLogoArt(img, wrapper, game.imagenUrl);
            wrapper.appendChild(img);
        } else {
            wrapper.appendChild(icon('bi-controller'));
        }
        return wrapper;
    }

    function setButtonBusy(button, busy) {
        if (!button) return;
        button.disabled = busy;
        button.setAttribute('aria-busy', busy ? 'true' : 'false');
        const spinner = button.querySelector('.spinner-border');
        const glyph = button.querySelector('.bi');
        if (spinner) spinner.hidden = !busy;
        if (glyph && spinner) glyph.hidden = busy;
    }

    function showError(node, message) {
        if (!node) return;
        node.textContent = message || '';
        node.hidden = !message;
    }

    function showToast(message, type = 'info') {
        const container = document.getElementById('gaming-toast-container');
        if (!container) return;
        const toast = el('div', `gaming-toast gaming-toast--${type}`);
        toast.setAttribute('role', 'status');
        toast.appendChild(icon(type === 'success' ? 'bi-check-circle-fill' : type === 'error' ? 'bi-exclamation-triangle-fill' : 'bi-controller'));
        toast.appendChild(el('span', null, message));
        container.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('is-leaving');
            setTimeout(() => toast.remove(), 260);
        }, 3200);
    }

    // ======================================================================
    // API (mismo contrato que el catálogo: JSON + X-CSRF-TOKEN)
    // ======================================================================
    const csrfToken = () => $('#gaming-antiforgery-form input[name="__RequestVerificationToken"]')?.value || '';

    async function readJsonResponse(response) {
        if (!(response.headers.get('content-type') || '').includes('json')) return null;
        try {
            return await response.json();
        } catch {
            return null;
        }
    }

    function describeError(response, payload) {
        if (response.redirected) return 'Tu sesión pudo haber expirado. Inicia sesión nuevamente e inténtalo.';
        if (payload?.errors) {
            const messages = Object.values(payload.errors).flat().filter(Boolean);
            if (messages.length) return messages.join(' ');
        }
        if (payload?.message) return payload.message;
        if (payload?.detail) return payload.detail;
        switch (response.status) {
            case 400: return 'La verificación de seguridad expiró. Recarga la página e inténtalo nuevamente.';
            case 401: return 'Tu sesión expiró. Inicia sesión nuevamente.';
            case 403: return 'Tu cuenta no tiene permisos de administrador para esta acción.';
            case 404: return 'No se encontró el juego. Recarga la página.';
            default: return payload?.title || `No se pudo completar la solicitud (HTTP ${response.status}).`;
        }
    }

    async function api(path, { method = 'GET', body } = {}) {
        const headers = { Accept: 'application/json' };
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (method !== 'GET') headers['X-CSRF-TOKEN'] = csrfToken();

        let response;
        try {
            response = await fetch(`${API}${path}`, {
                method,
                headers,
                credentials: 'same-origin',
                body: body === undefined ? undefined : JSON.stringify(body)
            });
        } catch {
            throw new Error('No hay conexión con el servidor. Revisa tu red e inténtalo nuevamente.');
        }

        const payload = await readJsonResponse(response);
        if (!response.ok || response.redirected || !payload || payload.success === false) {
            throw new Error(describeError(response, payload));
        }
        return payload;
    }

    function applyMutation(result) {
        if (result?.dashboard) {
            state.data = result.dashboard;
            renderAll();
        }
        return result?.juego || null;
    }

    // ======================================================================
    // Render de secciones
    // ======================================================================
    function renderAll() {
        renderSummary();
        renderNow();
        renderProfile();
        renderTimeline();
        renderLibrary();
        renderHall();
        renderAchievements();
        renderFuture();
    }

    function renderSummary() {
        const resumen = state.data.resumen || {};
        $$('[data-summary]', root).forEach((node) => {
            node.textContent = String(resumen[node.dataset.summary] ?? 0);
        });
    }

    function renderNow() {
        const container = document.getElementById('gaming-now-body');
        if (!container) return;
        container.replaceChildren();

        const playing = state.data.actualmenteJugando || [];
        const current = playing[0];

        if (!current) {
            const empty = el('div', 'gaming-now__empty');
            const badge = el('span');
            badge.appendChild(icon('bi-moon-stars'));
            empty.appendChild(badge);
            empty.appendChild(el('h3', null, 'Tu próxima sesión aún no tiene protagonista.'));
            empty.appendChild(el('p', null, 'Cuando marques un juego como “Jugando”, aparecerá aquí para continuar tu historia.'));
            const action = el('button', 'gaming-session-start-btn');
            action.type = 'button';
            action.dataset.action = 'roulette';
            action.append(icon('bi-dice-5'), document.createTextNode(' Girar Ruleta Gamer'));
            empty.appendChild(action);
            container.appendChild(empty);
            return;
        }

        const content = el('div', 'gaming-now__content');
        const cover = el('button', 'gaming-now__cover');
        cover.type = 'button';
        cover.dataset.gameId = current.idJuego;
        cover.setAttribute('aria-label', `Ver ficha de ${current.titulo}`);
        if (current.imagenUrl) {
            const img = document.createElement('img');
            img.src = current.imagenUrl;
            img.alt = '';
            markLogoArt(img, cover, current.imagenUrl);
            cover.appendChild(img);
        } else {
            cover.appendChild(icon('bi-controller'));
        }
        cover.appendChild(el('span', null, 'JUGANDO'));
        content.appendChild(cover);

        const details = el('div', 'gaming-now__details');
        details.appendChild(el('span', 'gaming-game-platform', current.plataforma));
        details.appendChild(el('h3', null, current.titulo));
        details.appendChild(el('p', 'gaming-now__genre', current.genero || 'Una nueva aventura'));

        const progress = el('div', 'gaming-progress');
        const heading = el('div', 'gaming-progress__heading');
        heading.append(el('span', null, 'Progreso de aventura'), el('span', null, `${current.progreso}%`));
        const track = el('div', 'gaming-progress__track');
        track.setAttribute('role', 'progressbar');
        track.setAttribute('aria-valuemin', '0');
        track.setAttribute('aria-valuemax', '100');
        track.setAttribute('aria-valuenow', String(current.progreso));
        const fill = el('div', 'gaming-progress__fill');
        fill.style.width = `${current.progreso}%`;
        track.appendChild(fill);
        progress.append(heading, track);
        details.appendChild(progress);

        const objective = el('div', 'gaming-now__objective');
        objective.appendChild(icon('bi-clock-history'));
        const copy = el('span');
        copy.append(el('small', null, 'TIEMPO INVERTIDO'), el('strong', null, `${formatHours(current.horasJugadas)} jugadas`));
        objective.appendChild(copy);
        details.appendChild(objective);

        const actions = el('div', 'gaming-now__actions');
        const detailButton = el('button', 'gaming-chip-btn');
        detailButton.type = 'button';
        detailButton.dataset.gameId = current.idJuego;
        detailButton.append(icon('bi-journal-text'), document.createTextNode('Ver ficha'));
        actions.appendChild(detailButton);
        if (isAdmin) {
            const sessionButton = el('button', 'gaming-session-start-btn');
            sessionButton.type = 'button';
            sessionButton.dataset.action = 'start-session';
            sessionButton.dataset.sessionGame = current.idJuego;
            sessionButton.append(icon('bi-play-fill'), document.createTextNode(' Iniciar sesión'));
            actions.appendChild(sessionButton);
        }
        details.appendChild(actions);
        content.appendChild(details);
        container.appendChild(content);

        // Datos de la partida actual
        const library = (state.data.biblioteca || []).filter((game) => !isDesired(game));
        const totalHours = library.reduce((sum, game) => sum + number(game.horasJugadas), 0);
        const share = totalHours ? Math.round((number(current.horasJugadas) / totalHours) * 100) : 0;
        const started = parseDate(current.fechaInicio);
        const days = started ? Math.max(0, Math.floor((Date.now() - started.getTime()) / 86400000)) : null;
        const remaining = Math.max(0, 100 - number(current.progreso));
        const facts = [
            ['bi-pie-chart', 'De tu tiempo total', `${share} %`, `${formatHours(current.horasJugadas)} de ${formatHours(totalHours)}`],
            ['bi-flag', 'Para terminar', `${remaining} %`, remaining ? 'de la aventura' : '¡Listo para completar!'],
            ['bi-calendar-event', 'Jugando desde', started ? formatDate(current.fechaInicio) : '—', days !== null ? `hace ${days} ${days === 1 ? 'día' : 'días'}` : 'Sin fecha de inicio'],
            ['bi-star', 'Tu calificación', current.calificacionPersonal !== null && current.calificacionPersonal !== undefined ? formatScore(current.calificacionPersonal) : '—', current.calificacionPersonal !== null && current.calificacionPersonal !== undefined ? 'hasta ahora' : 'Aún sin calificar']
        ];
        const factsBox = el('div', 'gaming-now__facts');
        factsBox.append(...facts.map(([glyph, label, value, hint]) => {
            const tile = el('div', 'gaming-now__fact');
            const head = el('span', 'gaming-now__fact-label');
            head.append(icon(glyph), document.createTextNode(label));
            tile.append(head, el('strong', null, value), el('small', null, hint));
            return tile;
        }));
        container.appendChild(factsBox);

        // También en curso
        if (playing.length > 1) {
            const others = el('div', 'gaming-now__block');
            const label = el('span', 'gaming-now__label');
            label.append(document.createTextNode('TAMBIÉN EN CURSO '), el('small', null, `${playing.length - 1} ${playing.length - 1 === 1 ? 'juego' : 'juegos'}`));
            const grid = el('div', 'gaming-now__others');
            playing.slice(1, 5).forEach((game) => {
                const card = el('button', 'gaming-now__other');
                card.type = 'button';
                card.dataset.gameId = game.idJuego;
                card.setAttribute('aria-label', `Ver ficha de ${game.titulo}`);
                const copy = el('span', 'gaming-now__other-copy');
                const head = el('span', 'gaming-now__other-head');
                head.append(el('strong', null, game.titulo), el('small', null, `${number(game.progreso)}%`));
                const bar = el('span', 'gaming-now__other-bar');
                const fillBar = el('span');
                fillBar.style.width = `${Math.max(number(game.progreso), 2)}%`;
                bar.appendChild(fillBar);
                copy.append(head, bar, el('small', null, `${game.plataforma} · ${formatHours(game.horasJugadas)}`));
                card.append(coverNode(game, 'gaming-now__other-thumb'), copy);
                grid.appendChild(card);
            });
            others.append(label, grid);
            container.appendChild(others);
        }

        // Siguiente en tu cola
        const next = library.find((game) => statusKey(game) === 'PENDIENTE');
        if (next) {
            const block = el('div', 'gaming-now__block');
            block.appendChild(el('span', 'gaming-now__label', 'SIGUIENTE EN TU COLA'));
            const card = el('div', 'gaming-now__next');
            const open = el('button', 'gaming-now__next-main');
            open.type = 'button';
            open.dataset.gameId = next.idJuego;
            open.setAttribute('aria-label', `Ver ficha de ${next.titulo}`);
            const copy = el('span', 'gaming-now__next-copy');
            copy.append(el('strong', null, next.titulo), el('small', null, [next.plataforma, next.genero].filter(Boolean).join(' · ')));
            open.append(coverNode(next, 'gaming-now__next-thumb'), copy);
            card.appendChild(open);
            if (isAdmin) {
                const play = el('button', 'gaming-chip-btn');
                play.type = 'button';
                play.dataset.action = 'start-queue';
                play.dataset.queueId = next.idJuego;
                play.append(icon('bi-play-fill'), document.createTextNode('Empezar'));
                card.appendChild(play);
            }
            block.appendChild(card);
            container.appendChild(block);
        }
    }

    // ---------- Perfil gamer: identidad, nivel, géneros y plataformas ----------
    const ARCHETYPES = [
        [['shooter', 'fps'], 'bi-crosshair', 'Tirador de élite', 'Reflejos rápidos y puntería fina.'],
        [['rpg', 'rol'], 'bi-shield-shaded', 'Héroe de rol', 'Historias largas y decisiones que pesan.'],
        [['mundo abierto'], 'bi-globe-americas', 'Explorador de mundos abiertos', 'Sin rutas fijas: el mapa entero es tuyo.'],
        [['accion'], 'bi-lightning-charge', 'Aventurero de acción', 'Combate, ritmo y grandes momentos.'],
        [['aventura'], 'bi-compass', 'Aventurero', 'Cada viaje es una historia nueva.'],
        [['carreras'], 'bi-speedometer2', 'Piloto', 'La línea de meta siempre llama.'],
        [['deporte'], 'bi-trophy', 'Deportista', 'Cada partido cuenta.'],
        [['cooperativo'], 'bi-people', 'Compañero de equipo', 'Mejor si se juega acompañado.'],
        [['terror'], 'bi-moon-stars', 'Superviviente', 'Nervios de acero en la oscuridad.']
    ];

    const PLATFORM_LOGOS = [
        [['steam deck'], 'steamdeck'], [['steam'], 'steam'],
        [['playstation 5', 'ps5'], 'playstation5'], [['playstation 4', 'ps4'], 'playstation4'], [['playstation'], 'playstation'],
        [['switch'], 'nintendoswitch'], [['nintendo'], 'nintendo'], [['epic'], 'epicgames'], [['gog'], 'gog']
    ];

    const matchKey = (value, table) => {
        const key = normalizeText(value);
        return table.find(([keys]) => keys.some((k) => key.includes(k)));
    };

    /** Agrupa por un texto normalizado (así «Accion» y «Acción» cuentan igual). */
    function groupBy(games, field, weight) {
        const groups = new Map();
        games.forEach((game) => {
            const raw = (game[field] || '').trim();
            if (!raw) return;
            const key = normalizeText(raw);
            const entry = groups.get(key) || { label: raw, value: 0, count: 0 };
            entry.value += weight(game);
            entry.count += 1;
            groups.set(key, entry);
        });
        return [...groups.values()].sort((a, b) => b.value - a.value || b.count - a.count);
    }

    function profileLevel(hours, completed) {
        const xp = Math.round(hours * 10 + completed * 100);
        const level = Math.floor(Math.sqrt(xp / 100)) + 1;
        const floor = (level - 1) ** 2 * 100;
        const next = level ** 2 * 100;
        return { xp, level, next, percent: Math.round(((xp - floor) / (next - floor)) * 100) };
    }

    function renderProfile() {
        const library = (state.data.biblioteca || []).filter((game) => !isDesired(game));
        const stats = state.data.estadisticas || {};
        const total = library.length;
        const hours = library.reduce((sum, game) => sum + number(game.horasJugadas), 0);
        const completed = library.filter((game) => statusKey(game) === 'COMPLETADO').length;
        const genres = groupBy(library, 'genero', (game) => number(game.horasJugadas) || 0.5);
        const platforms = groupBy(library, 'plataforma', () => 1);

        // Identidad + nivel
        const identity = document.getElementById('gaming-profile-identity');
        if (identity) {
            const archetype = (genres[0] && matchKey(genres[0].label, ARCHETYPES)) || [null, 'bi-controller', 'Jugador versátil', 'Un poco de todo, siempre con ganas de más.'];
            const level = profileLevel(hours, completed);
            const badge = el('span', 'gaming-profile__badge');
            badge.appendChild(icon(archetype[1]));
            const copy = el('div', 'gaming-profile__who');
            copy.append(el('small', null, 'TIPO DE JUGADOR'), el('strong', null, archetype[2]), el('span', null, archetype[3]));
            const levelBox = el('div', 'gaming-profile__level');
            levelBox.append(el('small', null, 'NIVEL'), el('strong', null, String(level.level)));
            const xp = el('div', 'gaming-profile__xp');
            const track = el('div', 'gaming-profile__xp-track');
            track.setAttribute('role', 'progressbar');
            track.setAttribute('aria-label', `Experiencia hacia el nivel ${level.level + 1}`);
            track.setAttribute('aria-valuemin', '0');
            track.setAttribute('aria-valuemax', '100');
            track.setAttribute('aria-valuenow', String(level.percent));
            const fill = el('span');
            fill.style.width = `${level.percent}%`;
            track.appendChild(fill);
            xp.append(track, el('small', null, `${level.xp.toLocaleString('es-PE')} / ${level.next.toLocaleString('es-PE')} XP · 10 XP por hora, 100 por juego completado`));
            identity.replaceChildren(badge, copy, levelBox, xp);
        }

        // Datos clave
        const statsBox = document.getElementById('gaming-profile-stats');
        if (statsBox) {
            const rate = total ? Math.round((completed / total) * 100) : 0;
            const longest = stats.juegoMasLargo && stats.juegoMasLargo !== 'Sin datos' ? stats.juegoMasLargo : null;
            const tiles = [
                ['bi-hourglass-split', 'Horas totales', formatHours(hours), `en ${total} ${total === 1 ? 'juego' : 'juegos'}`],
                ['bi-bar-chart-line', 'Promedio por juego', formatHours(total ? hours / total : 0), 'de dedicación'],
                ['bi-check2-circle', 'Completados', `${completed} / ${total}`, `${rate} % de tu biblioteca`],
                ['bi-stopwatch', 'Juego más largo', longest ? formatHours(stats.juegoMasLargoHoras) : '—', longest || 'Sin datos aún']
            ];
            statsBox.replaceChildren(...tiles.map(([glyph, label, value, hint]) => {
                const tile = el('div', 'gaming-profile__stat');
                const head = el('span', 'gaming-profile__stat-label');
                head.append(icon(glyph), document.createTextNode(label));
                tile.append(head, el('strong', null, value), el('small', null, hint));
                return tile;
            }));
        }

        // Géneros por horas
        const genresBox = document.getElementById('gaming-profile-genres');
        if (genresBox) {
            const top = genres.slice(0, 4);
            const sum = genres.reduce((acc, g) => acc + g.value, 0) || 1;
            genresBox.replaceChildren(...(top.length ? top.map((genre, index) => {
                const percent = Math.round((genre.value / sum) * 100);
                const row = el('div', `gaming-profile__genre${index === 0 ? ' is-top' : ''}`);
                const head = el('div', 'gaming-profile__genre-head');
                head.append(el('span', null, genre.label), el('strong', null, `${percent} %`));
                const bar = el('div', 'gaming-profile__genre-bar');
                const fill = el('span');
                fill.style.width = `${Math.max(percent, 3)}%`;
                bar.appendChild(fill);
                row.append(head, bar, el('small', null, `${genre.count} ${genre.count === 1 ? 'juego' : 'juegos'}`));
                return row;
            }) : [el('p', 'gaming-profile__empty', 'Agrega el género de tus juegos para ver tus preferencias.')]));
        }

        // Plataformas
        const platformsBox = document.getElementById('gaming-profile-platforms');
        if (platformsBox) {
            platformsBox.replaceChildren(...platforms.slice(0, 5).map((platform, index) => {
                const chip = el('div', `gaming-profile__platform${index === 0 ? ' is-top' : ''}`);
                const match = matchKey(platform.label, PLATFORM_LOGOS);
                const mark = el('span', 'gaming-profile__platform-logo');
                if (match) {
                    const img = document.createElement('img');
                    img.src = `/images/logos/${match[1]}.svg`;
                    img.alt = '';
                    img.loading = 'lazy';
                    img.addEventListener('error', () => img.replaceWith(icon('bi-controller')), { once: true });
                    mark.appendChild(img);
                } else {
                    mark.appendChild(icon('bi-controller'));
                }
                const copy = el('span', 'gaming-profile__platform-copy');
                copy.append(el('strong', null, platform.label), el('small', null, `${platform.count} ${platform.count === 1 ? 'juego' : 'juegos'}`));
                chip.append(mark, copy);
                return chip;
            }));
        }
    }

    function renderTimeline() {
        const container = document.getElementById('gaming-timeline-list');
        if (!container) return;
        const timeline = state.data.timeline || [];

        if (!timeline.length) {
            const empty = el('div', 'gaming-timeline__empty');
            empty.append(icon('bi-signpost'), el('p', null, 'Tu historia está lista para comenzar. Los juegos con fecha de inicio o fin aparecerán aquí.'));
            container.replaceChildren(empty);
            return;
        }

        container.replaceChildren(...timeline.map((stage) => {
            const year = el('article', 'gaming-timeline__year');
            const marker = el('div', 'gaming-timeline__marker');
            marker.appendChild(el('span'));
            const label = el('div', 'gaming-timeline__year-label');
            label.append(el('strong', null, stage.anio ?? 'SIN FECHA'), el('span', null, `${stage.juegos.length} ${stage.juegos.length === 1 ? 'JUEGO' : 'JUEGOS'}`));
            const games = el('div', 'gaming-timeline__games');
            stage.juegos.forEach((game) => {
                const item = el('button', 'gaming-timeline-game');
                item.type = 'button';
                item.dataset.gameId = game.idJuego;
                const iconWrap = coverNode(game, 'gaming-timeline-game__icon');
                const copy = el('span');
                copy.append(el('strong', null, game.titulo), el('small', null, `${game.plataforma} · ${game.estado}`));
                item.append(iconWrap, copy);
                games.appendChild(item);
            });
            year.append(marker, label, games);
            return year;
        }));
    }

    function getFilteredGames() {
        const query = state.search.trim().toLocaleLowerCase('es');
        return (state.data.biblioteca || []).filter((game) => {
            const matchesStatus = state.statusFilter === 'TODOS' || statusKey(game) === state.statusFilter;
            const haystack = `${game.titulo} ${game.plataforma} ${game.genero || ''}`.toLocaleLowerCase('es');
            return matchesStatus && (!query || haystack.includes(query));
        });
    }

    /** Páginas visibles: primera, última y las vecinas de la actual, con "…" entre saltos. */
    function pageNumbers(current, totalPages) {
        const pages = new Set([1, totalPages, current - 1, current, current + 1]);
        const sorted = [...pages].filter((page) => page >= 1 && page <= totalPages).sort((a, b) => a - b);
        const result = [];
        sorted.forEach((page, index) => {
            if (index && page - sorted[index - 1] > 1) result.push(null);
            result.push(page);
        });
        return result;
    }

    function renderPager(count, totalPages) {
        const pager = document.getElementById('gaming-library-pager');
        if (!pager) return;
        if (count <= PAGE_SIZE) {
            pager.hidden = true;
            pager.replaceChildren();
            return;
        }

        pager.hidden = false;
        const first = (state.page - 1) * PAGE_SIZE + 1;
        const last = Math.min(count, state.page * PAGE_SIZE);
        const summary = el('span', 'gaming-pager__summary', `Mostrando ${first}–${last} de ${count}`);

        const pageButton = (label, page, { glyph, disabled = false, current = false, aria } = {}) => {
            const button = el('button', `gaming-pager__btn${current ? ' is-current' : ''}${glyph ? ' gaming-pager__btn--nav' : ''}`);
            button.type = 'button';
            button.dataset.page = String(page);
            button.disabled = disabled;
            if (current) button.setAttribute('aria-current', 'page');
            if (aria) button.setAttribute('aria-label', aria);
            if (glyph) button.appendChild(icon(glyph));
            if (label) button.appendChild(el('span', glyph ? 'gaming-pager__nav-label' : null, label));
            return button;
        };

        const list = el('div', 'gaming-pager__pages');
        list.appendChild(pageButton('Anterior', state.page - 1, { glyph: 'bi-chevron-left', disabled: state.page === 1, aria: 'Página anterior' }));
        pageNumbers(state.page, totalPages).forEach((page) => {
            if (page === null) {
                list.appendChild(el('span', 'gaming-pager__gap', '…'));
            } else {
                list.appendChild(pageButton(String(page), page, { current: page === state.page, aria: `Página ${page}` }));
            }
        });
        const next = pageButton('Siguiente', state.page + 1, { glyph: 'bi-chevron-right', disabled: state.page === totalPages, aria: 'Página siguiente' });
        next.appendChild(next.firstChild); // ícono a la derecha
        list.appendChild(next);

        pager.replaceChildren(summary, list);
    }

    function goToPage(page) {
        if (page === state.page) return;
        state.page = page;
        renderLibrary();
        document.getElementById('gaming-library')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function renderLibrary() {
        const grid = document.getElementById('gaming-library-grid');
        const counter = document.getElementById('gaming-library-count');
        if (!grid) return;

        const games = getFilteredGames();
        const total = (state.data.biblioteca || []).length;
        if (counter) counter.textContent = games.length === total ? `${total} ${total === 1 ? 'juego' : 'juegos'}` : `${games.length} de ${total}`;

        const totalPages = Math.max(1, Math.ceil(games.length / PAGE_SIZE));
        state.page = Math.min(Math.max(1, state.page), totalPages);
        renderPager(games.length, totalPages);

        if (!games.length) {
            const col = el('div', 'col-12');
            const empty = el('div', 'gaming-timeline__empty');
            empty.append(
                icon(total ? 'bi-search' : 'bi-controller'),
                el('p', null, total ? 'No se encontraron juegos con los filtros actuales.' : 'Tu biblioteca está vacía. Los juegos que registres en el catálogo aparecerán aquí.')
            );
            col.appendChild(empty);
            grid.replaceChildren(col);
            return;
        }

        const start = (state.page - 1) * PAGE_SIZE;
        grid.replaceChildren(...games.slice(start, start + PAGE_SIZE).map((game) => {
            const col = el('div', 'col');
            const card = el('article', 'gaming-panel card gaming-library-card');
            card.tabIndex = 0;
            card.setAttribute('role', 'button');
            card.dataset.gameId = game.idJuego;
            card.setAttribute('aria-label', `Ver ficha de ${game.titulo}`);

            const top = el('div', 'gaming-library-card__top');
            top.appendChild(coverNode(game, 'gaming-library-card__thumb'));
            const meta = el('div', 'gaming-library-card__meta');
            meta.append(
                el('span', 'gaming-game-platform', game.plataforma || 'Sin plataforma'),
                el('h3', 'gaming-library-card__title', game.titulo),
                el('p', 'gaming-library-card__genre', game.genero || 'Sin género')
            );
            top.appendChild(meta);

            const bar = el('div', 'gaming-library-card__progress');
            const fill = el('span');
            fill.style.width = `${game.progreso}%`;
            bar.appendChild(fill);

            const footer = el('div', 'gaming-library-card__footer');
            const stats = el('div', 'gaming-library-card__stats');
            stats.append(el('span', null, formatHours(game.horasJugadas)), el('span', null, `${game.progreso}%`));
            if (game.calificacionPersonal !== null && game.calificacionPersonal !== undefined) {
                stats.appendChild(el('span', null, `★ ${number(game.calificacionPersonal).toLocaleString('es-PE', { maximumFractionDigits: 1 })}`));
            }
            footer.append(statusBadge(game), stats);

            card.append(top, bar, footer);
            col.appendChild(card);
            return col;
        }));
    }

    // ---------- Hall of Fame: podio (1-3) + menciones (4-5) ----------
    function renderHall() {
        const podium = document.getElementById('gaming-hall-podium');
        const list = document.getElementById('gaming-hall-list');
        if (!podium || !list) return;
        const items = state.data.hallOfFame || [];

        if (!items.length) {
            const empty = el('div', 'gaming-podium__empty');
            empty.append(icon('bi-trophy'), el('p', null, 'Califica tus juegos desde «Editar partida» y tu podio personal aparecerá aquí.'));
            podium.replaceChildren(empty);
            list.replaceChildren();
            return;
        }

        // Orden visual del podio: 2º, 1º, 3º
        const places = [1, 0, 2].filter((index) => items[index]);
        podium.replaceChildren(...places.map((index) => {
            const game = items[index].juego;
            const spot = el('article', `gaming-podium__spot gaming-podium__spot--${index + 1}`);
            spot.tabIndex = 0;
            spot.setAttribute('role', 'button');
            spot.dataset.gameId = game.idJuego;
            spot.setAttribute('aria-label', `Puesto ${index + 1}: ${game.titulo}, ${formatScore(game.calificacionPersonal)}`);

            const cover = el('div', 'gaming-podium__cover');
            cover.appendChild(posterArt(game));
            const badge = el('span', 'gaming-podium__rank');
            if (index === 0) badge.appendChild(icon('bi-trophy-fill'));
            badge.appendChild(document.createTextNode(String(index + 1)));
            cover.appendChild(badge);

            const info = el('div', 'gaming-podium__info');
            info.append(
                el('strong', 'gaming-podium__title', game.titulo),
                el('span', 'gaming-podium__score', formatScore(game.calificacionPersonal)),
                el('small', 'gaming-podium__hours', `${formatHours(game.horasJugadas)} jugadas`)
            );
            const base = el('span', 'gaming-podium__base', `0${index + 1}`);
            base.setAttribute('aria-hidden', 'true');
            spot.append(cover, info, base);
            return spot;
        }));

        list.replaceChildren(...items.slice(3, 5).map((item, offset) => {
            const game = item.juego;
            const row = el('button', 'gaming-hall__entry');
            row.type = 'button';
            row.dataset.gameId = game.idJuego;
            row.append(
                el('span', 'gaming-hall__rank', `0${offset + 4}`),
                coverNode(game, 'gaming-hall__thumb'),
                el('span', 'gaming-hall__game', game.titulo),
                el('span', 'gaming-hall__score', formatScore(game.calificacionPersonal))
            );
            return row;
        }));
    }

    // ---------- Logros personales: se calculan con la biblioteca y se desbloquean solos ----------
    const TIER_LABELS = { bronze: 'BRONCE', silver: 'PLATA', gold: 'ORO' };

    function buildAchievements() {
        const library = state.data.biblioteca || [];
        const stats = state.data.estadisticas || {};
        const completed = library.filter((game) => statusKey(game) === 'COMPLETADO');
        const rated = library.filter((game) => game.calificacionPersonal !== null && game.calificacionPersonal !== undefined);
        const totalHours = library.reduce((sum, game) => sum + number(game.horasJugadas), 0);
        const longest = library.reduce((best, game) => (number(game.horasJugadas) > number(best?.horasJugadas) ? game : best), null);
        const masterpiece = rated.find((game) => number(game.calificacionPersonal) >= 10);
        const distinct = (values) => new Set(values.filter(Boolean).map((value) => normalizeText(value).trim())).size;
        const platforms = distinct(library.map((game) => game.plataforma));
        const genres = distinct(library.map((game) => game.genero));
        const completionRate = library.length ? Math.round((completed.length / library.length) * 100) : 0;
        const hours = (value) => Math.floor(value).toLocaleString('es-PE');

        return [
            { id: 'first-win', tier: 'bronze', glyph: 'bi-flag-fill', title: 'Primera victoria', description: 'Completa tu primer juego.', current: completed.length, goal: 1, unit: 'juego', detail: stats.primerCompletado },
            { id: 'collector', tier: 'bronze', glyph: 'bi-collection-fill', title: 'Coleccionista', description: 'Reúne 25 juegos en tu biblioteca.', current: library.length, goal: 25, unit: 'juegos' },
            { id: 'critic', tier: 'bronze', glyph: 'bi-star-half', title: 'Crítico de confianza', description: 'Califica 10 juegos de tu biblioteca.', current: rated.length, goal: 10, unit: 'calificados' },
            { id: 'multiplatform', tier: 'bronze', glyph: 'bi-display', title: 'Multiplataforma', description: 'Juega en 3 plataformas distintas.', current: platforms, goal: 3, unit: 'plataformas' },
            { id: 'finisher', tier: 'silver', glyph: 'bi-trophy', title: 'Cazador de finales', description: 'Completa 10 juegos.', current: completed.length, goal: 10, unit: 'completados' },
            { id: 'marathon', tier: 'silver', glyph: 'bi-stopwatch-fill', title: 'Maratonista', description: 'Acumula 100 h en un solo juego.', current: number(longest?.horasJugadas), goal: 100, unit: 'h', format: hours, detail: longest && number(longest.horasJugadas) >= 100 ? longest.titulo : null },
            { id: 'explorer', tier: 'silver', glyph: 'bi-compass-fill', title: 'Explorador de géneros', description: 'Juega 6 géneros diferentes.', current: genres, goal: 6, unit: 'géneros' },
            { id: 'centurion', tier: 'silver', glyph: 'bi-clock-history', title: 'Medio millar', description: 'Suma 500 h de juego en total.', current: totalHours, goal: 500, unit: 'h', format: hours },
            { id: 'masterpiece', tier: 'gold', glyph: 'bi-gem', title: 'Obra maestra', description: 'Dale un 10/10 a un juego.', current: masterpiece ? 1 : 0, goal: 1, unit: '10/10', detail: masterpiece?.titulo },
            { id: 'legend', tier: 'gold', glyph: 'bi-trophy-fill', title: 'Leyenda', description: 'Completa 25 juegos.', current: completed.length, goal: 25, unit: 'completados' },
            { id: 'thousand', tier: 'gold', glyph: 'bi-hourglass-split', title: 'Mil horas de camino', description: 'Suma 1 000 h de juego en total.', current: totalHours, goal: 1000, unit: 'h', format: hours },
            { id: 'no-backlog', tier: 'gold', glyph: 'bi-check2-all', title: 'Sin pendientes', description: 'Completa la mitad de tu biblioteca.', current: completionRate, goal: 50, unit: '%' }
        ].map((achievement) => ({
            ...achievement,
            unlocked: achievement.current >= achievement.goal,
            percent: Math.min(100, Math.round((achievement.current / achievement.goal) * 100))
        }));
    }

    function readStoredAchievements() {
        try {
            const saved = JSON.parse(localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY) || 'null');
            return Array.isArray(saved) ? new Set(saved) : null;
        } catch {
            return null;
        }
    }

    function achievementCard(achievement, isNew) {
        const card = el('article', `gaming-achievement gaming-achievement--${achievement.tier}${achievement.unlocked ? ' is-unlocked' : ''}${isNew ? ' is-new' : ''}`);
        card.setAttribute('aria-label', `${achievement.title}: ${achievement.unlocked ? 'desbloqueado' : `${achievement.percent} % completado`}`);

        const medal = el('span', 'gaming-achievement__medal');
        medal.appendChild(icon(achievement.unlocked ? achievement.glyph : 'bi-lock-fill'));

        const body = el('div', 'gaming-achievement__body');
        const heading = el('div', 'gaming-achievement__heading');
        heading.append(el('strong', null, achievement.title), el('span', 'gaming-achievement__tier', TIER_LABELS[achievement.tier]));
        body.appendChild(heading);
        body.appendChild(el('p', null, achievement.unlocked && achievement.detail ? achievement.detail : achievement.description));

        if (achievement.unlocked) {
            const done = el('span', 'gaming-achievement__done');
            done.append(icon('bi-check-circle-fill'), document.createTextNode('Desbloqueado'));
            body.appendChild(done);
        } else {
            const format = achievement.format || ((value) => String(value));
            const progress = el('div', 'gaming-achievement__progress');
            const track = el('div', 'gaming-achievement__track');
            track.setAttribute('role', 'progressbar');
            track.setAttribute('aria-valuemin', '0');
            track.setAttribute('aria-valuemax', '100');
            track.setAttribute('aria-valuenow', String(achievement.percent));
            const fill = el('span');
            fill.style.width = `${achievement.percent}%`;
            track.appendChild(fill);
            progress.append(track, el('small', null, `${format(achievement.current)} / ${format(achievement.goal)} ${achievement.unit}`));
            body.appendChild(progress);
        }

        card.append(medal, body);
        return card;
    }

    function renderAchievements() {
        const grid = document.getElementById('gaming-achievements-grid');
        if (!grid) return;
        const achievements = buildAchievements();
        const unlocked = achievements.filter((achievement) => achievement.unlocked);

        // Detecta los recién desbloqueados respecto a la última visita / acción.
        const stored = readStoredAchievements();
        const fresh = stored ? unlocked.filter((achievement) => !stored.has(achievement.id)) : [];
        const freshIds = new Set(fresh.map((achievement) => achievement.id));
        localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(unlocked.map((achievement) => achievement.id)));
        fresh.forEach((achievement, index) => setTimeout(() => showToast(`🏆 Logro desbloqueado: ${achievement.title}`, 'success'), 400 + index * 700));

        // Marcador general
        const score = document.getElementById('gaming-achievements-score');
        if (score) {
            const percent = Math.round((unlocked.length / achievements.length) * 100);
            const ring = el('span', 'gaming-achievements__ring');
            ring.style.setProperty('--value', String(percent));
            ring.appendChild(el('strong', null, `${percent}%`));
            const copy = el('span', 'gaming-achievements__score-copy');
            copy.append(el('strong', null, `${unlocked.length} / ${achievements.length}`), el('small', null, 'DESBLOQUEADOS'));
            score.replaceChildren(ring, copy);
        }

        // Próximo logro: el bloqueado con más avance
        const next = document.getElementById('gaming-achievements-next');
        if (next) {
            const candidate = achievements.filter((achievement) => !achievement.unlocked).sort((a, b) => b.percent - a.percent)[0];
            if (!candidate) {
                const all = el('div', 'gaming-achievements__next-card is-complete');
                all.append(icon('bi-stars'), el('span', null, '¡Desbloqueaste todos tus logros! Tu camino gamer está completo… por ahora.'));
                next.replaceChildren(all);
            } else {
                const format = candidate.format || ((value) => String(value));
                const card = el('div', `gaming-achievements__next-card gaming-achievement--${candidate.tier}`);
                const medal = el('span', 'gaming-achievement__medal');
                medal.appendChild(icon(candidate.glyph));
                const copy = el('div', 'gaming-achievements__next-copy');
                copy.append(
                    el('small', null, 'PRÓXIMO LOGRO'),
                    el('strong', null, candidate.title),
                    el('span', null, `${candidate.description} Te faltan ${format(Math.max(0, candidate.goal - candidate.current))} ${candidate.unit}.`)
                );
                const percent = el('span', 'gaming-achievements__next-percent', `${candidate.percent}%`);
                card.append(medal, copy, percent);
                next.replaceChildren(card);
            }
        }

        // Desbloqueados primero; luego los más cercanos a lograrse.
        const ordered = [...achievements].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.percent - a.percent);
        grid.replaceChildren(...ordered.map((achievement) => achievementCard(achievement, freshIds.has(achievement.id))));
    }

    /** Portada generada para juegos sin imagen: iniciales del título y un tono derivado del nombre. */
    function posterArt(game) {
        const art = el('span', 'gaming-poster__art');
        art.setAttribute('aria-hidden', 'true');
        let hash = 0;
        for (const char of game.titulo || '') hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
        art.style.setProperty('--poster-hue', String(hash % 360));
        const initials = (game.titulo || '?').split(/[\s:\-–]+/).filter(Boolean).slice(0, 3).map((word) => word[0]).join('').toUpperCase();
        art.appendChild(el('span', 'gaming-poster__monogram', initials));
        if (game.imagenUrl) {
            const img = document.createElement('img');
            img.src = game.imagenUrl;
            img.alt = '';
            img.loading = 'lazy';
            img.addEventListener('error', () => { img.hidden = true; }, { once: true });
            markLogoArt(img, art, game.imagenUrl);
            art.appendChild(img);
        }
        return art;
    }

    const SHELF_SLOTS = 6;

    /** Próximas aventuras = deseos (aún no los tienes) + cola (ya los tienes, pendientes de empezar). */
    function renderFuture() {
        const section = document.getElementById('gaming-future');
        const shelf = document.getElementById('gaming-future-grid');
        const counter = document.getElementById('gaming-future-count');
        const wishes = state.data.proximasAventuras || [];
        const queue = (state.data.biblioteca || [])
            .filter((game) => statusKey(game) === 'PENDIENTE')
            .sort((a, b) => number(b.progreso) - number(a.progreso) || number(b.idJuego) - number(a.idJuego));

        // Sin deseos ni pendientes, la sección no aporta nada: se oculta.
        const isEmpty = !wishes.length && !queue.length;
        if (section) section.hidden = isEmpty;
        if (!shelf || isEmpty) return;

        if (counter) {
            const parts = [];
            if (wishes.length) parts.push(`${wishes.length} ${wishes.length === 1 ? 'DESEO' : 'DESEOS'}`);
            if (queue.length) parts.push(`${queue.length} EN COLA`);
            counter.textContent = parts.join(' · ');
        }

        // Cabe todo en una fila: deseos + pendientes (+ tarjeta «Más en tu cola» si sobran).
        const freeSlots = Math.max(2, SHELF_SLOTS - wishes.length);
        const queueSlots = queue.length > freeSlots ? Math.max(1, freeSlots - 1) : queue.length;
        const posters = [
            ...wishes.map((game) => ({ game, kind: 'wish' })),
            ...queue.slice(0, queueSlots).map((game) => ({ game, kind: 'queue' }))
        ];

        const cards = posters.map(({ game, kind }, index) => {
            const card = el('article', `gaming-poster gaming-poster--${kind}`);
            card.tabIndex = 0;
            card.setAttribute('role', 'button');
            card.dataset.gameId = game.idJuego;
            card.setAttribute('aria-label', `Ver ficha de ${game.titulo}`);

            const cover = el('div', 'gaming-poster__cover');
            cover.appendChild(posterArt(game));
            cover.appendChild(el('span', 'gaming-poster__index', String(index + 1).padStart(2, '0')));
            const tag = el('span', 'gaming-poster__tag');
            tag.append(icon(kind === 'wish' ? 'bi-bookmark-star-fill' : 'bi-hourglass-split'), document.createTextNode(kind === 'wish' ? 'DESEO' : 'EN COLA'));
            cover.appendChild(tag);
            cover.appendChild(el('span', 'gaming-poster__platform', game.plataforma || 'Por definir'));

            const body = el('div', 'gaming-poster__body');
            body.append(
                el('span', 'gaming-poster__genre', game.genero || 'Aventura'),
                el('h3', 'gaming-poster__title', game.titulo)
            );
            if (kind === 'queue' && number(game.progreso) > 0) {
                body.appendChild(el('span', 'gaming-poster__hint', `Avance previo: ${number(game.progreso)} %`));
            }

            if (isAdmin) {
                const action = el('button', `gaming-poster__action${kind === 'queue' ? ' gaming-poster__action--play' : ''}`);
                action.type = 'button';
                if (kind === 'wish') {
                    action.dataset.action = 'acquire-wish';
                    action.dataset.wishId = game.idJuego;
                    action.append(icon('bi-bag-check'), document.createTextNode('Ya lo tengo'));
                } else {
                    action.dataset.action = 'start-queue';
                    action.dataset.queueId = game.idJuego;
                    action.append(icon('bi-play-fill'), document.createTextNode('Empezar a jugar'));
                }
                body.appendChild(action);
            } else {
                body.appendChild(el('span', 'gaming-poster__hint', kind === 'wish' ? 'En la lista de deseos' : 'Esperando su turno'));
            }

            card.append(cover, body);
            return card;
        });

        // Si hay más pendientes de los que se muestran, una tarjeta lleva a la biblioteca filtrada.
        const hidden = queue.length - queueSlots;
        if (hidden > 0) {
            const more = el('button', 'gaming-poster gaming-poster--more');
            more.type = 'button';
            more.dataset.action = 'show-queue';
            const badge = el('span', 'gaming-poster__more-badge', `+${hidden}`);
            more.append(badge, el('strong', null, 'Más en tu cola'), el('small', null, 'Ver todos los pendientes en la biblioteca'));
            cards.push(more);
        }

        shelf.replaceChildren(...cards);
    }

    const normalizeText = (value) => (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');


    // ======================================================================
    // Gestión de modals (un modal visible a la vez, como en el catálogo)
    // ======================================================================
    const gameModalElement = document.getElementById('gaming-game-modal');
    const gameModal = bootstrap.Modal.getOrCreateInstance(gameModalElement);
    const rouletteModalElement = document.getElementById('gaming-roulette-modal');
    const rouletteModal = bootstrap.Modal.getOrCreateInstance(rouletteModalElement);
    const sessionModalElement = document.getElementById('gaming-session-modal');
    const sessionModal = sessionModalElement ? bootstrap.Modal.getOrCreateInstance(sessionModalElement) : null;
    const alertModalElement = document.getElementById('gaming-alert-modal');
    const alertModal = alertModalElement ? bootstrap.Modal.getOrCreateInstance(alertModalElement) : null;
    const successModalElement = document.getElementById('gaming-success-modal');
    const successModal = bootstrap.Modal.getOrCreateInstance(successModalElement);
    const gameForm = document.getElementById('gaming-game-form');

    /** Cierra el modal abierto (si lo hay) y luego ejecuta la acción, para no apilar fondos. */
    function afterClosingModals(action) {
        const open = $$('.modal.show');
        if (!open.length) {
            action();
            return;
        }
        open[open.length - 1].addEventListener('hidden.bs.modal', () => afterClosingModals(action), { once: true });
        bootstrap.Modal.getInstance(open[open.length - 1])?.hide();
    }

    function showSuccess({ eyebrow = 'CAMBIOS GUARDADOS', title = '¡Actualización exitosa!', message = '', glyph = 'bi-check2', stack = false }) {
        document.getElementById('gaming-success-eyebrow').textContent = eyebrow;
        document.getElementById('gaming-success-title').textContent = title;
        document.getElementById('gaming-success-message').textContent = message;
        document.getElementById('gaming-success-icon').className = `bi ${glyph}`;
        if (stack) {
            successModal.show();
        } else {
            afterClosingModals(() => successModal.show());
        }
    }

    // ---------- Modal principal: modos ----------
    const MODE_LABELS = {
        details: ['bi-controller', 'FICHA DEL JUEGO / TU RECORRIDO'],
        edit: ['bi-joystick', 'TU PARTIDA / AJUSTA TU AVANCE'],
        confirm: ['bi-shield-check', 'CONFIRMACIÓN / REVISA ANTES DE CONTINUAR']
    };

    function setMode(mode) {
        state.mode = mode;
        gameModalElement.dataset.mode = mode;
        const panelFor = { details: 'details', edit: 'form', confirm: 'confirm' }[mode];
        const footerFor = { details: 'details', edit: 'form', confirm: 'none' }[mode];
        $$('[data-panel]', gameModalElement).forEach((node) => { node.hidden = node.dataset.panel !== panelFor; });
        $$('[data-footer]', gameModalElement).forEach((node) => { node.hidden = node.dataset.footer !== footerFor; });
        $('.gaming-dialog__footer', gameModalElement).hidden = footerFor === 'none';

        const [glyph, label] = MODE_LABELS[mode];
        document.getElementById('gaming-game-kicker-icon').className = `bi ${glyph}`;
        document.getElementById('gaming-game-kicker').textContent = label;

        const game = selectedGame();
        const title = document.getElementById('gaming-game-title');
        const subtitle = document.getElementById('gaming-game-subtitle');
        title.textContent = game?.titulo || '';
        subtitle.textContent = mode === 'edit'
            ? 'Estado, avance, horas, calificación y fechas de esta partida.'
            : mode === 'confirm'
                ? 'Revisa el juego antes de confirmar esta acción.'
                : isDesired(game) ? 'Una historia que espera su momento.' : 'Una partida, una parte de tu recorrido.';

        showError(document.getElementById('gaming-detail-error'), '');
        showError(document.getElementById('gaming-form-error'), '');
        showError(document.getElementById('gaming-confirm-error'), '');
    }

    function fillDetails(game) {
        const desired = isDesired(game);
        const image = document.getElementById('gaming-detail-image');
        const placeholder = document.getElementById('gaming-detail-placeholder');
        image.hidden = !game.imagenUrl;
        placeholder.hidden = Boolean(game.imagenUrl);
        markLogoArt(image, image.parentElement, game.imagenUrl);
        if (game.imagenUrl) {
            image.src = game.imagenUrl;
            image.alt = `Portada de ${game.titulo}`;
            image.onerror = () => { image.hidden = true; placeholder.hidden = false; };
        } else {
            image.removeAttribute('src');
        }

        document.getElementById('gaming-detail-location').textContent = desired ? 'PRÓXIMA AVENTURA' : 'PARTIDA DE TU RECORRIDO';
        document.getElementById('gaming-detail-caption').textContent = desired ? 'EN LA LISTA DE DESEOS' : (game.categoria || 'VIDEOJUEGO').toUpperCase();
        statusBadge(game, document.getElementById('gaming-detail-status'));
        document.getElementById('gaming-detail-type').textContent = [game.plataforma, game.genero].filter(Boolean).join(' · ') || 'Sin plataforma';

        const progressBlock = document.getElementById('gaming-detail-progress');
        progressBlock.hidden = desired;
        document.getElementById('gaming-detail-progress-value').textContent = `${game.progreso}%`;
        document.getElementById('gaming-detail-progress-fill').style.width = `${game.progreso}%`;

        const list = document.getElementById('gaming-detail-list');
        const fields = desired
            ? [['Plataforma', game.plataforma], ['Género', game.genero || 'Sin género'], ['Categoría', game.categoria || '—'], ['Ubicación', 'Próximas aventuras']]
            : [
                ['Horas jugadas', formatHours(game.horasJugadas)],
                ['Calificación', formatScore(game.calificacionPersonal)],
                ['Inicio', formatDate(game.fechaInicio)],
                ['Fin', formatDate(game.fechaFin, statusKey(game) === 'COMPLETADO' ? 'Sin registrar' : 'En curso')],
                ['Categoría', game.categoria || '—'],
                ['Adquirido', formatDate(game.fechaCompra, 'Sin registrar')]
            ];
        list.replaceChildren(...fields.map(([label, value]) => {
            const row = el('div', 'gaming-dialog__field');
            row.append(el('dt', null, label), el('dd', null, value));
            return row;
        }));

        document.getElementById('gaming-detail-wish-note').hidden = !desired;

        const adminPanel = document.getElementById('gaming-detail-admin');
        if (adminPanel) {
            adminPanel.hidden = desired;
            $$('.gaming-status-picker [data-status]', adminPanel).forEach((button) => {
                const active = button.dataset.status === statusKey(game);
                button.classList.toggle('is-active', active);
                button.setAttribute('aria-pressed', active ? 'true' : 'false');
            });
            $$('[data-quick-hours]', adminPanel).forEach((button) => setButtonBusy(button, false));
        }

        const acquire = $('[data-action="acquire"]', gameModalElement);
        if (acquire) acquire.hidden = !desired;
        const edit = $('[data-action="edit"]', gameModalElement);
        if (edit) edit.hidden = desired;
    }

    function openGame(id, { stack = false } = {}) {
        const game = findGame(id);
        if (!game) {
            showToast('No se encontró el juego. Recarga la página.', 'error');
            return;
        }
        state.selectedId = game.idJuego;
        fillDetails(game);
        setMode('details');
        if (stack || gameModalElement.classList.contains('show')) {
            gameModal.show();
        } else {
            afterClosingModals(() => gameModal.show());
        }
    }

    // ---------- Editar partida ----------
    function updateStatusHint() {
        const hint = document.getElementById('gaming-form-status-hint');
        const status = gameForm.elements.estado.value;
        hint.hidden = !STATUS_NOTES[status];
        hint.textContent = STATUS_NOTES[status] || '';
    }

    function fillForm(game) {
        gameForm.reset();
        const elements = gameForm.elements;
        const today = todayIso();
        elements.fechaInicio.max = today;
        elements.fechaFin.max = today;

        elements.estado.value = statusKey(game);
        elements.progreso.value = game.progreso ?? '';
        elements.horasJugadas.value = game.horasJugadas ?? '';
        elements.calificacionPersonal.value = game.calificacionPersonal ?? '';
        elements.fechaInicio.value = game.fechaInicio || '';
        elements.fechaFin.value = game.fechaFin || '';
        document.getElementById('gaming-form-intro-product').textContent = game.titulo || '';
        updateStatusHint();
    }

    function readForm() {
        const elements = gameForm.elements;
        const optionalNumber = (input) => (input.value === '' ? null : Number(input.value));
        return {
            estado: elements.estado.value,
            progreso: optionalNumber(elements.progreso),
            horasJugadas: optionalNumber(elements.horasJugadas),
            calificacionPersonal: optionalNumber(elements.calificacionPersonal),
            fechaInicio: elements.fechaInicio.value || null,
            fechaFin: elements.fechaFin.value || null
        };
    }

    function validateForm(payload) {
        if (!gameForm.checkValidity()) {
            gameForm.reportValidity();
            return 'Revisa los campos marcados.';
        }
        if (payload.fechaInicio && payload.fechaFin && payload.fechaFin < payload.fechaInicio) {
            return 'La fecha de fin no puede ser anterior a la fecha de inicio.';
        }
        return null;
    }

    function openForm(game) {
        if (!gameForm || !game || isDesired(game)) return;
        state.selectedId = game.idJuego;
        fillForm(game);
        setMode('edit');
        if (!gameModalElement.classList.contains('show')) {
            afterClosingModals(() => gameModal.show());
        }
        setTimeout(() => gameForm.elements.estado.focus(), 250);
    }

    async function saveForm(button) {
        const errorBox = document.getElementById('gaming-form-error');
        const payload = readForm();
        const validationError = validateForm(payload);
        if (validationError) {
            showError(errorBox, validationError);
            return;
        }

        showError(errorBox, '');
        setButtonBusy(button, true);
        try {
            const result = await api(`/juegos/${state.selectedId}/partida`, { method: 'PUT', body: payload });
            const game = applyMutation(result);
            if (game) {
                state.selectedId = game.idJuego;
                fillDetails(game);
            }
            setMode('details');
            showSuccess({ eyebrow: 'PARTIDA ACTUALIZADA', title: '¡Partida guardada!', message: result.message, glyph: 'bi-joystick', stack: true });
        } catch (error) {
            showError(errorBox, error.message);
        } finally {
            setButtonBusy(button, false);
        }
    }

    // ---------- Confirmaciones dentro de la ficha ----------
    function openConfirm(config) {
        const game = selectedGame();
        if (!game) return;
        state.confirm = config;
        const panel = document.getElementById('gaming-confirm-panel');
        panel.dataset.variant = config.variant;
        document.getElementById('gaming-confirm-icon').className = `bi ${config.icon}`;
        document.getElementById('gaming-confirm-eyebrow').textContent = config.eyebrow;
        document.getElementById('gaming-confirm-title').textContent = config.title;
        document.getElementById('gaming-confirm-text').textContent = config.text;
        document.getElementById('gaming-confirm-product-label').textContent = config.productLabel || 'JUEGO';
        document.getElementById('gaming-confirm-product').textContent = game.titulo;
        document.getElementById('gaming-confirm-thumb').replaceWith(Object.assign(coverNode(game, 'gaming-confirm__thumb'), { id: 'gaming-confirm-thumb' }));
        const note = document.getElementById('gaming-confirm-note');
        note.hidden = !config.note;
        note.querySelector('span').textContent = config.note || '';

        const transition = document.getElementById('gaming-confirm-transition');
        transition.hidden = !config.toStatus;
        if (config.toStatus) {
            statusBadge(game, document.getElementById('gaming-confirm-from'));
            statusBadge({ estadoKey: config.toStatus }, document.getElementById('gaming-confirm-to'));
        }

        document.getElementById('gaming-confirm-cancel').textContent = config.cancelLabel || 'Cancelar';
        document.getElementById('gaming-confirm-accept-label').textContent = config.acceptLabel;
        document.getElementById('gaming-confirm-accept-icon').className = `bi ${config.acceptIcon}`;
        const accept = document.getElementById('gaming-confirm-accept');
        accept.className = `btn gaming-btn gaming-btn--${config.variant === 'danger' ? 'danger' : config.variant === 'success' ? 'success' : 'primary'}`;
        setButtonBusy(accept, false);
        setMode('confirm');
        accept.focus();
    }

    function confirmStatus(nextStatus) {
        const game = selectedGame();
        if (!game || statusKey(game) === nextStatus) return;
        openConfirm({
            variant: 'status',
            icon: STATUS[nextStatus].icon,
            eyebrow: 'CAMBIO DE ESTADO',
            title: `¿Marcar como ${STATUS[nextStatus].label.toLowerCase()}?`,
            text: 'El nuevo estado se reflejará en tu biblioteca, timeline y estadísticas.',
            productLabel: 'CAMBIARÁS EL ESTADO DE',
            toStatus: nextStatus,
            note: STATUS_NOTES[nextStatus],
            acceptLabel: 'Confirmar cambio',
            acceptIcon: 'bi-check2',
            run: () => api(`/juegos/${game.idJuego}/estado`, { method: 'PATCH', body: { estado: nextStatus } }),
            success: (result) => ({ eyebrow: 'ESTADO ACTUALIZADO', title: '¡Partida actualizada!', message: result.message, stack: true })
        });
    }

    function confirmAcquire() {
        const game = selectedGame();
        if (!game) return;
        openConfirm({
            variant: 'success',
            icon: 'bi-bag-check',
            eyebrow: 'ACTUALIZAR BIBLIOTECA',
            title: '¿Ya lo tienes contigo?',
            text: 'Este juego pasará de tus próximas aventuras a tu biblioteca como pendiente.',
            productLabel: 'JUEGO',
            note: 'Se registrará la fecha de hoy como fecha de adquisición.',
            cancelLabel: 'Aún no',
            acceptLabel: 'Confirmar adquisición',
            acceptIcon: 'bi-bag-check',
            run: () => api(`/juegos/${game.idJuego}/adquirido`, { method: 'POST' }),
            success: (result) => ({ eyebrow: 'BIBLIOTECA ACTUALIZADA', title: '¡Ya es parte de tu colección!', message: result.message, glyph: 'bi-bag-check', stack: true })
        });
    }

    async function runConfirm(button) {
        const config = state.confirm;
        if (!config) return;
        const errorBox = document.getElementById('gaming-confirm-error');
        showError(errorBox, '');
        setButtonBusy(button, true);
        try {
            const result = await config.run();
            const game = applyMutation(result);
            const success = config.success(result);
            if (config.closeAfter) {
                state.selectedId = null;
                showSuccess(success);
            } else {
                if (game) fillDetails(game);
                setMode('details');
                showSuccess(success);
            }
            state.confirm = null;
        } catch (error) {
            showError(errorBox, error.message);
        } finally {
            setButtonBusy(button, false);
        }
    }

    async function quickLog(button) {
        const game = selectedGame();
        if (!game) return;
        const errorBox = document.getElementById('gaming-detail-error');
        showError(errorBox, '');
        setButtonBusy(button, true);
        try {
            const result = await api(`/juegos/${game.idJuego}/quick-log`, {
                method: 'PATCH',
                body: { horasSumar: Number(button.dataset.quickHours), progresoSumar: Number(button.dataset.quickProgress) }
            });
            const updated = applyMutation(result);
            if (updated) fillDetails(updated);
            showToast(result.message, 'success');
        } catch (error) {
            showError(errorBox, error.message);
        } finally {
            setButtonBusy(button, false);
        }
    }

    // ======================================================================
    // Ruleta gamer
    // ======================================================================
    function setRouletteSlot(game) {
        document.getElementById('gaming-roulette-cover').replaceWith(Object.assign(coverNode(game, 'gaming-roulette__cover'), { id: 'gaming-roulette-cover' }));
        document.getElementById('gaming-roulette-platform').textContent = game?.plataforma || '';
        document.getElementById('gaming-roulette-game').textContent = game?.titulo || '';
        document.getElementById('gaming-roulette-genre').textContent = game ? game.genero || 'Aventura' : '';
    }

    function spinRoulette() {
        const pending = (state.data.biblioteca || []).filter((game) => statusKey(game) === 'PENDIENTE');
        const run = ++state.rouletteRun;
        const slot = document.getElementById('gaming-roulette-slot');
        const title = document.getElementById('gaming-roulette-title');
        const actions = document.getElementById('gaming-roulette-actions');
        const note = document.getElementById('gaming-roulette-note');

        slot.classList.remove('is-winner', 'is-empty');
        actions.hidden = true;
        state.rouletteChoice = null;

        if (!pending.length) {
            slot.classList.add('is-empty');
            title.textContent = 'No hay juegos pendientes';
            setRouletteSlot(null);
            document.getElementById('gaming-roulette-game').textContent = 'Tu lista de pendientes está vacía';
            document.getElementById('gaming-roulette-genre').textContent = 'Registra un juego o cambia alguno a “Pendiente” para usar la ruleta.';
            note.hidden = true;
            return;
        }

        title.textContent = 'Girando la ruleta...';
        note.hidden = false;
        note.querySelector('span').textContent = `Participan los ${pending.length} ${pending.length === 1 ? 'juego pendiente' : 'juegos pendientes'} de tu biblioteca.`;

        const chosen = pending[Math.floor(Math.random() * pending.length)];
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const totalSteps = reduceMotion || pending.length === 1 ? 1 : 16;
        let step = 0;

        const tick = () => {
            if (run !== state.rouletteRun) return;
            step++;
            const candidate = step >= totalSteps ? chosen : pending[Math.floor(Math.random() * pending.length)];
            setRouletteSlot(candidate);
            if (step < totalSteps) {
                setTimeout(tick, 55 + Math.pow(step, 1.65) * 6);
                return;
            }
            state.rouletteChoice = chosen;
            slot.classList.add('is-winner');
            title.textContent = '¡Tu próxima partida está lista!';
            actions.hidden = false;
        };
        tick();
    }

    function openRoulette() {
        afterClosingModals(() => {
            spinRoulette();
            rouletteModal.show();
        });
    }

    rouletteModalElement.addEventListener('hidden.bs.modal', () => { state.rouletteRun++; });

    // ======================================================================
    // Sesión en vivo
    // ======================================================================
    function elapsedSeconds() {
        const session = state.session;
        if (!session) return 0;
        return session.paused ? session.accumulatedSeconds : session.accumulatedSeconds + (Date.now() - session.startedAt) / 1000;
    }

    function persistSession() {
        if (state.session) {
            localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(state.session));
        } else {
            localStorage.removeItem(SESSION_STORAGE_KEY);
        }
    }

    function startTicker() {
        clearInterval(state.sessionTimer);
        state.sessionTimer = setInterval(() => {
            const timer = document.getElementById('gaming-session-timer');
            if (timer) timer.textContent = formatTimer(elapsedSeconds());
        }, 1000);
    }

    function renderSessionHud() {
        const hud = document.getElementById('gaming-session-hud');
        if (!hud) return;
        const session = state.session;
        if (!session) {
            hud.hidden = true;
            hud.replaceChildren();
            return;
        }

        hud.hidden = false;
        const pulse = el('span', `gaming-session-hud__pulse${session.paused ? ' is-paused' : ''}`);
        pulse.setAttribute('aria-hidden', 'true');
        const info = el('button', 'gaming-session-hud__info');
        info.type = 'button';
        info.dataset.gameId = session.idJuego;
        info.title = 'Ver ficha';
        info.append(el('small', null, session.paused ? 'SESIÓN EN PAUSA' : 'SESIÓN EN VIVO'), el('strong', null, session.titulo));
        const timer = el('span', 'gaming-session-hud__timer', formatTimer(elapsedSeconds()));
        timer.id = 'gaming-session-timer';

        const controls = el('div', 'gaming-session-hud__controls');
        const pause = el('button', 'gaming-session-hud__btn');
        pause.type = 'button';
        pause.dataset.action = 'toggle-session';
        pause.setAttribute('aria-label', session.paused ? 'Reanudar sesión' : 'Pausar sesión');
        pause.append(icon(session.paused ? 'bi-play-fill' : 'bi-pause-fill'), document.createTextNode(session.paused ? ' Reanudar' : ' Pausar'));
        const finish = el('button', 'gaming-session-hud__btn gaming-session-hud__btn--finish');
        finish.type = 'button';
        finish.dataset.action = 'finish-session';
        finish.append(icon('bi-flag-fill'), document.createTextNode(' Finalizar'));
        const discard = el('button', 'gaming-session-hud__btn gaming-session-hud__btn--discard');
        discard.type = 'button';
        discard.dataset.action = 'discard-session';
        discard.title = 'Descartar sesión';
        discard.setAttribute('aria-label', 'Descartar sesión');
        discard.appendChild(icon('bi-x-lg'));
        controls.append(pause, finish, discard);

        hud.replaceChildren(pulse, info, timer, controls);
    }

    function startSession(game) {
        if (!isAdmin || !game) return;
        if (isDesired(game)) {
            showToast('Primero mueve este juego a tu biblioteca.', 'error');
            return;
        }
        if (state.session && state.session.idJuego !== game.idJuego) {
            showToast(`Ya tienes una sesión activa con «${state.session.titulo}». Finalízala o descártala primero.`, 'error');
            return;
        }
        if (!state.session) {
            state.session = {
                idJuego: game.idJuego,
                titulo: game.titulo,
                startedAt: Date.now(),
                accumulatedSeconds: 0,
                paused: false
            };
            persistSession();
            showToast(`Sesión iniciada: ${game.titulo}`, 'info');
        }
        afterClosingModals(() => {});
        renderSessionHud();
        startTicker();
    }

    function toggleSession() {
        const session = state.session;
        if (!session) return;
        if (session.paused) {
            session.startedAt = Date.now();
            session.paused = false;
        } else {
            session.accumulatedSeconds = elapsedSeconds();
            session.paused = true;
        }
        persistSession();
        renderSessionHud();
    }

    function clearSession() {
        clearInterval(state.sessionTimer);
        state.session = null;
        persistSession();
        renderSessionHud();
    }

    function restoreSession() {
        if (!isAdmin) return;
        try {
            const saved = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || 'null');
            const game = saved ? findGame(saved.idJuego) : null;
            if (!saved || !game || isDesired(game)) {
                localStorage.removeItem(SESSION_STORAGE_KEY);
                return;
            }
            state.session = { ...saved, titulo: game.titulo };
            renderSessionHud();
            startTicker();
        } catch {
            localStorage.removeItem(SESSION_STORAGE_KEY);
        }
    }

    function updateSessionProgressLabel() {
        const form = document.getElementById('gaming-session-form');
        const game = findGame(state.session?.idJuego);
        const add = Number(form.elements.progresoSumar.value);
        const current = game?.progreso ?? 0;
        document.getElementById('gaming-session-progress-value').textContent = `+${add} %`;
        document.getElementById('gaming-session-progress-total').textContent = form.elements.marcarCompletado.checked
            ? 'quedará al 100 %'
            : `de ${current} % a ${Math.min(100, current + add)} %`;
    }

    function openFinishSession() {
        if (!state.session || !sessionModal) return;
        const form = document.getElementById('gaming-session-form');
        const game = findGame(state.session.idJuego);
        const seconds = elapsedSeconds();
        form.reset();
        document.getElementById('gaming-session-title').textContent = state.session.titulo;
        document.getElementById('gaming-session-elapsed').textContent = formatTimer(seconds);
        form.elements.horasJugadas.value = Math.min(24, Math.max(0.1, Math.round((seconds / 3600) * 10) / 10)).toFixed(1);
        const remaining = Math.max(0, 100 - (game?.progreso ?? 0));
        form.elements.progresoSumar.max = String(Math.min(50, remaining));
        form.elements.progresoSumar.value = String(Math.min(5, remaining));
        showError(document.getElementById('gaming-session-error'), '');
        updateSessionProgressLabel();
        afterClosingModals(() => sessionModal.show());
    }

    async function saveSession(button) {
        const form = document.getElementById('gaming-session-form');
        const errorBox = document.getElementById('gaming-session-error');
        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }
        showError(errorBox, '');
        setButtonBusy(button, true);
        try {
            const result = await api(`/juegos/${state.session.idJuego}/sesiones`, {
                method: 'POST',
                body: {
                    horasJugadas: Number(form.elements.horasJugadas.value),
                    progresoSumar: Number(form.elements.progresoSumar.value),
                    marcarCompletado: form.elements.marcarCompletado.checked
                }
            });
            applyMutation(result);
            clearSession();
            showSuccess({ eyebrow: 'SESIÓN GUARDADA', title: '¡Otra partida en tu historia!', message: result.message, glyph: 'bi-stopwatch' });
        } catch (error) {
            showError(errorBox, error.message);
        } finally {
            setButtonBusy(button, false);
        }
    }

    function confirmDiscardSession() {
        if (!state.session || !alertModal) return;
        document.getElementById('gaming-alert-eyebrow').textContent = 'DESCARTAR SESIÓN';
        document.getElementById('gaming-alert-title').textContent = '¿Descartar esta sesión?';
        document.getElementById('gaming-alert-text').textContent = `Se perderán ${formatTimer(elapsedSeconds())} de «${state.session.titulo}» sin guardarse en tu historia.`;
        document.getElementById('gaming-alert-accept').textContent = 'Descartar';
        state.alertAction = () => {
            clearSession();
            showToast('Sesión descartada.', 'info');
        };
        afterClosingModals(() => alertModal.show());
    }

    // ======================================================================
    // Eventos
    // ======================================================================
    root.addEventListener('click', (event) => {
        const actionButton = event.target.closest('[data-action]');
        if (actionButton && root.contains(actionButton)) {
            switch (actionButton.dataset.action) {
                case 'roulette':
                    openRoulette();
                    return;
                case 'acquire-wish': {
                    const wish = findGame(actionButton.dataset.wishId);
                    if (!wish) return;
                    openGame(wish.idJuego);
                    confirmAcquire();
                    return;
                }
                case 'start-queue': {
                    const queued = findGame(actionButton.dataset.queueId);
                    if (!queued) return;
                    openGame(queued.idJuego);
                    confirmStatus('JUGANDO');
                    return;
                }
                case 'show-queue': {
                    const filter = document.getElementById('gaming-status-filter');
                    if (filter) {
                        filter.value = 'PENDIENTE';
                        filter.dispatchEvent(new Event('change'));
                    }
                    document.getElementById('gaming-library')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    return;
                }
                case 'start-session':
                    startSession(findGame(actionButton.dataset.sessionGame));
                    return;
                case 'toggle-session':
                    toggleSession();
                    return;
                case 'finish-session':
                    openFinishSession();
                    return;
                case 'discard-session':
                    confirmDiscardSession();
                    return;
            }
        }

        const gameTrigger = event.target.closest('[data-game-id]');
        if (gameTrigger && root.contains(gameTrigger)) {
            openGame(gameTrigger.dataset.gameId);
        }
    });

    root.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if (event.target.closest('button')) return;
        const card = event.target.closest('[role="button"][data-game-id]');
        if (!card) return;
        event.preventDefault();
        openGame(card.dataset.gameId);
    });

    document.getElementById('gaming-library-pager')?.addEventListener('click', (event) => {
        const button = event.target.closest('[data-page]');
        if (button && !button.disabled) goToPage(Number(button.dataset.page));
    });

    document.getElementById('gaming-search-input')?.addEventListener('input', (event) => {
        state.search = event.target.value;
        state.page = 1;
        renderLibrary();
    });

    document.getElementById('gaming-status-filter')?.addEventListener('change', (event) => {
        state.statusFilter = event.target.value;
        state.page = 1;
        renderLibrary();
    });

    gameModalElement.addEventListener('click', (event) => {
        const statusButton = event.target.closest('.gaming-status-picker [data-status]');
        if (statusButton) {
            confirmStatus(statusButton.dataset.status);
            return;
        }

        const quickButton = event.target.closest('[data-quick-hours]');
        if (quickButton) {
            quickLog(quickButton);
            return;
        }

        const actionButton = event.target.closest('[data-action]');
        if (!actionButton) return;
        switch (actionButton.dataset.action) {
            case 'edit':
                openForm(selectedGame());
                break;
            case 'acquire':
                confirmAcquire();
                break;
            case 'start-session':
                startSession(selectedGame());
                break;
            case 'cancel-form':
                if (selectedGame()) {
                    fillDetails(selectedGame());
                    setMode('details');
                } else {
                    gameModal.hide();
                }
                break;
            case 'save-form':
                saveForm(actionButton);
                break;
        }
    });

    document.getElementById('gaming-confirm-cancel')?.addEventListener('click', () => {
        state.confirm = null;
        const game = selectedGame();
        if (game) fillDetails(game);
        setMode('details');
    });

    document.getElementById('gaming-confirm-accept')?.addEventListener('click', (event) => runConfirm(event.currentTarget));

    if (gameForm) {
        gameForm.addEventListener('submit', (event) => {
            event.preventDefault();
            saveForm($('[data-action="save-form"]', gameModalElement));
        });
        gameForm.elements.estado.addEventListener('change', () => {
            if (gameForm.elements.estado.value === 'COMPLETADO') gameForm.elements.progreso.value = '100';
            updateStatusHint();
        });
    }

    gameModalElement.addEventListener('hidden.bs.modal', () => {
        state.confirm = null;
        if (state.mode !== 'details') setMode('details');
    });

    rouletteModalElement.addEventListener('click', (event) => {
        const action = event.target.closest('[data-action]')?.dataset.action;
        if (action === 'respin') spinRoulette();
        if (action === 'roulette-detail' && state.rouletteChoice) openGame(state.rouletteChoice.idJuego);
        if (action === 'roulette-play' && state.rouletteChoice) startSession(state.rouletteChoice);
    });

    if (sessionModalElement) {
        const sessionForm = document.getElementById('gaming-session-form');
        sessionForm.addEventListener('input', updateSessionProgressLabel);
        sessionForm.addEventListener('submit', (event) => {
            event.preventDefault();
            saveSession($('[data-action="save-session"]', sessionModalElement));
        });
        $('[data-action="save-session"]', sessionModalElement).addEventListener('click', (event) => saveSession(event.currentTarget));
    }

    document.getElementById('gaming-alert-accept')?.addEventListener('click', () => {
        const action = state.alertAction;
        state.alertAction = null;
        alertModal.hide();
        action?.();
    });

    // ======================================================================
    // Inicio
    // ======================================================================
    renderAll();
    restoreSession();
})();
