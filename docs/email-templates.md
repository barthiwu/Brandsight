# Supabase email templates

BrandSight's account emails link to `/auth/confirm`, which verifies the one-time
token in the link itself. That means the link signs the person in wherever it is
opened (a phone's email app, another browser, another device), not only in the
browser they signed up in.

Set these in **Supabase → Authentication → Emails → Templates**. Keep
**Site URL** set to `https://brandsight.blitzsma.com`.

## Confirm sign up

Subject: `Confirm your BrandSight account`

```html
<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 32px 0 32px;">
                <img src="{{ .SiteURL }}/apple-icon.png" width="44" height="44" alt="BrandSight" style="display:block;border-radius:10px;" />
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px 0 32px;">
                <h1 style="margin:0;font-size:24px;line-height:1.25;color:#0b1220;">Confirm your email</h1>
                <p style="margin:12px 0 0 0;font-size:15px;line-height:1.6;color:#475569;">
                  Welcome to BrandSight. Confirm your email to activate your free account and run your first audit.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px 0 32px;">
                <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email"
                   style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 24px;border-radius:10px;">
                  Confirm my email
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px 28px 32px;">
                <p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8;">
                  If the button does not work, paste this link into your browser:<br />
                  <span style="word-break:break-all;">{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email</span>
                </p>
                <p style="margin:12px 0 0 0;font-size:12px;line-height:1.6;color:#94a3b8;">
                  Did not sign up? You can ignore this email.
                </p>
              </td>
            </tr>
          </table>
          <p style="margin:16px 0 0 0;font-size:12px;color:#94a3b8;">BrandSight, a free tool from Blitz SMA.</p>
        </td>
      </tr>
    </table>
  </body>
</html>
```

## Reset password

Subject: `Reset your BrandSight password`

Use the same layout. Change the heading to "Choose a new password", the
paragraph to "We received a request to reset your password. This link works once.",
the button text to "Choose a new password", and use this link in both places:

```
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery
```

## Notes

- Old links already sent keep working: `/auth/callback` is still there as a fallback.
- Some mail scanners open links before the person does and use up the one-time
  token. If someone reports "link expired" right after signing up, tell them to
  log in with their password (their account is already confirmed) or use
  "Resend confirmation email" on the log in page.
