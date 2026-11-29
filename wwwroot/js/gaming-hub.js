(() => {
    'use strict';

    const state = {
        data: null,
        search: '',
        statusFilter: 'TODOS',
        selectedGame: null
    };

    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    };

    const formatHours = (hours) => `${Number(hours || 0).toFixed(1).replace(/\.0$/, '')} h`;
    const formatScore = (score) => (score !== null && score !== undefined ? `${score}/10` : 'Sin calificar');
    const formatDate = (dateStr) => dateStr || 'Por definir';

    async function fetchDashboard() {
        const res = await fetch('/api/gaming-hub', { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('No se pudo cargar Gaming Hub.');
        state.data = await res.json();
        renderLibrary();
    }

    async function quickLogGame(idJuego, horasSumar, progresoSumar) {
        const res = await fetch(`/api/gaming-hub/quick-log/${idJuego}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ horasSumar, progresoSumar })
        });
        if (!res.ok) {
            window.alert('No se pudo registrar el avance.');
            return;
        }
        state.data = await res.json();
        renderLibrary();

        if (state.selectedGame && state.selectedGame.idJuego === idJuego) {
            const updated = (state.data.biblioteca || []).find((g) => g.idJuego === idJuego);
            if (updated) openDetailModal(updated);
        }
    }

    async function spinRoulette() {
        const res = await fetch('/api/gaming-hub/ruleta', { headers: { Accept: 'application/json' } });
        if (!res.ok) {
            window.alert('No tienes juegos pendientes en tu colección para la ruleta.');
            return;
        }
        const game = await res.json();
        openDetailModal(game);
    }

    function getFilteredGames() {
        const games = state.data?.biblioteca || [];
        const query = state.search.trim().toLowerCase();

        return games.filter((g) => {
            const matchesStatus = state.statusFilter === 'TODOS' || (g.estado || '').toUpperCase() === state.statusFilter;
            const matchesSearch = !query || (g.titulo || '').toLowerCase().includes(query);
            return matchesStatus && matchesSearch;
        });
    }

    function renderLibrary() {
        const grid = document.getElementById('gaming-library-grid');
        if (!grid) return;

        grid.replaceChildren();
        const games = getFilteredGames();

        if (games.length === 0) {
            const col = el('div', 'col-12');
            const empty = el('div', 'gaming-timeline__empty');
            empty.appendChild(el('i', 'bi bi-search'));
            empty.appendChild(el('p', null, 'No se encontraron juegos con los filtros actuales.'));
            col.appendChild(empty);
            grid.appendChild(col);
            return;
        }

        games.forEach((game) => {
            const col = el('div', 'col');
            const card = el('article', 'gaming-panel card gaming-library-card');
            card.tabIndex = 0;
            card.setAttribute('role', 'button');
            card.addEventListener('click', () => openDetailModal(game));
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openDetailModal(game);
                }
            });

            const header = el('div', 'gaming-library-card__top');
            const thumb = el('div', 'gaming-library-card__thumb');
            if (game.imagenUrl) {
                const img = document.createElement('img');
                img.src = game.imagenUrl;
                img.alt = `Portada de ${game.titulo}`;
                img.loading = 'lazy';
                thumb.appendChild(img);
            } else {
                thumb.appendChild(el('i', 'bi bi-controller'));
            }
            header.appendChild(thumb);

            const meta = el('div', 'gaming-library-card__meta');
            meta.appendChild(el('span', 'gaming-game-platform', game.plataforma || 'Sin plataforma'));
            meta.appendChild(el('h3', 'gaming-library-card__title', game.titulo));
            meta.appendChild(el('p', 'gaming-library-card__genre', game.genero || 'Aventura'));
            header.appendChild(meta);
            card.appendChild(header);

            const footer = el('div', 'gaming-library-card__footer');
            const badge = el('span', `gaming-status-badge gaming-status-badge--${(game.estado || 'pendiente').toLowerCase()}`, game.estado || 'PENDIENTE');
            footer.appendChild(badge);

            const stats = el('div', 'gaming-library-card__stats');
            stats.appendChild(el('span', null, formatHours(game.horasJugadas)));
            if (game.progreso !== null && game.progreso !== undefined) {
                stats.appendChild(el('span', null, `${game.progreso}%`));
            }
            footer.appendChild(stats);
            card.appendChild(footer);

            col.appendChild(card);
            grid.appendChild(col);
        });
    }

    function closeModal() {
        state.selectedGame = null;
        const existing = document.getElementById('gaming-detail-modal');
        if (existing) existing.remove();
    }

    function openDetailModal(game) {
        closeModal();
        state.selectedGame = game;

        const overlay = el('div', 'gaming-modal-overlay');
        overlay.id = 'gaming-detail-modal';
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });

        const modal = el('div', 'gaming-modal card');
        const closeBtn = el('button', 'gaming-modal__close', '×');
        closeBtn.type = 'button';
        closeBtn.setAttribute('aria-label', 'Cerrar');
        closeBtn.addEventListener('click', closeModal);
        modal.appendChild(closeBtn);

        const body = el('div', 'gaming-modal__body');

        const cover = el('div', 'gaming-modal__cover');
        if (game.imagenUrl) {
            const img = document.createElement('img');
            img.src = game.imagenUrl;
            img.alt = `Portada de ${game.titulo}`;
            cover.appendChild(img);
        } else {
            cover.appendChild(el('i', 'bi bi-controller'));
        }
        body.appendChild(cover);

        const info = el('div', 'gaming-modal__info');
        info.appendChild(el('span', 'gaming-game-platform', game.plataforma || 'Sin plataforma'));
        info.appendChild(el('h3', null, game.titulo));
        info.appendChild(el('p', 'gaming-modal__genre', game.genero || 'Sin género'));

        const details = el('dl', 'gaming-modal__details');
        const addDetail = (label, value) => {
            const row = el('div');
            row.appendChild(el('dt', null, label));
            row.appendChild(el('dd', null, value));
            details.appendChild(row);
        };
        addDetail('Estado', game.estado || 'PENDIENTE');
        addDetail('Progreso', game.progreso !== null && game.progreso !== undefined ? `${game.progreso}%` : 'Por registrar');
        addDetail('Horas jugadas', formatHours(game.horasJugadas));
        addDetail('Calificación', formatScore(game.calificacionPersonal));
        addDetail('Inicio', formatDate(game.fechaInicio));
        addDetail('Fin', formatDate(game.fechaFin));
        info.appendChild(details);

        if ((game.estado || '').toUpperCase() === 'JUGANDO') {
            const actions = el('div', 'gaming-modal__actions');
            const btnHour = el('button', 'gaming-quick-btn', '+1 h jugadas');
            btnHour.type = 'button';
            btnHour.addEventListener('click', () => quickLogGame(game.idJuego, 1, 0));

            const btnProg = el('button', 'gaming-quick-btn', '+10% avance');
            btnProg.type = 'button';
            btnProg.addEventListener('click', () => quickLogGame(game.idJuego, 0, 10));

            actions.appendChild(btnHour);
            actions.appendChild(btnProg);
            info.appendChild(actions);
        }

        body.appendChild(info);
        modal.appendChild(body);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
    }

    document.addEventListener('DOMContentLoaded', () => {
        const searchInput = document.getElementById('gaming-search-input');
        const statusFilter = document.getElementById('gaming-status-filter');
        const rouletteBtn = document.getElementById('gaming-roulette-btn');

        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                state.search = e.target.value;
                renderLibrary();
            });
        }

        if (statusFilter) {
            statusFilter.addEventListener('change', (e) => {
                state.statusFilter = e.target.value;
                renderLibrary();
            });
        }

        if (rouletteBtn) {
            rouletteBtn.addEventListener('click', spinRoulette);
        }

        fetchDashboard().catch((err) => {
            console.error(err);
        });
    });
})();
