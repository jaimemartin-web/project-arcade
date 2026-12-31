const cabinet = document.querySelector(".cabinet");
const spanish = document.documentElement.lang === "es";
const text = (en,es) => spanish ? es : en;
const chamber = cabinet.querySelector(".chamber");
const wire = cabinet.querySelector(".wire");
const gripper = cabinet.querySelector(".gripper");
const jaw = cabinet.querySelector(".jaw.left");
const prizes = [...cabinet.querySelectorAll(".prize")];
const instructions = cabinet.querySelector(".arcade-readout");
const readout = cabinet.querySelector(".readout strong");
const hint = cabinet.querySelector("#aim-instructions");
const status = cabinet.querySelector("#machine-status");
const contactDialog = document.querySelector(".contact-dialog");
const gothamDialog = document.querySelector("#gotham");
const volleyballDialog = document.querySelector("#volleyball");
const panels = [contactDialog,gothamDialog,volleyballDialog];
const entry = document.querySelector(".entry");
const enter = entry.querySelector(".entry-button");
const entryStatus = entry.querySelector(".entry-status");
const handoff = document.querySelector(".case-handoff");
const handoffCover = handoff.querySelector(".handoff-cover");
const handoffTitle = handoff.querySelector(".handoff-title");
const workMenu = cabinet.querySelector(".work-menu");
const workSummary = workMenu.querySelector("summary");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const touch = matchMedia("(pointer: coarse)");
const previewDepth = new URLSearchParams(location.search).has("depth-preview") &&
  matchMedia("(min-width: 900px) and (pointer: fine)").matches;
const resuming = document.documentElement.hasAttribute("data-arcade-resume");
const room = { left: .08, right: .92, back: .35, front: .88 };
let position = { x: .50, y: .54 };
let touchAim = false;
let target = null;
let cycle;
let pointer = null;
let frame = 0;
let simulation;
let arriving = false;
let preparedScene;
let captureMotion;
let prizePanel;
const covers = new Map();
cabinet.inert = true;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function renderAim(announce = false, clawDrag) {
  const bounds = chamber.getBoundingClientRect();
  const x = bounds.left + bounds.width * position.x;
  const y = bounds.top + bounds.height * position.y;
  const previous = target;
  let closest = Infinity;
  target = null;
  const padding = touchAim ? 13 : 5;
  for (const prize of prizes) {
    const card = (simulation ? prize : prize.querySelector(".cube-front")).getBoundingClientRect();
    if (x<card.left-padding || x>card.right+padding || y<card.top-padding || y>card.bottom+padding) continue;
    const distance = Math.hypot((x-card.left)/card.width-.5,(y-card.top)/card.height-.5);
    if (distance>=closest || distance>.5+padding/Math.min(card.width,card.height)) continue;
    closest = distance;
    target = prize;
  }

  cabinet.style.setProperty("--claw-x", (clawDrag?.x ?? position.x) * 100 + "%");
  cabinet.style.setProperty("--aim-y", position.y * 100 + "%");
  cabinet.style.setProperty("--depth-offset", (position.y - room.back) * bounds.height * .16 + "px");
  cabinet.toggleAttribute("data-target", Boolean(target));
  prizes.forEach(prize => prize.toggleAttribute("data-selected", prize === target));
  simulation?.aim(position,target?.id,touchAim,clawDrag);
  if (!simulation) {
    if (clawDrag) {
      const height = clawDrag.y*bounds.height-gripper.offsetHeight*.46+12;
      cabinet.style.setProperty("--drag-wire",clamp(height,24,bounds.height*.67)+"px");
    } else {
      cabinet.style.removeProperty("--drag-wire");
    }
  }
  const aimedTitle = target ? (clawDrag ? text("Release to grab ","Suelta para agarrar: ") : "")+target.dataset.title
    : text("Find a prize","Busca un premio");
  readout.textContent = arriving ? text("Prizes incoming…","Cayendo los premios…") : aimedTitle;
  if (announce && previous !== target) {
    status.textContent = target ? text("Aiming at ","Apuntando a ")+target.dataset.title
      : text("No prize in reach","No hay un premio al alcance");
  }
}

