
<script>
/* MELKINO SECURITY LAYER (HARDENED) */

(function(){

  const user = JSON.parse(localStorage.getItem("melkino_user") || "null");

  if(!user){
    if(location.pathname.includes("admin") || location.pathname.includes("panel")){
      location.href = "index.html";
    }
    return;
  }

  // enforce role routing strictly
  if(location.pathname.includes("admin") && user.role !== "admin"){
    location.href = "panel.html";
  }

  // tenant isolation
  window.MELKINO_SECURITY = {
    user,
    tenantId: user.marketerCode || user.agencyId || "public"
  };

  // block unauthorized DB usage
  window.assertTenant = function(data){
    if(!data) return;
    if(data.tenantId && data.tenantId !== window.MELKINO_SECURITY.tenantId){
      throw new Error("Tenant violation blocked");
    }
  };

})();
</script>
