from django.contrib import admin

# Register your models here.

from products.models import ProductVariant
@admin.register(ProductVariant)
class ProductVariantAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "product",
        "size",
        "color",
        "sku",
        "price",
        "stock",
        "is_active",
    )

    list_filter = ("size", "color", "is_active")

    search_fields = ("product__name", "sku")