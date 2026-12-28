#!/usr/bin/env bash
# 🚀 unistay.uz ni yangilash: sayt serverda YIG'ILMAYDI, GitHub'da yig'ilib tekshirilgan tayyor obraz yuklab olinadi.
#
#   bash yangilash.sh            — yangilash
#   bash yangilash.sh --orqaga   — oldingi obrazga qaytish
#   bash yangilash.sh --holat    — hozir nima ishlayapti (hech narsa o'zgarmaydi)
#
# Tartib: tayyor obrazni topish va yuklab olish → zaxira → baza ko'chirmalari → almashtirish → tekshirish. Obraz
# topilmasa, yuklanmasa, zaxira olinmasa yoki ko'chirma o'tmasa, ishlab turgan saytga tegilmaydi. Yangi versiya sog'lom
# ko'tarilmasa va baza oldingi kodga mos bo'lsa, oldingi obraz o'zi qaytariladi. Yo'riqnoma: docs/unistay/UZCLOUD.md, «Yangi versiyaga o'tish».
set -Eeuo pipefail

JOY=${UNISTAY_JOY:-/root/unistay}
TARMOQ=${UNISTAY_TARMOQ:-claude/bold-hypatia-4zksoh}
OBRAZ=${UNISTAY_OBRAZ:-ghcr.io/esfandiyorr/unistay}
KUTISH=${UNISTAY_KUTISH:-240} # yangi versiya sog'lom bo'lishi uchun soniya
JOY_MB=${UNISTAY_JOY_MB:-3000} # kamida shuncha bo'sh disk
OLDINGI=unistay-app:oldingi

ayt() { printf '%s\n' "$*"; }
xato() {
  printf '\nXATO: %s\n' "$*" >&2
  exit 1
}

# .env dagi bitta sozlama. Fayl egasi va ruxsati saqlanadi, boshqa qatorlarga tegilmaydi, qiymatlar ekranga chiqmaydi.
oqi() { sed -n "s/^$1=//p" .env | tail -1 | tr -d "\"'\r"; }
g() { git -C "$JOY" "$@"; }
yoz() {
  local yangi
  yangi=$(mktemp ./.env.XXXXXX)
  cp -p .env "$yangi"
  awk -v k="$1" -v v="$2" '
    index($0, k "=") == 1 { if (!bor) print k "=" v; bor = 1; next }
    { print }
    END { if (!bor) print k "=" v }' .env > "$yangi"
  mv "$yangi" .env
}
tanla() { # obraz, yorliq
  yoz UNISTAY_IMAGE "$1"
  yoz UNISTAY_VERSION "$2"
  yoz UNISTAY_MIGRATE_PULL never # serverda hech narsa yig'ilmaydi
}

