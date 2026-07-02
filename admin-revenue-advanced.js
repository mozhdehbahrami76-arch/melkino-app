
// MELKINO FINAL SECURITY LAYER (NO UI CHANGE)

(function(){

  const session = JSON.parse(localStorage.getItem("session") || "null");

  // block direct access to panels
  const page = location.pathname.split("/").pop();

  const protectedPages = [
    "admin.html",
    "panel.html",
    "staff.html",
    "marketer.html",
    "explore.html"
  ];

  if(protectedPages.includes(page)){
    if(!session){
      window.location.href = "index.html";
      return;
    }
  }

  // prevent role tampering
  if(session){
    const validRoles = ["admin","manager","user","staff","marketer"];
    if(!validRoles.includes(session.role)){
      localStorage.removeItem("session");
      window.location.href = "index.html";
    }
  }

})();
