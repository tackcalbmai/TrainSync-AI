# Authentication email templates

Prepared for manual deployment to the hosted Supabase project. Not active until saved and verified in the correct project.

- Confirm sign up: subject `Confirm your email / Подтвердите почту / Apstipriniet e-pastu`, body `confirmation.html`.
- Reset password: subject `Reset your password / Сброс пароля / Paroles atiestatīšana`, body `recovery.html`.

Each message has three language sections and a single Supabase-managed ConfirmationURL. This avoids dependence on user-editable language metadata or changing redirect/token semantics. Do not replace the URL with a static link or disclose tokens. No authentication configuration is changed by these files.

Official reference: https://supabase.com/docs/guides/auth/auth-email-templates

Deployment: back up the existing two templates in the TrainSync AI project (sjihbrpbhfttuyzmbfku), edit those two templates only, then verify registration and password recovery with a dedicated test account. Leave confirmation requirements, SMTP settings, redirect allow list and token expiry unchanged. Confirm that the real recovery link opens the existing password reset flow. Roll back the two saved templates if verification fails.

Remaining: project administrator access; live email delivery verification. No changes were made to hosted Supabase settings.
