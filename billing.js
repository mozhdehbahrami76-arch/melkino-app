
<script>
/* =========================
   MELKINO REVENUE LAYER (SAAS MONETIZATION)
   NO UI CHANGE - LOGIC ONLY
========================= */

window.MELKINO_BILLING = {
  plans: {
    free: { maxProperties: 10, price: 0 },
    pro: { maxProperties: 100, price: 9 },
    agency: { maxProperties: 1000, price: 29 }
  },

  getPlan(){
    const u = JSON.parse(localStorage.getItem("melkino_user")||"null");
    return u?.plan || "free";
  },

  checkLimit(count){
    const plan = this.plans[this.getPlan()];
    return count <= plan.maxProperties;
  },

  upgradePlan(plan){
    alert("Redirecting to payment gateway (mock): " + plan);
  }
};
</script>
