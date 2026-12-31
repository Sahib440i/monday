"use strict";
const LOOK = {
  "SV-1": ["Sheet vinyl", "var(--sv)"], "LVT-1": ["Luxury vinyl tile", "var(--lvt)"], "CPT-1": ["Carpet tile", "var(--cpt)"],
  "PT-1": ["Porcelain tile", "var(--pt)"], "SC": ["Sealed concrete", "var(--sc)"],
};
const $ = s => document.querySelector(s);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sf = (n, d = 1) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const el = (name, at = {}, text) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const k in at) e.setAttribute(k, at[k]);
  if (text) e.textContent = text;
  return e;
};

/* ---- the floor plan: click a room, its real measured area comes up */
const plan = $("#plan"), rooms = PLAN.rooms, on = new Set();
let touched = false;

rooms.forEach((r, i) => {
  const g = r.g = el("g", { class: "room", tabindex: 0, role: "button", "aria-pressed": "false", "aria-label": `Measure ${r.name}, room ${r.no}` });
  const clip = el("clipPath", { id: "c" + i });
  r.drop = el("circle", { r: 0 });
  clip.append(r.drop);
  g.append(clip, el("path", { class: "hit", d: r.d }),
    el("path", { class: "paint", d: r.d, "clip-path": `url(#c${i})`, style: `fill:${LOOK[r.type][1]}` }),
    el("text", { class: "nm", x: r.x, y: r.y }, r.name), el("text", { class: "no", x: r.x, y: r.y + 1.35 }, r.no),
    el("text", { class: "sf", x: r.x, y: r.y + 1.75 }, sf(r.sf) + " sf"));
  g.addEventListener("click", e => {
    touched = true; hidePointer();
    const m = plan.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    toggle(r, e.detail ? p : r);
  });
  g.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); touched = true; hidePointer(); toggle(r, r); }
  });
  plan.append(g);
});
plan.append(el("path", { class: "thin", d: PLAN.thin, "pointer-events": "none" }), el("path", { class: "walls", d: PLAN.walls, "pointer-events": "none" }));

function toggle(r, at) {
  if (on.has(r)) return empty(r);
  on.add(r);
  r.g.classList.add("on");
  r.g.setAttribute("aria-pressed", "true");
  r.g.setAttribute("aria-label", `${r.name}, room ${r.no}, ${sf(r.sf)} square feet`);
  r.drop.setAttribute("cx", at.x); r.drop.setAttribute("cy", at.y);
  const box = r.g.querySelector(".hit").getBBox();
  const far = Math.max(...[[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]]
    .map(([x, y]) => Math.hypot(x - at.x, y - at.y)));
  if (still) r.drop.setAttribute("r", far);
  else {
    const t0 = performance.now(), time = 260 + far * 9;
    const step = t => {
      if (!on.has(r)) return;
      const k = Math.min(1, Math.max(0, (t - t0) / time));
      r.drop.setAttribute("r", far * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  tally();
}
function empty(r) {
  on.delete(r);
  r.g.classList.remove("on");
  r.g.setAttribute("aria-pressed", "false");
  r.g.setAttribute("aria-label", `Measure ${r.name}, room ${r.no}`);
  r.drop.setAttribute("r", 0);
  tally();
}

const cells = {}, shown = {};
for (const k of [...Object.keys(LOOK), "all"]) {
  const li = document.createElement("li"), b = document.createElement("b"), name = document.createElement("span");
  if (k !== "all") { const i = document.createElement("i"); i.style.setProperty("--c", LOOK[k][1]); name.append(i); }
  name.append(k === "all" ? "Total" : LOOK[k][0]);
  b.textContent = "0 sf"; shown[k] = 0;
  li.append(name, b); $("#tally").append(li); cells[k] = b;
}
let run = 0;
function tally() {
  const want = { all: 0 };
  for (const k in LOOK) want[k] = 0;
  on.forEach(r => want[r.type] += r.sf);
  for (const k in LOOK) want.all += Math.round(want[k]);          // so the total is the sum of the numbers shown
  const from = { ...shown }, t0 = performance.now(), me = ++run;
  const step = t => {
    if (me !== run) return;
    const k = still ? 1 : Math.min(1, Math.max(0, (t - t0) / 420));
    for (const q in want) { shown[q] = from[q] + (want[q] - from[q]) * k; cells[q].textContent = sf(shown[q], 0) + " sf"; }
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  $("#again").hidden = !on.size;
  if (touched) $("#hint").textContent = on.size === rooms.length ? "That's the whole flooring takeoff." : `${on.size} of ${rooms.length} rooms. These are the areas Monday measured.`;
}
$("#again").addEventListener("click", () => { touched = true; [...on].forEach(empty); $("#hint").textContent = "Go ahead, click one."; });

/* three clicks on their own, so it's clear what to do */
const pointer = el("path", { class: "pointer", d: "M0 0V3.3L.85 2.55 1.4 3.75 1.95 3.5 1.4 2.35H2.45Z", fill: "#1c1c1f", stroke: "#fff", "stroke-width": .2, style: "opacity:0;transform:translate(60px,34px)" });
plan.append(pointer);
function hidePointer() { pointer.style.opacity = 0; }
const wait = ms => new Promise(f => setTimeout(f, ms));
async function show() {
  const find = no => rooms.find(r => r.no === no);
  if (still) { ["101", "105"].forEach(n => toggle(find(n), find(n))); return; }
  await wait(500);
  for (const [no, x, y] of [["105", 65, 11], ["115", 80, 52], ["102", 20.5, 11]]) {
    if (touched) return;
    pointer.style.opacity = 1; pointer.style.transform = `translate(${x}px,${y}px)`;
    await wait(850);
    if (touched) return;
    if (!on.has(find(no))) toggle(find(no), { x, y });
    await wait(550);
  }
  hidePointer();
}
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); show(); } }, { threshold: .35 }).observe(plan);

