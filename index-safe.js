
// MELKINO ACTIVITY HOOKS
// Adds real audit logging to important clicks/submits without changing UI

document.addEventListener("submit", function(e){
  if(window.MelkinoProduct){
    window.MelkinoProduct.audit("form_submit", {
      formId: e.target.id || null,
      formClass: e.target.className || null,
      page: location.pathname
    });
  }
}, true);

document.addEventListener("click", function(e){
  const t = e.target;
  if(!t) return;

  const label = (t.innerText || t.value || t.getAttribute("aria-label") || "").trim();

  if(label && window.MelkinoProduct){
    window.MelkinoProduct.audit("button_click", {
      label: label.slice(0,80),
      page: location.pathname
    });
  }
}, true);
