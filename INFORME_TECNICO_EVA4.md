# INFORME TÉCNICO – EVALUACIÓN N.º 4: PROGRAMACIÓN BACKEND
## BuildCorp – Aplicación API RESTful, Arquitectura Distribuida AWS, Integración y Seguridad

* **Asignatura:** Programación Backend – Unidad 3 (Inacap)
* **Ponderación:** 30% de la nota final (80 pts prácticos + 20 pts evaluación oral)
* **Proyecto:** BuildCorp – Sistema de Alquiler y Control de Herramientas
* **Repositorio GitHub:** `https://github.com/Nofun205/EVA3BACK`
* **Estudiante:** Diego Yévenes

---

## 📑 Índice Numerado de Evidencias (Verificación Rápida para Defensa de 5 Minutos)

> *Adjuntar/insertar en la entrega final las capturas correspondientes a cada código de evidencia (E01 a E16).*

| Cód. | Criterio | Evidencia Verificable | Recurso / Referencia Real |
| :---: | :---: | :--- | :--- |
| **E01** | P1 | Documentación Swagger/OpenAPI y endpoints CRUD DRF | `http://100.58.72.194/api/docs/` + 12/12 tests OK |
| **E02** | P2 | Login JWT en Frontend React (`http://98.89.68.201/`) | `BuildCorp-Frontend-EC2` (`i-086d4d0082f220fbb`) |
| **E03** | P2 | Operación CRUD desde Frontend React y verificación de persistencia en RDS | `POST`/`PATCH` en Herramientas + vista reflejada en RDS/Admin |
| **E04** | P3 | Consola EC2 con ambas instancias corriendo y sus Elastic IPs fijas | Backend `100.58.72.194` · Frontend `98.89.68.201` |
| **E05** | P3 | Respuesta `/api/health/` confirmando PostgreSQL RDS + Amazon S3 | `{"database":"ok","database_engine":"postgresql","storage":"s3"}` |
| **E06** | P4 | Pruebas JWT (`401` sin token, `200` `/api/token/`, `403` `DELETE` sin rol admin, `204` con admin) | `gestion/tests.py` + consola `curl`/Postman |
| **E07** | P4 / Act. 3 | Salida real de `python manage.py verificar_hashes` sobre RDS PostgreSQL | `Argon2PasswordHasher`, `admin` y `bodeguero` con `argon2` + `salt` |
| **E08** | P5 | SonarQube Cloud – Escaneo inicial (**ANTES**) | Security Rating **E**, 177 issues, 47 Security issues |
| **E09** | P5 | SonarQube Cloud – Detalle de hallazgos reales (**1 Blocker + 2 High**) | `deploy/deploy_ec2.sh:L66` y `frontend/src/api.js:L24-25` |
| **E10** | P5 | SonarQube Cloud – Re-escaneo (**DESPUÉS** de commit `6fcfcf8`) | 0 Blocker / 0 High de seguridad, total bajó `177 ➔ 174` |
| **E11** | P5 | OWASP ZAP 2.17.0 – Pestaña Alertas + Reporte HTML | 0 High, 5 Medium (CWE-345 SRI, CSP), 1 Low, 3 Info + cabeceras OWASP |
| **E12** | P6 | Amazon API Gateway – Ruta `ANY /{proxy+}` y configuración Throttling | `buildcorp-api-gateway` (`.../prod`), Rate `2 req/s`, Burst `5` |
| **E13** | P6 | Prueba de ráfaga `scripts/test_rate_limit.py` mostrando **`HTTP 429`** | `Req #19 -> HTTP 429 | THROTTLED (RATE LIMIT)` |
| **E14** | P7 | Seguridad RDS: Public Access `No`, SG puerto `5432` solo `sg-0da0138f9547cde76` y Cifrado KMS | `database-1` · KMS Key `f3526929-a75e-4944-b3f8-8597ecbf9570` |
| **E15** | P7 | Seguridad S3: `buildcorp-assets-diego-2026` (160 archivos en `static/`, SSE-S3, Block Public Access, Versionado) + IAM `LabRole` | Bucket S3 en `us-east-1` |
| **E16** | P8 | CloudWatch (`CPUUtilization` + Alarma `BuildCorp-EC2-Backend-CPU-Alta` `> 70%` + SNS `buildcorp-alertas-cpu`) y RDS Snapshot `buildcorp-rds-snapshot-manual-eva4` (Encrypted) | CloudWatch + RDS Snapshots + Backups automáticos |

