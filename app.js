/* Points Tracker - shared front-end code (all pages).
 * Data never lives in this file: every number comes from the Apps Script API after a password login. */
"use strict";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TYPE = { POINT: "Point", BM: "BM", MANDALAM: "Mandalam", IN: "Others IN", OUT: "Others OUT" };
const TYPE_LABEL = { "Point": "Points", "BM": "BM", "Mandalam": "Mandalam", "Others IN": "Others In", "Others OUT": "Others Out" };
const PROGRAMS = [
  { key: "POINTS", label: "Points", type: TYPE.POINT, page: "points.html" },
  { key: "BM", label: "BM", type: TYPE.BM, page: "bm.html" },
];
const APP = { data: null, session: null };

/* ---------------------------------------------------------------- DOM helpers */
const $ = (id) => document.getElementById(id);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}
function field(labelText, input) { const w = el("div"); const l = el("label", "", labelText); w.append(l, input); w.labelEl = l; return w; }
function option(value, text) { const o = el("option", "", text); o.value = value; return o; }
const r2 = (n) => Math.round(n * 100) / 100;
const newId = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : "r-" + Date.now() + "-" + Math.random().toString(16).slice(2));
const todayStr = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

function toast(text, bad) {
  const t = el("div", "toast" + (bad ? " bad" : ""), text);
  t.setAttribute("role", "status");
  document.body.append(t);
  setTimeout(() => t.classList.add("show"), 10);
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, bad ? 6000 : 3500);
}
function loading(text) { const d = el("div", "loading", text || "Loading…"); d.setAttribute("aria-live", "polite"); return d; }
function errBox(text) { const d = el("div", "err", text); d.setAttribute("role", "alert"); return d; }

/* calligraphy background (decorative) */
function addBackground() {
  if (document.querySelector(".calli")) return;
  const d = el("div", "calli"); d.setAttribute("aria-hidden", "true");
  d.innerHTML = '<span class="a">بسم الله الرحمن الرحيم</span><span class="b">الصدقة</span><span class="c">جزاكم الله خيرا</span>';
  document.body.prepend(d);
}

/* crescent and star ornament */
const CRESCENT = '<svg viewBox="0 0 32 32" aria-hidden="true" width="22" height="22"><path fill="currentColor" d="M21.5 3.2a13 13 0 1 0 0 25.6A10.5 10.5 0 0 1 21.5 3.2z"/><path fill="currentColor" d="M25.5 9l1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.7 1.4.5-3-2.2-2.1 3-.4z"/></svg>';
function addFooter() {
  if (document.querySelector(".site-foot")) return;
  const f = el("footer", "site-foot");
  f.innerHTML = '<div class="ar">جزاكم الله خيرا</div><div>&ldquo;Charity does not decrease wealth.&rdquo; &mdash; Hadith, Sahih Muslim</div>';
  document.body.append(f);
}

/* ---------------------------------------------------------------- session + API */
const Session = {
  get() { try { return JSON.parse(sessionStorage.getItem("pt_session") || "null"); } catch (e) { return null; } },
  set(v) { try { sessionStorage.setItem("pt_session", JSON.stringify(v)); return true; } catch (e) { return false; } },
  clear() { try { sessionStorage.removeItem("pt_session"); } catch (e) { /* ignore */ } },
};

async function call(action, payload) {
  const s = Session.get();
  let r;
  try { r = await api(action, Object.assign({ token: s && s.token }, payload || {})); }
  catch (e) { return { ok: false, error: e.message }; }
  if (r && r.code === "AUTH") { Session.clear(); location.replace("index.html"); }
  return r;
}

async function refresh() {
  const d = await call("getData");
  if (d.ok) APP.data = d;
  return d;
}

async function logout() {
  await call("logout");
  Session.clear();
  location.replace("index.html");
}

/** Start a protected page: checks the session, draws the menu, loads data, then calls render(data, mainElement). */
async function boot(opts) {
  addBackground(); addFooter();
  const s = Session.get();
  if (!s || !s.token) { location.replace("index.html"); return; }
  if (opts.adminOnly && s.user.role !== "Admin") { location.replace("index.html"); return; }
  APP.session = s;
  renderNav(opts.page, s.user);
  const main = $("main");
  main.replaceChildren(loading());
  const d = await refresh();
  if (!d.ok) { main.replaceChildren(errBox(d.error || "Could not load data")); return; }
  const draw = () => { main.replaceChildren(); opts.render(APP.data, main, draw); };
  draw();
}

function renderNav(active, user) {
  const nav = $("nav"); nav.replaceChildren();
  const inner = el("div", "in");
  const br = el("span", "brand"); br.innerHTML = CRESCENT; br.append(document.createTextNode("Points")); inner.append(br);
  const links = [["index.html", "Home", "home"], ["points.html", "Points", "points"], ["bm.html", "BM", "bm"], ["transactions.html", "Transactions", "txns"]];
  if (user.role === "Admin") links.push(["members.html", "Members", "members"], ["admin.html", "Users / Admin", "admin"]);
  links.forEach(([href, text, key]) => { const a = el("a", key === active ? "on" : "", text); a.href = href; if (key === active) a.setAttribute("aria-current", "page"); inner.append(a); });
  const sp = el("span", "grow"); inner.append(sp);
  inner.append(el("span", "who muted", user.name));
  const b = el("button", "ghost", "Logout"); b.onclick = logout; inner.append(b);
  nav.append(inner);
}