/* ---- the totals table, from the real takeoffs of the sample building */
const SHOWN = ["Sheet vinyl", "Carpet tile", "Slab on grade - 0'-4\"", "Grade beam - 3'", "Cast-in-place pile", "2x4 light", "Branch conduit", "Domestic cold water", "Sanitary drain", "Sink"];
for (const name of SHOWN) {
  const t = PLAN.totals.find(t => t.name === name), tr = document.createElement("tr"), th = document.createElement("th"), i = document.createElement("i");
  th.scope = "row"; i.style.setProperty("--c", t.color); th.append(i, t.name); tr.append(th);
  for (const v of [t.sheet, t.lf || t.sf ? "" : t.items, t.lf ? sf(t.lf) : "", t.sf ? sf(t.sf) : "", t.cy ? sf(t.cy) : ""]) { const td = document.createElement("td"); td.textContent = v; tr.append(td); }
  tr.append(make("td", "one", t.cy ? `${sf(t.cy)} cu yd` : t.sf ? `${sf(t.sf)} sf` : t.lf ? `${sf(t.lf)} ft` : String(t.items)));   // a phone shows this one instead
  $("#totals").append(tr);
}

/* ---- pick a trade: the program's own list */
const mark = ([kind, name, color]) => { const li = make("li", kind, name); li.style.setProperty("--c", color); return li; };
const toolCount = TRADES.reduce((a, t) => a + t.sets.reduce((b, s) => b + s[1].length, 0), ALWAYS[0][1].length);
document.querySelectorAll("[data-trades]").forEach(e => e.textContent = TRADES.length);
document.querySelectorAll("[data-tools]").forEach(e => e.textContent = toolCount);
function kit(t) {
  const box = $("#kit"), all = t.key === "gc", top = make("header");
  top.append(make("h3", "", t.name), make("p", "", all ? `Every trade's tools in one place: ${toolCount} of them.` : t.what + "."));
  const sets = make("div", "sets");
  for (const [name, tools] of all ? [...t.sets, ...TRADES.filter(x => x !== t).map(x => [x.name, x.sets.flatMap(s => s[1])])].map(([n, l], i) => [n, i ? l.slice(0, 3) : l, l.length]) : t.sets) {
    const s = make("section"), ul = make("ul"); s.append(make("h4", "", name)); ul.append(...tools.map(mark)); s.append(ul); sets.append(s);
  }
  box.classList.toggle("all", all);
  box.replaceChildren(top, sets);
  if (all) return;
  const more = make("div", "along"), row = (head, parts) => { const p = make("p"); p.append(make("b", "", head), parts); more.append(p); };
  const from = t.also.map(a => a.split("/")[1]);
  if (from.length) row("Comes along from other trades", from.join(", "));
  row("Always there", ALWAYS[0][1].map(x => x[1]).join(", "));
  box.append(more);
}
for (const t of TRADES) {
  const b = make("button", "", t.name); b.type = "button"; b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", () => { document.querySelectorAll("#pick button").forEach(x => x.setAttribute("aria-pressed", x === b)); kit(t); });
  $("#pick").append(b);
  if (t.key === "electrical") b.click();
}
{ const p = $("#pick"), b = p.querySelector("[aria-pressed=true]"); p.scrollLeft = b.offsetLeft - p.offsetLeft - 60; }

/* ---- dark and light window */
document.querySelectorAll("[data-look]").forEach(b => b.addEventListener("click", () => {
  $(".window").classList.toggle("light", b.dataset.look === "light");
  document.querySelectorAll("[data-look]").forEach(x => x.setAttribute("aria-pressed", x === b));
}));

/* ---- download details, and a word for people not on Windows */
$("#other").hidden = /Windows/.test(navigator.userAgent);
fetch("download/latest.json").then(r => r.json()).then(d => {
  document.querySelectorAll("[data-get]").forEach(a => a.href = d.file);
  $("[data-info]").textContent = `Version ${d.version}, ${d.mb} MB`;
  $("[data-source]").href = d.source;
  $("[data-sha]").textContent = d.sha256;
}).catch(() => {});
