const main = document.querySelector("main");
const spanish = document.documentElement.lang === "es";
const text = (en,es) => spanish ? es : en;
const opening = main.querySelector(".cs-hero");
const chapterSections = [...main.querySelectorAll(".cs-hero, .cs-section")];
const decisionGrid = main.querySelector(".cs-decisions-grid");

const showcase = document.createElement("section");
showcase.className = "showcase";
showcase.innerHTML = `
  <div class="showcase-layout">
    <figure class="showcase-panel" id="showcase-panel">
      <div class="showcase-media"></div>
      <figcaption><div aria-live="polite"><h3></h3><p></p></div><a class="showcase-original" target="_blank" rel="noopener">${text("Open full image (new tab)","Abrir imagen completa (nueva pestaña)")}</a></figcaption>
    </figure>
    <div class="showcase-list" aria-label="${text("Choose a design decision","Elige una decisión de diseño")}" role="group"></div>
  </div>
`;
const preview = showcase.querySelector(".showcase-media");
const caption = showcase.querySelector("figcaption");
const originalLink = caption.querySelector(".showcase-original");
const detailControls = showcase.querySelector(".showcase-list");
const illustrations = [...main.querySelectorAll(".cs-decision")].map(decision => ({
  title: decision.querySelector(".cs-decision__title").textContent,
  description: decision.querySelector(".cs-decision__body"),
  media: decision.querySelector(".case-comparison, picture"),
})).filter(detail => detail.media);

function showDetail(index, animate) {
  const detail = illustrations[index];
  const media = detail.media.cloneNode(true);
  const original = media.querySelector("source")?.getAttribute("srcset") ?? media.querySelector("img").getAttribute("src");
  media.querySelectorAll("img").forEach(image => { image.loading = "eager"; });
  preview.replaceChildren(media);
  originalLink.href = original;
  caption.querySelector("h3").textContent = detail.title;
  caption.querySelector("p").replaceChildren(...(detail.description?.cloneNode(true).childNodes ?? []));
  [...detailControls.children].forEach((button, position) => {
    button.setAttribute("aria-pressed", String(index === position));
  });
  if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    preview.animate([{clipPath:"inset(5% 5% 5% 5%)", opacity:.55},{clipPath:"inset(0)", opacity:1}],
      {duration:330,easing:"cubic-bezier(.22,1,.36,1)"});
  }
}

illustrations.forEach((detail, index) => {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-controls", "showcase-panel");
  const number = document.createElement("span");
  number.setAttribute("aria-hidden", "true");
  number.textContent = String(index + 1).padStart(2, "0");
  button.append(number, detail.title);
  button.addEventListener("click", () => showDetail(index, true));
  detailControls.append(button);
});
if (decisionGrid && illustrations.length === decisionGrid.querySelectorAll(".cs-decision").length && illustrations.length) {
  decisionGrid.after(showcase);
  decisionGrid.hidden = true;
  showDetail(0, false);
}

const consolePanel = document.createElement("aside");
consolePanel.className = "case-console";
consolePanel.setAttribute("aria-label",text("Case study navigation","Navegación del caso de estudio"));
consolePanel.innerHTML = `
  <div>
    <div class="case-console-line"><strong>${text("Overview","Introducción")}</strong><span aria-hidden="true">0%</span></div>
    <progress aria-label="${text("Reading progress","Progreso de lectura")}" max="100" value="0"></progress>
  </div>
  <details><summary>${text("Chapters","Capítulos")}</summary><nav aria-label="${text("Case study chapters","Capítulos del caso")}" ></nav></details>
  <details><summary>${text("Projects","Proyectos")}</summary><nav aria-label="${text("Browse projects","Explorar proyectos")}" ></nav></details>
`;

const [chapterMenu,projectMenu] = consolePanel.querySelectorAll("details");
const chapterNav = chapterMenu.querySelector("nav");
const chapterLabel = consolePanel.querySelector("strong");
const counter = consolePanel.querySelector(".case-console-line span");
const progress = consolePanel.querySelector("progress");
const chapters = chapterSections.map(section => {
  const link = document.createElement("a");
  link.href = "#" + section.id;
  link.textContent = section.querySelector(".cs-eyebrow")?.textContent.trim() ?? text("Overview","Introducción");
  link.addEventListener("click", () => { chapterMenu.open = false; });
  chapterNav.append(link);
  return { section, link };
});
main.after(consolePanel);

const projects = [
  ["cargo","E-Cargo","project__e-cargo.html"],
  ["backoffice","Backoffice 4.0","project__backoffice.html"],
  ["uninorte",text("Uninorte Programs","Programas Uninorte"),"project__uninorte-pages.html"],
  ["uninorte-portal",text("Uninorte Internal Portal","Portal interno Uninorte"),"project__uninorte-portal.html"]
];
const projectNav = projectMenu.querySelector("nav");
for (const [id,name,url] of projects) {
  const link = document.createElement("a");
  const current = document.body.dataset.record===id;
  link.href = current ? "#"+opening.id : url;
  link.textContent = name;
  if (current) link.setAttribute("aria-current","page");
  link.addEventListener("click",() => {projectMenu.open=false;});
  projectNav.append(link);
}
for (const menu of [chapterMenu,projectMenu]) {
  menu.addEventListener("keydown",event => {
    if (event.key!=="Escape" || !menu.open) return;
    menu.open = false;
    menu.querySelector("summary").focus();
  });
  menu.addEventListener("toggle",() => {
    if (menu.open) (menu===chapterMenu ? projectMenu : chapterMenu).open = false;
  });
}

let frame = 0;
let active;
let percent = -1;
function updateReading() {
  frame = 0;
  const readingLine = innerHeight * .35;
  const chapter = chapters.findLast(item => item.section.getBoundingClientRect().top <= readingLine) ?? chapters[0];
  if (chapter !== active) {
    active?.link.removeAttribute("aria-current");
    active = chapter;
    chapter.link.setAttribute("aria-current", "location");
    chapterLabel.textContent = chapter.link.textContent;
  }
  const bounds = main.getBoundingClientRect();
  const value = Math.floor(100 * Math.min(1, Math.max(0, -bounds.top / Math.max(1, bounds.height - innerHeight))));
  if (value !== percent) {
    percent = value;
    progress.value = value;
    counter.textContent = value + "%";
  }
}
function queueReading() {
  if (!frame) frame = requestAnimationFrame(updateReading);
}
window.addEventListener("scroll", queueReading, { passive:true });
window.addEventListener("resize", queueReading);
window.addEventListener("pageshow", queueReading);
new ResizeObserver(queueReading).observe(main);
queueReading();

for (const pageEvent of ["pageswap", "pagereveal"]) {
  window.addEventListener(pageEvent, event => {
    event.viewTransition?.ready.catch(() => {});
  });
}
