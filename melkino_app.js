
export function initCore(){
  window.melkinoRoute = function(){
    const u = window.MELKINO_USER;
    if(!u) return;
    if(u.role==='admin') location.href='admin.html';
  }
}


export function enforceRoute(){
  const u = JSON.parse(localStorage.getItem('melkino_user')||'null');
  if(!u) return;
  if(u.role === 'admin') return;
}
