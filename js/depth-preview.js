export function mountDepthPreview(cabinet, prizes, simulation, apply) {
  const spanish = document.documentElement.lang === "es";
  const text = (en,es) => spanish ? es : en;
  const original = simulation.defaultPrizeDepths;
  const presets = [
    {label:text("Original","Original"), depths:original},
    {label:text("Two rows","Dos filas"), depths:[-2.6,1.45,-2.6,1.45,-2.6]},
    {label:text("Arc","Arco"), depths:[1.25,-.65,-2.65,-.65,1.25]},
  ];
  const panel = document.createElement("details");
  panel.className = "depth-preview";
  const summary = document.createElement("summary");
  summary.textContent = text("Prize depth","Profundidad de los premios");
  const form = document.createElement("form");
  const controls = document.createElement("div");
  controls.className = "depth-presets";
  const status = document.createElement("p");
  status.setAttribute("role","status");
  const sliders = original.map((depth,index) => {
    const label = document.createElement("label");
    const name = document.createElement("span");
    name.textContent = prizes[index].dataset.title;
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "-2.8";
    slider.max = "1.8";
    slider.step = ".01";
    slider.value = depth;
    label.append(name,slider);
    return {label,slider};
  });
  const scale = document.createElement("div");
  scale.className = "depth-scale";
  for (const label of [text("Back","Fondo"),text("Front","Frente")]) {
    const edge = document.createElement("span");
    edge.textContent = label;
    scale.append(edge);
  }
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.textContent = text("Apply depth","Aplicar profundidad");
  const buttons = presets.map(({label,depths}) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(depths===original));
    button.addEventListener("click",() => {
      if (setDepths(depths)) sliders.forEach(({slider},index) => { slider.value = depths[index]; });
    });
    controls.append(button);
    return button;
  });

  function setDepths(depths) {
    if (!apply(depths)) {
      status.textContent = text("Wait for the claw to finish and try again.","Espera a que la garra termine y vuelve a intentarlo.");
      return false;
    }
    presets.forEach((preset,index) => {
      buttons[index].setAttribute("aria-pressed",String(preset.depths.every((depth,position) => depth===depths[position])));
    });
    status.textContent = text("Depth updated.","Profundidad actualizada.");
    return true;
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    setDepths(sliders.map(({slider}) => slider.valueAsNumber));
  });
  form.append(controls,scale,...sliders.map(({label}) => label),submit,status);
  panel.append(summary,form);
  cabinet.append(panel);
}
