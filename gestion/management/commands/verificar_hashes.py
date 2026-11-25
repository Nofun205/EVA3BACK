from django.conf import settings
from django.contrib.auth.hashers import identify_hasher, make_password
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.db import connection


class Command(BaseCommand):
    help = (
        'Demuestra que las contraseñas en base de datos se almacenan mediante '
        'hashing seguro con salt (Argon2 / PBKDF2) y nunca en texto plano.'
    )

    def handle(self, *args, **options):
        self.stdout.write(self.style.MIGRATE_HEADING('=' * 72))
        self.stdout.write(self.style.MIGRATE_HEADING('  AUDITORÍA DE HASHING DE CONTRASEÑAS - BUILDCORP (EVA 4)'))
        self.stdout.write(self.style.MIGRATE_HEADING('=' * 72))
        self.stdout.write(f'Motor de Base de Datos activo: {connection.vendor}')
        self.stdout.write('PASSWORD_HASHERS configurados (en orden de prioridad):')
        for idx, hasher in enumerate(settings.PASSWORD_HASHERS, start=1):
            self.stdout.write(f'  {idx}. {hasher}')

        self.stdout.write('\n--- Usuarios almacenados en auth_user ---')
        users = User.objects.all().order_by('id')
        if not users.exists():
            self.stdout.write(self.style.WARNING('No hay usuarios registrados en la base de datos.'))
        else:
            for user in users:
                raw_stored = user.password
                try:
                    hasher = identify_hasher(raw_stored)
                    summary = hasher.safe_summary(raw_stored)
                    algo = summary.get('algorithm', hasher.algorithm)
                    salt = summary.get('salt', 'integrado')
                    hashed = summary.get('hash', '***')
                    self.stdout.write(
                        self.style.SUCCESS(
                            f'Usuario: {user.username:<12} | Algoritmo: {algo:<15} | '
                            f'Salt: {salt} | Hash: {hashed}'
                        )
                    )
                except ValueError:
                    self.stdout.write(
                        self.style.ERROR(
                            f'Usuario: {user.username:<12} | ALERTA: formato no reconocido.'
                        )
                    )

        self.stdout.write('\n--- Demostración de Salt Aleatorio (misma clave -> hashes distintos) ---')
        h1 = make_password('DemoPasswordSeguro2026!')
        h2 = make_password('DemoPasswordSeguro2026!')
        self.stdout.write(f'Hash #1: {h1[:68]}...')
        self.stdout.write(f'Hash #2: {h2[:68]}...')
        self.stdout.write(
            self.style.SUCCESS(f'¿Son diferentes gracias al salt aleatorio?: {h1 != h2}')
        )
        self.stdout.write(self.style.MIGRATE_HEADING('=' * 72))

