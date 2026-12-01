# GUÍA DE DEFENSA INDIVIDUAL (5 MINUTOS EXACTOS) – EVALUACIÓN N.º 4
## BuildCorp – API RESTful, Arquitectura AWS, Integración y Seguridad

> **Recuerda tener listas y abiertas ANTES de tu turno:**
> 1. Pestaña 1: **Frontend React** (`http://98.89.68.201/`) ya logueado o listo para loguear con `admin` / `Admin123!`.
> 2. Pestaña 2: **Consola AWS** (EC2 Instances, API Gateway Throttling, RDS Configuration/Snapshots, S3 Bucket y CloudWatch Alarm).
> 3. Pestaña 3: **SonarQube Cloud** (panel con los resultados) y tu documento **`INFORME_TECNICO_EVA4.md`** con las capturas (E01–E16) ordenadas.

---

## ⏱️ Estructura Cronometrada de los 5 Minutos

### 🟢 Minuto 0:00 – 1:00 (1:00) | Demostración Funcional (Frontend ➔ API Gateway ➔ Backend ➔ RDS)
1. Abre **`http://98.89.68.201/`** (EC2 Frontend React).
2. Inicia sesión con **`admin` / `Admin123!`**:
   > *"Aquí inicio sesión desde el Frontend React en `BuildCorp-Frontend-EC2`. La petición POST viaja en JSON a mi **Amazon API Gateway** (`/api/token/`), el Backend DRF valida la contraseña contra **Amazon RDS PostgreSQL** usando **Argon2** y devuelve un **JWT Bearer**."*
3. En el **Dashboard AWS**, señala: *"Motor de BD: `POSTGRESQL`, Storage: `Amazon S3`, Hash: `argon2 (+ salt)`."*
4. Ve a **Herramientas**, crea o edita una herramienta rápida (ej. cambia la ubicación en bodega ➔ **Guardar en RDS**):
   > *"Acabamos de ejecutar un `PATCH` con JWT Bearer; la respuesta es `200 OK` y el cambio ya quedó persistido en Amazon RDS PostgreSQL (también visible en `/admin/`)."*

---

### 🔵 Minuto 1:00 – 2:30 (1:30) | Arquitectura y Seguridad AWS
Muestra rápidamente tus pestañas/evidencias numeradas:
1. **EC2 (2 instancias separadas con Elastic IPs fijas):** `BuildCorp-Frontend-EC2` (`98.89.68.201`) y `BuildCorp-Backend-EC2` (`100.58.72.194` con IAM Role `LabRole` y PostgreSQL local apagado).
2. **Amazon API Gateway (`buildcorp-api-gateway`):** HTTP API con proxy `ANY /{proxy+}`, CORS restringido al Frontend y **Throttling: `2 req/s`, ráfaga `5`**. Muestra la evidencia **E13** donde `scripts/test_rate_limit.py` recibió **`HTTP 429 Too Many Requests`**.
3. **Amazon RDS (`database-1`):** acceso público **No**, Security Group puerto **`5432` abierto solo al SG de EC2 Backend (`sg-0da0138f9547cde76`)**, cifrado **KMS** habilitado desde la creación (`f3526929...`) y conexión **TLS (`sslmode=require`)**.
4. **Amazon S3 (`buildcorp-assets-diego-2026`):** 160 archivos estáticos subidos vía `LabRole` (sin llaves en `.env`), **SSE-S3 (AES-256)**, **Block Public Access**, **Versionado** y **URLs prefirmadas**.

---

### 🟡 Minuto 2:30 – 3:00 (0:30) | SAST, DAST, CloudWatch y Respaldos
1. **SonarQube Cloud (SAST):** *"Detectó 1 Blocker (contraseña en script legado `deploy_ec2.sh`) y 2 High (*Browser Storage Poisoning* en `api.js`); los corregimos en el commit `6fcfcf8` migrando los tokens JWT a memoria del módulo y generación dinámica de claves, quedando en 0 Blocker / 0 High de seguridad."*
2. **OWASP ZAP (DAST):** *"Sobre la app desplegada obtuvo **0 alertas High** gracias a nuestras cabeceras OWASP en Django/Nginx, y 5 alertas Medium reales (falta de SRI CWE-345 y CSP `'unsafe-inline'`) que analizamos en el informe."*
3. **CloudWatch + Respaldos:** *"Alarma `BuildCorp-EC2-Backend-CPU-Alta` sobre `CPUUtilization > 70%` con tópico SNS `buildcorp-alertas-cpu`; respaldos automáticos activos en RDS + snapshot manual cifrado `buildcorp-rds-snapshot-manual-eva4`."*

---

### 🔴 Minuto 3:00 – 5:00 (2:00) | Banco de Respuestas para las 2 Preguntas Orales (20 pts)

> **Clave para sacar 10/10 en cada pregunta:** responde siempre en **2 partes**: (1) **definición conceptual exacta** (5 pts) + (2) **cómo está aplicado en BuildCorp** (5 pts).

---

#### 🔹 Bloque A: Desarrollo Seguro – SAST y DAST (O1)
* **¿Diferencia entre SAST y DAST?**
  * *Concepto:* **SAST** es análisis estático de caja blanca sobre el código fuente sin ejecutarlo (detecta credenciales hardcoded, flujos inseguros y bugs en desarrollo). **DAST** es análisis dinámico de caja negra sobre la aplicación desplegada enviando peticiones HTTP (detecta cabeceras faltantes, configuración del servidor y fallas en tiempo de ejecución).
  * *En BuildCorp:* Usamos **SonarQube Cloud** (SAST), que detectó 1 Blocker en `deploy_ec2.sh` y 2 High de *Browser Storage Poisoning* en `frontend/src/api.js` (remediados moviendo JWT a memoria), y **OWASP ZAP 2.17.0** (DAST), que validó 0 alertas High y reportó 5 Medium como SRI (CWE-345) y CSP.

