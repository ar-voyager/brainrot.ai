from pathlib import Path

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.http import Http404, HttpRequest, HttpResponse, JsonResponse
from django.shortcuts import redirect, render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from django.views.static import serve

BASE_DIR = Path(__file__).resolve().parent.parent
HTML_PAGES = {"projects", "project", "resources", "contact-us", "contact-form"}


def _dev_bypass(request: HttpRequest) -> bool:
    host = request.get_host().split(":")[0].lower()
    is_local = host in {"127.0.0.1", "localhost"}
    return bool(settings.DEBUG and is_local)


def _ctx(request: HttpRequest, page: str) -> dict[str, object]:
    return {"page": page, "dev_bypass": _dev_bypass(request)}


@ensure_csrf_cookie
def home(request: HttpRequest) -> HttpResponse:
    return render(request, "index.html", _ctx(request, "home"))


@ensure_csrf_cookie
def legacy_page(request: HttpRequest, page: str) -> HttpResponse:
    if page not in HTML_PAGES:
        raise Http404("Page not found")
    return render(request, f"{page}.html", _ctx(request, page))


@ensure_csrf_cookie
def projects(request: HttpRequest) -> HttpResponse:
    if not request.user.is_authenticated and not _dev_bypass(request):
        return redirect("/")
    return render(request, "projects.html", _ctx(request, "projects"))


@ensure_csrf_cookie
def resources(request: HttpRequest) -> HttpResponse:
    if not request.user.is_authenticated and not _dev_bypass(request):
        return redirect("/")
    return render(request, "resources.html", _ctx(request, "resources"))


@ensure_csrf_cookie
def contact(request: HttpRequest) -> HttpResponse:
    return render(request, "contact-us.html", _ctx(request, "contact-us"))


@require_POST
def auth_signup(request: HttpRequest) -> JsonResponse:
    user_id = (request.POST.get("user_id") or "").strip()
    password = request.POST.get("password") or ""
    if len(user_id) < 3:
        return JsonResponse({"ok": False, "message": "User ID must be at least 3 characters."}, status=400)
    if len(password) < 6:
        return JsonResponse({"ok": False, "message": "Password must be at least 6 characters."}, status=400)
    if User.objects.filter(username=user_id).exists():
        return JsonResponse({"ok": False, "message": "Unable to create account with these details."}, status=409)

    user = User.objects.create_user(username=user_id, password=password)
    login(request, user)
    return JsonResponse({"ok": True, "message": "Sign up successful.", "user_id": user.username})


@require_POST
def auth_login(request: HttpRequest) -> JsonResponse:
    user_id = (request.POST.get("user_id") or "").strip()
    password = request.POST.get("password") or ""
    user = authenticate(request, username=user_id, password=password)
    if user is None:
        return JsonResponse({"ok": False, "message": "Invalid user ID or password."}, status=401)
    login(request, user)
    return JsonResponse({"ok": True, "message": "Login successful.", "user_id": user.username})


@require_POST
def auth_logout(request: HttpRequest) -> JsonResponse:
    logout(request)
    return JsonResponse({"ok": True, "message": "Logged out."})


@require_GET
def auth_status(request: HttpRequest) -> JsonResponse:
    if request.user.is_authenticated:
        return JsonResponse({"ok": True, "authenticated": True, "user_id": request.user.username})
    return JsonResponse({"ok": True, "authenticated": False})


def legacy_static(request: HttpRequest, folder: str, path: str) -> HttpResponse:
    document_root = BASE_DIR / folder
    if not document_root.exists():
        raise Http404("Static folder not found")
    return serve(request, path, document_root=str(document_root))
