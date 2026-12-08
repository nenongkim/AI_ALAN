/* 열렸남? — 한남대 3D 캠퍼스 상태 지도 프로토타입
 * 지도·건물 위치: geo.js (OpenStreetMap) / 운영 정보: data.js (예시 데이터)
 * 렌더링: MapLibre GL JS (배경 지도 타일 없이 캠퍼스 데이터만으로 그림)
 */
(() => {
  const GEO = window.CAMPUS_GEO;
  const META = window.CAMPUS_META;
  const EVENTS = window.CAMPUS_EVENTS;
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = () => matchMedia("(max-width: 820px)").matches;

  const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const TYPE_LABEL = { academic: "강의·연구동", library: "도서관", student: "학생 편의시설", dorm: "생활관", admin: "행정", sports: "체육시설", etc: "기타 시설" };
  const NOISE_LABEL = { high: "소음 높음", mid: "약간 소란", low: "조용함" };
  const NOISE_RANK = { low: 1, mid: 2, high: 3 };
  const REPORT_TYPES = { noisy: "🔊 지금 시끄러워요", locked: "🔒 문이 잠겨 있어요" };
  const STATUS_COLOR = {
    day:   { open: "#36c98a", id: "#f5b73b", closed: "#9aa6b2", dorm: "#9a86f5" },
    night: { open: "#4dffb0", id: "#ffcf5c", closed: "#5a6b7e", dorm: "#a593ff" },
  };

  const state = { day: 2, time: 12, live: true, filter: "all", selected: null, hover: null };
  let mapReady = false;

  // ── 시간·색 유틸 ───────────────────────────
  const fmt = (t) => { const h = Math.floor(t), m = Math.round((t - h) * 60); return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`; };
  const fmtEnd = (t) => (t >= 24 ? "24:00" : fmt(t));
  const range = (r) => (r ? `${fmt(r[0])} – ${fmtEnd(r[1])}` : "닫힘");
  const dayKey = (d) => (d === 0 ? "sun" : d === 6 ? "sat" : "wk");
  const within = (r, t) => !!r && t >= r[0] && t < r[1];
  const nowParts = () => { const n = new Date(); return { day: n.getDay(), time: Math.floor((n.getHours() + n.getMinutes() / 60) * 2) / 2 }; };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const toHex = (a) => "#" + a.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, k) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * k)); };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ── 하루 빛 변화(키프레임 보간) ───────────
  const NIGHT = { bg: "#08121f", sky: "#0b1a33", horizon: "#1a2d4f", ground: "#16283a", green: "#183a33", road: "#2c4258", path: "#36506a", other: "#253546", light: "#8ea6ff", li: 0.22 };
  const DAWN  = { bg: "#2d2a46", sky: "#4a4e86", horizon: "#f2a58a", ground: "#5d6878", green: "#4f6d58", road: "#9a93a3", path: "#a49cab", other: "#6e7381", light: "#ffb48a", li: 0.42 };
  const DAY   = { bg: "#7fa8c4", sky: "#5aa4e6", horizon: "#cfe6f5", ground: "#dfe7d3", green: "#a3cc86", road: "#ffffff", path: "#f3efe4", other: "#c6ccd3", light: "#ffffff", li: 0.5 };
  const DUSK  = { bg: "#4a3456", sky: "#5a4a8a", horizon: "#ff9b6b", ground: "#a8968f", green: "#768f68", road: "#e4c9ba", path: "#dcc2b4", other: "#968a95", light: "#ff9466", li: 0.42 };
  const KEYS = [[0, NIGHT], [5.5, NIGHT], [6.5, DAWN], [8, DAY], [16.5, DAY], [18, DUSK], [19.5, NIGHT], [24, NIGHT]];
  function envAt(t) {
    for (let i = 0; i < KEYS.length - 1; i++) {
      const [t0, a] = KEYS[i], [t1, b] = KEYS[i + 1];
      if (t >= t0 && t <= t1) {
        const k = t1 === t0 ? 0 : (t - t0) / (t1 - t0), out = {};
        for (const key in a) out[key] = typeof a[key] === "number" ? a[key] + (b[key] - a[key]) * k : mix(a[key], b[key], k);
        return out;
      }
    }
    return NIGHT;
  }
  const phaseOf = (t) => (t < 6 || t >= 19 ? "night" : (t < 7.5 || t >= 17) ? "dusk" : "day");

  // ── 상태 계산 ──────────────────────────────
  function statusAt(name, day, t) {
    const m = META[name];
    if (m.type === "dorm") return { code: "dorm" };
    const k = dayKey(day), h = m.hours[k];
    if (within(h, t)) return { code: "open", until: h[1] };
    const ida = m.idAccess && m.idAccess[k];
    if (within(ida, t)) return { code: "id", until: ida[1] };
    return { code: "closed" };
  }
  function nextOpening(name, day, t) {
    for (let step = 1; step <= 7 * 48; step++) {
      const total = t + step * 0.5, d = (day + Math.floor(total / 24)) % 7, tt = total % 24;
      const s = statusAt(name, d, tt);
      if (s.code === "open" || s.code === "id")
        return `${d === day && total < 24 ? "오늘" : DAY_NAMES[d] + "요일"} ${fmt(tt)}부터 ${s.code === "open" ? "개방" : "학생증 출입"}`;
    }
    return null;
  }
  const eventsOn = (day) => EVENTS.filter((e) => (Array.isArray(e.day) ? e.day : [e.day]).includes(day));
  const eventsIn = (name, day) => eventsOn(day).filter((e) => e.b === name).sort((a, b) => a.start - b.start);
  const phase = (e, t) => (t >= e.end ? "done" : t >= e.start ? "live" : "soon");
  const liveEvents = (name) => eventsIn(name, state.day).filter((e) => phase(e, state.time) === "live");
  const loudest = (evs) => evs.reduce((a, b) => (!a || NOISE_RANK[b.noise] > NOISE_RANK[a.noise] ? b : a), null);

  const loadReports = () => { try { return JSON.parse(localStorage.getItem("cn-reports") || "{}"); } catch { return {}; } };
  const saveReports = (r) => localStorage.setItem("cn-reports", JSON.stringify(r));
  const recentReports = (name, min = 90) => (loadReports()[name] || []).filter((r) => r.ts >= Date.now() - min * 60000);

  function quietCheck(name) {
    const m = META[name];
    if (!m.study) return { ok: false, na: true, reason: "이 건물에는 안내된 공부 공간이 없어요." };
    const s = statusAt(name, state.day, state.time);
    if (s.code === "closed") return { ok: false, reason: "지금은 닫혀 있어요." };
    const loud = liveEvents(name).filter((e) => NOISE_RANK[e.noise] >= 2);
    if (loud.length) return { ok: false, reason: `‘${loud[0].title}’ 진행 중이에요. ${fmt(loud[0].end)}에 끝나요.` };
    if (state.live && recentReports(name).some((r) => r.type === "noisy")) return { ok: false, reason: "최근 90분 안에 ‘시끄러워요’ 제보가 있었어요." };
    const soon = eventsIn(name, state.day).find((e) => e.noise === "high" && e.start > state.time && e.start - state.time <= 1);
    if (soon) return { ok: true, warn: true, reason: `${fmt(soon.start)}에 ‘${soon.title}’이 시작돼요.` };
    return { ok: true, reason: s.code === "id" ? "행사가 없고, 학생증으로 들어갈 수 있어요." : "진행 중인 행사가 없어요." };
  }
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

  // ── 지오메트리 준비 ────────────────────────
  const idByName = {}, centerByName = {};
  GEO.buildings.features = GEO.buildings.features.filter((f) => META[f.properties.name]);
  GEO.buildings.features.forEach((f) => {
    const m = META[f.properties.name];
    const floors = m.floors || (m.type === "dorm" ? 5 : 3);
    f.properties.h = floors * 4 + 2;
    idByName[f.properties.name] = f.id;
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
    f.geometry.coordinates.forEach((poly) => poly[0].forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }));
    centerByName[f.properties.name] = [(x0 + x1) / 2, (y0 + y1) / 2];
  });
  const campusBounds = (() => {
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
    GEO.campus.geometry.coordinates[0].forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    return [[x0, y0], [x1, y1]];
  })();
  const pad = (b, k) => { const dx = (b[1][0] - b[0][0]) * k, dy = (b[1][1] - b[0][1]) * k; return [[b[0][0] - dx, b[0][1] - dy], [b[1][0] + dx, b[1][1] + dy]]; };

  // ── 지도 ───────────────────────────────────
  const env0 = envAt(12);
  const map = new maplibregl.Map({
    container: "map",
    attributionControl: { compact: true, customAttribution: '건물 데이터 © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors' },
    bounds: campusBounds, fitBoundsOptions: { padding: 40 },
    maxBounds: pad(campusBounds, 1.2), maxPitch: 72, minZoom: 15, maxZoom: 19.5,
    style: {
      version: 8,
      sources: {
        campus: { type: "geojson", data: GEO.campus },
        green: { type: "geojson", data: GEO.green },
        roads: { type: "geojson", data: GEO.roads },
        others: { type: "geojson", data: GEO.others },
        bld: { type: "geojson", data: GEO.buildings },
        rings: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": env0.bg } },
        { id: "campus-glow", type: "line", source: "campus", paint: { "line-color": "#2f8cff", "line-width": 14, "line-blur": 12, "line-opacity": 0.35 } },
        { id: "campus-fill", type: "fill", source: "campus", paint: { "fill-color": env0.ground } },
        { id: "campus-edge", type: "line", source: "campus", paint: { "line-color": "#2f8cff", "line-width": 2, "line-opacity": 0.8 } },
        { id: "green", type: "fill", source: "green", paint: { "fill-color": env0.green } },
        { id: "roads", type: "line", source: "roads", filter: ["==", ["get", "kind"], "road"], layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": env0.road, "line-width": ["interpolate", ["exponential", 2], ["zoom"], 15, 2, 19, 22] } },
        { id: "paths", type: "line", source: "roads", filter: ["==", ["get", "kind"], "path"], layout: { "line-cap": "round" },
          paint: { "line-color": env0.path, "line-width": ["interpolate", ["exponential", 2], ["zoom"], 15, 1, 19, 8], "line-dasharray": [1.5, 1] } },
        { id: "ring-a", type: "circle", source: "rings", paint: { "circle-radius": 0, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#ff5d73", "circle-stroke-width": 3, "circle-pitch-alignment": "map", "circle-stroke-opacity": 0 } },
        { id: "ring-b", type: "circle", source: "rings", paint: { "circle-radius": 0, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#ff5d73", "circle-stroke-width": 3, "circle-pitch-alignment": "map", "circle-stroke-opacity": 0 } },
        { id: "others", type: "fill-extrusion", source: "others", paint: { "fill-extrusion-color": env0.other, "fill-extrusion-height": 10, "fill-extrusion-opacity": 0.9 } },
        { id: "bld", type: "fill-extrusion", source: "bld", paint: {
          "fill-extrusion-color": ["coalesce", ["feature-state", "color"], "#9aa6b2"],
          "fill-extrusion-height": ["*", ["get", "h"], ["case", ["boolean", ["feature-state", "sel"], false], 1.25, ["boolean", ["feature-state", "hover"], false], 1.08, 1]],
          "fill-extrusion-base": 0, "fill-extrusion-opacity": 0.96, "fill-extrusion-vertical-gradient": true,
          "fill-extrusion-height-transition": { duration: 350 }, "fill-extrusion-color-transition": { duration: 400 },
        } },
      ],
      light: { anchor: "map", color: env0.light, intensity: env0.li, position: [1.5, 200, 35] },
    },
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");

  // ── 건물 마커(이름표·퀘스트·소음) ─────────
  const markers = {};
  Object.keys(idByName).forEach((name) => {
    const el = document.createElement("div");
    el.className = "bmark";
    el.innerHTML = `<div class="icons"></div><div class="label">${esc(name)}</div>`;
    markers[name] = { el, icons: el.firstChild, marker: new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat(centerByName[name]).addTo(map) };
  });
  function updateLabelVisibility() {
    const z = map.getZoom();
    Object.entries(markers).forEach(([name, m]) => {
      const dorm = META[name].type === "dorm";
      const show = state.selected === name || z >= 18 || (z >= 16.9 && !dorm);
      m.el.querySelector(".label").style.display = show ? "" : "none";
    });
  }
  map.on("zoom", updateLabelVisibility);

  // ── 렌더링 ─────────────────────────────────
  function colorFor(name, phaseName) {
    const palette = STATUS_COLOR[phaseName === "day" ? "day" : "night"];
    let c = palette[statusAt(name, state.day, state.time).code];
    const env = envAt(state.time);
    if (!matchesFilter(name)) c = mix(c, env.ground, 0.72);
    if (state.selected === name) c = mix(c, "#ffffff", 0.18);
    else if (state.hover === name) c = mix(c, "#ffffff", 0.28);
    return c;
  }

  let ringPoints = [];
  function renderMap() {
    const env = envAt(state.time), ph = phaseOf(state.time);
    document.body.dataset.phase = ph;
    document.body.style.background = env.bg;
    if (!mapReady) return;
    map.setPaintProperty("bg", "background-color", env.bg);
    map.setPaintProperty("campus-fill", "fill-color", env.ground);
    map.setPaintProperty("green", "fill-color", env.green);
    map.setPaintProperty("roads", "line-color", env.road);
    map.setPaintProperty("paths", "line-color", env.path);
    map.setPaintProperty("others", "fill-extrusion-color", env.other);
    map.setPaintProperty("campus-glow", "line-opacity", ph === "night" ? 0.6 : 0.3);
    const az = ph === "night" ? 210 : 90 + ((Math.min(Math.max(state.time, 6), 18) - 6) / 12) * 180;
    const polar = ph === "night" ? 45 : 25 + Math.abs(state.time - 12) * 5;
    map.setLight({ anchor: "map", color: env.light, intensity: env.li, position: [1.5, az, polar] });
    try { map.setSky({ "sky-color": env.sky, "horizon-color": env.horizon, "fog-color": env.bg, "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.7, "fog-ground-blend": 0.4, "atmosphere-blend": 0 }); } catch (_) { /* 구버전 호환 */ }

    Object.entries(idByName).forEach(([name, id]) => {
      map.setFeatureState({ source: "bld", id }, { color: colorFor(name, ph), sel: state.selected === name, hover: state.hover === name });
    });

    ringPoints = [];
    Object.entries(markers).forEach(([name, m]) => {
      const live = liveEvents(name), top = loudest(live);
      const quest = eventsIn(name, state.day).some((e) => e.walkIn && phase(e, state.time) !== "done");
      let icons = "";
      if (top && top.noise !== "low") icons += `<div class="nmark ${top.noise}" title="${esc(top.title)}">🔊</div>`;
      if (quest) icons += `<div class="qmark" title="신청 없이 참여할 수 있는 프로그램"><span>!</span></div>`;
      m.icons.innerHTML = icons;
      m.el.classList.toggle("sel", state.selected === name);
      m.el.classList.toggle("faded", !matchesFilter(name));
      if (top && top.noise !== "low") ringPoints.push({ type: "Feature", properties: { noise: top.noise }, geometry: { type: "Point", coordinates: centerByName[name] } });
    });
    map.getSource("rings").setData({ type: "FeatureCollection", features: ringPoints });
    updateLabelVisibility();
  }

  // 소음 파동 애니메이션 (한 번의 루프로 두 겹 파동)
  function animateRings(ts) {
    if (mapReady && ringPoints.length) {
      const scale = Math.pow(2, map.getZoom() - 16);
      ["ring-a", "ring-b"].forEach((id, i) => {
        const p = REDUCED ? 0.5 : ((ts / 1800) + i * 0.5) % 1;
        map.setPaintProperty(id, "circle-radius", (8 + 46 * p) * scale);
        map.setPaintProperty(id, "circle-stroke-opacity", REDUCED ? 0.6 : (1 - p) * 0.85);
      });
    }
    if (!REDUCED) requestAnimationFrame(animateRings);
  }

  // ── 패널 ───────────────────────────────────
  const $body = document.getElementById("panel-body");
  const $panel = document.getElementById("panel");
  let lastView = "";

  function statusInfo(name) {
    const s = statusAt(name, state.day, state.time);
    if (s.code === "dorm") return { code: "dorm", text: "생활관 · 거주 학생만 출입" };
    if (s.code === "open") return { code: "open", text: `열려 있어요 · ${fmtEnd(s.until)}까지` };
    if (s.code === "id") return { code: "id", text: `학생증으로 출입 · ${fmtEnd(s.until)}까지` };
    const nx = nextOpening(name, state.day, state.time);
    return { code: "closed", text: `닫혀 있어요${nx ? ` · ${nx}` : ""}` };
  }

  // 행사 카드: 왼쪽은 시간표(시작·끝·진행 정도), 오른쪽은 내용. 색 막대 대신 정보로 구분
  function eventCard(e, { clickable = false, showBuilding = false } = {}) {
    const p = phase(e, state.time);
    const tag = clickable ? "button" : "div";
    const mins = Math.round((e.start - state.time) * 60);
    const phaseText = p === "live" ? "진행 중" : p === "done" ? "끝남" : mins <= 60 ? `${mins}분 뒤` : "예정";
    const pct = p === "live" ? Math.round(((state.time - e.start) / (e.end - e.start)) * 100) : p === "done" ? 100 : 0;
    return `<${tag} class="card ev ${p}" ${clickable ? `type="button" data-goto="${esc(e.b)}"` : ""}>
      <div class="ev-time">
        <b>${fmt(e.start)}</b><span>${fmt(e.end)}</span>
        <em class="ph">${phaseText}</em>
        ${p === "live" ? `<div class="mini" role="img" aria-label="${pct}% 진행"><i style="width:${Math.max(pct, 6)}%"></i></div>` : ""}
      </div>
      <div class="ev-body">
        <div class="t">${e.walkIn && p !== "done" ? '<i class="qd" aria-hidden="true"><span>!</span></i>' : ""}${esc(e.title)}</div>
        <div class="m">${showBuilding ? `${esc(e.b)} ` : ""}${esc(e.room)}</div>
        <div class="d">${esc(e.desc)}</div>
        <div class="ev-meta">
          <span class="meter n-${e.noise}" role="img" aria-label="소음 ${NOISE_LABEL[e.noise]}"><i></i><i></i><i></i></span>${NOISE_LABEL[e.noise]}
          <span class="dot" aria-hidden="true"></span>
          <span class="${e.walkIn ? "walk" : "apply"}">${e.walkIn ? "신청 없이 참여" : "사전 신청 필요"}</span>
        </div>
      </div>
    </${tag}>`;
  }

  // 건물 카드: 행사 카드와 같은 티켓 모양. 왼쪽 칸은 지금 상태와 남은 시간
  function buildingCard(name, { line = "", note = "" } = {}) {
    const m = META[name], s = statusAt(name, state.day, state.time), k = dayKey(state.day);
    const range0 = s.code === "open" ? m.hours[k] : s.code === "id" ? m.idAccess[k] : null;
    const left = range0 ? Math.max(0, Math.round(((range0[1] - state.time) / (range0[1] - range0[0])) * 100)) : 0;
    const label = { open: "열림", id: "학생증", closed: "닫힘", dorm: "거주자" }[s.code];
    const top = loudest(liveEvents(name));
    const nx = s.code === "closed" ? nextOpening(name, state.day, state.time) : null;
    return `<button class="card ev bcard ${s.code}" type="button" data-goto="${esc(name)}">
      <div class="ev-time">
        ${range0 ? `<b>${fmtEnd(range0[1])}</b><span>까지</span>` : `<b>–</b><span>&nbsp;</span>`}
        <em class="ph">${label}</em>
        ${range0 ? `<div class="mini" role="img" aria-label="남은 시간 ${left}%"><i style="width:${Math.max(left, 6)}%"></i></div>` : ""}
      </div>
      <div class="ev-body">
        <div class="t">${esc(name)}</div>
        ${line ? `<div class="m">${esc(line)}</div>` : ""}
        ${note ? `<div class="d">${esc(note)}</div>` : ""}
        ${nx ? `<div class="d">${esc(nx)}</div>` : ""}
        <div class="ev-meta">
          <span class="meter ${top ? "n-" + top.noise : ""}" role="img" aria-label="${top ? "소음 " + NOISE_LABEL[top.noise] : "행사 없음"}"><i></i><i></i><i></i></span>${top ? NOISE_LABEL[top.noise] : "행사 없음"}
          <span class="dot" aria-hidden="true"></span>
          <span>${TYPE_LABEL[m.type]}</span>
        </div>
      </div>
    </button>`;
  }

  const whenText = () => (state.live ? `지금, ${DAY_NAMES[state.day]}요일 ${fmt(state.time)}` : `${DAY_NAMES[state.day]}요일 ${fmt(state.time)}로 시간 이동 중`);

  function buildingList(names) {
    const order = { open: 0, id: 1, closed: 2, dorm: 3 };
    const ph = phaseOf(state.time) === "night" ? "night" : "day";
    return `<div class="bld-list">${names
      .sort((a, b) => order[statusAt(a, state.day, state.time).code] - order[statusAt(b, state.day, state.time).code] || a.localeCompare(b, "ko"))
      .map((n) => `<button type="button" data-goto="${esc(n)}"><i style="background:${STATUS_COLOR[ph][statusAt(n, state.day, state.time).code]}"></i>${esc(n)}</button>`).join("")}</div>`;
  }

  function renderHome() {
    const names = Object.keys(idByName);
    const nonDorm = names.filter((n) => META[n].type !== "dorm");
    const todays = eventsOn(state.day).sort((a, b) => a.start - b.start);
    const live = todays.filter((e) => phase(e, state.time) === "live");
    const walkins = todays.filter((e) => e.walkIn && phase(e, state.time) !== "done");
    let html = `<p class="kicker">${whenText()}</p>`;

    if (state.filter === "all") {
      html += `<h2>지금 캠퍼스, 열렸남?</h2><p class="sub">건물을 누르면 열림 여부와 행사, 공부하기 좋은지 알려 드려요.</p>
        <h3>지금 열리는 행사</h3>${live.length ? live.map((e) => eventCard(e, { clickable: true, showBuilding: true })).join("") : '<p class="empty">지금 열리는 행사가 없어요.</p>'}
        <h3>오늘 신청 없이 갈 수 있는 프로그램</h3>${walkins.length ? walkins.map((e) => eventCard(e, { clickable: true, showBuilding: true })).join("") : '<p class="empty">오늘 남은 프로그램이 없어요.</p>'}
        <h3>건물 목록</h3>${buildingList(names)}`;
    } else if (state.filter === "quiet") {
      const list = nonDorm.map((n) => ({ n, q: quietCheck(n) })).filter((x) => x.q.ok);
      html += `<h2>조용하남?</h2><p class="sub">지금 들어갈 수 있고, 소란스러운 행사가 없는 공부 공간이에요.</p><h3>추천 ${list.length}곳</h3>`;
      html += list.length ? list.map(({ n, q }) => buildingCard(n, { line: META[n].study, note: (q.warn ? "⚠️ " : "") + q.reason })).join("") : '<p class="empty">지금은 조건에 맞는 곳이 없어요. 아래 타임라인에서 시간을 바꿔 보세요.</p>';
    } else if (state.filter === "walkin") {
      html += `<h2>그냥 가도 되남?</h2><p class="sub">${DAY_NAMES[state.day]}요일에 사전 신청 없이 갈 수 있는 프로그램이에요. 지도에서 노란 느낌표가 떠 있는 건물이에요.</p><h3>${walkins.length}개</h3>`;
      html += walkins.length ? walkins.map((e) => eventCard(e, { clickable: true, showBuilding: true })).join("") : '<p class="empty">오늘 남은 프로그램이 없어요.</p>';
    } else if (state.filter === "event") {
      html += `<h2>시끄럽남?</h2><p class="sub">행사가 열리는 건물은 소란스러울 수 있어요. 빨간 파동이 소음 범위예요.</p><h3>${live.length}개</h3>`;
      html += live.length ? live.map((e) => eventCard(e, { clickable: true, showBuilding: true })).join("") : '<p class="empty">지금 열리는 행사가 없어요.</p>';
    } else if (state.filter === "idaccess") {
      const k = dayKey(state.day);
      const list = nonDorm.filter((n) => META[n].idAccess && META[n].idAccess[k]);
      html += `<h2>학생증으로 열리남?</h2><p class="sub">${DAY_NAMES[state.day]}요일에 개방 시간이 아니어도 학생증으로 들어갈 수 있는 건물이에요.</p><h3>${list.length}곳</h3>`;
      html += list.map((n) => buildingCard(n, { line: `개방 ${range(META[n].hours[k])}`, note: `학생증 출입 ${range(META[n].idAccess[k])}` })).join("") || '<p class="empty">이 요일에는 학생증으로 들어갈 수 있는 건물이 없어요.</p>';
    }
    return html;
  }

  function renderDetail(name) {
    const m = META[name], st = statusInfo(name);
    let html = `<button class="back" type="button" data-back>← 전체 보기</button>
      <p class="kicker">${TYPE_LABEL[m.type]}${m.floors ? `, 지상 ${m.floors}층` : ""}</p>
      <h2>${esc(name)}</h2><p class="sub">${whenText()}</p>
      <div class="status-bar ${st.code}"><i></i>${esc(st.text)}</div>`;
    if (m.type !== "dorm") {
      const q = quietCheck(name);
      const cls = q.na ? "na" : q.ok ? (q.warn ? "warn" : "good") : "bad";
      const head = q.na ? "공부 공간 없음" : q.ok ? (q.warn ? "지금은 괜찮지만 곧 시끄러워져요" : "지금 공부하기 좋아요") : "지금은 공부하기 어려워요";
      html += `<div class="verdict ${cls}"><b>${head}</b>${esc(q.reason)}${m.study ? `<small>공부 공간: ${esc(m.study)}</small>` : ""}</div>`;
      const evs = eventsIn(name, state.day);
      html += `<h3>${DAY_NAMES[state.day]}요일 행사·프로그램</h3>${evs.length ? evs.map((e) => eventCard(e)).join("") : '<p class="empty">예정된 행사가 없어요.</p>'}`;
      const k = dayKey(state.day);
      const row = (key, label) => `<li class="${k === key ? "today" : ""}"><span>${label}</span><span>${range(m.hours[key])}${m.idAccess && m.idAccess[key] ? `<small>학생증 출입 ${range(m.idAccess[key])}</small>` : ""}</span></li>`;
      html += `<h3>개방 시간</h3><ul class="hours">${row("wk", "평일")}${row("sat", "토요일")}${row("sun", "일요일")}</ul>`;
    }
    const reps = recentReports(name);
    html += `<h3>지금 상황 알리기</h3>
      <div class="report">${Object.entries(REPORT_TYPES).map(([k, v]) => `<button type="button" data-report="${k}">${v}</button>`).join("")}</div>
      <div class="report-log">${reps.length ? reps.slice(-3).reverse().map((r) => `${Math.max(1, Math.round((Date.now() - r.ts) / 60000))}분 전, ${REPORT_TYPES[r.type]}`).join("<br>") : "최근 90분 동안 들어온 제보가 없어요."}</div>`;
    const [lng, lat] = centerByName[name];
    html += `<div class="actions">
      <a class="btn primary" target="_blank" rel="noopener" href="https://map.kakao.com/link/to/${encodeURIComponent("한남대학교 " + name)},${lat},${lng}">카카오맵 길찾기</a>
      <button class="btn" type="button" data-share>링크 복사</button></div>`;
    return html;
  }

  function renderPanel() {
    const view = state.selected ? `b:${state.selected}` : `f:${state.filter}`;
    $body.innerHTML = state.selected ? renderDetail(state.selected) : renderHome();
    if (view !== lastView) {
      $body.classList.remove("panel-enter"); void $body.offsetWidth; $body.classList.add("panel-enter");
      $panel.scrollTop = 0; lastView = view;
    }
  }

  function renderHud() {
    const nonDorm = Object.keys(idByName).filter((n) => META[n].type !== "dorm");
    const cnt = (c) => nonDorm.filter((n) => statusAt(n, state.day, state.time).code === c).length;
    document.getElementById("c-open").textContent = cnt("open");
    document.getElementById("c-id").textContent = cnt("id");
    document.getElementById("c-ev").textContent = new Set(eventsOn(state.day).filter((e) => phase(e, state.time) === "live").map((e) => e.b)).size;
    document.getElementById("clock").textContent = `${DAY_NAMES[state.day]} ${fmt(state.time)}`;
    const ph = phaseOf(state.time);
    document.getElementById("phase-icon").textContent = ph === "night" ? "☾" : "☀";
    const pill = document.getElementById("live-pill");
    pill.textContent = state.live ? "실시간" : "시간 이동";
    pill.classList.toggle("travel", !state.live);
    document.getElementById("now-btn").classList.toggle("live", state.live);
    document.querySelectorAll(".days button").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.day === state.day)));
    const $t = document.getElementById("time");
    $t.value = state.time;
    $t.setAttribute("aria-valuetext", `${DAY_NAMES[state.day]}요일 ${fmt(state.time)}`);
    $t.style.setProperty("--thumb", ph === "night" ? "#9fb3e8" : ph === "dusk" ? "#ff7a45" : "#ffb12e");
  }

  function renderAll() { renderHud(); renderMap(); renderPanel(); }

  function cameraPadding() {
    if (isMobile()) return { top: 190, bottom: Math.round(innerHeight * 0.3) + 90, left: 16, right: 16 };
    if (innerWidth <= 1280) return { top: 280, bottom: 200, left: 30, right: 400 };
    return { top: 90, bottom: 110, left: 340, right: 450 };
  }

  function overview(duration = REDUCED ? 0 : 2600) {
    // 비스듬히 보면 앞뒤가 줄어 보이므로 계산된 줌보다 조금 더 가까이
    const padding = cameraPadding();
    const cam = map.cameraForBounds(campusBounds, { padding, bearing: -24 });
    if (!cam) return;
    map.easeTo({ center: cam.center, zoom: cam.zoom + 0.45, pitch: 55, bearing: -24, padding, duration, easing: (t) => 1 - Math.pow(1 - t, 3) });
  }

  function select(name, { fly = true } = {}) {
    state.selected = name;
    history.replaceState(null, "", name ? `#b=${encodeURIComponent(name)}` : location.pathname + location.search);
    if (name && fly) {
      $panel.classList.remove("expanded");
      map.flyTo({ center: centerByName[name], zoom: 17.7, pitch: 60, bearing: map.getBearing(), padding: cameraPadding(), duration: REDUCED ? 0 : 1100, essential: true });
    }
    renderAll();
  }

  // ── 입력 연결 ──────────────────────────────
  const today = new Date().getDay();
  const $days = document.querySelector(".days");
  DAY_ORDER.forEach((d) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.day = d; b.textContent = DAY_NAMES[d]; b.setAttribute("role", "radio");
    if (d === 0 || d === 6) b.classList.add("weekend");
    if (d === today) { b.classList.add("today"); b.setAttribute("aria-label", `${DAY_NAMES[d]}요일 (오늘)`); }
    b.addEventListener("click", () => { state.day = d; state.live = false; renderAll(); });
    $days.appendChild(b);
  });
  document.getElementById("time").addEventListener("input", (e) => { state.time = parseFloat(e.target.value); state.live = false; renderAll(); });
  document.getElementById("now-btn").addEventListener("click", () => { Object.assign(state, nowParts(), { live: true }); renderAll(); toast("현재 시각으로 돌아왔어요"); });

  document.querySelectorAll(".mode").forEach((btn) => btn.addEventListener("click", () => {
    document.querySelectorAll(".mode").forEach((x) => x.classList.toggle("active", x === btn));
    state.filter = btn.dataset.filter; state.selected = null;
    history.replaceState(null, "", location.pathname + location.search);
    if (!isMobile()) $panel.classList.add("expanded");
    renderAll();
  }));

  $body.addEventListener("click", (e) => {
    const go = e.target.closest("[data-goto]");
    if (go) return select(go.dataset.goto);
    if (e.target.closest("[data-back]")) { $panel.classList.remove("expanded"); return select(null, { fly: false }); }
    const rep = e.target.closest("[data-report]");
    if (rep && state.selected) {
      const all = loadReports();
      (all[state.selected] = all[state.selected] || []).push({ type: rep.dataset.report, ts: Date.now() });
      saveReports(all);
      toast(state.live ? "제보를 반영했어요" : "제보를 저장했어요. 실시간 모드에서 반영돼요");
      return renderAll();
    }
    if (e.target.closest("[data-share]")) {
      (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(() => toast("건물 링크를 복사했어요"), () => toast(location.href));
    }
  });
  document.getElementById("sheet-handle").addEventListener("click", () => $panel.classList.toggle("expanded"));

  map.on("mousemove", "bld", (e) => {
    const name = e.features[0] && e.features[0].properties.name;
    if (name !== state.hover) { state.hover = name; map.getCanvas().style.cursor = "pointer"; renderMap(); }
  });
  map.on("mouseleave", "bld", () => { state.hover = null; map.getCanvas().style.cursor = ""; renderMap(); });
  map.on("click", (e) => {
    const f = map.queryRenderedFeatures(e.point, { layers: ["bld"] })[0];
    if (f) select(f.properties.name);
    else if (state.selected) select(null, { fly: false });
  });

  let toastTimer;
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // ── 첫 방문 안내: 보기 모드 → 요일·시각, 두 단계 말풍선 ──
  // 한 번 닫으면 다시 뜨지 않음. 주소 끝에 ?guide 를 붙이면 다시 볼 수 있음.
  const COACH_KEY = "cn-coach-done";
  const COACH_STEPS = [
    {
      target: () => document.querySelector(".modes"),
      point: () => document.querySelector('.mode[data-filter="quiet"]'),
      title: "원하는 것만 골라 보기",
      text: "‘조용한 공부 공간’을 누르면 지금 공부하기 좋은 건물만 지도에 남아요. ‘바로 참여’는 신청 없이 갈 수 있는 프로그램이에요.",
    },
    {
      target: () => document.querySelector(".timeline"),
      point: () => document.getElementById("time"),
      title: "다른 시간도 미리 보기",
      text: "요일을 고르고 막대를 밀어 보세요. 주말 저녁에 어디가 열려 있는지 바로 보여요.",
    },
  ];
  const $coach = document.getElementById("coach");
  let coachStep = -1;
  const coachSeen = () => { try { return localStorage.getItem(COACH_KEY) === "1"; } catch { return false; } };

  function placeCoach() {
    if (coachStep < 0) return;
    const s = COACH_STEPS[coachStep];
    const box = s.target().getBoundingClientRect();
    const pt = s.point().getBoundingClientRect();
    const w = $coach.offsetWidth, h = $coach.offsetHeight, gap = 14, pad = 10;
    const cx = pt.left + pt.width / 2;
    const left = Math.max(pad, Math.min(innerWidth - w - pad, cx - w / 2));
    const below = box.top + box.height / 2 < innerHeight / 2;
    $coach.dataset.side = below ? "below" : "above";
    $coach.style.left = left + "px";
    $coach.style.top = (below ? box.bottom + gap : box.top - h - gap) + "px";
    $coach.style.setProperty("--ax", Math.max(18, Math.min(w - 18, cx - left)) + "px");
  }

  function showCoach(i) {
    document.querySelectorAll(".coach-target").forEach((el) => el.classList.remove("coach-target"));
    if (i >= COACH_STEPS.length) return endCoach();
    coachStep = i;
    const s = COACH_STEPS[i];
    document.getElementById("coach-step").textContent = `${i + 1} / ${COACH_STEPS.length}`;
    document.getElementById("coach-title").textContent = s.title;
    document.getElementById("coach-text").textContent = s.text;
    document.getElementById("coach-next").textContent = i === COACH_STEPS.length - 1 ? "시작하기" : "다음";
    s.target().classList.add("coach-target");
    $coach.hidden = false;
    // 다시 그려 등장 애니메이션을 단계마다 재생
    $coach.style.animation = "none"; void $coach.offsetWidth; $coach.style.animation = "";
    placeCoach();
    document.getElementById("coach-next").focus({ preventScroll: true });
  }

  function endCoach() {
    coachStep = -1;
    $coach.hidden = true;
    document.querySelectorAll(".coach-target").forEach((el) => el.classList.remove("coach-target"));
    try { localStorage.setItem(COACH_KEY, "1"); } catch {}
  }

  document.getElementById("coach-next").addEventListener("click", () => showCoach(coachStep + 1));
  document.getElementById("coach-skip").addEventListener("click", endCoach);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && coachStep >= 0) endCoach(); });
  addEventListener("resize", placeCoach);
  // 안내하는 조작부를 직접 써 보면 다음 단계로
  document.querySelectorAll(".mode").forEach((b) => b.addEventListener("click", () => { if (coachStep === 0) showCoach(1); }));
  document.getElementById("time").addEventListener("change", () => { if (coachStep === 1) endCoach(); });
  $days.addEventListener("click", () => { if (coachStep === 1) setTimeout(placeCoach); });

  const startCoach = () => {
    if (new URLSearchParams(location.search).has("guide") || !coachSeen()) {
      setTimeout(() => showCoach(0), REDUCED ? 300 : 2900); // 첫 시점 이동이 끝난 뒤
    }
  };

  setInterval(() => { if (state.live) { Object.assign(state, nowParts()); renderAll(); } }, 60000);

  // ── 시작: 위에서 내려다본 뒤 비스듬한 3D 시점으로 ──
  Object.assign(state, nowParts());
  renderHud(); renderPanel();
  map.on("load", () => {
    mapReady = true;
    renderMap();
    requestAnimationFrame(animateRings);
    const fromHash = decodeURIComponent((location.hash.match(/#b=(.+)/) || [])[1] || "");
    if (fromHash && idByName[fromHash]) return select(fromHash); // 건물 링크로 들어온 경우엔 안내 생략
    overview();
    startCoach();
  });
})();
