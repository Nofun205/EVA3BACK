# EVALUACIÓN N.º 4 – PROGRAMACIÓN BACKEND
## BuildCorp: Aplicación API RESTful – Arquitectura AWS, Integración y Seguridad

* **Unidad 3:** Aplicación API RESTful – Arquitectura AWS, integración y seguridad
* **Asignatura:** Programación Backend – Inacap
* **Ponderación:** 30% de la nota final (80 pts evaluación práctica + 20 pts evaluación oral)
* **Caso Base Reutilizado:** Sistema de Alquiler y Control de Herramientas (**BuildCorp**)

---

## 🌐 Enlaces Públicos de la Arquitectura Distribuida en AWS (IPs Fijas / Elastic IPs)

| Componente | Servicio AWS | URL / Identificador |
| :--- | :--- | :--- |
| **Aplicación Web Frontend (SPA React)** | EC2 Frontend (`i-086d4d0082f220fbb`) | 🔗 `http://98.89.68.201/` |
| **API Pública con Rate Limit** | Amazon API Gateway (HTTP API) | 🔗 `https://jabkz5vxo3.execute-api.us-east-1.amazonaws.com/prod` |
| **Health Check (API ➔ RDS + S3)** | API Gateway ➔ EC2 Backend | 🔗 `https://jabkz5vxo3.execute-api.us-east-1.amazonaws.com/prod/api/health/` |
| **Documentación Swagger / OpenAPI** | EC2 Backend (`i-0b68dcf5cdeb41395`) | 🔗 `http://100.58.72.194/api/docs/` |
| **Panel Django Admin (sobre RDS)** | EC2 Backend (`i-0b68dcf5cdeb41395`) | 🔗 `http://100.58.72.194/admin/` |
| **Base de Datos Relacional** | Amazon RDS PostgreSQL 18 (privado, KMS + TLS) | `database-1.csb66g0wnaed.us-east-1.rds.amazonaws.com:5432` |
| **Almacenamiento Estáticos / Media** | Amazon S3 (SSE-S3 + Block Public Access + Versionado) | `buildcorp-assets-diego-2026` (`us-east-1`) |
| **Monitoreo y Alertas** | Amazon CloudWatch + Amazon SNS | Alarma `BuildCorp-EC2-Backend-CPU-Alta` (`> 70%`) ➔ `buildcorp-alertas-cpu` |

### 🔑 Credenciales de Prueba (Autenticación JWT y Admin)
* **Administrador (`ADMIN`, acceso completo CRUD + `DELETE`):** `admin` / `Admin123!`
* **Operador de Bodega (`bodeguero`):** `bodeguero` / `Bodega123!`

---

## 🏗️ 1. Arquitectura Distribuida Implementada

```text
[ Navegador del Usuario ]
         │
         ▼
[ EC2 Frontend: http://98.89.68.201/ ]  (React + Vite + Tailwind + Nginx)
         │  Solicitudes JSON + Header: Authorization: Bearer <JWT>
         ▼
[ Amazon API Gateway (HTTP API - Stage prod) ]  ◄── Rate Limit: 2 req/s, Burst 5 (HTTP 429)
         │  Integración proxy: ANY /{proxy+}
         ▼
[ EC2 Backend: http://100.58.72.194/ ]  (Django + DRF + SimpleJWT + Argon2 + Gunicorn + Nginx)
         ├──► [ Amazon RDS PostgreSQL ] (Privado, SG puerto 5432 solo desde EC2 Backend, KMS + TLS, Backups + Snapshot)
         └──► [ Amazon S3 ]             (buildcorp-assets-diego-2026, SSE-S3, Block Public Access, IAM LabRole, URLs prefirmadas)

Telemetría y Seguridad Externa:
  • Amazon CloudWatch + SNS  ──► Métricas EC2 (CPUUtilization) y Alarma > 70%
  • SonarQube Cloud (SAST)   ──► Análisis estático del repositorio (1 Blocker y 2 High remediados)
  • OWASP ZAP 2.17.0 (DAST)  ──► Análisis dinámico sobre app desplegada (0 High, 5 Medium documentados)
```

---

## 📡 2. Endpoints Principales de la API RESTful (DRF + JWT)