/* ---------------------------------------------------------------- calculations */
function nowIdx(year) { const d = new Date(); return d.getFullYear() < year ? -1 : d.getFullYear() > year ? 11 : d.getMonth(); }
function monthStatus(rec, i, idx) {
  const paid = rec.months[i];
  if (rec.points > 0 && paid >= rec.points) return "paid";
  if (paid > 0) return "partial";
  return i <= idx ? "pending" : "upcoming";
}
function summarize(rec, year) {
  const idx = nowIdx(year), paid = [], unpaid = [], overdue = [];
  rec.months.forEach((v, i) => {
    const st = monthStatus(rec, i, idx);
    if (st === "paid") paid.push(i); else { unpaid.push(i); if (i <= idx) overdue.push(i); }
  });
  return { paid, unpaid, overdue };
}
/** [0,1,2,4] -> "Jan–Mar, May" */
function monthList(ix) {
  const out = []; let i = 0;
  while (i < ix.length) {
    let j = i; while (j + 1 < ix.length && ix[j + 1] === ix[j] + 1) j++;
    out.push(j - i >= 2 ? MONTHS[ix[i]] + "–" + MONTHS[ix[j]] : ix.slice(i, j + 1).map((k) => MONTHS[k]).join(", "));
    i = j + 1;
  }
  return out.join(", ");
}
const totalBalance = (m) => PROGRAMS.reduce((s, p) => s + (m.programs[p.key] ? m.programs[p.key].overallBalance : 0), 0);

/* ---------------------------------------------------------------- WhatsApp (Click to Chat) */
/** Local or international number -> digits for wa.me (no +, no leading zeros). */
function waNumber(raw) {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 && d[0] === "0") d = COUNTRY_CODE + d.slice(1);
  else if (d.length === 9) d = COUNTRY_CODE + d;
  return d.length >= 10 && d.length <= 15 ? d : "";
}
function waMessage(m, txns) {
  const y = APP.data.year, idx = nowIdx(y);
  const when = new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  const lines = ["Assalamu alaikum " + m.name + ",", "", "Balance as of " + when];
  let total = 0;
  PROGRAMS.forEach((p) => {
    const rec = m.programs[p.key]; if (!rec) return;
    const s = summarize(rec, y); total += rec.overallBalance;
    const due = s.overdue;                                   // months up to the current month that are not fully paid
    lines.push("", p.label + " (" + fmt(rec.points) + " per month): " + fmt(rec.overallBalance),
      due.length ? "Pending: " + monthList(due) : "Up to date" + (idx >= 0 ? " till " + MONTHS[idx] : ""));
    if (rec.netPendingLY > 0) lines.push("Last year pending: " + fmt(rec.netPendingLY));
  });
  lines.push("", "Total balance: " + fmt(total));
  const last = (txns || []).find((t) => !t.void);
  if (last) lines.push("", "Latest transaction: " + last.date + " " + (TYPE_LABEL[last.type] || last.type) + (last.month ? " " + last.month : "") + " " + (last.credit ? "+" + fmt(last.credit) : "-" + fmt(last.debit)));
  lines.push("", WA_REMARK);
  return lines.join("\n");
}
/** Returns an <a> that opens WhatsApp with the message pre-filled. The sender must still press Send. */
function waButton(m, txns, label) {
  const num = waNumber(m.whatsapp || m.mobile);
  const a = el("a", "btn wa" + (num ? "" : " disabled"), label || "WhatsApp");
  if (num) {
    a.href = "https://wa.me/" + num + "?text=" + encodeURIComponent(waMessage(m, txns));
    a.target = "_blank"; a.rel = "noopener";
  } else { a.title = "No valid WhatsApp number"; a.setAttribute("aria-disabled", "true"); }
  return a;
}
const txnsOf = (m) => (APP.data.txns || []).filter((t) => t.mobile === m.mobile);

/* ---------------------------------------------------------------- small widgets */
function tile(k, v, cls) { const t = el("div", "tile " + (cls || "")); t.append(el("div", "k", k), el("div", "v", v)); return t; }
function pill(status) { const labels = { paid: "Paid", partial: "Partial", pending: "Unpaid", upcoming: "Upcoming" }; return el("span", "pill " + (status === "pending" ? "due" : status), labels[status] || status); }

function txnTable(list, opts) {
  opts = opts || {};
  const wrap = el("div", "scroll"), t = el("table"), hr = el("tr");
  const heads = ["Date", "Type"].concat(opts.showUser ? ["Member"] : []).concat(["Month", "Credit", "Debit", "Balance", "Remarks"]).concat(opts.actions ? [""] : []);
  heads.forEach((h) => hr.append(el("th", "", h))); t.append(hr);
  list.forEach((x) => {
    const tr = el("tr", x.void ? "void" : "");
    tr.append(el("td", "", x.date), el("td", "", TYPE_LABEL[x.type] || x.type));
    if (opts.showUser) tr.append(el("td", "", x.name || "—"));
    tr.append(el("td", "", x.month), el("td", "cr", x.credit ? fmt(x.credit) : ""), el("td", "dr", x.debit ? fmt(x.debit) : ""),
      el("td", "", x.balance === null ? "" : fmt(x.balance)), el("td", "desc", x.remarks));
    if (opts.actions) { const td = el("td"); if (!x.void) td.append(...opts.actions(x)); tr.append(td); }
    t.append(tr);
  });
  if (!list.length) { const tr = el("tr"); const td = el("td", "desc", "No transactions"); td.colSpan = heads.length; tr.append(td); t.append(tr); }
  wrap.append(t); return wrap;
}

