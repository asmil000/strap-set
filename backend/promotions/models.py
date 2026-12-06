from django.db import models
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.validators import MinValueValidator, MaxValueValidator


class Coupon(models.Model):

    class DiscountType(models.TextChoices):
        PERCENTAGE = "PERCENTAGE", "Percentage"
        FIXED = "FIXED", "Fixed Amount"

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        INACTIVE = "INACTIVE", "Inactive"

    code = models.CharField(max_length=50, unique=True)

    description = models.TextField(blank=True)

    discount_type = models.CharField(
        max_length=20,
        choices=DiscountType.choices
    )

    discount_value = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    minimum_order_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    maximum_discount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True
    )

    usage_limit = models.PositiveIntegerField(
        null=True,
        blank=True
    )

    used_count = models.PositiveIntegerField(default=0)

    per_user_usage_limit = models.PositiveIntegerField(
        null=True,
        blank=True
    )

    start_date = models.DateTimeField()

    expiry_date = models.DateTimeField()

    coupon_status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE
    )

    created_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_coupons"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.code

    class Meta:
        db_table = 'accounts_coupon'


class CouponUsage(models.Model):

    coupon = models.ForeignKey(
        'promotions.Coupon',
        on_delete=models.CASCADE,
        related_name="coupon_usages"
    )

    user = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name="coupon_usages"
    )

    used_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounts_couponusage'
        unique_together = ("coupon", "user", "used_at")

    def __str__(self):
        return f"{self.user.email} - {self.coupon.code}"


class CouponReservation(models.Model):

    class ReservationStatus(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        CONSUMED = "CONSUMED", "Consumed"
        RELEASED = "RELEASED", "Released"

    coupon = models.ForeignKey(
        "promotions.Coupon",
        on_delete=models.PROTECT,
        related_name="reservations"
    )

    user = models.ForeignKey(
        "accounts.User",
        on_delete=models.CASCADE,
        related_name="coupon_reservations"
    )

    order = models.OneToOneField(
        "orders.Order",
        on_delete=models.PROTECT,
        related_name="coupon_reservation"
    )

    expires_at = models.DateTimeField()

    status = models.CharField(
        max_length=20,
        choices=ReservationStatus.choices,
        default=ReservationStatus.ACTIVE
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "accounts_couponreservation"
        indexes = [
            models.Index(
                fields=["coupon", "status", "expires_at"],
                name="coupon_reservation_idx"
            )
        ]

    def __str__(self):
        return f"{self.coupon.code} - {self.order.order_number}"


class Offer(models.Model):

    class OfferType(models.TextChoices):
        PRODUCT = "PRODUCT", "Product"
        CATEGORY = "CATEGORY", "Category"
        BOTH = "BOTH", "Product and Category"

    class DiscountType(models.TextChoices):
        PERCENTAGE = "PERCENTAGE", "Percentage"
        FIXED = "FIXED", "Fixed Amount"

    name = models.CharField(max_length=150)

    description = models.TextField(blank=True)

    offer_type = models.CharField(
        max_length=20,
        choices=OfferType.choices
    )

    discount_type = models.CharField(
        max_length=20,
        choices=DiscountType.choices
    )

    discount_value = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    include_subcategories = models.BooleanField(default=False)

    products = models.ManyToManyField(
        'products.Product', db_table='accounts_offer_products',
        blank=True,
        related_name="offers"
    )

    categories = models.ManyToManyField(
        'products.Category', db_table='accounts_offer_categories',
        blank=True,
        related_name="offers"
    )

    start_date = models.DateTimeField()

    end_date = models.DateTimeField()

    show_on_home = models.BooleanField(default=False)

    banner_image = models.ImageField(
        upload_to="offers/",
        blank=True,
        null=True
    )

    is_active = models.BooleanField(default=True)

    created_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_offers"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'accounts_offer'



