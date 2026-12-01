# Registro de Uso de Inteligencia Artificial y Validación Técnica (`prompts_ia.md`)

**Asignatura:** Programación Backend – Inacap  
**Evaluación:** Evaluación N.º 4 – Unidad 3: Aplicación API RESTful – Arquitectura AWS, Integración y Seguridad (30%)  
**Proyecto:** BuildCorp – Sistema de Alquiler y Control de Herramientas  
**Repositorio:** `https://github.com/Nofun205/EVA3BACK`

---

## Parte I – Evaluación N.º 4: Recomendaciones de Seguridad con IA, Contraste Oficial y Decisiones

En cumplimiento de los requisitos de la Evaluación N.º 4 (Sección 5 y Sección 8 del instructivo), se documentan **4 recomendaciones concretas de seguridad** obtenidas mediante asistencia de Inteligencia Artificial, **contrastadas con documentación técnica oficial** (Django, OWASP y AWS) y con la justificación explícita de su **aplicación o descarte** en BuildCorp.

---

### Recomendación 1 (APLICADA): Migración del Hashing de Contraseñas a Argon2 como Algoritmo Principal
* **Consulta a la IA:**
  > *"Para la Actividad 3 de EVA 4 en Django, ¿qué algoritmo de hashing debo configurar para demostrar protección moderna de contraseñas frente a ataques de fuerza bruta con GPU, sin romper los usuarios ya existentes en la base de datos?"*
* **Recomendación de la IA:**
  Configurar `PASSWORD_HASHERS` en `buildcorp/settings.py` colocando `django.contrib.auth.hashers.Argon2PasswordHasher` (mediante `argon2-cffi`) en primer lugar y mantener `PBKDF2PasswordHasher` en segundo lugar como respaldo compatible, logrando actualización transparente al iniciar sesión.
* **Contraste con Documentación Oficial:**
  * **Django Official Documentation – Password Management in Django:** confirma explícitamente que *"Argon2 is the winner of the 2015 Password Hashing Competition, a community organized open competition to select a next generation hashing algorithm"* y que Django re-hashea automáticamente contraseñas antiguas cuando el primer elemento de `PASSWORD_HASHERS` cambia.
  * **OWASP Password Storage Cheat Sheet:** recomienda **Argon2id** como primera opción por ser *memory-hard* (resistente a ataques paralelos en GPU/ASIC), por encima de PBKDF2 y bcrypt.
* **Decisión y Evidencia en BuildCorp:** **APLICADA.** Se instaló `argon2-cffi`, se declaró `PASSWORD_HASHERS` en `buildcorp/settings.py` y se creó el comando `python manage.py verificar_hashes`, evidenciando sobre Amazon RDS PostgreSQL que los usuarios `admin` y `bodeguero` se almacenan con `argon2` + *salt* criptográfico aleatorio distinto por usuario.

---

### Recomendación 2 (APLICADA): Eliminación de `sessionStorage` para Tokens JWT tras Hallazgo High de SonarQube
* **Consulta a la IA:**
  > *"SonarQube Cloud reportó 2 vulnerabilidades de severidad High en `frontend/src/api.js` (líneas 24 y 25) por 'Browser Storage Poisoning via unsanitized user input' al guardar tokens JWT en `sessionStorage`. ¿Cómo remediarlo siguiendo buenas prácticas?"*
* **Recomendación de la IA:**
  Eliminar las llamadas a `sessionStorage.setItem` para los tokens JWT y migrar la sesión a variables en memoria del módulo JavaScript (`memorySession`), agregando validación estricta mediante expresión regular estructural JWT (`^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$`) y sanitización por lista blanca de los atributos de usuario.
* **Contraste con Documentación Oficial:**
  * **OWASP HTML5 Security Cheat Sheet – Local Storage / Session Storage:** advierte explícitamente *"Do not store session identifiers in local storage or session storage as the data is always accessible by JavaScript"*, ya que cualquier script malicioso (XSS) puede leer `sessionStorage` o envenenar sus claves.
  * **SonarSource Rule Documentation (Browser Storage Poisoning / CWE):** indica que guardar datos no validados en Web Storage expone la aplicación a manipulación de estado y robo de credenciales.
* **Decisión y Evidencia en BuildCorp:** **APLICADA.** Aplicada en `frontend/src/api.js` (commit `6fcfcf8`). En el re-escaneo automático de SonarQube Cloud, ambos hallazgos **High** desaparecieron completamente (bajando de 177 a 174 issues totales junto con el Blocker remediado en `deploy/deploy_ec2.sh`).

---

### Recomendación 3 (APLICADA): Amazon S3 Privado con `Block Public Access`, IAM Instance Profile (`LabRole`) y RDS Privado con KMS + TLS
* **Consulta a la IA:**
  > *"¿Debo hacer público mi bucket S3 para servir los archivos estáticos de Django y crear claves `AWS_ACCESS_KEY_ID` en el archivo `.env` de mi EC2 Backend?"*