---

#### 🔹 Bloque B: Criptografía y Contraseñas (O2)
* **¿Diferencia entre hash, cifrado y codificación?**
  * *Concepto:* **Hash** es irreversible (para integridad y contraseñas); **cifrado** es reversible con una clave (para confidencialidad en reposo/tránsito); **codificación** (como Base64) es reversible sin clave solo para transportar formatos, no da seguridad.
  * *En BuildCorp:* Usamos **hash Argon2** para contraseñas en RDS, **cifrado AES-256/KMS + TLS** en RDS y S3, y **Base64** (codificación) para transportar las firmas Canvas antes de guardarlas como PNG.
* **¿Por qué MD5 y SHA-1 no sirven para contraseñas y por qué usar Salt + Argon2/PBKDF2?**
  * *Concepto:* **MD5** y **SHA-1** tienen colisiones prácticas y son demasiado rápidos en GPU; **SHA-2 / SHA-3** son seguros para integridad, pero siguen siendo muy rápidos para contraseñas. Un **salt** es un valor aleatorio único por usuario que destruye ataques de tablas arcoíris (*rainbow tables*), y algoritmos como **PBKDF2** o **Argon2** añaden costo intencional de CPU y memoria (*memory-hard* en Argon2) para frenar fuerza bruta.
  * *En BuildCorp:* Configuramos `Argon2PasswordHasher` primero en `PASSWORD_HASHERS` (con `PBKDF2PasswordHasher` de respaldo) y demostramos con `python manage.py verificar_hashes` que `admin` y `bodeguero` se guardan con `argon2` + *salt* distinto en RDS.

---

#### 🔹 Bloque C: API Gateway y Protección de Servicios (O3)
* **¿Por qué elegiste HTTP API en lugar de REST API en API Gateway?**
  * *Concepto:* **REST API** incluye extras como *Usage Plans* con API Keys, caché por stage y WAF integrado; **HTTP API** es más liviana, hasta 70% más económica, tiene menor latencia y soporta nativamente proxy HTTP, CORS y throttling por stage.
  * *En BuildCorp:* Elegimos **HTTP API** (`buildcorp-api-gateway`) porque nuestra autorización ya la maneja **JWT en DRF** y solo necesitábamos un proxy seguro HTTPS con **Rate Limit (`2 req/s`, burst `5`)**, comprobado con respuestas `HTTP 429`.
* **¿Diferencia entre autenticación, autorización, rate limiting y protección DDoS (y rol de Shield/WAF)?**
  * *Concepto:* **Autenticación** verifica identidad (quién eres); **Autorización** valida permisos (qué puedes hacer); **Rate Limiting** acota peticiones por segundo para evitar abuso; **DDoS** mitiga saturación distribuida masiva. **AWS Shield** protege contra DDoS (capa 3/4 en Standard, capa 7 en Advanced) y **AWS WAF** filtra tráfico HTTP malicioso en capa 7 (SQLi, XSS, bots).
  * *En BuildCorp:* Autenticación con **SimpleJWT** (`401`), autorización por rol en `gestion/permissions.py` (`403` en `DELETE` si no es staff) y Rate Limit en **API Gateway** (`429`).

---

#### 🔹 Bloque D: AWS, Cifrado, Monitoreo y Respaldos (O4)
* **¿Cómo proteges datos en RDS y S3 (cifrado vs control de acceso vs versionado)?**
  * *Concepto:* **Cifrado** protege confidencialidad de los bytes; **control de acceso** define quién puede operar sobre el recurso; **versionado** protege contra borrado o sobrescritura accidental.
  * *En BuildCorp:* **RDS** es privado (`Public access: No`), puerto `5432` solo desde `sg-0da0138f9547cde76`, cifrado **KMS** habilitado al crearla (porque no se puede activar en caliente después) y **TLS (`sslmode=require`)**. **S3** (`buildcorp-assets-diego-2026`) tiene **SSE-S3**, **Block Public Access**, **Versionado**, acceso vía **IAM `LabRole`** (sin claves en `.env`) y **URLs prefirmadas**.
* **¿Diferencia entre métricas, logs y alarmas en CloudWatch?**
  * *Concepto:* **Métricas** son series numéricas en el tiempo (`CPUUtilization`); **logs** son registros detallados de eventos; **alarmas** evalúan una métrica contra un umbral y disparan acciones (SNS).
  * *En BuildCorp:* Monitoreamos `CPUUtilization` de `BuildCorp-Backend-EC2` con la alarma `BuildCorp-EC2-Backend-CPU-Alta` (`> 70%`) conectada al tópico SNS `buildcorp-alertas-cpu`.
* **¿Diferencia entre respaldo automático y snapshot manual, y cómo respaldar cada 7 horas?**
  * *Concepto:* El **respaldo automático** de RDS corre a diario, soporta **Point-in-Time Recovery (PITR)** al segundo y expira según retención; el **snapshot manual** es bajo demanda y persiste indefinidamente hasta borrarlo. Como RDS no soporta nativamente respaldos automáticos cada 7 horas, se programa con **Amazon EventBridge Scheduler (`rate(7 hours)`)** invocando una **función AWS Lambda** (`boto3` ➔ `create_db_snapshot`) con alerta por **SNS**.
  * *En BuildCorp:* Tenemos respaldos automáticos activos en `database-1` y el snapshot manual cifrado `buildcorp-rds-snapshot-manual-eva4`.
