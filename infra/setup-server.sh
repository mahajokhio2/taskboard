#!/usr/bin/env bash
# One-time setup for a fresh Ubuntu server (written for the free Google Cloud e2-micro).
# Run on the server:  bash setup-server.sh
# Safe to run twice: each step checks whether it has already been done.
set -euo pipefail

# 1. Swap file. The e2-micro has only 1 GB of RAM. A 2 GB swap file gives the system somewhere
#    to put rarely used memory, so a brief spike (for example a database migration) doesn't
#    get a container killed. "swappiness=10" tells Linux to use it only when it really must.
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
  echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-swappiness.conf
  sudo sysctl -p /etc/sysctl.d/99-swappiness.conf
fi

# 2. Docker (Engine + Compose plugin), from Docker's official install script.
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
  echo "Docker installed. Log out and back in so you can run docker without sudo."
fi

# 3. Keep container logs from filling the 30 GB disk.
if [ ! -f /etc/docker/daemon.json ]; then
  echo '{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }' | sudo tee /etc/docker/daemon.json
  sudo systemctl restart docker
fi

# 4. App folder. The pipeline copies the compose files and deploy.sh here; you create .env.
mkdir -p ~/taskboard
free -h
echo "Done. Next: create ~/taskboard/.env (see docs/DEPLOYMENT.md)."
