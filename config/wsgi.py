import os

from django.core.wsgi import get_wsgi_application
from werkzeug.middleware.dispatcher import DispatcherMiddleware

from flask_api.app import create_flask_app

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

django_app = get_wsgi_application()
flask_app = create_flask_app()

application = DispatcherMiddleware(django_app, {"/api": flask_app})
