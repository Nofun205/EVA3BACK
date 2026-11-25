import datetime
from decimal import Decimal
from django.contrib.auth.models import User
from django.test import Client, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import (
    AlertaMorosidad,
    AlquilerPrestamo,
    CategoriaHerramienta,
    Contratista,
    DetalleAlquiler,
    Herramienta,
    HistorialEstadoHerramienta,
    Mantenimiento,
    Obra,
    RegistroDevolucion,
    RegistroEntrega,
)
from .views import procesar_firma_base64


class BuildCorpCoreTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='testadmin',
            email='admin@test.cl',
            password='Password123!',
            is_staff=True,
        )
        self.operador = User.objects.create_user(
            username='operador_bodega',
            email='bodega@test.cl',
            password='Password123!',
            is_staff=False,
        )
        self.client = Client()
        self.client.login(username='testadmin', password='Password123!')

        self.categoria = CategoriaHerramienta.objects.create(
            nombre='Perforación y Demolición',
            descripcion='Herramientas de impacto',
        )

        self.herramienta = Herramienta.objects.create(
            codigo='ROT-101',
            nombre='Rotomartillo Industrial 1500W',
            categoria=self.categoria,
            marca='Makita',
            modelo='HR4013C',
            tarifa_diaria=Decimal('20000'),
            horas_uso_acumuladas=Decimal('95.0'),
            umbral_horas_mantenimiento=Decimal('100.0'),
            estado='DISPONIBLE',
        )

        self.contratista = Contratista.objects.create(
            rut_empresa='76.111.222-3',
            razon_social='Constructora Los Álamos SpA',
            contacto_nombre='Pedro Morales',
            contacto_telefono='+56 9 1122 3344',
            contacto_email='pedro@losalamos.cl',
        )

        self.obra = Obra.objects.create(
            codigo='OBR-100',
            nombre='Torre Alameda Centro',
            direccion='Av. Libertador Bernardo O Higgins 1000',
            comuna_ciudad='Santiago',
            encargado_obra='Ing. Carlos Soto',
            contratista=self.contratista,
        )

    def test_cambio_estado_con_trazabilidad(self):
        """Verifica que al cambiar estado de herramienta se genere registro en HistorialEstadoHerramienta."""
        self.assertEqual(self.herramienta.estado, 'DISPONIBLE')
        self.herramienta.cambiar_estado('EN_USO', usuario=self.user, motivo='Despachado a faena')

        self.assertEqual(self.herramienta.estado, 'EN_USO')
        historial = HistorialEstadoHerramienta.objects.filter(herramienta=self.herramienta).first()
        self.assertIsNotNone(historial)
        self.assertEqual(historial.estado_anterior, 'DISPONIBLE')
        self.assertEqual(historial.estado_nuevo, 'EN_USO')
        self.assertEqual(historial.usuario, self.user)

    def test_alerta_mantenimiento_preventivo_por_horas(self):
        """Verifica que la herramienta detecte cuando supera el umbral de horas de mantenimiento."""
        self.assertFalse(self.herramienta.requiere_mantenimiento_preventivo)
        self.herramienta.horas_uso_acumuladas = Decimal('105.0')
        self.herramienta.save()
        self.assertTrue(self.herramienta.requiere_mantenimiento_preventivo)

    def test_bloqueo_automatico_por_morosidad(self):
        """Verifica la detección automática de morosidad y bloqueo del contratista."""
        hoy = timezone.now().date()
        alquiler = AlquilerPrestamo.objects.create(
            codigo='ALQ-TEST-001',
            contratista=self.contratista,
            obra=self.obra,
            usuario_creador=self.user,
            fecha_inicio=hoy - datetime.timedelta(days=7),
            fecha_fin_estimada=hoy - datetime.timedelta(days=2),
            estado='ACTIVO',
        )
        DetalleAlquiler.objects.create(
            alquiler=alquiler,
            herramienta=self.herramienta,
            tarifa_diaria_pactada=Decimal('20000'),
        )

        self.assertFalse(self.contratista.bloqueado)
        fue_bloqueado = alquiler.verificar_morosidad()
        self.assertTrue(fue_bloqueado)
        self.assertEqual(alquiler.estado, 'VENCIDO')
        self.assertEqual(alquiler.dias_retraso, 2)
        self.assertGreater(alquiler.recargo_mora, Decimal('0'))

        self.contratista.refresh_from_db()
        self.assertTrue(self.contratista.bloqueado)

        alerta = AlertaMorosidad.objects.filter(alquiler=alquiler).first()
        self.assertIsNotNone(alerta)
        self.assertFalse(alerta.resuelta)

    def test_bloqueo_impide_nuevo_alquiler(self):
        """Verifica la regla de negocio que prohíbe crear un alquiler para un contratista bloqueado."""
        self.contratista.bloquear('Sancionado por morosidad')
        self.assertTrue(self.contratista.bloqueado)

        self.client.post('/alquileres/nuevo/', {
            'codigo': 'ALQ-TEST-BLOQUEADO',
            'contratista': self.contratista.id,
            'obra': self.obra.id,
            'fecha_inicio': timezone.now().date(),
            'fecha_fin_estimada': timezone.now().date() + datetime.timedelta(days=2),
            'herramientas': [self.herramienta.id],
        })

        self.assertFalse(AlquilerPrestamo.objects.filter(codigo='ALQ-TEST-BLOQUEADO').exists())

    def test_firma_digital_procesador(self):
        """Verifica que el procesador de base64 convierta correctamente a un ContentFile."""
        base64_demo = (
            "data:image/png;base64,"
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
        )
        archivo = procesar_firma_base64(base64_demo, prefijo="test_firma")
        self.assertIsNotNone(archivo)
        self.assertTrue(archivo.name.startswith("test_firma_"))
        self.assertTrue(archivo.name.endswith(".png"))

    def test_vistas_principales_responden_200(self):
        """Verifica que las rutas web principales respondan con código HTTP 200."""
        rutas = [
            '/',
            '/herramientas/',
            f'/herramientas/{self.herramienta.id}/',
            '/contratistas/',
            f'/contratistas/{self.contratista.id}/',
            '/obras/',
            '/alquileres/',
            '/mantenimientos/',
            '/alertas/',
        ]
        for ruta in rutas:
            res = self.client.get(ruta)
            self.assertEqual(res.status_code, 200, f"Falla en ruta {ruta}")

    def test_api_rest_endpoints(self):
        """Verifica los endpoints de Django REST Framework autenticados."""
        res_herramientas = self.client.get('/api/herramientas/')
        self.assertEqual(res_herramientas.status_code, 200)

        res_disponibles = self.client.get('/api/herramientas/disponibles/')
        self.assertEqual(res_disponibles.status_code, 200)

        res_contratistas = self.client.get('/api/contratistas/')
        self.assertEqual(res_contratistas.status_code, 200)

    def test_admin_vistas_responden_200(self):
        """Verifica que el panel de Django Admin y sus formularios respondan 200."""
        self.user.is_superuser = True
        self.user.save()
        admin_rutas = [
            '/admin/',
            '/admin/gestion/herramienta/',
            '/admin/gestion/herramienta/add/',
            '/admin/gestion/contratista/',
            '/admin/gestion/contratista/add/',
            '/admin/gestion/obra/',
            '/admin/gestion/obra/add/',
            '/admin/gestion/alquilerprestamo/',
            '/admin/gestion/alquilerprestamo/add/',
            '/admin/gestion/mantenimiento/',
            '/admin/gestion/alertamorosidad/',
        ]
        for ruta in admin_rutas:
            res = self.client.get(ruta)
            self.assertEqual(res.status_code, 200, f"Falla en admin ruta {ruta}")

    # ==========================================================================
    # PRUEBAS DE SEGURIDAD, JWT, AUTORIZACIÓN Y CRIPTOGRAFÍA (EVA 4)
    # ==========================================================================
    def test_password_hashing_argon2_con_salt(self):
        """Actividad 3: Verifica que las contraseñas usen Argon2 + salt y nunca texto plano."""
        self.assertNotIn('Password123!', self.user.password)
        self.assertTrue(self.user.password.startswith('argon2$'))
        # Misma contraseña en dos usuarios distintos -> hashes completamente distintos por el salt
        self.assertNotEqual(self.user.password, self.operador.password)

    def test_jwt_autenticacion_y_proteccion_endpoints(self):
        """Actividad 1 / P4: Verifica bloqueo sin JWT, emisión de token, perfil /api/me/ y logout."""
        api_client = APIClient()

        # 1. Sin token debe rechazar con 401
        res_unauth = api_client.get('/api/herramientas/')
        self.assertEqual(res_unauth.status_code, 401)

        # 2. Login JWT entrega access, refresh y datos de usuario
        res_token = api_client.post(
            '/api/token/',
            {'username': 'testadmin', 'password': 'Password123!'},
            format='json',
        )
        self.assertEqual(res_token.status_code, 200)
        self.assertIn('access', res_token.data)
        self.assertIn('refresh', res_token.data)
        self.assertEqual(res_token.data['user']['role'], 'ADMIN')

        access_token = res_token.data['access']
        refresh_token = res_token.data['refresh']

        # 3. Acceso autenticado con Bearer JWT
        api_client.credentials(HTTP_AUTHORIZATION=f'Bearer {access_token}')
        res_ok = api_client.get('/api/herramientas/')
        self.assertEqual(res_ok.status_code, 200)

        res_me = api_client.get('/api/me/')
        self.assertEqual(res_me.status_code, 200)
        self.assertEqual(res_me.data['username'], 'testadmin')
        self.assertEqual(res_me.data['hash_algorithm'], 'argon2')
        self.assertNotIn('password', res_me.data)

        # 4. Logout revoca el refresh token (blacklist)
        res_logout = api_client.post('/api/token/logout/', {'refresh': refresh_token}, format='json')
        self.assertEqual(res_logout.status_code, 200)

        res_reuse = api_client.post('/api/token/refresh/', {'refresh': refresh_token}, format='json')
        self.assertEqual(res_reuse.status_code, 401)

    def test_crud_completo_validaciones_y_autorizacion_roles_jwt(self):
        """P1 & P4: Verifica POST/GET/PATCH/DELETE con validaciones y restricción DELETE a staff."""
        api_client = APIClient()

        # Login como operador (no staff)
        res_op = api_client.post(
            '/api/token/',
            {'username': 'operador_bodega', 'password': 'Password123!'},
            format='json',
        )
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {res_op.data['access']}")

        # Validación rechaza tarifa <= 0 con 400
        res_invalid = api_client.post(
            '/api/herramientas/',
            {
                'codigo': 'BAD-001',
                'nombre': 'Taladro Inválido',
                'categoria': self.categoria.id,
                'tarifa_diaria': '-500',
            },
            format='json',
        )
        self.assertEqual(res_invalid.status_code, 400)

        # Operador puede crear (POST -> 201) y actualizar (PATCH -> 200)
        res_create = api_client.post(
            '/api/herramientas/',
            {
                'codigo': 'TAL-999',
                'nombre': 'Taladro Percutor Bosch',
                'categoria': self.categoria.id,
                'marca': 'Bosch',
                'modelo': 'GBH 2-26',
                'tarifa_diaria': '15000',
                'umbral_horas_mantenimiento': '100',
            },
            format='json',
        )
        self.assertEqual(res_create.status_code, 201)
        tool_id = res_create.data['id']

        res_patch = api_client.patch(
            f'/api/herramientas/{tool_id}/',
            {'ubicacion_bodega': 'Rack B2'},
            format='json',
        )
        self.assertEqual(res_patch.status_code, 200)
        self.assertEqual(res_patch.data['ubicacion_bodega'], 'Rack B2')

        # Operador NO puede eliminar (DELETE -> 403 Forbidden)
        res_del_forbidden = api_client.delete(f'/api/herramientas/{tool_id}/')
        self.assertEqual(res_del_forbidden.status_code, 403)

        # Admin SÍ puede eliminar (DELETE -> 204 No Content)
        res_admin = api_client.post(
            '/api/token/',
            {'username': 'testadmin', 'password': 'Password123!'},
            format='json',
        )
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {res_admin.data['access']}")
        res_del_ok = api_client.delete(f'/api/herramientas/{tool_id}/')
        self.assertEqual(res_del_ok.status_code, 204)

    def test_health_dashboard_stats_y_cabeceras_seguridad(self):
        """P5 & P6: Verifica endpoint /api/health/, KPIs /api/dashboard/stats/ y cabeceras OWASP."""
        anon = APIClient()
        res_health = anon.get('/api/health/')
        self.assertEqual(res_health.status_code, 200)
        self.assertEqual(res_health.data['status'], 'ok')
        self.assertEqual(res_health['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(res_health['X-Frame-Options'], 'DENY')
        self.assertIn('Content-Security-Policy', res_health)
        self.assertIn('Permissions-Policy', res_health)

        # Dashboard stats requiere JWT
        self.assertEqual(anon.get('/api/dashboard/stats/').status_code, 401)
        res_token = anon.post(
            '/api/token/',
            {'username': 'testadmin', 'password': 'Password123!'},
            format='json',
        )
        anon.credentials(HTTP_AUTHORIZATION=f"Bearer {res_token.data['access']}")
        res_stats = anon.get('/api/dashboard/stats/')
        self.assertEqual(res_stats.status_code, 200)
        self.assertEqual(res_stats.data['herramientas']['total'], 1)