---

## 1. Arquitectura Distribuida Implementada (Actividad 1 y P3)

Se reutilizó y evolucionó el dominio relacional de **BuildCorp** (11 modelos en Django ORM) separando completamente presentación, lógica API, persistencia y almacenamiento de archivos en servicios independientes de AWS (`us-east-1`):

| Componente Obligatorio | Implementación en BuildCorp | Detalle Técnico |
| :--- | :--- | :--- |
| **EC2 Frontend** | `BuildCorp-Frontend-EC2` (`i-086d4d0082f220fbb`, Elastic IP `98.89.68.201`) | SPA React 18 + Vite + Tailwind CSS servida por Nginx con cabeceras de seguridad y *fallback* SPA. |
| **EC2 Backend** | `BuildCorp-Backend-EC2` (`i-0b68dcf5cdeb41395`, Elastic IP `100.58.72.194`) | Django 6 + DRF + SimpleJWT + Argon2 + Gunicorn (Systemd) + Nginx (PostgreSQL local detenido y deshabilitado). |
| **RDS PostgreSQL** | `database-1.csb66g0wnaed.us-east-1.rds.amazonaws.com` (`db.t4g.micro`, PostgreSQL 18.3) | Instancia privada (`Public access: No`), cifrada con KMS, tráfico protegido por TLS (`sslmode=require`), puerto `5432` restringido a `sg-0da0138f9547cde76`. |
| **Amazon S3** | Bucket `buildcorp-assets-diego-2026` | 160 archivos estáticos y media almacenados con `django-storages` + `boto3`, cifrado **SSE-S3 (AES-256)**, **Block Public Access**, **Versionado**, acceso vía **IAM `LabRole`** y **URLs prefirmadas**. |
| **API Gateway** | `buildcorp-api-gateway` (`https://jabkz5vxo3.execute-api.us-east-1.amazonaws.com/prod`) | HTTP API proxy (`ANY /{proxy+}` ➔ `http://100.58.72.194/{proxy}`), CORS restringido y **Throttling: 2 req/s, Burst 5**. |
| **CloudWatch + SNS** | Alarma `BuildCorp-EC2-Backend-CPU-Alta` + Tópico `buildcorp-alertas-cpu` | Monitoreo de `CPUUtilization` de `BuildCorp-Backend-EC2` con umbral `> 70%` durante 5 minutos. |
| **JWT** | `djangorestframework-simplejwt` + `token_blacklist` | Tokens `Bearer` HS256, rotación de `refresh`, revocación en `/api/token/logout/` y autorización por roles en `gestion/permissions.py`. |
| **SonarQube (SAST)** | SonarQube Cloud conectado a `Nofun205/EVA3BACK` | Análisis estático automático sobre Python/Django, JS/React y scripts de despliegue. |
| **OWASP ZAP (DAST)** | OWASP ZAP 2.17.0 ejecutado sobre aplicación desplegada | Análisis dinámico sobre endpoints HTTP en AWS con reporte HTML y verificación de cabeceras. |

### Validaciones, CRUD y Códigos HTTP (Actividad 1 – P1 y P2)
* **Entidades relacionadas (> 4):** `CategoriaHerramienta`, `Herramienta`, `HistorialEstadoHerramienta`, `Contratista`, `Obra`, `AlquilerPrestamo`, `DetalleAlquiler`, `RegistroEntrega`, `RegistroDevolucion`, `Mantenimiento` y `AlertaMorosidad`.
* **CRUD y códigos HTTP:** `GET` (`200`), `POST` (`201`), `PUT`/`PATCH` (`200`), `DELETE` (`204` para `ADMIN`, `403 Forbidden` para operadores), validaciones de negocio (`400 Bad Request` en tarifas `<= 0`, RUT inválido, fechas incoherentes o contratistas bloqueados), protección JWT (`401 Unauthorized`) y throttling (`429 Too Many Requests`).
* **Verificación de persistencia:** Las operaciones CRUD ejecutadas desde la interfaz React en `http://98.89.68.201/` se transmiten en JSON hacia API Gateway y se persisten directamente en Amazon RDS PostgreSQL (verificable en la misma UI, en `/api/herramientas/` y en Django Admin `/admin/`).