/* ---------------------------------------------------------------- record form (admin) */
/** opts: { types:[TYPE.*], title, onSaved } */
function recordForm(opts) {
  const D = APP.data, S = { type: opts.types[0], mobile: "", sel: new Set(), reqId: newId() };
  const card = el("div", "card"); card.append(el("h2", "", opts.title));

  const dateIn = el("input"); dateIn.type = "date"; dateIn.value = todayStr(); dateIn.required = true;
  const typeSel = el("select"); opts.types.forEach((t) => typeSel.append(option(t, TYPE_LABEL[t] + (t === TYPE.MANDALAM || t === TYPE.OUT ? " (debit)" : " (credit)"))));
  const memSel = el("select"), memWrap = field("Member", memSel);
  const info = el("div", "note");
  const chips = el("div", "chips"), chipWrap = field("Months (tick one or more, or leave empty to fill the earliest pending months)", chips);
  const allBtn = el("button", "ghost small", "Tick all pending"); allBtn.type = "button";
  const amtIn = el("input"); amtIn.type = "number"; amtIn.min = "0"; amtIn.step = "any"; amtIn.inputMode = "decimal"; amtIn.required = true;
  const amtWrap = field("Amount", amtIn);
  const remIn = el("input"); remIn.maxLength = 200; const remWrap = field("Remarks", remIn);
  const preview = el("div", "note");
  const msg = el("div"); msg.setAttribute("aria-live", "polite");
  const btn = el("button", "full", "Save"); btn.type = "submit";
  const form = el("form"); form.noValidate = true;
  form.append(field("Date", dateIn));
  if (opts.types.length > 1) form.append(field("Type", typeSel));
  form.append(memWrap, info, chipWrap, allBtn, amtWrap, preview, remWrap, msg, btn);
  card.append(form);

  const isMember = () => S.type === TYPE.POINT || S.type === TYPE.BM;
  const progKey = () => (S.type === TYPE.POINT ? "POINTS" : "BM");
  const member = () => D.members.find((m) => m.mobile === S.mobile && m.programs[progKey()]);

  function items() {
    if (isMember()) {
      const m = member(); if (!m) return [];
      const rec = m.programs[progKey()], out = [];
      if (rec.netPendingLY > 0) out.push({ key: "LY", label: "Last year", pend: rec.netPendingLY });
      rec.months.forEach((v, i) => { const p = r2(rec.points - v); if (p > 0) out.push({ key: String(i), label: MONTHS[i], pend: p }); });
      return out;
    }
    if (S.type === TYPE.MANDALAM) return D.mandalam.map((x, i) => ({ key: String(i), label: x.month, pend: r2(x.due - x.paid) })).filter((x) => x.pend > 0);
    return [];
  }

  function buildMembers() {
    memSel.replaceChildren(option("", "— select member —"));
    if (!isMember()) return;
    D.members.filter((m) => m.programs[progKey()]).forEach((m) => {
      const rec = m.programs[progKey()];
      memSel.append(option(m.mobile, m.name + " · " + m.mobile + " · balance " + fmt(rec.overallBalance)));
    });
    memSel.value = S.mobile;
  }
  function recalc() {
    const sum = items().filter((x) => S.sel.has(x.key)).reduce((s, x) => s + x.pend, 0);
    if (S.sel.size) amtIn.value = sum ? String(r2(sum)) : "";
    showPreview();
  }
  function showPreview() {
    const all = items(), amount = Number(amtIn.value);
    preview.textContent = "";
    if (!(amount > 0) || !all.length) return;
    let chosen = all.filter((x) => S.sel.has(x.key));
    if (!chosen.length) { let acc = 0; chosen = []; for (let i = 0; i < all.length && acc < amount - 0.001; i++) { chosen.push(all[i]); acc += all[i].pend; } }
    let left = amount; const parts = [];
    chosen.forEach((x, i) => { let a = Math.min(left, x.pend); left = r2(left - a); if (i === chosen.length - 1) a += left; if (a > 0) parts.push(x.label + " " + fmt(r2(a))); });
    preview.textContent = "Will be saved as: " + parts.join(", ");
  }
  function buildChips() {
    chips.replaceChildren();
    const list = items();
    S.sel = new Set([...S.sel].filter((k) => list.some((x) => x.key === k)));
    list.forEach((x) => {
      const lab = el("label", "chip" + (S.sel.has(x.key) ? " on" : ""));
      const cb = el("input"); cb.type = "checkbox"; cb.checked = S.sel.has(x.key);
      cb.onchange = () => { cb.checked ? S.sel.add(x.key) : S.sel.delete(x.key); lab.classList.toggle("on", cb.checked); recalc(); };
      lab.append(cb, document.createTextNode(x.label + " "), el("small", "", fmt(x.pend))); chips.append(lab);
    });
    const needs = isMember() ? !!S.mobile : S.type === TYPE.MANDALAM;
    chipWrap.classList.toggle("hidden", !needs);
    allBtn.classList.toggle("hidden", !needs || !list.length);
    if (needs && !list.length) chips.append(el("span", "muted", "Nothing pending — all months are paid."));
  }
  function layout() {
    memWrap.classList.toggle("hidden", !isMember());
    const other = S.type === TYPE.IN || S.type === TYPE.OUT;
    remWrap.labelEl.textContent = other ? "Description (required)" : "Remarks (optional)";
    const m = member(), rec = m && m.programs[progKey()];
    info.textContent = rec ? "Points " + fmt(rec.points) + " per month · collected " + fmt(rec.paidCY) + " · balance " + fmt(rec.overallBalance)
      : S.type === TYPE.MANDALAM ? "Mandalam paid so far: " + fmt(D.mandalam.reduce((s, x) => s + x.paid, 0)) + " of " + fmt(D.mandalam.reduce((s, x) => s + x.due, 0)) : "";
    info.classList.toggle("hidden", !info.textContent);
    btn.textContent = "Save " + TYPE_LABEL[S.type];
  }

  typeSel.onchange = () => { S.type = typeSel.value; S.mobile = ""; S.sel = new Set(); amtIn.value = ""; buildMembers(); buildChips(); layout(); showPreview(); };
  memSel.onchange = () => { S.mobile = memSel.value; S.sel = new Set(); amtIn.value = ""; buildChips(); layout(); showPreview(); };
  amtIn.oninput = showPreview;
  allBtn.onclick = () => { items().forEach((x) => S.sel.add(x.key)); buildChips(); recalc(); };

  form.onsubmit = async (ev) => {
    ev.preventDefault(); msg.replaceChildren();
    const amount = Number(amtIn.value);
    const bad = (t) => msg.replaceChildren(errBox(t));
    if (!dateIn.value) return bad("Choose a date");
    if (isMember() && !S.mobile) return bad("Select a member");
    if (!(amount > 0)) return bad("Enter an amount greater than 0");
    if ((S.type === TYPE.IN || S.type === TYPE.OUT) && !remIn.value.trim()) return bad("Enter a description");
    btn.disabled = true; const label = btn.textContent; btn.textContent = "Saving…";
    const send = (extra) => call("pay", Object.assign({ type: S.type, mobile: S.mobile, months: [...S.sel], amount, date: dateIn.value, remarks: remIn.value, requestId: S.reqId }, extra));
    try {
      let r = await send();
      if (!r.ok && r.code === "DUPLICATE" && confirm(r.error + "\n\nRecord it anyway?")) r = await send({ allowDuplicate: true });
      if (!r.ok) return bad(r.error);
      toast("Saved: " + r.txns.map((t) => (t.month ? t.month + " " : "") + fmt(t.credit || t.debit)).join(", ") + " · in-hand " + fmt(r.inHand));
      await refresh();
      if (opts.onSaved) opts.onSaved();
    } finally { btn.disabled = false; btn.textContent = label; }
  };

  buildMembers(); buildChips(); layout();
  return card;
}

