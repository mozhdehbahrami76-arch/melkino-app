
MELKINO REVENUE VERSION

WHAT IS ADDED:
- SaaS pricing system
- subscription plans (free/pro/agency)
- property limits per plan
- upgrade flow placeholder (payment gateway ready)

NEXT STEP FOR REAL MONEY:
1. Connect Zarinpal or Stripe
2. Replace upgradePlan() with payment API
3. Webhook to update user.plan in Firestore

ADMIN:
- assign plan to user in Firestore:
  plan: free | pro | agency
