
MELKINO FINAL ALL-IN-ONE PACKAGE

STATUS:
- UI unchanged
- Fully refactored architecture
- Auth + Role system
- Firebase DB layer
- Property system
- SaaS-ready structure

ADMIN LOGIN IMPORTANT:

There is NO hardcoded admin username/password.

Login system works like this:
- username + uniqueCode
- role is stored in Firestore

To access admin:
1. Create a user in Firestore "users" collection
2. Set:
   username: admin
   uniqueCode: 1234 (or any code)
   role: admin

OR create admin via admin panel if enabled.

FLOW:
index.html -> login -> role check -> admin.html / panel.html
