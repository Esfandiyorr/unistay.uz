#!/usr/bin/env bash
# 🧪 Tayyor obrazni nashrdan oldin sinash: bo'sh baza → migratsiya → ilova va ishchi → /api/health.
#   bash deploy/uzcloud/obraz-sinovi.sh <obraz>:<yorliq>
# Alohida «unistay-sinov» loyihasida, o'z hajmlari va tasodifiy parollari bilan ishlaydi. Oxirida faqat o'zinikini o'chiradi.
set -Eeuo pipefail
OBRAZ=${1:?obraz ko‘rsatilmagan}
cd "$(dirname "$0")"
ENVF=$(mktemp)
T() { openssl rand -hex 32; }
cat > "$ENVF" <<X
UNISTAY_DOMAIN=sinov.example.uz
ACME_EMAIL=sinov@example.uz
POSTGRES_PASSWORD=$(T)
UNISTAY_OWNER_PASSWORD=$(T)
UNISTAY_APP_PASSWORD=$(T)
PLATFORM_ACCESS_SECRET=$(T)
UNISTAY_IMAGE=${OBRAZ%:*}
UNISTAY_VERSION=${OBRAZ##*:}
UNISTAY_MIGRATE_PULL=never
X
dc() { docker compose -p unistay-sinov --env-file "$ENVF" -f compose.yaml "$@"; }
tugat() {
  s=$?
  [ $s = 0 ] || dc logs --no-color --tail=40 || true
  dc down -v --remove-orphans > /dev/null 2>&1 || true
  rm -f "$ENVF"
  exit $s
}
trap tugat EXIT

dc up -d --wait --wait-timeout 180 db app worker
javob=$(dc exec -T app node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>r.text()).then(t=>console.log(t))" < /dev/null)
echo "$javob"
grep -q '"status":"ok"' <<< "$javob"
fayl=$(dc exec -T app sh -c 'ls db/migrations/*.sql | wc -l' < /dev/null | tr -d ' ')
baza=$(dc exec -T db psql -U postgres -d unistay -Atc 'select count(*) from schema_migrations' < /dev/null)
[ "$fayl" = "$baza" ] || { echo "Migratsiyalar mos emas: fayl $fayl, baza $baza"; exit 1; }
# asosiy sahifa va uning uslubi haqiqatan beriladi
dc exec -T app node -e "
  (async () => {
    const h = await (await fetch('http://127.0.0.1:3000/')).text();
    const css = /\/_next\/static\/[^\"]+\.css/.exec(h);
    if (!css) throw new Error('sahifada uslub yo‘q');
    const r = await fetch('http://127.0.0.1:3000' + css[0]);
    if (!r.ok) throw new Error('uslub: ' + r.status);
    console.log('sahifa va uslub joyida');
  })().catch((e) => { console.error(e.message); process.exit(1); });
" < /dev/null
echo "OBRAZ SOG‘LOM: $baza ta ko‘chirma"
