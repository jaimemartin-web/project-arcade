const currentLanguage = document.documentElement.lang === "es" ? "es" : "en";
const currentPage = location.pathname.split("/").pop() || "index.html";

for (const mount of document.querySelectorAll("[data-language-switch]")) {
  const group = document.createElement("div");
  group.className = "language-switch";
  group.setAttribute("role","group");
  group.setAttribute("aria-label",currentLanguage==="es" ? "Idioma" : "Language");
  for (const locale of ["en","es"]) {
    const item = document.createElement(locale===currentLanguage ? "span" : "a");
    item.textContent = locale.toUpperCase();
    item.lang = locale;
    if (locale===currentLanguage) {
      item.setAttribute("aria-current","true");
    } else {
      item.hreflang = locale;
      item.setAttribute("aria-label",locale==="es" ? "Leer en español" : "Read in English");
      item.href = (locale==="es" ? "es/" : "../")+currentPage+location.search+location.hash;
      item.addEventListener("click",()=>{
        item.href = (locale==="es" ? "es/" : "../")+currentPage+location.search+location.hash;
        try { localStorage.setItem("project-arcade:language",locale); } catch {}
      });
    }
    group.append(item);
  }
  mount.append(group);
}