function setAim(x, y, announce = false, fromTouch = false, clawDrag) {
  if (cycle) return;
  touchAim = fromTouch;
  position = { x: clamp(x,fromTouch ? .025 : room.left,fromTouch ? .975 : room.right),
    y: clamp(y,fromTouch ? 0 : room.back,fromTouch ? 1 : room.front) };
  renderAim(announce,clawDrag);
}

function aimAt(prize) {
  const card = (simulation ? prize : prize.querySelector(".cube-front")).getBoundingClientRect();
  const bounds = chamber.getBoundingClientRect();
  setAim((card.left + card.width / 2 - bounds.left) / bounds.width,
    (card.top + card.height / 2 - bounds.top) / bounds.height, true);
}

function aimPointer(event) {
  if (cycle) return;
  const bounds = chamber.getBoundingClientRect();
  const x = (event.clientX-bounds.left)/bounds.width;
  const y = (event.clientY-bounds.top)/bounds.height;
  const handle = pointer?.dragged ? pointer.handle : null;
  const drag = handle ? {x:x+handle.dx,y:y+handle.dy,depth:handle.depth} : undefined;
  setAim(x,y,false,event.pointerType==="touch",drag);
}

function touchHandle(event) {
  if (arriving || motion.matches) return null;
  const chamberRect = chamber.getBoundingClientRect();
  const x = event.clientX-chamberRect.left;
  const y = event.clientY-chamberRect.top;
  let handle = simulation?.clawHandle();
  if (!simulation) {
    const rect = gripper.getBoundingClientRect();
    const left = rect.left-chamberRect.left, top = rect.top-chamberRect.top;
    handle = {left,top,width:rect.width,height:rect.height,
      x:left+rect.width*.5,y:top+rect.height*.46};
  }
  const padding = 19;
  if (!handle || x<handle.left-padding || x>handle.left+handle.width+padding ||
      y<handle.top-padding || y>handle.top+handle.height+padding) return null;
  return {dx:(handle.x-x)/chamberRect.width,dy:(handle.y-y)/chamberRect.height,depth:handle.depth};
}

function move(axis, step) {
  if (axis === "x") setAim(position.x + step * .04, position.y, true);
  else setAim(position.x, position.y + step * .045, true);
}

function reset(keepHandoff = false) {
  cycle = undefined;
  if (pointer && chamber.hasPointerCapture(pointer.id)) chamber.releasePointerCapture(pointer.id);
  pointer = null;
  cancelAnimationFrame(frame);
  frame = 0;
  simulation?.cancel();
  captureMotion?.cancel();
  captureMotion = undefined;
  if (!keepHandoff) {
    handoff.hidden = true;
    handoffCover.replaceChildren();
  }
  delete cabinet.dataset.phase;
  cabinet.style.removeProperty("--wire-length");
  cabinet.style.removeProperty("--drag-wire");
  prizes.forEach(prize => {
    prize.removeAttribute("data-lifted");
    prize.style.removeProperty("--lift");
  });
  status.textContent = "";
}

function openPanel(panel, trigger, fromGrab = false) {
  if (!panel.showModal) {
    location.hash = panel.id;
    return;
  }
  if (panel.open) return;
  reset();
  renderAim();
  if (fromGrab) history.pushState({...history.state,arcadePanel:panel.id},"","#"+panel.id);
  if (history.state?.arcadePanel===panel.id) prizePanel = panel;
  panel.showModal();
  panel.addEventListener("close", () => {
    if (prizePanel===panel) {
      prizePanel = undefined;
      if (history.state?.arcadePanel===panel.id) history.back();
    } else if (location.hash === "#" + panel.id) {
      history.replaceState(history.state,"","#machine");
    }
    trigger.focus({preventScroll:true});
  }, {once:true});
}

function prepareCover(prize) {
  if (!prize?.dataset.cover || covers.has(prize.id)) return;
  const cover = new Image();
  cover.alt = "";
  cover.src = prize.dataset.cover;
  covers.set(prize.id,cover);
}

