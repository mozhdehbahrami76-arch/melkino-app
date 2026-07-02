
// PANEL + INDEX UNIFIED AUTH (NO UI CHANGE)
// single session source of truth

function MK_getSession(){
  try{
    return JSON.parse(localStorage.getItem("session") || "null");
  }catch(e){
    return null;
  }
}

function MK_setSession(s){
  localStorage.setItem("session", JSON.stringify(s));
}

function MK_validate(){
  const s = MK_getSession();
  if(!s || !s.username || !s.role){
    localStorage.removeItem("session");
    return false;
  }
  return true;
}

// prevent double-login conflict between index & panel
(function(){
  const page = location.pathname.split("/").pop();
  const s = MK_getSession();

  // if not logged in and not index -> redirect
  if(page !== "index.html" && !s){
    location.href = "index.html";
    return;
  }

  // sync role safety
  if(s){
    const roles = ["admin","manager","user","staff","marketer"];
    if(!roles.includes(s.role)){
      localStorage.removeItem("session");
      location.href = "index.html";
      return;
    }
  }

})();
