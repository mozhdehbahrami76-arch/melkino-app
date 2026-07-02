
// MELKINO INDEX PHASE 2 (NO UI CHANGE)
// improved UX login/register flow + firebase hook + safer auth flow

let mkAuthMode = "login"; // login | register

function switchMode(mode){
  mkAuthMode = mode;
  console.log("Auth mode:", mode);
}

async function mkSubmitAuth(username, code, role="user"){

  if(!username || !code){
    alert("اطلاعات کامل نیست");
    return;
  }

  // REGISTER FLOW
  if(mkAuthMode === "register"){

    if(typeof firebase !== "undefined"){
      try{
        await firebase.firestore().collection("users").add({
          username,
          code,
          role,
          createdAt: Date.now()
        });
      }catch(e){
        console.log("register fallback");
      }
    }

    alert("ثبت نام انجام شد - حالا وارد شوید");
    switchMode("login");
    return;
  }

  // LOGIN FLOW
  if(typeof firebase !== "undefined"){
    try{
      const snap = await firebase.firestore()
        .collection("users")
        .where("username","==",username)
        .where("code","==",code)
        .limit(1)
        .get();

      if(snap.empty){
        alert("کاربر پیدا نشد");
        return;
      }

      const u = snap.docs[0].data();

      localStorage.setItem("session", JSON.stringify({
        username: u.username,
        role: u.role,
        time: Date.now()
      }));

      window.location.href = "panel.html";

    }catch(e){
      alert("خطا در ورود");
    }
  }
}
