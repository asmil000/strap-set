from django.db import models
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.validators import MinValueValidator, MaxValueValidator


class Payment(models.Model):

    class PaymentProvider(models.TextChoices):
        MANUAL = "MANUAL", "Manual"
        WALLET = "WALLET", "Wallet"
        RAZORPAY = "RAZORPAY", "Razorpay"

    class TransactionStatus(models.TextChoices):
        INITIATED = "INITIATED", "Initiated"
        PENDING = "PENDING", "Pending"
        SUCCESS = "SUCCESS", "Success"
        FAILED = "FAILED", "Failed"
        REFUNDED = "REFUNDED", "Refunded"

    order = models.ForeignKey(
        'orders.Order',
        on_delete=models.PROTECT,
        related_name="payments"
    )

    provider = models.CharField(
        max_length=20,
        choices=PaymentProvider.choices,
        default=PaymentProvider.MANUAL
    )

    transaction_id = models.CharField(
        max_length=150,
        blank=True
    )
    # Razorpay order 
    razorpay_order_id = models.CharField(
        max_length=150,
        unique=True,
        null=True,
        blank=True
    )

    # Razorpay payment ID
    razorpay_payment_id = models.CharField(
        max_length=150,
        unique=True,
        null=True,
        blank=True
    )

    # Signature received from Razorpay
    razorpay_signature = models.CharField(
        max_length=255,
        blank=True
    )

    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    status = models.CharField(
        max_length=20,
        choices=TransactionStatus.choices,
        default=TransactionStatus.INITIATED
    )

    payment_reference = models.CharField(
        max_length=150,
        blank=True
    )

    failure_reason = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.order.order_number} - {self.status}"

    class Meta:
        db_table = 'accounts_payment'




class Refund(models.Model):

    class RefundStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PROCESSING = "PROCESSING", "Processing"
        COMPLETED = "COMPLETED", "Completed"
        FAILED = "FAILED", "Failed"

    class RefundMethod(models.TextChoices):
        ORIGINAL_PAYMENT = "ORIGINAL_PAYMENT", "Original Payment"
        WALLET = "WALLET", "Wallet"
        MANUAL = "MANUAL", "Manual"

    order = models.ForeignKey(
        'orders.Order',
        on_delete=models.PROTECT,
        related_name="refunds"
    )

    payment = models.ForeignKey(
        'payments.Payment',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="refunds"
    )

    return_request = models.ForeignKey(
        'orders.ReturnRequest',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="refunds"
    )

    cancellation = models.OneToOneField(
        'orders.OrderCancellation',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="refund"
    )

    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    refund_method = models.CharField(
        max_length=30,
        choices=RefundMethod.choices,
        default=RefundMethod.ORIGINAL_PAYMENT
    )

    status = models.CharField(
        max_length=20,
        choices=RefundStatus.choices,
        default=RefundStatus.PENDING
    )

    refund_reference = models.CharField(
        max_length=150,
        blank=True
    )

    note = models.TextField(blank=True)

    processed_at = models.DateTimeField(
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Refund - {self.order.order_number}"

    class Meta:
        db_table = 'accounts_refund'
        constraints = [
            models.UniqueConstraint(
                fields=["return_request"],
                condition=models.Q(
                    return_request__isnull=False
                ),
                name="unique_refund_per_return_request"
            ),
        ]

class Wallet(models.Model):

    user = models.OneToOneField(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name="wallet"
    )

    balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Wallet - {self.user.email}"

    class Meta:
        db_table = 'accounts_wallet'


class WalletTransaction(models.Model):

    class TransactionType(models.TextChoices):
        CREDIT = "CREDIT", "Credit"
        DEBIT = "DEBIT", "Debit"

    class TransactionReason(models.TextChoices):
        REFUND = "REFUND", "Refund"
        ORDER_PAYMENT = "ORDER_PAYMENT", "Order Payment"
        ADMIN_ADJUSTMENT = "ADMIN_ADJUSTMENT", "Admin Adjustment"

    wallet = models.ForeignKey(
        'payments.Wallet',
        on_delete=models.PROTECT,
        related_name="transactions"
    )

    transaction_type = models.CharField(
        max_length=10,
        choices=TransactionType.choices
    )

    reason = models.CharField(
        max_length=30,
        choices=TransactionReason.choices
    )

    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    balance_after = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    order = models.ForeignKey(
        'orders.Order',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="wallet_transactions"
    )

    description = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounts_wallettransaction'
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.wallet.user.email} - {self.transaction_type} - {self.amount}"
