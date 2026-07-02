
// CHAT RESTRICTION: MARKETER ONLY ADMIN

function canOpenChat(myRole, targetRole){
  if(myRole === "marketer"){
    return targetRole === "admin";
  }
  return true;
}

document.addEventListener("click", function(e){
  const session = JSON.parse(localStorage.getItem("session")||"null");
  if(!session) return;

  const t = e.target;
  if(t && t.dataset && t.dataset.chatRole){
    if(!canOpenChat(session.role, t.dataset.chatRole)){
      e.preventDefault();
      alert("بازاریاب فقط می‌تواند با ادمین چت کند");
    }
  }
});