/* ================================================================ PAGES */

/* ---------------------------------------------------------------- Home */
function renderHome(D, main) {
  const isAdmin = D.user.role === "Admin";
  const head = el("div", "top"); const hw = el("div");
  hw.append(el("h1", "", "Hello, " + D.user.name), el("div", "muted", "Year " + D.year + (isAdmin ? " · Admin" : "")));
  head.append(hw); main.append(head);
  if (isAdmin) homeAdmin(D, main); else homeMember(D, main);
}

function programTiles(rec, year) {
  const s = summarize(rec, year), tiles = el("div", "tiles");
  tiles.append(tile("Balance to give", fmt(rec.overallBalance), rec.overallBalance > 0 ? "warn" : "ok"),
    tile("Collected " + year, fmt(rec.paidCY), "ok"),
    tile("Paid months", s.paid.length + " of 12"),
    tile("Overdue months", String(s.overdue.length), s.overdue.length ? "warn" : "ok"));
  return { tiles, s };
}

function homeMember(D, main) {
  const m = D.members[0];
  if (!m) { main.append(errBox("Your record was not found. Please contact the admin.")); return; }
  const hero = el("div", "hero");
  hero.append(el("div", "k", "Balance to give today"), el("div", "v", fmt(totalBalance(m)) + " pts"));
  main.append(hero);
  PROGRAMS.forEach((p) => {
    const rec = m.programs[p.key]; if (!rec) return;
    const card = el("div", "card"); const h = el("div", "mhead");
    const link = el("a", "", "View months →"); link.href = p.page;
    h.append(el("h2", "", p.label + " — " + fmt(rec.points) + " per month"), link); card.append(h);
    const { tiles, s } = programTiles(rec, D.year); card.append(tiles);
    card.append(el("p", "note", "Paid: " + (s.paid.length ? monthList(s.paid) : "none") + "  ·  Unpaid: " + (s.unpaid.length ? monthList(s.unpaid) : "none")));
    if (rec.netPendingLY > 0) card.append(el("p", "note", "Pending from last year: " + fmt(rec.netPendingLY)));
    main.append(card);
  });
  const rc = el("div", "card"); rc.append(el("h2", "", "Recent transactions"), txnTable(D.txns.slice(0, 5)));
  const more = el("a", "", "All transactions →"); more.href = "transactions.html"; rc.append(more); main.append(rc);
  const w = el("div", "card"); w.append(el("h2", "", "WhatsApp"), el("p", "note", "Opens WhatsApp with your balance summary. Press Send there."), waButton(m, D.txns, "Send my balance to WhatsApp"));
  main.append(w);
}

function homeAdmin(D, main) {
  const members = D.members;
  const sum = (k) => members.reduce((s, m) => s + (m.programs[k] ? m.programs[k].overallBalance : 0), 0);
  const mDue = D.mandalam.reduce((s, x) => s + x.due, 0), mPaid = D.mandalam.reduce((s, x) => s + x.paid, 0);
  const tiles = el("div", "tiles");
  tiles.append(tile("Members", String(members.length)), tile("Points to collect", fmt(sum("POINTS")), "warn"), tile("BM to collect", fmt(sum("BM")), "warn"),
    tile("In-hand balance", fmt(D.inHand), D.inHand < 0 ? "warn" : "ok"), tile("Mandalam paid", fmt(mPaid) + " / " + fmt(mDue)),
    tile("Ledger rows used", D.transUsed + " / " + D.transLimit, D.transUsed > D.transLimit - 30 ? "warn" : ""));
  main.append(tiles);

  const card = el("div", "card"); card.append(el("h2", "", "Members"));
  const q = el("input"); q.type = "search"; q.placeholder = "Search name or mobile"; q.setAttribute("aria-label", "Search members");
  const stSel = el("select"); stSel.setAttribute("aria-label", "Payment status");
  [["all", "All members"], ["due", "Has balance to give"], ["clear", "Fully paid"]].forEach(([v, t]) => stSel.append(option(v, t)));
  const moSel = el("select"); moSel.setAttribute("aria-label", "Unpaid in month"); moSel.append(option("", "Any month"));
  MONTHS.forEach((mn, i) => moSel.append(option(String(i), "Unpaid in " + mn)));
  const bar = el("div", "filters"); bar.append(q, stSel, moSel); card.append(bar);
  const wrap = el("div", "scroll"); card.append(wrap);

  const draw = () => {
    wrap.replaceChildren();
    const s = q.value.trim().toLowerCase(), mo = moSel.value, st = stSel.value;
    const list = members.filter((m) => {
      if (s && !(m.name.toLowerCase().includes(s) || m.mobile.includes(s))) return false;
      const bal = totalBalance(m);
      if (st === "due" && !(bal > 0)) return false;
      if (st === "clear" && bal > 0) return false;
      if (mo !== "") return PROGRAMS.some((p) => { const r = m.programs[p.key]; return r && r.points > 0 && r.months[Number(mo)] < r.points; });
      return true;
    });
    const t = el("table"), hr = el("tr");
    ["Member", "Points", "BM", "Total", "Months paid", "WhatsApp"].forEach((h) => hr.append(el("th", "", h))); t.append(hr);
    list.forEach((m) => {
      const tr = el("tr"), nm = el("td"); nm.append(el("div", "", m.name), el("small", "muted", m.mobile));
      tr.append(nm);
      PROGRAMS.forEach((p) => tr.append(el("td", "", m.programs[p.key] ? fmt(m.programs[p.key].overallBalance) : "–")));
      tr.append(el("td", "", fmt(totalBalance(m))));
      const mp = PROGRAMS.map((p) => m.programs[p.key] ? p.label[0] + " " + summarize(m.programs[p.key], D.year).paid.length + "/12" : "").filter(Boolean).join(" · ");
      tr.append(el("td", "", mp));
      const w = el("td"); w.append(waButton(m, txnsOf(m), "WhatsApp")); tr.append(w);
      t.append(tr);
    });
    if (!list.length) { const tr = el("tr"), td = el("td", "desc", "No members match"); td.colSpan = 6; tr.append(td); t.append(tr); }
    wrap.append(t);
  };
  [q, stSel, moSel].forEach((x) => x.addEventListener("input", draw)); draw();
  main.append(card);

  const rc = el("div", "card"); rc.append(el("h2", "", "Recent transactions"), txnTable(D.txns.slice(0, 8), { showUser: true }));
  const more = el("a", "", "All transactions →"); more.href = "transactions.html"; rc.append(more); main.append(rc);
}

