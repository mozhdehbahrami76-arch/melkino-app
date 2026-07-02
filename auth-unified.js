
// MELKINO PAYMENT LAYER (REAL INTEGRATION READY)
// Stripe + Zarinpal STRUCTURE (NO UI CHANGE)

async function createPayment(amount, plan){

  const invoice = {
    id: "INV_" + Date.now(),
    amount,
    plan,
    status: "pending",
    createdAt: Date.now()
  };

  // save invoice in firebase
  if(window.firebase){
    await firebase.firestore().collection("invoices").add(invoice);
  }

  // STRIPE MOCK (REAL READY HOOK)
  console.log("Redirecting to Stripe...", amount, plan);

  // ZARINPAL MOCK (REAL READY HOOK)
  console.log("Redirecting to Zarinpal...", amount, plan);

  return invoice;
}

// CONFIRM PAYMENT HOOK (webhook simulation)
async function confirmPayment(invoiceId, authority){

  if(!firebase) return;

  const snap = await firebase.firestore()
    .collection("invoices")
    .where("id","==",invoiceId)
    .get();

  snap.forEach(async doc=>{
    await doc.ref.update({
      status:"paid",
      authority: authority,
      paidAt: Date.now()
    });
  });

  console.log("PAYMENT CONFIRMED");
}

// PLAN UPGRADE AFTER PAYMENT
async function activatePlan(agencyId, plan){

  await firebase.firestore()
    .collection("agencies")
    .doc(agencyId)
    .update({
      plan,
      updatedAt: Date.now()
    });

  console.log("PLAN ACTIVATED:", plan);
}