konteyner() { docker compose ps -a -q "$1" 2>/dev/null | head -1; }
ishlayotgan() { # ilova konteyneridagi obraz (ID)
  local k
  k=$(konteyner app)
  [ -n "$k" ] && docker inspect -f '{{.Image}}' "$k"
}
belgi() { docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$1" 2>/dev/null || true; }
kochirmalar() { docker run --rm --network none --entrypoint sh "$1" -c 'ls db/migrations/*.sql | wc -l' | tr -d ' '; }
baza() { docker compose exec -T db psql -U postgres -d unistay -Atc 'select max(version) from schema_migrations' < /dev/null; }

tashqaridan() { # HTTPS orqali, shu serverning o'zidan
  local d
  d=$(oqi UNISTAY_DOMAIN)
  # shellcheck disable=SC2086
  curl -sS -m 15 ${UNISTAY_CURL:-} --resolve "$d:443:127.0.0.1" "https://$d/api/health" 2>&1
}
soglom() {
  local oxiri=$((SECONDS + KUTISH)) k
  while [ $SECONDS -lt $oxiri ]; do
    k=$(konteyner app)
    if [ -n "$k" ] && [ "$(docker inspect -f '{{.State.Health.Status}}' "$k" 2>/dev/null)" = healthy ] &&
      tashqaridan | grep -q '"status":"ok"'; then
      return 0
    fi
    sleep 3
  done
  return 1
}

holat() {
  docker compose ps -a --format 'table {{.Service}}\t{{.Status}}'
  ayt "Obraz: $(oqi UNISTAY_IMAGE):$(oqi UNISTAY_VERSION)"
  ayt "Kod: $(belgi "$(ishlayotgan)" | cut -c1-7)"
  ayt "Sayt javobi: $(tashqaridan)"
}

# Oldingi obrazga qaytish. Eski kod yangi bazani tanimaydi, shuning uchun baza oldinga ketgan bo'lsa qaytarilmaydi.
qaytar() {
  docker image inspect "$OLDINGI" > /dev/null 2>&1 || { ayt 'Oldingi obraz bu serverda yo‘q.'; return 1; }
  local eski hozir
  eski=$(kochirmalar "$OLDINGI")
  hozir=$(baza)
  if [ "$eski" != "$hozir" ]; then
    ayt "Baza $hozir-ko‘chirmada, oldingi kod esa $eski tasini biladi. O‘zi qaytarib bo‘lmaydi: UZCLOUD.md, «Orqaga qaytish»."
    return 1
  fi
  tanla "${OLDINGI%:*}" "${OLDINGI#*:}"
  docker compose up -d || return 1
  soglom
}

yangila() {
  local ENV_ESKI=./.env.eski
  local maqsad c nomzod='' yuklash joy eski_id oldingi_id

  ayt '1/5. Yangi kod va uning tayyor obrazi qidirilyapti…'
  g fetch -q origin "$TARMOQ" || xato 'GitHub’ga ulanib bo‘lmadi. Sayt o‘zgarmadi.'
  maqsad=$(g rev-parse FETCH_HEAD)

  joy=$(df -Pm "$(docker info -f '{{.DockerRootDir}}')" | awk 'NR == 2 { print $4 }')
  [ "$joy" -ge "$JOY_MB" ] || xato "Diskda joy kam: $joy MB (kamida $JOY_MB MB kerak). Sayt o‘zgarmadi."

  # Obraz har commit uchun yig'ilmaydi (masalan, faqat hujjat o'zgarsa). Shuning uchun obrazga tushadigan fayllari
  # aynan bir xil bo'lgan eng yaqin commit ham mos keladi. Boshqacha bo'lsa — eski obraz jimgina qo'yilmaydi.
  for c in $(g rev-list -30 "$maqsad"); do
    g diff --quiet "$c" "$maqsad" -- studyquest _reyting-manba ':(glob)*.html' ':(glob)*.js' ':(glob)*.css' ':(glob)*.png' ':(glob)*.webmanifest' fayllar \
      deploy/uzcloud/Dockerfile deploy/uzcloud/Dockerfile.dockerignore ':!studyquest/tests' || break
    if yuklash=$(docker pull -q "$OBRAZ:$c" 2>&1); then
      nomzod=$c
      break
    fi
  done
  if [ -z "$nomzod" ]; then
    ayt "$yuklash" | tail -2
    xato "${maqsad:0:7} uchun tayyor obraz yuklab olinmadi. GitHub uni hali yig‘ayotgan bo‘lishi mumkin (30–40 daqiqa), yoki obraz hali «Public» qilinmagan. Sayt o‘zgarmadi."
  fi
  [ "$(belgi "$OBRAZ:$nomzod")" = "$nomzod" ] || xato 'Obraz ichidagi belgi commit bilan mos emas. Sayt o‘zgarmadi.'
  ayt "     tayyor: ${nomzod:0:7}"

  eski_id=$(ishlayotgan) || xato 'Ishlab turgan ilova topilmadi (docker compose ps).'
  if [ "$eski_id" = "$(docker image inspect -f '{{.Id}}' "$OBRAZ:$nomzod")" ]; then
    g checkout -q -B "$TARMOQ" "$maqsad" || xato 'Kod almashtirilmadi (git).'
    ayt 'Sayt allaqachon shu versiyada.'
    holat
    ayt TUGADI
    return 0
  fi

  ayt '2/5. Zaxira olinyapti…'
  docker compose exec -T worker node scripts/unistay-backup.mjs run < /dev/null || xato 'Zaxira olinmadi. Sayt o‘zgarmadi.'

  ayt '3/5. Hozirgi versiya qaytish uchun saqlanyapti…'
  oldingi_id=$(docker image inspect -f '{{.Id}}' "$OLDINGI" 2>/dev/null || true)
  docker tag "$eski_id" "$OLDINGI"

  ayt '4/5. Yangi versiya qo‘yilyapti…'
  g checkout -q -B "$TARMOQ" "$maqsad" || xato 'Serverdagi fayllar qo‘lda o‘zgartirilgan (yuqoridagi ro‘yxat). Sayt o‘zgarmadi.'
  cp -p .env "$ENV_ESKI"
  tanla "$OBRAZ" "$nomzod"
  # ko'chirma alohida va avval: xato bersa, eski ilova to'xtamasdan ishlayveradi
  if ! docker compose run --rm migrate < /dev/null; then
    mv "$ENV_ESKI" .env
    xato 'Baza ko‘chirmasi o‘tmadi. Sayt oldingi versiyada ISHLAYAPTI. Shu ekranni Claude’ga yuboring.'
  fi
  rm -f "$ENV_ESKI"
  if docker compose up -d && ayt '5/5. Tekshirilyapti…' && soglom; then
    # faqat o'zimizning eski obrazlar: yangisi va bitta oldingisi qoladi
    docker images --format '{{.Repository}}:{{.Tag}}' "$OBRAZ" | grep -vx "$OBRAZ:$nomzod" | xargs -r docker rmi > /dev/null 2>&1 || true
    [ -z "$oldingi_id" ] || [ "$oldingi_id" = "$eski_id" ] || docker rmi "$oldingi_id" > /dev/null 2>&1 || true
    holat
    ayt "YANGILANDI: ${nomzod:0:7}"
    return 0
  fi

  ayt 'Yangi versiya ishga tushmadi. Jurnalning oxiri:'
  docker compose logs --no-color --tail=15 migrate app 2>&1 | tail -30 || true
  if qaytar; then
    holat
    xato 'Yangi versiya qo‘yilmadi, oldingisi QAYTARILDI va ishlayapti.'
  fi
  holat
  xato 'Yangi versiya ishga tushmadi va oldingisi o‘zi qaytmadi. Shu ekranni Claude’ga yuboring.'
}

main() {
  cd "$JOY/deploy/uzcloud" 2>/dev/null || xato "$JOY/deploy/uzcloud papkasi yo‘q."
  [ -f .env ] || xato '.env topilmadi.'
  exec 9> "${TMPDIR:-/tmp}/unistay-yangilash.lock"
  flock -n 9 || xato 'Yangilash boshqa oynada ketyapti.'
  case "${1:-}" in
    '') yangila ;;
    --holat) holat ;;
    --orqaga)
      if qaytar; then
        holat
        ayt 'QAYTARILDI'
      else
        xato 'Qaytarilmadi.'
      fi
      ;;
    *) xato "Noma'lum buyruq: $1" ;;
  esac
}
main "$@"
