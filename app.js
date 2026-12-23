(function () {
  const S = window.Store, C = window.Core;
  const $ = document.getElementById('app');
  const ui = { vista: 'inici', edit: null, msg: '', sel: {}, arm: '', filtre: { user: '', dia: '' }, csv: '' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ara = () => new Date().toISOString();
  const hm = (ts) => new Date(ts).toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' });
  const dia = (d) => new Date(d + 'T12:00').toLocaleDateString('ca-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  const per = (t, id) => S.db[t].find((x) => x.id === id) || {};
  const actius = (t) => S.db[t].filter((x) => x.actiu);
  const totes = () => C.jornades(S.events(), S.db.correccions, ara());
  const tot = (j) => C.totals(j, per('obres', j.obra_id), per('maquines', j.maquina_id));
  const meves = () => totes().filter((j) => j.user_id === S.session.user_id);
  const actual = () => meves().find((j) => !j.fi && j.estat !== 'pendent') || null;
  const color = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#1d4f7c');
  const btn = (a, t, cls = '', extra = '') => `<button type="button" class="${cls}" data-a="${a}" ${extra}>${t}</button>`;
  const opcions = (l, sel, nom) => l.map((x) => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''} ${x.off ? 'disabled' : ''}>${esc(nom(x))}</option>`).join('');
  const camp = (name, label, val = '', type = 'text', extra = 'required') => `<label>${label}<input name="${name}" id="f-${name}" type="${type}" value="${esc(val)}" ${extra}></label>`;
  const tria = (name, label, opts) => `<label>${label}<select name="${name}" id="f-${name}">${opts}</select></label>`;
  const casella = (name, label, on) => `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}>${label}</label>`;

  /* ---------- Xòfer ---------- */
  function capXofer(titol) {
    const n = S.pendents(), off = !S.online();
    const estat = off ? 'Sense cobertura' + (n ? ' · ' + n + ' per enviar' : '') : n ? n + ' per enviar' : 'Connectat';
    return `<header><img class="logo" src="logo-pso-icona.png" alt="PSO" width="44" height="44"><div style="flex:1"><small>${esc((S.me() || {}).nom)}</small><h1>${esc(titol)}</h1></div>
      <span class="xip ${off || n ? 'avis' : ''}" role="status">${estat}</span></header>`;
  }

  function triaEquip(j) {
    const us = S.db.en_us || [];
    const ocupat = (camp_, id) => us.find((u) => u[camp_] === id);
    const ultim = j || meves()[0] || {};
    const obres = actius('obres');
    const obraSel = j ? j.obra_id : ([ui.sel.obra, ultim.obra_id].find((id) => obres.some((o) => o.id === id)) || (obres[0] || {}).id);
    const ob = per('obres', obraSel);
    // Si l'obra no té equips assignats, es mostren tots perquè el xòfer mai es quedi bloquejat.
    const permet = (llista, id) => !(llista && llista.length) || llista.includes(id);
    const tr = actius('tractors').filter((t) => permet(ob.tractors_ids, t.id)).map((t) => ({ ...t, off: !!ocupat('tractor_id', t.id) }));
    const mq = actius('maquines').filter((m) => permet(ob.maquines_ids, m.id)).map((m) => ({ ...m, off: !!ocupat('maquina_id', m.id) }));
    const val = (k, l, prev) => [ui.sel[k], prev].find((id) => l.some((x) => x.id === id && !x.off)) || (l.find((x) => !x.off) || {}).id;
    const s = { obra: obraSel, tractor: val('tractor', tr, ultim.tractor_id), maquina: val('maquina', mq, ultim.maquina_id) };
    ui.sel = s;
    const pot = s.obra && s.tractor && s.maquina;
    return `${capXofer(j ? "Canviar d'equip" : 'Començar el dia')}
      ${!j && obres.length > 1 ? tria('obra', 'Obra', opcions(obres, s.obra, (o) => o.nom)) : `<p class="nota">Obra: <strong>${esc(per('obres', j ? j.obra_id : s.obra).nom || 'cap')}</strong></p>`}
      ${tria('tractor', 'Tractor', opcions(tr, s.tractor, (t) => t.matricula + (t.off ? ' (en ús)' : '')))}
      ${tria('maquina', 'Màquina', opcions(mq, s.maquina, (m) => m.nom + (m.off ? ' (en ús: ' + ocupat('maquina_id', m.id).nom + ')' : '')))}
      <div class="espai"></div>
      ${btn(j ? 'fer-canvi' : 'comencar', j ? 'DESAR EQUIP' : 'COMENÇAR JORNADA', 'gros', `style="background:${color(per('maquines', s.maquina).color)}" ${pot ? '' : 'disabled'}`)}
      ${j ? btn('v:inici', 'Tornar', 'sec') : btn('v:historial', 'Els meus registres', 'link')}
      ${S.demo ? '' : btn('logout', 'Tancar sessió', 'link')}`;
  }

  function jornadaXofer(j) {
    const m = per('maquines', j.maquina_id), t = tot(j), c = color(m.color);
    const fitxa = `<div class="equip" style="background:${c}"><div><strong>${esc(m.nom)}</strong><span>Tractor ${esc(per('tractors', j.tractor_id).matricula)}</span></div>
      ${!j.carregada && j.estat === 'treballant' ? btn('v:canvi', 'Canviar') : ''}</div>
      <div class="dades"><div><small>Inici</small><b>${hm(j.inici)}</b></div>
      ${t.perHores ? `<div><small>Treballades</small><b>${C.durada(t.treballades)}</b></div>` : `<div><small>Viatges</small><b>${j.viatges}${per('obres', j.obra_id).viatges_previstos ? ' de ' + per('obres', j.obra_id).viatges_previstos : ''}</b></div>`}
      ${j.estat === 'treballant' ? btn('pausa', 'Pausa', 'sec') : ''}</div>`;
    const peu = `<div class="espai"></div>
      ${btn('v:incidencia', "Avisar d'una incidència", 'incid')}
      ${btn('fi', ui.arm === 'fi' ? 'Torna a tocar per finalitzar' : 'Finalitzar jornada', 'fosc')}`;
    if (j.estat !== 'treballant') {
      const p = j.estat === 'pausa';
      return `${capXofer(per('obres', j.obra_id).nom)}${fitxa}
        <div class="estat parat" role="status"><small>ARA</small><b>${p ? 'EN PAUSA' : 'ATURADA'}</b><span>${p ? '' : esc(C.CAT[j.aturada.categoria]) + ' · '}des de les ${hm(j.aturada.des)}</span></div>
        ${btn('represa', 'REPRENDRE LA FEINA', 'gros', 'style="background:#1e6b45"')}${peu}`;
    }
    const centre = t.perHores
      ? `<div class="estat" role="status"><small>ARA</small><b>TREBALLANT</b><span>Compta per hores: no cal marcar viatges.</span></div>`
      : `<div class="estat" role="status"><small>ARA</small><b>${j.carregada ? 'CARREGADA' : 'BUIDA'}</b><span>${j.carregada ? 'De camí a descarregar' : 'De camí a carregar'}</span></div>
        ${btn(j.carregada ? 'descarrega' : 'carrega', `<small>Toca quan</small>${j.carregada ? 'HE DESCARREGAT' : 'HE CARREGAT'}`, 'gros', `style="background:${c}"`)}`;
    const desfer = ['carrega', 'descarrega'].includes(j.darrer.tipus) ? btn('desfer', "Desfer l'últim toc", 'link') : '<span></span>';
    return `${capXofer(per('obres', j.obra_id).nom)}${fitxa}${centre}<div class="fila">${desfer}${btn('v:historial', 'Els meus registres', 'link')}</div>${peu}`;
  }

  function incidencia() {
    const k = ui.sel.cat || 'avaria';
    return `${btn('v:inici', 'Tornar', 'link')}<h1>Què ha passat?</h1>
      <div class="graella">${Object.entries(C.CAT).map(([id, n]) => btn('cat', n, id === k ? 'opcio triada' : 'opcio', `data-id="${id}" aria-pressed="${id === k}"`)).join('')}</div>
      <label>Nota (opcional)<textarea id="nota" maxlength="500">${esc(ui.sel.nota)}</textarea></label>
      <div class="espai"></div>
      ${btn('inc-atura', 'Enviar i aturar la jornada', 'atura')}${btn('inc-segueix', 'Enviar avís i continuar treballant', 'incid')}`;
  }

  function historial() {
    const l = meves();
    return `${btn('v:inici', 'Tornar', 'link')}<h1>Els meus registres</h1>
      ${l.length ? '' : '<p class="nota">Encara no hi ha cap jornada.</p>'}
      ${l.slice(0, 31).map((j) => { const t = tot(j); return `<article class="targeta">
        <div class="fila"><strong>${dia(j.dia)}</strong><b>${j.estat === 'pendent' ? 'Pendent' : C.durada(t.treballades)}</b></div>
        <p class="nota">${hm(j.inici)} – ${j.fi ? hm(j.fi) : '…'} · ${esc(per('maquines', j.maquina_id).nom)}${t.perHores ? '' : ' · ' + j.viatges + ' viatges'}</p>
        ${ui.edit === j.id ? `<form data-f="solicitud" data-id="${j.id}">${camp('text', 'Què cal corregir?')}<button>Enviar a l'admin</button></form>` : btn('editar', 'Demanar una correcció', 'link', `data-id="${j.id}"`)}
      </article>`; }).join('')}
      <p class="nota">Les pauses ja estan descomptades. Les hores originals es conserven sempre.</p>`;
  }

  function xofer() {
    const j = actual();
    if (ui.vista === 'historial') return historial();
    if (j && ui.vista === 'incidencia') return incidencia();
    if (j && ui.vista === 'canvi') return triaEquip(j);
    return j ? jornadaXofer(j) : triaEquip(null);
  }

  /* ---------- Admin ---------- */
  const nomUser = (id) => per('profiles', id).nom || '?';
  function avui() {
    const l = totes(), avuiDia = C.diaLaboral(ara());
    const atesos = new Set(S.db.correccions.filter((c) => c.accio === 'ates').map((c) => c.event_id));
    const avisos = S.events().filter((e) => (e.tipus === 'incidencia' || e.tipus === 'solicitud') && !atesos.has(e.id))
      .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
    const pendents = l.filter((j) => j.estat === 'pendent');
    const deu = l.filter((j) => j.dia === avuiDia);
    return `<h2>Avisos pendents</h2>
      ${avisos.length + pendents.length ? '' : '<p class="nota">No hi ha cap avís.</p>'}
      ${pendents.map((j) => `<div class="alerta fort"><span><strong>Jornada sense tancar</strong> · ${esc(nomUser(j.user_id))} · ${dia(j.dia)}</span>${btn('obrir', 'Resoldre', '', `data-u="${j.user_id}" data-d="${j.dia}"`)}</div>`).join('')}
      ${avisos.map((e) => `<div class="alerta ${e.tipus === 'incidencia' ? 'fort' : ''}"><span><strong>${e.tipus === 'solicitud' ? 'Demana correcció' : esc(C.CAT[e.data.categoria])}</strong>
        · ${esc(nomUser(e.user_id))} · ${dia(C.diaLaboral(e.ts))} ${hm(e.ts)}${e.data.nota || e.data.text ? ' · “' + esc(e.data.nota || e.data.text) + '”' : ''}${e.data.atura ? ' · ha aturat la jornada' : ''}</span>
        ${btn('ates', 'Marcar com a atès', 'sec', `data-id="${e.id}"`)}</div>`).join('')}
      <h2>Avui</h2>
      <div class="taula"><table><thead><tr><th>Xòfer</th><th>Tractor</th><th>Màquina</th><th>Obra</th><th>Viatges / hores</th><th>Estat</th><th>Últim toc</th></tr></thead><tbody>
      ${deu.map((j) => { const t = tot(j); return `<tr><td>${esc(nomUser(j.user_id))}</td><td>${esc(per('tractors', j.tractor_id).matricula)}</td><td>${esc(per('maquines', j.maquina_id).nom)}</td><td>${esc(per('obres', j.obra_id).nom)}</td>
        <td>${t.perHores ? C.durada(t.facturables) : j.viatges + (per('obres', j.obra_id).viatges_previstos ? ' de ' + per('obres', j.obra_id).viatges_previstos : '')}</td><td>${{ tancada: 'Finalitzada', pausa: 'En pausa', aturada: 'Aturada' }[j.estat] || (t.perHores ? 'Treballant' : j.carregada ? 'Carregada' : 'Buida')}</td><td>${hm(j.darrer.ts)}</td></tr>`; }).join('') || '<tr><td colspan="7">Ningú ha començat la jornada.</td></tr>'}
      </tbody></table></div>`;
  }

  const TIPUS = { inici: 'Inici jornada', canvi: "Canvi d'equip", carrega: 'Càrrega', descarrega: 'Descàrrega', pausa: 'Pausa', represa: 'Represa', incidencia: 'Incidència', fi: 'Final de jornada', desfer: 'Toc desfet', solicitud: 'Sol·licitud' };
  const local = (ts) => { const d = new Date(ts); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  function filtrades() {
    const f = ui.filtre;
    return totes().filter((j) => (!f.user || j.user_id === f.user) && (!f.dia || j.dia === f.dia));
  }
  function registres() {
    const f = ui.filtre, l = filtrades();
    return `<div class="filtres">${tria('fu', 'Xòfer', '<option value="">Tots</option>' + opcions(S.db.profiles.filter((p) => p.rol === 'xofer'), f.user, (p) => p.nom))}
      <label>Dia<input type="date" id="f-fd" name="fd" value="${f.dia}"></label>${btn('csv', 'Exportar CSV', 'sec')}</div>
      ${ui.csv ? `<label>Copia aquest text i enganxa'l en un full de càlcul<textarea readonly rows="6">${esc(ui.csv)}</textarea></label>` : ''}
      ${l.length ? '' : '<p class="nota">No hi ha registres amb aquest filtre.</p>'}
      ${l.slice(0, 40).map((j) => {
        const t = tot(j);
        const tots = S.events().filter((e) => e.jornada_id === j.id).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
        const vius = new Map(C.efectius(tots, S.db.correccions).map((e) => [e.id, e]));
        return `<article class="targeta"><div class="fila"><strong>${esc(nomUser(j.user_id))} · ${dia(j.dia)}</strong>
          <span>Treballades <b>${C.durada(t.treballades)}</b>${t.perHores ? ` · Facturables <b>${C.durada(t.facturables)}</b>` : ` · <b>${j.viatges}</b> viatges`}</span></div>
          <div class="taula"><table><tbody>${tots.map((e) => {
            const v = vius.get(e.id), cs = S.db.correccions.filter((c) => c.event_id === e.id && c.accio !== 'ates');
            const hist = cs.map((c) => `${c.accio === 'anular' ? 'Anul·lat' : 'Hora canviada a ' + hm(c.nou_ts)}: ${esc(c.motiu)} (${esc(nomUser(c.autor_id))})`).join('<br>');
            return `<tr class="${v || e.tipus === 'desfer' ? '' : 'anulat'}"><td>${hm((v || e).ts)}</td><td>${TIPUS[e.tipus]}${e.data.categoria ? ': ' + esc(C.CAT[e.data.categoria]) : ''}</td>
              <td>${hist || (e.data.manual ? 'Afegit per l\'admin: ' + esc(e.data.motiu) : '')}${cs.some((c) => c.accio === 'hora') ? `<br>Original ${hm(e.ts)}` : ''}</td>
              <td>${v && e.tipus !== 'solicitud' ? btn('editar', 'Corregir', 'link', `data-id="${e.id}"`) : ''}</td></tr>
              ${ui.edit === e.id ? `<tr><td colspan="4"><form data-f="corregir" data-id="${e.id}">${camp('ts', 'Hora correcta', local((v || e).ts), 'datetime-local')}${camp('motiu', 'Motiu (obligatori)')}
                <button name="accio" value="hora">Desar l'hora</button>${e.tipus === 'inici' ? '' : '<button name="accio" value="anular" class="sec">Anul·lar el registre</button>'}</form></td></tr>` : ''}`;
          }).join('')}</tbody></table></div>
          ${j.fi ? '' : ui.edit === 'fi' + j.id ? `<form data-f="tancar" data-id="${j.id}">${camp('ts', 'Hora de final', j.estat === 'pendent' ? '' : local(ara()), 'datetime-local')}${camp('motiu', 'Motiu (obligatori)')}<button>Desar i tancar la jornada</button></form>` : btn('editar', 'Posar hora de final', '', `data-id="fi${j.id}"`)}
        </article>`;
      }).join('')}`;
  }

  function llista(taula, files, resum, formulari) {
    return `${btn('editar', 'Afegir', '', `data-id="nou"`)}
      ${ui.edit === 'nou' ? `<form class="targeta" data-f="${taula}">${formulari({})}<button>Desar</button></form>` : ''}
      ${files.map((x) => ui.edit === x.id ? `<form class="targeta" data-f="${taula}" data-id="${x.id}">${formulari(x)}${casella('actiu', 'Actiu', x.actiu)}<button>Desar</button></form>`
        : `<div class="alerta"><span>${resum(x)}${x.actiu ? '' : ' · <em>desactivat</em>'}</span>${btn('editar', 'Editar', 'sec', `data-id="${x.id}"`)}</div>`).join('')}`;
  }
  const obresV = () => llista('obres', S.db.obres,
    (o) => `<strong>${esc(o.nom)}</strong> · banyera per ${o.mode_banyera} · ${(o.tractors_ids || []).length || 'tots'} tractors · ${(o.maquines_ids || []).length || 'totes'} màquines`,
    (o) => camp('nom', "Nom de l'obra", o.nom) + camp('capatas_email', 'Correu del capatàs (per a la fase 2)', o.capatas_email, 'email', '')
      + tria('mode_banyera', 'La banyera compta per', `<option value="viatges">Viatges</option><option value="hores" ${o.mode_banyera === 'hores' ? 'selected' : ''}>Hores</option>`)
      + camp('viatges_previstos', 'Viatges previstos per jornada (opcional)', o.viatges_previstos ?? '', 'number', 'min="1" max="500"')
      + '<h2>Equips que hi treballen</h2><p class="nota">Si no en marques cap, el xòfer els veurà tots.</p>'
      + actius('tractors').map((t) => casella('eq_t:' + t.id, esc(t.matricula), (o.tractors_ids || []).includes(t.id))).join('')
      + actius('maquines').map((m) => casella('eq_m:' + m.id, esc(m.nom), (o.maquines_ids || []).includes(m.id))).join('')
      + '<p class="nota">La trailla compta sempre per hores. En obres per hores, es factura:</p>'
      + casella('fact_pauses', 'Les pauses', o.fact_pauses ?? true) + casella('fact_espera', "L'espera i el trànsit", o.fact_espera ?? true) + casella('fact_avaries', 'Les avaries i accidents', o.fact_avaries));
  const usuarisV = () => llista('profiles', S.db.profiles,
    (p) => `<strong>${esc(p.nom)}</strong> · ${p.rol === 'admin' ? 'Admin' : 'Xòfer'} · ${esc(p.email)}`,
    (p) => camp('nom', 'Nom', p.nom) + (p.id ? '' : camp('email', 'Correu', '', 'email') + camp('password', 'Contrasenya inicial (8 caràcters o més)', '', 'text', 'required minlength="8"'))
      + (p.id === S.session.user_id ? '' : tria('rol', 'Rol', `<option value="xofer">Xòfer</option><option value="admin" ${p.rol === 'admin' ? 'selected' : ''}>Admin</option>`)));
  const equipsV = () => '<h2>Tractors</h2>' + llista('tractors', S.db.tractors, (t) => `<strong>${esc(t.matricula)}</strong>`, (t) => camp('matricula', 'Matrícula', t.matricula))
    + '<h2>Màquines</h2>' + llista('maquines', S.db.maquines, (m) => `<span class="punt" style="background:${color(m.color)}"></span><strong>${esc(m.nom)}</strong> · ${m.tipus}`,
      (m) => camp('nom', 'Nom', m.nom) + tria('tipus', 'Tipus', `<option value="banyera">Banyera</option><option value="trailla" ${m.tipus === 'trailla' ? 'selected' : ''}>Trailla</option>`) + camp('color', 'Color', m.color || '#1d4f7c', 'color'));

  const PESTANYES = { inici: ['Avui', avui], registres: ['Registres', registres], obres: ['Obres', obresV], usuaris: ['Usuaris', usuarisV], equips: ['Tractors i màquines', equipsV] };
  function admin() {
    const v = PESTANYES[ui.vista] ? ui.vista : 'inici';
    return `<nav>${Object.entries(PESTANYES).map(([k, [n]]) => btn('v:' + k, n, k === v ? 'triada' : '')).join('')}${S.demo ? '' : btn('logout', 'Sortir')}</nav>
      <h1>${PESTANYES[v][0]}</h1>${S.online() ? '' : '<p class="error">Sense connexió: pots consultar, però no desar.</p>'}${PESTANYES[v][1]()}`;
  }

  /* ---------- General ---------- */
  function render() {
    const me = S.session && S.me();
    const barra = S.demo ? `<div class="demo"><strong>Mode de prova</strong>${btn('rol', me && me.rol === 'admin' ? 'Veure com a xòfer' : 'Veure com a admin')}
      ${btn('xarxa', S.simOffline ? 'Recuperar cobertura' : 'Simular sense cobertura')}${btn('reinicia', ui.arm === 'reinicia' ? 'Confirmar esborrat' : 'Esborrar proves')}</div>` : '';
    let cos;
    if (!S.session) cos = `<div class="marca"><img src="logo-pso.png" alt="PSO · Nadal Lavernia Agrícola" width="220"><h1>PSO</h1><p class="nota">Gestió de viatges</p></div><form data-f="login">${camp('email', 'Correu', '', 'email')}${camp('password', 'Contrasenya', '', 'password')}<button>Entrar</button></form>`;
    else if (!me) cos = `<p class="nota">Carregant les dades… Si no avança, comprova la cobertura o demana a l'admin que t'activi l'usuari.</p>${btn('logout', 'Tancar sessió', 'sec')}`;
    else if (!me.actiu) cos = `<p class="nota">Aquest usuari està desactivat.</p>${btn('logout', 'Tancar sessió', 'sec')}`;
    else cos = me.rol === 'admin' ? admin() : xofer();
    const msg = ui.msg || S.error;
    $.className = me && me.rol === 'admin' ? 'ample' : '';
    $.innerHTML = barra + (msg ? `<p class="error" role="alert">${esc(msg)}</p>` : '') + cos;
  }
  const escrivint = () => ui.edit || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
  S.onchange = () => { if (!escrivint()) render(); };
  const vés = (v) => { ui.vista = v; ui.edit = null; ui.msg = ''; ui.csv = ''; ui.arm = ''; render(); window.scrollTo(0, 0); };

  function csv() {
    const cel = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const files = [['Dia', 'Xòfer', 'Obra', 'Tractor', 'Màquina', 'Inici', 'Final', 'Viatges', 'Treballades', 'Facturables']]
      .concat(filtrades().map((j) => { const t = tot(j); return [j.dia, nomUser(j.user_id), per('obres', j.obra_id).nom, per('tractors', j.tractor_id).matricula, per('maquines', j.maquina_id).nom,
        hm(j.inici), j.fi ? hm(j.fi) : '', t.perHores ? '' : j.viatges, C.durada(t.treballades), t.perHores ? C.durada(t.facturables) : '']; }));
    const text = files.map((f) => f.map(cel).join(';')).join('\n');
    if (window.INCRUSTAT) { ui.csv = text; return render(); } // la demo no pot descarregar fitxers
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' }));
    a.download = 'registres.csv'; a.click();
  }

  let ultimToc = 0;
  $.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a, j = S.session && S.me() ? actual() : null;
    const armat = ui.arm; ui.arm = ''; ui.msg = '';
    const toc = (tipus, data) => {
      if (Date.now() - ultimToc < 700) return false; // evita el doble toc sense voler
      ultimToc = Date.now(); S.toc(j.id, tipus, data);
      if (navigator.vibrate) navigator.vibrate(60);
      return true;
    };
    try {
      if (a.startsWith('v:')) return vés(a.slice(2));
      if (a === 'rol') { ui.vista = 'inici'; ui.edit = null; return S.canviaRolDemo(S.me().rol === 'admin' ? 'xofer' : 'admin'); }
      if (a === 'xarxa') { S.simOffline = !S.simOffline; render(); return S.sync(); }
      if (a === 'reinicia') { if (armat === 'reinicia') { ui.edit = null; ui.vista = 'inici'; return S.reiniciaDemo(); } ui.arm = 'reinicia'; }
      if (a === 'logout') return S.logout();
      if (a === 'comencar' && !j) { const s = ui.sel; S.toc(S.uuid(), 'inici', { obra_id: s.obra, tractor_id: s.tractor, maquina_id: s.maquina }); return vés('inici'); }
      if (a === 'fer-canvi') { toc('canvi', { tractor_id: ui.sel.tractor, maquina_id: ui.sel.maquina }); return vés('inici'); }
      if (['carrega', 'descarrega', 'pausa', 'represa'].includes(a)) toc(a);
      if (a === 'desfer') toc('desfer', { ref: j.darrer.id });
      if (a === 'fi') { if (armat === 'fi') { toc('fi'); return vés('historial'); } ui.arm = 'fi'; }
      if (a === 'cat') { ui.sel.nota = document.getElementById('nota').value; ui.sel.cat = b.dataset.id; }
      if (a === 'inc-atura' || a === 'inc-segueix') {
        toc('incidencia', { categoria: ui.sel.cat || 'avaria', nota: document.getElementById('nota').value.trim(), atura: a === 'inc-atura' });
        ui.sel = {}; return vés('inici');
      }
      if (a === 'editar') { ui.edit = b.dataset.id; }
      if (a === 'obrir') { ui.filtre = { user: b.dataset.u, dia: b.dataset.d }; return vés('registres'); }
      if (a === 'ates') await S.corregeix(b.dataset.id, 'ates', 'Atès');
      if (a === 'csv') return csv();
    } catch (e) { ui.msg = e.message; }
    render();
  });

  $.addEventListener('change', (ev) => {
    const { name, value } = ev.target;
    if (['obra', 'tractor', 'maquina'].includes(name)) { ui.sel[name] = value; ev.target.blur(); render(); }
    if (name === 'fu' || name === 'fd') { ui.filtre[name === 'fu' ? 'user' : 'dia'] = value; ui.csv = ''; ev.target.blur(); render(); }
  });

  $.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.target, kind = f.dataset.f, id = f.dataset.id;
    const d = Object.fromEntries(new FormData(f));
    for (const c of f.querySelectorAll('input[type=checkbox]')) d[c.name] = c.checked;
    if (kind === 'obres') {
      d.tractors_ids = []; d.maquines_ids = [];
      for (const k of Object.keys(d)) {
        if (k.startsWith('eq_t:')) { if (d[k]) d.tractors_ids.push(k.slice(5)); delete d[k]; }
        else if (k.startsWith('eq_m:')) { if (d[k]) d.maquines_ids.push(k.slice(5)); delete d[k]; }
      }
      d.viatges_previstos = d.viatges_previstos ? parseInt(d.viatges_previstos, 10) : null;
    }
    if ('motiu' in d && !d.motiu.trim()) { ui.msg = 'Cal escriure el motiu.'; return render(); }
    const boto = ev.submitter; if (boto) boto.disabled = true;
    try {
      if (kind === 'login') await S.login(d.email.trim(), d.password);
      else if (kind === 'solicitud') S.toc(id, 'solicitud', { text: d.text });
      else if (kind === 'corregir') await S.corregeix(id, boto.value, d.motiu.trim(), boto.value === 'hora' ? new Date(d.ts).toISOString() : null);
      else if (kind === 'tancar') {
        const j = totes().find((x) => x.id === id), ts = new Date(d.ts).toISOString();
        if (Date.parse(ts) < Date.parse(j.darrer.ts) || Date.parse(ts) > Date.now()) throw new Error("L'hora de final ha de ser posterior a l'últim toc i no pot ser futura.");
        await S.afegeix({ jornada_id: id, user_id: j.user_id, tipus: 'fi', ts, data: { motiu: d.motiu.trim() } });
      }
      else if (kind === 'profiles' && !id) await S.altaUsuari(d);
      else { if (kind === 'profiles' && id === S.session.user_id) d.actiu = true; await S.desa(kind, id ? { id, ...d } : d); }
      ui.edit = null; ui.msg = '';
      if (document.activeElement) document.activeElement.blur();
      render();
    } catch (e) {
      ui.msg = e.message; if (boto) boto.disabled = false;
      // no es redibuixa el formulari: així no es perd el que s'ha escrit
      const p = document.createElement('p'); p.className = 'error'; p.setAttribute('role', 'alert'); p.textContent = e.message; f.appendChild(p);
    }
  });

  window.addEventListener('online', () => { S.onchange(); S.sync(); });
  window.addEventListener('offline', () => S.onchange());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { S.onchange(); S.sync(); } });
  setInterval(() => { S.onchange(); S.sync(); }, 30000);
  render();
  S.sync();
  if (!window.INCRUSTAT && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
})();