---

## 2. Desarrollo Seguro: Informe SAST y DAST (Actividad 2 – P5)

### 2.1 SonarQube Cloud – Análisis Estático (SAST)
* **Alcance:** Análisis del repositorio completo `Nofun205/EVA3BACK` (backend Python/Django, frontend React/JS y scripts de infraestructura).
* **Resultados del Escaneo Inicial (ANTES – Evidencias E08 y E09):**
  * Quality Gate: **Failed** · Total Issues: **177** · Security Rating: **E** (47 *Security issues*: 1 Blocker, 2 High, 8 Medium, 36 Low).
* **Hallazgos Reales Seleccionados y Remediados (Commit `6fcfcf8`):**
  1. **Severidad BLOCKER (CWE-798 – Hardcoded Credentials) en `deploy/deploy_ec2.sh` (línea 66):**
     * *Descripción:* *"Make sure this PostgreSQL password gets changed and removed from the code."* El script heredado de EVA 3 contenía contraseñas y `SECRET_KEY` en texto plano.
     * *Corrección aplicada:* Se eliminaron todas las credenciales literales; ahora lee `DB_PASSWORD` desde entorno o genera valores aleatorios criptográficos mediante `secrets.token_urlsafe()` y protege `.env` con `chmod 600`.
  2. **Severidad HIGH x2 (*Browser Storage Poisoning via unsanitized user input*) en `frontend/src/api.js` (líneas 24–25):**
     * *Descripción:* Almacenamiento directo de tokens JWT provenientes de respuesta HTTP en `sessionStorage`, exponiendo la sesión a envenenamiento y robo vía XSS.
     * *Corrección aplicada:* Se eliminó el uso de `sessionStorage` para tokens JWT, migrando a almacenamiento en memoria del módulo (`memorySession`) con validación estructural estricta por expresión regular JWT (`JWT_PATTERN`) y sanitización explícita por lista blanca del objeto usuario.
* **Resultados tras Remediación (DESPUÉS – Evidencia E10):**
  * Total issues bajó de **177 ➔ 174**; los **3 hallazgos críticos de seguridad (1 Blocker + 2 High) quedaron en 0**. Los issues restantes de *Reliability* en scripts `.sh` (`[[` vs `[`) son sugerencias de estilo Bash no bloqueantes.

