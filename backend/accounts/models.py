
from django.db import models
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.validators import MinValueValidator, MaxValueValidator



class UserManager(BaseUserManager):

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("Email is required")

        email = self.normalize_email(email)

        user = self.model(
            email=email,
            **extra_fields
        )

        user.set_password(password)
        user.save(using=self._db)

        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", "ADMIN")

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True")

        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True")

        # Extract first and last name from email.
        email_name = email.split("@")[0]

        # Support dot, underscore and hyphen separators.
        name_parts = [
            part for part in email_name.replace("_", ".").replace("-", ".").split(".")
            if part
        ]

        if not extra_fields.get("first_name"):
            extra_fields["first_name"] = (
                name_parts[0].capitalize() if name_parts else "Admin"
            )

        if not extra_fields.get("last_name"):
            extra_fields["last_name"] = (
                name_parts[1].capitalize() if len(name_parts) > 1 else ""
            )

        return self.create_user(email, password, **extra_fields)

class User(AbstractUser):

    username = None

    class Role(models.TextChoices):
        CUSTOMER = "CUSTOMER", "Customer"
        ADMIN = "ADMIN", "Admin"

    class AccountStatus(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        BLOCKED = "BLOCKED", "Blocked"

    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=20, blank=True)

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.CUSTOMER
    )

    account_status = models.CharField(
        max_length=20,
        choices=AccountStatus.choices,
        default=AccountStatus.ACTIVE
    )

    profile_image = models.ImageField(
        upload_to="profile_images/",
        blank = True,
        null = True)
    is_email_verified = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    objects = UserManager()

    def __str__(self):
        return self.email

class PendingRegistration(models.Model):

    first_name = models.CharField(max_length=150)

    last_name = models.CharField(max_length=150)

    email = models.EmailField(unique=True)

    phone = models.CharField(max_length=20, blank=True)

    password = models.CharField(max_length=128)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.email

class AdminProfile(models.Model):

    class TwoFactorMethod(models.TextChoices):
        EMAIL = "EMAIL", "Email"
        SMS = "SMS", "SMS"

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="admin_profile"
    )

    role_description = models.TextField(blank=True)

    two_factor_enabled = models.BooleanField(default=False)

    two_factor_method = models.CharField(
        max_length=10,
        choices=TwoFactorMethod.choices,
        default=TwoFactorMethod.EMAIL
    )

    session_timeout_minutes = models.PositiveIntegerField(default=30)

    password_changed_at = models.DateTimeField(
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Admin Profile - {self.user.email}"


class EmailOTP(models.Model):

    pending_registration = models.ForeignKey(
    PendingRegistration,
    on_delete=models.CASCADE,
    related_name="otps",
    null=True,
    blank=True
)

    otp = models.CharField(max_length=6)

    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    is_used = models.BooleanField(default=False)

    def __str__(self):
        return f"OTP for {self.pending_registration.email}"

class PasswordResetOTP(models.Model):

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="password_reset_otps"
    )

    otp = models.CharField(max_length=128)

    created_at = models.DateTimeField(auto_now_add=True)
    
    expires_at = models.DateTimeField()
    
    is_used = models.BooleanField(default=False)

    def __str__(self):
        return f"Password reset OTP for {self.user.email}"

class EmailChangeOTP(models.Model):

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="email_change_otps"
    )

    new_email = models.EmailField()

    otp = models.CharField(max_length=128)

    created_at = models.DateTimeField(auto_now_add=True)
    
    expires_at = models.DateTimeField()

    is_used = models.BooleanField(default=False)

    def __str__(self):
        return f"Email change OTP for {self.user.email}"

class Address(models.Model):
    ADDRESS_TYPES = [
        ("HOME", "Home"),
        ("WORK", "Work"),
        ("OTHER", "Other"),
    ]

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="addresses"
    )

    address_type = models.CharField(
        max_length=10,
        choices=ADDRESS_TYPES,
        default="HOME"
    )

    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=15)

    address_line1 = models.CharField(max_length=255)
    address_line2 = models.CharField(
        max_length=255,
        blank=True
    )
    landmark = models.CharField(
        max_length=255,
        blank=True
    )

    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    pincode = models.CharField(max_length=10)
    country = models.CharField(max_length=100, default="India")

    is_default = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.full_name} - {self.city}"

class CustomerStatusLog(models.Model):

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="status_logs"
    )

    old_status = models.CharField(
        max_length=20,
        choices=User.AccountStatus.choices
    )

    new_status = models.CharField(
        max_length=20,
        choices=User.AccountStatus.choices
    )

    reason = models.TextField(blank=True)

    changed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="customer_status_changes"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user.email} - {self.new_status}"

class AdminActivityLog(models.Model):

    admin = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name="activity_logs"
    )

    action = models.CharField(max_length=150)

    description = models.TextField(blank=True)

    target_model = models.CharField(
        max_length=100,
        blank=True
    )

    target_id = models.CharField(
        max_length=100,
        blank=True
    )

    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.admin} - {self.action}"

class AdminSettings(models.Model):

    admin = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="admin_settings"
    )

    setting_key = models.CharField(max_length=100)

    setting_value = models.JSONField(default=dict)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["admin", "setting_key"],
                name="unique_admin_setting"
            )
        ]

    def __str__(self):
        return f"{self.admin.email} - {self.setting_key}"