async function openPrize(prize) {
  const panel = panels.find(item => prize.hash==="#"+item.id);
  if (panel) {
    openPanel(panel,prize,true);
    return;
  }
  if (!motion.matches && cycle && prize.dataset.cover) {
    const token = cycle;
    const bounds = simulation?.bounds(prize.id) ?? prize.getBoundingClientRect();
    const cover = covers.get(prize.id);
    handoffTitle.textContent = prize.dataset.title;
    if (cover?.complete && cover.naturalWidth) handoffCover.replaceChildren(cover);
    handoff.hidden = false;
    const destination = handoffCover.getBoundingClientRect();
    const dx = bounds.left+bounds.width/2-destination.left-destination.width/2;
    const dy = bounds.top+bounds.height/2-destination.top-destination.height/2;
    const scale = clamp(bounds.width/destination.width,.12,.55);
    captureMotion = handoffCover.animate?.([
      {transform:`translate(${dx}px,${dy}px) scale(${scale})`,opacity:.25},
      {transform:"none",opacity:1}
    ],{duration:300,easing:"cubic-bezier(.22,1,.36,1)",fill:"both"});
    try { await (captureMotion?.finished ?? wait(300,token)); } catch { return; }
    if (cycle!==token) return;
  }
  location.assign(prize.href);
}

document.querySelectorAll(".contact-shortcut").forEach(link => {
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openPanel(contactDialog,link);
  });
});
panels.forEach(panel => {
  panel.querySelector(".profile-close").addEventListener("click", event => {
    if (!panel.open) return;
    event.preventDefault();
    panel.close();
  });
});
function wait(milliseconds, token) {
  return new Promise(resolve => setTimeout(() => resolve(cycle === token), milliseconds));
}

async function grab(prize = target) {
  if (cycle) return;
  if (arriving) {
    status.textContent = text("Wait for the prizes to land.","Espera a que caigan los premios.");
    return;
  }
  if (motion.matches && prize) {
    openPrize(prize);
    return;
  }
  prepareCover(prize);

  if (simulation && !motion.matches) {
    const token = Symbol();
    cycle = token;
    readout.textContent = prize ? text("Grabbing ","Agarrando: ")+prize.dataset.title
      : text("Claw descending","Bajando la garra");
    const caught = await simulation.pick(prize?.id, phase => { cabinet.dataset.phase = phase; });
    if (cycle !== token) return;
    if (caught && prize) {
      openPrize(prize);
      return;
    }
    reset();
    readout.textContent = text("Missed! Try again","Inténtalo otra vez");
    status.textContent = text("The claw came back empty. Aim at a prize and try again.","La garra volvió vacía. Apunta a un premio y vuelve a intentarlo.");
    return;
  }

  if (!motion.matches) {
    const token = Symbol();
    cycle = token;
    const baseLength = wire.offsetHeight;
    if (!(await wait(150, token))) return;
    const bounds = chamber.getBoundingClientRect();
    const grip = prize
      ? prize.querySelector(".cube-front").getBoundingClientRect().top + prize.offsetHeight * .18
      : bounds.top + bounds.height * position.y;
    const drop = Math.max(8, grip - jaw.getBoundingClientRect().bottom);
    cabinet.dataset.phase = "lower";
    cabinet.style.setProperty("--wire-length", baseLength + drop + "px");
    readout.textContent = prize ? text("Grabbing ","Agarrando: ")+prize.dataset.title
      : text("Claw descending","Bajando la garra");

    if (!(await wait(350, token))) return;
    cabinet.dataset.phase = "closed";

    if (!(await wait(175, token))) return;
    cabinet.dataset.phase = "lift";
    cabinet.style.setProperty("--wire-length", Math.max(16, baseLength - 24) + "px");
    if (prize) {
      prize.setAttribute("data-lifted", "");
      prize.style.setProperty("--lift", -drop - 24 + "px");
    }
    if (!(await wait(470, token))) return;
  }

  if (prize) {
    openPrize(prize);
    return;
  }
  reset();
  readout.textContent = text("Missed! Try again","Inténtalo otra vez");
  status.textContent = text("The claw came back empty. Aim at a prize and try again.","La garra volvió vacía. Apunta a un premio y vuelve a intentarlo.");
}

