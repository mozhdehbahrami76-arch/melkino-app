
// FIREBASE AUTH (NO LOCAL STORAGE USERS DB)
// users stored in Firestore

async function registerUser(username, code, role="user"){
  return firebase.firestore().collection("users").add({
    username,
    code,
    role,
    createdAt: Date.now()
  });
}

async function loginUser(username, code){
  const snap = await firebase.firestore()
    .collection("users")
    .where("username","==",username)
    .where("code","==",code)
    .get();

  if(snap.empty){
    alert("کاربر یافت نشد");
    return false;
  }

  const u = snap.docs[0].data();

  localStorage.setItem("session", JSON.stringify({
    username: u.username,
    role: u.role,
    uid: snap.docs[0].id
  }));

  window.location.href = "panel.html";
}
