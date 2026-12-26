#!/bin/sh
# আগে router-setup.sh চালান। নিচের ৩টি মান বসান।
URL="https://YOUR-PROJECT.supabase.co"
KEY="YOUR-ANON-PUBLIC-KEY"
TOKEN="ROUTER-TOKEN"
F=/tmp/ndslog/vouchers.txt
mkdir -p /tmp/ndslog; touch $F
call() { curl -fsS -m 20 -X POST "$URL/rest/v1/rpc/$1" -H "apikey: $KEY" -H "Content-Type: application/json" -d "$2"; }

NEW=$(call router_pull "{\"p_token\":\"$TOKEN\"}" | jsonfilter -e '@.v')
if [ -n "$NEW" ]; then
  CODES=""
  for line in $NEW; do
    code=${line%%,*}
    grep -q "^$code," $F || echo "$line" >> $F
    CODES="$CODES${CODES:+,}$code"
  done
  cp $F /etc/vouchers.bak
  call router_ack "{\"p_token\":\"$TOKEN\",\"p_codes\":\"$CODES\"}" >/dev/null
fi
USED=$(awk -F, '$7+0>0{print $1}' $F | tr '\n' ',')
[ -n "$USED" ] && call router_used "{\"p_token\":\"$TOKEN\",\"p_codes\":\"${USED%,}\"}" >/dev/null