chamber.addEventListener("pointermove", event => {
  if (event.pointerType === "mouse") {
    cabinet.removeAttribute("data-touch-aim");
  } else {
    if (pointer?.id !== event.pointerId) return;
    if (!pointer.dragged && Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)<(pointer.handle ? 3 : 12)) return;
    pointer.dragged = true;
  }
  if (frame) cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    frame = 0;
    aimPointer(event);
  });
});
chamber.addEventListener("pointerdown", event => {
  cabinet.toggleAttribute("data-touch-aim",event.pointerType==="touch");
  if (event.button !== 0 || !event.isPrimary || cycle) return;
  if (event.pointerType === "mouse") {
    aimPointer(event);
    chamber.focus({preventScroll:true});
  } else {
    pointer = {id:event.pointerId,x:event.clientX,y:event.clientY,handle:touchHandle(event)};
    chamber.setPointerCapture(event.pointerId);
  }
});
chamber.addEventListener("pointerup", event => {
  if (event.pointerId !== pointer?.id) return;
  const distance = Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y);
  const releasedClaw = pointer.handle && (pointer.dragged || distance>=3);
  const tapped = !pointer.dragged && distance<12;
  pointer = null;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  aimPointer(event);
  if ((tapped || releasedClaw) && target) grab();
});
for (const end of ["pointercancel", "lostpointercapture"]) {
  chamber.addEventListener(end, event => {
    if (event.pointerId !== pointer?.id) return;
    pointer = null;
    cancelAnimationFrame(frame);
    frame = 0;
    renderAim();
  });
}

prizes.forEach(prize => {
  prize.addEventListener("focus", () => {
    if (prize.matches(":focus-visible")) aimAt(prize);
  });
  prize.addEventListener("click", event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (event.detail === 0) {
      aimAt(prize);
      grab(prize);
    }
  });
});

chamber.addEventListener("click", event => {
  if (event.detail === 0 || event.pointerType !== "mouse" || event.button
      || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || cycle) return;
  aimPointer(event);
  grab();
});

const keys = { ArrowLeft:["x", -1], ArrowRight:["x", 1], ArrowUp:["y", -1], ArrowDown:["y", 1] };
cabinet.addEventListener("keydown", event => {
  if (event.target.closest(".topbar")) return;
  const direction = keys[event.key];
  if (direction) {
    event.preventDefault();
    move(...direction);
  }
  if ((event.code === "Space" || event.key === "Enter") && event.target === chamber) {
    event.preventDefault();
    if (!event.repeat) grab();
  }
});
document.addEventListener("keydown", event => {
  if (panels.some(panel => panel.open) || !entry.hidden) return;
  if (event.target === document.body && cabinet.getBoundingClientRect().top >= -2) {
    const direction = keys[event.key];
    if (direction || event.code === "Space") {
      event.preventDefault();
      if (direction) move(...direction);
      else if (!event.repeat) grab();
      return;
    }
  }
  if (event.key !== "Escape" || !cycle) return;
  reset();
  renderAim();
  status.textContent = text("Grab cancelled","Agarre cancelado");
  chamber.focus({preventScroll:true});
});

function setHint() {
  hint.textContent = touch.matches ? text("Drag the claw · Release over a prize","Arrastra la garra y suéltala sobre un premio")
    : text("Click a prize to open its project · Space to grab","Haz clic en un premio o pulsa Espacio para agarrarlo");
}
touch.addEventListener("change", setHint);
setHint();

function refresh() {
  if (cycle) reset();
  renderAim();
}
window.addEventListener("resize", refresh);
function restoreAim() {
  const remembered = new URL(location.href).searchParams.get("aim") || location.hash.slice(1);
  const prize = prizes.find(entry => entry.id === remembered);
  if (prize) aimAt(prize);
  else renderAim();
}
function openLinkedPanel() {
  if (location.hash==="#about") {
    location.replace("about.html");
    return;
  }
  const panel = panels.find(item => location.hash === "#" + item.id);
  if (!panel?.showModal) return;
  const trigger = cabinet.querySelector('a[href="#' + panel.id + '"]');
  openPanel(panel,trigger);
}
window.addEventListener("pageshow", () => {
  reset();
  restoreAim();
  if (entry.hidden) openLinkedPanel();
});
window.addEventListener("pagehide",() => reset(true));
for (const eventName of ["pageswap","pagereveal"]) {
  window.addEventListener(eventName,event => {event.viewTransition?.ready.catch(()=>{});});
}
window.addEventListener("popstate",() => {
  const previous = prizePanel;
  if (previous && history.state?.arcadePanel!==previous.id) {
    prizePanel = undefined;
    for (const panel of [...panels].reverse()) if (panel.open) panel.close();
  }
  reset();
  restoreAim();
  if (entry.hidden) openLinkedPanel();
});

