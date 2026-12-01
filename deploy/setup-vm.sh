#!/bin/bash
# One-time setup of the Azure VM. Run as root: sudo bash setup-vm.sh  (expects /tmp/bot.tgz)
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

timedatectl set-timezone Asia/Kolkata

# 2 GB swap as a safety net for Chrome on a 2 GB VM
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update -q
apt-get install -y -q curl ca-certificates gnupg fonts-noto-color-emoji

# Node.js 22 LTS
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi

# Google Chrome (headless, used by WhatsApp Web)
if ! command -v google-chrome-stable >/dev/null; then
  curl -fsSL -o /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  apt-get install -y -q /tmp/chrome.deb
fi

# App
mkdir -p /opt/whatsapp-bot
tar -xzf /tmp/bot.tgz -C /opt/whatsapp-bot
sed -i 's/\r$//' /opt/whatsapp-bot/deploy/*.sh /opt/whatsapp-bot/.env /opt/whatsapp-bot/deploy/*.service
chmod +x /opt/whatsapp-bot/deploy/*.sh
touch /opt/whatsapp-bot/STAY_ON # maintenance mode until setup and linking are done
chown -R azureuser:azureuser /opt/whatsapp-bot
cd /opt/whatsapp-bot
sudo -u azureuser env PUPPETEER_SKIP_DOWNLOAD=1 npm ci --omit=dev --no-audit --no-fund

cp deploy/whatsapp-bot.service /etc/systemd/system/whatsapp-bot.service
systemctl daemon-reload
systemctl enable whatsapp-bot.service

echo "SETUP DONE: node $(node -v), $(google-chrome-stable --version)"
