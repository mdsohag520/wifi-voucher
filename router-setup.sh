sh <<'SETUP'
set -e
# 1) openNDS
if command -v apk >/dev/null; then apk update && apk add opennds
else opkg update && opkg install opennds; fi
# 2) voucher script (openNDS community)
wget -O /tmp/theme_voucher.sh https://raw.githubusercontent.com/openNDS/openNDS/master/community/themespec/theme_voucher/theme_voucher.sh
cp /tmp/theme_voucher.sh /usr/lib/opennds/theme_voucher.sh
chmod 744 /usr/lib/opennds/theme_voucher.sh
# 3) design
C=/etc/opennds/htdocs/splash.css
[ -f $C ] && [ ! -f $C.orig ] && cp $C $C.orig
cat > $C <<'CSS'
*{box-sizing:border-box}
body{margin:0;padding:14px;min-height:100vh;font-family:system-ui,sans-serif;color:#1f2a37;background:linear-gradient(160deg,#eef6ff,#dcecfb);text-align:center}
.offset,.insert{max-width:420px;margin:0 auto}
.insert{background:#fff;border-radius:22px;padding:20px;box-shadow:0 8px 28px rgba(20,100,170,.15)}
big-red,med-blue,h1,h2,h3{display:block;color:#0b6aa8;font-weight:700;font-size:1.25rem;margin:8px 0}
input,select{width:100%;max-width:100%;padding:13px;margin:6px 0;font-size:1.05rem;border:1px solid #c5dcef;border-radius:14px;text-align:center}
input[type=checkbox]{width:auto}
input[type=submit],input[type=button],button{width:100%;border:0;border-radius:999px;padding:13px;color:#fff;font-weight:700;background:linear-gradient(135deg,#1c9be0,#0b6aa8)}
hr{border:0;border-top:1px solid #e3eef8}
img{max-width:72px;height:auto;border-radius:14px}
a{color:#0b6aa8}
CSS
# 4) switch on
uci set opennds.@opennds[0].login_option_enabled='3'
uci set opennds.@opennds[0].themespec_path='/usr/lib/opennds/theme_voucher.sh'
uci commit opennds
# 5) keep vouchers after reboot
mkdir -p /tmp/ndslog
touch /etc/crontabs/root
grep -q vouchers.bak /etc/crontabs/root || echo '*/10 * * * * [ -s /tmp/ndslog/vouchers.txt ] && ! cmp -s /tmp/ndslog/vouchers.txt /etc/vouchers.bak && cp /tmp/ndslog/vouchers.txt /etc/vouchers.bak' >> /etc/crontabs/root
grep -q vouchers.bak /etc/rc.local || sed -i '/^exit 0/i mkdir -p /tmp/ndslog; [ -f /etc/vouchers.bak ] \&\& cp /etc/vouchers.bak /tmp/ndslog/vouchers.txt' /etc/rc.local
/etc/init.d/cron enable
/etc/init.d/cron restart
/etc/init.d/opennds restart
echo "DONE"
SETUP
