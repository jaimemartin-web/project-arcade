const cabinet = document.querySelector(".cabinet");
const chamber = cabinet.querySelector(".chamber");
const wire = cabinet.querySelector(".wire");
const jaw = cabinet.querySelector(".jaw.left");
const prizes = [...cabinet.querySelectorAll(".prize")];
const instructions = cabinet.querySelector(".arcade-readout");
const readout = cabinet.querySelector(".readout strong");
const hint = cabinet.querySelector("#aim-instructions");
const status = cabinet.querySelector("#machine-status");
const profileDialog = document.querySelector(".profile-dialog");
const contactDialog = document.querySelector(".contact-dialog");
const gothamDialog = document.querySelector("#gotham");
const volleyballDialog = document.querySelector("#volleyball");
const panels = [profileDialog,contactDialog,gothamDialog,volleyballDialog];
const entry = document.querySelector(".entry");
const enter = entry.querySelector(".entry-button");
const entryStatus = entry.querySelector(".entry-status");
const profileShortcut = cabinet.querySelector(".profile-shortcut");
const profilePrize = chamber.querySelector(".prize.profile");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const touch = matchMedia("(pointer: coarse)");
const room = { left: .08, right: .92, back: .35, front: .88 };
let position = { x: .50, y: .54 };
let target = null;
let cycle;
let pointer = null;
let frame = 0;
let simulation;
let arriving = false;
let preparedScene;
cabinet.inert = true;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function renderAim(announce = false) {
  const bounds = chamber.getBoundingClientRect();
  const x = bounds.left + bounds.width * position.x;
  const y = bounds.top + bounds.height * position.y;
  const previous = target;
  let closest = Infinity;
  target = null;
  for (const prize of prizes) {
    const card = (simulation ? prize : prize.querySelector(".cube-front")).getBoundingClientRect();
    if (x < card.left-4 || x > card.right+4 || y < card.top-5 || y > card.bottom+5) continue;
    const distance = Math.hypot((x-card.left)/card.width-.5,(y-card.top)/card.height-.5);
    if (distance >= closest) continue;
    closest = distance;
    target = prize;
  }

  cabinet.style.setProperty("--claw-x", position.x * 100 + "%");
  cabinet.style.setProperty("--aim-y", position.y * 100 + "%");
  cabinet.style.setProperty("--depth-offset", (position.y - room.back) * bounds.height * .16 + "px");
  cabinet.toggleAttribute("data-target", Boolean(target));
  prizes.forEach(prize => prize.toggleAttribute("data-selected", prize === target));
  simulation?.aim(position, target?.id);
  readout.textContent = arriving ? "Prizes incoming…" : target?.dataset.title ?? "Find a cube";
  if (announce && previous !== target) {
    status.textContent = target ? "Aiming at " + target.dataset.title : "No cube in reach";
  }
}

function setAim(x, y, announce = false) {
  if (cycle) return;
  position = { x: clamp(x, room.left, room.right), y: clamp(y, room.back, room.front) };
  renderAim(announce);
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
  setAim((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height);
}

function move(axis, step) {
  if (axis === "x") setAim(position.x + step * .04, position.y, true);
  else setAim(position.x, position.y + step * .045, true);
}

function reset() {
  simulation?.cancel();
  cycle = undefined;
  delete cabinet.dataset.phase;
  cabinet.style.removeProperty("--wire-length");
  prizes.forEach(prize => {
    prize.removeAttribute("data-lifted");
    prize.style.removeProperty("--lift");
  });
  status.textContent = "";
}

function openPanel(panel, trigger) {
  if (!panel.showModal) {
    location.hash = panel.id;
    return;
  }
  if (panel.open) return;
  reset();
  renderAim();
  panel.showModal();
  panel.addEventListener("close", () => {
    if (location.hash === "#" + panel.id) history.replaceState(null, "", "#machine");
    trigger.focus({preventScroll:true});
  }, {once:true});
}

function openPrize(prize) {
  if (prize === profilePrize) {
    openPanel(profileDialog, prize);
    return;
  }
  if (prize.id === "gotham-prize") {
    openPanel(gothamDialog,prize);
    return;
  }
  if (prize.id === "volleyball-prize") {
    openPanel(volleyballDialog,prize);
    return;
  }
  location.assign(prize.href);
}

document.querySelectorAll(".profile-shortcut, .contact-shortcut").forEach(link => {
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openPanel(link.hash === "#contact" ? contactDialog : profileDialog, link);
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
    status.textContent = "Wait for the prizes to land.";
    return;
  }
  if (motion.matches && prize) {
    openPrize(prize);
    return;
  }

  if (simulation && !motion.matches) {
    const token = Symbol();
    cycle = token;
    readout.textContent = prize ? "Grabbing " + prize.dataset.title : "Claw descending";
    const caught = await simulation.pick(prize?.id, phase => { cabinet.dataset.phase = phase; });
    if (cycle !== token) return;
    if (caught && prize) {
      openPrize(prize);
      return;
    }
    reset();
    readout.textContent = "Missed! Try again";
    status.textContent = "The claw came back empty. Move over a cube and grab again.";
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
    readout.textContent = prize ? "Grabbing " + prize.dataset.title : "Claw descending";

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
  readout.textContent = "Missed! Try again";
  status.textContent = "The claw came back empty. Move over a cube and grab again.";
}

chamber.addEventListener("pointermove", event => {
  if (event.pointerType !== "mouse" && pointer?.id !== event.pointerId) return;
  if (pointer?.id === event.pointerId && Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y) >= 12) {
    pointer.dragged = true;
  }
  if (frame) cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    frame = 0;
    aimPointer(event);
  });
});
chamber.addEventListener("pointerdown", event => {
  if (event.button !== 0 || !event.isPrimary || cycle) return;
  aimPointer(event);
  chamber.focus({preventScroll:true});
  if (event.pointerType !== "mouse") {
    pointer = {id:event.pointerId,x:event.clientX,y:event.clientY};
    chamber.setPointerCapture(event.pointerId);
  }
});
chamber.addEventListener("pointerup", event => {
  if (event.pointerId !== pointer?.id) return;
  const tapped = !pointer.dragged && Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y) < 12;
  pointer = null;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  aimPointer(event);
  if (tapped && target) grab();
});
for (const end of ["pointercancel", "lostpointercapture"]) {
  chamber.addEventListener(end, event => {
    if (event.pointerId === pointer?.id) pointer = null;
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
  status.textContent = "Grab cancelled";
  chamber.focus({preventScroll:true});
});

function setHint() {
  hint.textContent = touch.matches ? "Drag to aim · Tap a cube to grab" : "Move to aim · Click or press Space to grab";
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

const ballTones = ["#d9d6cf","#778795","#c6c8c6","#96a0a4","#dedbd1","#a9afaf","#83919b","#c3c0b6","#d0d3d3","#385c8a"];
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
chamber.setAttribute("aria-label", "Claw aiming area");
renderAim();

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
  if (location.hash) enter.click();
}

enter.addEventListener("click",() => {
  if (entry.hidden) return;
  simulation = preparedScene;
  if (simulation) {
    arriving = true;
    cabinet.setAttribute("data-rendered","");
    cabinet.setAttribute("data-arriving","");
    renderAim();
    simulation.start();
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
  import("./cabinet-3d.mjs?v=resin").then(({createCabinet}) => createCabinet(chamber, prizes, {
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