/* ---------------------------------------------------------------- Points / BM page */
function renderProgram(prog) {
  return function (D, main, redraw) {
    const isAdmin = D.user.role === "Admin";
    main.append(el("h1", "", prog.label), el("div", "muted", "Year " + D.year));
    if (isAdmin) {
      const det = el("details", "card"); det.open = true; det.append(el("summary", "", "Add " + prog.label));
      det.append(recordForm({ types: [prog.type], title: "Add " + prog.label, onSaved: redraw }));
      det.querySelector(".card").classList.remove("card"); det.querySelector("h2").remove();
      main.append(det);
    }
    const mem = D.members.filter((m) => m.programs[prog.key]);
    if (!isAdmin) {
      const m = mem[0];
      if (!m) { main.append(el("div", "card", "You are not enrolled in " + prog.label + ".")); return; }
      const rec = m.programs[prog.key], card = el("div", "card");
      const { tiles } = programTiles(rec, D.year); card.append(tiles);
      if (rec.netPendingLY > 0) card.append(el("p", "note", "Pending from last year: " + fmt(rec.netPendingLY)));
      const idx = nowIdx(D.year), t = el("table"), hr = el("tr");
      ["Month", "Due", "Paid", "Balance", ""].forEach((h) => hr.append(el("th", "", h))); t.append(hr);
      rec.months.forEach((v, i) => {
        const tr = el("tr"); tr.append(el("td", "", MONTHS[i]), el("td", "", fmt(rec.points)), el("td", "", fmt(v)), el("td", "", fmt(Math.max(0, rec.points - v))));
        const td = el("td"); td.append(pill(monthStatus(rec, i, idx))); tr.append(td); t.append(tr);
      });
      card.append(t); main.append(card); return;
    }
    // admin matrix
    const card = el("div", "card"); card.append(el("h2", "", "All members — " + prog.label));
    const q = el("input"); q.type = "search"; q.placeholder = "Search name or mobile"; q.setAttribute("aria-label", "Search members");
    const stSel = el("select"); stSel.setAttribute("aria-label", "Status");
    [["all", "All"], ["due", "Has unpaid months"], ["clear", "All paid"]].forEach(([v, t]) => stSel.append(option(v, t)));
    const bar = el("div", "filters"); bar.append(q, stSel); card.append(bar);
    card.append(el("div", "legend", "")); const lg = card.lastChild;
    [["paid", "Paid"], ["partial", "Part-paid"], ["pending", "Unpaid (due)"], ["upcoming", "Not yet due"]].forEach(([k, t]) => lg.append(el("span", "cell st-" + k, t)));
    const wrap = el("div", "scroll matrix"); card.append(wrap);
    const idx = nowIdx(D.year);
    const draw = () => {
      wrap.replaceChildren();
      const s = q.value.trim().toLowerCase(), st = stSel.value;
      const list = mem.filter((m) => {
        if (s && !(m.name.toLowerCase().includes(s) || m.mobile.includes(s))) return false;
        const r = m.programs[prog.key], unpaid = summarize(r, D.year).unpaid.length > 0 || r.netPendingLY > 0;
        return st === "all" || (st === "due" ? unpaid : !unpaid);
      });
      const t = el("table"), hr = el("tr");
      ["Member", "Per month"].concat(MONTHS).concat(["Last yr", "Balance", ""]).forEach((h) => hr.append(el("th", "", h))); t.append(hr);
      list.forEach((m) => {
        const r = m.programs[prog.key], tr = el("tr"), nm = el("td"); nm.append(el("div", "", m.name), el("small", "muted", m.mobile));
        tr.append(nm, el("td", "", fmt(r.points)));
        r.months.forEach((v, i) => { const st2 = monthStatus(r, i, idx), td = el("td", "cell st-" + st2, v ? fmt(v) : "–"); td.title = MONTHS[i] + ": " + (st2 === "paid" ? "paid" : st2 === "partial" ? "part-paid" : st2 === "pending" ? "unpaid" : "not yet due"); tr.append(td); });
        tr.append(el("td", "", fmt(r.netPendingLY)), el("td", "bal", fmt(r.overallBalance)));
        const w = el("td"); w.append(waButton(m, txnsOf(m), "WhatsApp")); tr.append(w); t.append(tr);
      });
      const ft = el("tr", "total"); ft.append(el("td", "", "Total"), el("td", "", ""));
      MONTHS.forEach((_, i) => ft.append(el("td", "", fmt(list.reduce((a, m) => a + m.programs[prog.key].months[i], 0)))));
      ft.append(el("td", "", fmt(list.reduce((a, m) => a + m.programs[prog.key].netPendingLY, 0))), el("td", "bal", fmt(list.reduce((a, m) => a + m.programs[prog.key].overallBalance, 0))), el("td"));
      t.append(ft); wrap.append(t);
    };
    [q, stSel].forEach((x) => x.addEventListener("input", draw)); draw();
    main.append(card);
  };
}

