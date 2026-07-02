
// MELKINO SINGLE LOGIN FLOW FIX (NO UI CHANGE)

function setSession(user){
  localStorage.setItem("session", JSON.stringify(user));
}

function getSession(){
  return JSON.parse(localStorage.getItem("session"));
}

function requireAuth(){
  const s = getSession();
  if(!s){
    // only index is public entry
    if(location.pathname.indexOf("index.html") === -1){
      location.href = "index.html";
    }
  }
}

// auto run on every page
document.addEventListener("DOMContentLoaded", requireAuth);
