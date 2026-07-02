
// UNIFIED LOGIN SYSTEM (SINGLE SOURCE OF TRUTH)
// merges all panel/index/marketer auth into one session system

function MK_setSession(user){
  localStorage.setItem("session", JSON.stringify({
    ...user,
    createdAt: Date.now()
  }));
}

function MK_getSession(){
  try{
    return JSON.parse(localStorage.getItem("session") || "null");
  }catch(e){
    return null;
  }
}

function MK_logout(){
  localStorage.removeItem("session");
}

function MK_requireAuth(){
  const page = location.pathname.split("/").pop();
  const publicPages = ["index.html",""];

  if(publicPages.includes(page)) return true;

  const s = MK_getSession();
  if(!s){
    location.href = "index.html";
    return false;
  }

  return true;
}

// role gate
function MK_hasAccess(page){
  const s = MK_getSession();
  if(!s) return false;

  const access = {
    admin:["admin.html","panel.html","staff.html","marketer.html","explore.html"],
    manager:["panel.html","explore.html"],
    user:["panel.html","explore.html"],
    staff:["staff.html","panel.html"],
    marketer:["marketer.html","panel.html","explore.html"]
  };

  return (access[s.role] || []).includes(page);
}

document.addEventListener("DOMContentLoaded", ()=>{
  MK_requireAuth();
});
