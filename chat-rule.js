
// FIX VALIDATION: EXCLUDE STAFF & MARKETER

document.addEventListener("submit", function(e){

  const session = JSON.parse(localStorage.getItem("session") || "null");

  if(session && (session.role === "staff" || session.role === "marketer")){
    return; // no validation for them
  }

  const fileInputs = e.target.querySelectorAll('input[type="file"]');
  let ok = false;

  fileInputs.forEach(i=>{
    if(i.files && i.files.length > 0) ok = true;
  });

  if(!ok && e.target.querySelector('input[type="file"]')){
    e.preventDefault();
    alert("باید حتما عکس ملک ثبت شود");
  }

}, true);
