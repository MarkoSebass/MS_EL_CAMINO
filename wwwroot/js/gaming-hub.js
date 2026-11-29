(() => {
    'use strict';

    const state = {
        data: null,
        selectedGame: null,
        search: '',
        statusFilter: 'TODOS'
    };

    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    };

    const formatHours = (hours) => `${Number(hours || 0).toFixed(1).replace(/\.0$/, '')} h`;
    const formatScore = (score) => (score !== null && score !== undefined ? `${score}/10` : 'Sin calificar');
    const formatDate = (dateStr) => dateStr || '—';

    async function fetchDashboard() {
        const res = await fetch('/api/gaming-hub', { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('No se pudo cargar Gaming Hub.');
        state.data = await res.json();
        renderAll();
    }

    async function registerGame(payload) {
        const res = await fetch('/api/gaming-hub/registrar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('No se pudo registrar el juego.');
        state.data = await res.json();
        closeModal();
        renderAll();
    }

    async function saveGameEdit(payload) {
        const res = await fetch(`/api/gaming-hub/editar/${payload.idJuego}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('No se pudo actualizar el juego.');
        state.data = await res.json();
        closeModal();
        renderAll();
    }

    async function quickLogGame(idJuego, horasSumar, progresoSumar) {
        const res = await fetch(`/api/gaming-hub/quick-log/${idJuego}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ horasSumar, progresoSumar })
        });
        if (!res.ok) throw new Error('No se pudo registrar el avance.');
        state.data = await res.json();
        renderAll();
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

    async function deleteGame(idJuego) {
        const res = await fetch(`/api/gaming-hub/eliminar/${idJuego}`, {
            method: 'DELETE',
            headers: { Accept: 'application/json' }
        });
        if (!res.ok) throw new Error('No se pudo eliminar el juego.');
        state.data = await res.json();
        closeModal();
        renderAll();
    }

    function renderAll() {
        const root = document.getElementById('gaming-hub-root');
        if (!root || !state.data) return;

        root.replaceChildren();

        root.appendChild(buildHero());
        root.appendChild(buildToolbar());
        root.appendChild(buildResumen(state.data.resumen));
        root.appendChild(buildCurrentlyPlaying(state.data.actualmenteJugando));
        root.appendChild(buildHallOfFame(state.data.hallOfFame));
        root.appendChild(buildStats(state.data.estadisticas));
        root.appendChild(buildLibrary(state.data.biblioteca));
        root.appendChild(buildCompleted(state.data.completados));
        root.appendChild(buildTimeline(state.data.timeline));
        root.appendChild(buildWishlist(state.data.proximasAventuras));
    }

    function buildHero() {
        const section = el('section', 'gh-hero');
        section.appendChild(el('h1', 'gh-title', '🎮 GAMING HUB'));
        section.appendChild(el('p', 'gh-subtitle', 'Mi recorrido a través de los videojuegos.'));
        section.appendChild(
            el(
                'p',
                'gh-description',
                'Una representación visual de mi historia gamer, mis experiencias, mis aventuras y mi evolución como jugador.'
            )
        );
        return section;
    }

    function buildToolbar() {
        const bar = el('section', 'gh-toolbar');

        const searchInput = el('input', 'gh-search-input');
        searchInput.type = 'search';
        searchInput.placeholder = 'Buscar juego por título...';
        searchInput.value = state.search;
        searchInput.addEventListener('input', (e) => {
            state.search = e.target.value;
            renderAll();
        });
        bar.appendChild(searchInput);

        const filterSelect = el('select', 'gh-filter-select');
        ['TODOS', 'JUGANDO', 'COMPLETADO', 'PENDIENTE', 'ABANDONADO'].forEach((opt) => {
            const option = el('option', null, opt);
            option.value = opt;
            if (state.statusFilter === opt) option.selected = true;
            filterSelect.appendChild(option);
        });
        filterSelect.addEventListener('change', (e) => {
            state.statusFilter = e.target.value;
            renderAll();
        });
        bar.appendChild(filterSelect);

        const rouletteBtn = el('button', 'gh-btn gh-btn-roulette', '🎲 ¿Qué juego hoy?');
        rouletteBtn.type = 'button';
        rouletteBtn.addEventListener('click', spinRoulette);
        bar.appendChild(rouletteBtn);

        if (state.data?.esAdmin) {
            const addBtn = el('button', 'gh-btn gh-btn-add', '➕ Registrar Juego');
            addBtn.type = 'button';
            addBtn.addEventListener('click', openRegisterModal);
            bar.appendChild(addBtn);
        }

        return bar;
    }

    function buildResumen(resumen) {
        const section = el('section', 'gh-summary-grid');
        const cards = [
            { label: '🎮 Juegos Totales', value: resumen.juegosTotales },
            { label: '✅ Completados', value: resumen.completados },
            { label: '🕹 Actualmente Jugando', value: resumen.actualmenteJugando },
            { label: '📚 Pendientes', value: resumen.pendientes }
        ];
        cards.forEach((c) => {
            const card = el('article', 'gh-kpi-card');
            card.appendChild(el('span', 'gh-kpi-label', c.label));
            card.appendChild(el('strong', 'gh-kpi-value', c.value));
            section.appendChild(card);
        });
        return section;
    }

    function buildGameCard(game, options = {}) {
        const card = el('article', 'gh-game-card');
        card.tabIndex = 0;
        card.addEventListener('click', () => openDetailModal(game));
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openDetailModal(game);
            }
        });

        if (game.imagenUrl) {
            const img = el('img', 'gh-game-cover');
            img.src = game.imagenUrl;
            img.alt = game.titulo;
            img.loading = 'lazy';
            card.appendChild(img);
        } else {
            card.appendChild(el('div', 'gh-game-cover-placeholder', '🎮'));
        }

        const body = el('div', 'gh-game-body');
        body.appendChild(el('h3', 'gh-game-title', game.titulo));
        body.appendChild(el('p', 'gh-game-meta', `${game.plataforma}${game.genero ? ` • ${game.genero}` : ''}`));

        if (!options.minimal) {
            body.appendChild(el('span', `gh-badge gh-badge-${game.estadoKey.toLowerCase()}`, game.estado));

            const progressWrap = el('div', 'gh-progress-wrap');
            const progressBar = el('div', 'gh-progress-bar');
            progressBar.style.width = `${game.progreso}%`;
            progressWrap.appendChild(progressBar);
            body.appendChild(progressWrap);

            const footer = el('div', 'gh-game-footer');
            footer.appendChild(el('span', null, `${game.progreso}%`));
            footer.appendChild(el('span', null, formatHours(game.horasJugadas)));
            body.appendChild(footer);
        }

        if (options.showStartDate) {
            body.appendChild(el('small', 'gh-date', `Inicio: ${formatDate(game.fechaInicio)}`));
        }

        if (options.showQuickLog && state.data?.esAdmin) {
            const quickBar = el('div', 'gh-quick-log');
            const plusHour = el('button', 'gh-btn-mini', '+1h');
            plusHour.type = 'button';
            plusHour.addEventListener('click', (e) => {
                e.stopPropagation();
                quickLogGame(game.idJuego, 1, 0);
            });

            const plusProg = el('button', 'gh-btn-mini', '+10%');
            plusProg.type = 'button';
            plusProg.addEventListener('click', (e) => {
                e.stopPropagation();
                quickLogGame(game.idJuego, 0, 10);
            });

            quickBar.appendChild(plusHour);
            quickBar.appendChild(plusProg);
            body.appendChild(quickBar);
        }

        card.appendChild(body);
        return card;
    }

    function buildSection(title, items, renderEmptyText) {
        const section = el('section', 'gh-section');
        section.appendChild(el('h2', 'gh-section-title', title));
        if (!items || items.length === 0) {
            section.appendChild(el('p', 'gh-empty', renderEmptyText));
        }
        return section;
    }

    function buildCurrentlyPlaying(games) {
        const section = buildSection('🕹 Actualmente Jugando', games, 'No hay juegos activos en este momento.');
        if (games.length > 0) {
            const grid = el('div', 'gh-card-grid');
            games.forEach((g) => grid.appendChild(buildGameCard(g, { showStartDate: true, showQuickLog: true })));
            section.appendChild(grid);
        }
        return section;
    }

    function buildHallOfFame(items) {
        const section = buildSection('🏆 Hall of Fame', items, 'Califica tus juegos para construir tu Hall of Fame.');
        if (items.length > 0) {
            const list = el('div', 'gh-hof-list');
            items.forEach((item) => {
                const row = el('article', 'gh-hof-item');
                row.addEventListener('click', () => openDetailModal(item.juego));
                row.appendChild(el('span', 'gh-hof-medal', `${item.medalla} Top ${item.posicion}`));
                row.appendChild(el('strong', 'gh-hof-title', item.juego.titulo));
                row.appendChild(el('span', 'gh-hof-score', formatScore(item.juego.calificacionPersonal)));
                list.appendChild(row);
            });
            section.appendChild(list);
        }
        return section;
    }

    function buildStats(stats) {
        const section = el('section', 'gh-section');
        section.appendChild(el('h2', 'gh-section-title', '📊 Estadísticas Gamer'));
        const grid = el('div', 'gh-stats-grid');
        const entries = [
            ['Género Favorito', stats.generoFavorito],
            ['Plataforma Favorita', stats.plataformaFavorita],
            ['Juego Más Largo', `${stats.juegoMasLargo} (${formatHours(stats.juegoMasLargoHoras)})`],
            ['Horas Totales Jugadas', formatHours(stats.horasTotalesJugadas)],
            ['Promedio por Juego', formatHours(stats.promedioHorasPorJuego)],
            ['Juegos Completados', stats.juegosCompletados],
            ['Juegos Pendientes', stats.juegosPendientes]
        ];
        entries.forEach(([label, val]) => {
            const card = el('article', 'gh-stat-card');
            card.appendChild(el('span', 'gh-stat-label', label));
            card.appendChild(el('strong', 'gh-stat-value', val));
            grid.appendChild(card);
        });
        section.appendChild(grid);
        return section;
    }

    function buildLibrary(games) {
        const filtered = (games || []).filter((g) => {
            const matchesSearch = !state.search || g.titulo.toLowerCase().includes(state.search.toLowerCase());
            const matchesStatus = state.statusFilter === 'TODOS' || g.estadoKey === state.statusFilter;
            return matchesSearch && matchesStatus;
        });
        const section = buildSection('🎮 Mi Biblioteca', filtered, 'No hay juegos que coincidan con el filtro.');
        if (filtered.length > 0) {
            const grid = el('div', 'gh-card-grid');
            filtered.forEach((g) => grid.appendChild(buildGameCard(g)));
            section.appendChild(grid);
        }
        return section;
    }

    function buildCompleted(games) {
        const section = buildSection('✅ Juegos Completados', games, 'Aún no hay juegos completados.');
        if (games.length > 0) {
            const list = el('div', 'gh-completed-list');
            games.forEach((g) => {
                const row = el('article', 'gh-completed-item');
                row.addEventListener('click', () => openDetailModal(g));
                row.appendChild(el('strong', null, g.titulo));
                row.appendChild(el('span', null, formatHours(g.horasJugadas)));
                row.appendChild(el('span', null, formatScore(g.calificacionPersonal)));
                row.appendChild(el('span', null, `${formatDate(g.fechaInicio)} → ${formatDate(g.fechaFin)}`));
                list.appendChild(row);
            });
            section.appendChild(list);
        }
        return section;
    }

    function buildTimeline(years) {
        const section = buildSection('⏳ Timeline Gamer', years, 'Agrega fechas de inicio o fin para ver tu línea temporal.');
        if (years.length > 0) {
            const timeline = el('div', 'gh-timeline');
            years.forEach((y) => {
                const yearBlock = el('div', 'gh-timeline-year');
                yearBlock.appendChild(el('h3', 'gh-year-badge', y.anio));
                y.juegos.forEach((g) => {
                    const item = el('article', 'gh-timeline-item');
                    item.addEventListener('click', () => openDetailModal(g));
                    item.appendChild(el('strong', null, g.titulo));
                    item.appendChild(el('span', null, formatHours(g.horasJugadas)));
                    item.appendChild(el('span', null, formatScore(g.calificacionPersonal)));
                    yearBlock.appendChild(item);
                });
                timeline.appendChild(yearBlock);
            });
            section.appendChild(timeline);
        }
        return section;
    }

    function buildWishlist(games) {
        const section = buildSection('🚀 Próximas Aventuras', games, 'No tienes juegos en tu lista de deseos.');
        if (games.length > 0) {
            const grid = el('div', 'gh-card-grid');
            games.forEach((g) => grid.appendChild(buildGameCard(g, { minimal: true })));
            section.appendChild(grid);
        }
        return section;
    }

    function openDetailModal(game) {
        state.selectedGame = game;
        closeModal();

        const overlay = el('div', 'gh-modal-overlay');
        overlay.id = 'gh-modal-overlay';
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });

        const modal = el('div', 'gh-modal');
        const closeBtn = el('button', 'gh-modal-close', '✕');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', closeModal);
        modal.appendChild(closeBtn);

        if (game.imagenUrl) {
            const img = el('img', 'gh-modal-cover');
            img.src = game.imagenUrl;
            img.alt = game.titulo;
            modal.appendChild(img);
        }

        modal.appendChild(el('h2', 'gh-modal-title', game.titulo));
        modal.appendChild(el('p', 'gh-modal-sub', `${game.plataforma}${game.genero ? ` • ${game.genero}` : ''}`));

        const details = el('div', 'gh-modal-details');
        const rows = [
            ['Estado', game.estado],
            ['Progreso', `${game.progreso}%`],
            ['Horas Jugadas', formatHours(game.horasJugadas)],
            ['Calificación Personal', formatScore(game.calificacionPersonal)],
            ['Fecha Inicio', formatDate(game.fechaInicio)],
            ['Fecha Fin', formatDate(game.fechaFin)]
        ];
        rows.forEach(([k, v]) => {
            const row = el('div', 'gh-detail-row');
            row.appendChild(el('span', 'gh-detail-key', k));
            row.appendChild(el('strong', 'gh-detail-val', v));
            details.appendChild(row);
        });
        modal.appendChild(details);

        if (state.data?.esAdmin) {
            const actions = el('div', 'gh-modal-actions');
            const editBtn = el('button', 'gh-btn gh-btn-edit', 'EDITAR');
            editBtn.type = 'button';
            editBtn.addEventListener('click', () => openEditForm(modal, game));

            const deleteBtn = el('button', 'gh-btn gh-btn-delete', 'ELIMINAR');
            deleteBtn.type = 'button';
            deleteBtn.addEventListener('click', () => {
                if (window.confirm(`¿Eliminar "${game.titulo}" de tu historia gamer?`)) {
                    deleteGame(game.idJuego);
                }
            });

            actions.appendChild(editBtn);
            actions.appendChild(deleteBtn);
            modal.appendChild(actions);
        }

        overlay.appendChild(modal);
        document.body.appendChild(overlay);
    }

    function openEditForm(modal, game) {
        const existingForm = modal.querySelector('.gh-edit-form');
        if (existingForm) return;

        const form = el('form', 'gh-edit-form');

        const makeField = (labelText, inputEl) => {
            const wrap = el('label', 'gh-field');
            wrap.appendChild(el('span', null, labelText));
            wrap.appendChild(inputEl);
            return wrap;
        };

        const estadoSelect = el('select');
        ['PENDIENTE', 'JUGANDO', 'COMPLETADO', 'ABANDONADO'].forEach((opt) => {
            const option = el('option', null, opt);
            option.value = opt;
            if (game.estadoKey === opt) option.selected = true;
            estadoSelect.appendChild(option);
        });

        const progresoInput = el('input');
        progresoInput.type = 'number';
        progresoInput.min = '0';
        progresoInput.max = '100';
        progresoInput.value = game.progreso ?? 0;

        const horasInput = el('input');
        horasInput.type = 'number';
        horasInput.step = '0.5';
        horasInput.min = '0';
        horasInput.value = game.horasJugadas ?? 0;

        const califInput = el('input');
        califInput.type = 'number';
        califInput.step = '0.1';
        califInput.min = '0';
        califInput.max = '10';
        califInput.value = game.calificacionPersonal ?? '';

        const inicioInput = el('input');
        inicioInput.type = 'date';
        inicioInput.value = game.fechaInicio ?? '';

        const finInput = el('input');
        finInput.type = 'date';
        finInput.value = game.fechaFin ?? '';

        const imgInput = el('input');
        imgInput.type = 'url';
        imgInput.value = game.imagenUrl ?? '';

        form.appendChild(makeField('Estado', estadoSelect));
        form.appendChild(makeField('Progreso (%)', progresoInput));
        form.appendChild(makeField('Horas Jugadas', horasInput));
        form.appendChild(makeField('Calificación Personal (0-10)', califInput));
        form.appendChild(makeField('Fecha Inicio', inicioInput));
        form.appendChild(makeField('Fecha Fin', finInput));
        form.appendChild(makeField('Imagen URL', imgInput));

        const saveBtn = el('button', 'gh-btn gh-btn-save', 'GUARDAR');
        saveBtn.type = 'submit';
        form.appendChild(saveBtn);

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            saveGameEdit({
                idJuego: game.idJuego,
                estado: estadoSelect.value,
                progreso: progresoInput.value ? Number(progresoInput.value) : 0,
                horasJugadas: horasInput.value ? Number(horasInput.value) : 0,
                calificacionPersonal: califInput.value ? Number(califInput.value) : null,
                fechaInicio: inicioInput.value || null,
                fechaFin: finInput.value || null,
                imagenUrl: imgInput.value || null
            });
        });

        modal.appendChild(form);
    }

    function openRegisterModal() {
        closeModal();
        const overlay = el('div', 'gh-modal-overlay');
        overlay.id = 'gh-modal-overlay';
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });

        const modal = el('div', 'gh-modal');
        const closeBtn = el('button', 'gh-modal-close', '✕');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', closeModal);
        modal.appendChild(closeBtn);
        modal.appendChild(el('h2', 'gh-modal-title', '➕ Registrar Nuevo Juego'));

        const form = el('form', 'gh-edit-form');
        const makeField = (labelText, inputEl) => {
            const wrap = el('label', 'gh-field');
            wrap.appendChild(el('span', null, labelText));
            wrap.appendChild(inputEl);
            return wrap;
        };

        const tituloInput = el('input');
        tituloInput.required = true;
        const platInput = el('input');
        platInput.required = true;
        platInput.placeholder = 'PC, PS5, Switch...';
        const genInput = el('input');
        genInput.placeholder = 'RPG, Acción, Indie...';

        const colSelect = el('select');
        ['COLECCION', 'DESEADO'].forEach((opt) => {
            const o = el('option', null, opt);
            o.value = opt;
            colSelect.appendChild(o);
        });

        const estSelect = el('select');
        ['PENDIENTE', 'JUGANDO', 'COMPLETADO', 'ABANDONADO'].forEach((opt) => {
            const o = el('option', null, opt);
            o.value = opt;
            estSelect.appendChild(o);
        });

        const imgInput = el('input');
        imgInput.type = 'url';

        form.appendChild(makeField('Título *', tituloInput));
        form.appendChild(makeField('Plataforma *', platInput));
        form.appendChild(makeField('Género', genInput));
        form.appendChild(makeField('Colección', colSelect));
        form.appendChild(makeField('Estado', estSelect));
        form.appendChild(makeField('Imagen URL', imgInput));

        const saveBtn = el('button', 'gh-btn gh-btn-save', 'REGISTRAR');
        saveBtn.type = 'submit';
        form.appendChild(saveBtn);

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            registerGame({
                titulo: tituloInput.value,
                plataforma: platInput.value,
                genero: genInput.value || null,
                estadoColeccion: colSelect.value,
                estado: estSelect.value,
                imagenUrl: imgInput.value || null
            });
        });

        modal.appendChild(form);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
    }

    function closeModal() {
        const overlay = document.getElementById('gh-modal-overlay');
        if (overlay) overlay.remove();
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (document.getElementById('gaming-hub-root')) {
            fetchDashboard().catch((err) => console.error(err));
        }
    });
})();
