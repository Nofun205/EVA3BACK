import base64
import binascii
import uuid
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.contrib.staticfiles.storage import staticfiles_storage
from django.core.files.base import ContentFile
from django.db import connection
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import (
    AlertaMorosidad,
    AlquilerPrestamo,
    CategoriaHerramienta,
    Contratista,
    Herramienta,
    Mantenimiento,
    Obra,
    RegistroDevolucion,
    RegistroEntrega,
)
from .permissions import IsAdminOrAuthenticatedWrite, IsStaffUser
from .serializers import (
    AlertaMorosidadSerializer,
    AlquilerPrestamoSerializer,
    CategoriaHerramientaSerializer,
    ContratistaSerializer,
    CustomTokenObtainPairSerializer,
    HerramientaSerializer,
    MantenimientoSerializer,
    ObraSerializer,
    RegistroDevolucionSerializer,
    RegistroEntregaSerializer,
    UserProfileSerializer,
)


def guardar_firma_base64(base64_str, prefijo="firma"):
    """Convierte una cadena data:image/png;base64,... en un ContentFile validado."""
    if not base64_str:
        return None
    if "base64," in base64_str:
        _, base64_str = base64_str.split("base64,", 1)
    try:
        decoded_file = base64.b64decode(base64_str, validate=True)
    except (binascii.Error, ValueError):
        return None
    file_name = f"{prefijo}_{uuid.uuid4().hex[:8]}.png"
    return ContentFile(decoded_file, name=file_name)


# ==============================================================================
# AUTENTICACIÓN JWT, PERFIL, SALUD Y DASHBOARD KPI (EVA 4)
# ==============================================================================
class CustomTokenObtainPairView(TokenObtainPairView):
    """Emite pares JWT (access + refresh) junto con metadatos del usuario."""
    serializer_class = CustomTokenObtainPairSerializer


class LogoutJWTView(APIView):
    """Revoca (agrega a blacklist) el refresh token JWT al cerrar sesión."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if not refresh_token:
            return Response(
                {'error': 'Se requiere el campo "refresh" para revocar el token.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
            return Response(
                {'mensaje': 'Sesión cerrada y token refresh revocado exitosamente.'},
                status=status.HTTP_200_OK,
            )
        except TokenError:
            return Response(
                {'error': 'Token inválido o expirado.'},
                status=status.HTTP_400_BAD_REQUEST,
            )


class UserProfileAPIView(APIView):
    """Retorna el perfil del usuario autenticado vía JWT sin exponer credenciales."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = UserProfileSerializer(request.user)
        return Response(serializer.data, status=status.HTTP_200_OK)


