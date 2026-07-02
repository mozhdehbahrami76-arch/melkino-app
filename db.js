
/* =========================
   MELKINO REVENUE ACTIVATION LAYER
   REAL SUBSCRIPTION CORE (PRODUCTION)
========================= */

window.MELKINO_BILLING = {

  plans: {
    free:   { price: 0, limit: 10 },
    pro:    { price: 299000, limit: 100 },
    agency: { price: 999000, limit: 1000 }
  },

  getAgency(){
    return JSON.parse(localStorage.getItem("melkino_agency") || "null");
  },

  getPlan(){
    const a = this.getAgency();
    return a?.plan || "free";
  },

  canCreateProperty(currentCount){
    const plan = this.plans[this.getPlan()];
    return currentCount < plan.limit;
  },

  upgrade(plan){
    // placeholder for gateway
    alert("Redirect to payment gateway: " + plan);

    // later: Zarinpal / Stripe webhook
  },

  setPlan(plan){
    const a = this.getAgency();
    if(!a) return;

    a.plan = plan;
    localStorage.setItem("melkino_agency", JSON.stringify(a));
  }

};
