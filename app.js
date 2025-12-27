/* =========================
   FutureME+ v4.3
   ✅ Timetable current-time highlight (numbers stay visible)
   ✅ Calendar today highlight + long title ellipsis (no column expand)
   ✅ Integrated search + jump + 1.5s flash highlight
   ✅ Replace "alert" with "오늘 할 일" flag
   ✅ Dashboard: Today's tasks list + view-only modal
   ✅ Timetable filter toggle: "할 일만"
========================= */

const V42 = "fme_v42_";

/* ===== Settings Keys ===== */
const K = {
  themeLight: V42+"theme_light",
  showMonth:  V42+"show_month",
  showYear:   V42+"show_year",
  full30:     V42+"full30",
  tableView:  V42+"table_view",
  goal:       V42+"goal",
  future:     V42+"future_msgs",
  presets:    V42+"presets",

  // ✅ Todo completion per date
  todoDone:   V42+"todo_done_", // todo_done_YYYY-MM-DD_<day>_<start>_<sigHash>

  // ✅ Timetable filter
  todoOnly:   V42+"todo_only_view",

  // ✅ flash
  flash:      V42+"flash_tmp"
};

/* Weekly slots prefix */
const WEEK_PREFIX  = V42+"week_";     // week_<day>_<slot>

/* Calendar event prefix (1 per date) */
const EVENT_PREFIX = V42+"event_";    // event_YYYY-MM-DD

/* ===== Helpers ===== */
const $ = (id)=>document.getElementById(id);

function pad(n){ return String(n).padStart(2,"0"); }
function clamp01(x){ return Math.max(0, Math.min(1, x)); }
function pct(x){ return Math.round(clamp01(x)*100); }
function weekdayKor(i){ return ["일","월","화","수","목","금","토"][i]; }

function toast(msg, ms=1800){
  const t = $("toast");
  t.innerHTML = msg;
  t.style.display = "block";
  clearTimeout(toast._t);
  toast._t = setTimeout(()=> t.style.display="none", ms);
}

/* Double-tap zoom prevent */
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  if (now - lastTouchEnd <= 300) e.preventDefault();
  lastTouchEnd = now;
}, { passive:false });

/* ===== Defaults ===== */
function initDefaults(){
  if(localStorage.getItem(K.themeLight)===null) localStorage.setItem(K.themeLight,"0");
  if(localStorage.getItem(K.showMonth)===null) localStorage.setItem(K.showMonth,"0");
  if(localStorage.getItem(K.showYear)===null) localStorage.setItem(K.showYear,"0");
  if(localStorage.getItem(K.full30)===null) localStorage.setItem(K.full30,"0");
  if(localStorage.getItem(K.tableView)===null) localStorage.setItem(K.tableView,"0");
  if(localStorage.getItem(K.todoOnly)===null) localStorage.setItem(K.todoOnly,"0");

  if(localStorage.getItem(K.presets)===null) {
    const arr = [];
    for(let i=1;i<=5;i++){
      arr.push({ id:i, name:"", code:"", has:false });
    }
    localStorage.setItem(K.presets, JSON.stringify(arr));
  }
}
initDefaults();

/* ===== Screens ===== */
const screens = {
  home: $("screenHome"),
  timetable: $("screenTimetable"),
  calendar: $("screenCalendar")
};
function setSubTitle(txt){ $("subTitle").textContent = txt; }

function showScreen(name){
  Object.values(screens).forEach(s=>s.classList.remove("active"));
  screens[name].classList.add("active");

  if(name==="home") setSubTitle("Dashboard");
  if(name==="timetable") setSubTitle("Timetable");
  if(name==="calendar") setSubTitle("Calendar");

  if(name==="home"){
    updateHomeNowNext();
    updateProgressBars();
    renderTodoToday();
    checkFutureDue(false);
  }
  if(name==="timetable"){
    drawTimetableAll();
  }
  if(name==="calendar"){
    renderCalendar();
    renderSelectedEventCard();
  }
}

/* Top buttons */
$("btnHomeTop").onclick = ()=> showScreen("home");

/* ===== Settings Modal + Toggles ===== */
const modalSettings = $("modalSettings");
$("btnSettings").onclick = ()=> { syncTogglesFromStorage(); openModal(modalSettings); };
$("btnCloseSettings").onclick = ()=> closeModal(modalSettings);
$("btnSaveSettings").onclick = ()=> { closeModal(modalSettings); applySettings(); toast("<b>설정 적용됨</b>"); };

function openModal(el){ el.style.display="flex"; }
function closeModal(el){ el.style.display="none"; }

modalSettings.addEventListener("click",(e)=>{ if(e.target===modalSettings) closeModal(modalSettings); });

function getToggleEl(key){
  return document.querySelector(`.toggle[data-toggle="${key}"]`);
}
function setToggle(key, on){
  const el = getToggleEl(key);
  if(!el) return;
  el.classList.toggle("on", !!on);
}
function isToggleOn(key){
  const el = getToggleEl(key);
  return !!(el && el.classList.contains("on"));
}
document.querySelectorAll(".toggle").forEach(t=>{
  t.addEventListener("click", ()=> t.classList.toggle("on"));
});

/* Help modal */
const HELP_TEXT = {
  themeLight: { title:"화이트 모드", body:"활성화하면 테마가 밝은(화이트) 모드로 바뀜."},
  showMonth: { title:"한달 진행률", body:"활성화하면 홈에 “한달 진행률” 바가 추가됨."},
  showYear: { title:"일년 진행률", body:"활성화하면 홈에 “일년 진행률” 바가 추가됨."},
  full30: { title:"30분 보기(전체)", body:"시간표를 30분 단위로 쪼개서 표시함."},
  tableView: { title:"표 보기", body:"원형 대신 리스트 형태로 표시함."},
};

const modalHelp = $("modalHelp");
$("btnCloseHelp").onclick = ()=> closeModal(modalHelp);
$("btnHelpOk").onclick = ()=> closeModal(modalHelp);
document.querySelectorAll(".helpBtn").forEach(b=>{
  b.addEventListener("click", ()=>{
    const key = b.getAttribute("data-help");
    const info = HELP_TEXT[key] || {title:"도움말", body:"설명이 없어."};
    $("helpTitle").textContent = info.title;
    $("helpBody").textContent = info.body;
    openModal(modalHelp);
  });
});
modalHelp.addEventListener("click",(e)=>{ if(e.target===modalHelp) closeModal(modalHelp); });

function syncTogglesFromStorage(){
  setToggle("themeLight", localStorage.getItem(K.themeLight)==="1");
  setToggle("showMonth", localStorage.getItem(K.showMonth)==="1");
  setToggle("showYear",  localStorage.getItem(K.showYear)==="1");
  setToggle("full30",    localStorage.getItem(K.full30)==="1");
  setToggle("tableView", localStorage.getItem(K.tableView)==="1");
}

function applySettings(){
  const light = isToggleOn("themeLight");
  localStorage.setItem(K.themeLight, light ? "1":"0");
  document.body.classList.toggle("light", light);

  localStorage.setItem(K.showMonth, isToggleOn("showMonth") ? "1":"0");
  localStorage.setItem(K.showYear,  isToggleOn("showYear") ? "1":"0");
  localStorage.setItem(K.full30,    isToggleOn("full30") ? "1":"0");
  localStorage.setItem(K.tableView, isToggleOn("tableView") ? "1":"0");

  $("pMonthBlock").style.display = localStorage.getItem(K.showMonth)==="1" ? "block":"none";
  $("pYearBlock").style.display  = localStorage.getItem(K.showYear)==="1"  ? "block":"none";

  drawTimetableAll();
}

/* Settings code buttons */
$("btnExportFromSettings").onclick = ()=> exportWeeklyCodeToClipboard();
$("btnImportFromSettings").onclick = ()=> importWeeklyCodePrompt();

