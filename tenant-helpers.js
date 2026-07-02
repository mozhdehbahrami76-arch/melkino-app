
// MELKINO PRODUCT FINAL LAYER
// No UI changes - only business logic, security helpers, audit, tenant, limits

(function(){

  window.MelkinoProduct = {
    getSession(){
      try { return JSON.parse(localStorage.getItem("session") || "null"); }
      catch(e){ return null; }
    },

    async audit(action, meta = {}){
      try{
        const s = this.getSession();
        if(!window.firebase || !firebase.firestore) return;

        await firebase.firestore().collection("audit_logs").add({
          action,
          meta,
          username: s?.username || "guest",
          role: s?.role || "guest",
          agencyId: s?.agencyId || null,
          createdAt: Date.now()
        });
      }catch(e){
        console.warn("Audit skipped", e);
      }
    },

    async checkSubscription(){
      try{
        const s = this.getSession();
        if(!s || !s.agencyId || !window.firebase || !firebase.firestore) return true;

        const doc = await firebase.firestore()
          .collection("agencies")
          .doc(s.agencyId)
          .get();

        if(!doc.exists) return true;

        const agency = doc.data();
        if(agency.status === "blocked" || agency.subscriptionStatus === "expired"){
          alert("اشتراک این مجموعه فعال نیست");
          return false;
        }

        return true;
      }catch(e){
        console.warn("Subscription check skipped", e);
        return true;
      }
    },

    canAccessPage(){
      const s = this.getSession();
      const page = location.pathname.split("/").pop() || "index.html";

      const access = {
        super_admin:["index.html","admin.html","panel.html","staff.html","marketer.html","explore.html"],
        admin:["index.html","admin.html","panel.html","staff.html","marketer.html","explore.html"],
        manager:["index.html","admin.html","panel.html","staff.html","marketer.html","explore.html"],
        user:["index.html","panel.html","explore.html"],
        staff:["index.html","staff.html","panel.html"],
        marketer:["index.html","marketer.html","explore.html"]
      };

      if(page === "index.html" || page === "") return true;
      if(!s) return false;

      return access[s.role]?.includes(page) || false;
    },

    protect(){
      if(!this.canAccessPage()){
        location.href = "index.html";
      }
    },

    async boot(){
      this.protect();
      await this.checkSubscription();
      this.audit("page_view", { page: location.pathname });
    }
  };

  document.addEventListener("DOMContentLoaded", function(){
    if(window.MelkinoProduct){
      window.MelkinoProduct.boot();
    }
  });

})();
