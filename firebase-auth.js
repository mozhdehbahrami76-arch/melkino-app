
// MELKINO BRANDING SYSTEM (NO UI CHANGE)
// inject logo into all pages dynamically

function injectLogo(){
  const img = document.createElement("img");
  img.src = "assets/logo.png";
  img.style.width = "60px";
  img.style.height = "60px";
  img.style.objectFit = "contain";
  img.style.position = "fixed";
  img.style.top = "15px";
  img.style.right = "15px";
  img.style.zIndex = "9999";
  img.style.borderRadius = "12px";
  img.style.boxShadow = "0 8px 20px rgba(0,0,0,0.2)";

  document.body.appendChild(img);
}

document.addEventListener("DOMContentLoaded", injectLogo);