/* ===== Home time + progress + goal + future ===== */
function updateClock(){
  const now = new Date();
  $("homeDate").textContent = `${now.getFullYear()}.${pad(now.getMonth()+1)}.${pad(now.getDate())}`;
  $("homeWeekday").textContent = `${weekdayKor(now.getDay())}요일`;
  $("homeTime").textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $("homeSec").textContent = `초: ${pad(now.getSeconds())}`;
}
setInterval(updateClock, 1000);
updateClock();

/* Progress */
function daysInMonth(y,m0){ return new Date(y,m0+1,0).getDate(); }
function isLeapYear(y){ return (y%4===0 && y%100!==0) || (y%400===0); }
function dayOfYear(now){
  const start = new Date(now.getFullYear(),0,1);
  return Math.floor((now-start)/(1000*60*60*24))+1;
}
function updateProgressBars(){
  const now = new Date();
  const secToday = now.getHours()*3600 + now.getMinutes()*60 + now.getSeconds();
  const dayRatio = secToday/86400;
  $("pDayFill").style.width = (clamp01(dayRatio)*100).toFixed(2)+"%";
  $("pDayText").textContent = `${pct(dayRatio)}% · ${pad(now.getHours())}:${pad(now.getMinutes())}`;

  const y = now.getFullYear();
  const m0 = now.getMonth();
  const d = now.getDate();
  const dim = daysInMonth(y,m0);
  const monthRatio = ((d-1)+dayRatio)/dim;
  $("pMonthFill").style.width = (clamp01(monthRatio)*100).toFixed(2)+"%";
  $("pMonthText").textContent = `${pct(monthRatio)}% · ${m0+1}월 ${d}일 / ${dim}일`;

  const doy = dayOfYear(now);
  const total = isLeapYear(y) ? 366 : 365;
  const yearRatio = ((doy-1)+dayRatio)/total;
  $("pYearFill").style.width = (clamp01(yearRatio)*100).toFixed(2)+"%";
  $("pYearText").textContent = `${pct(yearRatio)}% · ${y}년 ${doy}일째 / ${total}일`;
}
setInterval(updateProgressBars, 1000);
updateProgressBars();

/* Goal */
$("goalInput").value = localStorage.getItem(K.goal) || "";
$("goalInput").addEventListener("input", ()=> localStorage.setItem(K.goal, $("goalInput").value));
$("btnSaveGoal").onclick = ()=>{
  localStorage.setItem(K.goal, $("goalInput").value);
  $("goalSaved").style.display="block";
  setTimeout(()=> $("goalSaved").style.display="none", 900);
  toast("<b>목표 저장됨</b>");
};

/* ===== Future messages ===== */
const modalFuture = $("modalFuture");
$("btnOpenFuture").onclick = ()=> {
  const now = new Date();
  $("futureDate").value = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
  $("futureTime").value = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $("futureText").value = "";
  renderFutureList();
  openModal(modalFuture);
};
$("btnCloseFuture").onclick = ()=> closeModal(modalFuture);
$("btnFutureClose2").onclick = ()=> closeModal(modalFuture);
modalFuture.addEventListener("click",(e)=>{ if(e.target===modalFuture) closeModal(modalFuture); });

function loadFuture(){
  const raw = localStorage.getItem(K.future);
  if(!raw) return [];
  try{
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  }catch{ return []; }
}
function saveFutureArr(arr){ localStorage.setItem(K.future, JSON.stringify(arr)); }

$("btnFutureSave").onclick = ()=>{
  const d = $("futureDate").value;
  const t = $("futureTime").value || "00:00";
  const txt = $("futureText").value.trim();
  if(!d || !txt){ alert("날짜랑 메시지는 꼭 넣어줘"); return; }
  const when = new Date(`${d}T${t}:00`).getTime();
  if(Number.isNaN(when)){ alert("날짜/시간이 이상해"); return; }

  const arr = loadFuture();
  arr.push({ when, text: txt, seen: false });
  saveFutureArr(arr);
  renderFutureList();
  renderFutureSummary();
  toast("<b>미래 메시지 저장됨</b>");
};

$("btnFutureClear").onclick = ()=>{
  if(!confirm("미래 메시지 전부 삭제할까?")) return;
  saveFutureArr([]);
  renderFutureList();
  renderFutureSummary();
  toast("<b>미래 메시지 전체삭제</b>");
};

function renderFutureSummary(){
  const arr = loadFuture().sort((a,b)=>a.when-b.when);
  const now = Date.now();
  const upcoming = arr.filter(x=>x.when>now);
  $("futureSummary").textContent = upcoming.length
    ? `예정 ${upcoming.length}개 · 다음: ${new Date(upcoming[0].when).toLocaleString()}`
    : "아직 메시지 없음";
}
function renderFutureList(){
  const arr = loadFuture().sort((a,b)=>a.when-b.when);
  if(!arr.length){ $("futureListText").textContent = "저장된 메시지 없음"; return; }
  const lines = arr.slice(-8).map(x=>{
    const dt = new Date(x.when);
    return `• ${dt.toLocaleString()} : ${String(x.text).slice(0,26)}${String(x.text).length>26?'…':''}`;
  });
  $("futureListText").textContent = lines.join("\n");
}
function checkFutureDue(showToast){
  const arr = loadFuture();
  if(!arr.length) return;

  const now = Date.now();
  let changed = false;
  const due = [];
  for(const m of arr){
    if(!m.seen && m.when <= now){
      m.seen = true;
      due.push(m);
      changed = true;
    }
  }
  if(changed) saveFutureArr(arr);

  if(due.length && showToast){
    const latest = due[due.length-1];
    toast(`📩 <b>미래 메시지</b> : ${String(latest.text).slice(0,60)}`, 3200);
  }
  renderFutureSummary();
}
setInterval(()=>checkFutureDue(true), 15000);
renderFutureSummary();

/* ===== Timetable data model ===== */
const DAYS = ["월","화","수","목","금","토","일"];
const SLOT_COUNT = 48;               // 30분 단위 슬롯
const SLOT_DEG = 360 / SLOT_COUNT;
const R = 140;

const COLOR_PALETTE = [
  {name:"초록",  val:"rgba(76,175,80,0.60)"},
  {name:"파랑",  val:"rgba(33,150,243,0.60)"},
  {name:"주황",  val:"rgba(255,152,0,0.60)"},
  {name:"빨강",  val:"rgba(244,67,54,0.60)"},
  {name:"보라",  val:"rgba(156,39,176,0.60)"},
  {name:"핑크",  val:"rgba(233,30,99,0.60)"},
  {name:"민트",  val:"rgba(0,188,212,0.60)"},
  {name:"라임",  val:"rgba(205,220,57,0.60)"},
  {name:"회색",  val:"rgba(158,158,158,0.60)"},
  {name:"남색",  val:"rgba(63,81,181,0.60)"},
  {name:"갈색",  val:"rgba(121,85,72,0.60)"},
  {name:"검정",  val:"rgba(0,0,0,0.40)"},
];
function colorByIndex(i){ return COLOR_PALETTE[i]?.val || COLOR_PALETTE[0].val; }

function weekKey(day, slot){ return `${WEEK_PREFIX}${day}_${slot}`; }
function getSlot(day, slot){
  const raw = localStorage.getItem(weekKey(day,slot));
  if(!raw) return null;
  try{ return JSON.parse(raw); }catch{ return null; }
}
function setSlot(day, slot, obj){ localStorage.setItem(weekKey(day,slot), JSON.stringify(obj)); }
function delSlot(day, slot){ localStorage.removeItem(weekKey(day,slot)); }
function getSlots(day){
  const arr = new Array(SLOT_COUNT).fill(null);
  for(let i=0;i<SLOT_COUNT;i++) arr[i] = getSlot(day,i);
  return arr;
}

