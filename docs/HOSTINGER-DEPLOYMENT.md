# Hostinger Premium Shared Web Hosting — A-to-Z Deployment Guide (Node.js 24 + pnpm)

এই গাইডটি **Hostinger Premium Shared Web Hosting** (LiteSpeed + Phusion Passenger Node.js Web App + Shared MySQL)-এ **Node.js 24.x** এবং **pnpm 10** দিয়ে **Vittimul MCQ** দ্রুত ও নিরাপদে ডিপ্লয় করার সম্পূর্ণ ধাপ।

---

## ১. ডিপ্লয়ের আগে জরুরি সিকিউরিটি কাজ (Local Terminal)

`.env` ফাইলটি বর্তমানে Git history-তে ট্র্যাক করা আছে। ডিপ্লয়ের আগে অবশ্যই নিজের লোকাল টার্মিনালে চালান:

```bash
# 1. Git tracking থেকে .env বাদ দিন (লোকাল ফাইল মুছবে না)
git rm --cached .env

# 2. কমিট করুন
git commit -m "chore: stop tracking .env file"
```

এরপর আগে ব্যবহৃত সব সিক্রেট **অবশ্যই পরিবর্তন (rotate)** করুন:
- নতুন `AUTH_SECRET` ও `AUTH_REFRESH_SECRET` তৈরি করুন:
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```
- MySQL ডাটাবেস পাসওয়ার্ড পরিবর্তন করুন (Hostinger hPanel → Databases → MySQL Databases)।
- (ঐচ্ছিক) পুরোনো commit history থেকেও `.env` সরাতে `git filter-repo --path .env --invert-paths` ব্যবহার করুন।

---

## ২. কেন Node 24 + pnpm? (প্রজেক্ট বিশ্লেষণ)

এই প্রজেক্টে এখন একক package manager ও runtime সেট করা হয়েছে:
- **`.nvmrc` ও `.node-version`:** `24` (স্থানীয় মেশিন, GitHub Actions এবং Hostinger hPanel অটো-ডিটেকশন সব জায়গায় **Node.js 24.x**)।
- **`package.json`:** `"packageManager": "pnpm@10.33.2"`, `"engines": { "node": ">=24 <25", "pnpm": ">=10" }`, এবং `pnpm.onlyBuiltDependencies` (`@prisma/engines`, `esbuild`, `prisma`, `unrs-resolver`)।
- **`.npmrc`:** `node-linker=isolated`, `auto-install-peers=true`, `prefer-frozen-lockfile=true`।
- **`isomorphic-dompurify` (`jsdom`) অপসারণ:** [lib/sanitize.ts](../lib/sanitize.ts) এখন zero-dependency allowlist sanitizer—ফলে install ও standalone bundle দুটোই অনেক হালকা ও দ্রুত।
- **একক lockfile (`pnpm-lock.yaml`):** পুরোনো `package-lock.json` সরিয়ে দেওয়া হয়েছে যাতে Hostinger hPanel কনফিউজ না হয়ে সরাসরি **pnpm** শনাক্ত করে।

---

## ৩. কোন ডিপ্লয় পদ্ধতি বেছে নেবেন?

### পদ্ধতি A (প্রস্তাবিত): GitHub Actions CI (`Node 24 + pnpm`) → Standalone Deploy
- GitHub Actions-এ **Node 24 + pnpm 10** দিয়ে `pnpm install --frozen-lockfile` ও `pnpm run build` চলে।
- Hostinger-এর shared hosting RAM/CPU খরচ করে `next build` চালাতে হয় না (OOM ঝুঁকি শূন্য)।
- মাত্র **~46 MB** standalone bundle rsync হয়ে `scripts/hostinger-start.mjs` দিয়ে চলে।

### পদ্ধতি B: Hostinger hPanel সরাসরি GitHub Connect (`pnpm build`)
যদি আপনি সরাসরি Hostinger-এর Node.js Web App থেকে build চালাতে চান:
1. **hPanel → Websites → Node.js Web App**-এ GitHub repo কানেক্ট করুন।
2. **Node.js Version:** `24.x` (`.nvmrc` ও `engines` থেকে অটো-সিলেক্ট হবে; না হলে dropdown থেকে `24.x` বেছে নিন)।
3. **Package Manager:** `pnpm` (`pnpm-lock.yaml` ও `packageManager` দেখে অটো-ডিটেক্ট হবে)।
4. **Install Command:** `pnpm install --frozen-lockfile`।
5. **Build Command:** `pnpm run build`।
6. **Entry / Startup File:** `scripts/hostinger-start.mjs` (standalone ব্যবহার করলে) অথবা `next start`।

> **গুরুত্বপূর্ণ সতর্কতা (Shared Hosting RAM):** `next build` (Turbopack + TypeScript check) সাধারণত **1.2–1.5 GB RAM** চায়। Hostinger Premium Shared Hosting-এ সরাসরি `pnpm build` দিলে যদি OOM / Killed এরর আসে, তাহলে সাথে সাথে **পদ্ধতি A (GitHub Actions)** ব্যবহার করুন—সেটাই সবচেয়ে দ্রুত, নির্ভরযোগ্য ও অপ্টিমাইজড।

---

## ৪. Hostinger hPanel MySQL ও Environment সেটআপ

### ৪.১ MySQL ডাটাবেস তৈরি
1. **hPanel → Databases → MySQL Databases**-এ যান।
2. নতুন Database, Username এবং Strong Password তৈরি করুন।
3. `DATABASE_URL`:
   ```text
   mysql://DB_USER:URL_ENCODED_PASSWORD@127.0.0.1:3306/DB_NAME
   ```
   > **টিপ:** Shared Hosting-এ কানেকশন বাজেট সীমিত, তাই `DATABASE_CONNECTION_LIMIT=4` রাখুন।

### ৪.২ প্রোডাকশন `.env` ফাইল তৈরি (সার্ভারে)
SSH বা hPanel File Manager দিয়ে `$HOSTINGER_APP_PATH/.env` তৈরি করুন (permission `600`):

```env
NODE_ENV=production
NEXT_PUBLIC_APP_URL=https://yourdomain.com

