#!/bin/bash
# One-off host setup for the demo instance (decision D32), run as root over SSH by
# deploy/demo.sh create. Not passed as Lightsail user data: Lightsail prepends its own
# launch script, so the shebang is ignored and the script would run under sh.
# Installs Docker Engine and the Compose plugin from Docker's apt repository (Ubuntu's own
# compose package is too old for `!reset` in deploy/docker-compose.demo.yml), adds swap
# as a safety margin, and lets the ubuntu user run docker.
set -euxo pipefail
export DEBIAN_FRONTEND=noninteractive

fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

apt-get update
apt-get install -y ca-certificates curl git
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
usermod -aG docker ubuntu
systemctl enable --now docker
