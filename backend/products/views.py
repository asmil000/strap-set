from rest_framework.generics import(
    ListCreateAPIView,RetrieveUpdateDestroyAPIView,
    RetrieveAPIView
)
from decimal import Decimal, ROUND_HALF_UP
from django.db.models import (
    Q, OuterRef, Subquery, Sum, Exists,
    Case, When, F, Value, IntegerField, Count
)
from products.serializers import AdminProductReviewSerializer
from products.models import ProductReview
from products.serializers import ProductReviewSerializer
from products.serializers import InventoryMovementSerializer
from orders.serializers import OrderSerializer
from reportlab.pdfgen import canvas
from django.http import Http404,HttpResponse
from accounts.pricing import get_active_offers, product_has_offer, calculate_offer_price

from orders.serializers import ReturnRequestSerializer, ShipmentSerializer
from payments.serializers import RefundSerializer
from products.serializers import CustomerCollectionSerializer
from products.serializers import CustomerCategorySerializer
from django.utils import timezone
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny
from promotions.models import Offer
from promotions.serializers import OfferSerializer
from products.serializers import CustomerProductVariantSerializer
from django.db.models.functions import Coalesce
from promotions.serializers import CouponSerializer, OfferSerializer
import uuid
import razorpay

from orders.models import Order, OrderItem, OrderStatusHistory, OrderCancellation, ReturnRequest
from payments.models import Payment, Wallet, WalletTransaction
from products.models import InventoryMovement
from promotions.models import Coupon, CouponUsage, Offer
from orders.serializers import OrderCancellationSerializer
from orders.serializers import OrderStatusHistorySerializer
from products.serializers import ProductImageSerializer
from products.models import Collection, ProductImage
from products.serializers import CollectionSerializer, CustomerProductSerializer
from cart.models import Wishlist, WishlistItem
from cart.serializers import WishlistItemSerializer
from django.shortcuts import get_object_or_404
from cart.models import Cart, CartItem
from cart.serializers import CartItemSerializer
from products.models import Product, ProductVariant
from products.serializers import ProductVariantSerializer
from products.serializers import ProductSerializer
from products.models import Category
from products.serializers import CategorySerializer
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from rest_framework import generics,serializers,status
from django.db import transaction
from rest_framework.views import APIView
from rest_framework.response import Response
from django.contrib.auth import authenticate
from rest_framework_simplejwt.tokens import RefreshToken
from datetime import timedelta
import secrets
from django.db import models
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import (
    MultiPartParser,
    FormParser,
    JSONParser
)
from payments.models import Payment
from django.core.mail import send_mail
from django.conf import settings
from django.contrib.auth.hashers import make_password, check_password
from accounts.models import PasswordResetOTP
from accounts.models import Address
from accounts.auth_serializers import AddressSerializer
from accounts.auth_serializers import RegisterSerializer, validate_password_requirements
from accounts.models import EmailOTP, User, PendingRegistration, EmailChangeOTP
from accounts.utils import send_otp_email, send_password_reset_otp_email, send_password_reset_success_email
from promotions.serializers import CouponSerializer, CustomerCouponSerializer, OfferSerializer
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.filters import SearchFilter
from accounts.permissions import IsAdminUser, IsActiveCustomer, IsNotBlockedCustomer
from accounts.pagination import CustomerListPagination
from products.pagination import CustomerProductPagination



class AdminCategoryListCreateView(generics.ListCreateAPIView):

    serializer_class = CategorySerializer
    permission_classes = [IsAdminUser]
    pagination_class = CustomerListPagination

    def get_queryset(self):

        queryset = Category.objects.filter(
            is_deleted=False
        )

        # CATEGORY SEARCH
        search_query = self.request.query_params.get(
            "search", ""
        ).strip()

        if search_query:
            queryset = queryset.filter(
                Q(name__icontains=search_query) |
                Q(description__icontains=search_query)
            )

        return queryset.order_by("-created_at")


class AdminCategoryDetailView(generics.RetrieveUpdateAPIView):

    serializer_class = CategorySerializer
    permission_classes = [IsAdminUser]
    

    def get_queryset(self):
        return Category.objects.filter(
            is_deleted=False
        )


