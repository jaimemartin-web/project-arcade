const main = document.querySelector("main");
const opening = main.querySelector(".cs-hero");
const chapterSections = [...main.querySelectorAll(".cs-hero, .cs-section")];

const showcase = document.createElement("section");
showcase.className = "showcase";
showcase.setAttribute("aria-labelledby", "showcase-title");
showcase.innerHTML = `
  <h2 id="showcase-title">Design details</h2>
  <div class="showcase-layout">
    <figure class="showcase-panel" id="showcase-panel">
      <picture></picture><figcaption aria-live="polite"></figcaption>
    </figure>
    <div class="showcase-list" aria-label="Choose a design detail" role="group"></div>
  </div>
`;
const preview = showcase.querySelector("picture");
const caption = showcase.querySelector("figcaption");
const detailControls = showcase.querySelector(".showcase-list");
const illustrations = [...main.querySelectorAll(".cs-decision")].map(decision => ({
  title: decision.querySelector(".cs-decision__title").textContent,
  picture: decision.querySelector("picture"),
})).filter(detail => detail.picture);

function showDetail(index, animate) {
  const detail = illustrations[index];
  const image = detail.picture.cloneNode(true);
  image.querySelector("img").loading = "eager";
  preview.replaceChildren(...image.childNodes);
  caption.textContent = detail.title;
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
if (illustrations.length) {
  opening.after(showcase);
  showDetail(0, false);
}

const consolePanel = document.createElement("aside");
consolePanel.className = "case-console";
consolePanel.setAttribute("aria-label", "Case study navigation");
consolePanel.innerHTML = `
  <div>
    <div class="case-console-line"><strong>Overview</strong><span aria-hidden="true">0%</span></div>
    <progress aria-label="Reading progress" max="100" value="0"></progress>
  </div>
  <details><summary>Chapters</summary><nav aria-label="Case study chapters"></nav></details>
`;

const chapterMenu = consolePanel.querySelector("details");
const chapterNav = consolePanel.querySelector("nav");
const chapterLabel = consolePanel.querySelector("strong");
const counter = consolePanel.querySelector(".case-console-line span");
const progress = consolePanel.querySelector("progress");
const chapters = chapterSections.map(section => {
  const link = document.createElement("a");
  link.href = "#" + section.id;
  link.textContent = section.querySelector(".cs-eyebrow")?.textContent.trim() ?? "Overview";
  link.addEventListener("click", () => { chapterMenu.open = false; });
  chapterNav.append(link);
  return { section, link };
});
main.after(consolePanel);

chapterMenu.addEventListener("keydown", event => {
  if (event.key === "Escape" && chapterMenu.open) {
    chapterMenu.open = false;
    chapterMenu.querySelector("summary").focus();
  }
});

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