DATABASE_URL="mysql://DB_USER:URL_ENCODED_PASS@127.0.0.1:3306/DB_NAME"
DATABASE_CONNECTION_LIMIT=4

AUTH_SECRET="REPLACE_WITH_48_BYTE_RANDOM_SECRET"
AUTH_REFRESH_SECRET="REPLACE_WITH_DIFFERENT_48_BYTE_RANDOM_SECRET"

# Hostinger LiteSpeed reverse proxy client IP headers
TRUST_PROXY=true
TRUSTED_PROXY_HEADER=x-real-ip

# Real SMS provider (Production fails closed if left as mock)
SMS_PROVIDER=bulksmsbd
ALLOW_MOCK_SMS=false
SMS_API_KEY="YOUR_BULKSMSBD_KEY"
SMS_SENDER_ID="YOUR_SENDER_ID"

# Optional MFS merchant numbers & webhook secret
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

---

## ৫. GitHub Actions CI/CD কনফিগারেশন (পদ্ধতি A)

**GitHub Repo → Settings → Secrets and variables → Actions**-এ নিচেরগুলো যোগ করুন:

### Secrets
| Name | উদাহরণ / বিবরণ |
|---|---|
| `SSH_HOST` | Hostinger SSH Host / IP (hPanel → Advanced → SSH Access) |
| `SSH_PORT` | `65002` (Hostinger Shared Hosting ডিফল্ট পোর্ট) |
| `SSH_USER` | `u123456789` |
| `SSH_PRIVATE_KEY` | ডেপ্লয় SSH প্রাইভেট কী (`ssh-keygen -t ed25519 -C "github-hostinger"`) |
| `SSH_KNOWN_HOSTS` | `ssh-keyscan -p 65002 -H YOUR_HOST` এর আউটপুট (MITM সুরক্ষা) |
| `HOSTINGER_APP_PATH` | `/home/u123456789/domains/yourdomain.com/app` |
| `DATABASE_URL` | (ঐচ্ছিক) Remote MySQL whitelist করা থাকলে CI থেকেই migration চালাতে |

