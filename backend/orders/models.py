from django.db import models
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.validators import MinValueValidator, MaxValueValidator


class Order(models.Model):

    class PaymentMethod(models.TextChoices):
        COD = "COD", "Cash on Delivery"
        WALLET = "WALLET", "Wallet"
        RAZORPAY = "RAZORPAY", "Razorpay"

    class OrderStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        CONFIRMED = "CONFIRMED", "Confirmed"
        SHIPPED = "SHIPPED", "Shipped"
        OUT_FOR_DELIVERY = "OUT_FOR_DELIVERY", "Out for Delivery"
        DELIVERED = "DELIVERED", "Delivered"
        CANCELLED = "CANCELLED", "Cancelled"
        RETURN_REQUESTED = "RETURN_REQUESTED", "Return Requested"
        RETURNED = "RETURNED", "Returned"

    class PaymentStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PAID = "PAID", "Paid"
        FAILED = "FAILED", "Failed"
        REFUNDED = "REFUNDED", "Refunded"

    user = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name="orders"
    )

    order_number = models.CharField(
        max_length=30,
        unique=True
    )

    idempotency_key = models.CharField(
        max_length=100,
        unique=True,
        null=True,
        blank=True
    )

    shipping_address = models.JSONField()

    subtotal = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    shipping_charge = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    tax_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    total_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    coupon = models.ForeignKey(
        'promotions.Coupon',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="orders"
    )

    coupon_code = models.CharField(
        max_length=50,
        blank=True
    )

    payment_method = models.CharField(
        max_length=20,
        choices=PaymentMethod.choices
    )

    payment_status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING
    )


        # Stock reservation expiry time (mainly for Razorpay)
    stock_reserved_until = models.DateTimeField(
        null=True,
        blank=True
    )

    # Prevent stock from being restored more than once
    stock_released = models.BooleanField(default=False)

    status = models.CharField(
        max_length=30,
        choices=OrderStatus.choices,
        default=OrderStatus.PENDING
    )

    cancel_reason = models.TextField(blank=True)

    return_reason = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'accounts_order'
        ordering = ["-created_at"]

    def __str__(self):
        return self.order_number


class OrderItem(models.Model):

    order = models.ForeignKey(
        'orders.Order',
        on_delete=models.CASCADE,
        related_name="items"
    )

    product = models.ForeignKey(
        'products.Product',
        on_delete=models.PROTECT,
        related_name="order_items"
    )

    variant = models.ForeignKey(
        'products.ProductVariant',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="order_items"
    )

    product_name = models.CharField(max_length=255)

    variant_details = models.CharField(
        max_length=255,
        blank=True
    )

    sku = models.CharField(max_length=100, blank=True)

    quantity = models.PositiveIntegerField()

    unit_price = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    total_price = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.product_name} - {self.quantity}"

    class Meta:
        db_table = 'accounts_orderitem'


class OrderStatusHistory(models.Model):

    order = models.ForeignKey(
        'orders.Order',
        on_delete=models.CASCADE,
        related_name="status_history"
    )

    old_status = models.CharField(
        max_length=30,
        choices=Order.OrderStatus.choices,
        blank=True
    )

    new_status = models.CharField(
        max_length=30,
        choices=Order.OrderStatus.choices
    )

    note = models.TextField(blank=True)

    changed_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="order_status_changes"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounts_orderstatushistory'
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.order.order_number}: {self.new_status}"


class OrderCancellation(models.Model):

    class CancellationStatus(models.TextChoices):
        REQUESTED = "REQUESTED", "Requested"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    order = models.ForeignKey(
        'orders.Order',
        on_delete=models.CASCADE,
        related_name="cancellations"
    )

    reason = models.TextField()

    cancellation_status = models.CharField(
        max_length=20,
        choices=CancellationStatus.choices,
        default=CancellationStatus.REQUESTED
    )

    admin_note = models.TextField(blank=True)

    cancelled_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="order_cancellations"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Cancellation - {self.order.order_number}"

    class Meta:
        db_table = 'accounts_ordercancellation'


