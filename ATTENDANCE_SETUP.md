# Attendance QR setup

## Configure the public URL

Set `APP_URL` in the Vercel project under **Settings → Environment Variables**.

Use the actual deployed public HTTPS origin, for example:

```text
APP_URL=https://your-actual-production-domain.vercel.app
```

The example domain is a placeholder and must not be copied as-is. Configure `APP_URL` for **Production** and for **Preview** when testing deployed preview builds. After changing an environment variable, create a new deployment.

The server rejects missing or invalid values, localhost, v0 preview domains, paths, query strings, and non-HTTPS URLs. MongoDB credentials and other server-only variables are never exposed to the browser.

## Create a session

After deployment, an authorized lecturer can open **QR Codes → Create attendance session**, choose the MongoDB course, lecturer, and classroom, and start a valid session. The server validates `APP_URL`, saves the session, creates a secure token, and only then returns the QR attendance URL.
