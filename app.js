/* 캠퍼스 나우 — 프로토타입
 * 건물 위치: geo.js (OpenStreetMap) / 운영 정보: data.js (예시 데이터)
 */
(() => {
  const GEO = window.CAMPUS_GEO;
  const META = window.CAMPUS_META;
  const EVENTS = window.CAMPUS_EVENTS;

  const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const TYPE_LABEL = {
    academic: "강의·연구동", library: "도서관", student: "학생 편의시설", dorm: "생활관",
    admin: "행정", sports: "체육시설", etc: "기타 시설",
  };
  const NOISE_LABEL = { high: "소음 높음", mid: "약간 소란", low: "조용함" };
  const NOISE_RANK = { low: 1, mid: 2, high: 3 };
  const COLORS = { open: "#16a34a", id: "#e59a0b", closed: "#a3a9b3", dorm: "#7c6bd6" };
  const REPORT_TYPES = {
    noisy: { label: "🔊 지금 시끄러워요" },
    locked: { label: "🔒 문이 잠겨 있어요" },
  };

  const state = { day: 2, time: 12, live: true, filter: "all", selected: null };

  // ── 시간 유틸 ──────────────────────────────
  const fmt = (t) => {
    const h = Math.floor(t), m = Math.round((t - h) * 60);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  };
  const range = (r) => (r ? `${fmt(r[0])} – ${r[1] >= 24 ? "24:00" : fmt(r[1])}` : "닫힘");
  const dayKey = (d) => (d === 0 ? "sun" : d === 6 ? "sat" : "wk");
  const within = (r, t) => !!r && t >= r[0] && t < r[1];
  const nowParts = () => {
    const n = new Date();
    return { day: n.getDay(), time: Math.floor((n.getHours() + n.getMinutes() / 60) * 2) / 2 };
  };

  // ── 상태 계산 ──────────────────────────────
  function statusAt(name, day, t) {
    const m = META[name];
    if (!m) return null;
    if (m.type === "dorm") return { code: "dorm" };
    const k = dayKey(day);
    const h = m.hours[k];
    if (within(h, t)) return { code: "open", until: h[1] };
    const ida = m.idAccess && m.idAccess[k];
    if (within(ida, t)) return { code: "id", until: ida[1] };
    return { code: "closed" };
  }

  function nextOpening(name, day, t) {
    for (let step = 1; step <= 7 * 48; step++) {
      const total = t + step * 0.5;
      const d = (day + Math.floor(total / 24)) % 7;
      const tt = total % 24;
      const s = statusAt(name, d, tt);
      if (s && (s.code === "open" || s.code === "id")) {
        const sameDay = d === day && total < 24;
        return `${sameDay ? "오늘" : DAY_NAMES[d] + "요일"} ${fmt(tt)} ${s.code === "open" ? "개방" : "학생증 출입"}`;
      }
    }
    return null;
  }

  const eventsOn = (day) => EVENTS.filter((e) => (Array.isArray(e.day) ? e.day : [e.day]).includes(day));
  const eventsIn = (name, day) => eventsOn(day).filter((e) => e.b === name).sort((a, b) => a.start - b.start);
  const phase = (e, t) => (t >= e.end ? "done" : t >= e.start ? "live" : "soon");
  const liveEvents = (name) => eventsIn(name, state.day).filter((e) => phase(e, state.time) === "live");

  // ── 학생 제보 (브라우저 localStorage에 저장) ──
  const loadReports = () => { try { return JSON.parse(localStorage.getItem("cn-reports") || "{}"); } catch { return {}; } };
  const saveReports = (r) => localStorage.setItem("cn-reports", JSON.stringify(r));
  function recentReports(name, minutes = 90) {
    const list = loadReports()[name] || [];
    const cutoff = Date.now() - minutes * 60000;
    return list.filter((r) => r.ts >= cutoff);
  }

  function quietCheck(name) {
    const m = META[name];
    if (!m || !m.study) return { ok: false, na: true, reason: "이 건물에는 안내된 공부 공간이 없어요." };
    const s = statusAt(name, state.day, state.time);
    if (s.code === "closed") return { ok: false, reason: "지금은 닫혀 있어요." };
    const loud = liveEvents(name).filter((e) => NOISE_RANK[e.noise] >= 2);
    if (loud.length) return { ok: false, reason: `‘${loud[0].title}’ 진행 중 (${NOISE_LABEL[loud[0].noise]}, ${fmt(loud[0].end)}까지)` };
    const upcoming = eventsIn(name, state.day).find((e) => e.noise === "high" && e.start > state.time && e.start - state.time <= 1);
    if (state.live && recentReports(name).some((r) => r.type === "noisy"))
      return { ok: false, reason: "최근 학생 제보: 지금 시끄러워요" };
    if (upcoming) return { ok: true, warn: true, reason: `지금은 조용하지만 ${fmt(upcoming.start)}에 ‘${upcoming.title}’이 시작돼요.` };
    return { ok: true, reason: s.code === "id" ? "행사 없음 · 학생증으로 출입할 수 있어요." : "행사 없음 · 지금 공부하기 좋아요." };
  }

  // ── 지도 ───────────────────────────────────
  const map = L.map("map", { zoomControl: true, attributionControl: true, minZoom: 15, maxZoom: 19, zoomSnap: 0.5 });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  const campusLayer = L.polygon(GEO.campus, { color: "#0b5cad", weight: 2, dashArray: "6 6", fillColor: "#0b5cad", fillOpacity: 0.03, interactive: false }).addTo(map);
  const bounds = campusLayer.getBounds();
  map.fitBounds(bounds, { padding: [10, 10] });
  map.setMaxBounds(bounds.pad(0.6));

  GEO.green.forEach((g) => L.polygon(g.ring, { stroke: false, fillColor: "#cfe8c9", fillOpacity: 0.7, interactive: false }).addTo(map));
  GEO.others.forEach((r) => L.polygon(r, { color: "#c9ced6", weight: 1, fillColor: "#e3e6ea", fillOpacity: 0.8, interactive: false }).addTo(map));

  const layers = {}; // name -> { poly, center, label, pin }
  GEO.buildings.forEach((b) => {
    if (!META[b.name]) return;
    const poly = L.polygon(b.rings, { weight: 1.5 }).addTo(map);
    const center = poly.getBounds().getCenter();
    poly.on("click", () => select(b.name));
    poly.on("mouseover", () => poly.setStyle({ weight: 3 }));
    poly.on("mouseout", () => styleBuilding(b.name));
    const label = L.tooltip({ permanent: true, direction: "center", className: "bld-label", interactive: false })
      .setContent(b.name).setLatLng(center);
    layers[b.name] = { poly, center, label, pin: null };
  });

  function updateLabels() {
    const z = map.getZoom();
    Object.entries(layers).forEach(([name, l]) => {
      const dorm = META[name].type === "dorm";
      const show = z >= 18 || (z >= 16.5 && !dorm);
      if (show && !map.hasLayer(l.label)) l.label.addTo(map);
      if (!show && map.hasLayer(l.label)) map.removeLayer(l.label);
    });
  }
  map.on("zoomend", updateLabels);

  function matchesFilter(name) {
    const m = META[name];
    switch (state.filter) {
      case "quiet": return quietCheck(name).ok;
      case "walkin": return eventsIn(name, state.day).some((e) => e.walkIn && phase(e, state.time) !== "done");
      case "event": return liveEvents(name).length > 0;
      case "idaccess": return !!(m.idAccess && m.idAccess[dayKey(state.day)]);
      default: return true;
    }
  }

  function styleBuilding(name) {
    const l = layers[name];
    const s = statusAt(name, state.day, state.time);
    const match = matchesFilter(name);
    const selected = state.selected === name;
    l.poly.setStyle({
      color: selected ? "#0f172a" : COLORS[s.code],
      weight: selected ? 3.5 : 1.5,
      fillColor: COLORS[s.code],
      fillOpacity: match ? (selected ? 0.75 : 0.55) : 0.1,
      opacity: match ? 1 : 0.35,
    });
    if (selected) l.poly.bringToFront();
  }

  function renderPins() {
    Object.entries(layers).forEach(([name, l]) => {
      if (l.pin) { map.removeLayer(l.pin); l.pin = null; }
      const live = liveEvents(name);
      if (!live.length) return;
      const top = live.reduce((a, b) => (NOISE_RANK[b.noise] > NOISE_RANK[a.noise] ? b : a));
      const icon = L.divIcon({
        className: "", iconSize: [26, 26],
        html: `<div class="noise-pin ${top.noise}" title="${top.title}">${top.noise === "low" ? "🙋" : "🔊"}</div>`,
      });
      l.pin = L.marker(l.center, { icon, keyboard: false }).addTo(map).on("click", () => select(name));
    });
  }

  function renderMap() {
    Object.keys(layers).forEach(styleBuilding);
    renderPins();
  }

  // ── 패널 ───────────────────────────────────
  const $body = document.getElementById("panel-body");
  const $panel = document.getElementById("panel");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function statusText(name) {
    const s = statusAt(name, state.day, state.time);
    if (s.code === "dorm") return { code: "dorm", text: "거주자 전용 · 출입 통제" };
    if (s.code === "open") return { code: "open", text: `열림 · ${s.until >= 24 ? "24:00" : fmt(s.until)}까지` };
    if (s.code === "id") return { code: "id", text: `학생증 출입 가능 · ${s.until >= 24 ? "24:00" : fmt(s.until)}까지` };
    const nx = nextOpening(name, state.day, state.time);
    return { code: "closed", text: `닫힘${nx ? ` · ${nx}` : ""}` };
  }

  function eventCard(e, { clickable = false, showBuilding = false } = {}) {
    const p = phase(e, state.time);
    const phaseTag = { live: '<span class="tag live">진행 중</span>', soon: '<span class="tag soon">예정</span>', done: '<span class="tag done">종료</span>' }[p];
    const tag = clickable ? "button" : "div";
    return `<${tag} class="ev ${p === "done" ? "is-done" : ""}" ${clickable ? `type="button" data-goto="${esc(e.b)}"` : ""}>
      <div class="t">${esc(e.title)}</div>
      <div class="m">${fmt(e.start)} – ${fmt(e.end)} · ${showBuilding ? `<b>${esc(e.b)}</b> ` : ""}${esc(e.room)}</div>
      <div class="d">${esc(e.desc)}</div>
      <div class="tags">${phaseTag}
        ${e.walkIn ? '<span class="tag walkin">신청 없이 참여</span>' : '<span class="tag apply">사전 신청</span>'}
        <span class="tag noise-${e.noise}">${NOISE_LABEL[e.noise]}</span>
        <span class="tag">${esc(e.host)}</span>
      </div>
    </${tag}>`;
  }

  function whenLabel() {
    return state.live ? `지금 · ${DAY_NAMES[state.day]}요일 ${fmt(state.time)}` : `${DAY_NAMES[state.day]}요일 ${fmt(state.time)} 기준 (시간 이동 중)`;
  }

  function renderHome() {
    const names = Object.keys(layers);
    const nonDorm = names.filter((n) => META[n].type !== "dorm");
    const count = (c) => nonDorm.filter((n) => statusAt(n, state.day, state.time).code === c).length;
    const todays = eventsOn(state.day).sort((a, b) => a.start - b.start);
    const live = todays.filter((e) => phase(e, state.time) === "live");
    const walkins = todays.filter((e) => e.walkIn && phase(e, state.time) !== "done");
    let html = `<p class="eyebrow">${whenLabel()}</p>`;

    if (state.filter === "all") {
      html += `<h2>캠퍼스 지금 상황</h2><p class="sub">지도에서 건물을 누르면 상세 상태를 볼 수 있어요.</p>
        <div class="stats">
          <div class="stat"><b style="color:var(--open)">${count("open")}</b><span>열린 건물</span></div>
          <div class="stat"><b style="color:#b7770a">${count("id")}</b><span>학생증 출입</span></div>
          <div class="stat"><b style="color:var(--noise)">${new Set(live.map((e) => e.b)).size}</b><span>행사 중인 건물</span></div>
        </div>
        <h3>🎉 지금 진행 중인 행사</h3>
        ${live.length ? live.map((e) => eventCard(e, { clickable: true, showBuilding: true })).join("") : '<p class="empty">지금 진행 중인 행사가 없어요.</p>'}
        <h3>🙋 오늘 신청 없이 참여할 수 있는 프로그램</h3>
        ${walkins.length ? walkins.map((e) => eventCard(e, { clickable: true, showBuilding: true })).join("") : '<p class="empty">남은 프로그램이 없어요.</p>'}`;
    } else if (state.filter === "quiet") {
      const list = nonDorm.map((n) => ({ n, q: quietCheck(n) })).filter((x) => x.q.ok);
      html += `<h2>🤫 조용한 공부 공간</h2><p class="sub">지금 열려 있고(또는 학생증 출입 가능), 소란스러운 행사가 없는 건물이에요.</p><h3>${list.length}곳 추천</h3>`;
      html += list.length
        ? `<div class="qlist">${list.map(({ n, q }) => `<button class="ev" type="button" data-goto="${esc(n)}">
            <div class="t">${esc(n)}</div>
            <div class="m">${esc(META[n].study)}</div>
            <div class="d">${q.warn ? "⚠️ " : "✅ "}${esc(q.reason)}</div>
            <div class="tags"><span class="tag ${statusAt(n, state.day, state.time).code === "open" ? "walkin" : "soon"}">${esc(statusText(n).text)}</span></div>
          </button>`).join("")}</div>`
        : '<p class="empty">지금 조건에 맞는 공간이 없어요. 시간을 바꿔 보세요.</p>';
    } else if (state.filter === "walkin") {
      html += `<h2>🙋 바로 참여 프로그램</h2><p class="sub">${DAY_NAMES[state.day]}요일에 사전 신청 없이 갈 수 있는 프로그램이에요.</p><h3>${walkins.length}개</h3>`;
      html += walkins.length ? walkins.map((e) => eventCard(e, { clickable: true, showBuilding: true })).join("") : '<p class="empty">남은 프로그램이 없어요.</p>';
    } else if (state.filter === "event") {
      html += `<h2>🎉 지금 행사 중</h2><p class="sub">행사가 열리는 건물은 소란스러울 수 있어요.</p><h3>${live.length}개</h3>`;
      html += live.length ? live.map((e) => eventCard(e, { clickable: true, showBuilding: true })).join("") : '<p class="empty">지금 진행 중인 행사가 없어요.</p>';
    } else if (state.filter === "idaccess") {
      const k = dayKey(state.day);
      const list = nonDorm.filter((n) => META[n].idAccess && META[n].idAccess[k]);
      html += `<h2>🔑 학생증 출입 가능 건물</h2><p class="sub">${DAY_NAMES[state.day]}요일 기준, 정상 개방 시간 외에도 학생증으로 들어갈 수 있는 건물이에요.</p><h3>${list.length}곳</h3>`;
      html += list.map((n) => `<button class="ev" type="button" data-goto="${esc(n)}">
          <div class="t">${esc(n)}</div>
          <div class="m">개방 ${range(META[n].hours[k])} · 학생증 ${range(META[n].idAccess[k])}</div>
          <div class="tags"><span class="tag">${esc(statusText(n).text)}</span></div>
        </button>`).join("") || '<p class="empty">이 요일에는 학생증 출입 가능한 건물이 없어요.</p>';
    }
    $body.innerHTML = html;
  }

  function renderDetail(name) {
    const m = META[name];
    const st = statusText(name);
    let html = `<button class="back" type="button" data-back>← 목록으로</button>
      <p class="eyebrow">${TYPE_LABEL[m.type] || ""}${m.floors ? ` · 지상 ${m.floors}층` : ""}</p>
      <h2>${esc(name)}</h2>
      <p class="sub">${whenLabel()}</p>
      <span class="badge ${st.code}">${esc(st.text)}</span>`;

    if (m.type === "dorm") {
      html += `<div class="quiet-box na">생활관은 거주 학생만 출입할 수 있어요.</div>`;
    } else {
      const q = quietCheck(name);
      const cls = q.na ? "na" : q.ok ? "good" : "bad";
      html += `<div class="quiet-box ${cls}"><b>${q.na ? "공부 공간 없음" : q.ok ? (q.warn ? "⚠️ 지금은 공부 가능" : "✅ 지금 공부하기 좋아요") : "❌ 지금은 공부하기 어려워요"}</b><br>${esc(q.reason)}${m.study ? `<br><small>공부 공간: ${esc(m.study)}</small>` : ""}</div>`;

      const evs = eventsIn(name, state.day);
      html += `<h3>${DAY_NAMES[state.day]}요일 행사·프로그램</h3>`;
      html += evs.length ? evs.map((e) => eventCard(e)).join("") : '<p class="empty">예정된 행사가 없어요.</p>';

      const k = dayKey(state.day);
      const row = (key, label) => `<li class="${k === key ? "today" : ""}"><span>${label}</span><span>${range(m.hours[key])}${m.idAccess && m.idAccess[key] ? ` <small>· 학생증 ${range(m.idAccess[key])}</small>` : ""}</span></li>`;
      html += `<h3>개방 시간</h3><ul class="rows">${row("wk", "평일")}${row("sat", "토요일")}${row("sun", "일요일")}</ul>`;
    }

    const reps = recentReports(name);
    html += `<h3>지금 상황 알리기</h3>
      <div class="report">${Object.entries(REPORT_TYPES).map(([k, v]) => `<button type="button" data-report="${k}">${v.label}</button>`).join("")}</div>
      <div class="report-log">${reps.length ? reps.slice(-3).reverse().map((r) => `· ${Math.max(1, Math.round((Date.now() - r.ts) / 60000))}분 전 ${REPORT_TYPES[r.type].label}`).join("<br>") : "최근 90분 동안 제보가 없어요."}</div>`;

    const c = layers[name].center;
    html += `<div class="actions">
      <a class="btn primary" target="_blank" rel="noopener" href="https://map.kakao.com/link/to/${encodeURIComponent("한남대학교 " + name)},${c.lat},${c.lng}">카카오맵 길찾기</a>
      <button class="btn" type="button" data-share>링크 복사</button>
    </div>`;
    $body.innerHTML = html;
  }

  function renderPanel() {
    if (state.selected) renderDetail(state.selected); else renderHome();
  }

  function renderAll() {
    renderMap();
    renderPanel();
    document.querySelectorAll(".days button").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.day === state.day)));
    document.getElementById("time").value = state.time;
    document.getElementById("time-label").textContent = fmt(state.time);
    document.getElementById("now-btn").classList.toggle("live", state.live);
  }

  function select(name, { fly = true } = {}) {
    state.selected = name;
    history.replaceState(null, "", name ? `#b=${encodeURIComponent(name)}` : location.pathname + location.search);
    if (name && fly) map.flyTo(layers[name].center, Math.max(map.getZoom(), 17.5), { duration: 0.5 });
    if (name) $panel.classList.add("expanded");
    renderAll();
    $panel.scrollTop = 0;
  }

  // ── 이벤트 연결 ────────────────────────────
  const $days = document.querySelector(".days");
  const today = new Date().getDay();
  DAY_ORDER.forEach((d) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.day = d; b.textContent = DAY_NAMES[d];
    b.setAttribute("role", "radio");
    if (d === 0 || d === 6) b.classList.add("weekend");
    if (d === today) { b.classList.add("today"); b.setAttribute("aria-label", `${DAY_NAMES[d]} (오늘)`); }
    b.addEventListener("click", () => { state.day = d; state.live = false; renderAll(); });
    $days.appendChild(b);
  });

  document.getElementById("time").addEventListener("input", (e) => {
    state.time = parseFloat(e.target.value); state.live = false; renderAll();
  });
  document.getElementById("now-btn").addEventListener("click", () => {
    Object.assign(state, nowParts(), { live: true }); renderAll(); toast("현재 시각으로 돌아왔어요");
  });

  document.querySelectorAll(".chip").forEach((c) => c.addEventListener("click", () => {
    document.querySelectorAll(".chip").forEach((x) => x.classList.toggle("active", x === c));
    state.filter = c.dataset.filter;
    state.selected = null;
    history.replaceState(null, "", location.pathname + location.search);
    $panel.classList.add("expanded");
    renderAll();
  }));

  $body.addEventListener("click", (e) => {
    const go = e.target.closest("[data-goto]");
    if (go) return select(go.dataset.goto);
    if (e.target.closest("[data-back]")) return select(null, { fly: false });
    const rep = e.target.closest("[data-report]");
    if (rep && state.selected) {
      const all = loadReports();
      (all[state.selected] = all[state.selected] || []).push({ type: rep.dataset.report, ts: Date.now() });
      saveReports(all);
      toast(state.live ? "제보 고마워요! 다른 학생들에게 바로 반영돼요." : "제보가 저장됐어요. ‘지금’ 모드에서 반영돼요.");
      return renderAll();
    }
    if (e.target.closest("[data-share]")) {
      const url = location.href;
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(
        () => toast("건물 링크를 복사했어요"), () => toast(url));
    }
  });

  document.getElementById("sheet-handle").addEventListener("click", () => $panel.classList.toggle("expanded"));
  map.on("click", (e) => { if (!e.originalEvent.defaultPrevented && state.selected && e.originalEvent.target.id === "map") select(null, { fly: false }); });

  let toastTimer;
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // 실시간 모드: 1분마다 현재 시각 반영
  setInterval(() => { if (state.live) { Object.assign(state, nowParts()); renderAll(); } }, 60000);

  // ── 시작 ───────────────────────────────────
  Object.assign(state, nowParts());
  const fromHash = decodeURIComponent((location.hash.match(/#b=(.+)/) || [])[1] || "");
  updateLabels();
  if (fromHash && layers[fromHash]) select(fromHash); else renderAll();
})();
