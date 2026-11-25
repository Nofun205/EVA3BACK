import re
from decimal import Decimal
from django.contrib.auth.models import User
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import (
    CategoriaHerramienta,
    Herramienta,
    HistorialEstadoHerramienta,
    Contratista,
    Obra,
    AlquilerPrestamo,
    DetalleAlquiler,
    RegistroEntrega,
    RegistroDevolucion,
    Mantenimiento,
    AlertaMorosidad
)


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Agrega claims de usuario y metadatos seguros a la respuesta del login JWT."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['username'] = user.username
        token['is_staff'] = user.is_staff
        token['role'] = 'ADMIN' if user.is_staff else 'OPERADOR'
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data['user'] = {
            'id': self.user.id,
            'username': self.user.username,
            'email': self.user.email,
            'first_name': self.user.first_name,
            'last_name': self.user.last_name,
            'is_staff': self.user.is_staff,
            'is_superuser': self.user.is_superuser,
            'role': 'ADMIN' if self.user.is_staff else 'OPERADOR',
        }
        return data


class UserProfileSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    hash_algorithm = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'is_staff',
            'is_superuser',
            'role',
            'hash_algorithm',
            'last_login',
        ]
        read_only_fields = fields

    def get_role(self, obj):
        return 'ADMIN' if obj.is_staff else 'OPERADOR'

    def get_hash_algorithm(self, obj):
        # Expone únicamente el identificador del algoritmo (ej. argon2, pbkdf2_sha256), nunca el hash
        return obj.password.split('$')[0] if obj.password and '$' in obj.password else 'desconocido'


class CategoriaHerramientaSerializer(serializers.ModelSerializer):
    total_herramientas = serializers.IntegerField(source='herramientas.count', read_only=True)

    class Meta:
        model = CategoriaHerramienta
        fields = ['id', 'nombre', 'descripcion', 'total_herramientas']


class HistorialEstadoHerramientaSerializer(serializers.ModelSerializer):
    usuario_nombre = serializers.CharField(source='usuario.username', read_only=True)

    class Meta:
        model = HistorialEstadoHerramienta
        fields = ['id', 'estado_anterior', 'estado_nuevo', 'usuario_nombre', 'motivo', 'fecha_cambio']


class HerramientaSerializer(serializers.ModelSerializer):
    categoria_nombre = serializers.CharField(source='categoria.nombre', read_only=True)
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)
    requiere_mantenimiento = serializers.BooleanField(source='requiere_mantenimiento_preventivo', read_only=True)
    historial_estados = HistorialEstadoHerramientaSerializer(many=True, read_only=True)

    class Meta:
        model = Herramienta
        fields = [
            'id',
            'codigo',
            'nombre',
            'categoria',
            'categoria_nombre',
            'marca',
            'modelo',
            'numero_serie',
            'estado',
            'estado_display',
            'tarifa_diaria',
            'valor_reposicion',
            'horas_uso_acumuladas',
            'umbral_horas_mantenimiento',
            'fecha_adquisicion',
            'fecha_ultimo_mantenimiento',
            'fecha_proximo_mantenimiento',
            'ubicacion_bodega',
            'imagen',
            'observaciones',
            'requiere_mantenimiento',
            'historial_estados',
            'fecha_creacion',
            'fecha_actualizacion'
        ]

    def validate_tarifa_diaria(self, value):
        if value <= Decimal('0'):
            raise serializers.ValidationError('La tarifa diaria debe ser mayor que 0.')
        return value

    def validate_umbral_horas_mantenimiento(self, value):
        if value <= Decimal('0'):
            raise serializers.ValidationError('El umbral de horas de mantenimiento debe ser mayor que 0.')
        return value

    def validate_horas_uso_acumuladas(self, value):
        if value < Decimal('0'):
            raise serializers.ValidationError('Las horas de uso acumuladas no pueden ser negativas.')
        return value

    def validate_valor_reposicion(self, value):
        if value is not None and value < Decimal('0'):
            raise serializers.ValidationError('El valor de reposición no puede ser negativo.')
        return value


