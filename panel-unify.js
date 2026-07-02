
// MELKINO SALE READY LAYER (PRODUCTIZATION)
// NO UI CHANGE

// PAYMENT MOCK LAYER (ready for Stripe/Zarinpal)
async function createInvoice(amount, plan){
  const invoice = {
    id: "INV_" + Date.now(),
    amount,
    plan,
    status: "pending",
    createdAt: Date.now()
  };

  if(window.firebase){
    await firebase.firestore().collection("invoices").add(invoice);
  }

  return invoice;
}

// UPGRADE PLAN
async function upgradePlan(plan){
  const s = JSON.parse(localStorage.getItem("session")||"null");
  if(!s || !s.agencyId) return;

  await firebase.firestore().collection("agencies").doc(s.agencyId).update({
    plan,
    updatedAt: Date.now()
  });

  alert("پلن ارتقا یافت: " + plan);
}

// FINAL PRODUCT FLAG
window.MELKINO_PRODUCT_READY = true;
