# Hostinger Premium Shared Web Hosting — A-to-Z Deployment Guide (Node.js 24 + pnpm)

এই গাইডটি **Hostinger Premium Shared Web Hosting** (LiteSpeed + Phusion Passenger Node.js Web App + Shared MySQL)-এ **Node.js 24.x** এবং **pnpm 10** দিয়ে **Vittimul MCQ** নিরাপদ, দ্রুত এবং auto-rollback সহ ডিপ্লয় করার সম্পূর্ণ নির্দেশিকা।

---

## ১. ডিপ্লয়ের আগে জরুরি সিকিউরিটি কাজ (Local Terminal)

`.env` ফাইলটি বর্তমানে Git history-তে ট্র্যাক করা আছে। ডিপ্লয়ের আগে নিজের লোকাল টার্মিনালে চালান:

```bash
git rm --cached .env
git commit -m "chore: stop tracking .env file"
```

এরপর আগে ব্যবহৃত সব সিক্রেট **অবশ্যই পরিবর্তন (rotate)** করুন:
- নতুন `AUTH_SECRET` ও `AUTH_REFRESH_SECRET`:
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```
- Hostinger hPanel থেকে MySQL পাসওয়ার্ড পরিবর্তন করুন।
- (ঐচ্ছিক) পুরোনো Git commit থেকেও `.env` সরাতে `git filter-repo --path .env --invert-paths` ব্যবহার করুন।

---

## ২. দুইটি ডিপ্লয় পদ্ধতি (Node 24 + pnpm)

### পদ্ধতি A (সবচেয়ে নিরাপদ ও প্রস্তাবিত): GitHub Actions CI → Standalone Deploy (~46 MB)
- GitHub Actions **Node 24 + pnpm 10** দিয়ে `pnpm run build:hostinger` চালিয়ে runtime-only standalone bundle বানায়।
- `jsdom`, `sharp`, `@img`, `*.map`, `.env*`, এবং `prisma` dev CLI — কোনোটিই সার্ভারে যায় না।
- Shared hosting-এ `next build` না চলায় **RAM OOM ঝুঁকি শূন্য**।
- `.staging/` → `.prev_release/` (hardlink snapshot) → live swap → **health/smoke test ব্যর্থ হলে অটো-রোলব্যাক**!

### পদ্ধতি B: Hostinger hPanel সরাসরি GitHub Connect (`pnpm`)
আপনি যদি Hostinger-এই build চালাতে চান:
1. **Node.js Version:** `24.x` (`.nvmrc` ও `engines` থেকে অটো-সিলেক্ট)।
2. **Package Manager:** `pnpm` (`pnpm-lock.yaml` ও `packageManager` থেকে অটো-ডিটেক্ট)।
3. **Install Command:** `pnpm install --frozen-lockfile` (`devDependencies` বাদ দেবেন না—`next build`-এ লাগে)।
4. **Build Command:** `pnpm run build:hostinger` (এটি `next build` চালিয়ে `.next/static` ও `public` কপি করে এবং `*.map`/`.env*`/`sharp` পরিষ্কার করে)।
5. **Entry / Startup File:** `scripts/hostinger-start.mjs` (এটি `./server.js` ও `./.next/standalone/server.js`—দুই লোকেশনই অটো-ডিটেক্ট করে!)।
6. **Environment Variable:** `NODE_OPTIONS=--max-old-space-size=640` (runtime V8 heap cap)।

> **সতর্কতা:** Hostinger Premium Shared Hosting-এ `next build` (1.2–1.5 GB RAM) কখনো OOM হয়ে killed হলে সাথে সাথে **পদ্ধতি A** ব্যবহার করুন।

---

## ৩. Hostinger hPanel MySQL ও Environment সেটআপ

1. **hPanel → Databases → MySQL Databases**-এ Database, User ও Strong Password তৈরি করুন।
2. `$HOSTINGER_APP_PATH/.env` তৈরি করুন (permission `600`):

```env
NODE_ENV=production
NODE_OPTIONS=--max-old-space-size=640
NEXT_PUBLIC_APP_URL=https://yourdomain.com

DATABASE_URL="mysql://DB_USER:URL_ENCODED_PASS@127.0.0.1:3306/DB_NAME"
DATABASE_CONNECTION_LIMIT=4

AUTH_SECRET="REPLACE_WITH_48_BYTE_RANDOM_SECRET"
AUTH_REFRESH_SECRET="REPLACE_WITH_DIFFERENT_48_BYTE_RANDOM_SECRET"

# Hostinger LiteSpeed reverse proxy client IP header
TRUST_PROXY=true
TRUSTED_PROXY_HEADER=x-real-ip

# Real SMS provider (Production fails closed if left as mock)
SMS_PROVIDER=bulksmsbd
ALLOW_MOCK_SMS=false
SMS_API_KEY="YOUR_BULKSMSBD_KEY"
SMS_SENDER_ID="YOUR_SENDER_ID"

# MFS merchant numbers & webhook secret
MFS_BKASH_NUMBER="01XXXXXXXXX"
MFS_NAGAD_NUMBER="01XXXXXXXXX"
MFS_ROCKET_NUMBER="01XXXXXXXXX"
PAYMENT_WEBHOOK_SECRET="REPLACE_WITH_STRONG_SECRET"

# Optional distributed rate-limiter (recommended)
UPSTASH_REDIS_REST_URL=""
UPSTASH_REDIS_REST_TOKEN=""