| Método | Endpoint | Seguridad / Rol | Descripción |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/health/` | Público (`AllowAny`) | Estado del servicio, motor BD (`postgresql`) y storage (`s3`). Usado para pruebas de API Gateway y Rate Limit. |
| `POST` | `/api/token/` | Público | Autenticación JWT: retorna `access`, `refresh` y metadatos del usuario. |
| `POST` | `/api/token/refresh/` | Público (con refresh) | Rota el token `access` e invalida el refresh anterior (*blacklist*). |
| `POST` | `/api/token/verify/` | Público | Verifica la firma y vigencia de un JWT. |
| `POST` | `/api/token/logout/` | JWT (`IsAuthenticated`) | Revoca el refresh token agregándolo a la lista negra en RDS. |
| `GET` | `/api/me/` | JWT (`IsAuthenticated`) | Perfil del usuario autenticado y algoritmo de hashing (`argon2`). |
| `GET` | `/api/dashboard/stats/` | JWT (`IsAuthenticated`) | Métricas KPI en JSON para el Dashboard de React. |
| `GET/POST/PATCH/DELETE` | `/api/herramientas/` | JWT (`DELETE` solo `ADMIN`) | CRUD completo de herramientas + filtros (`?estado=`, `?search=`) + acciones `/disponibles/`, `/requieren_mantenimiento/`, `/{id}/cambiar_estado/`. |
| `GET/POST/PATCH/DELETE` | `/api/categorias/` | JWT (`DELETE` solo `ADMIN`) | CRUD de categorías de herramientas. |
| `GET/POST/PATCH/DELETE` | `/api/contratistas/` | JWT (`bloquear`/`desbloquear` solo `ADMIN`) | CRUD de contratistas con validación de RUT y control de bloqueo preventivo. |
| `GET/POST/PATCH/DELETE` | `/api/obras/` | JWT (`DELETE` solo `ADMIN`) | CRUD de obras/faenas asociadas a contratistas. |
| `GET/POST/PATCH/DELETE` | `/api/alquileres/` | JWT (`DELETE` solo `ADMIN`) | CRUD de préstamos + validaciones de morosidad + acciones `/verificar_morosidades/`, `/registrar_entrega/`, `/registrar_devolucion/`. |
| `GET/POST/PATCH/DELETE` | `/api/mantenimientos/` | JWT (`DELETE` solo `ADMIN`) | CRUD de mantenimientos preventivos/correctivos + acción `/{id}/completar/`. |
| `GET` | `/api/alertas/` | JWT (`resolver` solo `ADMIN`) | Consulta y resolución de alertas de morosidad. |
| `GET` | `/api/docs/` | Swagger UI | Documentación OpenAPI 3.0 interactiva (`drf-spectacular`). |

---

## 🔒 3. Controles de Seguridad, SAST y DAST Implementados

* **Protección de contraseñas (Actividad 3):** `Argon2PasswordHasher` configurado como algoritmo principal en [`buildcorp/settings.py`](buildcorp/settings.py) (con *salt* criptográfico aleatorio por usuario y `PBKDF2PasswordHasher` como respaldo). Verificable con `python manage.py verificar_hashes`.
* **Autenticación y Autorización (Actividad 1):** `djangorestframework-simplejwt` con rotación y lista negra (`token_blacklist`), permisos basados en roles en [`gestion/permissions.py`](gestion/permissions.py) y almacenamiento de JWT exclusivamente en memoria del cliente React (`frontend/src/api.js`).
* **Cabeceras OWASP (Actividad 2):** Middleware [`gestion/middleware.py`](gestion/middleware.py) y configuración Nginx (`deploy/nginx_buildcorp.conf` / `deploy/nginx_frontend.conf`) con `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy` y `server_tokens off`.
* **SonarQube Cloud (SAST):** 1 hallazgo **Blocker** (credenciales hardcoded en script legado `deploy/deploy_ec2.sh`) y 2 hallazgos **High** (*Browser Storage Poisoning* en `frontend/src/api.js`) detectados y remediados en el commit `6fcfcf8`.
* **OWASP ZAP 2.17.0 (DAST):** Escaneo ejecutado sobre la instancia desplegada con **0 alertas High**, **5 Medium** (SRI CWE-345 y directivas CSP), **1 Low** y **3 Informativas**, documentadas en [`INFORME_TECNICO_EVA4.md`](INFORME_TECNICO_EVA4.md).

---

## 🚀 4. Ejecución Local y Pruebas Automatizadas

### Backend (Django + DRF)
```bash
git clone https://github.com/Nofun205/EVA3BACK.git
cd EVA3BACK
python -m venv venv
# Windows PowerShell: .\venv\Scripts\Activate.ps1  |  Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_data
python manage.py verificar_hashes
python manage.py runserver
```

### Frontend Desacoplado (React + Vite + Tailwind)
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

### Pruebas Unitarias (12/12 OK) y Verificación de Rate Limit (HTTP 429)
```bash
# Suite de 12 pruebas (modelos, CRUD, JWT, blacklist, roles 401/403/204, Argon2, headers OWASP)
python manage.py test gestion --verbosity=2

# Verificación de Rate Limiting (Throttling) sobre Amazon API Gateway
python scripts/test_rate_limit.py https://jabkz5vxo3.execute-api.us-east-1.amazonaws.com/prod/api/health/ --requests 20 --concurrency 15
```

---

## 📚 5. Documentación y Entregables en el Repositorio

* [`INFORME_TECNICO_EVA4.md`](INFORME_TECNICO_EVA4.md): Informe técnico completo (Actividades 1 a 8, comparativa SAST vs DAST, criptografía, API Gateway, seguridad RDS/S3, CloudWatch, respaldos c/7h e índice numerado de evidencias).
* [`prompts_ia.md`](prompts_ia.md): Registro de uso de IA con recomendaciones de seguridad contrastadas con documentación oficial (OWASP, Django, AWS) y justificación técnica.
* [`GUIA_DEFENSA_ORAL_5MIN.md`](GUIA_DEFENSA_ORAL_5MIN.md): Estructura cronometrada de la defensa individual (5 minutos) y respuestas técnicas para los Bloques A, B, C y D.
* [`sonar-project.properties`](sonar-project.properties): Configuración de análisis estático SAST para SonarQube.
* [`scripts/test_rate_limit.py`](scripts/test_rate_limit.py): Script de verificación de throttling (`HTTP 429`) en Amazon API Gateway.
