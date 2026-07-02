
// IMAGE REQUIRED VALIDATION (NO DELETE)

// Prevent property submit without images
(function(){

  function hasImages(input){
    if(!input) return false;
    if(input.files && input.files.length > 0) return true;
    return false;
  }

  function validateForm(e){
    const form = e.target;

    const fileInputs = form.querySelectorAll('input[type="file"]');
    let ok = false;

    fileInputs.forEach(i=>{
      if(i.files && i.files.length > 0) ok = true;
    });

    if(!ok){
      e.preventDefault();
      alert("خطا: ثبت ملک بدون عکس امکان پذیر نیست");
      return false;
    }
  }

  document.addEventListener("submit", function(e){

    const isPropertyForm =
      e.target && (
        e.target.id.includes("property") ||
        e.target.className.includes("property") ||
        e.target.querySelector('input[type="file"]')
      );

    if(isPropertyForm){
      validateForm(e);
    }
  }, true);

  // patch global function if exists
  if(typeof window.createProperty === "function"){
    const old = window.createProperty;

    window.createProperty = async function(){
      const fileInput = document.querySelector('input[type="file"]');

      if(!fileInput || fileInput.files.length === 0){
        alert("باید حداقل یک عکس برای ملک ثبت شود");
        return;
      }

      return old.apply(this, arguments);
    }
  }

})();