const ballTones = ["#655875","#83738e","#52445e","#342c40","#a291ac","#63536f","#715d72","#876d79","#8c769c","#4c4057"];
let ballSeed = 139;
function variation() {
  ballSeed = (ballSeed * 16807) % 2147483647;
  return ballSeed / 2147483647;
}
function layBalls(layer, rows) {
  const batch = document.createDocumentFragment();
  rows.forEach(({count, bottom, diameter}, rowIndex) => {
    for (let index = 0; index < count; index++) {
      const ball = document.createElement("i");
      const offset = (index + variation() * .85) / (count - 1);
      ball.className = "ball";
      ball.dataset.row = rowIndex;
      ball.style.setProperty("--ball-x", (offset * 104 - 2) + "%");
      ball.style.setProperty("--ball-y", (bottom + variation() * 4.5) + "%");
      const size = diameter * (.7 + variation() * .52);
      ball.style.setProperty("--ball-size", size + "cqw");
      ball.style.setProperty("--ball-tone", ballTones[Math.floor(variation() * ballTones.length)]);
      batch.append(ball);
    }
  });
  layer.append(batch);
}
layBalls(chamber.querySelector(".ball-bed"), [
  {count:23, bottom:23, diameter:4.5},
  {count:22, bottom:17, diameter:5.1},
  {count:19, bottom:11, diameter:6.2},
]);
layBalls(chamber.querySelector(".foreground-balls"), [
  {count:17, bottom:4, diameter:7.8},
  {count:14, bottom:-2, diameter:9},
]);
instructions.hidden = false;
cabinet.setAttribute("data-ready", "");
chamber.tabIndex = 0;
chamber.setAttribute("role", "group");
chamber.setAttribute("aria-label",text("Claw aiming area","Área de control de la garra"));
renderAim();
workMenu.addEventListener("keydown",event=>{
  if (event.key!=="Escape" || !workMenu.open) return;
  workMenu.open=false;
  workSummary.focus();
});
document.addEventListener("pointerdown",event=>{
  if (workMenu.open && !workMenu.contains(event.target)) workMenu.open=false;
});
window.addEventListener("pageshow",()=>{workMenu.open=false;});

let loadTimeout;
function ready(scene) {
  if (!enter.disabled) {
    scene?.dispose();
    return;
  }
  clearTimeout(loadTimeout);
  preparedScene = scene;
  enter.disabled = false;
  entryStatus.textContent = "";
  if (location.hash || resuming) enter.click();
}

enter.addEventListener("click",() => {
  if (entry.hidden) return;
  simulation = preparedScene;
  const replay = !resuming;
  history.replaceState({...history.state,arcadeEntered:true},"");
  try { sessionStorage.setItem("project-arcade:entered","yes"); } catch {}
  if (simulation) {
    arriving = replay;
    cabinet.setAttribute("data-rendered","");
    cabinet.toggleAttribute("data-arriving",replay);
    renderAim();
    simulation.start();
    if (previewDepth) {
      import("./depth-preview.js").then(({mountDepthPreview}) => {
        if (simulation) mountDepthPreview(cabinet,prizes,simulation,depths => {
          if (cycle || !simulation?.setPrizeDepths(depths)) return false;
          renderAim();
          return true;
        });
      }).catch(() => {});
    }
    if (!replay) restoreAim();
  }
  cabinet.inert = false;
  entry.hidden = true;
  document.documentElement.classList.remove("has-entry");
  chamber.focus({preventScroll:true});
  openLinkedPanel();
});

if (motion.matches) {
  ready();
} else {
  loadTimeout = setTimeout(() => ready(),20000);
  import("./cabinet-3d.mjs?v=depth-preview").then(({createCabinet}) => createCabinet(chamber, prizes, {
    replay:!resuming,
    lost() {
      preparedScene = undefined;
      ready();
      simulation = undefined;
      arriving = false;
      cabinet.removeAttribute("data-rendered");
      cabinet.removeAttribute("data-arriving");
      reset();
      renderAim();
    },
    settled() {
      arriving = false;
      cabinet.removeAttribute("data-arriving");
      restoreAim();
    },
  })).then(ready).catch(() => ready());
}

