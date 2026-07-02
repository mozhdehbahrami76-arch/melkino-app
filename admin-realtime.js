
// PATCHED: CLICK TRIGGER AUTH UI (NO AUTO SHOW)

function showAuthUI(){
  const old = document.querySelector("#mk-auth-overlay");
  if(old){
    old.style.display = "flex";
  }
}

document.addEventListener("DOMContentLoaded", ()=>{

  // hide on load
  setTimeout(()=>{
    const el = document.querySelector("#mk-auth-overlay");
    if(el){
      el.style.display = "none";
    }
  }, 50);

  // open on buttons click
  document.addEventListener("click", (e)=>{
    const t = e.target;
    if(!t) return;

    const txt = (t.innerText || "").trim();

    if(txt.includes("ورود") || txt.includes("شروع") || txt.includes("کد")){
      showAuthUI();
    }
  });

});



// SIMPLE LOGIN UI INJECT (NO DELETE ORIGINAL UI)

document.addEventListener("DOMContentLoaded", ()=>{
  const box = document.createElement("div");
  box.style = "position:fixed;inset:0;background:#0008;display:flex;justify-content:center;align-items:center;z-index:99999";

  box.innerHTML = `
  <div style="background:#fff;padding:20px;border-radius:12px;width:300px">
    <h3>ورود / ثبت نام</h3>
    <input id="u" placeholder="نام کاربری" style="width:100%;margin:5px 0;padding:8px"/>
    <input id="c" placeholder="کد" style="width:100%;margin:5px 0;padding:8px"/>

    <button onclick="loginUser(document.getElementById('u').value,document.getElementById('c').value)" style="width:100%">ورود</button>
    <button onclick="registerUser(document.getElementById('u').value,document.getElementById('c').value)" style="width:100%;margin-top:5px">ثبت نام</button>
  </div>
  `;

  document.body.appendChild(box);
});
