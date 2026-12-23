# Hostinger Premium Shared Web Hosting — A-to-Z Deployment Guide

এই গাইডটি **Hostinger Premium Shared Web Hosting** (LiteSpeed + Phusion Passenger Node.js App Manager + Shared MySQL)-এ **Vittimul MCQ** নিরাপদে ডিপ্লয় ও CI/CD চালু করার সম্পূর্ণ ধাপ।

---

## ১. ডিপ্লয়ের আগে জরুরি সিকিউরিটি কাজ (Local Terminal)

`.env` ফাইলটি বর্তমানে Git history-তে ট্র্যাক করা আছে। ডিপ্লয়ের আগে অবশ্যই নিচের কাজগুলো **নিজের লোকাল টার্মিনালে** করুন:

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
- (ঐচ্ছিক) যদি পুরোনো commit থেকেও `.env` মুছে ফেলতে চান, তাহলে `git filter-repo --path .env --invert-paths` ব্যবহার করুন।

---

## ২. Hostinger hPanel সেটআপ

### ২.১ MySQL ডাটাবেস তৈরি
1. **hPanel → Databases → MySQL Databases**-এ যান।
2. নতুন Database, Username এবং Strong Password তৈরি করুন।
3. `DATABASE_URL` হবে:
   ```text
   mysql://DB_USER:URL_ENCODED_PASSWORD@127.0.0.1:3306/DB_NAME
   ```
   > **টিপ:** Shared Hosting-এ কানেকশন বাজেট সীমিত, তাই `DATABASE_CONNECTION_LIMIT=4` সেট করুন।

### ২.২ Node.js App তৈরি (Passenger)
1. **hPanel → Advanced → Node.js** (বা Websites → Manage → Node.js Apps)-এ যান।
2. **Node.js Version:** `22.x` নির্বাচন করুন।
3. **Application Mode:** `Production`।
4. **Application Root:** যেমন `domains/yourdomain.com/app` (এটিই হবে `HOSTINGER_APP_PATH`)।
5. **Application Startup File:** `scripts/hostinger-start.mjs`।
6. **Node Options (Memory Cap):** `--max-old-space-size=640` (shared hosting OOM এড়াতে)।

### ২.৩ প্রোডাকশন `.env` ফাইল তৈরি (সার্ভারে)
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

# Optional distributed rate-limiter (recommended for multi-restart reliability)
UPSTASH_REDIS_REST_URL=""
UPSTASH_REDIS_REST_TOKEN=""

# Optional Gemini API key for live AI Tutor replies
AI_TUTOR_API_KEY=""
AI_TUTOR_MODEL="gemini-2.5-flash"
```

---

## ৩. GitHub Actions CI/CD কনফিগারেশন

**GitHub Repo → Settings → Secrets and variables → Actions**-এ গিয়ে নিচের Secrets/Variables যোগ করুন:

### Secrets
| Name | উদাহরণ / বিবরণ |
|---|---|
| `SSH_HOST` | Hostinger SSH Host / IP (hPanel → Advanced → SSH Access) |
| `SSH_PORT` | `65002` (Hostinger Shared Hosting ডিফল্ট পোর্ট) |
| `SSH_USER` | `u123456789` |
| `SSH_PRIVATE_KEY` | ডেপ্লয় SSH প্রাইভেট কী (`ssh-keygen -t ed25519 -C "github-hostinger"`) |
| `SSH_KNOWN_HOSTS` | `ssh-keyscan -p 65002 -H YOUR_HOST` এর আউটপুট (MITM সুরক্ষা) |
| `HOSTINGER_APP_PATH` | `/home/u123456789/domains/yourdomain.com/app` |
| `DATABASE_URL` | (ঐচ্ছিক) Remote MySQL allowed থাকলে CI থেকেই migration চালাতে |

### Variables
| Name | মান |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://yourdomain.com` |
| `RUN_MIGRATIONS_OVER_SSH` | `true` (Hostinger MySQL শুধু `127.0.0.1` থেকে access দিলে) অথবা `false` |

---

## ৪. CI/CD কীভাবে কাজ করে

1. **Pull Request / Push (`ci.yml`):**
   - `npm ci` → `db:validate` → `db:generate` → `typecheck` → `eslint --max-warnings=0` → `vitest run` → standalone `next build`।
   - আলাদা **MySQL 8.0 service** job-এ সব migration `deploy`, `status`, এবং `migrate diff --exit-code` যাচাই করে।
2. **Production Deploy (`deploy.yml` on `main`):**
   - `cancel-in-progress: false` (লাইভ ফাইল কখনো অর্ধেক সিঙ্ক অবস্থায় ভাঙবে না)।
   - Quality gate পাস হলে standalone `deploy_bundle/` বানায় (jsdom/sharp বাদ, source map বাদ, unused images বাদ — ছোট bundle)।
   - প্রথমে `.staging/`-এ আপলোড করে, তারপর `.env*`, `.htaccess`, `tmp/` সুরক্ষিত রেখে live ফোল্ডারে সিঙ্ক করে।
   - প্রয়োজন অনুযায়ী Prisma migration চালায়।
   - `tmp/restart.txt` আপডেট করে Phusion Passenger রিস্টার্ট করে।
   - সবশেষে `https://yourdomain.com/api/v1/health` URL-এ ১২ বার retry করে HTTP `200` + `"status":"ok"` নিশ্চিত করে।

> **মনে রাখবেন (Shared Hosting Limitation):** প্রথমবার বা যেসব নতুন migration যুক্ত করবেন, যদি standalone bundle-এ `prisma` CLI বাদ থাকে, তবে নিজের লোকাল পিসি থেকে অথবা Hostinger Remote MySQL whitelist চালু করে `npm run db:deploy` চালিয়ে নিন।

---

## ৫. LiteSpeed `.htaccess` অপ্টিমাইজেশন

[hostinger.htaccess.example](hostinger.htaccess.example) ফাইলের নিয়মগুলো Passenger-এর auto-generated ব্লকের **নিচে** যোগ করুন। এতে:
- HTTPS redirect হবে
- `.env`, `.sql`, `.map` ডাইরেক্ট অ্যাক্সেস ব্লক হবে
- LiteSpeed gzip/brotli ও static asset cache চালু হবে

---

## ৬. সমস্যা সমাধান (Troubleshooting)

- **503 / Cold Start:** `tmp/restart.txt` আপডেট করে ১০–১৫ সেকেন্ড অপেক্ষা করুন; Hostinger hPanel → Node.js Logs দেখুন।
- **Memory Limit Exceeded:** hPanel-এ Node heap `--max-old-space-size=640` এবং `.env`-এ `DATABASE_CONNECTION_LIMIT=4` আছে কি না নিশ্চিত করুন।
- **Healthcheck 503 (`DATABASE_UNAVAILABLE`):** `.env`-এর `DATABASE_URL` সঠিক কি না এবং MySQL password URL-encoded কি না যাচাই করুন।
- **OTP SMS যাচ্ছে না:** প্রোডাকশনে `SMS_PROVIDER=mock` বন্ধ থাকে (fail-closed)। `SMS_PROVIDER=bulksmsbd` (বা `twilio`) ও valid API key দিন।