class AdminCategoryDeleteView(APIView):

    permission_classes = [IsAdminUser]

    def delete(self, request, pk):

        try:
            category = Category.objects.get(
                pk=pk,
                is_deleted=False
            )
        except Category.DoesNotExist:
            return Response(
                {"error": "Category not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        category.is_deleted = True
        category.save(update_fields=["is_deleted"])

        return Response(
            {"message": "Category deleted successfully."},
            status=status.HTTP_200_OK
        )


class AdminProductListCreateView(generics.ListCreateAPIView):

    serializer_class = ProductSerializer
    permission_classes = [IsAdminUser]
    pagination_class = CustomerListPagination

    def get_queryset(self):

        queryset = Product.objects.filter(
            is_deleted=False,
            category__is_deleted=False
        )

        # ACTIVE VARIANT STOCK CALCULATION
        active_variants = ProductVariant.objects.filter(
            product_id=OuterRef("pk"),
            is_active=True
        )

        low_stock_variants = ProductVariant.objects.filter(
            product_id=OuterRef("pk"),
            is_active=True,
            stock__gt=0,
            stock__lt=F("low_stock_threshold")
        )

        variant_stock = (
            active_variants
            .values("product_id")
            .annotate(total_stock=Sum("stock"))
            .values("total_stock")[:1]
        )

        queryset = queryset.annotate(
            has_active_variants=Exists(active_variants),
            has_low_stock_variant=Exists(low_stock_variants),
            active_variant_stock=Subquery(variant_stock)
        ).annotate(
            effective_stock=Case(
                When(
                    has_active_variants=True,
                    then=Coalesce(
                        F("active_variant_stock"),
                        Value(0)
                    )
                ),
                default=F("stock"),
                output_field=IntegerField()
            )
        )

        # SEARCH
        search_query = self.request.query_params.get(
            "search", ""
        ).strip()

        if search_query:
            queryset = queryset.filter(
                Q(name__icontains=search_query) |
                Q(description__icontains=search_query) |
                Q(category__name__icontains=search_query) |
                Q(variants__color__icontains=search_query) |
                Q(variants__size__icontains=search_query)
            ).distinct()

        # CATEGORY FILTER
        category = self.request.query_params.get(
            "category", ""
        ).strip()

        if category:
            queryset = queryset.filter(
                category__name__iexact=category
            )

        # PUBLISHED STATUS FILTER
        product_status = self.request.query_params.get(
            "status", ""
        ).lower()

        if product_status == "published":
            queryset = queryset.filter(
                is_published=True
            )

        elif product_status == "unpublished":
            queryset = queryset.filter(
                is_published=False
            )

        # STOCK FILTER

        stock_filter = self.request.query_params.get(
            "stock", ""
        ).lower()

        if stock_filter == "in_stock":

            queryset = queryset.filter(
                Q(
                    has_active_variants=True,
                    effective_stock__gt=0,
                    has_low_stock_variant=False
                )
                |
                Q(
                    has_active_variants=False,
                    effective_stock__gte=2
                )
            )

        elif stock_filter == "low_stock":

            queryset = queryset.filter(
                Q(
                    has_active_variants=True,
                    has_low_stock_variant=True
                )
                |
                Q(
                    has_active_variants=False,
                    effective_stock__gt=0,
                    effective_stock__lt=2
                )
            )

        elif stock_filter == "out_of_stock":

            queryset = queryset.filter(
                effective_stock=0
            )

        # SORTING
        sort_by = self.request.query_params.get(
            "sort", "newest"
        ).lower()

        sorting_options = {
            "newest": "-created_at",
            "price_low": "price",
            "price_high": "-price",
        }

        ordering = sorting_options.get(
            sort_by, "-created_at"
        )

        return queryset.order_by(ordering, "id")


class AdminProductDetailView(generics.RetrieveUpdateAPIView):

    serializer_class = ProductSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return Product.objects.filter(
            is_deleted=False,
            category__is_deleted=False
        )

    def perform_update(self, serializer):

        with transaction.atomic():

            # Save product changes only.
            # Do not delete cart or wishlist items on unpublish.
            serializer.save()


class AdminProductDeleteView(APIView):
    permission_classes = [IsAdminUser]

    def delete(self, request, pk):
        try:
            product = Product.objects.get(
                pk=pk,
                is_deleted=False
            )
        except Product.DoesNotExist:
            return Response(
                {"error": "Product not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        with transaction.atomic():

            product.is_deleted = True
            product.is_published = False
            product.save(update_fields=["is_deleted", "is_published"])

            CartItem.objects.filter(product=product).delete()
            WishlistItem.objects.filter(product=product).delete()

        return Response(
            {"message": "Product deleted successfully."},
            status=status.HTTP_200_OK
        )


class AdminProductVariantListCreateView(generics.ListCreateAPIView):

    serializer_class = ProductVariantSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        queryset = ProductVariant.objects.filter(
            product_id=self.kwargs["product_id"],
            product__is_deleted=False
        )

        # Filter by size
        size = self.request.query_params.get("size")
        if size:
            queryset = queryset.filter(size=size)

        # Filter by color
        color = self.request.query_params.get("color")
        if color:
            queryset = queryset.filter(color=color.upper())

        # Filter by active status
        is_active = self.request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(
                is_active=is_active.lower() == "true"
            )

        return queryset.order_by("-created_at")

    def perform_create(self, serializer):
        product = get_object_or_404(
            Product,
            id=self.kwargs["product_id"],
            is_deleted=False
        )

        serializer.save(product=product)


class AdminProductVariantDetailView(generics.RetrieveUpdateAPIView):

    serializer_class = ProductVariantSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return ProductVariant.objects.filter(
            product_id=self.kwargs["product_id"],
            product__is_deleted=False
        )

    def perform_update(self, serializer):

        with transaction.atomic():

            variant = ProductVariant.objects.select_for_update().get(
                pk=self.get_object().pk
            )

            previous_stock = variant.stock

            updated_variant = serializer.save()

            new_stock = updated_variant.stock

            if previous_stock != new_stock:

                InventoryMovement.objects.create(
                    variant=updated_variant,
                    movement_type=(
                        InventoryMovement.MovementType.STOCK_IN
                        if new_stock > previous_stock
                        else InventoryMovement.MovementType.ADJUSTMENT
                    ),
                    quantity=new_stock - previous_stock,
                    previous_stock=previous_stock,
                    new_stock=new_stock,
                    note="Stock updated by admin.",
                    performed_by=self.request.user
                )



class AdminProductVariantDeleteView(APIView):

    permission_classes = [IsAdminUser]

    def delete(self, request, product_id, pk):

        with transaction.atomic():

            variant = get_object_or_404(
                ProductVariant.objects.select_for_update(),
                id=pk,
                product_id=product_id,
                product__is_deleted=False,
                is_active=True
            )

            variant.is_active = False
            variant.save(
                update_fields=["is_active", "updated_at"]
            )

        return Response(
            {
                "message": "Product variant deactivated successfully."
            },
            status=status.HTTP_200_OK
        )

class AdminInventoryMovementListView(generics.ListAPIView):

    serializer_class = InventoryMovementSerializer
    permission_classes = [IsAdminUser]
    pagination_class = None

    def get_queryset(self):

        queryset = InventoryMovement.objects.select_related(
            "variant",
            "variant__product",
            "performed_by"
        ).filter(
            variant__product__is_deleted=False
        )

        search = self.request.query_params.get(
            "search", ""
        ).strip()

        if search:
            queryset = queryset.filter(
                Q(variant__product__name__icontains=search) |
                Q(variant__sku__icontains=search)
            )

        movement_type = self.request.query_params.get(
            "movement_type", ""
        ).strip().upper()

        if movement_type:
            queryset = queryset.filter(
                movement_type=movement_type
            )

        return queryset.order_by("-created_at")

    def post(self, request):

        variant_id = request.data.get("variant_id")
        quantity = request.data.get("quantity")
        note = request.data.get("note", "")

        movement_type = request.data.get(
            "movement_type", "STOCK_IN"
        )

        if not isinstance(movement_type, str):
            return Response(
                {"error": "Invalid movement type."},
                status=status.HTTP_400_BAD_REQUEST
            )

        movement_type = movement_type.strip().upper()

        if movement_type not in ["STOCK_IN", "STOCK_OUT"]:
            return Response(
                {"error": "Movement type must be STOCK_IN or STOCK_OUT."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            variant_id = int(variant_id)
            quantity = int(quantity)

            if variant_id <= 0 or quantity <= 0:
                raise ValueError

        except (TypeError, ValueError):
            return Response(
                {"error": "Valid variant_id and positive quantity are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not isinstance(note, str):
            return Response(
                {"error": "Invalid note."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():

            variant = get_object_or_404(
                ProductVariant.objects.select_for_update(),
                pk=variant_id,
                product__is_deleted=False,
                is_active=True
            )

            previous_stock = variant.stock

            if movement_type == "STOCK_OUT":

                if quantity > previous_stock:
                    return Response(
                        {
                            "error": "Cannot reduce more stock than currently available."
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                new_stock = previous_stock - quantity
                recorded_quantity = -quantity

            else:

                new_stock = previous_stock + quantity
                recorded_quantity = quantity

            variant.stock = new_stock
            variant.save(
                update_fields=["stock", "updated_at"]
            )

            movement = InventoryMovement.objects.create(
                variant=variant,
                movement_type=movement_type,
                quantity=recorded_quantity,
                previous_stock=previous_stock,
                new_stock=new_stock,
                note=note or (
                    "Stock reduced by admin."
                    if movement_type == "STOCK_OUT"
                    else "Stock added by admin."
                ),
                performed_by=request.user
            )

        return Response(
            {
                "message": (
                    "Stock reduced successfully."
                    if movement_type == "STOCK_OUT"
                    else "Stock added successfully."
                ),
                "movement": InventoryMovementSerializer(movement).data,
                "previous_stock": previous_stock,
                "quantity": quantity,
                "new_stock": new_stock
            },
            status=status.HTTP_201_CREATED
        )



class CustomerProductListView(generics.ListAPIView):

    serializer_class = CustomerProductSerializer
    permission_classes = [IsNotBlockedCustomer]
    pagination_class = CustomerProductPagination

    def get_queryset(self):

        queryset = Product.objects.filter(
            is_published=True,
            is_deleted=False,
            category__is_published=True,
            category__is_deleted=False
        )

        # SEARCH
        search_query = self.request.query_params.get(
            "search", ""
        ).strip()

        if search_query:
            queryset = queryset.filter(
                Q(name__icontains=search_query) |
                Q(description__icontains=search_query) |
                Q(category__name__icontains=search_query) |
                Q(variants__color__icontains=search_query) |
                Q(variants__size__icontains=search_query)
            ).distinct()

        # CATEGORY FILTER
        category_id = self.request.query_params.get("category")

        if category_id:
            queryset = queryset.filter(category_id=category_id)

        # COLLECTION FILTER
        collection_id = self.request.query_params.get("collection")

        if collection_id:
            queryset = queryset.filter(
                collections__id=collection_id,
                collections__is_published=True,
                collections__is_deleted=False
            ).distinct()

        # OFFER FILTER
        offer_id = self.request.query_params.get("offer_id")

        if offer_id:

            # Validate offer ID
            try:
                offer_id = int(offer_id)
            except (TypeError, ValueError):
                return queryset.none()

            # Only currently active and valid offers
            now = timezone.now()

            offer = Offer.objects.filter(
                id=offer_id,
                is_active=True,
                start_date__lte=now,
                end_date__gt=now
            ).first()

            # Invalid, inactive or expired offer
            if not offer:
                return queryset.none()

            offer_filter = Q()

            # PRODUCT OFFER
            if offer.offer_type in [
                Offer.OfferType.PRODUCT,
                Offer.OfferType.BOTH
            ]:
                product_ids = offer.products.values_list(
                    "id",
                    flat=True
                )

                offer_filter |= Q(id__in=product_ids)

            # CATEGORY OFFER
            if offer.offer_type in [
                Offer.OfferType.CATEGORY,
                Offer.OfferType.BOTH
            ]:

                category_ids = set(
                    offer.categories.values_list(
                        "id",
                        flat=True
                    )
                )

                # Include subcategories when enabled
                if offer.include_subcategories:

                    parent_ids = set(category_ids)

                    while parent_ids:

                        child_ids = set(
                            Category.objects.filter(
                                parent_category_id__in=parent_ids,
                                is_deleted=False
                            ).values_list(
                                "id",
                                flat=True
                            )
                        )

                        # Avoid processing the same category again
                        child_ids -= category_ids

                        category_ids.update(child_ids)
                        parent_ids = child_ids

                if category_ids:
                    offer_filter |= Q(
                        category_id__in=category_ids
                    )

            # Only products eligible for this offer
            if offer_filter:
                queryset = queryset.filter(
                    offer_filter
                ).distinct()
            else:
                queryset = queryset.none()

        # SORTING
        sort_by = self.request.query_params.get(
            "sort", "newest"
        ).lower()

        sorting_options = {
            "newest": "-created_at",
            "price_low": "price",
            "price_high": "-price",
            "name_asc": "name",
            "name_desc": "-name",
        }

        ordering = sorting_options.get(sort_by, "-created_at")

        return queryset.order_by(ordering, "id")


class CustomerProductDetailView(generics.RetrieveAPIView):

    serializer_class =CustomerProductSerializer

    permission_classes = [IsNotBlockedCustomer]

    def get_queryset(self):
        return Product.objects.filter(
            is_published=True,
            is_deleted=False,
            category__is_published=True,
            category__is_deleted=False
        )


class CustomerProductVariantListView(generics.ListAPIView):

    serializer_class = ProductVariantSerializer

    permission_classes = [IsNotBlockedCustomer]

    def get_queryset(self):
        return ProductVariant.objects.filter(
            product_id=self.kwargs["product_id"],
            product__is_published=True,
            product__is_deleted=False,
            product__category__is_published=True,
            product__category__is_deleted=False,
            is_active=True
        ).order_by("size", "color")        


class CollectionListCreateView(ListCreateAPIView):
    permission_classes =[IsAdminUser]
    serializer_class = CollectionSerializer
    pagination_class = CustomerProductPagination
    

    def get_queryset(self):
        return Collection.objects.filter(
            is_deleted=False
        ).order_by("-created_at") 



class CustomerProductReviewListCreateView(generics.ListCreateAPIView):

    serializer_class = ProductReviewSerializer
    permission_classes = [IsNotBlockedCustomer]

    def get_queryset(self):
        return ProductReview.objects.filter(
            product_id=self.kwargs["product_id"],
            product__is_published=True,
            product__is_deleted=False,
            status=ProductReview.ReviewStatus.APPROVED
        ).select_related(
            "customer",
            "product",
            "order_item"
        ).order_by("-created_at")

    def perform_create(self, serializer):

        product = get_object_or_404(
            Product,
            id=self.kwargs["product_id"],
            is_published=True,
            is_deleted=False
        )

        # Check whether this customer has already reviewed this product
        if ProductReview.objects.filter(
            customer=self.request.user,
            product=product
        ).exists():

            from rest_framework.exceptions import ValidationError

            raise ValidationError({
                "review": "You have already reviewed this product."
            })

        # Save review as automatically visible
        serializer.save(
            customer=self.request.user,
            product=product,
            status=ProductReview.ReviewStatus.APPROVED
        )

class CollectionDetailView(RetrieveUpdateDestroyAPIView):
    serializer_class = CollectionSerializer
    permission_classes =[IsAdminUser]

    def get_queryset(self):
        return Collection.objects.filter(
            is_deleted=False
        )

    def perform_destroy(self, instance):
        instance.is_deleted = True
        instance.save(update_fields=["is_deleted"])   


class CustomerCollectionListView(generics.ListAPIView):
    serializer_class = CustomerCollectionSerializer
    permission_classes = [IsNotBlockedCustomer]

    def get_queryset(self):
        return Collection.objects.filter(
            is_published=True,
            is_deleted=False
        ).order_by("-created_at")              


class CustomerCategoryListView(generics.ListAPIView):
    serializer_class = CustomerCategorySerializer
    permission_classes = [IsNotBlockedCustomer]

    def get_queryset(self):
        return Category.objects.filter(
            is_published=True,
            is_deleted=False
        ).order_by("-created_at")        


class AdminProductImageListCreateView(generics.ListCreateAPIView):

    serializer_class = ProductImageSerializer
    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        return ProductImage.objects.filter(
            product__is_deleted=False,
            variant__isnull=False
        ).order_by("-created_at")


class AdminProductImageDetailView(generics.RetrieveUpdateDestroyAPIView):

    serializer_class = ProductImageSerializer
    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        return ProductImage.objects.filter(
            product__is_deleted=False,
            variant__isnull=False
        )

    def perform_destroy(self, instance):

        product = instance.product
        variant = instance.variant
        was_primary = instance.is_primary

        instance.delete()

        if was_primary:
            next_image = ProductImage.objects.filter(
                product=product,
                variant=variant
            ).order_by("created_at").first()

            if next_image:
                next_image.is_primary = True
                next_image.save(update_fields=["is_primary"])



class AdminProductReviewListView(generics.ListAPIView):

    serializer_class = AdminProductReviewSerializer
    permission_classes = [IsAdminUser]
    pagination_class = CustomerListPagination

    def get_queryset(self):

        queryset = ProductReview.objects.select_related(
            "customer",
            "product",
            "order_item"
        ).all()

        review_status = self.request.query_params.get(
            "status", ""
        ).strip().upper()

        if review_status in [
            ProductReview.ReviewStatus.APPROVED,
            ProductReview.ReviewStatus.HIDDEN,
        ]:
            queryset = queryset.filter(
                status=review_status
            )

        search = self.request.query_params.get(
            "search", ""
        ).strip()

        if search:
            queryset = queryset.filter(
                Q(customer__email__icontains=search) |
                Q(product__name__icontains=search) |
                Q(title__icontains=search) |
                Q(comment__icontains=search)
            )

        return queryset.order_by("-created_at")


class AdminProductReviewModerationView(APIView):

    permission_classes = [IsAdminUser]

    def patch(self, request, pk):

        review = get_object_or_404(
            ProductReview,
            pk=pk
        )

        new_status = request.data.get(
            "status", ""
        ).strip().upper()

        allowed_statuses = [
            ProductReview.ReviewStatus.APPROVED,
            ProductReview.ReviewStatus.HIDDEN,
        ]

        if new_status not in allowed_statuses:
            return Response(
                {
                    "error": "Status must be APPROVED or HIDDEN."
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        review.status = new_status
        review.save(
            update_fields=["status", "updated_at"]
        )

        return Response(
            {
                "message": (
                    "Review made visible successfully."
                    if new_status == ProductReview.ReviewStatus.APPROVED
                    else "Review hidden successfully."
                ),
                "review": AdminProductReviewSerializer(review).data
            },
            status=status.HTTP_200_OK
        )

    def delete(self, request, pk):

        review = get_object_or_404(
            ProductReview,
            pk=pk
        )

        review.delete()

        return Response(
            {
                "message": "Review deleted successfully."
            },
            status=status.HTTP_200_OK
        )

        

class CustomerReviewEligibilityView(APIView):

    permission_classes = [
        IsAuthenticated,
        IsActiveCustomer
    ]

    def get(self, request, product_id):

        has_reviewed = ProductReview.objects.filter(
            customer=request.user,
            product_id=product_id
        ).exists()

        eligible_items = []

        if not has_reviewed:

            order_items = OrderItem.objects.filter(
                order__user=request.user,
                order__status=Order.OrderStatus.DELIVERED,
                product_id=product_id
            ).select_related(
                "order",
                "product"
            ).order_by("-order__created_at")

            for item in order_items:

                eligible_items.append({
                    "order_item": item.id,
                    "order_number": item.order.order_number,
                    "product_name": item.product_name,
                    "purchased_at": item.order.created_at,
                })

        return Response(
            {
                "has_reviewed": has_reviewed,
                "can_review": len(eligible_items) > 0 and not has_reviewed,
                "eligible_items": [] if has_reviewed else eligible_items
            },
            status=status.HTTP_200_OK
        )
