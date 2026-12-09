(() => {
    'use strict';

    const SESSION_STORAGE_KEY = 'gamingHubActiveSession';

    const state = {
        data: null,
        search: '',
        statusFilter: 'TODOS',
        selectedGame: null,
        session: null,
        sessionIntervalId: null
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

    const formatTimer = (totalSeconds) => {
        const s = Math.max(0, Math.floor(totalSeconds));
        const hrs = String(Math.floor(s / 3600)).padStart(2, '0');
        const mins = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
        const secs = String(s % 60).padStart(2, '0');
        return `${hrs}:${mins}:${secs}`;
    };

    function showToast(message, type = 'info') {
        const container = document.getElementById('gaming-toast-container');
        if (!container) return;

        const toast = el('div', `gaming-toast gaming-toast--${type}`);
        const iconClass = type === 'success' ? 'bi-check-circle-fill' : type === 'error' ? 'bi-exclamation-triangle-fill' : 'bi-controller';
        toast.appendChild(el('i', `bi ${iconClass}`));
        toast.appendChild(el('span', null, message));
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('is-leaving');
            setTimeout(() => toast.remove(), 260);
        }, 3200);
    }

    async function fetchDashboard() {
        const res = await fetch('/api/gaming-hub', { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('No se pudo cargar Gaming Hub.');
        state.data = await res.json();
        renderSummary();
        renderLibrary();
        restoreSessionIfAny();
    }

    function renderSummary() {
        const resumen = state.data?.resumen;
        if (!resumen) return;

        const map = [
            ['.gaming-summary-card--total strong', resumen.juegosTotales],
            ['.gaming-summary-card--completed strong', resumen.completados],
            ['.gaming-summary-card--playing strong', resumen.actualmenteJugando],
            ['.gaming-summary-card--pending strong', resumen.pendientes]
        ];
        map.forEach(([selector, value]) => {
            const node = document.querySelector(selector);
            if (node && value !== undefined && value !== null) {
                node.textContent = String(value);
            }
        });
    }

    async function quickLogGame(idJuego, horasSumar, progresoSumar) {
        const res = await fetch(`/api/gaming-hub/quick-log/${idJuego}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ horasSumar, progresoSumar })
        });
        if (!res.ok) {
            showToast('No se pudo registrar el avance.', 'error');
            return false;
        }
        state.data = await res.json();
        renderSummary();
        renderLibrary();
        showToast('Avance registrado en tu historia.', 'success');

        if (state.selectedGame && state.selectedGame.idJuego === idJuego) {
            const updated = (state.data.biblioteca || []).find((g) => g.idJuego === idJuego);
            if (updated) openDetailModal(updated);
        }
        return true;
    }

    async function updateGameStatus(game, newStatus) {
        const res = await fetch(`/api/gaming-hub/editar/${game.idJuego}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
                idJuego: game.idJuego,
                estado: newStatus,
                progreso: newStatus === 'COMPLETADO' ? 100 : game.progreso,
                horasJugadas: game.horasJugadas,
                calificacionPersonal: game.calificacionPersonal,
                fechaInicio: game.fechaInicio,
                fechaFin: game.fechaFin,
                imagenUrl: game.imagenUrl
            })
        });
        if (!res.ok) {
            showToast('No se pudo cambiar el estado.', 'error');
            return;
        }
        state.data = await res.json();
        renderSummary();
        renderLibrary();
        showToast(`Estado actualizado a ${newStatus}.`, 'success');
        const updated = (state.data.biblioteca || []).find((g) => g.idJuego === game.idJuego);
        if (updated) openDetailModal(updated);
    }

    async function deleteGame(game) {
        const res = await fetch(`/api/gaming-hub/eliminar/${game.idJuego}`, {
            method: 'DELETE',
            headers: { Accept: 'application/json' }
        });
        if (!res.ok) {
            showToast('No se pudo eliminar el juego.', 'error');
            return;
        }
        state.data = await res.json();
        closeModal();
        renderSummary();
        renderLibrary();
        showToast(`"${game.titulo}" eliminado de tu biblioteca.`, 'success');
    }

    // --- ANIMATED RULETA GAMER ---
    async function spinRoulette() {
        const pending = (state.data?.biblioteca || []).filter(
            (g) => (g.estadoKey || g.estado || '').toUpperCase() === 'PENDIENTE'
        );

        if (pending.length === 0) {
            showToast('No tienes juegos pendientes en tu colección para la ruleta.', 'error');
            return;
        }

        closeModal();

        const overlay = el('div', 'gaming-modal-overlay');
        overlay.id = 'gaming-detail-modal';
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });

        const modal = el('div', 'gaming-modal gaming-roulette-modal card');
        const closeBtn = el('button', 'gaming-modal__close', '×');
        closeBtn.type = 'button';
        closeBtn.setAttribute('aria-label', 'Cerrar');
        closeBtn.addEventListener('click', closeModal);
        modal.appendChild(closeBtn);

        const header = el('div', 'gaming-roulette-modal__header');
        header.appendChild(el('span', 'gaming-eyebrow', 'RULETA GAMER'));
        header.appendChild(el('h3', null, 'Eligiendo tu próxima aventura...'));
        modal.appendChild(header);

        const slotBox = el('div', 'gaming-roulette-slot');
        const slotPlatform = el('span', 'gaming-game-platform', 'PREPARANDO');
        const slotTitle = el('div', 'gaming-roulette-slot__title', '...');
        const slotGenre = el('p', 'gaming-modal__genre', '');
        slotBox.appendChild(slotPlatform);
        slotBox.appendChild(slotTitle);
        slotBox.appendChild(slotGenre);
        modal.appendChild(slotBox);

        const actions = el('div', 'gaming-roulette-modal__actions');
        actions.hidden = true;
        modal.appendChild(actions);

        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        // Animate through pending games
        const totalSteps = 16;
        let step = 0;
        const chosen = pending[Math.floor(Math.random() * pending.length)];

        const runStep = () => {
            if (!document.getElementById('gaming-detail-modal')) return;

            const candidate = step === totalSteps - 1
                ? chosen
                : pending[Math.floor(Math.random() * pending.length)];

            slotPlatform.textContent = candidate.plataforma || 'Sin plataforma';
            slotTitle.textContent = candidate.titulo;
            slotGenre.textContent = candidate.genero || 'Aventura';

            step++;
            if (step < totalSteps) {
                const delay = 55 + Math.pow(step, 1.65) * 6;
                setTimeout(runStep, delay);
            } else {
                slotBox.classList.add('is-winner');
                header.querySelector('h3').textContent = '¡Tu próxima partida está lista!';
                actions.hidden = false;
                actions.replaceChildren();

                const playBtn = el('button', 'gaming-session-start-btn', '¡Jugar ahora!');
                playBtn.type = 'button';
                playBtn.addEventListener('click', () => {
                    closeModal();
                    startSession(chosen);
                });

                const detailBtn = el('button', 'gaming-quick-btn', 'Ver detalles');
                detailBtn.type = 'button';
                detailBtn.addEventListener('click', () => openDetailModal(chosen));

                const respinBtn = el('button', 'gaming-quick-btn', 'Girar de nuevo');
                respinBtn.type = 'button';
                respinBtn.addEventListener('click', spinRoulette);

                actions.appendChild(playBtn);
                actions.appendChild(detailBtn);
                actions.appendChild(respinBtn);
            }
        };

        runStep();
    }

    // --- LIVE GAMING SESSION HUD ---
    function getElapsedSeconds() {
        if (!state.session) return 0;
        if (state.session.paused) return state.session.accumulatedSeconds;
        return state.session.accumulatedSeconds + Math.floor((Date.now() - state.session.startedAt) / 1000);
    }

    function saveSessionToStorage() {
        if (!state.session) {
            localStorage.removeItem(SESSION_STORAGE_KEY);
            return;
        }
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(state.session));
    }

    function restoreSessionIfAny() {
        try {
            const raw = localStorage.getItem(SESSION_STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (parsed && parsed.idJuego && parsed.titulo) {
                state.session = parsed;
                renderSessionHud();
                startSessionTicker();
            }
        } catch {
            localStorage.removeItem(SESSION_STORAGE_KEY);
        }
    }

    function startSession(game) {
        if (!game) return;
        state.session = {
            idJuego: game.idJuego,
            titulo: game.titulo,
            plataforma: game.plataforma,
            imagenUrl: game.imagenUrl,
            progresoActual: game.progreso || 0,
            startedAt: Date.now(),
            accumulatedSeconds: 0,
            paused: false
        };
        saveSessionToStorage();
        renderSessionHud();
        startSessionTicker();
        showToast(`Sesión iniciada: ${game.titulo}`, 'info');
    }

    function togglePauseSession() {
        if (!state.session) return;
        if (state.session.paused) {
            state.session.startedAt = Date.now();
            state.session.paused = false;
        } else {
            state.session.accumulatedSeconds = getElapsedSeconds();
            state.session.paused = true;
        }
        saveSessionToStorage();
        renderSessionHud();
    }

    function discardSession() {
        if (state.sessionIntervalId) {
            clearInterval(state.sessionIntervalId);
            state.sessionIntervalId = null;
        }
        state.session = null;
        saveSessionToStorage();
        const hud = document.getElementById('gaming-session-hud');
        if (hud) {
            hud.hidden = true;
            hud.replaceChildren();
        }
    }

    function startSessionTicker() {
        if (state.sessionIntervalId) clearInterval(state.sessionIntervalId);
        state.sessionIntervalId = setInterval(() => {
            const timerEl = document.getElementById('gaming-session-timer');
            if (timerEl && state.session) {
                timerEl.textContent = formatTimer(getElapsedSeconds());
            }
        }, 1000);
    }

    function openFinishSessionModal() {
        if (!state.session) return;
        const elapsedSec = getElapsedSeconds();
        const computedHours = Math.max(0.1, Math.round((elapsedSec / 3600) * 10) / 10);

        closeModal();
        const overlay = el('div', 'gaming-modal-overlay');
        overlay.id = 'gaming-detail-modal';
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });

        const modal = el('div', 'gaming-modal gaming-finish-modal card');
        const closeBtn = el('button', 'gaming-modal__close', '×');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', closeModal);
        modal.appendChild(closeBtn);

        modal.appendChild(el('span', 'gaming-eyebrow', 'RESUMEN DE SESIÓN'));
        modal.appendChild(el('h3', null, state.session.titulo));
        modal.appendChild(el('p', 'gaming-modal__genre', `Tiempo jugado: ${formatTimer(elapsedSec)} (${computedHours} h)`));

        const progWrap = el('div', 'gaming-finish-modal__field');
        const progLabel = el('label', null, '¿Cuánto avanzaste en esta sesión? (+0% a +50%)');
        progLabel.htmlFor = 'session-progress-range';
        const progValue = el('strong', 'gaming-finish-modal__val', '+5%');
        const progInput = document.createElement('input');
        progInput.type = 'range';
        progInput.id = 'session-progress-range';
        progInput.min = '0';
        progInput.max = '50';
        progInput.step = '5';
        progInput.value = '5';
        progInput.addEventListener('input', () => {
            progValue.textContent = `+${progInput.value}%`;
        });
        progWrap.appendChild(progLabel);
        progWrap.appendChild(progInput);
        progWrap.appendChild(progValue);
        modal.appendChild(progWrap);

        const actions = el('div', 'gaming-modal__actions');
        const saveBtn = el('button', 'gaming-session-start-btn', 'Guardar sesión');
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', async () => {
            saveBtn.disabled = true;
            const res = await fetch(`/api/gaming-hub/sesion/${state.session.idJuego}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    horasJugadas: computedHours,
                    progresoSumar: Number(progInput.value),
                    marcarCompletado: false
                })
            });
            if (res.ok) {
                state.data = await res.json();
                renderSummary();
                renderLibrary();
                showToast('Sesión guardada en tu historia.', 'success');
                discardSession();
                closeModal();
            } else {
                showToast('No se pudo guardar la sesión.', 'error');
                saveBtn.disabled = false;
            }
        });

        const cancelBtn = el('button', 'gaming-quick-btn', 'Seguir jugando');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', closeModal);

        actions.appendChild(saveBtn);
        actions.appendChild(cancelBtn);
        modal.appendChild(actions);

        overlay.appendChild(modal);
        document.body.appendChild(overlay);
    }

    function renderSessionHud() {
        const hud = document.getElementById('gaming-session-hud');
        if (!hud || !state.session) return;

        hud.hidden = false;
        hud.replaceChildren();

        const pulse = el('span', `gaming-session-hud__pulse ${state.session.paused ? 'is-paused' : ''}`);
        const info = el('div', 'gaming-session-hud__info');
        info.appendChild(el('small', null, state.session.paused ? 'SESIÓN EN PAUSA' : 'SESIÓN EN VIVO'));
        info.appendChild(el('strong', null, state.session.titulo));

        const timer = el('span', 'gaming-session-hud__timer', formatTimer(getElapsedSeconds()));
        timer.id = 'gaming-session-timer';

        const controls = el('div', 'gaming-session-hud__controls');
        const pauseBtn = el('button', 'gaming-session-hud__btn', state.session.paused ? 'Reanudar' : 'Pausar');
        pauseBtn.type = 'button';
        pauseBtn.addEventListener('click', togglePauseSession);

        const finishBtn = el('button', 'gaming-session-hud__btn gaming-session-hud__btn--finish', 'Finalizar');
        finishBtn.type = 'button';
        finishBtn.addEventListener('click', openFinishSessionModal);

        const discardBtn = el('button', 'gaming-session-hud__btn gaming-session-hud__btn--discard', '×');
        discardBtn.type = 'button';
        discardBtn.title = 'Descartar sesión';
        discardBtn.addEventListener('click', discardSession);

        controls.appendChild(pauseBtn);
        controls.appendChild(finishBtn);
        controls.appendChild(discardBtn);

        hud.appendChild(pulse);
        hud.appendChild(info);
        hud.appendChild(timer);
        hud.appendChild(controls);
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
        if (existing) {
            if (window.bootstrap?.Modal) {
                const inst = window.bootstrap.Modal.getInstance(existing);
                if (inst) inst.dispose();
            }
            existing.remove();
        }
        document.querySelectorAll('.modal-backdrop').forEach((b) => b.remove());
        document.body.classList.remove('modal-open');
        document.body.style.removeProperty('overflow');
        document.body.style.removeProperty('padding-right');
    }

    async function hideAndRemoveModal(modalEl) {
        if (!modalEl) return;
        if (window.bootstrap?.Modal) {
            const instance = window.bootstrap.Modal.getInstance(modalEl);
            if (instance) {
                await new Promise((resolve) => {
                    modalEl.addEventListener('hidden.bs.modal', resolve, { once: true });
                    instance.hide();
                });
                return;
            }
        }
        modalEl.remove();
    }

    function openConfirmStatusModal(game, newStatus) {
        const existingConfirm = document.getElementById('gaming-confirm-modal');
        if (existingConfirm) existingConfirm.remove();

        const modalEl = el('div', 'modal fade catalog-detail-modal');
        modalEl.id = 'gaming-confirm-modal';
        modalEl.tabIndex = -1;
        modalEl.setAttribute('aria-hidden', 'true');

        const dialog = el('div', 'modal-dialog modal-dialog-centered');
        const content = el('div', 'modal-content');

        const header = el('div', 'modal-header');
        const headerLeft = el('div');
        const kicker = el('span', 'catalog-detail-modal__kicker');
        kicker.innerHTML = '<i class="bi bi-exclamation-circle" aria-hidden="true"></i> CONFIRMAR CAMBIO';
        headerLeft.appendChild(kicker);
        headerLeft.appendChild(el('h2', 'modal-title', 'Cambiar estado del juego'));
        const closeBtn = el('button', 'btn-close btn-close-white');
        closeBtn.type = 'button';
        closeBtn.setAttribute('data-bs-dismiss', 'modal');
        closeBtn.setAttribute('aria-label', 'Cerrar');
        header.appendChild(headerLeft);
        header.appendChild(closeBtn);

        const body = el('div', 'modal-body');
        const box = el('div', 'gaming-confirm-box');
        const icon = el('div', 'gaming-confirm-box__icon');
        icon.innerHTML = '<i class="bi bi-arrow-repeat" aria-hidden="true"></i>';
        const text = el('div', 'gaming-confirm-box__text');
        text.innerHTML = `¿Confirmas cambiar el estado de <strong>${game.titulo}</strong> a <strong>${newStatus}</strong>?`;
        box.appendChild(icon);
        box.appendChild(text);
        body.appendChild(box);

        const footer = el('div', 'modal-footer catalog-detail-modal__footer');
        const cancelBtn = el('button', 'btn gaming-quick-btn', 'Cancelar');
        cancelBtn.type = 'button';
        cancelBtn.setAttribute('data-bs-dismiss', 'modal');

        const confirmBtn = el('button', 'btn catalog-detail-modal__close-action', 'Confirmar');
        confirmBtn.type = 'button';
        confirmBtn.addEventListener('click', async () => {
            confirmBtn.disabled = true;
            await hideAndRemoveModal(modalEl);
            await updateGameStatus(game, newStatus);
        });

        footer.appendChild(cancelBtn);
        footer.appendChild(confirmBtn);

        content.appendChild(header);
        content.appendChild(body);
        content.appendChild(footer);
        dialog.appendChild(content);
        modalEl.appendChild(dialog);
        document.body.appendChild(modalEl);

        if (window.bootstrap?.Modal) {
            const bsModal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
            modalEl.addEventListener('hidden.bs.modal', () => modalEl.remove(), { once: true });
            bsModal.show();
        } else {
            modalEl.remove();
            if (window.confirm(`¿Confirmas cambiar el estado de "${game.titulo}" a ${newStatus}?`)) {
                updateGameStatus(game, newStatus);
            }
        }
    }

    function openConfirmDeleteModal(game) {
        const existingConfirm = document.getElementById('gaming-confirm-modal');
        if (existingConfirm) existingConfirm.remove();

        const modalEl = el('div', 'modal fade catalog-detail-modal');
        modalEl.id = 'gaming-confirm-modal';
        modalEl.tabIndex = -1;
        modalEl.setAttribute('aria-hidden', 'true');

        const dialog = el('div', 'modal-dialog modal-dialog-centered');
        const content = el('div', 'modal-content');

        const header = el('div', 'modal-header');
        const headerLeft = el('div');
        const kicker = el('span', 'catalog-detail-modal__kicker');
        kicker.innerHTML = '<i class="bi bi-trash3" aria-hidden="true"></i> ELIMINAR JUEGO';
        headerLeft.appendChild(kicker);
        headerLeft.appendChild(el('h2', 'modal-title', '¿Eliminar de tu biblioteca?'));
        const closeBtn = el('button', 'btn-close btn-close-white');
        closeBtn.type = 'button';
        closeBtn.setAttribute('data-bs-dismiss', 'modal');
        closeBtn.setAttribute('aria-label', 'Cerrar');
        header.appendChild(headerLeft);
        header.appendChild(closeBtn);

        const body = el('div', 'modal-body');
        const box = el('div', 'gaming-confirm-box gaming-confirm-box--danger');
        const icon = el('div', 'gaming-confirm-box__icon');
        icon.innerHTML = '<i class="bi bi-exclamation-triangle" aria-hidden="true"></i>';
        const text = el('div', 'gaming-confirm-box__text');
        text.innerHTML = `Se eliminará <strong>${game.titulo}</strong> de tu historial. Esta acción no se puede deshacer.`;
        box.appendChild(icon);
        box.appendChild(text);
        body.appendChild(box);

        const footer = el('div', 'modal-footer catalog-detail-modal__footer');
        const cancelBtn = el('button', 'btn gaming-quick-btn', 'Cancelar');
        cancelBtn.type = 'button';
        cancelBtn.setAttribute('data-bs-dismiss', 'modal');

        const confirmBtn = el('button', 'btn gaming-danger-btn', 'Eliminar');
        confirmBtn.type = 'button';
        confirmBtn.addEventListener('click', async () => {
            confirmBtn.disabled = true;
            await hideAndRemoveModal(modalEl);
            await deleteGame(game);
        });

        footer.appendChild(cancelBtn);
        footer.appendChild(confirmBtn);

        content.appendChild(header);
        content.appendChild(body);
        content.appendChild(footer);
        dialog.appendChild(content);
        modalEl.appendChild(dialog);
        document.body.appendChild(modalEl);

        if (window.bootstrap?.Modal) {
            const bsModal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
            modalEl.addEventListener('hidden.bs.modal', () => modalEl.remove(), { once: true });
            bsModal.show();
        } else {
            modalEl.remove();
            if (window.confirm(`¿Eliminar "${game.titulo}" de tu biblioteca?`)) {
                deleteGame(game);
            }
        }
    }

    function openEditModal(game) {
        const existingEdit = document.getElementById('gaming-edit-modal');
        if (existingEdit) existingEdit.remove();

        const modalEl = el('div', 'modal fade catalog-detail-modal');
        modalEl.id = 'gaming-edit-modal';
        modalEl.tabIndex = -1;
        modalEl.setAttribute('aria-hidden', 'true');

        const dialog = el('div', 'modal-dialog modal-dialog-centered modal-lg');
        const content = el('div', 'modal-content');

        const header = el('div', 'modal-header');
        const headerLeft = el('div');
        const kicker = el('span', 'catalog-detail-modal__kicker');
        kicker.innerHTML = '<i class="bi bi-pencil-square" aria-hidden="true"></i> EDITAR JUEGO';
        headerLeft.appendChild(kicker);
        headerLeft.appendChild(el('h2', 'modal-title', game.titulo));
        const closeBtn = el('button', 'btn-close btn-close-white');
        closeBtn.type = 'button';
        closeBtn.setAttribute('data-bs-dismiss', 'modal');
        closeBtn.setAttribute('aria-label', 'Cerrar');
        header.appendChild(headerLeft);
        header.appendChild(closeBtn);

        const body = el('div', 'modal-body');
        const form = el('form', 'gaming-edit-grid');
        form.id = 'gaming-edit-form';

        const toDateInput = (val) => (val ? String(val).slice(0, 10) : '');

        const addField = (labelText, id, inputEl, fullWidth = false) => {
            const wrap = el('div', fullWidth ? 'gaming-edit-field gaming-edit-field--full' : 'gaming-edit-field');
            const lbl = el('label', null, labelText);
            lbl.htmlFor = id;
            inputEl.id = id;
            wrap.appendChild(lbl);
            wrap.appendChild(inputEl);
            form.appendChild(wrap);
            return inputEl;
        };

        const estadoSelect = el('select');
        ['PENDIENTE', 'JUGANDO', 'COMPLETADO'].forEach((st) => {
            const opt = el('option', null, st.charAt(0) + st.slice(1).toLowerCase());
            opt.value = st;
            if ((game.estadoKey || game.estado || 'PENDIENTE').toUpperCase() === st) opt.selected = true;
            estadoSelect.appendChild(opt);
        });
        addField('Estado', 'gaming-edit-estado', estadoSelect);

        const progresoInput = el('input');
        progresoInput.type = 'number';
        progresoInput.min = '0';
        progresoInput.max = '100';
        progresoInput.value = game.progreso ?? '';
        progresoInput.placeholder = '0 - 100';
        addField('Progreso (%)', 'gaming-edit-progreso', progresoInput);

        const horasInput = el('input');
        horasInput.type = 'number';
        horasInput.min = '0';
        horasInput.step = '0.5';
        horasInput.value = game.horasJugadas ?? '';
        horasInput.placeholder = '0.0';
        addField('Horas jugadas', 'gaming-edit-horas', horasInput);

        const califInput = el('input');
        califInput.type = 'number';
        califInput.min = '0';
        califInput.max = '10';
        califInput.step = '0.5';
        califInput.value = game.calificacionPersonal ?? '';
        califInput.placeholder = '0 - 10';
        addField('Calificación (0-10)', 'gaming-edit-calificacion', califInput);

        const inicioInput = el('input');
        inicioInput.type = 'date';
        inicioInput.value = toDateInput(game.fechaInicio);
        addField('Fecha inicio', 'gaming-edit-inicio', inicioInput);

        const finInput = el('input');
        finInput.type = 'date';
        finInput.value = toDateInput(game.fechaFin);
        addField('Fecha fin', 'gaming-edit-fin', finInput);

        const imagenInput = el('input');
        imagenInput.type = 'url';
        imagenInput.value = game.imagenUrl || '';
        imagenInput.placeholder = 'https://...';
        addField('URL de imagen', 'gaming-edit-imagen', imagenInput, true);

        body.appendChild(form);

        const footer = el('div', 'modal-footer catalog-detail-modal__footer');
        const cancelBtn = el('button', 'btn gaming-quick-btn', 'Cancelar');
        cancelBtn.type = 'button';
        cancelBtn.setAttribute('data-bs-dismiss', 'modal');

        const saveBtn = el('button', 'btn catalog-detail-modal__close-action', 'Guardar cambios');
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', async () => {
            saveBtn.disabled = true;
            const payload = {
                idJuego: game.idJuego,
                estado: estadoSelect.value,
                progreso: progresoInput.value !== '' ? Number(progresoInput.value) : null,
                horasJugadas: horasInput.value !== '' ? Number(horasInput.value) : null,
                calificacionPersonal: califInput.value !== '' ? Number(califInput.value) : null,
                fechaInicio: inicioInput.value || null,
                fechaFin: finInput.value || null,
                imagenUrl: imagenInput.value.trim() || null
            };
            const res = await fetch(`/api/gaming-hub/editar/${game.idJuego}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) {
                saveBtn.disabled = false;
                showToast('No se pudieron guardar los cambios.', 'error');
                return;
            }
            state.data = await res.json();
            renderSummary();
            renderLibrary();
            await hideAndRemoveModal(modalEl);
            showToast('Juego actualizado correctamente.', 'success');
            const updated = (state.data.biblioteca || []).find((g) => g.idJuego === game.idJuego);
            if (updated) openDetailModal(updated);
        });

        footer.appendChild(cancelBtn);
        footer.appendChild(saveBtn);

        content.appendChild(header);
        content.appendChild(body);
        content.appendChild(footer);
        dialog.appendChild(content);
        modalEl.appendChild(dialog);
        document.body.appendChild(modalEl);

        if (window.bootstrap?.Modal) {
            const bsModal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
            modalEl.addEventListener('hidden.bs.modal', () => modalEl.remove(), { once: true });
            bsModal.show();
        }
    }

    function openDetailModal(game) {
        closeModal();
        state.selectedGame = game;

        const modalEl = el('div', 'modal fade catalog-detail-modal');
        modalEl.id = 'gaming-detail-modal';
        modalEl.tabIndex = -1;
        modalEl.setAttribute('aria-hidden', 'true');

        const dialog = el('div', 'modal-dialog modal-dialog-centered modal-lg');
        const content = el('div', 'modal-content');

        const header = el('div', 'modal-header');
        const headerLeft = el('div');
        const kicker = el('span', 'catalog-detail-modal__kicker');
        kicker.innerHTML = '<i class="bi bi-controller" aria-hidden="true"></i> FICHA DEL JUEGO';
        headerLeft.appendChild(kicker);
        headerLeft.appendChild(el('h2', 'modal-title', game.titulo));
        const closeBtn = el('button', 'btn-close btn-close-white');
        closeBtn.type = 'button';
        closeBtn.setAttribute('data-bs-dismiss', 'modal');
        closeBtn.setAttribute('aria-label', 'Cerrar');
        header.appendChild(headerLeft);
        header.appendChild(closeBtn);

        const body = el('div', 'modal-body');
        const layout = el('div', 'catalog-detail-modal__layout');

        const visual = el('div', 'catalog-detail-modal__visual');
        if (game.imagenUrl) {
            const img = document.createElement('img');
            img.src = game.imagenUrl;
            img.alt = `Portada de ${game.titulo}`;
            visual.appendChild(img);
        } else {
            const placeholder = el('div', 'catalog-detail-modal__placeholder');
            placeholder.innerHTML = '<i class="bi bi-controller"></i>';
            visual.appendChild(placeholder);
        }
        layout.appendChild(visual);

        const info = el('div', 'catalog-detail-modal__information');
        info.appendChild(el('span', 'catalog-detail-modal__type', `${game.plataforma || 'Sin plataforma'} · ${game.genero || 'Aventura'}`));

        const details = el('dl', 'catalog-detail-modal__list');
        const addDetail = (label, value) => {
            const row = el('div', 'catalog-detail-modal__field');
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

        const statusSwitcher = el('div', 'gaming-modal__status-switcher');
        const statusLabel = el('label', null, 'Cambiar estado:');
        statusLabel.htmlFor = 'gaming-modal-status-select';
        const statusSelect = el('select', 'gaming-filter-select');
        statusSelect.id = 'gaming-modal-status-select';
        ['PENDIENTE', 'JUGANDO', 'COMPLETADO'].forEach((st) => {
            const opt = el('option', null, st.charAt(0) + st.slice(1).toLowerCase());
            opt.value = st;
            if ((game.estadoKey || game.estado || '').toUpperCase() === st) opt.selected = true;
            statusSelect.appendChild(opt);
        });
        const saveStatusBtn = el('button', 'gaming-quick-btn', 'Aplicar');
        saveStatusBtn.type = 'button';
        saveStatusBtn.addEventListener('click', () => openConfirmStatusModal(game, statusSelect.value));
        statusSwitcher.appendChild(statusLabel);
        statusSwitcher.appendChild(statusSelect);
        statusSwitcher.appendChild(saveStatusBtn);
        info.appendChild(statusSwitcher);

        const actions = el('div', 'gaming-modal__actions');
        const statusUpper = (game.estado || '').toUpperCase();

        if (statusUpper === 'JUGANDO' || statusUpper === 'PENDIENTE') {
            const sessionBtn = el('button', 'gaming-session-start-btn', 'Iniciar sesión en vivo');
            sessionBtn.type = 'button';
            sessionBtn.addEventListener('click', () => {
                closeModal();
                startSession(game);
            });
            actions.appendChild(sessionBtn);
        }

        if (statusUpper === 'JUGANDO') {
            const btnHour = el('button', 'gaming-quick-btn', '+1 h jugadas');
            btnHour.type = 'button';
            btnHour.addEventListener('click', () => quickLogGame(game.idJuego, 1, 0));

            const btnProg = el('button', 'gaming-quick-btn', '+10% avance');
            btnProg.type = 'button';
            btnProg.addEventListener('click', () => quickLogGame(game.idJuego, 0, 10));

            actions.appendChild(btnHour);
            actions.appendChild(btnProg);
        }

        if (actions.children.length > 0) {
            info.appendChild(actions);
        }

        layout.appendChild(info);
        body.appendChild(layout);

        const footer = el('div', 'modal-footer catalog-detail-modal__footer');
        const footerActions = el('div', 'gaming-modal__footer-actions');

        const editBtn = el('button', 'btn gaming-quick-btn');
        editBtn.type = 'button';
        editBtn.innerHTML = '<i class="bi bi-pencil-square me-1" aria-hidden="true"></i>Editar';
        editBtn.addEventListener('click', () => openEditModal(game));
        footerActions.appendChild(editBtn);

        const deleteBtn = el('button', 'btn gaming-danger-btn');
        deleteBtn.type = 'button';
        deleteBtn.innerHTML = '<i class="bi bi-trash3 me-1" aria-hidden="true"></i>Eliminar';
        deleteBtn.addEventListener('click', () => openConfirmDeleteModal(game));
        footerActions.appendChild(deleteBtn);

        footer.appendChild(footerActions);

        const doneBtn = el('button', 'btn catalog-detail-modal__close-action');
        doneBtn.type = 'button';
        doneBtn.setAttribute('data-bs-dismiss', 'modal');
        doneBtn.innerHTML = '<i class="bi bi-check2 me-2" aria-hidden="true"></i>Listo';
        footer.appendChild(doneBtn);

        content.appendChild(header);
        content.appendChild(body);
        content.appendChild(footer);
        dialog.appendChild(content);
        modalEl.appendChild(dialog);
        document.body.appendChild(modalEl);

        if (window.bootstrap?.Modal) {
            const bsModal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
            modalEl.addEventListener('hidden.bs.modal', () => closeModal(), { once: true });
            bsModal.show();
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const searchInput = document.getElementById('gaming-search-input');
        const statusFilter = document.getElementById('gaming-status-filter');
        const rouletteBtn = document.getElementById('gaming-roulette-btn');
        const nowRouletteBtn = document.getElementById('gaming-now-roulette-btn');
        const nowSessionBtn = document.getElementById('gaming-now-session-btn');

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

        if (nowRouletteBtn) {
            nowRouletteBtn.addEventListener('click', (e) => {
                e.preventDefault();
                spinRoulette();
            });
        }

        if (nowSessionBtn) {
            nowSessionBtn.addEventListener('click', () => {
                const gameId = Number(nowSessionBtn.dataset.gameId);
                const game = (state.data?.biblioteca || []).find((g) => g.idJuego === gameId) || state.data?.juegoActual;
                if (game) startSession(game);
            });
        }

        fetchDashboard().catch((err) => {
            console.error(err);
            showToast('No se pudo cargar tu biblioteca.', 'error');
        });
    });
})();
