from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.hashers import make_password
from rest_framework import serializers
from django.utils import timezone
from accounts.models import Address, User, PendingRegistration, EmailOTP, CustomerStatusLog, AdminActivityLog, AdminProfile,AdminSettings
from cart.models import Cart, CartItem, Wishlist, WishlistItem
from orders.models import Order, OrderItem, OrderCancellation, ReturnRequest, ReturnRequestItem, Shipment, TrackingEvent, OrderStatusHistory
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
from accounts.pricing import calculate_offer_price, get_active_offers, get_offer_badge, get_category_offer, product_has_offer


class CategorySerializer(serializers.ModelSerializer):

    class Meta:
        model = Category
        fields = [
            "id",
            "name",
            "description",
            "parent_category",
            "image",
            "is_published",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

    def validate_name(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Category name cannot be empty."
            )

        queryset = Category.objects.filter(
            name__iexact=value,
            is_deleted=False
        )

        if self.instance:
            queryset = queryset.exclude(
                pk=self.instance.pk
            )

        if queryset.exists():
            raise serializers.ValidationError(
                "This category already exists."
            )

        return value

    def validate_parent_category(self, value):

        if value and value.is_deleted:
            raise serializers.ValidationError(
                "Deleted category cannot be selected as a parent."
            )

        if self.instance and value:

            if value.id == self.instance.id:
                raise serializers.ValidationError(
                    "A category cannot be its own parent."
                )

            parent = value

            while parent is not None:

                if parent.id == self.instance.id:
                    raise serializers.ValidationError(
                        "Circular category relationship is not allowed."
                    )

                parent = parent.parent_category

        return value        


class CustomerCategorySerializer(CategorySerializer):

    offer_badge = serializers.SerializerMethodField()

    class Meta(CategorySerializer.Meta):
        fields = CategorySerializer.Meta.fields + [
            "offer_badge",
        ]

    def get_fields(self):
        fields = super().get_fields()

        fields.pop("is_deleted", None)
        fields.pop("is_published", None)

        return fields

    def get_offer_badge(self, obj):

        if not hasattr(self, "_active_offers"):
            self._active_offers = get_active_offers(
                show_on_home=True
            )

        offer = get_category_offer(
            obj,
            self._active_offers
        )

        if offer:
            return get_offer_badge(offer)

        return None


class ProductImageSerializer(serializers.ModelSerializer):

    class Meta:
        model = ProductImage
        fields = [
            "id",
            "product",
            "variant",
            "image",
            "is_primary",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "created_at",
        ]

    def validate_product(self, value):

        if value.is_deleted:
            raise serializers.ValidationError(
                "Cannot upload images for a deleted product."
            )

        if value.category.is_deleted:
            raise serializers.ValidationError(
                "Cannot upload images for a product with a deleted category."
            )

        return value

    def validate(self, data):

        product = data.get(
            "product",
            self.instance.product if self.instance else None
        )

        variant = data.get(
            "variant",
            self.instance.variant if self.instance else None
        )

        if not variant:
            raise serializers.ValidationError({
                "variant": "Images must be assigned to a product variant."
            })

        if product and variant.product_id != product.id:
            raise serializers.ValidationError({
                "variant": "This variant does not belong to the selected product."
            })

        return data


class ProductVariantSerializer(serializers.ModelSerializer):

    images = ProductImageSerializer(
        many=True,
        read_only=True
    )

    class Meta:
        model = ProductVariant
        fields = [
    "id",
    "product",
    "size",
    "color",
    "sku",
    "price",
    "stock",
    "low_stock_threshold",  
    "image",
    "images",
    "is_active",
    "created_at",
    "updated_at",
]

        read_only_fields = [
            "id",
            "created_at",
            "updated_at"
        ]

        extra_kwargs = {
            "product": {"read_only": True}
        }

    def validate_price(self, value):

        if value <= 0:
            raise serializers.ValidationError(
                "Price must be greater than zero."
            )

        return value

    def validate_sku(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("SKU cannot be empty.")

        duplicates = ProductVariant.objects.filter(sku__iexact=value)
        if self.instance:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError(
                "This SKU is already assigned to another product variant. "
                "Use a different SKU."
            )

        return value

    def validate_stock(self, value):

        if value < 0:
            raise serializers.ValidationError(
                "Stock cannot be negative."
            )

        return value


class CustomerProductVariantSerializer(serializers.ModelSerializer):
    images = ProductImageSerializer(many=True, read_only=True)

    discounted_price = serializers.SerializerMethodField()
    offer_discount_amount = serializers.SerializerMethodField()

    class Meta:
        model = ProductVariant
        fields = [
            "id",
            "size",
            "color",
            "price",
            "discounted_price",
            "offer_discount_amount",
            "stock",
            "image",
            "images",
        ]
        read_only_fields = fields

    def get_product_offer(self, obj):
        if "_active_offers" not in self.context:
            self.context["_active_offers"] = get_active_offers(
                show_on_home=False
            )

        return product_has_offer(
            obj.product,
            self.context["_active_offers"]
        )

    def get_discounted_price(self, obj):
        offer = self.get_product_offer(obj)

        if not offer:
            return None

        return calculate_offer_price(obj.price, offer)

    def get_offer_discount_amount(self, obj):
        offer = self.get_product_offer(obj)

        if not offer:
            return None

        discounted_price = calculate_offer_price(obj.price, offer)

        return obj.price - discounted_price


class ProductSerializer(serializers.ModelSerializer):

    images = ProductImageSerializer(
        many=True,
        read_only=True
    )

    variants = ProductVariantSerializer(
        many=True,
        read_only=True
    )

    class Meta:
        model = Product
        fields = [
            "id",
            "category",
            "name",
            "description",
            "collections",
            "price",
            "stock",
            "images",
            "variants",
            "is_published",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

    def validate_name(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Product name cannot be empty."
            )

        return value

    def validate_category(self, value):

        if value.is_deleted:
            raise serializers.ValidationError(
                "Cannot add product to a deleted category."
            )

        return value

    def validate(self, data):

        name = data.get(
            "name",
            self.instance.name if self.instance else ""
        )

        category = data.get(
            "category",
            self.instance.category if self.instance else None
        )

        if name:
            name = name.strip()

        if name and category:

            queryset = Product.objects.filter(
                name__iexact=name,
                category=category,
                is_deleted=False
            )

            if self.instance:
                queryset = queryset.exclude(
                    pk=self.instance.pk
                )

            if queryset.exists():
                raise serializers.ValidationError({
                    "name": "This product already exists in this category."
                })

        return data

    def validate_price(self, value):

        if value <= 0:
            raise serializers.ValidationError(
                "Product price must be greater than zero."
            )

        return value

    def validate_stock(self, value):

        if value < 0:
            raise serializers.ValidationError(
                "Stock cannot be negative."
            )

        return value

    def validate_collections(self, value):

        for collection in value:
            if collection.is_deleted:
                raise serializers.ValidationError(
                    f"'{collection.name}' is deleted and cannot be assigned."
                )

        return value


class CustomerProductSerializer(ProductSerializer):
    collections = serializers.SerializerMethodField()
    offer_badge = serializers.SerializerMethodField()
    discounted_price = serializers.SerializerMethodField()
    offer_discount_amount = serializers.SerializerMethodField()

    images = ProductImageSerializer(many=True, read_only=True)
    variants = CustomerProductVariantSerializer(
        many=True,
        read_only=True
    )

    class Meta(ProductSerializer.Meta):
        fields = ProductSerializer.Meta.fields + [
            "offer_badge",
            "discounted_price",
            "offer_discount_amount",
        ]

    def get_product_offer(self, obj):
        if "_active_offers" not in self.context:
            self.context["_active_offers"] = get_active_offers(
                show_on_home=False
            )

        return product_has_offer(
            obj,
            self.context["_active_offers"]
        )

    def get_offer_badge(self, obj):
        offer = self.get_product_offer(obj)

        if offer:
            return get_offer_badge(offer)

        return None

    def get_discounted_price(self, obj):
        offer = self.get_product_offer(obj)

        if not offer:
            return None

        return calculate_offer_price(obj.price, offer)

    def get_offer_discount_amount(self, obj):
        offer = self.get_product_offer(obj)

        if not offer:
            return None

        discounted_price = calculate_offer_price(obj.price, offer)

        return obj.price - discounted_price

    def get_fields(self):
        fields = super().get_fields()
        fields.pop("is_deleted", None)
        fields.pop("is_published", None)
        return fields

    def get_collections(self, obj):
        collections = obj.collections.filter(
            is_published=True,
            is_deleted=False
        )

        return CollectionSerializer(
            collections,
            many=True
        ).data


class CollectionSerializer(serializers.ModelSerializer):

    class Meta:
        model = Collection
        fields = [
            "id",
            "name",
            "description",
            "image",
            "is_published",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

    def validate_name(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Collection name cannot be empty."
            )

        queryset = Collection.objects.filter(
            name__iexact=value
        )

        if self.instance:
            queryset = queryset.exclude(
                pk=self.instance.pk
            )

        if queryset.exists():
            raise serializers.ValidationError(
                "This collection already exists."
            )

        return value


class CustomerCollectionSerializer(CollectionSerializer):

    offer_badge = serializers.SerializerMethodField()

    class Meta(CollectionSerializer.Meta):
        fields = CollectionSerializer.Meta.fields + [
            "offer_badge",
        ]

    def get_fields(self):
        fields = super().get_fields()

        fields.pop("is_deleted", None)
        fields.pop("is_published", None)

        return fields

    def get_offer_badge(self, obj):

        if not hasattr(self, "_active_offers"):
            self._active_offers = get_active_offers(
                show_on_home=True
            )

        products = obj.products.filter(
            is_published=True,
            is_deleted=False,
            category__is_published=True,
            category__is_deleted=False,
        )

        for product in products:

            offer = product_has_offer(
                product,
                self._active_offers
            )

            if offer:
                return get_offer_badge(offer)

        return None        


class ProductReviewSerializer(serializers.ModelSerializer):

    product_name = serializers.CharField(
        source="product.name",
        read_only=True
    )
    customer_name = serializers.SerializerMethodField()

    def get_customer_name(self, obj):
        full_name = obj.customer.get_full_name().strip()
        return full_name or obj.customer.email

    class Meta:
        model = ProductReview
        fields = [
    "id",
    "product",
    "product_name",
    "customer_name",
    "order_item",
    "rating",
    "title",
    "comment",
    "status",
    "created_at",
    "updated_at",
]
        read_only_fields = [
            "id",
            "product",
            "product_name",
            "status",
            "created_at",
            "updated_at",
        ]

    def validate_order_item(self, value):

        request = self.context.get("request")

        if not request or not request.user.is_authenticated:
            raise serializers.ValidationError(
                "Please login to submit a review."
            )

        if value.order.user_id != request.user.id:
            raise serializers.ValidationError(
                "You can review only your own purchases."
            )

        if value.order.status != Order.OrderStatus.DELIVERED:
            raise serializers.ValidationError(
                "You can review only delivered orders."
            )

        existing_review = ProductReview.objects.filter(
            customer=request.user,
            order_item=value
        )

        if self.instance:

            existing_review = existing_review.exclude(
                pk=self.instance.pk
            )

            if self.instance.order_item_id != value.id:
                raise serializers.ValidationError(
                    "You cannot change the purchase linked to this review."
                )

        if existing_review.exists():
            raise serializers.ValidationError(
                "You have already reviewed this product."
            )

        return value

    def validate(self, data):

        request = self.context.get("request")

        if not request or not request.user.is_authenticated:
            raise serializers.ValidationError(
                "Please login to continue."
            )

        if self.instance:

            if self.instance.customer_id != request.user.id:
                raise serializers.ValidationError(
                    "You cannot edit another customer's review."
                )

        elif not data.get("order_item"):
            raise serializers.ValidationError({
                "order_item": "Order item is required."
            })

        order_item = data.get(
            "order_item",
            self.instance.order_item if self.instance else None
        )

        if order_item:
            data["product"] = order_item.product

        return data

    def create(self, validated_data):

        request = self.context["request"]
        validated_data["customer"] = request.user

        return super().create(validated_data)



class InventoryMovementSerializer(serializers.ModelSerializer):

    product_name = serializers.CharField(
        source="variant.product.name",
        read_only=True
    )

    variant_sku = serializers.CharField(
        source="variant.sku",
        read_only=True
    )

    performed_by = serializers.SerializerMethodField()

    class Meta:
        model = InventoryMovement
        fields = [
            "id",
            "variant",
            "product_name",
            "variant_sku",
            "movement_type",
            "quantity",
            "previous_stock",
            "new_stock",
            "note",
            "performed_by",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "product_name",
            "variant_sku",
            "previous_stock",
            "new_stock",
            "performed_by",
            "created_at",
        ]

    def get_performed_by(self, obj):
        if not obj.performed_by:
            return "System"

        full_name = obj.performed_by.get_full_name().strip()

        return full_name or obj.performed_by.email


class AdminProductReviewSerializer(serializers.ModelSerializer):

    customer_email = serializers.CharField(
        source="customer.email",
        read_only=True
    )

    product_name = serializers.CharField(
        source="product.name",
        read_only=True
    )

    class Meta:
        model = ProductReview
        fields = [
            "id",
            "customer",
            "customer_email",
            "product",
            "product_name",
            "order_item",
            "rating",
            "title",
            "comment",
            "status",
            "created_at",
            "updated_at",
        ]

        read_only_fields = fields
