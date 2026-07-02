
// COMMERCIAL HARDENING LAYER (NO UI CHANGE)

// prevent silent failures
window.addEventListener("error", function(e){
  console.log("GLOBAL ERROR:", e.message);
});

// safe firebase check
function safeFirebase(){
  if(typeof firebase === "undefined"){
    console.warn("Firebase not loaded");
    return false;
  }
  return true;
}

// ensure session integrity
function validateSession(){
  const s = JSON.parse(localStorage.getItem("session") || "null");
  if(!s) return false;
  if(!s.username || !s.role){
    localStorage.removeItem("session");
    return false;
  }
  return true;
}

// protect all pages
(function(){
  const page = location.pathname.split("/").pop();
  const publicPages = ["index.html"];

  if(!publicPages.includes(page)){
    if(!validateSession()){
      location.href = "index.html";
    }
  }
})();
