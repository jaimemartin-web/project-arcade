const cabinet = document.querySelector(".cabinet");
const chamber = cabinet.querySelector(".chamber");
const wire = cabinet.querySelector(".wire");
const jaw = cabinet.querySelector(".jaw.left");
const prizes = [...cabinet.querySelectorAll(".prize")];
const controls = cabinet.querySelector(".control-deck");
const moveButtons = [...controls.querySelectorAll("[data-axis]")];
const readout = cabinet.querySelector(".readout strong");
const hint = cabinet.querySelector("#aim-instructions");
const status = cabinet.querySelector("#machine-status");
const fullscreen = cabinet.querySelector(".fullscreen");
const profileDialog = document.querySelector(".profile-dialog");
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

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function renderAim(announce = false) {
  const bounds = chamber.getBoundingClientRect();
  const x = bounds.left + bounds.width * position.x;
  const y = bounds.top + bounds.height * position.y;
  const previous = target;
  target = prizes.findLast(prize => {
    const card = (simulation ? prize : prize.querySelector(".cube-front")).getBoundingClientRect();
    return x >= card.left - 4 && x <= card.right + 4 && y >= card.top - 5 && y <= card.bottom + 5;
  }) ?? null;

  cabinet.style.setProperty("--claw-x", position.x * 100 + "%");
  cabinet.style.setProperty("--aim-y", position.y * 100 + "%");
  cabinet.style.setProperty("--depth-offset", (position.y - room.back) * bounds.height * .16 + "px");
  cabinet.toggleAttribute("data-target", Boolean(target));
  prizes.forEach(prize => prize.toggleAttribute("data-selected", prize === target));
  simulation?.aim(position, target?.id);
  readout.textContent = target?.dataset.title ?? "Find a cube";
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
  controls.querySelectorAll("button").forEach(button => { button.disabled = false; });
  status.textContent = "";
}

function openProfile(trigger) {
  if (!profileDialog.showModal) {
    location.hash = "about";
    return;
  }
  reset();
  renderAim();
  profileDialog.showModal();
  profileDialog.addEventListener("close", () => {
    if (location.hash === "#about") history.replaceState(null, "", "#machine");
    trigger.focus({preventScroll:true});
  }, {once:true});
}

function openPrize(prize) {
  if (prize === profilePrize) {
    openProfile(prize);
    return;
  }
  location.assign(prize.href);
}

profileShortcut.addEventListener("click", event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  openProfile(profileShortcut);
});
profileDialog.querySelector(".profile-close").addEventListener("click", event => {
  if (!profileDialog.open) return;
  event.preventDefault();
  profileDialog.close();
});
function wait(milliseconds, token) {
  return new Promise(resolve => setTimeout(() => resolve(cycle === token), milliseconds));
}

async function grab() {
  if (cycle) return;
  const prize = target;
  if (motion.matches && prize) {
    openPrize(prize);
    return;
  }

  if (simulation && !motion.matches) {
    const token = Symbol();
    cycle = token;
    controls.querySelectorAll("button").forEach(button => { button.disabled = true; });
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
    controls.querySelectorAll("button").forEach(button => { button.disabled = true; });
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
  if (event.pointerType !== "mouse" && pointer !== event.pointerId) return;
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
    pointer = event.pointerId;
    chamber.setPointerCapture(pointer);
  }
});
for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) {
  chamber.addEventListener(end, event => {
    if (event.pointerId === pointer) pointer = null;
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
      grab();
    }
  });
});

chamber.addEventListener("click", event => {
  if (event.detail === 0 || event.pointerType !== "mouse" || event.button
      || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || cycle) return;
  aimPointer(event);
  grab();
});
moveButtons.forEach(button => {
  button.addEventListener("click", () => move(button.dataset.axis, Number(button.dataset.step)));
});
controls.querySelector(".grab").addEventListener("click", grab);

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
  if (profileDialog.open) return;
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
  hint.textContent = touch.matches ? "Drag to aim, then tap Grab" : "Move to aim · Click or press Space to grab";
}
touch.addEventListener("change", setHint);
setHint();

function refresh() {
  if (cycle) reset();
  renderAim();
}
window.addEventListener("resize", refresh);
window.addEventListener("pageshow", () => {
  reset();
  const remembered = new URL(location.href).searchParams.get("aim") || location.hash.slice(1);
  const prize = prizes.find(entry => entry.id === remembered);
  if (prize) aimAt(prize);
  else renderAim();
  if (location.hash === "#about" && !profileDialog.open && profileDialog.showModal) openProfile(profileShortcut);
});

if (document.fullscreenEnabled) {
  fullscreen.hidden = false;
  fullscreen.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      status.textContent = "Fullscreen is unavailable in this browser.";
    }
  });
  document.addEventListener("fullscreenchange", () => {
    const label = document.fullscreenElement ? "Exit fullscreen" : "Enter fullscreen";
    fullscreen.setAttribute("aria-label", label);
    fullscreen.title = label;
  });
}

const ballTones = ["#65827b", "#72837d", "#56736a", "#7c898e", "#68766c", "#809090"];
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
controls.hidden = false;
cabinet.setAttribute("data-ready", "");
chamber.tabIndex = 0;
chamber.setAttribute("role", "group");
chamber.setAttribute("aria-label", "Claw aiming area");
renderAim();

if (!motion.matches) {
  import("./cabinet-3d.mjs?v=physics").then(({createCabinet}) => createCabinet(chamber, prizes, {
    lost() {
      simulation = undefined;
      cabinet.removeAttribute("data-rendered");
      reset();
      renderAim();
    },
  })).then(scene => {
    simulation = scene;
    cabinet.setAttribute("data-rendered", "");
    const remembered = new URL(location.href).searchParams.get("aim") || location.hash.slice(1);
    const prize = prizes.find(entry => entry.id === remembered);
    if (prize) aimAt(prize);
    else renderAim();
  }).catch(() => { /* The CSS cabinet remains fully playable. */ });
}

