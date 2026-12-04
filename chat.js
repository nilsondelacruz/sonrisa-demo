/* Simulador de WhatsApp – demo · Sonrisa Clínica Dental
 * Protocolo (igual que el escenario de Make):
 *   Petición  -> POST (formulario)  id, text, session
 *   Respuesta -> JSON { messages: [ {type:"text"|"buttons"|"list"|"input", ...} ] }
 * Si MAKE_WEBHOOK_URL está vacío, corre el mismo flujo aquí mismo (modo local).
 */
(function () {
  var CFG = window.SONRISA_CONFIG || {};
  var WEBHOOK = (CFG.MAKE_WEBHOOK_URL || "").trim();
  var $ = function (id) { return document.getElementById(id); };
  var msgsEl = $("msgs"), inp = $("inp"), sheet = $("sheet");
  var session = "web-" + Math.random().toString(36).slice(2, 10);
  var pending = null;      // {next, skip}
  var useLocal = !WEBHOOK;
  var busy = false;

  /* ---------- Datos de ejemplo (modo local) ---------- */
  var SERVICES = [
    { id: "limpieza", name: "Limpieza dental", price: "S/ 120" },
    { id: "evaluacion", name: "Evaluación", price: "S/ 40" },
    { id: "blanqueamiento", name: "Blanqueamiento", price: "S/ 450" },
    { id: "resina", name: "Resina / caries", price: "desde S/ 150" },
    { id: "ortodoncia", name: "Ortodoncia (consulta)", price: "Evaluación inicial" }
  ];
  var WEEK = ["09:00", "10:00", "11:00", "12:00", "15:00", "16:00", "17:00", "18:00"];
  var SAT = ["09:00", "10:00", "11:00", "12:00"];
  var MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  var DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  var STORE = "sonrisa-demo-citas";

  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function pretty(s) { var d = parse(s); return DIAS[d.getDay()] + " " + d.getDate() + " " + MESES[d.getMonth()]; }
  function booked() { try { return JSON.parse(localStorage.getItem(STORE) || "[]"); } catch (e) { return []; } }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function slotsOf(date) {
    var d = parse(date), dow = d.getDay();
    var base = dow === 0 ? [] : dow === 6 ? SAT : WEEK;
    var taken = booked().filter(function (b) { return b.fecha === date; }).map(function (b) { return b.hora; });
    return base.filter(function (h) { return hash(date + h) % 4 !== 0 && taken.indexOf(h) < 0; }); // ~25% ocupados de ejemplo
  }
  function nextDays() {
    var out = [], d = new Date(); d.setHours(0, 0, 0, 0);
    for (var i = 1; i < 30 && out.length < 5; i++) {
      var x = new Date(d); x.setDate(d.getDate() + i); var s = iso(x);
      if (slotsOf(s).length) out.push(s);
    }
    return out;
  }
  function svcName(id) { var s = SERVICES.filter(function (x) { return x.id === id; })[0]; return s ? s.name : id; }

  /* ---------- Respuestas (misma lógica que Make) ---------- */
  var T = function (text) { return { type: "text", text: text }; };
  var BTN = function (body, arr) { return { type: "buttons", body: body, buttons: arr }; };
  var BACK = [{ id: "MENU", title: "Volver al menú" }, { id: "AGENDAR", title: "Agendar cita" }];
  var PRECIOS = "💰 *Precios de referencia (DEMO)*\n• Evaluación: S/ 40\n• Limpieza dental: S/ 120\n• Resina: desde S/ 150\n• Blanqueamiento: S/ 450\n• Endodoncia: desde S/ 450\n• Ortodoncia: desde S/ 2,200\n• Implante: desde S/ 3,200";
  var UBIC = "📍 Av. Larco 1234, Miraflores, Lima (dirección ficticia)\n🕘 Lun–Vie 9:00–19:00 · Sáb 9:00–13:00";

  function menu(prefix) {
    return [{ type: "list", body: (prefix || "¡Hola! 👋 Soy el asistente virtual de Sonrisa Clínica Dental (demo). ¿Qué deseas hacer?"), button: "Ver opciones", rows: [
      { id: "AGENDAR", title: "Agendar cita", description: "Elige servicio, día y hora" },
      { id: "PRECIOS", title: "Precios", description: "Precios de referencia en soles" },
      { id: "UBICACION", title: "Ubicación", description: "Dirección y horarios" },
      { id: "HUMANO", title: "Hablar con una persona", description: "Te escribe alguien del equipo" }] }];
  }
  function clean(s) { return String(s || "").replace(/[|]/g, " ").replace(/\s+/g, " ").trim(); }

  function localBot(id, text) {
    id = id || "TEXT"; var p = id.split("|"), k = p[0];
    if (k === "MENU" || k === "TEXT") return { messages: menu() };
    if (k === "PRECIOS") return { messages: [T(PRECIOS), BTN("¿Algo más?", BACK)] };
    if (k === "UBICACION") return { messages: [T(UBIC), BTN("¿Algo más?", BACK)] };
    if (k === "HUMANO") return { messages: [T("👩‍⚕️ Listo, avisé al equipo. Una persona te escribirá en horario de atención (Lun–Vie 9–19 h)."), BTN("Mientras tanto:", [{ id: "MENU", title: "Volver al menú" }])] };
    if (k === "AGENDAR") return { messages: [{ type: "list", body: "¿Qué servicio necesitas?", button: "Elegir servicio", rows: SERVICES.map(function (s) { return { id: "SVC|" + s.id, title: s.name, description: s.price }; }) }] };
    if (k === "SVC") {
      var ds = nextDays();
      return { messages: [{ type: "list", body: "📅 ¿Qué día prefieres?", button: "Elegir día", rows: ds.map(function (d) { var n = slotsOf(d).length; return { id: "DIA|" + p[1] + "|" + d, title: pretty(d), description: n + " horas disponibles" }; }) }] };
    }
    if (k === "DIA") {
      var sl = slotsOf(p[2]).slice(0, 10);
      if (!sl.length) return { messages: [T("😕 Ese día ya no tiene horas libres."), BTN("¿Qué hacemos?", [{ id: "SVC|" + p[1], title: "Elegir otro día" }, { id: "MENU", title: "Volver al menú" }])] };
      return { messages: [{ type: "list", body: "🕐 Horas disponibles el " + pretty(p[2]) + ". Elige una:", button: "Elegir hora", rows: sl.map(function (h) { return { id: "SLOT|" + p[1] + "|" + p[2] + "|" + h, title: h, description: "Cita de 45 min" }; }) }] };
    }
    if (k === "SLOT") {
      if (slotsOf(p[2]).indexOf(p[3]) < 0) return { messages: [T("😕 Ese horario ya fue tomado."), BTN("Elige otro:", [{ id: "DIA|" + p[1] + "|" + p[2], title: "Ver otras horas" }])] };
      return { messages: [{ type: "input", body: "Perfecto, reservo el " + pretty(p[2]) + " a las " + p[3] + ". ¿Cuál es tu nombre?", kind: "name", placeholder: "Tu nombre", next: "NAME|" + p[1] + "|" + p[2] + "|" + p[3] }] };
    }
    if (k === "NAME") {
      var nm = clean(text); if (nm.length < 2) return { messages: [{ type: "input", body: "Necesito tu nombre para la cita 🙂", placeholder: "Tu nombre", next: id }] };
      return { messages: [{ type: "input", body: "Gracias, " + nm + ". ¿Cuál es tu número de celular?", kind: "phone", placeholder: "981 234 567", next: "PHONE|" + p[1] + "|" + p[2] + "|" + p[3] + "|" + nm }] };
    }
    if (k === "PHONE") {
      var ph = String(text || "").replace(/\D/g, ""); if (ph.length < 7) return { messages: [{ type: "input", body: "Ese número no parece válido. Escríbelo de nuevo (solo números).", placeholder: "981 234 567", next: id }] };
      return { messages: [{ type: "input", body: "¿Quieres recibir un recordatorio por correo? Escribe tu correo o toca Omitir.", kind: "email", placeholder: "tucorreo@ejemplo.com", next: "EMAIL|" + p[1] + "|" + p[2] + "|" + p[3] + "|" + p[4] + "|" + ph, skip: { id: "EMAIL|" + p[1] + "|" + p[2] + "|" + p[3] + "|" + p[4] + "|" + ph, text: "omitir", title: "Omitir" } }] };
    }
    if (k === "EMAIL") {
      var em = clean(text).toLowerCase(), skip = (em === "omitir" || em === "");
      if (!skip && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return { messages: [{ type: "input", body: "Ese correo no parece válido. Escríbelo de nuevo o toca Omitir.", placeholder: "tucorreo@ejemplo.com", next: id, skip: { id: id, text: "omitir", title: "Omitir" } }] };
      if (slotsOf(p[2]).indexOf(p[3]) < 0) return { messages: [T("😕 Justo ese horario fue tomado."), BTN("Elige otro:", [{ id: "DIA|" + p[1] + "|" + p[2], title: "Ver otras horas" }])] };
      var list = booked(); list.push({ servicio: p[1], fecha: p[2], hora: p[3], nombre: p[4], telefono: p[5], email: skip ? "" : em }); try { localStorage.setItem(STORE, JSON.stringify(list)); } catch (e) {}
      var out = { messages: [T("✅ *¡Cita confirmada!* (DEMO)\n👤 " + p[4] + "\n🦷 " + svcName(p[1]) + "\n📅 " + pretty(p[2]) + " a las " + p[3] + "\n📍 Av. Larco 1234, Miraflores\n\n" + (skip ? "Escribe *menú* para más opciones." : "Te enviaré un recordatorio a " + em + ".")), BTN("¿Algo más?", [{ id: "MENU", title: "Volver al menú" }])] };
      out.after = [{ delay: 9000, text: "⏰ *Recordatorio (DEMO):* hola " + p[4] + ", tu cita de " + svcName(p[1]) + " es el " + pretty(p[2]) + " a las " + p[3] + " en Sonrisa Clínica Dental. ¡Te esperamos!" }];
      return out;
    }
    return { messages: menu() };
  }

  /* ---------- Conexión con Make ---------- */
  function remoteBot(id, text) {
    var body = new URLSearchParams({ id: id || "TEXT", text: text || "", session: session });
    // Formulario = petición "simple": el navegador no hace preflight CORS.
    return fetch(WEBHOOK, { method: "POST", body: body }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }
  function ask(id, text) {
    if (useLocal) return Promise.resolve(localBot(id, text));
    return remoteBot(id, text).catch(function () {
      useLocal = true; setMode(); sys("No pude conectar con el servidor de citas. Sigo en modo local (horarios de ejemplo).");
      return localBot(id, text);
    });
  }

  /* ---------- Interfaz ---------- */
  function now() { var d = new Date(); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function fmt(t) { return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\*([^*\n]+)\*/g, "<b>$1</b>"); }
  function scroll() { msgsEl.scrollTop = msgsEl.scrollHeight; }
  function bubble(cls, text) {
    var b = document.createElement("div"); b.className = "b " + cls; b.innerHTML = fmt(text) + "<time>" + now() + "</time>";
    msgsEl.appendChild(b); scroll(); return b;
  }
  function sys(t) { bubble("sys", t); }
  function setMode() {
    $("mode").textContent = useLocal ? "Modo local: horarios de ejemplo (sin servidor)." : "Conectado a Make: las citas se guardan en Google Sheets.";
  }
  function typing(on) {
    var el = $("typing");
    if (on && !el) { el = document.createElement("div"); el.id = "typing"; el.className = "typing"; el.innerHTML = "<i></i><i></i><i></i>"; msgsEl.appendChild(el); scroll(); }
    if (!on && el) el.remove();
  }
  function disableOpts() { msgsEl.querySelectorAll(".opt").forEach(function (b) { b.disabled = true; }); }
  function addOptions(items, label) {
    var w = document.createElement("div"); w.className = "opts";
    items.forEach(function (it) {
      var b = document.createElement("button"); b.type = "button"; b.className = "opt"; b.textContent = it.title;
      b.addEventListener("click", function () { choose(it, b); }); w.appendChild(b);
    });
    msgsEl.appendChild(w); scroll();
  }
  function openList(m) {
    $("sheetTitle").textContent = m.button || "Opciones";
    var box = $("sheetRows"); box.innerHTML = "";
    m.rows.forEach(function (r) {
      var b = document.createElement("button"); b.type = "button"; b.className = "row";
      var t = document.createElement("b"); t.textContent = r.title; b.appendChild(t);
      if (r.description) { var s = document.createElement("span"); s.textContent = r.description; b.appendChild(s); }
      b.addEventListener("click", function () { sheet.hidden = true; choose(r); });
      box.appendChild(b);
    });
    sheet.hidden = false;
  }
  function choose(it, btn) {
    if (busy) return;
    disableOpts(); if (btn) btn.classList.add("picked");
    pending = null; bubble("out", it.title); go(it.id, it.text || "");
  }
  function render(res, i) {
    var list = (res && res.messages) || [];
    if (i >= list.length) { busy = false; typing(false); if (pending && window.innerWidth > 860) inp.focus({ preventScroll: true }); (res.after || []).forEach(function (a) { setTimeout(function () { bubble("in", a.text); }, a.delay); }); return; }
    var m = list[i];
    typing(true);
    setTimeout(function () {
      typing(false);
      if (m.type === "text") bubble("in", m.text);
      else if (m.type === "buttons") { bubble("in", m.body || "Elige una opción"); addOptions(m.buttons); }
      else if (m.type === "list") { bubble("in", m.body); addOptions([{ title: "☰ " + (m.button || "Ver opciones"), id: "__list" }].map(function (x) { return { title: x.title, id: x.id, list: m }; })); }
      else if (m.type === "input") {
        bubble("in", m.body); inp.placeholder = m.placeholder || "Escribe aquí"; pending = { next: m.next, kind: m.kind || "" };
        if (m.skip) addOptions([{ title: m.skip.title || "Omitir", id: m.skip.id, text: m.skip.text }]);
      }
      render(res, i + 1);
    }, i === 0 ? 450 : 650);
  }
  // los botones tipo lista abren la hoja inferior
  var _choose = choose;
  choose = function (it, btn) { if (it.list) { openList(it.list); return; } _choose(it, btn); };

  function go(id, text) { busy = true; ask(id, text).then(function (res) { render(res, 0); }); }
  function validate(kind, t) {
    if (kind === "name" && clean(t).length < 2) return "Necesito tu nombre para la cita 🙂";
    if (kind === "phone" && t.replace(/\D/g, "").length < 7) return "Ese número no parece válido. Escríbelo de nuevo (solo números).";
    if (kind === "email" && t.trim().toLowerCase() !== "omitir" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t.trim())) return "Ese correo no parece válido. Escríbelo de nuevo o toca Omitir.";
    return "";
  }
  function submitText() {
    var t = inp.value.trim(); if (!t || busy) return; inp.value = ""; disableOpts();
    bubble("out", t);
    var p = pending;
    if (p && p.kind) { var err = validate(p.kind, t); if (err) { setTimeout(function () { bubble("in", err); }, 350); return; } }
    pending = null; inp.placeholder = "Escribe un mensaje";
    go(p ? p.next : "TEXT", t);
  }
  function start() {
    msgsEl.innerHTML = ""; pending = null; busy = false; inp.value = ""; inp.placeholder = "Escribe un mensaje";
    sys(useLocal ? "Simulador de WhatsApp – demo · modo local (horarios de ejemplo)" : "Simulador de WhatsApp – demo");
    setMode(); bubble("out", "Hola"); go("MENU", "");
  }
  $("send").addEventListener("click", submitText);
  inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submitText(); } });
  $("sheetClose").addEventListener("click", function () { sheet.hidden = true; });
  sheet.addEventListener("click", function (e) { if (e.target === sheet) sheet.hidden = true; });
  $("reset").addEventListener("click", function () { try { localStorage.removeItem(STORE); } catch (e) {} start(); });
  window.__sonrisaLocalBot = localBot; // para pruebas
  start();
})();