class ObraSerializer(serializers.ModelSerializer):
    contratista_nombre = serializers.CharField(source='contratista.razon_social', read_only=True)

    class Meta:
        model = Obra
        fields = [
            'id',
            'codigo',
            'nombre',
            'direccion',
            'comuna_ciudad',
            'encargado_obra',
            'telefono_encargado',
            'contratista',
            'contratista_nombre',
            'activa'
        ]


class ContratistaSerializer(serializers.ModelSerializer):
    obras = ObraSerializer(many=True, read_only=True)

    class Meta:
        model = Contratista
        fields = [
            'id',
            'rut_empresa',
            'razon_social',
            'nombre_fantasia',
            'contacto_nombre',
            'contacto_telefono',
            'contacto_email',
            'direccion',
            'bloqueado',
            'motivo_bloqueo',
            'fecha_bloqueo',
            'obras',
            'fecha_creacion'
        ]

    def validate_rut_empresa(self, value):
        cleaned = value.strip().upper()
        if not re.match(r'^[\d\.]{7,11}-[\dK]$', cleaned):
            raise serializers.ValidationError(
                'Formato de RUT inválido. Ejemplo esperado: 76.123.456-7.'
            )
        return cleaned


class DetalleAlquilerSerializer(serializers.ModelSerializer):
    herramienta_codigo = serializers.CharField(source='herramienta.codigo', read_only=True)
    herramienta_nombre = serializers.CharField(source='herramienta.nombre', read_only=True)

    class Meta:
        model = DetalleAlquiler
        fields = [
            'id',
            'herramienta',
            'herramienta_codigo',
            'herramienta_nombre',
            'tarifa_diaria_pactada',
            'horas_iniciales',
            'horas_finales',
            'estado_herramienta_devolucion',
            'costo_reparacion_dano'
        ]


class RegistroEntregaSerializer(serializers.ModelSerializer):
    despachador_nombre = serializers.CharField(source='despachador_bodega.username', read_only=True)

    class Meta:
        model = RegistroEntrega
        fields = [
            'id',
            'alquiler',
            'fecha_hora_entrega',
            'despachador_nombre',
            'responsable_obra_nombre',
            'responsable_obra_rut',
            'firma_digital',
            'observaciones_entrega'
        ]


class RegistroDevolucionSerializer(serializers.ModelSerializer):
    receptor_nombre = serializers.CharField(source='receptor_bodega.username', read_only=True)

    class Meta:
        model = RegistroDevolucion
        fields = [
            'id',
            'alquiler',
            'fecha_hora_devolucion',
            'receptor_nombre',
            'responsable_obra_nombre',
            'responsable_obra_rut',
            'firma_digital',
            'estado_general_equipos',
            'observaciones_devolucion'
        ]


