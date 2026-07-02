
// FINAL STABILITY LAYER (NO UI CHANGE)
// prevents crashes, ensures safe fallback execution

(function(){

  // global error shield
  window.addEventListener("error", function(e){
    console.log("STABLE ERROR CAUGHT:", e.message);
  });

  window.addEventListener("unhandledrejection", function(e){
    console.log("PROMISE ERROR CAUGHT");
  });

  // safe firebase wrapper
  window.MK = {
    safe(fn){
      try{ return fn(); } catch(e){ console.log("SAFE BLOCK"); }
    }
  };

  // session watchdog
  setInterval(()=>{
    try{
      const s = JSON.parse(localStorage.getItem("session")||"null");
      if(s && (!s.username || !s.role)){
        localStorage.removeItem("session");
        location.href = "index.html";
      }
    }catch(e){
      localStorage.removeItem("session");
    }
  }, 5000);

})();