/* schedule signature (for segment merge) */
function sig(d){
  if(!d) return "";
  return `${d.title||""}|||${d.memo||""}|||${String(d.colorIndex??0)}|||${d.todoOn?1:0}`;
}
function same(a,b){ return !!(a && b && sig(a)===sig(b)); }

/* segments */
function segments(day){
  const slots = getSlots(day);
  const segs = [];
  let i=0;
  while(i<SLOT_COUNT){
    const d = slots[i];
    if(!d){ i++; continue; }
    let j=i+1;
    while(j<SLOT_COUNT && slots[j] && same(d, slots[j])) j++;
    segs.push({start:i, endEx:j, data:d});
    i=j;
  }
  return segs;
}
function findSegmentContaining(day, slot){
  const segs = segments(day);
  for(const seg of segs){
    if(slot>=seg.start && slot<seg.endEx) return seg;
  }
  return null;
}

function slotToTime(slot){
  const m = slot*30;
  const h = Math.floor(m/60);
  const mm = m%60;
  return `${pad(h)}:${pad(mm)}`;
}
function slotRangeText(s,eEx){ return `${slotToTime(s)}~${slotToTime(eEx)}`; }

function todayDateStr(){
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth()+1)}-${pad(n.getDate())}`;
}
function todayScheduleDay(){
  const now = new Date();
  const kor = weekdayKor(now.getDay());
  return ({월:"월",화:"화",수:"수",목:"목",금:"금",토:"토",일:"일"})[kor] || "월";
}
function currentSlotIndex(){
  const now = new Date();
  const mins = now.getHours()*60 + now.getMinutes();
  return Math.floor(mins/30);
}

/* ===== Timetable state ===== */
let currentDay = "월";
let toggle30 = localStorage.getItem(K.full30)==="1";
let tableOn  = localStorage.getItem(K.tableView)==="1";
let todoOnlyView = localStorage.getItem(K.todoOnly)==="1";

/* ✅ flash state */
let flashTT = null;   // {day,start,endEx,until}
let flashCAL = null;  // {dateStr, until}

/* Days row */
function drawDaysRow(){
  const box = $("daysRow");
  box.innerHTML = "";
  DAYS.forEach(d=>{
    const b = document.createElement("button");
    b.className = "dayBtn" + (d===currentDay ? " active":"");
    b.textContent = d;
    b.onclick = ()=>{
      currentDay = d;
      drawDaysRow();
      drawTimetableAll();
      updateHomeNowNext();
    };
    box.appendChild(b);
  });
}

/* ===== “할 일만” 버튼 ===== */
function syncTodoOnlyBtn(){
  const btn = $("btnTodoOnly");
  btn.classList.toggle("active", todoOnlyView);
}
$("btnTodoOnly").onclick = ()=>{
  todoOnlyView = !todoOnlyView;
  localStorage.setItem(K.todoOnly, todoOnlyView ? "1":"0");
  syncTodoOnlyBtn();
  drawTimetableAll();
  toast(todoOnlyView ? "<b>할 일만 보기 ON</b>" : "<b>할 일만 보기 OFF</b>");
};

/* SVG helpers */
function polar(r, angleDeg){
  const rad = (angleDeg - 90) * Math.PI / 180;
  return { x: r * Math.cos(rad), y: r * Math.sin(rad) };
}
function sectorPath(startAngle, endAngle, radius){
  const p1 = polar(radius, startAngle);
  const p2 = polar(radius, endAngle);
  const largeArc = (endAngle-startAngle) > 180 ? 1 : 0;
  return `M 0 0 L ${p1.x} ${p1.y} A ${radius} ${radius} 0 ${largeArc} 1 ${p2.x} ${p2.y} Z`;
}
function drawDivisionLines(svg, divisions){
  const stroke = "rgba(255,255,255,.08)";
  for(let i=0;i<divisions;i++){
    const angle = (360/divisions)*i;
    const p = polar(R, angle);
    const line = document.createElementNS("http://www.w3.org/2000/svg","line");
    line.setAttribute("x1",0); line.setAttribute("y1",0);
    line.setAttribute("x2",p.x); line.setAttribute("y2",p.y);
    line.setAttribute("stroke", stroke);
    svg.appendChild(line);
  }
}
function drawOutline(svg){
  const c = document.createElementNS("http://www.w3.org/2000/svg","circle");
  c.setAttribute("cx",0); c.setAttribute("cy",0); c.setAttribute("r",R);
  c.setAttribute("fill","none");
  c.setAttribute("stroke","rgba(255,255,255,.18)");
  c.setAttribute("stroke-width","2");
  svg.appendChild(c);
}
function drawHours(svg){
  // ✅ 숫자 더 바깥쪽 + 더 선명하게 해서 하이라이트에 안 묻힘
  for(let h=0; h<24; h++){
    const angle = h * 15; // 0 위 / 6 오른쪽
    const p = polar(132, angle);
    const t = document.createElementNS("http://www.w3.org/2000/svg","text");
    t.setAttribute("x", p.x);
    t.setAttribute("y", p.y);
    t.setAttribute("text-anchor","middle");
    t.setAttribute("dominant-baseline","middle");
    t.setAttribute("fill","rgba(255,255,255,.82)");
    t.setAttribute("font-size","12");
    t.style.pointerEvents = "none";
    t.textContent = String(h);
    svg.appendChild(t);
  }
}

/* ===== Flash helpers ===== */
function setFlashTimetable(day, start, endEx){
  flashTT = { day, start, endEx, until: Date.now()+1500 };
  drawTimetableAll();
  setTimeout(()=>{ flashTT=null; drawTimetableAll(); }, 1550);
}
function setFlashCalendar(dateStr){
  flashCAL = { dateStr, until: Date.now()+1500 };
  renderCalendar();
  setTimeout(()=>{ flashCAL=null; renderCalendar(); }, 1550);
}

/* ===== Table view ===== */
function addTableRow(timeText, titleText, colorIndex, isNow, isFlash, onClick){
  const row = document.createElement("div");
  row.className = "tRow" + (isNow ? " now" : "") + (isFlash ? " flash" : "");
  row.onclick = onClick;

  const time = document.createElement("div");
  time.className = "tTime";
  time.textContent = timeText;

  const title = document.createElement("div");
  title.className = "tTitle";
  title.textContent = titleText || "일정 없음";

  const badge = document.createElement("div");
  badge.className = "tBadge";
  badge.style.background = (colorIndex==null) ? "rgba(255,255,255,.18)" : colorByIndex(colorIndex);

  row.appendChild(time);
  row.appendChild(title);
  row.appendChild(badge);
  $("tList").appendChild(row);
}

function drawWeeklyTable(){
  $("tList").innerHTML = "";
  $("tableTitle").textContent = `${currentDay}요일`;

  toggle30 = localStorage.getItem(K.full30)==="1";
  todoOnlyView = localStorage.getItem(K.todoOnly)==="1";

  const filterTxt = todoOnlyView ? "· 할 일만" : "";
  $("tableSub").textContent = toggle30 ? `표 보기 · 30분(연속 합침) ${filterTxt}` : `표 보기 · 1시간 기본(연속 합침) ${filterTxt}`;

  const slotsArr = getSlots(currentDay);
  let segs = segments(currentDay);

  if(todoOnlyView) segs = segs.filter(s=>!!s.data?.todoOn);

  const todayDay = todayScheduleDay();
  const curSlot = currentSlotIndex();

  function openForSlots(slots){ openScheduleModal(currentDay, slots); }

  if(todoOnlyView){
    // ✅ 필터 ON: 할 일만 리스트
    for(const seg of segs){
      const isNow = (currentDay===todayDay && curSlot>=seg.start && curSlot<seg.endEx);
      const isFlash = !!(flashTT && flashTT.day===currentDay && flashTT.start===seg.start && flashTT.endEx===seg.endEx && Date.now()<flashTT.until);
      const slots = [];
      for(let k=seg.start;k<seg.endEx;k++) slots.push(k);
      addTableRow(slotRangeText(seg.start, seg.endEx), seg.data.title||"", seg.data.colorIndex??0, isNow, isFlash, ()=>openForSlots(slots));
    }
    return;
  }

  // ✅ 필터 OFF: 기존 동작
  if(toggle30){
    let s=0;
    while(s<48){
      if(slotsArr[s]){
        const seg = segments(currentDay).find(g=>g.start===s);
        const rangeSlots = [];
        for(let k=seg.start;k<seg.endEx;k++) rangeSlots.push(k);

        const isNow = (currentDay===todayDay && curSlot>=seg.start && curSlot<seg.endEx);
        const isFlash = !!(flashTT && flashTT.day===currentDay && flashTT.start===seg.start && flashTT.endEx===seg.endEx && Date.now()<flashTT.until);

        addTableRow(slotRangeText(seg.start, seg.endEx), seg.data.title||"", seg.data.colorIndex??0, isNow, isFlash, ()=>openForSlots(rangeSlots));
        s = seg.endEx;
      }else{
        const isNow = (currentDay===todayDay && curSlot===s);
        addTableRow(`${slotToTime(s)}~${slotToTime(s+1)}`, "", null, isNow, false, ()=>openForSlots([s]));
        s++;
      }
    }
  }else{
    let s=0;
    const segsAll = segments(currentDay);
    while(s<48){
      const hour = Math.floor(s/2);
      const s0 = hour*2, s1=s0+1;

      if(slotsArr[s]){
        const seg = segsAll.find(g=>g.start===s);
        const rangeSlots = [];
        for(let k=seg.start;k<seg.endEx;k++) rangeSlots.push(k);

        const isNow = (currentDay===todayDay && curSlot>=seg.start && curSlot<seg.endEx);
        const isFlash = !!(flashTT && flashTT.day===currentDay && flashTT.start===seg.start && flashTT.endEx===seg.endEx && Date.now()<flashTT.until);

        addTableRow(slotRangeText(seg.start, seg.endEx), seg.data.title||"", seg.data.colorIndex??0, isNow, isFlash, ()=>openForSlots(rangeSlots));
        s = seg.endEx;
        continue;
      }

      if(s===s0 && !slotsArr[s0] && !slotsArr[s1]){
        const isNow = (currentDay===todayDay && curSlot>=s0 && curSlot<=s1);
        addTableRow(`${pad(hour)}:00~${pad(hour)}:59`, "", null, isNow, false, ()=>openForSlots([s0,s1]));
        s += 2;
      }else{
        const isNow = (currentDay===todayDay && curSlot===s);
        addTableRow(`${slotToTime(s)}~${slotToTime(s+1)}`, "", null, isNow, false, ()=>openForSlots([s]));
        s += 1;
      }
    }
  }
}

/* ===== Weekly Clock draw ===== */
function drawWeeklyClock(){
  const svg = $("clock");
  svg.innerHTML = "";

  toggle30 = localStorage.getItem(K.full30)==="1";
  todoOnlyView = localStorage.getItem(K.todoOnly)==="1";

  if(toggle30) drawDivisionLines(svg, 48);
  else drawDivisionLines(svg, 24);

  const slotsArr = getSlots(currentDay);
  let segs = segments(currentDay);

  // ✅ 필터
  if(todoOnlyView) segs = segs.filter(s=>!!s.data?.todoOn);

  // colored segments
  for(const seg of segs){
    const startA = seg.start * SLOT_DEG;
    const endA   = seg.endEx * SLOT_DEG;

    const path = document.createElementNS("http://www.w3.org/2000/svg","path");
    path.setAttribute("d", sectorPath(startA,endA,R));
    path.setAttribute("fill", colorByIndex(seg.data.colorIndex ?? 0));
    svg.appendChild(path);

    // segment label
    const mid = (startA+endA)/2;
    const pos = polar(96, mid); // ✅ 숫자(132)랑 겹침 줄임

    const tx = document.createElementNS("http://www.w3.org/2000/svg","text");
    tx.setAttribute("x", pos.x);
    tx.setAttribute("y", pos.y);
    tx.setAttribute("text-anchor","middle");
    tx.setAttribute("dominant-baseline","middle");
    tx.setAttribute("fill","rgba(255,255,255,.92)");
    tx.setAttribute("font-size","10");
    tx.style.pointerEvents="none";
    tx.textContent = (seg.data.title||"").slice(0,12);
    svg.appendChild(tx);

    const slots = [];
    for(let s=seg.start;s<seg.endEx;s++) slots.push(s);

    const hit = document.createElementNS("http://www.w3.org/2000/svg","path");
    hit.setAttribute("d", sectorPath(startA,endA,R));
    hit.setAttribute("fill","transparent");
    hit.style.cursor="pointer";
    hit.onclick = ()=> openScheduleModal(currentDay, slots);
    svg.appendChild(hit);
  }

  // empty click areas (필터 OFF일 때만)
  if(!todoOnlyView){
    if(toggle30){
      for(let slot=0; slot<48; slot++){
        if(slotsArr[slot]) continue;
        const startA = slot*SLOT_DEG;
        const endA = (slot+1)*SLOT_DEG;
        const hit = document.createElementNS("http://www.w3.org/2000/svg","path");
        hit.setAttribute("d", sectorPath(startA,endA,R));
        hit.setAttribute("fill","transparent");
        hit.style.cursor="pointer";
        hit.onclick = ()=> openScheduleModal(currentDay, [slot]);
        svg.appendChild(hit);
      }
    }else{
      for(let hour=0; hour<24; hour++){
        const s0 = hour*2, s1=s0+1;
        const empty0 = !slotsArr[s0], empty1=!slotsArr[s1];

        if(empty0 && empty1){
          const startA = hour*15;
          const endA   = startA+15;
          const hit = document.createElementNS("http://www.w3.org/2000/svg","path");
          hit.setAttribute("d", sectorPath(startA,endA,R));
          hit.setAttribute("fill","transparent");
          hit.style.cursor="pointer";
          hit.onclick = ()=> openScheduleModal(currentDay, [s0,s1]);
          svg.appendChild(hit);
        }else{
          if(empty0){
            const startA = s0*SLOT_DEG, endA=(s0+1)*SLOT_DEG;
            const hit = document.createElementNS("http://www.w3.org/2000/svg","path");
            hit.setAttribute("d", sectorPath(startA,endA,R));
            hit.setAttribute("fill","transparent");
            hit.style.cursor="pointer";
            hit.onclick = ()=> openScheduleModal(currentDay, [s0]);
            svg.appendChild(hit);
          }
          if(empty1){
            const startA = s1*SLOT_DEG, endA=(s1+1)*SLOT_DEG;
            const hit = document.createElementNS("http://www.w3.org/2000/svg","path");
            hit.setAttribute("d", sectorPath(startA,endA,R));
            hit.setAttribute("fill","transparent");
            hit.style.cursor="pointer";
            hit.onclick = ()=> openScheduleModal(currentDay, [s1]);
            svg.appendChild(hit);
          }
        }
      }
    }
  }

  // ✅ Current time highlight (only when showing today's day)
  const todayDay = todayScheduleDay();
  if(currentDay === todayDay){
    const curSlot = currentSlotIndex();
    let hStart = null, hEnd = null;

    const seg = findSegmentContaining(currentDay, curSlot);
    if(seg){
      hStart = seg.start;
      hEnd = seg.endEx;
    }else{
      if(toggle30){
        hStart = curSlot;
        hEnd = curSlot + 1;
      }else{
        const hour = Math.floor(curSlot/2);
        hStart = hour*2;
        hEnd = hStart+2;
      }
    }

    const startA = hStart * SLOT_DEG;
    const endA = hEnd * SLOT_DEG;

    const hp = document.createElementNS("http://www.w3.org/2000/svg","path");
    hp.setAttribute("d", sectorPath(startA,endA,R));
    hp.setAttribute("fill","transparent");
    hp.setAttribute("stroke","rgba(255,255,255,.65)");
    hp.setAttribute("stroke-width","2.5");
    hp.style.pointerEvents="none";
    svg.appendChild(hp);
  }

  // ✅ Flash highlight from search jump
  if(flashTT && flashTT.day===currentDay && Date.now()<flashTT.until){
    const startA = flashTT.start * SLOT_DEG;
    const endA = flashTT.endEx * SLOT_DEG;
    const fp = document.createElementNS("http://www.w3.org/2000/svg","path");
    fp.setAttribute("d", sectorPath(startA,endA,R));
    fp.setAttribute("fill","transparent");
    fp.setAttribute("stroke","rgba(255,255,255,.92)");
    fp.setAttribute("stroke-width","4.5");
    fp.setAttribute("stroke-dasharray","6 4");
    fp.style.pointerEvents="none";
    svg.appendChild(fp);
  }

  drawOutline(svg);
  drawHours(svg);
}

function drawTimetableAll(){
  toggle30 = localStorage.getItem(K.full30)==="1";
  tableOn  = localStorage.getItem(K.tableView)==="1";
  todoOnlyView = localStorage.getItem(K.todoOnly)==="1";
  syncTodoOnlyBtn();

  $("ttModeChip").textContent = tableOn ? "표" : "원형";

  $("tableView").style.display = tableOn ? "block" : "none";
  $("clock").style.display = tableOn ? "none" : "block";

  if(tableOn) drawWeeklyTable();
  else drawWeeklyClock();
}

/* ===== Schedule modal ===== */
const modalSchedule = $("modalSchedule");
const palette = $("palette");
const rangeStart = $("rangeStart");
const rangeEnd = $("rangeEnd");

let selectedSlots = [];
let selectedColorIndex = 0;
let originalRange = null;

function buildPalette(){
  palette.innerHTML = "";
  COLOR_PALETTE.forEach((c, idx)=>{
    const b = document.createElement("button");
    b.type="button";
    b.className="colorBtn";
    b.style.background = c.val;
    b.title = c.name;
    b.onclick = ()=>{
      selectedColorIndex = idx;
      refreshPaletteActive();
    };
    palette.appendChild(b);
  });
}
function refreshPaletteActive(){
  [...palette.children].forEach((el, idx)=>{
    el.classList.toggle("active", idx===selectedColorIndex);
  });
}
buildPalette();

function buildRangeSelects(){
  rangeStart.innerHTML = "";
  rangeEnd.innerHTML = "";
  for(let s=0;s<48;s++){
    const opt1 = document.createElement("option");
    opt1.value = String(s);
    opt1.textContent = slotToTime(s);
    rangeStart.appendChild(opt1);

    const opt2 = document.createElement("option");
    opt2.value = String(s+1);
    opt2.textContent = slotToTime(s+1);
    rangeEnd.appendChild(opt2);
  }
}
buildRangeSelects();

function openScheduleModal(day, slots){
  selectedSlots = slots.slice().sort((a,b)=>a-b);

  const start = selectedSlots[0];
  const endEx = selectedSlots[selectedSlots.length-1] + 1;

  const existing = getSlot(day, start);
  if(existing){
    const seg = findSegmentContaining(day, start);
    originalRange = seg ? {start:seg.start, endEx:seg.endEx} : {start, endEx};
  }else{
    originalRange = null;
  }

  $("schedTitle").textContent = `${day}요일 ${slotRangeText(start,endEx)}`;
  rangeStart.value = String(start);
  rangeEnd.value = String(endEx);

  if(existing){
    $("inputTitle").value = existing.title || "";
    $("inputMemo").value = existing.memo || "";
    selectedColorIndex = existing.colorIndex ?? 0;

    setToggle("todoOn", !!existing.todoOn);

    $("btnDeleteSched").style.display = "inline-block";
  }else{
    $("inputTitle").value = "";
    $("inputMemo").value = "";
    selectedColorIndex = 0;

    setToggle("todoOn", false);

    $("btnDeleteSched").style.display = "none";
  }

  refreshPaletteActive();
  openModal(modalSchedule);
  setTimeout(()=> $("inputTitle").focus(), 0);
}

$("btnCloseSched").onclick = ()=> closeModal(modalSchedule);
$("btnCancelSched").onclick = ()=> closeModal(modalSchedule);
modalSchedule.addEventListener("click",(e)=>{ if(e.target===modalSchedule) closeModal(modalSchedule); });

$("btnSaveSched").onclick = ()=>{
  const title = $("inputTitle").value.trim();
  if(!title){ alert("일정 이름은 꼭 넣어줘"); return; }

  const s = parseInt(rangeStart.value,10);
  const eEx = parseInt(rangeEnd.value,10);
  if(!(eEx>s) || s<0 || eEx>48){ alert("범위가 이상해"); return; }

  const obj = {
    title,
    memo: $("inputMemo").value.trim(),
    colorIndex: selectedColorIndex,
    todoOn: isToggleOn("todoOn")
  };

  // clear previous segment when editing and shrinking/expanding
  if(originalRange){
    for(let slot=originalRange.start; slot<originalRange.endEx; slot++) delSlot(currentDay, slot);
  }
  for(let slot=s; slot<eEx; slot++) setSlot(currentDay, slot, obj);

  closeModal(modalSchedule);
  drawTimetableAll();
  updateHomeNowNext();
  renderTodoToday();
  toast("<b>일정 저장됨</b>");
};

$("btnDeleteSched").onclick = ()=>{
  if(!confirm("정말 삭제할까?")) return;

  const s = parseInt(rangeStart.value,10);
  const eEx = parseInt(rangeEnd.value,10);

  if(originalRange){
    for(let slot=originalRange.start; slot<originalRange.endEx; slot++) delSlot(currentDay, slot);
  }else{
    for(let slot=s; slot<eEx; slot++) delSlot(currentDay, slot);
  }

  closeModal(modalSchedule);
  drawTimetableAll();
  updateHomeNowNext();
  renderTodoToday();
  toast("<b>일정 삭제됨</b>");
};

/* ===== Weekly export/import ===== */
function exportWeeklyData(){
  const data = {};
  for(const d of DAYS){
    const arr = [];
    for(let i=0;i<48;i++) arr.push(getSlot(d,i) || null);
    data[d] = arr;
  }
  return { v:43, type:"week", data };
}
function importWeeklyData(obj){
  if(!obj || obj.type!=="week" || !obj.data) throw new Error("코드 형식이 이상함");
  for(const d of DAYS){
    for(let i=0;i<48;i++) delSlot(d,i);
    const arr = Array.isArray(obj.data[d]) ? obj.data[d] : new Array(48).fill(null);
    for(let i=0;i<48;i++){
      if(arr[i]) setSlot(d,i,arr[i]);
    }
  }
}
function encodeCode(obj){
  const json = JSON.stringify(obj);
  return btoa(unescape(encodeURIComponent(json)));
}
function decodeCode(code){
  const json = decodeURIComponent(escape(atob(code.trim())));
  return JSON.parse(json);
}

async function exportWeeklyCodeToClipboard(){
  try{
    const code = encodeCode(exportWeeklyData());
    await navigator.clipboard.writeText(code);
    toast("<b>주간 코드 복사됨</b>");
  }catch{
    const code = encodeCode(exportWeeklyData());
    prompt("아래 코드를 복사해줘", code);
  }
}
function importWeeklyCodePrompt(){
  const code = prompt("주간 시간표 코드를 붙여넣어줘");
  if(!code) return;
  try{
    const obj = decodeCode(code);
    importWeeklyData(obj);
    drawDaysRow();
    drawTimetableAll();
    updateHomeNowNext();
    renderTodoToday();
    toast("<b>주간 코드 적용 완료</b>");
  }catch(e){
    alert("코드가 이상해. 다시 확인해줘.");
  }
}

/* Buttons */
$("btnCopyWeek").onclick = ()=> exportWeeklyCodeToClipboard();
$("btnImportWeek").onclick = ()=> importWeeklyCodePrompt();

/* ===== Presets ===== */
const modalPresets = $("modalPresets");
$("btnPresets").onclick = ()=> { renderPresets(); openModal(modalPresets); };
$("btnClosePresets").onclick = ()=> closeModal(modalPresets);
modalPresets.addEventListener("click",(e)=>{ if(e.target===modalPresets) closeModal(modalPresets); });

function loadPresets(){
  try{
    const arr = JSON.parse(localStorage.getItem(K.presets));
    if(Array.isArray(arr) && arr.length===5) return arr;
  }catch{}
  const arr = [];
  for(let i=1;i<=5;i++) arr.push({ id:i, name:"", code:"", has:false });
  localStorage.setItem(K.presets, JSON.stringify(arr));
  return arr;
}
function savePresets(arr){ localStorage.setItem(K.presets, JSON.stringify(arr)); }

function presetLabel(p){
  if(p.name && p.name.trim().length) return p.name.trim();
  return `프리셋 ${p.id}`;
}

function renderPresets(){
  const list = $("presetList");
  list.innerHTML = "";
  const presets = loadPresets();

  presets.forEach(p=>{
    const wrap = document.createElement("div");
    wrap.className = "settingRow";
    wrap.style.marginTop = "10px";

    const left = document.createElement("div");
    left.className = "settingLeft";

    const text = document.createElement("div");
    text.className = "settingText";
    const title = document.createElement("b");
    title.textContent = presetLabel(p);
    const sub = document.createElement("span");
    sub.className = "muted";
    sub.textContent = p.has ? "저장됨" : "비어있음";
    text.appendChild(title);
    text.appendChild(sub);
    left.appendChild(text);

    const btns = document.createElement("div");
    btns.className = "presetBtns";

    const row1 = document.createElement("div");
    row1.className = "presetRowBtns";
    const row2 = document.createElement("div");
    row2.className = "presetRowBtns";

    const btnSave = document.createElement("button");
    btnSave.className="btn2 green";
    btnSave.textContent="현재 저장";
    btnSave.onclick = ()=>{
      const msg = p.has
        ? `"${presetLabel(p)}"에 덮어쓸까?\n(기존 프리셋이 바뀜)`
        : `"${presetLabel(p)}"에 저장할까?`;
      if(!confirm(msg)) return;

      p.code = encodeCode(exportWeeklyData());
      p.has = true;
      savePresets(presets);
      renderPresets();
      toast(`<b>${presetLabel(p)}</b> 저장됨`);
    };

    const btnLoad = document.createElement("button");
    btnLoad.className="btn2";
    btnLoad.textContent="프리셋 적용";
    btnLoad.onclick = ()=>{
      if(!p.has || !p.code){ alert("비어있는 프리셋이야."); return; }
      if(!confirm(`"${presetLabel(p)}"을(를) 지금 시간표로 적용할까?\n(현재 주간 시간표는 덮어써짐)`)) return;
      try{
        const obj = decodeCode(p.code);
        importWeeklyData(obj);
        drawDaysRow();
        drawTimetableAll();
        updateHomeNowNext();
        renderTodoToday();
        toast(`<b>${presetLabel(p)}</b> 적용됨`);
      }catch{
        alert("프리셋 코드가 깨졌어. 다시 저장하거나 코드 입력해줘.");
      }
    };

    const btnRename = document.createElement("button");
    btnRename.className="btn2";
    btnRename.textContent="이름";
    btnRename.onclick = ()=>{
      const name = prompt("프리셋 이름을 적어줘 (예: 방학시간표)", presetLabel(p));
      if(name===null) return;
      p.name = name.trim();
      savePresets(presets);
      renderPresets();
    };

    const btnCopy = document.createElement("button");
    btnCopy.className="btn2";
    btnCopy.textContent="코드 복사";
    btnCopy.onclick = async ()=>{
      if(!p.has || !p.code){ alert("비어있는 프리셋이야."); return; }
      try{
        await navigator.clipboard.writeText(p.code);
        toast(`<b>${presetLabel(p)}</b> 코드 복사됨`);
      }catch{
        prompt("아래 코드를 복사해줘", p.code);
      }
    };

    const btnPaste = document.createElement("button");
    btnPaste.className="btn2";
    btnPaste.textContent="코드 입력";
    btnPaste.onclick = ()=>{
      const code = prompt(`"${presetLabel(p)}"에 넣을 코드를 붙여넣어줘`);
      if(!code) return;
      try{
        const obj = decodeCode(code);
        if(obj.type!=="week") { alert("주간 시간표 코드만 넣을 수 있어."); return; }
        p.code = code.trim();
        p.has = true;
        savePresets(presets);
        renderPresets();
        toast(`<b>${presetLabel(p)}</b> 코드 저장됨`);
      }catch{
        alert("코드가 이상해.");
      }
    };

    const btnClear = document.createElement("button");
    btnClear.className="btn2 red";
    btnClear.textContent="비우기";
    btnClear.onclick = ()=>{
      if(!confirm(`"${presetLabel(p)}"을(를) 비울까?`)) return;
      p.has = false;
      p.code = "";
      p.name = "";
      savePresets(presets);
      renderPresets();
      toast(`<b>프리셋 ${p.id}</b> 비워짐`);
    };

    row1.appendChild(btnSave);
    row1.appendChild(btnLoad);
    row1.appendChild(btnRename);

    row2.appendChild(btnCopy);
    row2.appendChild(btnPaste);
    row2.appendChild(btnClear);

    btns.appendChild(row1);
    btns.appendChild(row2);

    wrap.appendChild(left);
    wrap.appendChild(btns);
    list.appendChild(wrap);
  });
}

/* ===== Home now/next ===== */
function updateHomeNowNext(){
  const day = todayScheduleDay();
  const segs = segments(day);
  const cur = currentSlotIndex();

  let nowSeg = null;
  for(const seg of segs){
    if(cur>=seg.start && cur<seg.endEx){ nowSeg=seg; break; }
  }

  if(nowSeg){
    $("homeNowTitle").textContent = nowSeg.data.title || "일정";
    $("homeNowRange").textContent = `${slotRangeText(nowSeg.start, nowSeg.endEx)} (${day})`;
  }else{
    $("homeNowTitle").textContent = "없음";
    $("homeNowRange").textContent = `${slotToTime(cur)}~${slotToTime(cur+1)} (${day})`;
  }

  let nextSeg = null;
  if(nowSeg){
    for(const seg of segs){
      if(seg.start >= nowSeg.endEx){ nextSeg=seg; break; }
    }
  }else{
    for(const seg of segs){
      if(seg.start >= cur+1){ nextSeg=seg; break; }
    }
  }

  if(nextSeg){
    $("homeNextTitle").textContent = nextSeg.data.title || "일정";
    $("homeNextRange").textContent = `${slotRangeText(nextSeg.start, nextSeg.endEx)} (${day})`;
  }else{
    $("homeNextTitle").textContent = "없음";
    $("homeNextRange").textContent = "오늘 남은 일정 없음";
  }
}

/* ===== Todo (오늘 할 일) ===== */
function sigHash(str){
  let h = 0;
  for(let i=0;i<str.length;i++){
    h = ((h<<5)-h) + str.charCodeAt(i);
    h |= 0;
  }
  return String(h>>>0);
}
function todoDoneKey(dateStr, day, start, data){
  return K.todoDone + `${dateStr}_${day}_${start}_${sigHash(sig(data))}`;
}
function isTodoDone(dateStr, day, start, data){
  return localStorage.getItem(todoDoneKey(dateStr,day,start,data)) === "1";
}
function setTodoDone(dateStr, day, start, data, done){
  const key = todoDoneKey(dateStr,day,start,data);
  if(done) localStorage.setItem(key,"1");
  else localStorage.removeItem(key);
}

function ellipsize(s, max=38){
  const t = (s||"").trim();
  if(t.length<=max) return t;
  return t.slice(0,max-1)+"…";
}

/* ✅ Todo view-only modal */
const modalTodoView = $("modalTodoView");
$("btnCloseTodoView").onclick = ()=> closeModal(modalTodoView);
$("btnTodoViewOk").onclick = ()=> closeModal(modalTodoView);
modalTodoView.addEventListener("click",(e)=>{ if(e.target===modalTodoView) closeModal(modalTodoView); });

function openTodoViewModal(day, seg){
  $("tvTitle").textContent = seg.data?.title ? seg.data.title : "(제목 없음)";
  $("tvTime").textContent  = `${day}요일 · ${slotRangeText(seg.start, seg.endEx)}`;
  $("tvMemo").textContent  = seg.data?.memo ? seg.data.memo : "(세부내용 없음)";
  openModal(modalTodoView);
}

function renderTodoToday(){
  const dateStr = todayDateStr();
  const day = todayScheduleDay();
  const segs = segments(day).filter(seg => !!seg.data?.todoOn);

  $("todoSub").textContent = `${dateStr} · ${day}요일`;

  const list = $("todoList");
  list.innerHTML = "";

  $("todoEmpty").style.display = "none";
  $("todoDoneMsg").style.display = "none";

  if(!segs.length){
    $("todoEmpty").style.display = "block";
    return;
  }

  let doneCount = 0;

  for(const seg of segs){
    const done = isTodoDone(dateStr, day, seg.start, seg.data);
    if(done) doneCount++;

    const item = document.createElement("div");
    item.className = "todoItem";

    const chk = document.createElement("div");
    chk.className = "todoCheck" + (done ? " on":"");
    chk.textContent = done ? "✓" : "";
    chk.onclick = ()=>{
      const newDone = !isTodoDone(dateStr, day, seg.start, seg.data);
      setTodoDone(dateStr, day, seg.start, seg.data, newDone);
      renderTodoToday();
    };

    const txt = document.createElement("div");
    txt.className = "todoText";

    const title = document.createElement("div");
    title.className = "todoTitle";
    title.textContent = seg.data.title || "할 일";

    const memo = document.createElement("div");
    memo.className = "todoMemo";
    memo.textContent = seg.data.memo ? ellipsize(seg.data.memo, 46) : "(세부내용 없음)";

    const meta = document.createElement("div");
    meta.className = "todoMeta";
    meta.textContent = slotRangeText(seg.start, seg.endEx);

    txt.appendChild(title);
    txt.appendChild(memo);
    txt.appendChild(meta);

    item.appendChild(chk);
    item.appendChild(txt);

    // ✅ 일정 누르면 "보기만" 모달 (이동/수정 없음)
    item.onclick = (e)=>{
      if(e.target === chk) return;
      openTodoViewModal(day, seg);
    };

    list.appendChild(item);
  }

  // all done message
  if(doneCount === segs.length){
    $("todoDoneMsg").style.display = "block";
  }
}

/* ===== Navigation buttons ===== */
$("btnGoTimetable").onclick = ()=>{
  currentDay = todayScheduleDay();
  drawDaysRow();
  showScreen("timetable");
};
$("btnGoCalendar").onclick = ()=> showScreen("calendar");

/* ===== Calendar (date event: 1 per date) ===== */
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let selectedDateStr = "";

const DOW = ["일","월","화","수","목","금","토"];
function toDateStr(y,m0,d){ return `${y}-${pad(m0+1)}-${pad(d)}`; }
function daysInThisMonth(y,m0){ return new Date(y,m0+1,0).getDate(); }

function eventKey(dateStr){ return `${EVENT_PREFIX}${dateStr}`; }
function loadEvent(dateStr){
  const raw = localStorage.getItem(eventKey(dateStr));
  if(!raw) return null;
  try{ return JSON.parse(raw); }catch{ return null; }
}
function saveEvent(dateStr, ev){ localStorage.setItem(eventKey(dateStr), JSON.stringify(ev)); }
function deleteEvent(dateStr){ localStorage.removeItem(eventKey(dateStr)); }

$("calPrev").onclick = ()=>{
  calMonth--;
  if(calMonth<0){ calMonth=11; calYear--; }
  renderCalendar();
};
$("calNext").onclick = ()=>{
  calMonth++;
  if(calMonth>11){ calMonth=0; calYear++; }
  renderCalendar();
};

function renderCalendar(){
  const grid = $("calGrid");
  grid.innerHTML = "";

  $("calTitle").textContent = `${calYear}년 ${calMonth+1}월`;

  for(const w of DOW){
    const h = document.createElement("div");
    h.className="calDow";
    h.textContent = w;
    grid.appendChild(h);
  }

  const first = new Date(calYear, calMonth, 1);
  const startDow = first.getDay();
  const dim = daysInThisMonth(calYear, calMonth);
  const todayStr = todayDateStr();

  for(let i=0;i<startDow;i++){
    const c = document.createElement("div");
    c.className="calCell mutedCell";
    c.textContent="";
    grid.appendChild(c);
  }

  for(let d=1; d<=dim; d++){
    const dateStr = toDateStr(calYear, calMonth, d);
    const ev = loadEvent(dateStr);

    const cell = document.createElement("div");
    cell.className="calCell";
    if(dateStr===selectedDateStr) cell.classList.add("active");
    if(dateStr===todayStr) cell.classList.add("todayCell");

    // ✅ flash highlight
    if(flashCAL && flashCAL.dateStr===dateStr && Date.now()<flashCAL.until){
      cell.classList.add("flash");
    }

    const num = document.createElement("div");
    num.className="calDayNum";
    num.textContent = String(d);
    cell.appendChild(num);

    const title = document.createElement("div");
    title.className="calEventTitle";
    title.textContent = ev?.title ? ev.title : "";
    cell.appendChild(title);

    if(ev?.colorIndex!=null){
      cell.style.background = colorByIndex(ev.colorIndex);
      cell.style.borderColor = "rgba(255,255,255,.20)";
    }

    cell.onclick = ()=>{
      selectedDateStr = dateStr;
      $("calSelectedText").textContent = `${selectedDateStr}`;
      renderCalendar();
      renderSelectedEventCard();
    };

    grid.appendChild(cell);
  }

  // default select: today if none
  if(!selectedDateStr){
    const now = new Date();
    selectedDateStr = toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
    $("calSelectedText").textContent = `${selectedDateStr}`;
  }
}

function renderSelectedEventCard(){
  if(!selectedDateStr){
    $("eventTitle").textContent = "날짜를 눌러줘";
    $("eventDesc").textContent = "-";
    $("eventDot").style.background = "rgba(255,255,255,.18)";
    $("btnEventAddOrEdit").textContent = "이벤트 추가";
    $("btnEventDelete").style.display = "none";
    return;
  }
  const ev = loadEvent(selectedDateStr);
  if(!ev){
    $("eventTitle").textContent = "이벤트 없음.";
    $("eventDesc").textContent = "-";
    $("eventDot").style.background = "rgba(255,255,255,.18)";
    $("btnEventAddOrEdit").textContent = "이벤트 추가";
    $("btnEventDelete").style.display = "none";
  }else{
    $("eventTitle").textContent = ev.title || "이벤트";
    $("eventDesc").textContent = ev.desc ? ev.desc : "(설명 없음)";
    $("eventDot").style.background = colorByIndex(ev.colorIndex ?? 0);
    $("btnEventAddOrEdit").textContent = "이벤트 수정";
    $("btnEventDelete").style.display = "inline-block";
  }
}

/* Event modal */
const modalEvent = $("modalEvent");
const eventPalette = $("eventPalette");
let selectedEventColor = 4; // default 보라

function buildEventPalette(){
  eventPalette.innerHTML = "";
  COLOR_PALETTE.forEach((c, idx)=>{
    const b = document.createElement("button");
    b.type="button";
    b.className="colorBtn";
    b.style.background = c.val;
    b.title = c.name;
    b.onclick = ()=>{
      selectedEventColor = idx;
      refreshEventPalette();
    };
    eventPalette.appendChild(b);
  });
}
function refreshEventPalette(){
  [...eventPalette.children].forEach((el, idx)=>{
    el.classList.toggle("active", idx===selectedEventColor);
  });
}
buildEventPalette();

function openEventModal(){
  if(!selectedDateStr){ alert("날짜를 먼저 눌러줘"); return; }

  const ev = loadEvent(selectedDateStr);
  $("eventModalDate").textContent = selectedDateStr;

  if(!ev){
    $("eventModalTitle").textContent = "이벤트 추가";
    $("eventInputTitle").value = "";
    $("eventInputDesc").value = "";
    selectedEventColor = 4;
  }else{
    $("eventModalTitle").textContent = "이벤트 수정";
    $("eventInputTitle").value = ev.title || "";
    $("eventInputDesc").value = ev.desc || "";
    selectedEventColor = ev.colorIndex ?? 4;
  }

  refreshEventPalette();
  openModal(modalEvent);
  setTimeout(()=> $("eventInputTitle").focus(), 0);
}

$("btnEventAddOrEdit").onclick = ()=> openEventModal();
$("btnCloseEvent").onclick = ()=> closeModal(modalEvent);
$("btnEventCancel").onclick = ()=> closeModal(modalEvent);
modalEvent.addEventListener("click",(e)=>{ if(e.target===modalEvent) closeModal(modalEvent); });

$("btnEventSave").onclick = ()=>{
  if(!selectedDateStr) return;
  const title = $("eventInputTitle").value.trim();
  if(!title){ alert("제목은 꼭 넣어줘"); return; }

  const desc = $("eventInputDesc").value.trim();

  saveEvent(selectedDateStr, { title, desc, colorIndex: selectedEventColor });

  closeModal(modalEvent);
  renderCalendar();
  renderSelectedEventCard();
  toast("<b>이벤트 저장됨</b>");
};

$("btnEventDelete").onclick = ()=>{
  if(!selectedDateStr) return;
  if(!confirm("이 이벤트를 삭제할까?")) return;
  deleteEvent(selectedDateStr);
  renderCalendar();
  renderSelectedEventCard();
  toast("<b>이벤트 삭제됨</b>");
};

/* ===== Integrated Search ===== */
const modalSearch = $("modalSearch");
$("btnSearch").onclick = ()=>{
  $("searchInput").value = "";
  $("searchResults").innerHTML = "";
  $("searchEmpty").style.display="none";
  $("searchCount").textContent = "-";
  openModal(modalSearch);
  setTimeout(()=> $("searchInput").focus(), 0);
};
$("btnCloseSearch").onclick = ()=> closeModal(modalSearch);
modalSearch.addEventListener("click",(e)=>{ if(e.target===modalSearch) closeModal(modalSearch); });

function normalize(s){ return (s||"").toLowerCase(); }

function allCalendarEvents(){
  const out = [];
  for(let i=0;i<localStorage.length;i++){
    const k = localStorage.key(i);
    if(!k || !k.startsWith(EVENT_PREFIX)) continue;
    const dateStr = k.slice(EVENT_PREFIX.length);
    const ev = loadEvent(dateStr);
    if(ev && (ev.title || ev.desc)){
      out.push({ dateStr, ...ev });
    }
  }
  return out;
}

function searchAll(q){
  const query = normalize(q.trim());
  if(!query) return [];

  const res = [];

  // timetable: search across all days segments
  for(const d of DAYS){
    const segs = segments(d);
    for(const seg of segs){
      const title = seg.data?.title || "";
      const memo  = seg.data?.memo  || "";
      if(normalize(title).includes(query) || normalize(memo).includes(query)){
        res.push({
          kind:"tt",
          day:d,
          start:seg.start,
          endEx:seg.endEx,
          title,
          memo
        });
      }
    }
  }

  // calendar events
  for(const ev of allCalendarEvents()){
    const title = ev.title || "";
    const desc  = ev.desc || "";
    if(normalize(title).includes(query) || normalize(desc).includes(query)){
      res.push({
        kind:"cal",
        dateStr: ev.dateStr,
        title,
        desc,
        colorIndex: ev.colorIndex ?? 0
      });
    }
  }

  return res;
}

function renderSearchResults(items){
  const box = $("searchResults");
  box.innerHTML = "";
  $("searchEmpty").style.display = items.length ? "none":"block";
  $("searchCount").textContent = items.length ? `${items.length}개` : "0개";

  for(const it of items){
    const card = document.createElement("div");
    card.className = "sItem";

    const top = document.createElement("div");
    top.className = "sTop";

    const left = document.createElement("div");
    left.style.minWidth="0";

    const tag = document.createElement("div");
    tag.className = "sTag";
    tag.textContent = it.kind==="tt" ? "시간표" : "캘린더";

    const title = document.createElement("div");
    title.className = "sTitle";
    title.textContent = it.title || "(제목 없음)";

    const sub = document.createElement("div");
    sub.className = "sSub";

    if(it.kind==="tt"){
      sub.textContent = `${it.day}요일 · ${slotRangeText(it.start,it.endEx)} · ${it.memo ? ellipsize(it.memo, 54) : ""}`;
    }else{
      sub.textContent = `${it.dateStr} · ${it.desc ? ellipsize(it.desc, 54) : ""}`;
    }

    left.appendChild(title);
    left.appendChild(sub);

    top.appendChild(left);
    top.appendChild(tag);

    card.appendChild(top);

    // click -> jump + flash (no edit modal)
    card.onclick = ()=>{
      closeModal(modalSearch);

      if(it.kind==="tt"){
        currentDay = it.day;
        drawDaysRow();
        showScreen("timetable");
        setFlashTimetable(it.day, it.start, it.endEx);
      }else{
        const [y,mm,dd] = it.dateStr.split("-").map(n=>parseInt(n,10));
        calYear = y;
        calMonth = mm-1;
        selectedDateStr = it.dateStr;
        showScreen("calendar");
        setFlashCalendar(it.dateStr);
        renderSelectedEventCard();
      }
    };

    box.appendChild(card);
  }
}

let searchTimer = null;
$("searchInput").addEventListener("input", ()=>{
  clearTimeout(searchTimer);
  searchTimer = setTimeout(()=>{
    const q = $("searchInput").value;
    const items = searchAll(q);
    renderSearchResults(items);
  }, 120);
});

/* ===== Boot ===== */
function boot(){
  document.body.classList.toggle("light", localStorage.getItem(K.themeLight)==="1");
  $("pMonthBlock").style.display = localStorage.getItem(K.showMonth)==="1" ? "block":"none";
  $("pYearBlock").style.display  = localStorage.getItem(K.showYear)==="1"  ? "block":"none";

  currentDay = "월";
  drawDaysRow();

  // calendar select today
  const now = new Date();
  calYear = now.getFullYear();
  calMonth = now.getMonth();
  selectedDateStr = toDateStr(calYear, calMonth, now.getDate());
  $("calSelectedText").textContent = selectedDateStr;

  renderCalendar();
  renderSelectedEventCard();
  drawTimetableAll();
  updateHomeNowNext();
  updateProgressBars();
  renderTodoToday();
  renderFutureSummary();
  checkFutureDue(false);

  todoOnlyView = localStorage.getItem(K.todoOnly)==="1";
  syncTodoOnlyBtn();
}
boot();

/* update home now/next periodically + keep todo fresh */
setInterval(()=> {
  updateHomeNowNext();
  renderTodoToday();
}, 30000);