class AlquilerPrestamoSerializer(serializers.ModelSerializer):
    contratista_nombre = serializers.CharField(source='contratista.razon_social', read_only=True)
    obra_nombre = serializers.CharField(source='obra.nombre', read_only=True)
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)
    detalles = DetalleAlquilerSerializer(many=True, read_only=True)
    entrega = RegistroEntregaSerializer(read_only=True)
    devolucion = RegistroDevolucionSerializer(read_only=True)
    herramientas_ids = serializers.PrimaryKeyRelatedField(
        queryset=Herramienta.objects.all(),
        many=True,
        write_only=True,
        required=False,
        help_text='IDs de herramientas disponibles a incluir en el alquiler.'
    )

    class Meta:
        model = AlquilerPrestamo
        fields = [
            'id',
            'codigo',
            'contratista',
            'contratista_nombre',
            'obra',
            'obra_nombre',
            'usuario_creador',
            'fecha_inicio',
            'fecha_fin_estimada',
            'fecha_devolucion_real',
            'estado',
            'estado_display',
            'costo_estimado',
            'costo_final',
            'dias_retraso',
            'recargo_mora',
            'observaciones',
            'detalles',
            'herramientas_ids',
            'entrega',
            'devolucion',
            'fecha_creacion'
        ]
        read_only_fields = ['usuario_creador']

    def validate(self, attrs):
        contratista = attrs.get('contratista', getattr(self.instance, 'contratista', None))
        obra = attrs.get('obra', getattr(self.instance, 'obra', None))
        fecha_inicio = attrs.get('fecha_inicio', getattr(self.instance, 'fecha_inicio', None))
        fecha_fin_estimada = attrs.get('fecha_fin_estimada', getattr(self.instance, 'fecha_fin_estimada', None))

        if not self.instance and contratista and contratista.bloqueado:
            raise serializers.ValidationError({
                'contratista': f'El contratista {contratista.razon_social} se encuentra BLOQUEADO. Motivo: {contratista.motivo_bloqueo}'
            })

        if fecha_inicio and fecha_fin_estimada and fecha_fin_estimada < fecha_inicio:
            raise serializers.ValidationError({
                'fecha_fin_estimada': 'La fecha de devolución estimada no puede ser anterior a la fecha de inicio.'
            })

        if obra and contratista and obra.contratista_id != contratista.id:
            raise serializers.ValidationError({
                'obra': 'La obra seleccionada no pertenece al contratista indicado.'
            })

        herramientas = attrs.get('herramientas_ids', [])
        for tool in herramientas:
            if tool.estado != 'DISPONIBLE':
                raise serializers.ValidationError({
                    'herramientas_ids': f'La herramienta {tool.codigo} ({tool.nombre}) no está DISPONIBLE (estado actual: {tool.get_estado_display()}).'
                })

        return attrs

    def create(self, validated_data):
        herramientas = validated_data.pop('herramientas_ids', [])
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            validated_data['usuario_creador'] = request.user

        alquiler = super().create(validated_data)

        if herramientas:
            dias = max((alquiler.fecha_fin_estimada - alquiler.fecha_inicio).days, 1)
            total = Decimal('0')
            for tool in herramientas:
                DetalleAlquiler.objects.create(
                    alquiler=alquiler,
                    herramienta=tool,
                    tarifa_diaria_pactada=tool.tarifa_diaria,
                    horas_iniciales=tool.horas_uso_acumuladas,
                )
                total += tool.tarifa_diaria * Decimal(dias)
            alquiler.costo_estimado = total
            alquiler.save(update_fields=['costo_estimado'])

        return alquiler


class MantenimientoSerializer(serializers.ModelSerializer):
    herramienta_codigo = serializers.CharField(source='herramienta.codigo', read_only=True)
    herramienta_nombre = serializers.CharField(source='herramienta.nombre', read_only=True)
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)

    class Meta:
        model = Mantenimiento
        fields = [
            'id',
            'herramienta',
            'herramienta_codigo',
            'herramienta_nombre',
            'tipo',
            'tipo_display',
            'fecha_programada',
            'fecha_ejecucion',
            'horas_uso_al_programar',
            'horas_limite',
            'tecnico_responsable',
            'costo',
            'estado',
            'estado_display',
            'descripcion_trabajo',
            'repuestos_utilizados',
            'fecha_creacion'
        ]

    def validate_costo(self, value):
        if value is not None and value < Decimal('0'):
            raise serializers.ValidationError('El costo del mantenimiento no puede ser negativo.')
        return value


class AlertaMorosidadSerializer(serializers.ModelSerializer):
    alquiler_codigo = serializers.CharField(source='alquiler.codigo', read_only=True)
    contratista_nombre = serializers.CharField(source='contratista.razon_social', read_only=True)

    class Meta:
        model = AlertaMorosidad
        fields = [
            'id',
            'alquiler',
            'alquiler_codigo',
            'contratista',
            'contratista_nombre',
            'fecha_deteccion',
            'dias_vencido',
            'monto_multa_calculada',
            'bloqueo_aplicado',
            'resuelta',
            'fecha_resolucion',
            'motivo_resolucion'
        ]
