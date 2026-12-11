# Email/password authentication: controlled owner test
Existing Google identities and bookings are not migrated or linked. This pilot is independent of Google availability.
- Apply migrations/0005_customer_email_auth.sql to the existing kinetic-practice D1 database (DB binding).
- Existing production BREVO_API_KEY (secret), BREVO_SENDER_EMAIL and CUSTOMER_AUTH_ORIGIN must be configured.
- Set CUSTOMER_EMAIL_AUTH_ENABLED=true only after the migration and checked deployment. Disable it to stop new email authentication.
- The only allowed recipient/account is the verified BREVO_SENDER_EMAIL mailbox. Do not enter real customer information or invite other users.
- Test on the main site's Account page: register with a unique test password of at least 4 characters (demo only; never reuse a real password), verify the delivered code, sign out, log in with password + code, sign out, recover password via email code, sign in with new password, check old password and previous sessions fail.
- Codes expire in 10 minutes and allow at most five attempts. Codes are bound to a secure browser cookie; retrying from another browser requires starting again. Global pilot cap: six starts per 15-minute window and thirty per UTC day.
- Password hashing uses native PBKDF2-SHA256 at 100,000 iterations for the Cloudflare compatibility-limited pilot, below OWASP's general PBKDF2 recommendation. Before public release, restore a strong minimum password length and implement and verify a stronger production KDF, independent security review, per-account/client abuse defenses, safe enumeration-resistant responses, privacy/retention policy, verified live email delivery, concurrency and platform performance tests. Google and email accounts must not auto-link merely by email.
- Keep DEMO_API_ENABLED=false outside controlled booking tests. No booking API changes are made here.
- Do not share the Brevo secret, passwords or OTPs in chat, logs or commits.
