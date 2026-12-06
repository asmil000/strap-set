from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.hashers import make_password
from rest_framework import serializers
from django.utils import timezone
from accounts.models import Address, User, PendingRegistration, EmailOTP, CustomerStatusLog, AdminActivityLog, AdminProfile, AdminSettings
from cart.models import Cart, CartItem, Wishlist, WishlistItem
from orders.models import Order, OrderItem, OrderCancellation, ReturnRequest, ReturnRequestItem, ReturnRequestImage, Shipment, TrackingEvent, OrderStatusHistory
from payments.models import Payment, Refund, Wallet, WalletTransaction
from products.models import Category, Product, ProductImage, Collection, ProductVariant, ProductReview, InventoryMovement
from promotions.models import Coupon, Offer
import re
from rest_framework import serializers
from decimal import Decimal, ROUND_HALF_UP
from accounts.pricing import (
    calculate_offer_price, get_active_offers, get_offer_badge,
    get_category_offer, product_has_offer,
)


def validate_password_requirements(value):

    if len(value) < 8:
        raise serializers.ValidationError(
            "Password must contain at least 8 characters."
        )

    if not any(char.isupper() for char in value):
        raise serializers.ValidationError(
            "Password must contain at least one uppercase letter."
        )

    if not any(char.islower() for char in value):
        raise serializers.ValidationError(
            "Password must contain at least one lowercase letter."
        )

    if not any(char.isdigit() for char in value):
        raise serializers.ValidationError(
            "Password must contain at least one number."
        )

    if not any(
        not char.isalnum() and not char.isspace()
        for char in value
    ):
        raise serializers.ValidationError(
            "Password must contain at least one special character."
        )

    return value


class RegisterSerializer(serializers.ModelSerializer):

    email = serializers.EmailField(validators=[])

    last_name = serializers.CharField(
        required=False,
        allow_blank=True
    )

    password = serializers.CharField(
        write_only=True,
        validators=[
            validate_password,
            validate_password_requirements
        ]
    )

    confirm_password = serializers.CharField(
        write_only=True
    )

    class Meta:
        model = PendingRegistration
        fields = [
            "first_name",
            "last_name",
            "email",
            "phone",
            "password",
            "confirm_password",
        ]

    def validate_email(self, value):

        value = value.strip().lower()

        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "An account with this email already exists."
            )

        return value

    def validate(self, data):

        if data["password"] != data["confirm_password"]:
            raise serializers.ValidationError({
                "confirm_password": "Passwords do not match."
            })

        return data

    def create(self, validated_data):

        validated_data.pop("confirm_password")

        password = validated_data.pop("password")
        hashed_password = make_password(password)

        email = validated_data.pop("email")

        existing_pending = PendingRegistration.objects.filter(
            email=email
        ).first()

        if existing_pending:
            EmailOTP.objects.filter(
                pending_registration=existing_pending,
                is_used=False
            ).update(is_used=True)

        pending_registration, created = (
            PendingRegistration.objects.update_or_create(
                email=email,
                defaults={
                    **validated_data,
                    "password": hashed_password,
                }
            )
        )

        return pending_registration


class AddressSerializer(serializers.ModelSerializer):

    class Meta:
        model = Address
        exclude = ["user"]
        read_only_fields = [
            "id",
            "created_at",
            "updated_at"
        ]

    def validate_full_name(self, value):
        value = " ".join(value.split())

        if len(value) < 3:
            raise serializers.ValidationError(
                "Full name must contain at least 3 characters."
            )

        if not re.fullmatch(r"[^\W\d_]+(?:[ '\-][^\W\d_]+)*", value):
            raise serializers.ValidationError(
                "Full name can contain only letters, spaces, hyphens and apostrophes."
            )

        return value

    def validate_phone(self, value):
        value = value.strip()

        if not re.fullmatch(r"[0-9]{10}", value):
            raise serializers.ValidationError(
                "Phone number must contain exactly 10 digits."
            )

        return value

    def validate_pincode(self, value):
        value = value.strip()

        if not re.fullmatch(r"[0-9]{6}", value):
            raise serializers.ValidationError(
                "PIN code must contain exactly 6 digits."
            )

        return value

    def validate_city(self, value):
        value = " ".join(value.split())

        if not re.fullmatch(r"[^\W\d_]+(?:[ .'\-][^\W\d_]+)*", value):
            raise serializers.ValidationError(
                "Enter a valid city name."
            )

        return value

    def validate_state(self, value):
        value = " ".join(value.split())

        if not re.fullmatch(r"[^\W\d_]+(?:[ .'\-][^\W\d_]+)*", value):
            raise serializers.ValidationError(
                "Enter a valid state name."
            )

        return value

    def validate_country(self, value):
        value = " ".join(value.split())

        if not value:
            raise serializers.ValidationError(
                "Country is required."
            )

        return value

    def validate_address_line1(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Address Line 1 is required."
            )

        return value

    def validate_address_line2(self, value):
        return value.strip()

    def validate_landmark(self, value):
        return value.strip()


class AdminCustomerListSerializer(serializers.ModelSerializer):

    class Meta:
        model = User
        fields = [
            "id",
            "first_name",
            "last_name",
            "email",
            "phone",
            "account_status",
            "created_at",
        ]


class CustomerStatusLogSerializer(serializers.ModelSerializer):

    customer_email = serializers.EmailField(
        source="user.email",
        read_only=True
    )

    changed_by_email = serializers.EmailField(
        source="changed_by.email",
        read_only=True
    )

    class Meta:
        model = CustomerStatusLog
        fields = [
            "id",
            "user",
            "customer_email",
            "old_status",
            "new_status",
            "reason",
            "changed_by",
            "changed_by_email",
            "created_at",
        ]

        read_only_fields = fields


class AdminActivityLogSerializer(serializers.ModelSerializer):

    admin_email = serializers.EmailField(
        source="admin.email",
        read_only=True
    )

    class Meta:
        model = AdminActivityLog
        fields = [
            "id",
            "admin",
            "admin_email",
            "action",
            "description",
            "target_model",
            "target_id",
            "ip_address",
            "created_at",
        ]

        read_only_fields = fields


class AdminProfileSerializer(serializers.ModelSerializer):

    email = serializers.EmailField(
        source="user.email",
        read_only=True
    )

    first_name = serializers.CharField(
        source="user.first_name",
        read_only=True
    )

    last_name = serializers.CharField(
        source="user.last_name",
        read_only=True
    )

    class Meta:
        model = AdminProfile
        fields = [
            "id",
            "email",
            "first_name",
            "last_name",
            "role_description",
            "two_factor_enabled",
            "two_factor_method",
            "session_timeout_minutes",
            "password_changed_at",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "email",
            "first_name",
            "last_name",
            "password_changed_at",
            "created_at",
            "updated_at",
        ]




class AdminSettingsSerializer(serializers.ModelSerializer):

    class Meta:
        model = AdminSettings
        fields = [
            "id",
            "setting_key",
            "setting_value",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "updated_at",
        ]


class AdminAccountSerializer(serializers.ModelSerializer):

    class Meta:
        model = User
        fields = [
            "first_name",
            "last_name",
            "email",
        ]

        read_only_fields = [
            "email",
        ]

    def validate_first_name(self, value):
        value = " ".join(value.split())

        if not value:
            raise serializers.ValidationError(
                "First name is required."
            )

        return value

    def validate_last_name(self, value):
        return " ".join(value.split())