### Variables
| Name | মান |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://yourdomain.com` |
| `RUN_MIGRATIONS_OVER_SSH` | `true` (Hostinger MySQL শুধু `127.0.0.1` থেকে access দিলে) অথবা `false` |

---

## ৬. CI/CD কীভাবে কাজ করে

1. **Pull Request / Push (`ci.yml`):**
   - `pnpm/action-setup@v4` + **Node 24** (`.nvmrc`) + pnpm cache।
   - `pnpm install --frozen-lockfile` → `db:validate` → `db:generate` → `typecheck` → `eslint --max-warnings=0` → `pnpm test` → standalone `pnpm run build`।
   - আলাদা **MySQL 8.0** service job-এ সব migration `deploy`, `status`, ও `drift check` যাচাই করে।
2. **Production Deploy (`deploy.yml` on `main`):**
   - `cancel-in-progress: false` (লাইভ ফাইল কখনো অর্ধেক সিঙ্ক অবস্থায় ভাঙবে না)।
   - Quality gate পাস হলে standalone `deploy_bundle/` বানায় (jsdom/sharp/source map/unused images বাদ)।
   - প্রথমে `.staging/`-এ আপলোড করে, তারপর `.env*`, `.htaccess`, `tmp/` সুরক্ষিত রেখে live ফোল্ডারে সিঙ্ক করে।
   - `tmp/restart.txt` আপডেট করে Phusion Passenger রিস্টার্ট করে।
   - সবশেষে `/api/v1/health` URL-এ ১২ বার retry করে HTTP `200` + `"status":"ok"` নিশ্চিত করে।

> **মনে রাখবেন:** প্রথমবার বা নতুন migration যোগ করলে, যদি standalone bundle-এ `prisma` CLI না থাকে, তাহলে লোকাল মেশিন থেকে অথবা Remote MySQL whitelist করে `pnpm run db:deploy` চালিয়ে নিন।

---

## ৭. LiteSpeed `.htaccess` অপ্টিমাইজেশন

[hostinger.htaccess.example](hostinger.htaccess.example) ফাইলের নিয়মগুলো Passenger-এর auto-generated ব্লকের **নিচে** যোগ করুন (HTTPS redirect, `.env`/`.sql`/`.map` ব্লক, LiteSpeed compression ও static asset immutable cache)।

---

## ৮. সমস্যা সমাধান (Troubleshooting)

- **503 / Cold Start:** `tmp/restart.txt` আপডেট করে ১০–১৫ সেকেন্ড অপেক্ষা করুন; Hostinger hPanel → Node.js Logs দেখুন।
- **Memory Limit Exceeded:** hPanel-এ Node heap `--max-old-space-size=640` এবং `.env`-এ `DATABASE_CONNECTION_LIMIT=4` নিশ্চিত করুন।
- **Healthcheck 503 (`DATABASE_UNAVAILABLE`):** `.env`-এর `DATABASE_URL` সঠিক ও MySQL password URL-encoded কি না যাচাই করুন।
- **OTP SMS যাচ্ছে না:** প্রোডাকশনে `SMS_PROVIDER=mock` বন্ধ থাকে (fail-closed)। `SMS_PROVIDER=bulksmsbd` (বা `twilio`) ও valid API key দিন।
- **Hostinger-এ npm ব্যবহার করছে কেন?:** Git repo-তে `pnpm-lock.yaml` commit করা আছে এবং কোনো `package-lock.json` নেই কি না যাচাই করুন।