class OrderCancellationItem(models.Model):

    cancellation = models.ForeignKey(
        'orders.OrderCancellation',
        on_delete=models.CASCADE,
        related_name="items"
    )

    order_item = models.ForeignKey(
        'orders.OrderItem',
        on_delete=models.PROTECT,
        related_name="cancellation_items"
    )

    quantity = models.PositiveIntegerField()

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return (
            f"{self.order_item.product_name} - "
            f"{self.quantity}"
        )

    class Meta:
        db_table = 'accounts_ordercancellationitem'
class ReturnRequest(models.Model):

    class ReturnStatus(models.TextChoices):
        REQUESTED = "REQUESTED", "Requested"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"
        PICKUP_SCHEDULED = "PICKUP_SCHEDULED", "Pickup Scheduled"
        RECEIVED = "RECEIVED", "Received"
        REFUNDED = "REFUNDED", "Refunded"

    order = models.ForeignKey(
        'orders.Order',
        on_delete=models.PROTECT,
        related_name="return_requests"
    )

    customer = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name="return_requests"
    )

    reason = models.TextField()

    status = models.CharField(
        max_length=30,
        choices=ReturnStatus.choices,
        default=ReturnStatus.REQUESTED
    )

    admin_note = models.TextField(blank=True)

    requested_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Return - {self.order.order_number}"

    class Meta:
        db_table = 'accounts_returnrequest'


class ReturnRequestItem(models.Model):

    return_request = models.ForeignKey(
        'orders.ReturnRequest',
        on_delete=models.CASCADE,
        related_name="items"
    )

    order_item = models.ForeignKey(
        'orders.OrderItem',
        on_delete=models.PROTECT,
        related_name="return_items"
    )

    quantity = models.PositiveIntegerField()

    reason = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.order_item.product_name} - {self.quantity}"

    class Meta:
        db_table = 'accounts_returnrequestitem'


class ReturnRequestImage(models.Model):

    return_item = models.ForeignKey(
        'orders.ReturnRequestItem',
        on_delete=models.CASCADE,
        related_name="images"
    )

    image = models.ImageField(
        upload_to="returns/"
    )

    uploaded_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Return Image - {self.return_item.id}"

    class Meta:
        db_table = 'accounts_returnrequestimage'


class Shipment(models.Model):

    class ShipmentStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PACKED = "PACKED", "Packed"
        SHIPPED = "SHIPPED", "Shipped"
        IN_TRANSIT = "IN_TRANSIT", "In Transit"
        OUT_FOR_DELIVERY = "OUT_FOR_DELIVERY", "Out for Delivery"
        DELIVERED = "DELIVERED", "Delivered"
        FAILED = "FAILED", "Failed"
        RETURNED = "RETURNED", "Returned"

    order = models.OneToOneField(
        'orders.Order',
        on_delete=models.PROTECT,
        related_name="shipment"
    )

    courier_name = models.CharField(
        max_length=100,
        blank=True
    )

    tracking_number = models.CharField(
        max_length=150,
        blank=True
    )

    tracking_url = models.URLField(blank=True)

    status = models.CharField(
        max_length=30,
        choices=ShipmentStatus.choices,
        default=ShipmentStatus.PENDING
    )

    shipped_at = models.DateTimeField(
        null=True,
        blank=True
    )

    estimated_delivery = models.DateField(
        null=True,
        blank=True
    )

    delivered_at = models.DateTimeField(
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Shipment - {self.order.order_number}"

    class Meta:
        db_table = 'accounts_shipment'


class TrackingEvent(models.Model):

    shipment = models.ForeignKey(
        'orders.Shipment',
        on_delete=models.CASCADE,
        related_name="tracking_events"
    )

    status = models.CharField(max_length=100)

    location = models.CharField(
        max_length=255,
        blank=True
    )

    description = models.TextField(blank=True)

    event_time = models.DateTimeField()

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounts_trackingevent'
        ordering = ["-event_time"]

    def __str__(self):
        return f"{self.shipment.order.order_number} - {self.status}"
