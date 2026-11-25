#!/usr/bin/env bash
# ==============================================================================
# BUILDCORP - DESPLIEGUE EC2 BACKEND (EVA 4: DRF + JWT + RDS + S3 + NGINX)
# ==============================================================================
# Arquitectura distribuida:
#   - Esta EC2 ejecuta ÚNICAMENTE el Backend Django REST Framework + Gunicorn + Nginx.
#   - La base de datos PostgreSQL corre en Amazon RDS (instancia separada con TLS).
#   - Los archivos estáticos y media se almacenan en Amazon S3 (SSE-S3 / SSE-KMS).
# ==============================================================================

set -e

echo "============================================================"
echo "   DESPLIEGUE EC2 BACKEND - BUILDCORP (EVALUACIÓN N°4)      "
echo "============================================================"

# 1. Actualizar sistema y configurar swap de 1GB para instancias t2.micro / t3.micro
sudo apt update && sudo apt upgrade -y

if [ ! -f /swapfile ]; then
    sudo fallocate -l 1G /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=1024
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile
    sudo swapon /swapfile
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

# 2. Instalar dependencias (SIN servidor PostgreSQL local; solo cliente psql para pruebas)
sudo apt install -y python3 python3-pip python3-venv \
    postgresql-client libpq-dev nginx git curl

# 3. Configurar entorno virtual e instalar dependencias Python
cd /home/ubuntu/EVA3BACK || cd "$(pwd)"

if [ ! -d "venv" ]; then
    python3 -m venv venv
fi

source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt

# 4. Verificar existencia de .env (nunca hardcodear credenciales en scripts)
if [ ! -f ".env" ]; then
    cp .env.example .env
    echo ""
    echo "[ATENCIÓN] Se creó .env desde .env.example."
    echo "Edita .env con los datos reales de RDS, S3, SECRET_KEY y CORS antes de continuar:"
    echo "  nano .env"
    echo "Luego vuelve a ejecutar este script."
    exit 1
fi

# 5. Migraciones sobre Amazon RDS PostgreSQL, estáticos hacia S3/local y datos iniciales
echo "==> Ejecutando migraciones sobre Amazon RDS PostgreSQL..."
python manage.py migrate
echo "==> Recopilando archivos estáticos (S3 si USE_S3=True)..."
python manage.py collectstatic --noinput
echo "==> Verificando/cargando datos iniciales..."
python manage.py seed_data
echo "==> Verificando hashing seguro de contraseñas..."
python manage.py verificar_hashes

# 6. Permisos de directorios
sudo chmod 755 /home/ubuntu
mkdir -p /home/ubuntu/EVA3BACK/media /home/ubuntu/EVA3BACK/staticfiles
sudo chown -R ubuntu:www-data /home/ubuntu/EVA3BACK/media /home/ubuntu/EVA3BACK/staticfiles
sudo chmod -R 775 /home/ubuntu/EVA3BACK/media /home/ubuntu/EVA3BACK/staticfiles

# 7. Configurar Gunicorn (Systemd) y Nginx con cabeceras de seguridad
sudo cp deploy/buildcorp.service /etc/systemd/system/buildcorp.service
sudo systemctl daemon-reload
sudo systemctl restart buildcorp
sudo systemctl enable buildcorp

sudo cp deploy/nginx_buildcorp.conf /etc/nginx/sites-available/buildcorp
sudo ln -sf /etc/nginx/sites-available/buildcorp /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx
sudo systemctl enable nginx

PUBLIC_IP=$(curl -s http://checkip.amazonaws.com || echo "<IP_EC2_BACKEND>")
echo "============================================================"
echo "  ✔ EC2 BACKEND OPERATIVO EN: http://${PUBLIC_IP}/api/health/"
echo "  ✔ Documentación Swagger:    http://${PUBLIC_IP}/api/docs/"
echo "============================================================"

