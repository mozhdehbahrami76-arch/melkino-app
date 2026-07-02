export function initAuth(){
  window.MELKINO_USER = JSON.parse(localStorage.getItem('melkino_user') || 'null');
}

export async function login(identifier, passwordOrCode){
  const users = JSON.parse(localStorage.getItem('melkino_users') || '[]');
  const ident = String(identifier || '').trim().toLowerCase();
  const secret = String(passwordOrCode || '').trim().toLowerCase();
  const found = users.find(u =>
    String(u.email || '').toLowerCase() === ident ||
    String(u.username || '').toLowerCase() === ident ||
    String(u.code || u.uniqueCode || '').toLowerCase() === ident ||
    String(u.code || u.uniqueCode || '').toLowerCase() === secret
  );
  if(!found) throw new Error('کاربر پیدا نشد');
  localStorage.setItem('melkino_user', JSON.stringify(found));
  window.MELKINO_USER = found;
  return found;
}

export function logout(){
  localStorage.removeItem('melkino_user');
  localStorage.removeItem('melkino_admin_session');
  location.href = 'index.html';
}
