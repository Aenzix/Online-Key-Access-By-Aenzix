# Aenzix Online Key Access

A premium black/white/red license portal with 1, 3, 7 and 30-day keys, admin-only generation, and first-activation device locking.

## Important device-lock limitation
A normal website cannot read a guaranteed, unspoofable hardware ID. This project locks a key to the first browser installation using a random ID in localStorage. Clearing browser data, using another browser/profile, or a determined user can create a new ID. For stronger enforcement, use a native client or an authenticated app with platform device attestation. Do not advertise this as impossible-to-bypass hardware binding.

## Deploy on Render (free starter)
1. Create a PostgreSQL database with a provider such as Neon or Supabase. Copy its connection string.
2. Push this folder to a GitHub repository.
3. In Render, choose **New → Blueprint**, connect the repository, and deploy using `render.yaml`.
4. In the Render service environment, set:
   - `DATABASE_URL` = your PostgreSQL connection string
   - `ADMIN_TOKEN` = a long random secret (at least 32 random characters)
5. Deploy. Visit your Render URL.

The app initializes its database table automatically. Render free web services may sleep when idle; first load can take a little time. A persistent external PostgreSQL database is used because Render's free web-service filesystem is not persistent.

## Use
- Open **Generate Key**, enter your admin token, select a duration and number of keys, then generate.
- Share each generated key with one user.
- The user opens **Activate Key**, enters the key, and activates it. The expiration countdown begins at first activation.
- Admin token is never embedded in the public frontend; it is sent only from the admin form to the server over HTTPS.

## Security notes
- Keys are stored as SHA-256 hashes; the plaintext key is shown only once at generation.
- Generation and key listing endpoints require `x-admin-token`.
- Add rate limiting, HTTPS-only deployment, backups, and a proper admin login before production use with valuable licenses.
