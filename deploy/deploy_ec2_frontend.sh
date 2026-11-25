#!/usr/bin/env bash
# ==============================================================================
# BUILDCORP - DESPLIEGUE EC2 FRONTEND (EVA 4: REACT + VITE + TAILWIND + NGINX)
# ==============================================================================
# Uso:
#   VITE_API_URL="https://<api-id>.execute-api.us-east-1.amazonaws.com/prod" bash deploy/deploy_ec2_frontend.sh
# ==============================================================================

set -e

if [ -z "$VITE_API_URL" ]; then
    echo "[ERROR] Debes indicar VITE_API_URL apuntando a tu Amazon API Gateway."
    echo 'Ejemplo: VITE_API_URL="https://abc123.execute-api.us-east-1.amazonaws.com/prod" bash deploy/deploy_ec2_frontend.sh'
    exit 1
fi

echo "============================================================"
echo "   DESPLIEGUE EC2 FRONTEND - BUILDCORP (EVALUACIÓN N°4)     "
echo "============================================================"
echo "API Gateway objetivo: ${VITE_API_URL}"

sudo apt update && sudo apt install -y curl git nginx

# Instalar Node.js 20 LTS si no existe
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt install -y nodejs
fi

cd /home/ubuntu/EVA3BACK/frontend || cd "$(pwd)/frontend"

echo "VITE_API_URL=${VITE_API_URL}" > .env.production
npm ci || npm install
npm run build

# Publicar build estático en /var/www/buildcorp-frontend
sudo mkdir -p /var/www/buildcorp-frontend
sudo rm -rf /var/www/buildcorp-frontend/*
sudo cp -r dist/* /var/www/buildcorp-frontend/
sudo chown -R www-data:www-data /var/www/buildcorp-frontend

# Configurar Nginx
sudo cp ../deploy/nginx_frontend.conf /etc/nginx/sites-available/buildcorp-frontend
sudo ln -sf /etc/nginx/sites-available/buildcorp-frontend /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx
sudo systemctl enable nginx

PUBLIC_IP=$(curl -s http://checkip.amazonaws.com || echo "<IP_EC2_FRONTEND>")
echo "============================================================"
echo "  ✔ EC2 FRONTEND OPERATIVO EN: http://${PUBLIC_IP}/"
echo "============================================================"