class HealthCheckAPIView(APIView):
    """
    Endpoint público liviano para verificación de disponibilidad, API Gateway,
    pruebas de Rate Limiting (throttling) y estado de conexión a PostgreSQL/RDS.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        db_status = 'ok'
        db_engine = connection.vendor
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
                cursor.fetchone()
        except Exception:
            db_status = 'error'

        http_status = status.HTTP_200_OK if db_status == 'ok' else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(
            {
                'status': 'ok' if db_status == 'ok' else 'degraded',
                'service': 'buildcorp-api',
                'database': db_status,
                'database_engine': db_engine,
                'storage': 's3' if getattr(settings, 'USE_S3', False) else 'local',
                'timestamp': timezone.now().isoformat(),
            },
            status=http_status,
        )


class DashboardStatsAPIView(APIView):
    """Entrega indicadores clave (KPIs) en JSON para el frontend desacoplado."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        herramientas_activas = Herramienta.objects.exclude(estado='DADO_DE_BAJA')
        requieren_mant = sum(1 for h in herramientas_activas if h.requiere_mantenimiento_preventivo)

        s3_sample_url = None
        if getattr(settings, 'USE_S3', False):
            try:
                s3_sample_url = staticfiles_storage.url('css/custom.css')
            except Exception:
                s3_sample_url = None

        return Response(
            {
                'herramientas': {
                    'total': Herramienta.objects.count(),
                    'disponibles': Herramienta.objects.filter(estado='DISPONIBLE').count(),
                    'en_uso': Herramienta.objects.filter(estado='EN_USO').count(),
                    'mantenimiento': Herramienta.objects.filter(estado='MANTENIMIENTO').count(),
                    'requieren_preventivo': requieren_mant,
                },
                'contratistas': {
                    'total': Contratista.objects.count(),
                    'bloqueados': Contratista.objects.filter(bloqueado=True).count(),
                },
                'obras': {
                    'total': Obra.objects.count(),
                    'activas': Obra.objects.filter(activa=True).count(),
                },
                'alquileres': {
                    'total': AlquilerPrestamo.objects.count(),
                    'activos': AlquilerPrestamo.objects.filter(estado='ACTIVO').count(),
                    'vencidos': AlquilerPrestamo.objects.filter(estado='VENCIDO').count(),
                    'devueltos': AlquilerPrestamo.objects.filter(estado='DEVUELTO').count(),
                },
                'mantenimientos': {
                    'programados': Mantenimiento.objects.filter(estado='PROGRAMADO').count(),
                    'en_proceso': Mantenimiento.objects.filter(estado='EN_PROCESO').count(),
                },
                'alertas_pendientes': AlertaMorosidad.objects.filter(resuelta=False).count(),
                'storage_backend': 'Amazon S3' if getattr(settings, 'USE_S3', False) else 'Local/WhiteNoise',
                's3_presigned_sample_url': s3_sample_url,
                'database_engine': connection.vendor,
            },
            status=status.HTTP_200_OK,
        )


# ==============================================================================
# VIEWSETS CRUD DE ENTIDADES DE NEGOCIO (PROTEGIDOS POR JWT Y ROLES)
# ==============================================================================
class CategoriaHerramientaViewSet(viewsets.ModelViewSet):
    queryset = CategoriaHerramienta.objects.all()
    serializer_class = CategoriaHerramientaSerializer
    permission_classes = [IsAdminOrAuthenticatedWrite]
    search_fields = ['nombre', 'descripcion']
    ordering_fields = ['id', 'nombre']


