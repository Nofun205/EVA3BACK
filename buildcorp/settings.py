"""
Django settings for buildcorp project.
Sistema de Alquiler y Control de Herramientas (BuildCorp)
Evaluación N°4 - Programación Backend (API RESTful, AWS, Integración y Seguridad) - Inacap
"""

from datetime import timedelta
from pathlib import Path
import os
import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from django.core.management.utils import get_random_secret_key
from dotenv import load_dotenv

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# Cargar variables de entorno desde archivo .env
load_dotenv(BASE_DIR / '.env')

# Seguridad: modo depuración (False por defecto en producción)
DEBUG = os.getenv('DEBUG', 'False').lower() in ('true', '1', 't')

# Seguridad: SECRET_KEY obligatoria por variable de entorno en producción (sin secretos en código)
SECRET_KEY = os.getenv('SECRET_KEY')
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = get_random_secret_key()
    else:
        raise ImproperlyConfigured(
            'La variable de entorno SECRET_KEY es obligatoria cuando DEBUG=False.'
        )

ALLOWED_HOSTS = [
    h.strip()
    for h in os.getenv('ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',')
    if h.strip()
]

# Application definition
INSTALLED_APPS = [
    # Django Core Apps
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Third Party Apps
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'django_filters',
    'drf_spectacular',
    'corsheaders',
    'storages',

    # Local Apps
    'gestion.apps.GestionConfig',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'gestion.middleware.SecurityHeadersMiddleware',
]

ROOT_URLCONF = 'buildcorp.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
                'gestion.context_processors.alertas_globales',
            ],
        },
    },
]

WSGI_APPLICATION = 'buildcorp.wsgi.application'


# ==============================================================================
# BASE DE DATOS (Amazon RDS PostgreSQL con TLS + Fallback local SQLite)
# ==============================================================================
use_sqlite = os.getenv('USE_SQLITE_FALLBACK', 'False').lower() in ('true', '1', 't')
database_url = os.getenv('DATABASE_URL')
db_engine = os.getenv('DB_ENGINE', '').lower()
db_host = os.getenv('DB_HOST', 'localhost')
db_ssl_require = os.getenv(
    'DB_SSL_REQUIRE',
    'True' if 'rds.amazonaws.com' in (database_url or db_host) else 'False'
).lower() in ('true', '1', 't')
db_ssl_mode = os.getenv('DB_SSL_MODE', 'require' if db_ssl_require else 'prefer')

if database_url and not use_sqlite:
    DATABASES = {
        'default': dj_database_url.config(
            default=database_url,
            conn_max_age=600,
            ssl_require=db_ssl_require,
        )
    }
    if db_ssl_require:
        DATABASES['default'].setdefault('OPTIONS', {})['sslmode'] = db_ssl_mode
elif db_engine == 'postgresql' and not use_sqlite:
    db_options = {}
    if db_ssl_require:
        db_options['sslmode'] = db_ssl_mode
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': os.getenv('DB_NAME', 'buildcorp_db'),
            'USER': os.getenv('DB_USER', 'buildcorp_user'),
            'PASSWORD': os.getenv('DB_PASSWORD', ''),
            'HOST': db_host,
            'PORT': os.getenv('DB_PORT', '5432'),
            'CONN_MAX_AGE': 600,
            'OPTIONS': db_options,
        }
    }
else:
    # Modo desarrollo local o ejecución de pruebas unitarias aisladas
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
        }
    }


# ==============================================================================
# PROTECCIÓN DE CONTRASEÑAS Y CRIPTOGRAFÍA (Actividad 3 - EVA 4)
# ==============================================================================
# Argon2 (ganador PHC / recomendado por OWASP) como algoritmo principal con salt
# criptográfico aleatorio por usuario; PBKDF2-SHA256 como respaldo compatible.
PASSWORD_HASHERS = [
    'django.contrib.auth.hashers.Argon2PasswordHasher',
    'django.contrib.auth.hashers.PBKDF2PasswordHasher',
    'django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher',
    'django.contrib.auth.hashers.BCryptSHA256PasswordHasher',
]

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
        'OPTIONS': {'min_length': 8},
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization
LANGUAGE_CODE = 'es-cl'
TIME_ZONE = 'America/Santiago'
USE_I18N = True
USE_TZ = True


# ==============================================================================
# ARCHIVOS ESTÁTICOS Y MULTIMEDIA (Amazon S3 / Local + WhiteNoise)
# ==============================================================================
USE_S3 = os.getenv('USE_S3', 'False').lower() in ('true', '1', 't')
STATIC_ROOT = BASE_DIR / 'staticfiles'
STATICFILES_DIRS = [BASE_DIR / 'static']
MEDIA_ROOT = BASE_DIR / 'media'

