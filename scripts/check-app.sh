#!/usr/bin/env bash
# Builds the Home Assistant app (homescape/) and checks that it starts, stays up and answers Home Assistant's ingress
# proxy, and nobody else. Needs Docker; CI runs it on Intel/AMD and ARM. The container gets the network of Home
# Assistant's apps, because nginx.conf only lets the proxy's address in.
set -euo pipefail
cd "$(dirname "$0")/.."

name=homescape-app-check
proxy=172.30.32.2
cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup

docker build --pull --tag "$name" homescape
docker network create --subnet 172.30.32.0/23 "$name" >/dev/null
docker run --detach --name "$name" --network "$name" --ip 172.30.33.2 "$name" >/dev/null

fail() {
  echo "FAIL $1"
  echo "--- app log"
  docker logs "$name" 2>&1
  exit 1
}
# HTTP status of a page, asked for from the given address
status() {
  docker run --rm --network "$name" --ip "$1" --entrypoint curl "$name" \
    --silent --output /dev/null --write-out '%{http_code}' --max-time 5 "http://172.30.33.2:8099$2" || true
}

for _ in $(seq 20); do
  [ "$(status "$proxy" /)" = 200 ] && break
  sleep 1
done
[ "$(status "$proxy" /)" = 200 ] || fail "the app does not answer the ingress proxy"
echo "PASS the app answers the ingress proxy"
[ "$(status 172.30.32.9 /)" = 403 ] || fail "the app answers other addresses too"
echo "PASS other addresses are refused"
sleep 10
[ "$(docker inspect --format '{{.State.Running}}' "$name")" = true ] || fail "the app stopped by itself"
echo "PASS the app stays up"
docker logs "$name" 2>&1 | grep -q 'access forbidden by rule' || fail "errors of the web server are not in the app log"
echo "PASS errors of the web server are in the app log"