* **Recomendación de la IA:**
  No abrir el bucket al público ni almacenar llaves IAM estáticas en `.env`. En su lugar: mantener **Block Public Access** activado en S3, habilitar **SSE-S3 (`AES256`)** y **Versionado**, adjuntar el **IAM Role (`LabRole`)** directamente a la instancia `BuildCorp-Backend-EC2` para que `boto3` obtenga credenciales temporales vía IMDSv2, y servir los archivos mediante **URLs prefirmadas** (`AWS_QUERYSTRING_AUTH=True`). Para RDS, desactivar acceso público, exigir `sslmode=require` (TLS), cifrado KMS al crear la instancia y restringir el puerto `5432` exclusivamente al Security Group de la EC2 Backend (`sg-0da0138f9547cde76`).
* **Contraste con Documentación Oficial:**
  * **AWS Security Best Practices for Amazon S3:** recomienda mantener *Block Public Access* habilitado, usar *IAM Roles for Amazon EC2* en lugar de claves de acceso de largo plazo y habilitar cifrado del lado del servidor (SSE-S3 / SSE-KMS).
  * **Amazon RDS User Guide – Security & SSL/TLS:** indica que el cifrado en reposo debe planificarse al crear la instancia (no puede activarse en caliente) y que las conexiones deben protegerse en tránsito mediante TLS (`sslmode=require` / `verify-full`) y Security Groups por principio de mínimo privilegio.
* **Decisión y Evidencia en BuildCorp:** **APLICADA.** Verificada en `buildcorp-assets-diego-2026` (160 archivos estáticos subidos sin claves IAM en `.env`), en `database-1` (cifrado KMS `f3526929-a75e-4944-b3f8-8597ecbf9570`, acceso público `No`, SG restringido a `sg-0da0138f9547cde76`) y en `http://100.58.72.194/api/health/` (`"database_engine": "postgresql", "storage": "s3"`).

---

### Recomendación 4 (DESCARTADA JUSTIFICADAMENTE EN AWS ACADEMY): Despliegue de AWS WAF + AWS Shield Advanced + Dominio Propio con ACM/HTTPS en EC2
* **Consulta a la IA:**
  > *"Para proteger la API contra DDoS y eliminar las alertas de tráfico HTTP sin HTTPS/HSTS, ¿debo desplegar AWS Shield Advanced, AWS WAF y un Application Load Balancer con certificado SSL de ACM?"*
* **Recomendación de la IA:**
  En un entorno productivo empresarial se recomienda colocar CloudFront/ALB con certificado TLS de ACM + AWS WAF (reglas administradas OWASP) + AWS Shield Advanced frente a las instancias EC2.
* **Contraste con Documentación Oficial:**
  * **AWS Shield Pricing & Documentation:** AWS Shield Standard viene habilitado automáticamente sin costo en servicios de borde como API Gateway, mientras que **AWS Shield Advanced** tiene un costo fijo de USD 3.000/mes y no está permitido en cuentas de laboratorio AWS Academy.
  * **AWS Certificate Manager (ACM):** requiere propiedad de un dominio DNS público para emitir certificados TLS validados; además, el propio instructivo de Evaluación N.º 4 (Actividad 4, pág. 4) establece que *"el estudiante deberá conocer la función de AWS Shield y AWS WAF, aunque no será obligatorio desplegar ambos servicios"*.
* **Decisión y Justificación Técnica:** **DESCARTADA para despliegue físico en AWS Academy** por restricciones demostrables de permisos/costos y ausencia de dominio personalizado. En su lugar, se **mitigó** utilizando: (1) **Amazon API Gateway (HTTP API)** con endpoint **HTTPS nativo** de AWS y **Rate Limiting** (`2 req/s`, ráfaga `5`), (2) **cabeceras de seguridad OWASP** (`X-Content-Type-Options`, `X-Frame-Options`, `CSP`, `Referrer-Policy`, `Permissions-Policy`) en Django y Nginx, y (3) soporte listo por bandera `USE_HTTPS=True` en `buildcorp/settings.py` para activar HSTS y cookies `Secure` al asociar un dominio HTTPS.

---

## Parte II – Historial Base Reutilizado (Evaluación N.º 3)

La base funcional de dominio de BuildCorp (11 modelos relacionales, panel Django Admin personalizado, firma digital en Canvas HTML5, mantenimientos preventivos por horómetro y bloqueo automático por morosidad) fue desarrollada previamente durante la Evaluación N.º 3 (respaldada en el tag Git `v1.0-eva3`) y evolucionada en esta Evaluación N.º 4 hacia una arquitectura distribuida API RESTful segura en AWS.
