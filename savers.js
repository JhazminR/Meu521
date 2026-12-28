// TWO SAVERS: registro de ahorros; no mueve dinero ni conecta cuentas bancarias.
const FUNDS = { couple: { name: 'Fondo de pareja', detail: 'Objetivos compartidos', icon: '♡' }, personal: { name: 'Fondo individual', detail: 'Ahorros separados por persona', icon: '◎' }, calm: { name: 'Fondo de tranquilidad', detail: 'Imprevistos compartidos', icon: '◇' } };
const STATUS = { pending: 'Pendiente', confirmed: 'Confirmado manualmente', rejected: 'Rechazado', reverted: 'Revertido / anulado' };
const BINGO = [5, 10, 2, 15, 20, 10, 5, 25, 2, 15, 1, 20, 5, 10, 25, 2, 15, 10, 5, 20, 10, 1, 15, 5, 30];
const WEEKLY = ['Anota un pequeño aporte si esta semana puedes', 'Elige una cantidad que te resulte cómoda', 'Revisa una meta juntos', 'Reserva un momento para revisar tu registro', 'Prueba una casilla del bingo si quieres', 'Organiza tu presupuesto semanal, sin obligación de aportar'];
const MONTHLY = ['Realicen cuatro aportes cada uno, si pueden.', 'Intenten marcar cinco casillas del bingo cada uno.', 'Acuerden y revisen una meta compartida.', 'Planifiquen compras y diferencien necesidades de deseos.', 'Revisen si pueden ajustar sus aportes sin afectar sus gastos esenciales.', 'Revisen el objetivo de la temporada y celebren lo avanzado.'];
const DAY = 86400000;
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = c => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', minimumFractionDigits: 2 }).format(Number(c || 0) / 100);
export function cents(value) { if (!/^\d+(?:\.\d{1,2})?$/.test(String(value))) throw Error('Escribe un importe con hasta dos decimales.'); const [a, b = ''] = String(value).split('.'); const n = Number(a) * 100 + Number(b.padEnd(2, '0')); if (!Number.isSafeInteger(n) || n < 1 || n > 100000000) throw Error('Importe fuera de rango.'); return n; }
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const iso = d => d.toISOString().slice(0, 10);
export function addMonths(s, n) { const d = new Date(s + 'T00:00:00Z'), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); let last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return iso(d); }
const monday = s => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return iso(d); };
const sunday = s => iso(new Date(Date.parse(monday(s)) + 6 * DAY));
const shortDate = s => s ? new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(s.slice(0, 10) + 'T00:00:00Z')) : 'Sin fecha';
const total = rows => rows.reduce((s, r) => s + (r.kind === 'withdrawal' ? -1 : 1) * Number(r.amount_cents), 0);
export function balance(rows, fund, goal = undefined, author = undefined) { return total(rows.filter(r => r.status === 'confirmed' && (!fund || r.fund === fund) && (goal === undefined || r.goal_id === goal) && (author === undefined || r.author_id === author))); }
const percent = (a, b) => b > 0 ? Math.max(0, Math.min(100, Math.round(a / b * 100))) : 0;
const bar = (a, b) => '<progress max="100" value="' + percent(a, b) + '" aria-label="Avance ' + percent(a, b) + ' por ciento"></progress>';
const opts = (items, val) => items.map(([key, name]) => '<option value="' + esc(key) + '"' + (key === val ? ' selected' : '') + '>' + esc(name) + '</option>').join('');
const demoStore = { season: null, moves: [], goals: [], bingo: [], weekly: [], monthly: [] };
let ctx = null, data = null, tab = 'dashboard', filter = 'all', busy = false, pendingLoad = null, epoch = 0, notice = '', problem = false, loadedSignature = '', dirty = false;
export const saversBusy = () => busy;
export function bindSavers(options) { resetSavers(); ctx = options; }
export function resetSavers() { epoch++; ctx = null; data = null; tab = 'dashboard'; filter = 'all'; busy = false; pendingLoad = null; notice = ''; problem = false; loadedSignature = ''; dirty = false; $('saversRoot')?.replaceChildren(); }
const check = r => { if (r.error) throw Error(r.error.message); return r.data; };
async function allRows(db, table) {
    const keys = { savers_moves521: ['created_at', 'id'], savers_goals521: ['id'], savers_bingo521: ['author_id', 'cell'], savers_weekly521: ['author_id', 'week_on'], savers_monthly521: ['author_id', 'month_no'], savers_season521: ['id'] }[table];
    let result = []; for (let start = 0; ; start += 500) { let query = db.from(table).select('*'); for (const key of keys) query = query.order(key); const part = check(await query.range(start, start + 499)); result.push(...part); if (part.length < 500) return result; }
}
async function load(c) { if (c.demo) return structuredClone(demoStore); let db = c.db; let [season, moves, goals, bingo, weekly, monthly] = await Promise.all(['season', 'moves', 'goals', 'bingo', 'weekly', 'monthly'].map(t => allRows(db, 'savers_' + t + '521'))); return { season: season[0] || null, moves: moves.sort((a, b) => b.created_at.localeCompare(a.created_at)), goals, bingo, weekly, monthly }; }
export async function renderSavers(force = true) {
    if (!ctx) return; let root = $('saversRoot'); if (!root) return; if (!force && (busy || dirty || root.querySelector('form:focus-within') || root.querySelector('details[open]'))) return;
    if (pendingLoad) { if (force) { await pendingLoad; if (ctx) return renderSavers(true); } return; }
    let c = ctx, token = epoch; if (!data) root.innerHTML = '<div class="ts-loading">Cargando TWO SAVERS…</div>';
    pendingLoad = (async () => { try { const next = await load(c); if (token !== epoch) return; let sig = JSON.stringify(next); if (!force && (busy || dirty)) return; if (force || sig !== loadedSignature) { data = next; loadedSignature = sig; draw(); } } catch (e) { if (token !== epoch) return; root.innerHTML = '<div class="ts-card"><h2>No se pudo cargar TWO SAVERS</h2><p>' + esc(e.message) + '</p><p>Comprueba que ejecutaste la migración 07-two-savers.sql y que tu cuenta está autorizada.</p><button data-ts="refresh">Reintentar</button></div>'; } })();
    try { await pendingLoad; } finally { if (token === epoch) pendingLoad = null; }
}
const author = id => id === ctx.user.id ? 'Tú' : 'Tu pareja';
const sourceText = r => r.source === 'manual' ? 'Registro manual' : r.source === 'yape' ? 'Yape · sin verificar' : 'Plin · sin verificar';
const active = () => data.season && today() >= data.season.starts_on && today() < data.season.ends_on;
const titleFund = k => FUNDS[k]?.name || k;
const isMine = r => r.author_id === ctx.user.id;
const showNotice = () => notice ? '<p class="ts-notice ' + (problem ? 'ts-error' : '') + '" role="status">' + esc(notice) + '</p>' : '<p class="ts-notice" role="status" hidden></p>';
const header = () => '<div class="ts-brand"><div><div class="ts-kicker">TEMPORADA 01 · 6 MESES</div><h1>TWO <span>SAVERS</span></h1></div><span class="ts-chip">' + (ctx.demo ? 'Demostración' : 'Registro privado') + '</span></div>';
const tabs = () => '<div class="ts-tabs" role="group" aria-label="Secciones de TWO SAVERS">' + [['dashboard', 'Resumen'], ['movements', 'Movimientos'], ['goals', 'Metas'], ['games', 'Juegos']].map(([k, t]) => '<button type="button" data-tab="' + k + '" aria-pressed="' + (tab === k) + '" class="' + (tab === k ? 'ts-selected' : '') + '">' + t + '</button>').join('') + '</div>';
function draw() { const root = $('saversRoot'); if (!ctx || !data || !root) return; root.innerHTML = header() + showNotice() + (data.season ? tabs() + '<div class="ts-content">' + ({ dashboard, movements, goals, games }[tab]()) + '</div>' : setup()) + '<p class="ts-foot">Los registros son visibles para las dos cuentas autorizadas, incluso los importes individuales. No se comparte ninguna cuenta bancaria ni se transfiere dinero desde esta página.</p>'; }
function setup() { return '<section class="ts-card ts-setup"><span class="ts-kicker">CONFIGURAR TEMPORADA</span><h2>Empiecen a su ritmo</h2><p>Definan la fecha y un objetivo total orientativo. Cada persona decide cuánto puede aportar. No afecta las fechas de MEU 521.</p><form data-form="start"><label>Fecha de inicio<input type="date" name="start" min="' + today() + '" value="' + today() + '" required></label><label>Meta de temporada (S/)<input type="number" name="target" min="0.01" max="1000000" step="0.01" value="1000" required></label><button>Iniciar temporada</button></form><small>Acuerden ambos estos datos antes de iniciar. La primera configuración se guarda para los dos.</small></section>'; }
function dashboard() {
    const s = data.season, m = data.moves, net = balance(m), confirmed = m.filter(r => r.kind === 'deposit' && r.status === 'confirmed'), own = confirmed.filter(isMine), other = confirmed.filter(r => !isMine(r)), elapsed = Math.max(0, Math.min(100, Math.floor((Date.parse(today()) - Date.parse(s.starts_on)) / (Date.parse(s.ends_on) - Date.parse(s.starts_on)) * 100))), pending = m.filter(r => r.kind === 'deposit' && r.status === 'pending');
    return '<section class="ts-overview"><div class="ts-big"><div class="ts-kicker">SALDO REGISTRADO ENTRE AMBOS</div><div class="ts-amount">' + money(net) + '</div><p>Meta orientativa: ' + money(s.target_cents) + ' · ' + percent(net, s.target_cents) + '%</p>' + bar(net, s.target_cents) + '<div class="ts-inline"><button data-tab="movements" ' + (!active() ? 'title="Consulta tu historial"' : '') + '>' + (active() ? '+ Registrar movimiento' : 'Ver movimientos') + '</button><span class="ts-muted">Datos en soles · no saldo bancario</span></div></div><div class="ts-season"><span class="ts-kicker">AVANCE DE TEMPORADA</span><strong>' + elapsed + '%</strong>' + bar(elapsed, 100) + '<p>' + shortDate(s.starts_on) + ' — ' + shortDate(s.ends_on) + '</p><small>Fin exclusivo · revisión los domingos</small></div></section>' +
        '<div class="ts-row"><div class="ts-card ts-compact"><small>Tus aportes registrados</small><strong>' + money(total(own)) + '</strong></div><div class="ts-card ts-compact"><small>Aportes de tu pareja</small><strong>' + money(total(other)) + '</strong></div><div class="ts-card ts-compact"><small>Depósitos pendientes</small><strong>' + money(total(pending)) + '</strong></div></div>' +
        '<section class="ts-card ts-week"><div><span class="ts-kicker">SEMANA ACTUAL · CIERRE ' + shortDate(sunday(today())) + '</span><p>Aportes confirmados manualmente durante esta semana</p></div><strong>' + money(total(confirmed.filter(r => r.occurred_on >= monday(today()) && r.occurred_on <= today()))) + '</strong></section>' +
        '<h2 class="ts-section-title">Tus fondos</h2><div class="ts-row">' + Object.keys(FUNDS).map(k => '<article class="ts-card ts-fund ts-' + k + '"><div class="ts-fund-icon">' + FUNDS[k].icon + '</div><h3>' + titleFund(k) + '</h3><small>' + FUNDS[k].detail + '</small><strong>' + money(balance(m, k)) + '</strong>' + (k === 'personal' ? '<small>Tú: ' + money(balance(m, k, undefined, ctx.user.id)) + ' · Tu pareja: ' + money(total(m.filter(r => r.status === 'confirmed' && r.fund === k && !isMine(r)))) + '</small>' : '') + '</article>').join('') + '</div>' +
        '<div class="ts-two"><section class="ts-card"><h2>Crecimiento por mes</h2>' + chart() + '</section><section class="ts-card"><h2>Metas en curso</h2>' + (data.goals.length ? data.goals.slice(0, 3).map(goalSummary).join('') : '<p class="ts-muted">Todavía no hay metas.</p>') + '<button class="ts-outline" data-tab="goals">Ver metas</button></section></div>' +
        '<section class="ts-card"><h2>Últimos movimientos</h2>' + movementList(m.slice(0, 4), false) + '<button class="ts-outline" data-tab="movements">Ver historial</button></section><p class="ts-rule">Ahorren solo lo que puedan después de cubrir alimentación, transporte, estudios y demás necesidades. Los retos siempre son voluntarios.</p>';
}
function chart() { let starts = Array.from({ length: 7 }, (_, i) => addMonths(data.season.starts_on, i)), vals = starts.slice(0, 6).map((start, i) => today() < start ? null : total(data.moves.filter(r => r.status === 'confirmed' && r.occurred_on < starts[i + 1]))), max = Math.max(...vals, 1); return '<div class="ts-chart" aria-label="Saldo acumulado al cierre de cada mes">' + vals.map((val, i) => '<div class="ts-chart-col"><small>' + (val === null ? '—' : money(val)) + '</small><div class="ts-bar-space"><div style="height:' + Math.max(0, Math.round(100 * val / max)) + '%"></div></div><span>Mes ' + (i + 1) + '</span></div>').join('') + '</div><small>Saldo acumulado según los movimientos registrados.</small>'; }
function goalSummary(g) { let n = balance(data.moves, g.fund, g.id); return '<div class="ts-goal-summary"><div class="ts-between"><strong>' + esc(g.title) + '</strong><small>' + percent(n, g.target_cents) + '%</small></div>' + bar(n, g.target_cents) + '<small>' + money(n) + ' / ' + money(g.target_cents) + '</small></div>'; }
function movementList(rows, actions = true) { return rows.length ? '<div class="ts-list">' + rows.map(r => { let g = data.goals.find(g => g.id === r.goal_id); return '<article class="ts-movement"><span class="ts-move-icon ' + (r.kind === 'withdrawal' ? 'ts-out' : '') + '">' + (r.kind === 'withdrawal' ? '↗' : '↘') + '</span><div class="ts-move-body"><strong>' + (r.kind === 'withdrawal' ? 'Retiro / corrección' : 'Aporte') + ' · ' + author(r.author_id) + '</strong><small>' + esc(titleFund(r.fund)) + (g ? ' · ' + esc(g.title) : '') + ' · ' + shortDate(r.occurred_on) + '</small><small>' + sourceText(r) + (r.note ? ' · ' + esc(r.note) : '') + '</small><span class="ts-status ts-status-' + esc(r.status) + '">' + esc(STATUS[r.status]) + '</span>' + (actions && r.status === 'pending' ? '<div class="ts-actions">' + (isMine(r) ? '<button class="ts-outline" data-review="cancel" data-id="' + esc(r.id) + '">Anular</button>' + (r.source !== 'manual' ? '<button class="ts-outline" data-review="reject" data-id="' + esc(r.id) + '">Marcar rechazado</button>' : '') : r.kind === 'withdrawal' ? '<button data-review="approve" data-id="' + esc(r.id) + '">Aceptar registro</button><button class="ts-outline" data-review="reject" data-id="' + esc(r.id) + '">Rechazar</button>' : '') + '</div>' : '') + '</div><strong class="ts-move-amount">' + (r.kind === 'withdrawal' ? '−' : '+') + money(r.amount_cents) + '</strong></article>'; }).join('') + '</div>' : '<p class="ts-muted ts-empty">Aún no hay movimientos en esta vista.</p>'; }
function goalOptions(fund) { return opts([['', 'Sin meta asignada'], ...data.goals.filter(g => g.fund === fund && (fund !== 'personal' || isMine(g))).map(g => [g.id, g.title])], ''); }
function movements() {
    let s = data.season;
    let rows = data.moves.filter(
        r => filter === 'all' || r.status === filter
    );

    return `
        <section class="ts-card">
            <div class="ts-between">
                <h2>Registrar movimiento</h2>
                <button class="ts-outline" data-ts="refresh">
                    Actualizar
                </button>
            </div>

            ${active() ? `
                <form data-form="move">
                    <input type="hidden" name="source" value="manual">

                    <div class="ts-form-grid">

                        <label>Tipo
                            <select name="kind">
                                <option value="deposit">Aporte</option>
                                <option value="withdrawal">Retiro / corrección</option>
                            </select>
                        </label>

                        <label>Fondo
                            <select name="fund">
                                ${opts(
        Object.entries(FUNDS).map(
            ([k, v]) => [k, v.name]
        ),
        'couple'
    )}
                            </select>
                        </label>

                        <label>Importe (S/)
                            <input name="amount" type="number"
                                min="0.01" max="1000000"
                                step="0.01" required placeholder="0.00">
                        </label>

                        <label>Fecha
                            <input type="date" name="day"
                                min="${esc(s.starts_on)}"
                                max="${today()}"
                                value="${today()}" required>
                        </label>

                        <label>Meta
                            <select name="goal">
                                ${goalOptions('couple')}
                            </select>
                        </label>

                    </div>

                    <label>Nota opcional
                        <input name="note" maxlength="250"
                            placeholder="Ej. Ahorro de esta semana">
                    </label>

                    <p class="ts-muted" id="ts-move-hint">
                        Registra tus aportes y mantén actualizado tu ahorro.
                    </p>

                    <button>Guardar movimiento</button>
                </form>
            ` : `
                <p>Puedes registrar aportes y retiros durante la temporada.
                Después podrás consultar el historial.</p>
            `}
        </section>

        <section class="ts-card">
            <div class="ts-between">
                <h2>Historial</h2>

                <label class="ts-filter">Estado
                    <select id="tsFilter">
                        ${opts(
        [['all', 'Todos'], ...Object.entries(STATUS)],
        filter
    )}
                    </select>
                </label>
            </div>

            ${movementList(rows)}
        </section>
    `;
}
function goals() { return '<section class="ts-card"><h2>Crear meta</h2><form data-form="goal"><div class="ts-form-grid"><label>Nombre<input name="title" maxlength="80" required placeholder="Ej. Paseo juntos"></label><label>Fondo<select name="fund">' + opts(Object.entries(FUNDS).map(([k, v]) => [k, v.name]), 'couple') + '</select></label><label>Objetivo (S/)<input name="target" type="number" min="0.01" max="1000000" step="0.01" required></label><label>Fecha estimada (opcional)<input type="date" name="due"></label></div><button>Crear meta</button></form><small>Selecciona esta meta al registrar aportes para que avance. No se duplica el dinero.</small></section><div class="ts-two">' + (data.goals.length ? data.goals.map(g => '<article class="ts-card"><div class="ts-kicker">' + esc(titleFund(g.fund)) + (g.fund === 'personal' ? ' · ' + author(g.author_id) : '') + '</div>' + goalSummary(g) + '<p class="ts-muted">Fecha estimada: ' + shortDate(g.due_on) + '</p></article>').join('') : '<section class="ts-card"><p class="ts-muted">Crea su primera meta de ahorro.</p></section>') + '</div>'; }
function monthCounts(m) {
    const from = addMonths(data.season.starts_on, m - 1), to = addMonths(data.season.starts_on, m);
    const inMonth = d => d >= from && d < to;
    if (m === 1) { let rows = data.moves.filter(r => r.kind === 'deposit' && r.status === 'confirmed' && inMonth(r.occurred_on)); return [rows.filter(isMine).length, rows.filter(r => !isMine(r)).length]; }
    if (m === 2) { let rows = data.bingo.filter(r => inMonth(r.marked_on)); return [rows.filter(isMine).length, rows.filter(r => !isMine(r)).length]; }
    return null;
}
function monthComplete(m) {
    const reviewed = data.monthly.filter(r => r.month_no === m).length === 2;
    const counts = monthCounts(m);
    return reviewed && (!counts || counts.every(n => n >= (m === 1 ? 4 : 5))) && (m !== 6 || balance(data.moves) >= Number(data.season.target_cents));
}
function games() {
    let marks = data.bingo.filter(isMine), other = data.bingo.filter(r => !isMine(r)), week = monday(today()), challenge = data.weekly.find(r => isMine(r) && r.week_on === week), month = Array.from({ length: 6 }, (_, i) => i + 1).find(i => today() >= addMonths(data.season.starts_on, i - 1) && today() < addMonths(data.season.starts_on, i)), doneMonth = data.monthly.filter(r => r.month_no === month), donePair = Array.from({ length: 6 }, (_, i) => i + 1).some(monthComplete), myDeposits = data.moves.filter(r => isMine(r) && r.kind === 'deposit' && r.status === 'confirmed'), weeks = new Set(myDeposits.map(r => monday(r.occurred_on))).size, met = data.goals.some(g => balance(data.moves, g.fund, g.id) >= g.target_cents), ach = [['🌱', 'Primer paso', myDeposits.length > 0, 'Primer aporte manual'], ['🔥', 'Constancia', weeks >= 4, 'Aportes en cuatro semanas'], ['🎯', 'Enfocados', met, 'Primera meta lograda'], ['💗', 'Equipo', donePair, 'Primer reto cooperativo'], ['✓', 'Bingo completado', marks.length === 25, 'Las 25 casillas'], ['🏆', 'Temporada completada', today() >= data.season.ends_on, 'Al finalizar los seis meses']], disabled = active() ? '' : ' disabled';
    return '<section class="ts-card"><div class="ts-between"><h2>Mi bingo de ahorro</h2><span class="ts-chip">' + marks.length + '/25</span></div>' + bar(marks.length, 25) + '<p>Marca una casilla cuando completes el aporte correspondiente. Las marcas no son movimientos de dinero.</p><div class="ts-bingo">' + BINGO.map((n, i) => { let on = marks.some(r => r.cell === i); return '<button data-cell="' + i + '" aria-pressed="' + on + '" class="' + (on ? 'ts-marked' : '') + '"' + disabled + '><span>S/ ' + n + '</span>' + (on ? '<small>✓</small>' : '') + '</button>'; }).join('') + '</div><p class="ts-muted">Tu pareja: ' + other.length + '/25 · sin comparaciones ni penalizaciones.</p></section><div class="ts-two"><section class="ts-card"><h2>Reto de la semana</h2><p>Elige un número del 1 al 6 para revelar una sugerencia. Cámbiala cuando quieras, sin premios monetarios ni obligaciones.</p><div class="ts-dice">' + WEEKLY.map((_, i) => '<button data-choice="' + (i + 1) + '" aria-pressed="' + (challenge?.choice === i + 1) + '"' + disabled + '>' + (i + 1) + '</button>').join('') + '</div>' + (challenge ? '<p class="ts-challenge">' + esc(WEEKLY[challenge.choice - 1]) + '</p>' : '<p class="ts-muted">Aún no has elegido una sugerencia esta semana.</p>') + '</section><section class="ts-card"><h2>Reto cooperativo</h2>' + (month ? '<span class="ts-kicker">MES ' + month + '</span><p>' + esc(MONTHLY[month - 1]) + '</p>' + (monthCounts(month) ? '<p class="ts-muted">Tú: ' + monthCounts(month)[0] + '/' + (month === 1 ? 4 : 5) + ' · Tu pareja: ' + monthCounts(month)[1] + '/' + (month === 1 ? 4 : 5) + '</p>' : '') + '<p>' + doneMonth.length + '/2 revisiones personales' + (monthComplete(month) ? ' · Reto completado' : '') + '</p><button data-month="' + month + '">' + (doneMonth.some(isMine) ? 'Desmarcar mi revisión' : 'Marcar mi revisión') + '</button><small> Es una revisión voluntaria, no una validación de dinero.</small>' : '<p>No hay un reto mensual activo hoy.</p>') + '</section></div><section class="ts-card"><h2>Insignias</h2><div class="ts-achievements">' + ach.map(([emoji, label, on, condition]) => '<div class="' + (on ? 'ts-unlocked' : 'ts-locked') + '"><span>' + emoji + '</span><strong>' + label + '</strong><small>' + (on ? 'Desbloqueada' : 'Por descubrir') + '</small><small>' + condition + '</small></div>').join('') + '</div></section>';
}
function demoRPC(name, p) { let d = demoStore, id = ctx.user.id, day = today(); if (name === 'start') { if (!d.season) d.season = { id: 1, starts_on: p.p_start, ends_on: addMonths(p.p_start, 6), target_cents: p.p_target, created_by: id }; } else if (name === 'goal') { d.goals.push({ id: crypto.randomUUID(), author_id: id, title: p.p_title, fund: p.p_fund, target_cents: p.p_target, due_on: p.p_due }); } else if (name === 'move') { let { p_kind: kind, p_fund: fund, p_goal: goal_id, p_amount: amount_cents, p_day: occurred_on, p_source: source, p_note: note } = p; if (occurred_on < d.season.starts_on || occurred_on >= d.season.ends_on || occurred_on > day) throw Error('Fecha fuera de temporada'); if (kind === 'withdrawal' && amount_cents > balance(d.moves, fund, goal_id, fund === 'personal' ? id : undefined)) throw Error('Saldo insuficiente en este fondo o meta.'); d.moves.unshift({ id: crypto.randomUUID(), author_id: id, kind, fund, goal_id, amount_cents, occurred_on, source, note, status: source !== 'manual' || kind === 'withdrawal' && fund !== 'personal' ? 'pending' : 'confirmed', created_at: new Date().toISOString() }); } else if (name === 'review') { let m = d.moves.find(r => r.id === p.p_id); if (!m || m.status !== 'pending') throw Error('Movimiento no disponible'); if (p.p_action === 'cancel' && m.author_id === id) m.status = 'reverted'; else if (m.kind === 'withdrawal' && m.author_id !== id) { if (p.p_action === 'approve') { if (m.amount_cents > balance(d.moves, m.fund, m.goal_id)) throw Error('Saldo disponible insuficiente'); m.status = 'confirmed'; } else if (p.p_action === 'reject') m.status = 'rejected'; else throw Error('Acción no autorizada'); } else if (m.author_id === id && m.source !== 'manual' && p.p_action === 'reject') m.status = 'rejected'; else throw Error('Acción no autorizada'); } else if (name === 'mark') { d.bingo = d.bingo.filter(r => r.author_id !== id || r.cell !== p.p_cell); if (p.p_mark) d.bingo.push({ author_id: id, cell: p.p_cell, marked_on: day }); } else if (name === 'choose') { let week = monday(day); d.weekly = d.weekly.filter(r => r.author_id !== id || r.week_on !== week); d.weekly.push({ author_id: id, week_on: week, choice: p.p_choice }); } else if (name === 'month') { d.monthly = d.monthly.filter(r => r.author_id !== id || r.month_no !== p.p_month); if (p.p_done) d.monthly.push({ author_id: id, month_no: p.p_month }); } }
async function mutate(name, p, message) { if (busy || !ctx) return; busy = true; let token = epoch, c = ctx; const root = $('saversRoot'); root.querySelectorAll('button').forEach(b => b.disabled = true); try { if (c.demo) demoRPC(name, p); else check(await c.db.rpc('savers_' + name + '521', p)); if (token !== epoch) return; dirty = false; notice = message; problem = false; await renderSavers(true); } catch (e) { if (token !== epoch) return; notice = e.message; problem = true; let n = root.querySelector('.ts-notice'); if (n) { n.textContent = notice; n.hidden = false; n.classList.add('ts-error'); } else draw(); } finally { if (token === epoch) { busy = false; root.querySelectorAll('button').forEach(b => { if (!b.matches('[data-cell],[data-choice]') || active()) b.disabled = false; }); } } }
function formValue(f, k) { return String(new FormData(f).get(k) || ''); }
function invalid(e) { notice = e.message; problem = true; let n = $('saversRoot').querySelector('.ts-notice'); if (n) { n.textContent = notice; n.classList.add('ts-error'); n.hidden = false; } }
const root = $('saversRoot');
if (root) {
    root.addEventListener('click', e => {
        let b = e.target.closest('button'); if (!b || busy || !ctx) return;
        if (b.dataset.ts === 'refresh') { if (dirty && !confirm('¿Actualizar y descartar el formulario sin guardar?')) return; dirty = false; notice = ''; renderSavers(true); return; }
        if (b.dataset.tab) { if (dirty && !confirm('¿Salir sin guardar el formulario?')) return; dirty = false; tab = b.dataset.tab; notice = ''; draw(); return; }
        if (b.hasAttribute('data-review')) { const a = b.dataset.review; if (a === 'approve' && !confirm('¿Confirmas que los dos conversaron sobre este retiro registrado? No se moverá dinero.')) return; mutate('review', { p_id: b.dataset.id, p_action: a }, 'Estado actualizado.'); return; }
        if (b.hasAttribute('data-cell') && active()) { let cell = Number(b.dataset.cell); mutate('mark', { p_cell: cell, p_mark: !data.bingo.some(r => isMine(r) && r.cell === cell) }, 'Bingo actualizado.'); return; }
        if (b.hasAttribute('data-choice') && active()) { mutate('choose', { p_choice: Number(b.dataset.choice) }, 'Sugerencia guardada.'); return; }
        if (b.hasAttribute('data-month') && active()) { let month = Number(b.dataset.month); mutate('month', { p_month: month, p_done: !data.monthly.some(r => isMine(r) && r.month_no === month) }, 'Revisión guardada.'); }
    });
    root.addEventListener('input', e => { if (e.target.form?.dataset.form) dirty = true; });
    root.addEventListener('change', e => { let f = e.target.form; if (e.target.id === 'tsFilter') { filter = e.target.value; draw(); return; } if (f?.dataset.form !== 'move') return; dirty = true; if (e.target.name === 'fund') f.elements.goal.innerHTML = goalOptions(e.target.value); if (e.target.name === 'kind') { let out = e.target.value === 'withdrawal'; f.elements.source.value = 'manual'; f.elements.source.disabled = out; $('ts-move-hint').textContent = out ? 'Los retiros de fondos comunes quedan pendientes hasta que tu pareja acepte el registro. Elige la meta o saldo sin asignar correspondiente.' : 'Registra tus aportes y mantén actualizado tu ahorro.'; } });
    root.addEventListener('submit', e => { let f = e.target; if (!f.dataset.form) return; e.preventDefault(); if (busy || !ctx) return; try { let v = k => formValue(f, k); if (f.dataset.form === 'start') mutate('start', { p_start: v('start'), p_target: cents(v('target')) }, 'Temporada configurada para los dos.'); if (f.dataset.form === 'goal') mutate('goal', { p_title: v('title').trim(), p_fund: v('fund'), p_target: cents(v('target')), p_due: v('due') || null }, 'Meta creada.'); if (f.dataset.form === 'move') mutate('move', { p_kind: v('kind'), p_fund: v('fund'), p_goal: v('goal') || null, p_amount: cents(v('amount')), p_day: v('day'), p_source: v('kind') === 'withdrawal' ? 'manual' : v('source'), p_note: v('note') }, 'Movimiento registrado. Revisa su estado.'); } catch (err) { invalid(err); } });
}
