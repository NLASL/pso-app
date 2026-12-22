/* Càlcul d'una jornada a partir dels tocs (esdeveniments). Sense pantalla ni xarxa. */
(function (g) {
  const HORA_TALL = 4; // abans de les 4:00 encara compta com el dia anterior
  function diaLaboral(ts) {
    const d = new Date(new Date(ts).getTime() - HORA_TALL * 3600e3);
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  const CAT = {
    avaria: 'Avaria', espera_carrega: 'Espera a la càrrega', espera_descarrega: 'Espera a la descàrrega',
    transit: 'Trànsit o accés tallat', accident: 'Accident', altres: 'Altres'
  };
  const grup = (c) => (c === 'avaria' || c === 'accident' ? 'avaria' : 'espera');

  /* Aplica les correccions de l'admin i els "desfer". L'original no es modifica mai. */
  function efectius(events, correccions) {
    const cor = [...(correccions || [])].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    const hora = {}, fora = new Set();
    for (const c of cor) {
      if (c.accio === 'hora') hora[c.event_id] = c.nou_ts;
      if (c.accio === 'anular') fora.add(c.event_id);
    }
    for (const e of events) if (e.tipus === 'desfer') fora.add(e.data.ref);
    return events
      .filter((e) => e.tipus !== 'desfer' && !fora.has(e.id))
      .map((e) => (hora[e.id] ? { ...e, ts: hora[e.id], ts_original: e.ts } : e))
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  }

  function jornada(events, correccions, ara) {
    const ev = efectius(events, correccions);
    const ini = ev.find((e) => e.tipus === 'inici');
    if (!ini) return null;
    const j = {
      id: ini.jornada_id, user_id: ini.user_id, dia: diaLaboral(ini.ts), inici: ini.ts, fi: null,
      obra_id: ini.data.obra_id, tractor_id: ini.data.tractor_id, maquina_id: ini.data.maquina_id,
      viatges: 0, carregada: false, estat: 'treballant', aturada: null, darrer: ini, events: ev,
      ms: { pausa: 0, avaria: 0, espera: 0 }
    };
    let obert = null; // {tipus, des, categoria}
    const tanca = (ts) => {
      if (obert) j.ms[obert.tipus] += Math.max(0, Date.parse(ts) - obert.des);
      obert = null;
    };
    for (const e of ev) {
      const t = Date.parse(e.ts);
      if (t < Date.parse(ini.ts) || j.fi || e.tipus === 'solicitud') continue;
      j.darrer = e;
      if (e.tipus === 'canvi') { j.tractor_id = e.data.tractor_id; j.maquina_id = e.data.maquina_id; }
      else if (e.tipus === 'carrega') j.carregada = true;
      else if (e.tipus === 'descarrega') { if (j.carregada) j.viatges++; j.carregada = false; }
      else if (e.tipus === 'pausa' && !obert) obert = { tipus: 'pausa', des: t };
      else if (e.tipus === 'incidencia' && e.data.atura) {
        tanca(e.ts); obert = { tipus: grup(e.data.categoria), des: t, categoria: e.data.categoria };
      }
      else if (e.tipus === 'represa') tanca(e.ts);
      else if (e.tipus === 'fi') { tanca(e.ts); j.fi = e.ts; }
    }
    if (j.fi) j.estat = 'tancada';
    else {
      if (obert) { j.estat = obert.tipus === 'pausa' ? 'pausa' : 'aturada'; j.aturada = obert; }
      if (j.dia !== diaLaboral(ara)) j.estat = 'pendent'; // l'admin ha de posar l'hora de final
    }
    if (j.estat !== 'pendent') {
      const final = j.fi || ara;
      tanca(final);
      j.ms.total = Math.max(0, Date.parse(final) - Date.parse(j.inici));
    }
    return j;
  }

  /* Hores treballades (registre laboral) i hores facturables (client) són dues xifres diferents. */
  function totals(j, obra, maquina) {
    const perHores = (maquina && maquina.tipus === 'trailla') || (obra && obra.mode_banyera === 'hores');
    if (j.estat === 'pendent') return { perHores, treballades: null, facturables: null };
    let f = j.ms.total;
    if (obra && !obra.fact_pauses) f -= j.ms.pausa;
    if (obra && !obra.fact_avaries) f -= j.ms.avaria;
    if (obra && !obra.fact_espera) f -= j.ms.espera;
    return { perHores, treballades: j.ms.total - j.ms.pausa, facturables: perHores ? Math.max(0, f) : null };
  }

  function jornades(events, correccions, ara) {
    const m = new Map();
    for (const e of events) { if (!m.has(e.jornada_id)) m.set(e.jornada_id, []); m.get(e.jornada_id).push(e); }
    return [...m.values()].map((l) => jornada(l, correccions, ara)).filter(Boolean)
      .sort((a, b) => Date.parse(b.inici) - Date.parse(a.inici));
  }

  const durada = (ms) => {
    if (ms == null) return 'pendent';
    const m = Math.round(ms / 60000);
    return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
  };
  const api = { diaLaboral, efectius, jornada, jornades, totals, durada, CAT };
  if (typeof module !== 'undefined') module.exports = api; else g.Core = api;
})(this);
