#!/usr/bin/env bash
# Public demo on one AWS Lightsail instance (decision D32). Runs on your machine. The AWS
# account is always named explicitly (DEMO_AWS_PROFILE); the default profile is never
# used, and `create` asks you to type the account id. The server runs the published
# images with the same docker-compose.yml as local, plus deploy/docker-compose.demo.yml.
#
#   deploy/demo.sh create          create the instance, static IP and firewall, then deploy
#   deploy/demo.sh update [ref]    deploy a git tag or branch (default: the latest v* tag)
#   deploy/demo.sh reset           put the content back to the seed now
#   deploy/demo.sh status          URLs and container status
#   deploy/demo.sh ssh             open a shell on the server
#   deploy/demo.sh destroy         delete the instance and release the static IP
#
# Settings (environment): DEMO_AWS_PROFILE (required), DEMO_NAME (dx-demo), DEMO_REGION
# (the profile's region, else us-east-1), DEMO_BUNDLE (medium_3_0: 4 GB, 2 vCPU),
# DEMO_KEY (~/.ssh/dx-demo).
#   DEMO_AWS_PROFILE=personal deploy/demo.sh create
set -euo pipefail
cd "$(dirname "$0")/.."

PROFILE="${DEMO_AWS_PROFILE:?Set DEMO_AWS_PROFILE to the AWS CLI profile of the account to use}"
export AWS_PROFILE="$PROFILE"
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
NAME="${DEMO_NAME:-dx-demo}"
REGION="${DEMO_REGION:-$(aws configure get region 2>/dev/null || true)}"
REGION="${REGION:-us-east-1}"
BUNDLE="${DEMO_BUNDLE:-medium_3_0}"
KEY="${DEMO_KEY:-$HOME/.ssh/dx-demo}"
REPO_URL="https://github.com/carcruz/dx-content-platform.git"
REMOTE_DIR="dx-content-platform"

ls_() { aws lightsail --region "$REGION" "$@"; }
log() { printf '\033[1m%s\033[0m\n' "$*"; }

ip() { ls_ get-static-ip --static-ip-name "$NAME-ip" --query staticIp.ipAddress --output text; }
host() { echo "$(ip | tr . -).sslip.io"; }
remote() {
  ssh -i "$KEY" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 "ubuntu@$(ip)" "$@"
}

latest_tag() { git tag --list 'v*' --sort=-v:refname | head -1; }

account() { aws sts get-caller-identity --query Account --output text; }

# Lightsail names must be unique across resource types, hence the -key and -ip suffixes.
create() {
  local acct
  acct="$(account)" || { echo "AWS profile '$PROFILE' has no working credentials."; exit 1; }
  log "About to create a Lightsail instance ($BUNDLE) in account $acct, profile $PROFILE, $REGION"
  read -r -p "Type the account id to confirm: " answer
  [[ "$answer" == "$acct" ]] || { echo "Cancelled."; exit 1; }
  if [[ ! -f "$KEY" ]]; then
    log "Creating SSH key $KEY"
    ssh-keygen -t ed25519 -N '' -C "$NAME" -f "$KEY" >/dev/null
  fi
  if ! ls_ get-key-pair --key-pair-name "$NAME-key" >/dev/null 2>&1; then
    ls_ import-key-pair --key-pair-name "$NAME-key" --public-key-base64 "$(cat "$KEY.pub")" >/dev/null
  fi

  log "Creating instance $NAME ($BUNDLE, Ubuntu 24.04, $REGION)"
  ls_ create-instances --instance-names "$NAME" --availability-zone "${REGION}a" \
    --blueprint-id ubuntu_24_04 --bundle-id "$BUNDLE" --key-pair-name "$NAME-key" >/dev/null
  until [[ "$(ls_ get-instance-state --instance-name "$NAME" --query state.name --output text)" == running ]]; do
    sleep 5
  done

  log "Static IP and firewall"
  ls_ allocate-static-ip --static-ip-name "$NAME-ip" >/dev/null
  ls_ attach-static-ip --static-ip-name "$NAME-ip" --instance-name "$NAME" >/dev/null
  # Web open to all; SSH only from this machine's current address.
  local me
  me="$(curl -fsS https://checkip.amazonaws.com)/32"
  ls_ put-instance-public-ports --instance-name "$NAME" --port-infos \
    "fromPort=80,toPort=80,protocol=tcp" \
    "fromPort=443,toPort=443,protocol=tcp" \
    "fromPort=22,toPort=22,protocol=tcp,cidrs=$me" >/dev/null

  log "Waiting for SSH on $(ip)"
  until remote 'test -f /var/lib/cloud/instance/boot-finished' 2>/dev/null; do
    sleep 10
  done
  log "Installing Docker"
  remote 'command -v docker >/dev/null' || remote 'sudo bash -s' < deploy/setup-host.sh
  update "${1:-$(latest_tag)}"
}

update() {
  local ref="${1:-$(latest_tag)}" tag
  # Release tags have images of the same name; branches use the `main` images.
  if [[ "$ref" == v* ]]; then tag="$ref"; else tag=main; fi
  log "Deploying $ref (images $tag) to https://$(host)"
  remote bash -s -- "$REPO_URL" "$REMOTE_DIR" "$ref" "$(host)" "$tag" <<'REMOTE'
set -euo pipefail
repo="$1" dir="$2" ref="$3" host="$4" tag="$5"
[[ -d "$dir" ]] || git clone -q "$repo" "$dir"
cd "$dir"
git fetch -q --tags origin
git checkout -q "$ref"
git pull -q --ff-only 2>/dev/null || true
deploy/server-env.sh "$host" "$tag"
docker compose pull -q
docker compose up -d --wait --remove-orphans
# Nightly content reset at 03:00 UTC.
line="0 3 * * * cd $PWD && deploy/reset-content.sh >> $HOME/reset-content.log 2>&1"
( crontab -l 2>/dev/null | grep -v reset-content.sh || true; echo "$line" ) | crontab -
docker image prune -f >/dev/null
REMOTE
  status
}

status() {
  local h
  h="$(host)"
  remote "cd $REMOTE_DIR && docker compose ps --format '{{.Service}}: {{.Status}}'"
  cat <<EOF

  Site          https://$h
  API reference https://$h/api-docs
  Grafana       https://grafana.$h  (read-only)
  Logins        reader / reader-demo, editor / editor-demo (content resets nightly, 03:00 UTC)
EOF
}

destroy() {
  log "Deleting instance $NAME and static IP $NAME-ip in $REGION, account $(account) ($PROFILE)"
  read -r -p "Type the instance name to confirm: " answer
  [[ "$answer" == "$NAME" ]] || { echo "Cancelled."; exit 1; }
  ls_ release-static-ip --static-ip-name "$NAME-ip" >/dev/null || true
  ls_ delete-instance --instance-name "$NAME" >/dev/null
  ls_ delete-key-pair --key-pair-name "$NAME-key" >/dev/null || true
  echo "Deleted. The local key $KEY is kept."
}

case "${1:-}" in
  create) create "${2:-}" ;;
  update) update "${2:-}" ;;
  reset) remote "cd $REMOTE_DIR && deploy/reset-content.sh" ;;
  status) status ;;
  ssh) remote ;;
  destroy) destroy ;;
  *) sed -n '2,19p' "$0"; exit 1 ;;
esac