/* ---------------------------------------------------------------- Transactions page */
function renderTransactions(D, main, redraw) {
  const isAdmin = D.user.role === "Admin";
  main.append(el("h1", "", "Transactions"));
  if (isAdmin) {
    // Mandalam strip: which months have been paid out
    const strip = el("div", "card"); strip.append(el("h2", "", "Mandalam " + D.year + " (" + fmt(D.mandalam[0].due) + " per month, paid out)"));
    const row = el("div", "legend");
    D.mandalam.forEach((x) => { const st = x.paid >= x.due ? "paid" : x.paid > 0 ? "partial" : "upcoming"; row.append(el("span", "cell st-" + st, x.month + " " + fmt(x.paid))); });
    strip.append(row); main.append(strip);
    const det = el("details", "card"); det.append(el("summary", "", "Add Mandalam / Others In / Others Out"));
    const form = recordForm({ types: [TYPE.MANDALAM, TYPE.IN, TYPE.OUT], title: "", onSaved: redraw });
    form.classList.remove("card"); form.querySelector("h2").remove(); det.append(form); main.append(det);
  }
  const card = el("div", "card");
  const q = el("input"); q.type = "search"; q.placeholder = "Search remarks" + (isAdmin ? " or member" : ""); q.setAttribute("aria-label", "Search");
  const usrSel = el("select"); usrSel.setAttribute("aria-label", "Member"); usrSel.append(option("", "All members"));
  if (isAdmin) D.members.forEach((m) => usrSel.append(option(m.mobile, m.name)));
  const moSel = el("select"); moSel.setAttribute("aria-label", "Month"); moSel.append(option("", "All months")); MONTHS.concat(["LY"]).forEach((m) => moSel.append(option(m, m === "LY" ? "Last year" : m)));
  const tySel = el("select"); tySel.setAttribute("aria-label", "Type"); tySel.append(option("", "All types")); Object.values(TYPE).forEach((t) => tySel.append(option(t, TYPE_LABEL[t])));
  const dirSel = el("select"); dirSel.setAttribute("aria-label", "Direction"); [["", "Credit & debit"], ["cr", "Credit only"], ["dr", "Debit only"]].forEach(([v, t]) => dirSel.append(option(v, t)));
  const bar = el("div", "filters"); bar.append(q); if (isAdmin) bar.append(usrSel); bar.append(moSel, tySel, dirSel); card.append(bar);
  const sumEl = el("p", "note"); card.append(sumEl);
  const wrap = el("div"); card.append(wrap); main.append(card);

  const actions = isAdmin ? (x) => {
    const e = el("button", "ghost small", "Edit"); e.onclick = () => editDialog(x, redraw);
    const v = el("button", "ghost small", "Void"); v.onclick = () => voidDialog(x, redraw);
    return [e, v];
  } : null;
  const draw = () => {
    const s = q.value.trim().toLowerCase();
    const list = D.txns.filter((t) =>
      (!s || (t.remarks + " " + t.name).toLowerCase().includes(s)) && (!usrSel.value || t.mobile === usrSel.value) &&
      (!moSel.value || t.month === moSel.value) && (!tySel.value || t.type === tySel.value) &&
      (!dirSel.value || (dirSel.value === "cr" ? t.credit > 0 : t.debit > 0)));
    const cr = list.reduce((a, t) => a + t.credit, 0), dr = list.reduce((a, t) => a + t.debit, 0);
    sumEl.textContent = list.length + " transactions · credit " + fmt(cr) + " · debit " + fmt(dr);
    wrap.replaceChildren(txnTable(list, { showUser: isAdmin, actions }));
  };
  [q, usrSel, moSel, tySel, dirSel].forEach((x) => x.addEventListener("input", draw)); draw();
}

function dialog(title, body, onOk, okText) {
  const dlg = el("dialog"); const f = el("form", "dlg"); f.method = "dialog";
  const msg = el("div");
  const ok = el("button", "", okText || "Save"); ok.type = "submit"; const cancel = el("button", "ghost", "Cancel"); cancel.type = "button"; cancel.onclick = () => dlg.close();
  const row = el("div", "foot"); row.append(cancel, ok);
  f.append(el("h2", "", title), ...body, msg, row); dlg.append(f); document.body.append(dlg);
  f.onsubmit = async (ev) => {
    ev.preventDefault(); ok.disabled = true;
    const err = await onOk();
    ok.disabled = false;
    if (err) msg.replaceChildren(errBox(err)); else dlg.close();
  };
  dlg.addEventListener("close", () => dlg.remove());
  dlg.showModal(); return dlg;
}

