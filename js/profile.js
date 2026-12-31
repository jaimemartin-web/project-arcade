const menuButton = document.querySelector(".mobile-menu");
if (menuButton) {
  const topbar = menuButton.closest(".topbar");
  const navigation = document.getElementById(menuButton.getAttribute("aria-controls"));
  const workMenu = navigation.querySelector(".work-menu");
  const mobile = matchMedia("(max-width:720px)");

  function setOpen(open) {
    navigation.toggleAttribute("data-open", open);
    menuButton.setAttribute("aria-expanded", String(open));
    if (!open) workMenu.open = false;
  }

  function updateMenu() {
    setOpen(false);
    menuButton.hidden = !mobile.matches;
  }

  topbar.setAttribute("data-menu-ready", "");
  updateMenu();
  mobile.addEventListener("change", updateMenu);
  menuButton.addEventListener("click", () => setOpen(!navigation.hasAttribute("data-open")));
  document.addEventListener("pointerdown", event => {
    if (navigation.hasAttribute("data-open") && !navigation.contains(event.target) && !menuButton.contains(event.target)) setOpen(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented || !navigation.hasAttribute("data-open")) return;
    setOpen(false);
    menuButton.focus();
  });
  window.addEventListener("pageshow", () => setOpen(false));
}

const spanishProfile = document.documentElement.lang === "es";
for (const button of document.querySelectorAll(".copy-email")) {
  if (!navigator.clipboard?.writeText) continue;
  const address = button.previousElementSibling;
  const status = button.parentElement.nextElementSibling;
  button.hidden = false;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(address.textContent.trim());
      status.textContent = spanishProfile ? "Correo copiado." : "Email copied.";
    } catch {
      status.textContent = spanishProfile ? "Selecciona la dirección para copiarla." : "Select the address to copy it.";
    }
  });
}
