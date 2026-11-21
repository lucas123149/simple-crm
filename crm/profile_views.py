"""Perfil do próprio usuário: nome, foto, e-mail e senha (fora do /admin)."""

from django.contrib import messages
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.decorators import login_required
from django.contrib.auth.forms import PasswordChangeForm
from django.shortcuts import redirect, render

from .forms import EmailChangeForm, ProfileForm
from .models import Profile


@login_required
def profile(request):
    user = request.user
    prof, _ = Profile.objects.get_or_create(user=user)
    action = request.POST.get("action") if request.method == "POST" else None
    data = request.POST if action else None

    profile_form = ProfileForm(
        data if action == "profile" else None,
        request.FILES if action == "profile" else None,
        initial={"first_name": user.first_name, "last_name": user.last_name},
    )
    email_form = EmailChangeForm(user, data if action == "email" else None, initial={"email": user.email})
    password_form = PasswordChangeForm(user, data if action == "password" else None)
    password_form.fields["old_password"].label = "Senha atual"

    if action == "profile" and profile_form.is_valid():
        user.first_name = profile_form.cleaned_data["first_name"]
        user.last_name = profile_form.cleaned_data["last_name"]
        user.save(update_fields=["first_name", "last_name"])
        new_avatar = profile_form.cleaned_data.get("avatar")
        if new_avatar or profile_form.cleaned_data["remove_avatar"]:
            if prof.avatar:
                prof.avatar.delete(save=False)
            prof.avatar = new_avatar or ""
            prof.save()
        messages.success(request, "Perfil atualizado.")
        return redirect("profile")
    if action == "email" and email_form.is_valid():
        user.email = email_form.cleaned_data["email"]
        user.save(update_fields=["email"])
        messages.success(request, "E-mail alterado.")
        return redirect("profile")
    if action == "password" and password_form.is_valid():
        password_form.save()
        update_session_auth_hash(request, password_form.user)  # continua logado
        messages.success(request, "Senha alterada.")
        return redirect("profile")

    return render(
        request,
        "crm/profile.html",
        {"profile": prof, "profile_form": profile_form, "email_form": email_form, "password_form": password_form},
    )