function editDialog(x, redraw) {
  const date = el("input"); date.type = "date"; date.value = x.date;
  const month = el("select"); (x.type === TYPE.POINT || x.type === TYPE.BM ? MONTHS.concat(["LY"]) : MONTHS).forEach((m) => month.append(option(m, m === "LY" ? "Last year" : m))); month.value = x.month;
  const amt = el("input"); amt.type = "number"; amt.step = "any"; amt.min = "0"; amt.value = x.credit || x.debit;
  const rem = el("input"); rem.value = x.remarks; rem.maxLength = 200;
  const why = el("input"); why.placeholder = "e.g. wrong amount typed"; why.maxLength = 100;
  dialog("Edit " + (TYPE_LABEL[x.type] || x.type) + (x.name ? " — " + x.name : ""), [field("Date", date), field("Month", month), field("Amount", amt), field("Remarks", rem), field("Reason for change (required)", why)], async () => {
    const r = await call("editTxn", { row: x.row, date: date.value, month: month.value, amount: amt.value, remarks: rem.value, reason: why.value });
    if (!r.ok) return r.error;
    toast("Transaction updated"); await refresh(); redraw();
  });
}
function voidDialog(x, redraw) {
  const why = el("input"); why.placeholder = "Reason (required)"; why.maxLength = 100;
  dialog("Void transaction?", [el("p", "note", (TYPE_LABEL[x.type] || x.type) + " " + x.month + " " + fmt(x.credit || x.debit) + (x.name ? " — " + x.name : "") + ". The row stays in the ledger with amount 0 and is marked VOID."), field("Reason", why)], async () => {
    const r = await call("voidTxn", { row: x.row, reason: why.value });
    if (!r.ok) return r.error;
    toast("Transaction voided"); await refresh(); redraw();
  }, "Void");
}

