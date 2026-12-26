সেটআপ
1. supabase.com-এ ফ্রি প্রজেক্ট খুলুন। SQL Editor-এ schema.sql পুরোটা পেস্ট করে Run করুন (একবার)।
2. config.js-এ Project URL ও anon/publishable key বসান।
3. পুরো ফোল্ডার HTTPS হোস্টিংয়ে দিন (যেমন Netlify Drop বা Cloudflare Pages)।
4. অ্যাপে নিজে সাইনআপ করুন, তারপর SQL Editor-এ:
   update public.profiles set role='superadmin' where email='আপনার@ইমেইল';
5. রাউটার যোগ করুন, অ্যাডমিনকে সাইনআপ করিয়ে তার ইমেইল দিয়ে অ্যাডমিন দিন।
6. প্রতিটি রাউটারে: আগে router-setup.sh চালান। তারপর
   opkg install curl        (নতুন OpenWrt হলে: apk add curl)
   router-sync.sh-এ URL, KEY, রাউটারের TOKEN বসিয়ে /usr/bin/router-sync.sh হিসেবে রাখুন
   chmod 700 /usr/bin/router-sync.sh
   echo '* * * * * /usr/bin/router-sync.sh' >> /etc/crontabs/root
   /etc/init.d/cron restart
