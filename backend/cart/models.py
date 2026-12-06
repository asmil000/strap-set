from django.db import models
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.validators import MinValueValidator, MaxValueValidator


class  Cart(models.Model):
    user = models.OneToOneField('accounts.User',on_delete=models.CASCADE,
    related_name="cart")


    created_at = models.DateField(auto_now_add=True)

    updated_at = models.DateField(auto_now=True)


    def __str__(self):
        return f"Cart - {self.user.email}"

    class Meta:
        db_table = 'accounts_cart'


class CartItem(models.Model):

    cart = models.ForeignKey(
        'cart.Cart',
        on_delete=models.CASCADE,
        related_name="items"
    )

    product = models.ForeignKey(
        'products.Product',
        on_delete=models.PROTECT,
        related_name="cart_items"
    )

    variant = models.ForeignKey(
    'products.ProductVariant',
    on_delete=models.PROTECT,
    null=True,
    blank=True,
    related_name="cart_items"
)

    quantity = models.PositiveIntegerField(default=1)

    added_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)    


    class Meta:
        db_table = 'accounts_cartitem'
        constraints = [
            models.UniqueConstraint(
                fields=["cart", "product", "variant"],
                name="unique_product_variant_per_cart",
                 nulls_distinct=False
        )
    ]


    def __str__(self):
        return f"{self.product.name} - {self.quantity}"


class Wishlist(models.Model):

    user = models.OneToOneField(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name="wishlist"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Wishlist - {self.user.email}"

    class Meta:
        db_table = 'accounts_wishlist'


class WishlistItem(models.Model):

    wishlist = models.ForeignKey(
        'cart.Wishlist',
        on_delete=models.CASCADE,
        related_name="items"
    )

    product = models.ForeignKey(
        'products.Product',
        on_delete=models.PROTECT,
        related_name="wishlist_items"
    )

    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounts_wishlistitem'
        constraints = [
            models.UniqueConstraint(
                fields=["wishlist", "product"],
                name="unique_product_per_wishlist"
            )
        ]

    def __str__(self):
        return f"{self.product.name} in wishlist"
