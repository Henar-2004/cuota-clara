import { mejores, oportunidad, ventaja, minima, resultados, REGLAS } from './motor.js';

const vista = document.getElementById('vista');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (x, d = 2) => x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x, d = 1) => `${x > 0 ? '+' : ''}${num(x * 100, d)} %`;
const techo = (x) => Math.ceil(x * 100 - 1e-9) / 100; // la mínima siempre se redondea hacia arriba
const hora = (f) => new Date(f).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const dia = (f) => {
  const d = new Date(f), h = new Date(), m = new Date(); m.setDate(m.getDate() + 1);
  if (d.toDateString() === h.toDateString()) return 'Hoy';
  if (d.toDateString() === m.toDateString()) return 'Mañana';
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
};
const textoExtra = (x) => (x.t === 'ou' ? `${x.si ? 'Más' : 'Menos'} de ${num(x.linea, 1)} goles` : x.si ? 'Marcan los dos equipos' : 'No marcan los dos equipos');
const jugada = (p, i) => (i > 2 ? textoExtra(p.extra ?? p.extras[i - 3]) : i === 1 ? 'Empate' : `Gana ${i ? p.visitante : p.local}`);
const NIVEL = { error: 'Posible error de cuota', buena: 'Buena cuota', ligera: 'Ventaja pequeña' };

const guardado = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const NOMBRE = { Espanol: 'Espanyol', 'Ath Madrid': 'Atlético', 'Ath Bilbao': 'Athletic', Barcelona: 'Barça', Vallecano: 'Rayo', Sociedad: 'Real Sociedad', Santander: 'Racing', 'La Coruna': 'Deportivo',
  Alaves: 'Alavés', Malaga: 'Málaga', Leganes: 'Leganés', Cadiz: 'Cádiz', 'Man United': 'Manchester United', 'Man City': 'Manchester City', "Nott'm Forest": 'Nottingham Forest', 'Paris SG': 'PSG', 'Ein Frankfurt': 'Eintracht', "M'gladbach": 'Gladbach',
  'FC Koln': 'Colonia', 'Bayern Munich': 'Bayern', 'Sp Lisbon': 'Sporting CP', 'Sp Braga': 'Braga', Guimaraes: 'Vitória Guimarães', Goztep: 'Göztepe', Buyuksehyr: 'Basaksehir', 'For Sittard': 'Fortuna Sittard', Nijmegen: 'NEC' };

let D, H = [], F, A = [], P, J, casas, bote = guardado('bote', 100), liga = '';
const futuros = () => D.partidos.filter((p) => Date.parse(p.fecha) > Date.now());
const todasCasas = () => [...new Set([...D.casasES, ...D.partidos.flatMap((p) => Object.keys(p.casas))])];

const formaHTML = (p) => p.forma.map((f, k) => (f?.length ? `<div class="forma"><span>${esc(k ? p.visitante : p.local)}</span><span>${f.map((x) => `<b class="${x.r}">${x.r} ${x.gf}-${x.gc}</b>`).join(' ')}</span></div>` : '')).join('');

function tarjeta(p, o) {
  const euros = bote * o.stake;
  return `<article class="ficha">
    <div class="donde"><span>${esc(D.ligas[p.liga].nombre)}</span><span>${dia(p.fecha)}, ${hora(p.fecha)}</span></div>
    <div class="equipos">${esc(p.local)} – ${esc(p.visitante)}</div>
    <div class="jugada"><div><span class="nivel ${o.nivel}">${NIVEL[o.nivel]}</span><strong>${esc(jugada(p, o.i))}</strong></div>
      <div class="precio"><b>${num(o.cuota)}</b><span>en ${esc(o.casa)}</span></div></div>
    ${o.nivel === 'error' ? '<p class="razon"><b>Ojo:</b> cuando una casa se separa tanto de las demás, a veces es porque sabe algo antes (una lesión, rotaciones). Mira las noticias del partido y, si juegas, pon poco.</p>' : ''}
    <dl class="datos"><div><dt>No juegues por debajo de</dt><dd>${num(techo(o.minima))}</dd></div>
      <div><dt>Probabilidad</dt><dd>${num(o.prob * 100, 0)} %</dd></div>
      <div><dt>Apuesta prudente</dt><dd>${euros < 0.5 ? 'Menos de 0,50 €' : num(euros) + ' €'}</dd></div></dl>
    <details><summary>Por qué</summary>
      <p>El mercado da a este resultado un ${num(o.prob * 100, 1)} % de opciones, así que lo justo sería pagar ${num(o.minima)}. ${esc(o.casa)} paga ${num(o.cuota)}: una ventaja del ${num(o.v * 100, 1)} %. Aun así, lo normal es fallar ${Math.round((1 - o.prob) * 10)} de cada 10 veces.</p>
      ${formaHTML(p) ? `<p class="nota">Últimos partidos de liga (G ganado, E empatado, P perdido)</p>${formaHTML(p)}` : ''}
    </details></article>`;
}

