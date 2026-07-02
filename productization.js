
// MELKINO PRODUCTION FINAL LAYER
// NO UI CHANGE - HARDENED SYSTEM

(function(){

  // GLOBAL ERROR PROTECTION
  window.addEventListener("error", (e)=>{
    console.log("PROD ERROR:", e.message);
  });

  window.addEventListener("unhandledrejection", ()=>{
    console.log("PROD PROMISE ERROR");
  });

  // SESSION HARD VALIDATION
  function getSession(){
    try{
      return JSON.parse(localStorage.getItem("session") || "null");
    }catch(e){
      return null;
    }
  }

  function isValidSession(s){
    if(!s) return false;
    if(!s.username || !s.role) return false;

    const roles = ["admin","manager","user","staff","marketer"];
    return roles.includes(s.role);
  }

  function protect(){
    const page = location.pathname.split("/").pop();
    const publicPages = ["index.html",""];

    if(publicPages.includes(page)) return;

    const s = getSession();

    if(!isValidSession(s)){
      localStorage.removeItem("session");
      location.href = "index.html";
    }
  }

  // PERFORMANCE GUARD
  let loaded = false;
  document.addEventListener("DOMContentLoaded", ()=>{
    if(loaded) return;
    loaded = true;
    protect();
  });

})();
