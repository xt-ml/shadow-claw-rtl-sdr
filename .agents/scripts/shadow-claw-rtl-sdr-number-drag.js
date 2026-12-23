export function normalizeDraggedNumber(
  startValue,
  deltaY,
  step,
  minimum,
  maximum,
  pixelsPerStep = 6,
) {
  const effectiveStep = Number.isFinite(step) && step > 0 ? step : 1;
  const effectivePixels = pixelsPerStep > 0 ? pixelsPerStep : 6;
  const raw =
    Number(startValue) - (Number(deltaY) / effectivePixels) * effectiveStep;
  const clamped = Math.max(
    Number.isFinite(minimum) ? minimum : raw,
    Math.min(Number.isFinite(maximum) ? maximum : raw, raw),
  );
  const stepText = String(effectiveStep);
  const decimals = stepText.includes(".") ? stepText.split(".")[1].length : 0;
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

export function shouldRestoreNumberSelection(startY, endY) {
  return Math.abs(Number(endY) - Number(startY)) < 4;
}

export function attachNumberDrag(input) {
  if (!input || input.dataset.dragNumberAttached === "true") return;
  input.dataset.dragNumberAttached = "true";
  input.style.cursor = "ns-resize";
  input.style.touchAction = "none";
  input.style.userSelect = "none";

  let startY = 0;
  let startValue = 0;
  let active = false;
  let pointerId = null;
  let dragged = false;

  input.addEventListener("pointerdown", (event) => {
    if (
      event.button !== undefined &&
      event.pointerType === "mouse" &&
      event.button !== 0
    )
      return;
    startY = event.clientY;
    startValue = Number(input.value) || 0;
    active = true;
    dragged = false;
    pointerId = event.pointerId;
    try {
      input.setPointerCapture?.(pointerId);
    } catch (_) {}
    event.preventDefault();
  });

  input.addEventListener("pointermove", (event) => {
    if (!active || event.pointerId !== pointerId) return;
    if (!shouldRestoreNumberSelection(startY, event.clientY)) dragged = true;
    if (!dragged) return;
    const step = Number(input.step) || 1;
    const minimum = input.min === "" ? -Infinity : Number(input.min);
    const maximum = input.max === "" ? Infinity : Number(input.max);
    const next = normalizeDraggedNumber(
      startValue,
      event.clientY - startY,
      step,
      minimum,
      maximum,
      6,
    );
    if (String(next) === input.value) return;
    input.value = String(next);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

  const finish = (event) => {
    if (!active || event.pointerId !== pointerId) return;
    const restoreSelection = shouldRestoreNumberSelection(
      startY,
      event.clientY,
    );
    active = false;
    try {
      input.releasePointerCapture?.(pointerId);
    } catch (_) {}
    pointerId = null;
    if (restoreSelection) {
      input.focus({ preventScroll: true });
      input.select();
      return;
    }
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  input.addEventListener("pointerup", finish);
  input.addEventListener("pointercancel", finish);
}
