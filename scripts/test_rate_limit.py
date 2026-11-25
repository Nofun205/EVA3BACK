"""
Script de verificación de Rate Limiting (Throttling) en Amazon API Gateway.
Evaluación N°4 - Actividad 4 (P6).

Uso:
    python scripts/test_rate_limit.py https://<api-id>.execute-api.us-east-1.amazonaws.com/prod/api/health/ --requests 15
"""

import argparse
import concurrent.futures
import time
import urllib.error
import urllib.request


def enviar_solicitud(idx: int, url: str, token: str | None = None):
    inicio = time.perf_counter()
    req = urllib.request.Request(url, method='GET')
    req.add_header('Accept', 'application/json')
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            duracion_ms = (time.perf_counter() - inicio) * 1000
            return idx, resp.status, duracion_ms, 'OK'
    except urllib.error.HTTPError as e:
        duracion_ms = (time.perf_counter() - inicio) * 1000
        return idx, e.code, duracion_ms, e.reason
    except Exception as e:
        duracion_ms = (time.perf_counter() - inicio) * 1000
        return idx, 0, duracion_ms, str(e)


def main():
    parser = argparse.ArgumentParser(description='Prueba de ráfaga para Rate Limiting en API Gateway')
    parser.add_argument('url', help='URL completa del endpoint expuesto en API Gateway')
    parser.add_argument('--requests', '-n', type=int, default=15, help='Total de solicitudes a enviar (default: 15)')
    parser.add_argument('--concurrency', '-c', type=int, default=10, help='Solicitudes concurrentes (default: 10)')
    parser.add_argument('--token', '-t', default=None, help='JWT Bearer token opcional para endpoints protegidos')
    args = parser.parse_args()

    print('=' * 74)
    print('  PRUEBA DE RATE LIMITING / THROTTLING - AMAZON API GATEWAY (BUILDCORP)')
    print('=' * 74)
    print(f'URL objetivo : {args.url}')
    print(f'Solicitudes  : {args.requests} (concurrencia: {args.concurrency})')
    print('-' * 74)

    resultados = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.concurrency) as executor:
        futures = [
            executor.submit(enviar_solicitud, i + 1, args.url, args.token)
            for i in range(args.requests)
        ]
        for f in concurrent.futures.as_completed(futures):
            resultados.append(f.result())

    resultados.sort(key=lambda r: r[0])
    conteo = {}
    for idx, code, ms, msg in resultados:
        conteo[code] = conteo.get(code, 0) + 1
        etiqueta = 'THROTTLED (RATE LIMIT)' if code == 429 else msg
        print(f'  Req #{idx:02d} -> HTTP {code:3d} | {ms:6.1f} ms | {etiqueta}')

    print('-' * 74)
    print('Resumen de códigos HTTP recibidos:')
    for code, total in sorted(conteo.items()):
        print(f'  HTTP {code}: {total} solicitudes')
    if 429 in conteo:
        print('\n[OK] Rate Limiting comprobado exitosamente: API Gateway rechazó el exceso con HTTP 429.')
    else:
        print('\n[AVISO] No se registraron HTTP 429. Aumenta --requests o verifica el throttling del stage.')
    print('=' * 74)


if __name__ == '__main__':
    main()