### 2.2 OWASP ZAP 2.17.0 – Análisis Dinámico (DAST)
* **Alcance:** Escaneo ejecutado sobre la instancia desplegada de BuildCorp (`http://54.234.113.23/login/` y rutas descubiertas `/robots.txt`, `/api/docs/`, `/api/health/`).
* **Resumen de Resultados (Evidencia E11):**
  * **High (Alto):** **0** *(confirmando la eficacia del endurecimiento de cabeceras OWASP: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin` y `server_tokens off` en Nginx).*
  * **Medium (Medio):** **5** (`Falta atributo de integridad de recursos secundarios [CWE-345]`, `CSP: Directiva Wildcard`, `CSP: Failure to Define Directive with No Fallback`, `CSP: script-src unsafe-inline`, `CSP: style-src unsafe-inline`).
  * **Low (Bajo):** **1** (`Inclusión de archivos fuente JavaScript entre dominios`).
  * **Informational:** **3** (`Atributo de elemento HTML controlable por el usuario`, `Petición de Autenticación Identificada`, `Respuesta de Gestión de Sesión Identificada`).
* **Análisis de Hallazgos Reales DAST:**
  1. **Falta de Subresource Integrity – SRI (Medium, CWE-345 / WASC-15):** Detectado en etiquetas `<link href="https://fonts.googleapis.com/...">` y CDNs externos en plantillas clásicas de Django. *Riesgo:* si un CDN externo fuera comprometido, podría inyectar código malicioso en el navegador del usuario. *Tratamiento / Mitigación:* agregar atributos `integrity="sha384-..."` y `crossorigin="anonymous"` en recursos estáticos fijos (Bootstrap/FontAwesome) o servirlos localmente/desde nuestro propio bucket S3. *(En la nueva SPA React de EVA 4 en `BuildCorp-Frontend-EC2`, todo el bundle JS y Tailwind se compila y sirve localmente desde Nginx, reduciendo esta superficie).*
  2. **CSP con `'unsafe-inline'` (Medium):** Configurado temporalmente en `gestion/middleware.py` para compatibilidad con estilos/scripts en línea de Django Admin y Swagger UI. *Mitigación futura:* migrar a `nonce` criptográfico por solicitud en producción y mantener la CSP estricta sin `'unsafe-inline'` en `script-src` del Frontend React (`deploy/nginx_frontend.conf`).

### 2.3 Comparativa Técnica: SAST vs. DAST

| Dimensión | SAST (SonarQube Cloud) | DAST (OWASP ZAP) |
| :--- | :--- | :--- |
| **Tipo de análisis** | Caja blanca (*Static Application Security Testing*): inspecciona código fuente sin ejecutar la app. | Caja negra (*Dynamic Application Security Testing*): analiza la aplicación en ejecución vía peticiones HTTP. |
| **Momento en SDLC** | Temprano (desarrollo, *commits* y *Pull Requests* en CI/CD). | Tardío (ambientes de prueba, *staging* o despliegue real). |
| **Qué analiza** | Flujos de datos, secretos hardcoded, patrones inseguros, bugs, duplicación y mantenibilidad. | Respuestas HTTP, cabeceras de seguridad, cookies, formularios, rutas expuestas y comportamiento en tiempo real. |
| **Vulnerabilidades que detecta** | Credenciales en código (CWE-798), *Storage Poisoning*, inyecciones en código, malas prácticas de criptografía. | Ausencia de cabeceras (CSP, HSTS, X-Frame-Options), SRI faltante (CWE-345), fugas de versión de servidor, XSS/SQLi en runtime. |
| **Limitaciones** | Puede generar falsos positivos; no detecta errores de configuración de Nginx, puertos, TLS ni infraestructura AWS. | No ve el código fuente ni la línea exacta del error; depende de las rutas descubiertas y puede estar limitado por autenticación o Rate Limiting. |
| **Complementariedad** | **SAST + DAST** juntos cubren tanto fallas en el código como errores de despliegue y configuración de servidor. |

---

## 3. Protección de Contraseñas y Criptografía (Actividad 3 – P4 y O2)

### 3.1 Fundamentos Teóricos
* **Función Hash y sus propiedades:** Es una función matemática unidireccional que transforma una entrada de longitud arbitraria en un resumen (*digest*) de longitud fija. Sus propiedades criptográficas esenciales son:
  1. **Determinista:** la misma entrada siempre produce el mismo hash.
  2. **Unidireccional (resistencia a preimagen):** computacionalmente inviable reconstruir la entrada original a partir del hash.
  3. **Efecto avalancha:** cambiar un solo bit de la entrada altera drásticamente la salida.
  4. **Resistencia a colisiones:** inviable encontrar dos entradas distintas que generen el mismo hash.
* **Diferencias entre Hash, Cifrado y Codificación:**
  * **Hash (ej. SHA-256, Argon2):** proceso **irreversible** (sin llave de descifrado) usado para integridad y almacenamiento de contraseñas.
  * **Cifrado (ej. AES-256, RSA):** proceso **reversible** mediante una clave secreta/par de claves, usado para confidencialidad de datos en reposo (RDS KMS, S3 SSE-S3) o en tránsito (TLS).
  * **Codificación (ej. Base64, URL-encoding):** transformación **reversible sin clave** cuya finalidad es representar datos en otro formato de transporte (no brinda seguridad ni confidencialidad).
* **¿Qué es MD5 y por qué NO es adecuado para contraseñas?** MD5 es una función hash de 128 bits diseñada en 1991. Está **criptográficamente rota**: sufre colisiones prácticas en segundos y es extremadamente rápida de calcular en GPUs modernas, lo que facilita ataques de fuerza bruta y tablas arcoíris (*rainbow tables*).
* **¿Qué es SHA y diferencias entre SHA-1, SHA-2 y SHA-3?**
  * **SHA-1 (160 bits):** obsoleto y vulnerable a colisiones prácticas demostradas (ataque *SHAttered*, 2017); prohibido para certificados y firmas.
  * **SHA-2 (SHA-256, SHA-512):** familia estándar actual basada en estructura Merkle–Damgård; segura para integridad, TLS y firmas digitales (aunque demasiado rápida por sí sola para contraseñas sin *key stretching*).
  * **SHA-3 (Keccak):** estándar moderno del NIST basado en una arquitectura completamente distinta (*sponge construction*), diseñada como alternativa resistente a los ataques estructurales de SHA-1/SHA-2.
* **¿Qué es un *Salt*, cómo se genera y por qué se utiliza?** Es una cadena aleatoria criptográficamente segura (generada con un CSPRNG como `secrets`/`os.urandom`) única para cada usuario que se concatena a la contraseña antes de calcular el hash. Evita que dos usuarios con la misma contraseña tengan el mismo hash y neutraliza completamente los ataques con *rainbow tables* precalculadas.
* **Almacenamiento de contraseñas en Django (PBKDF2 y Argon2):** Django **nunca** guarda contraseñas en texto plano. Utiliza *Password Hashers* especializados con *key stretching* en formato `<algoritmo>$<parámetros>$<salt>$<hash>`:
  * **PBKDF2-SHA256** (por defecto en Django): aplica cientos de miles de iteraciones de HMAC-SHA256 para volver lento cada intento de fuerza bruta.
  * **Argon2 (`Argon2PasswordHasher` – configurado como principal en BuildCorp):** ganador de la *Password Hashing Competition* y recomendado por OWASP; además de costo en CPU (*time cost*), exige memoria RAM intensiva (*memory-hard*, `m=102400 KiB`), bloqueando aceleración masiva en GPUs y ASICs.

### 3.2 Evidencia Práctica en BuildCorp (Evidencia E07)
En [`buildcorp/settings.py`](buildcorp/settings.py) se configuró `PASSWORD_HASHERS` con `Argon2PasswordHasher` primero y `PBKDF2PasswordHasher` como respaldo. Al ejecutar `python manage.py verificar_hashes` conectado a Amazon RDS PostgreSQL se comprobó:
```text
Motor de Base de Datos activo: postgresql
Usuario: admin      | Algoritmo: argon2 | Salt: mfvhqF*** | Hash: VWdplZ***
Usuario: bodeguero  | Algoritmo: argon2 | Salt: 5z6gll*** | Hash: CkhUzl***
Demostración de Salt Aleatorio (misma clave -> hashes distintos): True
```

---

## 4. Amazon API Gateway y Protección de la API (Actividad 4 – P6 y O3)

### 4.1 HTTP API vs. REST API en Amazon API Gateway (y Justificación)
* **REST API:** ofrece funcionalidades avanzadas como *Usage Plans* con API Keys, caché por stage, transformación de payloads VTL, integración directa con AWS WAF y validación de esquemas en el gateway, pero con mayor latencia y costo.
* **HTTP API (ELEGIDA EN BUILDCORP):** diseñada específicamente para cargas de trabajo proxy hacia APIs RESTful/JWT modernas; ofrece **menor latencia**, hasta **70% menor costo**, soporte nativo de **CORS**, integración proxy HTTP directa (`ANY /{proxy+}` ➔ `http://100.58.72.194/{proxy}`), endpoint **HTTPS gestionado por AWS** y **Throttling por stage/ruta** (`Rate limit` y `Burst limit`), cubriendo íntegramente los requisitos de BuildCorp sin complejidad innecesaria.

### 4.2 Configuración y Prueba de Rate Limiting (Evidencias E12 y E13)
* **Stage:** `prod` (`https://jabkz5vxo3.execute-api.us-east-1.amazonaws.com/prod`)
* **Throttling configurado:** **Rate limit = `2` solicitudes/segundo**, **Burst limit = `5` solicitudes**.
* **Comprobación con `scripts/test_rate_limit.py` (20 solicitudes con concurrencia 15):**
  * 19 solicitudes respondieron `HTTP 200 OK` y la solicitud #19 superó el objetivo de throttling y fue rechazada directamente por API Gateway con **`HTTP 429 Too Many Requests` (`THROTTLED (RATE LIMIT)`)**, demostrando el control efectivo sobre el tráfico antes de alcanzar la EC2 Backend.

### 4.3 Diferencias Conceptuales y Servicios AWS de Protección
* **Autenticación:** verifica **quién eres** (en BuildCorp: usuario + contraseña validados con Argon2 ➔ emisión de token JWT).
* **Autorización:** verifica **qué puedes hacer** una vez autenticado (en BuildCorp: `IsAdminOrAuthenticatedWrite` permite `DELETE` y bloqueo de contratistas solo a `is_staff=True`, devolviendo `403 Forbidden` a operadores).
* **Rate Limiting / Throttling:** restringe **cuántas solicitudes por unidad de tiempo** puede procesar la API (`2 req/s, burst 5` en API Gateway ➔ `HTTP 429`), protegiendo disponibilidad y evitando abuso/scraping.
* **Protección DDoS:** mitiga ataques distribuidos masivos desde miles de orígenes que buscan saturar ancho de banda (capa 3/4) o recursos de aplicación (capa 7).
* **AWS Shield:** servicio gestionado de protección contra ataques DDoS (Shield Standard protege automáticamente capa 3/4 sin costo en servicios AWS como API Gateway; Shield Advanced añade mitigación avanzada, soporte 24/7 DRT y protección económica).
* **AWS WAF (Web Application Firewall):** firewall de capa 7 (HTTP/HTTPS) que filtra solicitudes maliciosas mediante reglas contra **SQL Injection, XSS, bots, bloqueo geográfico e IPs abusivas** antes de que lleguen a la API.

---

## 5. Seguridad de PostgreSQL en Amazon RDS (Actividad 5 – P7)

* **Separación física de la EC2 Backend:** La base de datos corre en la instancia dedicada `database-1` (`db.t4g.micro`, PostgreSQL 18.3) y el servicio local `postgresql` en `BuildCorp-Backend-EC2` fue detenido y deshabilitado.
* **Aislamiento de Red (Security Groups):** `Public access: No` (sin IP pública). El Security Group `buildcorp` de RDS permite tráfico entrante en el puerto **`5432` exclusivamente desde el Security Group de la EC2 Backend (`sg-0da0138f9547cde76`)** — Evidencia E14.
* **Cifrado en reposo (KMS):** Habilitado obligatoriamente **al momento de crear la instancia RDS** con la clave administrada AWS KMS (`f3526929-a75e-4944-b3f8-8597ecbf9570`), ya que RDS no permite activar cifrado in-place sobre una instancia existente sin migrar vía snapshot cifrado.
* **Protección de tráfico en tránsito (TLS):** Django exige `DB_SSL_REQUIRE=True` y `OPTIONS: {'sslmode': 'require'}` hacia el endpoint RDS, cifrando todas las consultas y credenciales en red interna.
* **Gestión segura de credenciales:** Variables sensibles almacenadas únicamente en `.env` con permisos `chmod 600` fuera del control de versiones (`.gitignore`), eliminando toda credencial del repositorio.

---

## 6. Seguridad del Bucket Amazon S3 (Actividad 6 – P7)

* **Bucket:** `buildcorp-assets-diego-2026` en `us-east-1`, almacenando 160 archivos estáticos (`static/`) y archivos multimedia (`media/`) mediante `django-storages` + `boto3`.
* **Cifrado en reposo:** **SSE-S3 (AES-256)** habilitado por defecto en el bucket y enviado explícitamente en `AWS_S3_OBJECT_PARAMETERS = {'ServerSideEncryption': 'AES256'}`.
* **Control de acceso e IAM:** **Block Public Access** activado al 100% (*ACLs disabled*). La EC2 Backend accede mediante el **IAM Instance Profile (`LabRole`)** con credenciales temporales rotadas automáticamente (sin `AWS_ACCESS_KEY_ID` estáticas en `.env`).
* **URLs Prefirmadas:** `AWS_QUERYSTRING_AUTH = True` con expiración acotada (`3600` segundos) permite entregar recursos del bucket privado de forma temporal y firmada criptográficamente (SigV4) sin exponer públicamente el bucket.
* **Diferencia entre Cifrado, Control de Acceso y Versionado:**
  * **Cifrado (SSE-S3 / SSE-KMS):** protege la **confidencialidad** de los datos escritos en disco; aunque alguien accediera al medio físico, los bytes son ilegibles sin la clave.
  * **Control de Acceso (IAM, Bucket Policies, Block Public Access):** define **quién** puede leer, escribir o borrar objetos (autorización).
  * **Versionado (Versioning – habilitado en BuildCorp):** protege la **integridad y disponibilidad** guardando múltiples versiones de un mismo objeto para recuperarse ante sobrescrituras accidentales, borrados o ransomware.

---

## 7. Monitoreo con Amazon CloudWatch (Actividad 7 – P8)

* **Observabilidad configurada (Evidencia E16):**
  * Se consultaron las métricas de `BuildCorp-Backend-EC2` (`i-0b68dcf5cdeb41395`), identificando `CPUUtilization`, `NetworkIn`, `NetworkOut`, `CPUCreditBalance` y `StatusCheckFailed`.
  * Se creó la alarma **`BuildCorp-EC2-Backend-CPU-Alta`** sobre `CPUUtilization` (`Average`, periodo `5 minutes`, umbral estático **`> 70%`**).
  * Se asoció notificación por correo mediante el tópico de **Amazon SNS `buildcorp-alertas-cpu`**.
* **Diferencia entre Métricas, Logs y Alarmas:**
  * **Métricas:** valores numéricos medidos en el tiempo (series temporales), como porcentaje de CPU (`CPUUtilization`), tráfico de red o latencia 4XX/5XX en API Gateway.
  * **Logs:** registros textuales o JSON detallados de eventos concretos (peticiones HTTP en Nginx, trazas de error en Gunicorn/Django, auditoría de consultas).
  * **Alarmas:** reglas automatizadas que evalúan una métrica contra un umbral durante un periodo y disparan una acción (notificación SNS, Auto Scaling o Lambda) cuando el umbral se supera.

---

## 8. Respaldos y Recuperación en Amazon RDS (Actividad 8 – P8)

* **Respaldos implementados (Evidencia E16):**
  * **Respaldos automáticos de RDS:** habilitados desde la creación de `database-1` (ventana diaria `08:23–08:53 UTC`, retención configurada), permitiendo **Point-in-Time Recovery (PITR)**.
  * **Snapshot manual cifrado:** creado el `01/12/2026` bajo el nombre **`buildcorp-rds-snapshot-manual-eva4`** (`Status: Available`, `KMS key ID: f3526929-a75e-4944-b3f8-8597ecbf9570`).
* **Diferencia entre Respaldo Automático y Snapshot Manual:**
  * **Respaldo automático:** administrado por AWS diariamente durante la ventana de backup; conserva además logs de transacciones para restauración exacta al segundo (**PITR**) y se elimina automáticamente al expirar el periodo de retención o al borrar la instancia (si no se retiene).
  * **Snapshot manual:** creado bajo demanda por el administrador (ej. antes de una migración crítica); **no expira automáticamente** y persiste incluso si la instancia RDS original es eliminada, hasta que el usuario lo borre manualmente.
* **Alternativas de recuperación disponibles en RDS:**
  1. Restaurar una nueva instancia RDS desde un **Snapshot manual o automático**.
  2. **Point-in-Time Recovery (PITR):** restaurar la base de datos a cualquier segundo exacto dentro del periodo de retención combinando el último respaldo automático + *WAL/transaction logs*.
  3. Copia de snapshots cifrados hacia otra región AWS (*Cross-Region Snapshot Copy*) para recuperación ante desastres (DRP).
* **Propuesta de Programación de Respaldos cada 7 Horas (Ampliación Serverless):**
  * **Precisión técnica:** El mecanismo nativo de respaldos automáticos de Amazon RDS se ejecuta **una vez al día** (no ofrece un parámetro nativo para intervalos arbitrarios como cada 7 horas).
  * **Arquitectura propuesta:**
    1. **Amazon EventBridge Scheduler** configurado con expresión de frecuencia **`rate(7 hours)`**.
    2. **AWS Lambda (Python / `boto3`)** invocada por EventBridge con rol IAM mínimo (`rds:CreateDBSnapshot`, `rds:DescribeDBSnapshots`, `rds:DeleteDBSnapshot`, `sns:Publish`), que ejecuta `rds.create_db_snapshot(DBInstanceIdentifier='database-1', DBSnapshotIdentifier=f'buildcorp-auto-7h-{timestamp}')` y opcionalmente aplica una política de retención limpiando snapshots antiguos.
    3. **Amazon SNS** para notificar éxito o fallo del respaldo programado (y diferenciándolo claramente del sistema nativo diario + PITR de RDS).