/* ---------------------------------------------------------------- Users / Admin page */
async function renderAdminPage(D, main, redraw) {
  main.append(el("h1", "", "Users / Admin"));
  const card = el("div", "card"); card.append(el("h2", "", "Users & passwords"));
  const note = el("p", "note", "Passwords are chosen by each user and stored encrypted; nobody can read them. For a new user or a forgotten password, press Send reset link and send the one-time link on WhatsApp. Roles are set in the PINS sheet or on the Members page.");
  const mk = el("button", "ghost", "Add missing users"); mk.onclick = async () => {
    const r = await call("createPins"); if (!r.ok) return toast(r.error, true);
    toast(r.created + " user(s) added"); redraw();
  };
  const out = el("div");
  card.append(note, mk, out);
  const wrap = el("div", "scroll"); card.append(wrap); main.append(card);
  wrap.append(loading());
  const u = await call("adminUsers");
  if (!u.ok) { wrap.replaceChildren(errBox(u.error)); return; }
  const t = el("table"), hr = el("tr");
  ["Name", "Mobile", "Role", "Password", ""].forEach((h) => hr.append(el("th", "", h))); t.append(hr);
  u.users.forEach((x) => {
    const tr = el("tr"), ro = el("td"), st = el("td"), ac2 = el("td");
    ro.append(el("span", "pill " + (x.role === "Admin" ? "partial" : "upcoming"), x.role));
    st.append(el("span", "pill " + (x.status === "Active" ? "paid" : "upcoming"), x.status));
    const b = el("button", "small", x.status === "Active" ? "Send reset link" : "Send setup link");
    b.onclick = async () => {
      if (x.status === "Active" && !confirm("Create a new password link for " + x.name + "? Their current password keeps working until they set a new one.")) return;
      b.disabled = true; const r = await call("resetLink", { mobile: x.mobile }); b.disabled = false;
      if (!r.ok) return toast(r.error, true);
      const m = D.members.find((y) => y.mobile === x.mobile);
      out.replaceChildren(linkBox(r, m ? m.whatsapp || m.mobile : x.mobile, "Link for " + x.name + " (" + x.mobile + "):"));
      out.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    ac2.append(b);
    tr.append(el("td", "", x.name), el("td", "", x.mobile), ro, st, ac2); t.append(tr);
  });
  wrap.replaceChildren(t);

  const ac = el("div", "card"); ac.append(el("h2", "", "Audit trail (latest 100)"));
  const aw = el("div", "scroll"); ac.append(aw); main.append(ac); aw.append(loading());
  const a = await call("auditLog");
  if (!a.ok) { aw.replaceChildren(errBox(a.error)); return; }
  const at = el("table"), ah = el("tr"); ["Time", "User", "Action", "Row", "Details"].forEach((h) => ah.append(el("th", "", h))); at.append(ah);
  a.rows.forEach((r) => { const tr = el("tr"); tr.append(el("td", "", r.time), el("td", "", r.user), el("td", "", r.action), el("td", "", r.row), el("td", "desc", r.details)); at.append(tr); });
  aw.replaceChildren(at);
}


/* ---------------------------------------------------------------- password setup links */
function setupLink(mobile, token) {
  const u = new URL("set-password.html", location.href);
  return u.origin + u.pathname + "#m=" + encodeURIComponent(String(mobile).replace(/\D/g, "")) + "&t=" + token;   // fragment: never sent to any server
}
/** Box with the one-time link, a Copy button and a WhatsApp button. r = { setup:{token,expires,hours}, member:{name,mobile} } */
function linkBox(r, waRaw, heading) {
  const link = setupLink(r.member.mobile, r.setup.token);
  const box = el("div", "okbox"); box.setAttribute("role", "status");
  const text = "Assalamu alaikum " + r.member.name + ",\nPlease open this link and choose your own password for the Points site (one-time link, valid " + r.setup.hours + " hours):\n" + link;
  const inp = el("input"); inp.value = link; inp.readOnly = true; inp.setAttribute("aria-label", "Password setup link");
  const copy = el("button", "ghost small", "Copy link");
  copy.type = "button"; copy.onclick = async () => { try { await navigator.clipboard.writeText(link); toast("Link copied"); } catch (e) { inp.select(); toast("Press Ctrl+C to copy"); } };
  box.append(el("div", "", heading), el("p", "note", "Valid until " + r.setup.expires + ". It works once; after the member sets a password it stops working. Nobody, including you, can see the password."), inp);
  const row = el("div", "btnrow"); row.append(copy);
  const num = waNumber(waRaw);
  if (num) { const a = el("a", "btn wa", "Send on WhatsApp"); a.href = "https://wa.me/" + num + "?text=" + encodeURIComponent(text); a.target = "_blank"; a.rel = "noopener"; row.append(a); }
  else row.append(el("span", "note", "No valid WhatsApp number: copy the link and send it yourself."));
  box.append(row);
  return box;
}

/* ---------------------------------------------------------------- Members master (admin) */
function renderMembers(D, main, redraw) {
  main.append(el("h1", "", "Members master"), el("div", "muted", "Add members and set their monthly Points and BM"));

  /* ---- add form */
  const card = el("div", "card"); card.append(el("h2", "", "Add new member"));
  const form = el("form"); form.noValidate = true;
  const mk = (type, attrs) => { const i = el("input"); i.type = type; Object.assign(i, attrs || {}); return i; };
  const name = mk("text", { maxLength: 60, autocomplete: "off" });
  const mobile = mk("tel", { inputMode: "tel", placeholder: "05XXXXXXXX", autocomplete: "off" });
  const pts = mk("number", { min: "0", step: "any", inputMode: "decimal", placeholder: "0" });
  const bm = mk("number", { min: "0", step: "any", inputMode: "decimal", placeholder: "0" });
  const wa = mk("tel", { inputMode: "tel", placeholder: "only if different from mobile" });
  const role = el("select"); role.append(option("Member", "Member"), option("Admin", "Admin (full access)"));
  const grid = el("div", "formgrid");
  grid.append(field("Member name", name), field("Mobile number", mobile), field("Points per month", pts), field("BM per month", bm),
    field("WhatsApp number (with country code, e.g. 91… if not Saudi)", wa), field("Role", role));
  const msg = el("div"); msg.setAttribute("aria-live", "polite");
  const btn = el("button", "full", "Add member"); btn.type = "submit";
  form.append(grid, el("p", "note", "Enter 0 or leave empty for a programme the member does not take. The member creates their own password from a WhatsApp link, so you never see it. The mobile number cannot be changed later because the ledger is linked to it."), msg, btn);
  card.append(form); main.append(card);

  form.onsubmit = async (ev) => {
    ev.preventDefault(); msg.replaceChildren();
    const bad = (t) => msg.replaceChildren(errBox(t));
    if (!name.value.trim()) return bad("Enter the member name");
    if (!mobile.value.trim()) return bad("Enter the mobile number");
    if (!(Number(pts.value) > 0 || Number(bm.value) > 0)) return bad("Enter the monthly Points or BM amount");
    btn.disabled = true; btn.textContent = "Saving…";
    try {
      const r = await call("addMember", { name: name.value, mobile: mobile.value, points: pts.value, bm: bm.value, whatsapp: wa.value, role: role.value });
      if (!r.ok) return bad(r.error);
      toast("Member added: " + r.member.name);
      const box = linkBox(r, wa.value || mobile.value, r.member.name + " (" + r.member.mobile + ") was added. Send this link so they can create their own password:");
      await refresh();
      redraw();
      const fresh = $("main").querySelector(".card"); if (fresh) fresh.after(box);
    } finally { btn.disabled = false; btn.textContent = "Add member"; }
  };

  /* ---- member list */
  const lc = el("div", "card"); lc.append(el("h2", "", "All members (" + D.members.length + ")"));
  const q = mk("search", { placeholder: "Search name or mobile" }); q.setAttribute("aria-label", "Search members");
  const wrap = el("div", "scroll"); lc.append(q, wrap); main.append(lc);
  const draw = () => {
    const s = q.value.trim().toLowerCase();
    const t = el("table"), hr = el("tr");
    ["Name", "Mobile", "Points / month", "BM / month", "Role", ""].forEach((h) => hr.append(el("th", "", h))); t.append(hr);
    D.members.filter((m) => !s || m.name.toLowerCase().includes(s) || m.mobile.includes(s)).forEach((m) => {
      const tr = el("tr");
      tr.append(el("td", "", m.name), el("td", "", m.mobile), el("td", "", m.programs.POINTS ? fmt(m.programs.POINTS.points) : "–"),
        el("td", "", m.programs.BM ? fmt(m.programs.BM.points) : "–"), el("td", "", m.role));
      const td = el("td"), e = el("button", "ghost small", "Edit"); e.onclick = () => editMemberDialog(m, redraw); td.append(e); tr.append(td); t.append(tr);
    });
    wrap.replaceChildren(t);
  };
  q.addEventListener("input", draw); draw();
}

function editMemberDialog(m, redraw) {
  const mk = (type, v, attrs) => { const i = el("input"); i.type = type; i.value = v; Object.assign(i, attrs || {}); return i; };
  const p0 = m.programs.POINTS ? m.programs.POINTS.points : 0, b0 = m.programs.BM ? m.programs.BM.points : 0;
  const name = mk("text", m.name, { maxLength: 60 }), pts = mk("number", p0, { min: "0", step: "any" }), bm = mk("number", b0, { min: "0", step: "any" });
  const wa = mk("tel", m.whatsapp === m.mobile ? "" : m.whatsapp, { placeholder: "same as mobile" });
  const role = el("select"); role.append(option("Member", "Member"), option("Admin", "Admin")); role.value = m.role;
  dialog("Edit " + m.name + " (" + m.mobile + ")", [field("Name", name), field("Points per month", pts), field("BM per month", bm), field("WhatsApp number", wa), field("Role", role),
    el("p", "note", "Mobile number cannot be changed. An amount of 0 removes the member from that programme (history is kept in the ledger).")], async () => {
    const body = { mobile: m.mobile };
    if (name.value.trim() !== m.name) body.name = name.value;
    if (Number(pts.value) !== p0) body.points = pts.value || 0;
    if (Number(bm.value) !== b0) body.bm = bm.value || 0;
    if (role.value !== m.role) body.role = role.value;
    if (wa.value.trim() !== (m.whatsapp === m.mobile ? "" : m.whatsapp)) body.whatsapp = wa.value;
    if (Object.keys(body).length === 1) return "Nothing changed";
    const r = await call("updateMember", body);
    if (!r.ok) return r.error;
    toast("Member updated"); await refresh(); redraw();
  });
}