class HerramientaViewSet(viewsets.ModelViewSet):
    queryset = Herramienta.objects.select_related('categoria').prefetch_related('historial_estados').all()
    serializer_class = HerramientaSerializer
    permission_classes = [IsAdminOrAuthenticatedWrite]
    filterset_fields = ['estado', 'categoria', 'marca']
    search_fields = ['codigo', 'nombre', 'marca', 'modelo', 'numero_serie']
    ordering_fields = ['codigo', 'nombre', 'tarifa_diaria', 'horas_uso_acumuladas', 'fecha_creacion']

    @action(detail=False, methods=['get'])
    def disponibles(self, request):
        """Retorna únicamente herramientas en estado DISPONIBLE."""
        herramientas = self.queryset.filter(estado='DISPONIBLE')
        serializer = self.get_serializer(herramientas, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def requieren_mantenimiento(self, request):
        """Retorna herramientas que superaron el umbral de horas o fecha límite."""
        herramientas = [h for h in self.queryset.all() if h.requiere_mantenimiento_preventivo]
        serializer = self.get_serializer(herramientas, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def cambiar_estado(self, request, pk=None):
        """Cambia el estado operativo de una herramienta dejando trazabilidad de auditoría."""
        herramienta = self.get_object()
        nuevo_estado = request.data.get('estado')
        motivo = request.data.get('motivo', 'Cambio vía API REST')

        valid_states = [s[0] for s in Herramienta.ESTADO_CHOICES]
        if nuevo_estado not in valid_states:
            return Response(
                {'error': f'Estado inválido. Opciones válidas: {valid_states}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        herramienta.cambiar_estado(nuevo_estado, usuario=request.user, motivo=motivo)

        return Response(
            {
                'mensaje': f'Estado cambiado exitosamente a {herramienta.get_estado_display()}',
                'herramienta': self.get_serializer(herramienta).data,
            },
            status=status.HTTP_200_OK,
        )


class ContratistaViewSet(viewsets.ModelViewSet):
    queryset = Contratista.objects.prefetch_related('obras').all()
    serializer_class = ContratistaSerializer
    permission_classes = [IsAdminOrAuthenticatedWrite]
    filterset_fields = ['bloqueado']
    search_fields = ['rut_empresa', 'razon_social', 'contacto_nombre', 'contacto_email']
    ordering_fields = ['razon_social', 'bloqueado', 'fecha_creacion']

    @action(detail=True, methods=['post'], permission_classes=[IsStaffUser])
    def bloquear(self, request, pk=None):
        """Bloquea manualmente a un contratista (solo administradores)."""
        contratista = self.get_object()
        motivo = request.data.get('motivo', 'Bloqueo manual administrativo')
        contratista.bloquear(motivo)
        return Response({
            'mensaje': f'Contratista {contratista.razon_social} bloqueado.',
            'contratista': self.get_serializer(contratista).data,
        })

    @action(detail=True, methods=['post'], permission_classes=[IsStaffUser])
    def desbloquear(self, request, pk=None):
        """Desbloquea a un contratista tras regularización (solo administradores)."""
        contratista = self.get_object()
        contratista.desbloquear()
        return Response({
            'mensaje': f'Contratista {contratista.razon_social} desbloqueado exitosamente.',
            'contratista': self.get_serializer(contratista).data,
        })


class ObraViewSet(viewsets.ModelViewSet):
    queryset = Obra.objects.select_related('contratista').all()
    serializer_class = ObraSerializer
    permission_classes = [IsAdminOrAuthenticatedWrite]
    filterset_fields = ['contratista', 'activa', 'comuna_ciudad']
    search_fields = ['codigo', 'nombre', 'encargado_obra']
    ordering_fields = ['codigo', 'nombre', 'activa']


class AlquilerPrestamoViewSet(viewsets.ModelViewSet):
    queryset = AlquilerPrestamo.objects.select_related(
        'contratista', 'obra', 'usuario_creador', 'entrega', 'devolucion'
    ).prefetch_related('detalles__herramienta').all()
    serializer_class = AlquilerPrestamoSerializer
    permission_classes = [IsAdminOrAuthenticatedWrite]
    filterset_fields = ['estado', 'contratista', 'obra']
    search_fields = ['codigo', 'contratista__razon_social', 'obra__nombre']
    ordering_fields = ['fecha_creacion', 'fecha_inicio', 'fecha_fin_estimada', 'estado']

    @action(detail=False, methods=['post'])
    def verificar_morosidades(self, request):
        """Gatilla la verificación global de préstamos vencidos y bloqueo automático de contratistas."""
        hoy = timezone.now().date()
        alquileres_activos = AlquilerPrestamo.objects.filter(estado__in=['ACTIVO', 'SOLICITADO'])
        bloqueados_count = 0
        alquileres_afectados = []

        for alq in alquileres_activos:
            if alq.fecha_fin_estimada < hoy and alq.verificar_morosidad():
                bloqueados_count += 1
                alquileres_afectados.append({
                    'codigo': alq.codigo,
                    'contratista': alq.contratista.razon_social,
                    'dias_retraso': alq.dias_retraso,
                    'multa': alq.recargo_mora,
                })

        return Response({
            'mensaje': 'Verificación de morosidad ejecutada.',
            'total_contratistas_bloqueados': bloqueados_count,
            'alquileres_afectados': alquileres_afectados,
        })

    @action(detail=True, methods=['post'])
    def registrar_entrega(self, request, pk=None):
        """Registra la entrega física de herramientas con firma digital del responsable."""
        alquiler = self.get_object()
        if hasattr(alquiler, 'entrega'):
            return Response(
                {'error': 'La entrega de este alquiler ya fue registrada previamente.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        responsable_nombre = request.data.get('responsable_obra_nombre')
        responsable_rut = request.data.get('responsable_obra_rut')
        firma_base64 = request.data.get('firma_digital_base64')
        observaciones = request.data.get('observaciones_entrega', '')

        if not responsable_nombre or not responsable_rut:
            return Response(
                {'error': 'Se requiere el nombre y RUT del responsable que recibe.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        firma_archivo = guardar_firma_base64(firma_base64, prefijo=f"entrega_{alquiler.codigo}")

        registro = RegistroEntrega.objects.create(
            alquiler=alquiler,
            despachador_bodega=request.user,
            responsable_obra_nombre=responsable_nombre,
            responsable_obra_rut=responsable_rut,
            firma_digital=firma_archivo,
            observaciones_entrega=observaciones,
        )

        alquiler.estado = 'ACTIVO'
        alquiler.save(update_fields=['estado'])

        for det in alquiler.detalles.all():
            det.herramienta.cambiar_estado(
                'EN_USO',
                usuario=request.user,
                motivo=f"Entregada en Alquiler {alquiler.codigo} a la obra {alquiler.obra.nombre}",
            )

        return Response(
            {
                'mensaje': 'Entrega registrada y herramientas marcadas EN USO con firma digital.',
                'entrega': RegistroEntregaSerializer(registro).data,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'])
    def registrar_devolucion(self, request, pk=None):
        """Registra la devolución de herramientas con firma digital, horómetro y cálculo de morosidad."""
        alquiler = self.get_object()
        if hasattr(alquiler, 'devolucion'):
            return Response(
                {'error': 'La devolución ya fue registrada previamente.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        responsable_nombre = request.data.get('responsable_obra_nombre')
        responsable_rut = request.data.get('responsable_obra_rut')
        if not responsable_nombre or not responsable_rut:
            return Response(
                {'error': 'Se requiere el nombre y RUT del responsable que devuelve.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        firma_base64 = request.data.get('firma_digital_base64')
        estado_general = request.data.get('estado_general_equipos', 'Operativo')
        observaciones = request.data.get('observaciones_devolucion', '')
        herramientas_data = request.data.get('herramientas_data', [])

        firma_archivo = guardar_firma_base64(firma_base64, prefijo=f"devolucion_{alquiler.codigo}")

        registro = RegistroDevolucion.objects.create(
            alquiler=alquiler,
            receptor_bodega=request.user,
            responsable_obra_nombre=responsable_nombre,
            responsable_obra_rut=responsable_rut,
            firma_digital=firma_archivo,
            estado_general_equipos=estado_general,
            observaciones_devolucion=observaciones,
        )

        hoy = timezone.now().date()
        alquiler.fecha_devolucion_real = hoy

        total_danios = Decimal('0.0')
        if hoy > alquiler.fecha_fin_estimada:
            alquiler.dias_retraso = (hoy - alquiler.fecha_fin_estimada).days
            total_diario = sum(d.tarifa_diaria_pactada for d in alquiler.detalles.all())
            alquiler.recargo_mora = total_diario * Decimal(alquiler.dias_retraso) * Decimal('1.5')
        else:
            alquiler.dias_retraso = 0
            alquiler.recargo_mora = Decimal('0.0')

        for det in alquiler.detalles.all():
            tool = det.herramienta
            for h_info in herramientas_data:
                if h_info.get('herramienta_id') == tool.id:
                    try:
                        horas_f = Decimal(str(h_info.get('horas_finales', tool.horas_uso_acumuladas)))
                        dano_costo = Decimal(str(h_info.get('costo_reparacion_dano', '0.0')))
                    except InvalidOperation:
                        return Response(
                            {'error': 'Formato numérico inválido en horas_finales o costo_reparacion_dano.'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    det.horas_finales = horas_f
                    det.costo_reparacion_dano = dano_costo
                    det.estado_herramienta_devolucion = h_info.get('estado_herramienta', 'Buena')
                    det.save()
                    total_danios += dano_costo

                    if horas_f > tool.horas_uso_acumuladas:
                        tool.horas_uso_acumuladas = horas_f

            if tool.requiere_mantenimiento_preventivo:
                nuevo_estado = 'MANTENIMIENTO'
                motivo = (
                    f"Devuelta en Alquiler {alquiler.codigo}. "
                    f"Superó umbral de {tool.umbral_horas_mantenimiento} horas de uso."
                )
            else:
                nuevo_estado = 'DISPONIBLE'
                motivo = f"Devuelta en Alquiler {alquiler.codigo} en buen estado operativo."

            tool.cambiar_estado(nuevo_estado, usuario=request.user, motivo=motivo)

        alquiler.costo_final = alquiler.costo_estimado + alquiler.recargo_mora + total_danios
        alquiler.estado = 'DEVUELTO'
        alquiler.save()

        alertas = AlertaMorosidad.objects.filter(alquiler=alquiler, resuelta=False)
        for a in alertas:
            a.resolver(usuario=request.user, motivo="Herramientas devueltas satisfactoriamente.")

        return Response(
            {
                'mensaje': 'Devolución procesada con éxito y firma digital almacenada.',
                'alquiler': AlquilerPrestamoSerializer(alquiler).data,
                'devolucion': RegistroDevolucionSerializer(registro).data,
            },
            status=status.HTTP_200_OK,
        )


class MantenimientoViewSet(viewsets.ModelViewSet):
    queryset = Mantenimiento.objects.select_related('herramienta').all()
    serializer_class = MantenimientoSerializer
    permission_classes = [IsAdminOrAuthenticatedWrite]
    filterset_fields = ['tipo', 'estado', 'fecha_programada', 'herramienta']
    search_fields = ['herramienta__codigo', 'herramienta__nombre', 'tecnico_responsable']
    ordering_fields = ['fecha_programada', 'estado', 'costo']

    @action(detail=True, methods=['post'])
    def completar(self, request, pk=None):
        """Finaliza una mantención, registra costo y devuelve la herramienta a estado DISPONIBLE."""
        mantenimiento = self.get_object()
        try:
            costo = Decimal(str(request.data.get('costo', '0.0')))
        except InvalidOperation:
            return Response({'error': 'El campo costo debe ser numérico.'}, status=status.HTTP_400_BAD_REQUEST)

        if costo < Decimal('0'):
            return Response({'error': 'El costo no puede ser negativo.'}, status=status.HTTP_400_BAD_REQUEST)

        repuestos = request.data.get('repuestos_utilizados', 'Mantenimiento estándar')
        mantenimiento.completar_mantenimiento(costo_final=costo, repuestos=repuestos)

        return Response({
            'mensaje': f'Mantenimiento para herramienta {mantenimiento.herramienta.codigo} completado. Herramienta disponible.',
            'mantenimiento': self.get_serializer(mantenimiento).data,
        })


class AlertaMorosidadViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AlertaMorosidad.objects.select_related('alquiler', 'contratista').all()
    serializer_class = AlertaMorosidadSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['resuelta', 'bloqueo_aplicado', 'contratista']
    ordering_fields = ['fecha_deteccion', 'dias_vencido', 'monto_multa_calculada']

    @action(detail=True, methods=['post'], permission_classes=[IsStaffUser])
    def resolver(self, request, pk=None):
        """Resuelve manualmente una alerta de morosidad y desbloquea al contratista (solo admin)."""
        alerta = self.get_object()
        motivo = request.data.get('motivo', 'Regularización confirmada por administración')
        alerta.resolver(usuario=request.user, motivo=motivo)
        return Response({
            'mensaje': f'Alerta resuelta. El contratista {alerta.contratista.razon_social} ha sido evaluado para desbloqueo.',
            'alerta': self.get_serializer(alerta).data,
        })