# Optional Gemini API key for live AI Tutor replies
AI_TUTOR_API_KEY=""
AI_TUTOR_MODEL="gemini-2.5-flash"
```

> **গুরুত্বপূর্ণ:** `NODE_OPTIONS=--max-old-space-size=640` অবশ্যই **hPanel Node.js Web App Environment Variables**-এও সেট করবেন (Node চালু হওয়ার পরে V8 heap limit আর বদলানো যায় না)।

---

## ৪. GitHub Actions CI/CD কনফিগারেশন (পদ্ধতি A)

**GitHub Repo → Settings → Secrets and variables → Actions**-এ যোগ করুন:

### Secrets
| Name | উদাহরণ / বিবরণ |
|---|---|
| `SSH_HOST` | Hostinger SSH Host / IP |
| `SSH_PORT` | `65002` (Hostinger Shared Hosting default) |
| `SSH_USER` | `u123456789` |
| `SSH_PRIVATE_KEY` | Deploy SSH private key (`ssh-keygen -t ed25519`) |
| `SSH_KNOWN_HOSTS` | `ssh-keyscan -p 65002 -H YOUR_HOST` আউটপুট (MITM সুরক্ষা) |
| `HOSTINGER_APP_PATH` | `/home/u123456789/domains/yourdomain.com/app` |
| `DATABASE_URL` | (অপশন A) Remote MySQL whitelist থাকলে direct migration URL |
| `SSH_DATABASE_URL` | (অপশন B — Hostinger `127.0.0.1`-only MySQL!) `mysql://DB_USER:PASS@127.0.0.1:13306/DB_NAME` |

### Variables
| Name | মান |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://yourdomain.com` |
| `RUN_MIGRATIONS_OVER_SSH` | `true` (Hostinger MySQL remote বন্ধ থাকলে SSH encrypted tunnel ব্যবহার করে) অথবা `false` |

---

## ৫. CI/CD ফ্লো কীভাবে কাজ করে

- **`ci.yml` (`pull_request` → `main` ও `push` → `development`):**
  1. `verify`: `pnpm install --frozen-lockfile` → `db:validate` → `db:generate` → `typecheck` → `eslint --max-warnings=0` → `pnpm test` → `pnpm run build:hostinger` → bundle bloat check → **Node 24 live `hostinger-start.mjs` boot smoke test** (`/api/health`, `/`, `/pricing`, `/privacy`, `/robots.txt`, `/manifest.webmanifest`)।
  2. `mysql-migration-check`: MySQL 8.0 container-এ `migrate deploy`, `status`, ও `drift check`।
- **`deploy.yml` (`push` → `main`):**
  1. `mysql-migration-check` ও `build-bundle` **একসাথে parallel** চলে (duplicate build নেই!)।
  2. `deploy` (উভয় gate পাস হলে):
     - প্রয়োজনে **direct DB** অথবা **encrypted SSH tunnel (`13306 → 127.0.0.1:3306`)** দিয়ে `pnpm run db:deploy` চালায় (সার্ভারে `prisma` CLI লাগে না!)।
     - `.staging/`-এ আপলোড করে, আগের live ভার্সন `.prev_release/`-এ hardlink backup নেয়, তারপর swap করে `tmp/restart.txt` আপডেট করে।
     - `/api/v1/health`, `/api/health`, `/`, ও `/robots.txt` যাচাই করে।
     - **যেকোনো চেক ব্যর্থ হলে স্বয়ংক্রিয়ভাবে `.prev_release/` থেকে rollback করে Passenger রিস্টার্ট করে!**

---

## ৬. LiteSpeed `.htaccess`

[hostinger.htaccess.example](hostinger.htaccess.example) ফাইলের নিয়মগুলো Passenger auto-generated ব্লকের **নিচে** যোগ করুন:
- Force HTTPS ও secrets/dotfiles/configs/scripts/prisma ব্লক।
- LiteSpeed compression।
- **নিরাপদ caching:** `/_next/static/*` (hashed) ১ বছর `immutable`, কিন্তু unhashed `/images/*` ও আইকন ১ দিন `must-revalidate` (লোগো বা ইমেজ বদলালে কখনো stale থাকবে না!)।

---

## ৭. Troubleshooting & Manual Rollback

- **ম্যানুয়াল রোলব্যাক (SSH):**
  ```bash
  APP="/home/u123456789/domains/yourdomain.com/app"
  rsync -a --delete --exclude='.env*' --exclude='.htaccess' --exclude='.staging/' --exclude='.prev_release/' --exclude='tmp/' "$APP/.prev_release/" "$APP/"
  date -u +'%Y-%m-%dT%H:%M:%SZ' > "$APP/tmp/restart.txt"
  ```
- **503 / Cold Start:** `tmp/restart.txt` touch করে ১০–১৫ সেকেন্ড অপেক্ষা করুন; hPanel Node.js Logs দেখুন।
- **Healthcheck 503 (`DATABASE_UNAVAILABLE`):** `.env`-এ `DATABASE_URL` password URL-encoded কি না এবং `DATABASE_CONNECTION_LIMIT=4` আছে কি না দেখুন।
- **OTP SMS যাচ্ছে না:** প্রোডাকশনে `SMS_PROVIDER=mock` fail-closed থাকে। `bulksmsbd`/`twilio` API key সেট করুন।
