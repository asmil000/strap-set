from django.db import models
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.validators import MinValueValidator, MaxValueValidator


class Category(models.Model):
    name= models.CharField(max_length=100,unique=True)

    description=models.TextField(blank=True)

    parent_category = models.ForeignKey(
    "Category",
    on_delete=models.SET_NULL,
    null=True,
    blank=True,
    related_name="subcategories"
)

    image = models.ImageField(upload_to="categories/",
                    blank=True,
                    null=True)

    is_published=models.BooleanField(default=True)

    is_deleted=models.BooleanField(default=False)

    created_at =models.DateTimeField(auto_now_add=True)


    updated_at = models.DateTimeField(auto_now=True)


    def __str__(self):
        return self.name

    class Meta:
        db_table = 'accounts_category'


class Collection(models.Model):

    name = models.CharField(max_length=100, unique=True)

    description = models.TextField(blank=True)

    image = models.ImageField(
        upload_to="collections/",
        blank=True,
        null=True
    )

    is_published = models.BooleanField(default=False)

    is_deleted = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'accounts_collection'


class Product(models.Model):



    category=models.ForeignKey('products.Category',on_delete=models.PROTECT,
    related_name="products")

    collections = models.ManyToManyField(
    'products.Collection', db_table='accounts_product_collections',
    blank=True,
    related_name="products"
)

    name = models.CharField(max_length=200)

    description = models.TextField(blank=True)

    price = models.DecimalField(max_digits=10,decimal_places=2)



    stock = models.PositiveIntegerField(default = 0)

    image = models.ImageField(upload_to = "products/",blank=True,
    null=True)


    is_published = models.BooleanField(default=False)


    is_deleted = models.BooleanField(default=False)


    created_at = models.DateField(auto_now_add=True)

    updated_at = models.DateField(auto_now=True)
    

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'accounts_product'


class ProductVariant(models.Model):

    

    SIZE_CHOICES = [
        ("30", "30"),
        ("32", "32"),
        ("34", "34"),
        ("36", "36"),
        ("38", "38"),
        ("40", "40"),
        ("S", "S"),
        ("M", "M"),
        ("L", "L"),
        ("XL", "XL"),
    ]

    COLOR_CHOICES = [
        ("BLACK", "Black"),
        ("BROWN", "Brown"),
        ("TAN", "Tan"),
        ("OFF WHITE","Off White"),
    ]

    product = models.ForeignKey(
        'products.Product',
        on_delete=models.CASCADE,
        related_name="variants"
    )

    size = models.CharField(
        max_length=10,
        choices=SIZE_CHOICES
    )

    color = models.CharField(
        max_length=10,
        choices=COLOR_CHOICES
    )

    sku = models.CharField(
        max_length=100,
        unique=True
    )

    price = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    stock = models.PositiveIntegerField(default=0)

    low_stock_threshold = models.PositiveIntegerField(default=2)

    image = models.ImageField(
        upload_to="product_variants/",
        blank=True,
        null=True
    )

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'accounts_productvariant'
        constraints = [
            models.UniqueConstraint(
                fields=["product", "size", "color"],
                name="unique_product_variant"
            )
        ]

    def __str__(self):
        return f"{self.product.name} - {self.color} - {self.size}"


class InventoryMovement(models.Model):

    class MovementType(models.TextChoices):
        STOCK_IN = "STOCK_IN", "Stock In"
        STOCK_OUT = "STOCK_OUT", "Stock Out"
        ADJUSTMENT = "ADJUSTMENT", "Adjustment"
        ORDER = "ORDER", "Order"
        RETURN = "RETURN", "Return"

    variant = models.ForeignKey(
        'products.ProductVariant',
        on_delete=models.PROTECT,
        related_name="inventory_movements"
    )

    movement_type = models.CharField(
        max_length=20,
        choices=MovementType.choices
    )

    quantity = models.IntegerField()

    previous_stock = models.PositiveIntegerField()

    new_stock = models.PositiveIntegerField()

    note = models.TextField(blank=True)

    performed_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="inventory_movements"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounts_inventorymovement'
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.variant.sku} - {self.movement_type}"


class ProductImage(models.Model):

    product = models.ForeignKey(
        'products.Product',
        on_delete=models.CASCADE,
        related_name="images"
    )

    variant = models.ForeignKey(
        'products.ProductVariant',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="images"
    )

    image = models.ImageField(
        upload_to="product_images/"
    )

    is_primary = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):

        if self.is_primary:
            ProductImage.objects.filter(
                product=self.product,
                variant=self.variant,
                is_primary=True
            ).exclude(
                pk=self.pk
            ).update(is_primary=False)

        super().save(*args, **kwargs)

    def __str__(self):
        if self.variant:
            return f"Image for {self.product.name} - {self.variant.color}"
        return f"Image for {self.product.name}"

    class Meta:
        db_table = 'accounts_productimage'


class ProductReview(models.Model):

    class ReviewStatus(models.TextChoices):
        APPROVED = "APPROVED", "Visible"
        HIDDEN = "HIDDEN", "Hidden"

    customer = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name="product_reviews"
    )

    product = models.ForeignKey(
        'products.Product',
        on_delete=models.CASCADE,
        related_name="reviews"
    )

    order_item = models.ForeignKey(
        'orders.OrderItem',
        on_delete=models.PROTECT,
        related_name="reviews"
    )

    rating = models.PositiveSmallIntegerField(
        validators=[
            MinValueValidator(1),
            MaxValueValidator(5)
        ]
    )

    title = models.CharField(
        max_length=200,
        blank=True
    )

    comment = models.TextField(blank=True)

    status = models.CharField(
        max_length=20,
        choices=ReviewStatus.choices,
        default=ReviewStatus.APPROVED
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'accounts_productreview'
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["customer", "product"],
                name="unique_customer_review_per_product"
            )
        ]

    def __str__(self):
        return f"{self.customer.email} - {self.product.name}"

class ReviewModeration(models.Model):

    review = models.OneToOneField(
        'products.ProductReview',
        on_delete=models.CASCADE,
        related_name="moderation"
    )

    moderated_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="review_moderations"
    )

    admin_note = models.TextField(blank=True)

    moderated_at = models.DateTimeField(
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Review Moderation - {self.review_id}"

    class Meta:
        db_table = 'accounts_reviewmoderation'