function vCuotas() {
  const todos = futuros(), f = todos.filter((p) => casas.some((c) => p.casas[c])), sin = todos.length - f.length;
  const ops = f.map((p) => [p, oportunidad(p, casas)]).filter((x) => x[1]).sort((a, b) => b[1].v - a[1].v);
  const cerca = f.map((p) => [p, mejores(p, casas).filter((m) => !m.nivel && m.v > -0.03 && m.v < REGLAS.error && m.cuota <= REGLAS.cuotaMaxima).sort((a, b) => b.v - a.v)[0]]).filter((x) => x[1]).sort((a, b) => b[1].v - a[1].v).slice(0, 5);
  const titulo = ops.length ? (ops.length === 1 ? '1 cuota que paga de más' : `${ops.length} cuotas que pagan de más`)
    : f.length ? 'Ahora mismo no hay ninguna cuota buena' : sin ? 'No tengo las cuotas de tus casas' : 'No hay partidos con cuotas todavía';
  const sub = ops.length ? 'Antes de apostar, comprueba que tu casa sigue pagando esa cuota.'
    : f.length ? `He revisado ${f.length} ${f.length === 1 ? 'partido' : 'partidos'} y tus casas pagan menos de lo justo en todos. Lo mejor es no apostar o esperar.`
      : sin ? 'Marca otra casa en Ajustes o abre Partidos, escribe lo que paga la tuya y te digo si compensa.' : 'Se publican unos días antes de cada jornada. Vuelve más tarde.';
  return `<h1>${titulo}</h1><p>${sub}</p>${f.length && sin ? `<p class="aviso">En ${sin} ${sin === 1 ? 'partido más' : 'partidos más'} no tengo la cuota de tus casas. Puedes comprobarla a mano en <a href="#partidos">Partidos</a>.</p>` : ''}${ops.map(([p, o]) => tarjeta(p, o)).join('')}
  ${cerca.length ? `<h2>Cerca de ser buenas</h2><p class="nota">Todavía no. Solo valen la pena si encuentras una casa que pague más que la cuota mínima.</p>
  <div class="tabla"><table><thead><tr><th>Apuesta</th><th>Mejor ahora</th><th>Mínima</th></tr></thead><tbody>${cerca.map(([p, m]) => `<tr><td>${esc(jugada(p, m.i))}<br><span class="nota">${esc(p.local)} – ${esc(p.visitante)}, ${dia(p.fecha).toLowerCase()} ${hora(p.fecha)}</span></td><td>${num(m.cuota)}<br><span class="nota">${esc(m.casa)}</span></td><td class="top">${num(techo(m.minima))}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <p><a href="#partidos">Ver las cuotas de todos los partidos</a></p>
  <h2>Ajustes</h2>
  <fieldset class="chips"><legend>Casas donde tienes cuenta</legend>${todasCasas().map((c) => `<label><input type="checkbox" name="casa" value="${esc(c)}" ${casas.includes(c) ? 'checked' : ''}>${esc(c)}</label>`).join('')}</fieldset>
  <div class="campo"><label for="bote">Presupuesto total para apostar (€)</label><input id="bote" type="number" min="0" step="10" inputmode="decimal" value="${bote}"></div>`;
}

function vPartidos() {
  const f = futuros(), ligas = [...new Set(f.map((p) => p.liga))];
  if (!ligas.includes(liga)) liga = '';
  let ult = '';
  return `<h1>Todos los partidos</h1><p>Abre un partido para ver la cuota mínima de cada resultado y comprobar la de tu casa.</p>
  <label>Liga <select id="liga"><option value="">Todas</option>${ligas.map((l) => `<option value="${l}" ${l === liga ? 'selected' : ''}>${esc(D.ligas[l].nombre)} (${esc(D.ligas[l].pais)})</option>`).join('')}</select></label>
  ${f.filter((p) => !liga || p.liga === liga).map((p) => {
    const d = dia(p.fecha), cab = d !== ult ? `<h2>${d[0].toUpperCase() + d.slice(1)}</h2>` : ''; ult = d;
    const max = [0, 1, 2].map((i) => Math.max(...Object.values(p.casas).map((o) => o[i])));
    return `${cab}<details class="partido"><summary><time>${hora(p.fecha)}</time><span class="n">${esc(p.local)} – ${esc(p.visitante)}<br><span class="nota">${esc(D.ligas[p.liga].nombre)}${p.fuente === 'csv' ? ', cuotas de hace días' : ''}</span></span><span class="mas">Ver cuotas</span></summary><div class="dentro">
      <div class="tabla"><table><thead><tr><th>Casa</th><th>${esc(p.local)}</th><th>Empate</th><th>${esc(p.visitante)}</th></tr></thead><tbody>
      <tr><td><b>Cuota mínima</b></td>${p.prob.map((x, i) => `<td class="top">${num(techo(minima(p, i)))}</td>`).join('')}</tr>
      ${Object.entries(p.casas).map(([c, o]) => `<tr><td>${esc(c)}</td>${o.map((x, i) => `<td class="${x === max[i] ? 'top' : ''}">${num(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>${p.extras?.length ? `<table><thead><tr><th>Goles</th><th>Bet365</th><th>Cuota mínima</th></tr></thead><tbody>${p.extras.map((x, i) => `<tr><td>${textoExtra(x)}</td><td>${num(x.casas.Bet365)}</td><td class="top">${num(techo(minima(p, i + 3)))}</td></tr>`).join('')}</tbody></table>` : ''}</div>
      <form class="probar" data-id="${esc(p.id)}"><label>Mi casa paga <input name="cuota" type="number" min="1.01" step="0.01" inputmode="decimal"></label><label>por <select name="i">${resultados(p).map((_, i) => `<option value="${i}">${esc(jugada(p, i))}</option>`).join('')}</select></label><output aria-live="polite"></output></form>
      ${formaHTML(p)}</div></details>`;
  }).join('') || '<p>No hay partidos con cuotas todavía.</p>'}`;
}

function vHistorial() {
  const c = H.filter((h) => h.resultado), g = c.filter((h) => h.resultado === 'ganada');
  const neto = c.reduce((s, h) => s + (h.resultado === 'ganada' ? h.cuota - 1 : -1), 0);
  return `${vAciertos()}<h2>Cuotas que pagaban de más en Bet365</h2><p>El balance supone 10 € en cada una.</p>
  ${c.length ? `<dl class="cifras"><div><dt>Terminadas</dt><dd>${c.length}</dd></div><div><dt>Acertadas</dt><dd>${g.length}</dd></div><div><dt>Balance</dt><dd class="${neto >= 0 ? 'si' : 'no'}">${neto > 0 ? '+' : ''}${num(neto * 10)} €</dd></div></dl>${c.length < 200 ? '<p class="nota">Con menos de 200 apuestas, el balance depende sobre todo de la suerte.</p>' : ''}` : ''}
  ${H.length ? `<div class="tabla"><table><thead><tr><th>Apuesta</th><th>Cuota</th><th>Resultado</th></tr></thead><tbody>${[...H].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 200).map((h) => `<tr><td>${esc(jugada(h, h.i))}<br><span class="nota">${esc(h.local)} – ${esc(h.visitante)}, ${new Date(h.fecha).toLocaleDateString('es-ES')}</span></td><td>${num(h.cuota)}<br><span class="nota">${esc(h.casa)}</span></td><td>${h.resultado ? `<b class="${h.resultado === 'ganada' ? 'si' : 'no'}">${h.resultado === 'ganada' ? 'Acertada' : 'Fallada'}</b><br><span class="nota">${h.marcador}</span>` : 'Pendiente'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="aviso">Aún no hay ninguna. La primera oportunidad que aparezca se apuntará sola.</p>'}`;
}

function vAyuda() {
  const fila = (n, x) => `<tr><td>${n}</td><td>${x.n.toLocaleString('es-ES')}</td><td class="top">${pct(x.roi)}</td><td>± ${num(x.error * 100)}</td></tr>`;
  return `<h1>Cómo salen los pronósticos</h1>
  <p>La app mira cuántas tarjetas, córners, remates a puerta y goles hace y recibe cada equipo, dando más peso a lo reciente. Con los jugadores mira cuánto rematan cuando son titulares y cuánto deja rematar el rival. Con eso calcula qué probabilidad tiene cada apuesta y la <b>cuota mínima</b>: si Bet365 paga menos, no compensa aunque el pronóstico sea bueno.</p>
  <p>No sabe de lesiones, rotaciones ni alineaciones, y el árbitro solo lo conoce en Inglaterra y Escocia. Échale un ojo a eso antes de apostar.</p>
  ${P ? `<h2>¿Acierta? Prueba con ${P.partidos.toLocaleString('es-ES')} partidos</h2><p>Pronosticando cada partido solo con datos anteriores, en las temporadas más recientes:</p>
  <div class="tabla"><table><thead><tr><th>Mercado</th><th>Pronósticos</th><th>Prometía</th><th>Acertó</th></tr></thead><tbody>${Object.entries({ ...P.porMercado, ...J?.porMercado }).map(([k, x]) => `<tr><td>${MERC[k]}</td><td>${x.n.toLocaleString('es-ES')}</td><td>${num(x.dicho * 100, 0)} %</td><td class="top">${num(x.real * 100, 0)} %</td></tr>`).join('')}</tbody></table></div>
  <p style="margin-top:12px">Esto demuestra que los porcentajes son fiables, no que se gane dinero: no hay cuotas antiguas de estos mercados para comprobarlo. Las casas también tienen estos datos, así que muchas veces la cuota no llegará a la mínima.</p>` : ''}
  <h2>Cómo encuentra cuotas que pagan de más</h2>
  <p>Cada cuota esconde una probabilidad. Si algo pasa la mitad de las veces, lo justo es pagar 2,00. Si una casa paga 2,10, a la larga te está dando ventaja.</p>
  <p>Para saber lo justo, la app compara dos referencias: la media de las casas y un mercado experto (Betfair Exchange o Pinnacle), que es donde los precios suelen ser más finos. Les quita la comisión y se queda siempre con la más pesimista. Solo avisa si una casa paga más que eso.</p>
  <p>Con las cuotas diarias de Bet365 no hay mercado experto. En ese caso se compara con otras casas y se exige al menos un 1 % de ventaja. Incluye ganador, más o menos goles y si marcan los dos equipos.</p>
  <h2>Qué significa cada etiqueta</h2>
  <p><span class="nivel error">Posible error de cuota</span> Paga al menos un 3 % de más. Son raras y duran poco. No te fíes a ciegas: en la prueba con datos pasados, las 38 veces que Bet365 pagó un 3 % más que el consenso de las casas salieron mal en conjunto. Si la casa ve un error evidente, puede anular la apuesta.</p>
  <p><span class="nivel">Buena cuota</span> Paga entre un 1 % y un 3 % de más.</p>
  <p><span class="nivel">Ventaja pequeña</span> Menos del 1 %. Se nota poco.</p>
  ${F ? `<h2>¿Funciona? Prueba con ${F.partidos.toLocaleString('es-ES')} partidos</h2>
  <p>He aplicado la misma regla a las últimas ${F.temporadas} temporadas de estas ligas:</p>
  <div class="tabla"><table><thead><tr><th>Apostando</th><th>Apuestas</th><th>Ganancia media</th><th>Margen de error</th></tr></thead><tbody>${fila('Con la regla, en todas las casas', F.todas)}${fila('Con la regla, solo en Bet365', F.bet365)}${F.diaria ? fila('Con la regla de cuotas diarias, en Bet365', F.diaria) : ''}${fila('A todo, sin regla, en Bet365', F.azar)}</tbody></table></div>
  <p style="margin-top:12px">La regla evita casi toda la pérdida normal, pero la ganancia es pequeña y no está garantizada: el margen de error es grande. Puedes tener rachas malas de meses.</p>` : ''}
  <h2>Consejos</h2>
  <p>Compara siempre en varias casas. Apuesta poco y parecido cada vez, sin subir para recuperar. Evita las combinadas, porque multiplican la comisión de la casa. Y ten en cuenta que las casas suelen limitar a quien gana con este método.</p>
  <h2>Ligas</h2><p>${Object.values(D.ligas).map((l) => `${esc(l.nombre)} (${esc(l.pais)})`).join(', ')}.</p>
  <p class="nota">Datos: <a href="https://www.football-data.co.uk" rel="noopener">football-data.co.uk</a>, <a href="https://fixturedownload.com" rel="noopener">fixturedownload.com</a> y <a href="https://github.com/oladeeayo/open-matchday" rel="noopener">open-matchday</a>${D.directo ? ' y <a href="https://the-odds-api.com" rel="noopener">The Odds API</a>' : ''}.</p>`;
}

// --- Pronósticos ---
const MERC = { re: 'Remates de jugador', rp: 'Remates a puerta de jugador', am: 'Tarjetas amarillas', co: 'Córners', tp: 'Remates a puerta', go: 'Goles' };
const UNID = { re: ['remate', 'remates'], rp: ['remate a puerta', 'remates a puerta'], am: ['amarilla', 'amarillas'], co: ['córner', 'córners'], tp: ['remate a puerta', 'remates a puerta'], go: ['gol', 'goles'] };
let ligaP = '';
const equipoDe = (p, lado) => (lado === null ? 'en el partido' : lado ? p.visitante : p.local);
const apuesta = (p, l) => l.jugador ? `${l.jugador}: ${Math.ceil(l.linea)}${l.linea > 0.5 ? ' o más' : ''} ${l.linea > 0.5 ? UNID[l.k][1] : UNID[l.k][0] + ' o más'}` : `${l.lado === null ? '' : equipoDe(p, l.lado) + ': '}${l.mas ? 'más' : 'menos'} de ${num(l.linea, 1)} ${l.linea === 0.5 ? UNID[l.k][0] : UNID[l.k][1]}${l.lado === null ? ' en el partido' : ''}`;
const mayus = (s) => s[0].toUpperCase() + s.slice(1);
const VERBO = { am: ['ve', 'provoca al rival'], co: ['saca', 'concede'], tp: ['hace', 'recibe'], go: ['marca', 'encaja'] };
function porque(p, l) {
  if (l.jugador) return `Hace ${num(l.media, 1)} ${UNID[l.k][1]} de media en sus ${l.n} partidos de titular. ${l.rival === null ? '' : `${equipoDe(p, 1 - l.lado)} recibe ${num(l.rival, 1)} por partido (lo normal en la liga son ${num(l.normal, 1)}).`}`;
  const m = p.medias[l.k], v = VERBO[l.k], u = UNID[l.k][1];
  if (l.lado === null) return `En los partidos de ${p.local} se ven ${num(m[0] + m[1], 1)} ${u} de media, y en los de ${p.visitante}, ${num(m[2] + m[3], 1)}. Lo normal en la liga son ${num(p.liga_media[l.k][0] + p.liga_media[l.k][1], 1)}.`;
  const [yo, rival, a, b] = l.lado ? [p.visitante, p.local, m[2], m[1]] : [p.local, p.visitante, m[0], m[3]];
  return `${yo} ${v[0]} ${num(a, 1)} ${u} por partido y ${rival} ${v[1]} ${num(b, 1)}. Lo normal en la liga para el equipo ${l.lado ? 'visitante' : 'de casa'} son ${num(p.liga_media[l.k][l.lado], 1)}.`;
}
const fichaP = (p, l, por = true) => `<article class="ficha">
    <div class="donde"><span>${esc(D.ligas[p.liga].nombre)}</span><span>${mayus(dia(p.fecha))}, ${hora(p.fecha)}</span></div>
    <div class="equipos">${esc(p.local)} – ${esc(p.visitante)}</div>
    <div class="jugada"><div><span class="nivel">${MERC[l.k]}</span><strong>${esc(mayus(apuesta(p, l)))}</strong></div>
      <div class="precio"><span>Juega si paga</span><b>${num(l.min)}</b><span>o más</span></div></div>
    <p class="razon">${esc(porque(p, l))} Probabilidad: <b>${num(l.p * 100, 0)} %</b>.</p></article>`;

function vPronosticos() {
  const f = D.pronosticos.filter((p) => Date.parse(p.fecha) > Date.now());
  const ligas = [...new Set(f.map((p) => p.liga))]; if (!ligas.includes(ligaP)) ligaP = '';
  const v = f.filter((p) => !ligaP || p.liga === ligaP);
  // Una por partido y como mucho 3 del mismo mercado, para que haya variedad.
  const cuenta = {}, top = v.filter((p) => p.destacadas.length).map((p) => [p, [...p.destacadas]]).sort((a, b) => b[1][0].p - b[1][0].base - (a[1][0].p - a[1][0].base))
    .map(([p, ds]) => { const l = ds.find((x) => (cuenta[x.k] ?? 0) < 3); if (l) cuenta[l.k] = (cuenta[l.k] ?? 0) + 1; return l && [p, l]; }).filter(Boolean).slice(0, 8).sort((a, b) => a[0].fecha.localeCompare(b[0].fecha));
  const jug = v.filter((p) => p.jugadores?.length).map((p) => [p, p.jugadores[0]]).sort((a, b) => b[1].p - b[1].base - (a[1].p - a[1].base)).slice(0, 6).sort((a, b) => a[0].fecha.localeCompare(b[0].fecha));
  let ult = '';
  return `<h1>${top.length ? 'Los pronósticos más claros' : 'No hay pronósticos ahora mismo'}</h1>
  <p>${top.length ? 'Busca la apuesta en Bet365. Si paga la cuota indicada o más, compensa. Si paga menos, déjala pasar.' : 'Aparecen unos días antes de cada jornada. Vuelve más tarde.'}</p>
  ${ligas.length > 1 ? `<label>Liga <select id="ligaP"><option value="">Todas</option>${ligas.map((l) => `<option value="${l}" ${l === ligaP ? 'selected' : ''}>${esc(D.ligas[l].nombre)} (${esc(D.ligas[l].pais)})</option>`).join('')}</select></label>` : ''}
  <div class="lista">${top.map(([p, l]) => fichaP(p, l)).join('')}</div>
  ${jug.length ? `<h2>Remates de jugadores</h2><p>Solo valen si el jugador sale de titular. Espera a la alineación, que se publica una hora antes.</p>${jug.map(([p, l]) => fichaP(p, l)).join('')}` : ''}
  ${v.length ? '<h2>Partido a partido</h2>' : ''}
  ${v.map((p) => { const d = dia(p.fecha), cab = d !== ult ? `<h2>${mayus(d)}</h2>` : ''; ult = d;
    return `${cab}<details class="partido"><summary><time>${hora(p.fecha)}</time><span class="n">${esc(p.local)} – ${esc(p.visitante)}<br><span class="nota">${esc(D.ligas[p.liga].nombre)}${p.arbitro ? `, árbitro: ${esc(p.arbitro)}` : ''}</span></span><span class="mas">Ver apuestas</span></summary><div class="dentro tabla">${p.jugadores?.length ? `<table><thead><tr><th>Jugador, si es titular</th><th>Probabilidad</th><th>Juega desde</th></tr></thead><tbody>${p.jugadores.map((l) => `<tr><td>${esc(apuesta(p, l))}<br><span class="nota">${esc(equipoDe(p, l.lado))}, media ${num(l.media, 1)}</span></td><td>${num(l.p * 100, 0)} %</td><td class="top">${num(l.min)}</td></tr>`).join('')}</tbody></table>` : ''}<table><thead><tr><th>Apuesta</th><th>Probabilidad</th><th>Juega desde</th></tr></thead><tbody>${p.lineas.map((l) => `<tr><td>${p.destacadas.some((x) => x.k === l.k && x.lado === l.lado && x.linea === l.linea) ? '<b>★ </b>' : ''}${esc(mayus(apuesta(p, l)))}</td><td>${num(l.p * 100, 0)} %</td><td class="top">${num(l.min)}</td></tr>`).join('')}</tbody></table><p class="nota">★ Se sale de lo normal en la liga.</p></div></details>`; }).join('')}
  <h2>¿Buscas otro jugador?</h2>
  <p>Mira en las estadísticas de Bet365 cuántos remates hace de media el jugador cuando es titular y te digo desde qué cuota compensa. Sirve igual para remates totales o a puerta.</p>
  <form class="probar" id="jugador"><label>Media por partido <input name="media" type="number" min="0.1" max="10" step="0.1" inputmode="decimal"></label><label>Apuesta <select name="n">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}">${n} o más</option>`).join('')}</select></label><output aria-live="polite"></output></form>`;
}
function calcularJugador() {
  const f = document.getElementById('jugador'), m = Number(f.media.value), n = Number(f.n.value), out = f.querySelector('output');
  if (!(m > 0 && m <= 10)) { out.textContent = ''; return; }
  const phi = 1.2, r = m / (phi - 1), q = 1 - 1 / phi; let p = phi ** -r, c = 0;
  for (let i = 0; i < n; i++) { c += p; p *= ((r + i) / (i + 1)) * q; }
  const prob = 1 - c; out.className = '';
  out.textContent = prob < 0.05 ? 'Demasiado difícil: menos de un 5 % de opciones.' : `Probabilidad aproximada: ${num(prob * 100, 0)} %. Juega solo si paga ${num(techo(1.1 / prob))} o más y es titular.`;
}
function vAciertos() {
  const c = A.filter((x) => x.ok === true || x.ok === false), n = c.filter((x) => x.ok).length;
  return `<h1>Historial</h1><p>Aquí quedan apuntados todos los pronósticos destacados, acierten o fallen.</p>
  ${c.length ? `<dl class="cifras"><div><dt>Terminados</dt><dd>${c.length}</dd></div><div><dt>Prometía</dt><dd>${num((c.reduce((s, x) => s + x.p, 0) / c.length) * 100, 0)} %</dd></div><div><dt>Acertó</dt><dd>${num((n / c.length) * 100, 0)} %</dd></div></dl>` : ''}
  ${A.length ? `<div class="tabla"><table><thead><tr><th>Pronóstico</th><th>Mínima</th><th>Resultado</th></tr></thead><tbody>${[...A].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 100).map((x) => `<tr><td>${esc(mayus(apuesta(x, x)))}<br><span class="nota">${esc(x.local)} – ${esc(x.visitante)}, ${new Date(x.fecha).toLocaleDateString('es-ES')}</span></td><td>${num(x.min)}</td><td>${x.ok === undefined ? 'Pendiente' : x.ok === null ? 'No fue titular' : `<b class="${x.ok ? 'si' : 'no'}">${x.ok ? 'Acertado' : 'Fallado'}</b><br><span class="nota">Hubo ${x.real}</span>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="aviso">Aún no hay ninguno.</p>'}`;
}

const VISTAS = { hoy: vPronosticos, cuotas: vCuotas, partidos: vPartidos, historial: vHistorial, ayuda: vAyuda };
function pintar() {
  const k = VISTAS[location.hash.slice(1)] ? location.hash.slice(1) : 'hoy';
  document.querySelectorAll('nav a').forEach((a) => (a.hash === '#' + (k === 'partidos' ? 'cuotas' : k) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const h = (Date.now() - Date.parse(D.actualizado)) / 3600e3;
  const cu = D.partidos.map((p) => p.recogida).filter(Boolean).sort()[0];
  const estado = `Revisado ${dia(D.actualizado).toLowerCase()} a las ${hora(D.actualizado)}.${k === 'hoy' || !cu ? '' : ` Cuotas de Bet365 recogidas ${dia(cu).toLowerCase()} a las ${hora(cu)}: pueden haber cambiado.`}`;
  vista.innerHTML = (['hoy', 'cuotas', 'partidos'].includes(k) ? `${h > 30 ? '<p class="aviso"><b>Estos datos son antiguos.</b> No apuestes con ellos hasta que se actualicen.</p>' : ''}${D.avisos.map((a) => `<p class="aviso">${esc(a)}</p>`).join('')}` : '')
    + VISTAS[k]() + (['hoy', 'cuotas', 'partidos'].includes(k) ? `<p class="nota" style="margin-top:24px">${estado}</p>` : '');
}

addEventListener('hashchange', () => { pintar(); scrollTo(0, 0); vista.focus({ preventScroll: true }); });
vista.addEventListener('change', (e) => {
  const t = e.target;
  if (t.name === 'casa') {
    casas = t.checked ? [...casas, t.value] : casas.filter((c) => c !== t.value);
    guardar('casas', casas); pintar();
    [...vista.querySelectorAll('[name=casa]')].find((x) => x.value === t.value)?.focus();
  } else if (t.id === 'bote') { bote = Math.max(0, Number(t.value) || 0); guardar('bote', bote); pintar(); }
  else if (t.id === 'liga') { liga = t.value; pintar(); document.getElementById('liga').focus(); }
  else if (t.id === 'ligaP') { ligaP = t.value; pintar(); document.getElementById('ligaP').focus(); }
});
vista.addEventListener('submit', (e) => e.preventDefault());
vista.addEventListener('input', (e) => {
  if (e.target.closest('#jugador')) return calcularJugador();
  const f = e.target.closest('.probar'); if (!f) return;
  const p = D.partidos.find((x) => x.id === f.dataset.id), c = Number(f.cuota.value), out = f.querySelector('output');
  if (!(c > 1)) { out.textContent = ''; return; }
  const i = Number(f.i.value), min = minima(p, i), v = ventaja(resultados(p)[i].prob, c), si = c >= min;
  out.className = si && v <= REGLAS.ventajaSospechosa ? 'si' : 'no';
  out.textContent = v > REGLAS.ventajaSospechosa ? 'Demasiado buena para ser verdad. Revisa que sea el mismo partido y resultado.'
    : si ? `Sí: paga un ${num(v * 100, 1)} % más de lo justo.${c > REGLAS.cuotaMaxima ? ' Ojo, es una cuota muy alta: se falla casi siempre.' : ''}`
      : `No compensa. Necesitas al menos ${num(techo(min))}.`;
});

async function cargar() {
  const j = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  [D, H, F, A, P, J] = await Promise.all([j('datos.json'), j('historial.json').catch(() => []), j('fiabilidad.json').catch(() => null), j('aciertos.json').catch(() => []), j('fiabilidad-pronosticos.json').catch(() => null), j('fiabilidad-jugadores.json').catch(() => null)]);
  for (const x of [...D.pronosticos, ...D.partidos, ...A, ...H]) { x.local = NOMBRE[x.local] ?? x.local; x.visitante = NOMBRE[x.visitante] ?? x.visitante; }
  casas = guardado('casas', D.casasES);
  pintar();
}
const intentar = () => cargar().catch(() => { if (!D) vista.innerHTML = '<h1>No se han podido cargar las cuotas</h1><p>Comprueba tu conexión y recarga la página.</p>'; });
intentar();
// Al volver a la app tras un rato se recargan los datos.
let ultima = Date.now();
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultima > 30 * 60e3) { ultima = Date.now(); intentar(); } });
