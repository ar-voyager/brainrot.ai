from django.urls import path, re_path

from webapp import views

urlpatterns = [
    path("", views.home, name="home"),
    path("auth/signup/", views.auth_signup, name="auth-signup"),
    path("auth/login/", views.auth_login, name="auth-login"),
    path("auth/logout/", views.auth_logout, name="auth-logout"),
    path("auth/status/", views.auth_status, name="auth-status"),
    path("html/<str:page>.html", views.legacy_page, name="legacy-page"),
    path("projects/", views.projects, name="projects"),
    path("resources/", views.resources, name="resources"),
    path("contact/", views.contact, name="contact"),
    re_path(
        r"^(?P<folder>css|js|images|assets|components)/(?P<path>.*)$",
        views.legacy_static,
        name="legacy-static",
    ),
]