if USE_S3:
    AWS_STORAGE_BUCKET_NAME = os.getenv('AWS_STORAGE_BUCKET_NAME', '')
    AWS_S3_REGION_NAME = os.getenv('AWS_S3_REGION_NAME', 'us-east-1')
    AWS_ACCESS_KEY_ID = os.getenv('AWS_ACCESS_KEY_ID') or None
    AWS_SECRET_ACCESS_KEY = os.getenv('AWS_SECRET_ACCESS_KEY') or None
    AWS_SESSION_TOKEN = os.getenv('AWS_SESSION_TOKEN') or None  # Soporte AWS Academy LabRole

    # Block Public Access compatible: no usar ACLs heredadas
    AWS_DEFAULT_ACL = None
    AWS_S3_SIGNATURE_VERSION = 's3v4'
    AWS_S3_FILE_OVERWRITE = False

    # URLs prefirmadas con expiración controlada para archivos privados (firmas digitales, etc.)
    AWS_QUERYSTRING_AUTH = os.getenv('AWS_QUERYSTRING_AUTH', 'True').lower() in ('true', '1', 't')
    AWS_QUERYSTRING_EXPIRE = int(os.getenv('AWS_QUERYSTRING_EXPIRE', '3600'))

    # Cifrado en reposo SSE-S3 (AES256) o SSE-KMS (aws:kms)
    s3_sse_algorithm = os.getenv('AWS_S3_SSE_ALGORITHM', 'AES256')
    AWS_S3_OBJECT_PARAMETERS = {
        'CacheControl': 'max-age=86400',
        'ServerSideEncryption': s3_sse_algorithm,
    }
    aws_kms_key_id = os.getenv('AWS_S3_KMS_KEY_ID')
    if s3_sse_algorithm == 'aws:kms' and aws_kms_key_id:
        AWS_S3_OBJECT_PARAMETERS['SSEKMSKeyId'] = aws_kms_key_id

    # Solo usar custom_domain si existe CloudFront/dominio público explícito;
    # cuando es None y AWS_QUERYSTRING_AUTH=True, S3Storage genera URLs prefirmadas SigV4 reales
    # compatibles con Block Public Access activado.
    AWS_S3_CUSTOM_DOMAIN = os.getenv('AWS_S3_CUSTOM_DOMAIN') or None

    if AWS_S3_CUSTOM_DOMAIN:
        STATIC_URL = f'https://{AWS_S3_CUSTOM_DOMAIN}/static/'
        MEDIA_URL = f'https://{AWS_S3_CUSTOM_DOMAIN}/media/'
    else:
        STATIC_URL = f'https://{AWS_STORAGE_BUCKET_NAME}.s3.{AWS_S3_REGION_NAME}.amazonaws.com/static/'
        MEDIA_URL = f'https://{AWS_STORAGE_BUCKET_NAME}.s3.{AWS_S3_REGION_NAME}.amazonaws.com/media/'

    STORAGES = {
        'default': {
            'BACKEND': 'storages.backends.s3.S3Storage',
            'OPTIONS': {
                'location': 'media',
                'querystring_auth': True,
                'default_acl': None,
                'custom_domain': AWS_S3_CUSTOM_DOMAIN,
                'object_parameters': AWS_S3_OBJECT_PARAMETERS,
            },
        },
        'staticfiles': {
            'BACKEND': 'storages.backends.s3.S3Storage',
            'OPTIONS': {
                'location': 'static',
                'querystring_auth': AWS_QUERYSTRING_AUTH,
                'default_acl': None,
                'custom_domain': AWS_S3_CUSTOM_DOMAIN,
                'object_parameters': AWS_S3_OBJECT_PARAMETERS,
            },
        },
    }
else:
    STATIC_URL = '/static/'
    MEDIA_URL = '/media/'
    STORAGES = {
        'default': {
            'BACKEND': 'django.core.files.storage.FileSystemStorage',
        },
        'staticfiles': {
            'BACKEND': 'whitenoise.storage.CompressedStaticFilesStorage',
        },
    }


# Default primary key field type
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'


# ==============================================================================
# DJANGO REST FRAMEWORK + JWT + FILTROS + DOCUMENTACIÓN OPENAPI
# ==============================================================================
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework_simplejwt.authentication.JWTAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_FILTER_BACKENDS': [
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ],
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 20,
    'DATETIME_FORMAT': '%Y-%m-%d %H:%M:%S',
    'DATE_FORMAT': '%Y-%m-%d',
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=int(os.getenv('JWT_ACCESS_MINUTES', '60'))),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=int(os.getenv('JWT_REFRESH_DAYS', '1'))),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
    'ALGORITHM': 'HS256',
    'AUTH_HEADER_TYPES': ('Bearer',),
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
}

SPECTACULAR_SETTINGS = {
    'TITLE': 'BuildCorp API RESTful',
    'DESCRIPTION': (
        'API RESTful de BuildCorp para la gestión de alquiler de herramientas, '
        'trazabilidad de estados, firmas digitales, mantenimientos preventivos y '
        'control de morosidad. Autenticación mediante JWT Bearer.'
    ),
    'VERSION': '2.0.0',
    'SERVE_INCLUDE_SCHEMA': False,
    'COMPONENT_SPLIT_REQUEST': True,
}


# ==============================================================================
# CORS Y ENDURECIMIENTO DE SEGURIDAD HTTP (OWASP ZAP / Producción)
# ==============================================================================
cors_origins_env = os.getenv('CORS_ALLOWED_ORIGINS', '')
CORS_ALLOWED_ORIGINS = [o.strip() for o in cors_origins_env.split(',') if o.strip()]
CORS_ALLOW_ALL_ORIGINS = os.getenv(
    'CORS_ALLOW_ALL_ORIGINS',
    'True' if DEBUG else 'False'
).lower() in ('true', '1', 't')
CORS_ALLOW_CREDENTIALS = True

csrf_origins_env = os.getenv('CSRF_TRUSTED_ORIGINS', '')
CSRF_TRUSTED_ORIGINS = [o.strip() for o in csrf_origins_env.split(',') if o.strip()]

# Cabeceras y cookies seguras
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'
SECURE_REFERRER_POLICY = 'strict-origin-when-cross-origin'
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Lax'
CSRF_COOKIE_SAMESITE = 'Lax'

USE_HTTPS = os.getenv('USE_HTTPS', 'False').lower() in ('true', '1', 't')
if USE_HTTPS:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

# Authentication Redirects (Panel Web clásico / Admin)
LOGIN_URL = 'login'
LOGIN_REDIRECT_URL = 'dashboard'
LOGOUT_REDIRECT_URL = 'login'
