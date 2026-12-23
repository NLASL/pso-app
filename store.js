/* Dades: mode de prova (aquest aparell) o Supabase, amb cua per treballar sense cobertura. */
(function () {
  const mem = {};
  const ls = {
    get(k, d) { try { const v = localStorage.getItem('gv:' + k); return v ? JSON.parse(v) : (k in mem ? mem[k] : d); } catch { return k in mem ? mem[k] : d; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem('gv:' + k, JSON.stringify(v)); return true; } catch { return false; } },
    del(k) { delete mem[k]; try { localStorage.removeItem('gv:' + k); } catch {} }
  };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() :
    'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (crypto.getRandomValues(new Uint8Array(1))[0] & 15).toString(16)));
  const cfg = window.CONFIG || {};
  const demo = !cfg.url || !cfg.anonKey;
  const BUIT = { profiles: [], obres: [], tractors: [], maquines: [], events: [], correccions: [], en_us: [] };

  const llavor = () => ({
    ...BUIT,
    profiles: [{ id: 'xofer', nom: 'Xòfer de prova', email: 'xofer@prova', rol: 'xofer', actiu: true },
      { id: 'admin', nom: 'Admin', email: 'admin@prova', rol: 'admin', actiu: true }],
    obres: [{ id: 'o1', nom: 'Port de Barcelona', mode_banyera: 'viatges', fact_pauses: true, fact_espera: true, fact_avaries: false, capatas_email: '', tractors_ids: [], maquines_ids: [], viatges_previstos: null, actiu: true }],
    tractors: [{ id: 't1', matricula: '1234 ABC', actiu: true }, { id: 't2', matricula: '5678 DEF', actiu: true }],
    maquines: [{ id: 'm1', nom: 'Remolc banyera', tipus: 'banyera', color: '#1d4f7c', actiu: true },
      { id: 'm2', nom: 'Trailla D85', tipus: 'trailla', color: '#6b2c78', actiu: true },
      { id: 'm3', nom: 'Trailla D95', tipus: 'trailla', color: '#0f5f52', actiu: true }]
  });

  const S = { demo, ls, uuid, session: ls.get(demo ? 'demo-sessio' : 'sessio', null), db: BUIT, simOffline: false, error: '', onchange() {} };
  const uid = () => S.session && S.session.user_id;
  const cua = () => ls.get('cua:' + uid(), []);
  S.pendents = () => (uid() ? cua().length : 0);
  S.online = () => (demo ? !S.simOffline : navigator.onLine !== false);
  S.me = () => S.db.profiles.find((p) => p.id === uid()) || null;
  S.events = () => {
    const ids = new Set(S.db.events.map((e) => e.id));
    return S.db.events.concat(uid() ? cua().filter((e) => !ids.has(e.id)) : []);
  };
  function carrega() {
    if (demo) { S.db = ls.get('demo-db', null) || llavor(); if (!S.session) S.session = { user_id: 'xofer' }; }
    else S.db = (uid() && ls.get('cau:' + uid(), null)) || BUIT;
  }
  const desaDemo = () => ls.set('demo-db', S.db);

  /* ---- Supabase (REST) ---- */
  async function http(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
    if (auth) await refresca();
    const h = { apikey: cfg.anonKey, 'Content-Type': 'application/json', ...headers };
    if (auth && S.session) h.Authorization = 'Bearer ' + S.session.access_token;
    const r = await fetch(cfg.url + path, { method, headers: h, body: body && JSON.stringify(body) });
    const txt = await r.text();
    let j = null; try { j = txt ? JSON.parse(txt) : null; } catch {}
    if (!r.ok) { const e = new Error((j && (j.msg || j.message || j.error_description)) || 'Error ' + r.status); e.status = r.status; throw e; }
    return j;
  }
  const desaSessio = (t) => {
    S.session = { access_token: t.access_token, refresh_token: t.refresh_token, expira: Date.now() + t.expires_in * 1000, user_id: t.user.id };
    ls.set('sessio', S.session);
  };
  let refrescant = null;
  async function refresca() {
    if (!S.session || S.session.expira - Date.now() > 60000) return;
    refrescant = refrescant || http('/auth/v1/token?grant_type=refresh_token', { method: 'POST', auth: false, body: { refresh_token: S.session.refresh_token } })
      .then(desaSessio).finally(() => { refrescant = null; });
    await refrescant;
  }
  async function totes(path) {
    const out = [];
    for (let i = 0; ; i += 1000) {
      const l = await http(path, { headers: { Range: i + '-' + (i + 999), 'Range-Unit': 'items' } });
      out.push(...l);
      if (l.length < 1000) return out;
    }
  }

  S.login = async (email, password) => {
    desaSessio(await http('/auth/v1/token?grant_type=password', { method: 'POST', auth: false, body: { email, password } }));
    carrega();
    await S.sync();
  };
  S.logout = () => { S.session = null; ls.del('sessio'); S.db = BUIT; S.onchange(); }; // la cua pendent es conserva
  S.canviaRolDemo = (id) => { S.session = { user_id: id }; ls.set('demo-sessio', S.session); S.onchange(); };
  S.reiniciaDemo = () => { ls.del('demo-db'); ls.del('cua:xofer'); ls.del('cua:admin'); S.simOffline = false; S.session = null; ls.del('demo-sessio'); carrega(); S.onchange(); };

  let sincronitzant = null;
  S.sync = () => (sincronitzant = sincronitzant || fesSync().finally(() => { sincronitzant = null; }));
  async function fesSync() {
    if (!uid() || !S.online()) return;
    const user = uid();
    try {
      // 1. Enviar els tocs pendents, per ordre. Si un falla, es queda a la cua.
      for (const e of cua()) {
        if (demo) { if (!S.db.events.some((x) => x.id === e.id)) S.db.events.push(e); desaDemo(); }
        else await http('/rest/v1/events?on_conflict=id', { method: 'POST', body: e, headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' } });
        ls.set('cua:' + user, cua().filter((x) => x.id !== e.id));
      }
      // 2. Baixar les dades
      if (!demo) {
        const des = new Date(Date.now() - 62 * 864e5).toISOString();
        const [profiles, obres, tractors, maquines, events, correccions, en_us] = await Promise.all([
          totes('/rest/v1/profiles?select=*&order=nom'), totes('/rest/v1/obres?select=*&order=nom'),
          totes('/rest/v1/tractors?select=*&order=matricula'), totes('/rest/v1/maquines?select=*&order=nom'),
          totes('/rest/v1/events?select=*&ts=gte.' + des + '&order=ts,id'),
          totes('/rest/v1/correccions?select=*&order=ts,id'),
          http('/rest/v1/rpc/equips_en_us', { method: 'POST', body: {} })]);
        if (uid() !== user) return;
        S.db = { profiles, obres, tractors, maquines, events, correccions, en_us };
        ls.set('cau:' + user, S.db);
      }
      S.error = '';
    } catch (e) {
      if (e.status === 400 && /refresh/i.test(e.message)) S.logout();
      else S.error = e.status ? 'El servidor ha rebutjat la petició: ' + e.message : '';
    }
    S.onchange();
  }

  /* Un toc del xòfer: primer es guarda al mòbil, després s'envia. */
  S.toc = (jornada_id, tipus, data = {}) => {
    const e = { id: uuid(), jornada_id, user_id: uid(), tipus, ts: new Date().toISOString(), data };
    if (!ls.set('cua:' + uid(), cua().concat(e))) S.error = "Aquest mòbil no pot guardar dades. No tanquis l'app fins que s'enviïn.";
    S.onchange();
    S.sync();
    return e;
  };

  /* Accions de l'admin: necessiten connexió. */
  const calXarxa = () => { if (!S.online()) throw new Error('Sense connexió. Torna-ho a provar quan hi hagi cobertura.'); };
  S.desa = async (taula, fila) => {
    calXarxa();
    if (demo) {
      const l = S.db[taula], i = l.findIndex((x) => x.id === fila.id);
      if (i >= 0) l[i] = { ...l[i], ...fila }; else l.push({ actiu: true, id: uuid(), ...fila });
      desaDemo(); S.onchange(); return;
    }
    if (fila.id) await http('/rest/v1/' + taula + '?id=eq.' + encodeURIComponent(fila.id), { method: 'PATCH', body: fila });
    else await http('/rest/v1/' + taula, { method: 'POST', body: fila });
    await S.sync();
  };
  S.corregeix = async (event_id, accio, motiu, nou_ts = null) => {
    calXarxa();
    const c = { event_id, accio, motiu, nou_ts };
    if (demo) { S.db.correccions.push({ ...c, id: uuid(), autor_id: uid(), ts: new Date().toISOString() }); desaDemo(); S.onchange(); return; }
    await http('/rest/v1/correccions', { method: 'POST', body: c });
    await S.sync();
  };
  S.afegeix = async (e) => {
    calXarxa();
    const fila = { id: uuid(), ...e, data: { ...e.data, manual: true } };
    if (demo) { S.db.events.push(fila); desaDemo(); S.onchange(); return; }
    await http('/rest/v1/events', { method: 'POST', body: fila });
    await S.sync();
  };
  S.altaUsuari = async ({ nom, email, password, rol }) => {
    calXarxa();
    if (demo) return S.desa('profiles', { nom, email, rol });
    // signup amb la clau pública: no canvia la sessió de l'admin
    const r = await http('/auth/v1/signup', { method: 'POST', auth: false, body: { email, password } });
    const id = (r.user || r).id;
    await http('/rest/v1/profiles', { method: 'POST', body: { id, nom, email, rol } });
    await S.sync();
  };

  carrega();
  window.Store = S;
})();
