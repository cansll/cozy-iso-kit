// Small helpers shared by the tool pages.
export const $ = (id) => document.getElementById(id);

const SVG = "http://www.w3.org/2000/svg";
export function svg(name, attributes = {}, text = null) {
  const e = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
  if (text !== null) e.textContent = text;
  return e;
}
export const points = (list) => list.map((p) => `${p.x},${p.y}`).join(" ");

// The number in a field, or null when it cannot be used. Marks the field, so that the page can say what is wrong.
export function read(input) {
  const n = input.valueAsNumber;
  const ok = Number.isFinite(n) && n >= Number(input.min) && n <= Number(input.max)
    && (input.step === "any" || !input.dataset.whole || Number.isInteger(n));
  input.setAttribute("aria-invalid", String(!ok));
  return ok ? n : null;
}

// What is wrong with the marked number fields inside `root`, as one text.
export function complaints(root) {
  return [...root.querySelectorAll('input[type="number"][aria-invalid="true"]')].map((i) => {
    const name = i.getAttribute("aria-label") ?? i.labels[0].textContent.trim();
    return `${name}: enter a ${i.dataset.whole ? "whole number" : "number"} from ${i.min} to ${i.max}.`;
  }).join(" ");
}

export function say(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

// Every <button data-copy="ID"> copies the text field with that id.
export function copyButtons() {
  for (const b of document.querySelectorAll("button[data-copy]")) {
    b.addEventListener("click", async () => {
      const field = $(b.dataset.copy);
      let done = true;
      try { await navigator.clipboard.writeText(field.value); } catch { done = false; }
      if (!done) { field.focus(); field.select(); }
      b.textContent = done ? "Copied" : "Selected, now copy";
      setTimeout(() => { b.textContent = "Copy"; }, 2000);
    });
  }
}

export function output(id, text) {
  const field = $(id);
  field.value = text;
  field.rows = Math.min(24, text.split("\n").length);
}

// Calls `draw` when the width of the element changes; the drawing itself may change its height.
export function onWidth(element, draw) {
  let last = -1;
  new ResizeObserver(() => {
    if (element.clientWidth === last) return;
    last = element.clientWidth;
    requestAnimationFrame(draw);
  }).observe(element);
}
