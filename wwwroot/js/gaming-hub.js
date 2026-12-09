(() => {
    'use strict';

    const root = document.getElementById('gaming-hub');
    const dataElement = document.getElementById('gaming-hub-data');
    if (!root || !dataElement || !window.bootstrap?.Modal) return;

    // ======================================================================
    // Estado y constantes
    // ======================================================================
    const SESSION_STORAGE_KEY = 'gamingHubActiveSession';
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

    function coverNode(game, className) {
        const wrapper = el('span', className);
        if (game?.imagenUrl) {
            const img = document.createElement('img');
            img.src = game.imagenUrl;
            img.alt = '';
            img.loading = 'lazy';
            img.addEventListener('error', () => img.replaceWith(icon('bi-controller')), { once: true });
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
        renderMilestones();
        renderUniverses();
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

        if (playing.length > 1) {
            const others = el('div', 'gaming-now__others');
            others.appendChild(el('small', null, 'TAMBIÉN EN CURSO'));
            playing.slice(1, 6).forEach((game) => {
                const chip = el('button', 'gaming-now__other');
                chip.type = 'button';
                chip.dataset.gameId = game.idJuego;
                chip.append(el('span', null, game.titulo), el('small', null, `${game.progreso}%`));
                others.appendChild(chip);
            });
            container.appendChild(others);
        }
    }

    function renderProfile() {
        const list = document.getElementById('gaming-profile-list');
        if (!list) return;
        const stats = state.data.estadisticas || {};
        const total = state.data.resumen?.juegosTotales ?? 0;
        const rows = [
            ['Plataforma favorita', stats.plataformaFavorita],
            ['Género favorito', stats.generoFavorito],
            ['Horas totales', formatHours(stats.horasTotalesJugadas)],
            ['Promedio por juego', formatHours(stats.promedioHorasPorJuego)],
            ['Juego más largo', stats.juegoMasLargo && stats.juegoMasLargo !== 'Sin datos' ? `${stats.juegoMasLargo} (${formatHours(stats.juegoMasLargoHoras)})` : 'Sin datos'],
            ['Completados', `${stats.juegosCompletados ?? 0} de ${total}`]
        ];
        list.replaceChildren(...rows.map(([label, value]) => {
            const row = el('div');
            row.append(el('dt', null, label), el('dd', null, value || 'Sin datos'));
            return row;
        }));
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

    function renderLibrary() {
        const grid = document.getElementById('gaming-library-grid');
        const counter = document.getElementById('gaming-library-count');
        if (!grid) return;

        const games = getFilteredGames();
        const total = (state.data.biblioteca || []).length;
        if (counter) counter.textContent = games.length === total ? `${total} ${total === 1 ? 'juego' : 'juegos'}` : `${games.length} de ${total}`;

        if (!games.length) {
            const col = el('div', 'col-12');
            const empty = el('div', 'gaming-timeline__empty');
            empty.append(
                icon(total ? 'bi-search' : 'bi-controller'),
                el('p', null, total ? 'No se encontraron juegos con los filtros actuales.' : 'Tu biblioteca está vacía. Registra tu primer juego para empezar tu historia.')
            );
            col.appendChild(empty);
            grid.replaceChildren(col);
            return;
        }

        grid.replaceChildren(...games.map((game) => {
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

    function renderHall() {
        const list = document.getElementById('gaming-hall-list');
        if (!list) return;
        const items = state.data.hallOfFame || [];
        const medals = ['🥇', '🥈', '🥉', '🏅', '🏅'];

        const rows = [];
        for (let index = 0; index < 5; index++) {
            const item = items[index];
            const row = el(item ? 'button' : 'div', 'gaming-hall__entry');
            if (item) {
                row.type = 'button';
                row.dataset.gameId = item.juego.idJuego;
            }
            const medal = el('span', 'gaming-hall__medal', item?.medalla || medals[index]);
            medal.setAttribute('aria-hidden', 'true');
            row.append(
                medal,
                el('span', 'gaming-hall__rank', `0${index + 1}`),
                el('span', 'gaming-hall__game', item ? item.juego.titulo : index === 0 ? 'Tu juego favorito' : `${index + 1}º lugar`),
                el('span', 'gaming-hall__placeholder', item ? formatScore(item.juego.calificacionPersonal) : 'Califica un juego')
            );
            rows.push(row);
        }
        list.replaceChildren(...rows);
    }

    function renderMilestones() {
        const list = document.getElementById('gaming-milestones-list');
        if (!list) return;
        const stats = state.data.estadisticas || {};
        const total = state.data.resumen?.juegosTotales ?? 0;
        const items = [
            ['bi-flag', 'Primer juego completado', stats.primerCompletado || 'En camino — completa tu primer juego'],
            ['bi-clock-history', 'Mayor maratón', stats.juegoMasLargo && stats.juegoMasLargo !== 'Sin datos' ? `${stats.juegoMasLargo} (${formatHours(stats.juegoMasLargoHoras)})` : 'Acumula horas en tu biblioteca'],
            ['bi-controller', 'Plataforma principal', stats.plataformaFavorita || 'Sin datos'],
            ['bi-compass', 'Género predilecto', stats.generoFavorito || 'Sin datos'],
            ['bi-trophy', 'Tiempo total de juego', `${formatHours(stats.horasTotalesJugadas)} en ${total} ${total === 1 ? 'juego' : 'juegos'}`]
        ];
        list.replaceChildren(...items.map(([glyph, title, detail]) => {
            const row = el('div');
            const copy = el('span');
            copy.append(el('strong', null, title), el('small', null, detail));
            row.append(icon(glyph), copy);
            return row;
        }));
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
            art.appendChild(img);
        }
        return art;
    }

    function renderFuture() {
        const shelf = document.getElementById('gaming-future-grid');
        const counter = document.getElementById('gaming-future-count');
        const wishes = state.data.proximasAventuras || [];
        if (counter) counter.textContent = wishes.length ? `${wishes.length} EN LA LISTA` : 'EN EL HORIZONTE';
        if (!shelf) return;

        if (!wishes.length) {
            const empty = el('div', 'gaming-upcoming__empty');
            const badge = el('span');
            badge.appendChild(icon('bi-stars'));
            empty.append(
                badge,
                el('h3', null, 'Tu lista de deseos está vacía.'),
                el('p', null, 'Los juegos que marques como deseados (ubicación «Próximas aventuras») aparecerán aquí, listos para cuando llegue su momento.')
            );
            shelf.replaceChildren(empty);
            return;
        }

        shelf.replaceChildren(...wishes.map((game, index) => {
            const card = el('article', 'gaming-poster');
            card.tabIndex = 0;
            card.setAttribute('role', 'button');
            card.dataset.gameId = game.idJuego;
            card.setAttribute('aria-label', `Ver ficha de ${game.titulo}`);

            const cover = el('div', 'gaming-poster__cover');
            cover.appendChild(posterArt(game));
            cover.appendChild(el('span', 'gaming-poster__index', String(index + 1).padStart(2, '0')));
            cover.appendChild(el('span', 'gaming-poster__platform', game.plataforma || 'Por definir'));

            const body = el('div', 'gaming-poster__body');
            body.append(
                el('span', 'gaming-poster__genre', game.genero || 'Aventura'),
                el('h3', 'gaming-poster__title', game.titulo)
            );
            if (isAdmin) {
                const acquire = el('button', 'gaming-poster__action');
                acquire.type = 'button';
                acquire.dataset.action = 'acquire-wish';
                acquire.dataset.wishId = game.idJuego;
                acquire.append(icon('bi-bag-check'), document.createTextNode('Ya lo tengo'));
                body.appendChild(acquire);
            } else {
                body.appendChild(el('span', 'gaming-poster__hint', 'En la lista de deseos'));
            }

            card.append(cover, body);
            return card;
        }));
    }

    const normalizeText = (value) => (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');

    function universeGames(card, source = state.data.biblioteca) {
        const keywords = (card.dataset.keywords || '').split('|').map(normalizeText).filter(Boolean);
        return (source || []).filter((game) => keywords.some((keyword) => normalizeText(game.titulo).includes(keyword)));
    }

    function renderUniverses() {
        $$('[data-universe]', root).forEach((card) => {
            const games = universeGames(card);
            const stats = card.querySelector('[data-universe-stats]');
            const art = card.querySelector('.gaming-universe-card__art');
            const cover = games.find((game) => game.imagenUrl);
            card.classList.toggle('has-games', games.length > 0);
            card.classList.toggle('has-cover', Boolean(cover));
            if (art) art.style.backgroundImage = cover ? `url("${encodeURI(cover.imagenUrl)}")` : '';

            if (!stats) return;
            const wishes = universeGames(card, state.data.proximasAventuras);
            const wishPill = wishes.length
                ? el('span', 'gaming-universe-card__pill gaming-universe-card__pill--wish', `${wishes.length} en deseos`)
                : null;
            if (!games.length) {
                stats.replaceChildren(...[el('span', 'gaming-universe-card__pill gaming-universe-card__pill--muted', 'Por explorar'), wishPill].filter(Boolean));
                return;
            }
            const hours = games.reduce((total, game) => total + number(game.horasJugadas), 0);
            const completed = games.filter((game) => statusKey(game) === 'COMPLETADO').length;
            stats.replaceChildren(
                el('span', 'gaming-universe-card__pill', `${games.length} ${games.length === 1 ? 'juego' : 'juegos'}`),
                el('span', 'gaming-universe-card__pill', formatHours(hours)),
                el('span', 'gaming-universe-card__pill', `${completed} ${completed === 1 ? 'completado' : 'completados'}`),
                ...(wishPill ? [wishPill] : [])
            );
        });
    }

    function openUniverse(card) {
        const games = universeGames(card);
        const wishes = universeGames(card, state.data.proximasAventuras);
        if (!games.length && wishes.length) {
            openGame(wishes[0].idJuego);
            return;
        }
        if (!games.length) {
            showToast(`Aún no tienes juegos de ${card.dataset.universe} en tu biblioteca.`, 'info');
            return;
        }
        if (games.length === 1) {
            openGame(games[0].idJuego);
            return;
        }
        const keyword = (card.dataset.keywords || '').split('|')[0];
        const search = document.getElementById('gaming-search-input');
        const filter = document.getElementById('gaming-status-filter');
        state.search = keyword;
        state.statusFilter = 'TODOS';
        if (search) search.value = keyword;
        if (filter) filter.value = 'TODOS';
        renderLibrary();
        document.getElementById('gaming-library')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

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
        edit: ['bi-pencil-square', 'EDICIÓN / AJUSTA LOS DETALLES'],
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
            ? 'Los cambios se aplicarán a esta partida de tu historia.'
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

    // ---------- Formulario ----------
    function fillDatalist(id, values) {
        const list = document.getElementById(id);
        if (!list) return;
        const unique = [...new Set(values.filter(Boolean).map((value) => value.trim()))].sort((a, b) => a.localeCompare(b, 'es'));
        list.replaceChildren(...unique.map((value) => {
            const option = document.createElement('option');
            option.value = value;
            return option;
        }));
    }

    function updateCoverPreview() {
        const url = gameForm.elements.imagenUrl.value.trim();
        const preview = document.getElementById('gaming-form-cover-preview');
        const placeholder = document.getElementById('gaming-form-cover-placeholder');
        const valid = /^https?:\/\//i.test(url) || (url.startsWith('/') && !url.startsWith('//'));
        preview.hidden = !valid;
        placeholder.hidden = valid;
        if (valid) {
            preview.src = url;
            preview.onerror = () => { preview.hidden = true; placeholder.hidden = false; };
        } else {
            preview.removeAttribute('src');
        }
    }

    function updateFormSections() {
        const desired = gameForm.elements.estadoColeccion.value === 'DESEADO';
        $$('[data-collection-only]', gameForm).forEach((section) => {
            section.hidden = desired;
            $$('input, select', section).forEach((input) => { input.disabled = desired; });
        });

        const hint = document.getElementById('gaming-form-status-hint');
        const status = gameForm.elements.estado.value;
        hint.hidden = desired || !STATUS_NOTES[status];
        hint.textContent = STATUS_NOTES[status] || '';
    }

    function fillForm(game) {
        gameForm.reset();
        const elements = gameForm.elements;
        const today = todayIso();
        elements.fechaInicio.max = today;
        elements.fechaFin.max = today;

        fillDatalist('gaming-platform-options', allGames().map((g) => g.plataforma));
        fillDatalist('gaming-genre-options', allGames().map((g) => g.genero));

        elements.titulo.value = game.titulo || '';
        elements.plataforma.value = game.plataforma || '';
        elements.genero.value = game.genero || '';
        elements.idCategoria.value = String(game.idCategoria || '');
        elements.estadoColeccion.value = game.estadoColeccion || 'COLECCION';
        elements.estado.value = statusKey(game);
        elements.progreso.value = game.progreso ?? '';
        elements.horasJugadas.value = game.horasJugadas ?? '';
        elements.calificacionPersonal.value = game.calificacionPersonal ?? '';
        elements.fechaInicio.value = game.fechaInicio || '';
        elements.fechaFin.value = game.fechaFin || '';
        elements.imagenUrl.value = game.imagenUrl || '';
        document.getElementById('gaming-form-intro-product').textContent = game.titulo || '';

        updateCoverPreview();
        updateFormSections();
    }

    function readForm() {
        const elements = gameForm.elements;
        const optionalNumber = (input) => (input.disabled || input.value === '' ? null : Number(input.value));
        const optionalDate = (input) => (input.disabled || !input.value ? null : input.value);
        return {
            idCategoria: Number(elements.idCategoria.value),
            titulo: elements.titulo.value.trim(),
            plataforma: elements.plataforma.value.trim(),
            genero: elements.genero.value.trim() || null,
            estadoColeccion: elements.estadoColeccion.value,
            estado: elements.estado.disabled ? 'PENDIENTE' : elements.estado.value,
            progreso: optionalNumber(elements.progreso),
            horasJugadas: optionalNumber(elements.horasJugadas),
            calificacionPersonal: optionalNumber(elements.calificacionPersonal),
            fechaInicio: optionalDate(elements.fechaInicio),
            fechaFin: optionalDate(elements.fechaFin),
            imagenUrl: elements.imagenUrl.value.trim() || null
        };
    }

    function validateForm(payload) {
        if (!gameForm.checkValidity()) {
            gameForm.reportValidity();
            return 'Revisa los campos marcados.';
        }
        if (payload.imagenUrl && !(/^https?:\/\//i.test(payload.imagenUrl) || (payload.imagenUrl.startsWith('/') && !payload.imagenUrl.startsWith('//')))) {
            return 'La portada debe ser una URL que empiece con http:// o https://.';
        }
        if (payload.fechaInicio && payload.fechaFin && payload.fechaFin < payload.fechaInicio) {
            return 'La fecha de fin no puede ser anterior a la fecha de inicio.';
        }
        return null;
    }

    function openForm(game) {
        if (!gameForm || !game) return;
        state.selectedId = game.idJuego;
        fillForm(game);
        setMode('edit');
        if (!gameModalElement.classList.contains('show')) {
            afterClosingModals(() => gameModal.show());
        }
        setTimeout(() => gameForm.elements.titulo.focus(), 250);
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
            const result = await api(`/juegos/${state.selectedId}`, { method: 'PUT', body: payload });
            const game = applyMutation(result);
            if (game) {
                state.selectedId = game.idJuego;
                fillDetails(game);
            }
            setMode('details');
            showSuccess({ message: result.message, stack: true });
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

    function confirmDelete() {
        const game = selectedGame();
        if (!game) return;
        openConfirm({
            variant: 'danger',
            icon: 'bi-trash3',
            eyebrow: 'ACCIÓN PERMANENTE',
            title: '¿Eliminar este juego?',
            text: 'El registro se quitará definitivamente de tu Gaming Hub, junto con sus horas, avance y calificación.',
            productLabel: 'VAS A ELIMINAR',
            note: 'Esta acción no se puede deshacer.',
            cancelLabel: 'Conservar juego',
            acceptLabel: 'Eliminar definitivamente',
            acceptIcon: 'bi-trash3',
            run: () => api(`/juegos/${game.idJuego}`, { method: 'DELETE' }),
            closeAfter: true,
            success: (result) => ({ eyebrow: 'JUEGO ELIMINADO', title: 'Registro eliminado', message: result.message, glyph: 'bi-trash3' })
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

        const universe = event.target.closest('[data-universe]');
        if (universe && root.contains(universe)) {
            openUniverse(universe);
            return;
        }

        const gameTrigger = event.target.closest('[data-game-id]');
        if (gameTrigger && root.contains(gameTrigger)) {
            openGame(gameTrigger.dataset.gameId);
        }
    });

    root.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if (event.target.closest('button')) return;
        const universe = event.target.closest('[role="button"][data-universe]');
        if (universe) {
            event.preventDefault();
            openUniverse(universe);
            return;
        }
        const card = event.target.closest('[role="button"][data-game-id]');
        if (!card) return;
        event.preventDefault();
        openGame(card.dataset.gameId);
    });

    document.getElementById('gaming-search-input')?.addEventListener('input', (event) => {
        state.search = event.target.value;
        renderLibrary();
    });

    document.getElementById('gaming-status-filter')?.addEventListener('change', (event) => {
        state.statusFilter = event.target.value;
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
            case 'delete':
                confirmDelete();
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
        gameForm.elements.estadoColeccion.addEventListener('change', updateFormSections);
        gameForm.elements.estado.addEventListener('change', () => {
            if (gameForm.elements.estado.value === 'COMPLETADO') gameForm.elements.progreso.value = '100';
            updateFormSections();
        });
        gameForm.elements.imagenUrl.addEventListener('input', updateCoverPreview);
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
