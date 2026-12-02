class SecurityHeadersMiddleware:
    """
    Agrega cabeceras HTTP de endurecimiento recomendadas por OWASP (verificables en OWASP ZAP):
    - Content-Security-Policy (CSP)
    - Permissions-Policy
    - X-Content-Type-Options
    - Referrer-Policy
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)

        # Evita MIME-sniffing
        response.setdefault('X-Content-Type-Options', 'nosniff')

        # Control de Referrer
        response.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')

        # Restringe APIs sensibles del navegador
        response.setdefault(
            'Permissions-Policy',
            'geolocation=(), microphone=(), camera=(), payment=()'
        )

        # Content Security Policy compatible con Admin, DRF, Swagger, Amazon S3 y CDN de fuentes/estilos
        if 'Content-Security-Policy' not in response:
            response['Content-Security-Policy'] = (
                "default-src 'self'; "
                "script-src 'self' 'unsafe-inline' https://*.s3.amazonaws.com https://*.s3.us-east-1.amazonaws.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; "
                "style-src 'self' 'unsafe-inline' https://*.s3.amazonaws.com https://*.s3.us-east-1.amazonaws.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://fonts.googleapis.com; "
                "font-src 'self' https://*.s3.amazonaws.com https://*.s3.us-east-1.amazonaws.com https://fonts.gstatic.com https://cdnjs.cloudflare.com data:; "
                "img-src 'self' data: https:; "
                "connect-src 'self' https:; "
                "frame-ancestors 'none';"
            )

        return response

