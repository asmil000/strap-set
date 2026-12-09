from accounts.auth_serializers import (
    AdminCustomerListSerializer,
    AdminAccountSerializer,
)
from rest_framework.generics import(
    ListCreateAPIView,RetrieveUpdateDestroyAPIView,
    RetrieveAPIView
)
from payments.models import Refund
from products.models import ProductReview
from decimal import Decimal, ROUND_HALF_UP
from django.db.models import (
    Q, OuterRef, Subquery, Sum, Exists,
    Case, When, F, Value, IntegerField, Count
)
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
from django.db.models.functions import Coalesce,TruncDate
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
from accounts.models import (
    EmailOTP,
    User,
    PendingRegistration,
    EmailChangeOTP,
    AdminSettings,
)
from accounts.utils import send_otp_email, send_password_reset_otp_email, send_password_reset_success_email
from promotions.serializers import CouponSerializer, CustomerCouponSerializer, OfferSerializer
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.filters import SearchFilter
from accounts.permissions import IsAdminUser, IsActiveCustomer, IsNotBlockedCustomer
from accounts.pagination import CustomerListPagination

from datetime import timedelta
from decimal import Decimal

from django.db import models
from django.db.models import Sum
from django.db.models.functions import Coalesce, TruncDate,TruncMonth
from django.utils import timezone

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from accounts.models import User
from orders.models import Order
from payments.models import Payment, Refund
from products.models import Product, ProductVariant, ProductReview
class RegisterView(generics.CreateAPIView):

    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    throttle_scope="register"

    def perform_create(self, serializer):
        serializer.save()


class VerifyOTPView(APIView):

    permission_classes = [AllowAny]
    throttle_scope="verify_otp"

    def post(self, request):

        email = request.data.get("email", "").strip().lower()
        otp = request.data.get("otp", "").strip()

        if not email or not otp:
            return Response(
                {"error": "Email and OTP are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            pending_registration = PendingRegistration.objects.get(
                email=email
            )
        except PendingRegistration.DoesNotExist:
            return Response(
                {"error": "Invalid email or OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        otp_record = EmailOTP.objects.filter(
            pending_registration=pending_registration,
            is_used=False
        ).order_by("-created_at").first()

        if not otp_record:
            return Response(
                {"error": "OTP not found or already used."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if otp_record.otp != otp:
            return Response(
                {"error": "Invalid OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if timezone.now() >=otp_record.expires_at:
            otp_record.is_used = True
            otp_record.save(update_fields=["is_used"])

            return Response(
                {"error": "OTP has expired. Please request a new one."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():

            user = User.objects.create_user(
                email=pending_registration.email,
                password=None,
                first_name=pending_registration.first_name,
                last_name=pending_registration.last_name,
                phone=pending_registration.phone,
                is_email_verified=True
            )

            user.password = pending_registration.password
            user.save(update_fields=["password"])

            otp_record.is_used = True
            otp_record.save(update_fields=["is_used"])

            pending_registration.delete()

        return Response(
            {
                "message": "Account created and email verified successfully!"
            },
            status=status.HTTP_200_OK
        )


class SendOTPView(APIView):

    permission_classes = [AllowAny]

    def post(self, request):

        email = request.data.get("email", "").strip().lower()

        try:
            pending_registration = PendingRegistration.objects.get(
                email=email
            )
        except PendingRegistration.DoesNotExist:
            return Response(
                {"error": "Registration not found."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Invalidate any previous unused OTP
        EmailOTP.objects.filter(
            pending_registration=pending_registration,
            is_used=False
        ).update(is_used=True)

        otp = f"{secrets.randbelow(1000000):06d}"

        EmailOTP.objects.create(
            pending_registration=pending_registration,
            otp=otp,
            expires_at=timezone.now() + timedelta(minutes=5)

        )

        send_otp_email(email, otp)

        return Response(
            {"message": "OTP sent successfully."},
            status=status.HTTP_200_OK
        )


class ResendOTPView(APIView):

    permission_classes = [AllowAny]
    throttle_scope="resend_otp"

    def post(self, request):

        email = request.data.get("email", "").strip().lower()

        if not email:
            return Response(
                {"error": "Email is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            pending_registration = PendingRegistration.objects.get(
                email=email
            )
        except PendingRegistration.DoesNotExist:
            return Response(
                {"error": "Unable to process this request."},
                status=status.HTTP_400_BAD_REQUEST
            )

        latest_otp = EmailOTP.objects.filter(
            pending_registration=pending_registration
        ).order_by("-created_at").first()

        if latest_otp:

            wait_time = latest_otp.created_at + timedelta(seconds=60)

            if timezone.now() < wait_time:
                return Response(
                    {
                        "error": "Please wait 60 seconds before requesting another OTP."
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS
                )

        EmailOTP.objects.filter(
            pending_registration=pending_registration,
            is_used=False
        ).update(is_used=True)

        otp = f"{secrets.randbelow(1000000):06d}"

        EmailOTP.objects.create(
            pending_registration=pending_registration,
            otp=otp,
            expires_at=timezone.now() + timedelta(minutes=5)
        )

        send_otp_email(pending_registration.email, otp)

        return Response(
            {"message": "A new OTP has been sent to your email."},
            status=status.HTTP_200_OK
        )


class CustomerLogin(APIView):

    permission_classes = [AllowAny]
    throttle_scope="login"

    def post(self, request):

        email = request.data.get("email", "").strip().lower()
        password = request.data.get("password", "")

        if not email or not password:
            return Response(
                {"error": "Email and password are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Authenticate user
        user = authenticate(
            request,
            email=email,
            password=password
        )

        if user is None:
            return Response(
                {"error": "Invalid email or password."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        # Only customer accounts can use this login
        if user.role != User.Role.CUSTOMER:
            return Response(
                {"error": "Please use the admin login page."},
                status=status.HTTP_403_FORBIDDEN
            )

        # Check email verification
        if not user.is_email_verified:
            return Response(
                {"error": "Please verify your email first."},
                status=status.HTTP_403_FORBIDDEN
            )

        # Check blocked account
        if user.account_status == User.AccountStatus.BLOCKED:
            return Response(
                {"error": "Your account has been blocked."},
                status=status.HTTP_403_FORBIDDEN
            )

        # Generate JWT tokens
        refresh = RefreshToken.for_user(user)

        return Response(
            {
                "message": "Login successful!",
                "refresh": str(refresh),
                "access": str(refresh.access_token),
                "user": {
                    "id": user.id,
                    "email": user.email,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "role": user.role
                }
            },
            status=status.HTTP_200_OK
        )


class GoogleLoginView(APIView):

    permission_classes = [AllowAny]

    def post(self, request):

        credential = request.data.get("credential")

        if not credential:
            return Response(
                {"error": "Google credential is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            # Verify Google ID token
            google_user = id_token.verify_oauth2_token(
                credential,
                google_requests.Request(),
                settings.GOOGLE_CLIENT_ID
            )

        except Exception as error:
           
            return Response(
                {"error": "Invalid Google authentication."},
                 status=status.HTTP_401_UNAUTHORIZED
    )

        # Check verified Google email
        email = google_user.get("email", "").strip().lower()

        if not email or not google_user.get("email_verified"):
            return Response(
                {"error": "Google email is not verified."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Find existing account
        user = User.objects.filter(
            email__iexact=email
        ).first()

        # Create new customer if account does not exist
        if user is None:

            user = User.objects.create_user(
                email=email,
                password=None,
                first_name=google_user.get("given_name", ""),
                last_name=google_user.get("family_name", ""),
                is_email_verified=True
            )

        # Google login is only for customer accounts
        if user.role != User.Role.CUSTOMER:
            return Response(
                {"error": "Please use the admin login page."},
                status=status.HTTP_403_FORBIDDEN
            )

        # Check blocked account
        if user.account_status == User.AccountStatus.BLOCKED:
            return Response(
                {"error": "Your account has been blocked."},
                status=status.HTTP_403_FORBIDDEN
            )

        # Google has verified this email
        if not user.is_email_verified:
            user.is_email_verified = True
            user.save(update_fields=["is_email_verified"])

        # Generate JWT tokens
        refresh = RefreshToken.for_user(user)

        return Response(
            {
                "message": "Google login successful!",
                "refresh": str(refresh),
                "access": str(refresh.access_token),
                "user": {
                    "id": user.id,
                    "email": user.email,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "role": user.role
                }
            },
            status=status.HTTP_200_OK
        )


class ForgotPasswordView(APIView):

    permission_classes = [AllowAny]
    throttle_scope ="forgot_password"

    def post(self, request):

        email = request.data.get("email", "").strip().lower()

        if not email:
            return Response(
                {"error": "Email is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            return Response(
                {"error": "No account found with this email."},
                status=status.HTTP_404_NOT_FOUND
            )

        latest_otp = PasswordResetOTP.objects.filter(
            user=user
        ).order_by("-created_at").first()

        if latest_otp:
            time_difference = timezone.now() - latest_otp.created_at

            if time_difference.total_seconds() < 60:
                return Response(
                {"error": "Please wait 60 seconds before requesting another OTP."},
                status=status.HTTP_429_TOO_MANY_REQUESTS
        )

        # Invalidate previous unused reset OTPs
        PasswordResetOTP.objects.filter(
            user=user,
            is_used=False
        ).update(is_used=True)

        # Generate a six-digit OTP
        otp = f"{secrets.randbelow(1000000):06d}"

        # Store hashed OTP
        PasswordResetOTP.objects.create(
            user=user,
            otp=make_password(otp),
            expires_at=timezone.now() + timedelta(minutes=5)
        )

        # Send OTP to registered email
        send_password_reset_otp_email(user.email, otp)

        return Response(
            {"message": "Password reset OTP sent successfully."},
            status=status.HTTP_200_OK
        )


class VerifyPasswordResetOTPView(APIView):

    permission_classes = [AllowAny]
    throttle_scope="verify_otp"

    def post(self, request):

        email = request.data.get("email", "").strip().lower()
        otp = request.data.get("otp", "").strip()

        if not email or not otp:
            return Response(
                {"error": "Email and OTP are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            return Response(
                {"error": "Invalid email or OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        otp_record = PasswordResetOTP.objects.filter(
            user=user,
            is_used=False
        ).order_by("-created_at").first()

        if not otp_record:
            return Response(
                {"error": "OTP not found or already used."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not check_password(otp, otp_record.otp):
            return Response(
                {"error": "Invalid OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if timezone.now() >= otp_record.expires_at:

            otp_record.is_used = True
            otp_record.save(update_fields=["is_used"])

            return Response(
                {"error": "OTP expired. Please request a new OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        return Response(
            {"message": "OTP verified successfully."},
            status=status.HTTP_200_OK
        )


class ResetPasswordView(APIView):

    permission_classes = [AllowAny]
    throttle_scope="reset_password"

    def post(self, request):

        email = request.data.get("email", "").strip().lower()
        otp = request.data.get("otp", "").strip()
        new_password = request.data.get("new_password", "")
        confirm_password = request.data.get("confirm_password", "")

        if not all([email, otp, new_password, confirm_password]):
            return Response(
                {"error": "All fields are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_password != confirm_password:
            return Response(
                {"error": "Passwords do not match."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            return Response(
                {"error": "Invalid reset request."},
                status=status.HTTP_400_BAD_REQUEST
            )

        otp_record = PasswordResetOTP.objects.filter(
            user=user,
            is_used=False
        ).order_by("-created_at").first()

        if not otp_record:
            return Response(
                {"error": "Invalid or expired OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not check_password(otp, otp_record.otp):
            return Response(
                {"error": "Invalid OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if timezone.now() >= otp_record.expires_at:

            otp_record.is_used = True
            otp_record.save(update_fields=["is_used"])

            return Response(
                {"error": "OTP expired. Please request a new OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Password validation
        try:
            validate_password(new_password, user)
            validate_password_requirements(new_password)

        except ValidationError as error:
            return Response(
                {"error": error.messages},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Save new password
        user.set_password(new_password)
        user.save(update_fields=["password"])

        otp_record.is_used = True
        otp_record.save(update_fields=["is_used"])

        send_password_reset_success_email(user.email)

        return Response(
            {"message": "Password reset successfully!"},
            status=status.HTTP_200_OK
        )


class ResendPasswordResetOTPView(APIView):
    permission_classes = [AllowAny]
    throttle_scope ="resend_otp"

    def post(self, request):

        email = request.data.get("email", "").strip().lower()

        if not email:
            return Response(
                {"error": "Email is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            return Response(
                {"error": "No account found with this email."},
                status=status.HTTP_404_NOT_FOUND
            )

        latest_otp = PasswordResetOTP.objects.filter(
            user=user
        ).order_by("-created_at").first()

        # 60-second resend cooldown
        if latest_otp:
            time_difference = timezone.now() - latest_otp.created_at

            if time_difference.total_seconds() < 60:
                return Response(
                    {"error": "Please wait 60 seconds before requesting another OTP."},
                    status=status.HTTP_429_TOO_MANY_REQUESTS
                )

        # Invalidate previous unused OTPs
        PasswordResetOTP.objects.filter(
            user=user,
            is_used=False
        ).update(is_used=True)

        # Generate new OTP
        otp = f"{secrets.randbelow(1000000):06d}"

        PasswordResetOTP.objects.create(
            user=user,
            otp=make_password(otp),
            expires_at=timezone.now() + timedelta(minutes=5)
        )

        # Send password reset resend email
        send_password_reset_otp_email(
            user.email,
            otp,
            is_resent=True
        )

        return Response(
            {"message": "A new password reset OTP has been sent."},
            status=status.HTTP_200_OK
        )


class CustomerProfileView(APIView):

    permission_classes = [IsAuthenticated,IsActiveCustomer]

    def get(self, request):

        user = request.user

        profile_image_url = None

        if user.profile_image:
            profile_image_url = request.build_absolute_uri(
                user.profile_image.url
            )

        return Response(
            {
                "user": {
                    "id": user.id,
                    "email": user.email,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "phone": user.phone,
                    "profile_image": profile_image_url,
                    "role": user.role
                }
            },
            status=status.HTTP_200_OK
        )


class UpdateProfileView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def patch(self, request):

        user = request.user

        first_name = request.data.get("first_name")
        last_name = request.data.get("last_name")
        phone = request.data.get("phone")

        if first_name is not None:
            user.first_name = first_name.strip()

        if last_name is not None:
            user.last_name = last_name.strip()

        if phone is not None:
            phone = phone.strip()

            if phone and not phone.isdigit():
                return Response(
                    {
                        "error": "Phone numbers must contain digits only."
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            user.phone = phone

        if "profile_image" in request.FILES:
            user.profile_image = request.FILES["profile_image"]

        user.save()

        profile_image_url = None

        if user.profile_image:
            profile_image_url = request.build_absolute_uri(
                user.profile_image.url
            )

        return Response(
            {
                "message": "Profile updated successfully!",
                "user": {
                    "id": user.id,
                    "email": user.email,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "phone": user.phone,
                    "profile_image": profile_image_url,
                    "role": user.role
                }
            },
            status=status.HTTP_200_OK
        )


class SendEmailChangeOTPView(APIView):

    permission_classes = [IsAuthenticated,IsActiveCustomer]

    def post(self, request):

        new_email = request.data.get("new_email", "").strip().lower()

        if not new_email:
            return Response(
                {"error": "New email is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check whether email is already registered
        if User.objects.filter(email__iexact=new_email).exclude(
            id=request.user.id
        ).exists():
            return Response(
                {"error": "This email is already registered."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check whether it is the current email
        if request.user.email.lower() == new_email:
            return Response(
                {"error": "This is already your current email."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Resend cooldown: 60 seconds
        recent_otp = EmailChangeOTP.objects.filter(
            user=request.user,
            new_email=new_email,
            is_used=False
        ).order_by("-created_at").first()

        if recent_otp and timezone.now() < recent_otp.created_at + timedelta(seconds=60):
            return Response(
                {"error": "Please wait 60 seconds before requesting another OTP."},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        # Generate and hash OTP
        otp = str(secrets.randbelow(900000) + 100000)

        EmailChangeOTP.objects.create(
            user=request.user,
            new_email=new_email,
            otp=make_password(otp),
            expires_at=timezone.now() + timedelta(minutes=5)
        )

        # Send OTP to new email
        try:
            send_mail(
                subject="STRAP SET - Email Change Verification",
                message=f"Your email verification code is {otp}. It expires in 5 minutes.",
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[new_email],
                fail_silently=False
            )

        except Exception:
            return Response(
                {"error": "Unable to send verification email. Please try again."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        return Response(
            {"message": "Verification code sent successfully."},
            status=status.HTTP_200_OK
        )


class VerifyEmailChangeOTPView(APIView):

    permission_classes = [IsAuthenticated,IsActiveCustomer]

    def post(self, request):

        otp = request.data.get("otp", "").strip()
        new_email = request.data.get("new_email", "").strip().lower()

        if not otp or not new_email:
            return Response(
                {"error": "Email and OTP are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        email_otp = EmailChangeOTP.objects.filter(
            user=request.user,
            new_email=new_email,
            is_used=False
        ).order_by("-created_at").first()

        if not email_otp:
            return Response(
                {"error": "Invalid or expired OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # OTP expiry: 5 minutes
        if timezone.now() >= email_otp.expires_at:
            email_otp.is_used = True
            email_otp.save(update_fields=["is_used"])

            return Response(
                {"error": "OTP has expired. Please request a new one."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Verify hashed OTP
        if not check_password(otp, email_otp.otp):
            return Response(
                {"error": "Incorrect OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check email availability again
        if User.objects.filter(email__iexact=new_email).exclude(
            id=request.user.id
        ).exists():
            return Response(
                {"error": "This email is already registered."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Update email only after successful verification
        request.user.email = new_email
        request.user.is_email_verified = True
        request.user.save(update_fields=["email", "is_email_verified"])

        email_otp.is_used = True
        email_otp.save(update_fields=["is_used"])

        return Response(
            {
                "message": "Email address updated successfully.",
                "user": {
                    "id": request.user.id,
                    "email": request.user.email,
                    "first_name": request.user.first_name,
                    "last_name": request.user.last_name,
                    "phone": request.user.phone,
                    "profile_image": (
                        request.build_absolute_uri(request.user.profile_image.url)
                        if request.user.profile_image
                        else None
                    ),
                    "role": request.user.role
                }
            },
            status=status.HTTP_200_OK
        )


class ChangePasswordView(APIView):

    permission_classes = [IsAuthenticated,IsActiveCustomer]

    def post(self, request):

        current_password = request.data.get("current_password", "")
        new_password = request.data.get("new_password", "")
        confirm_new_password = request.data.get("confirm_new_password", "")

        if not all([
            current_password,
            new_password,
            confirm_new_password
        ]):
            return Response(
                {"error": "All password fields are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not check_password(current_password, request.user.password):
            return Response(
                {"error": "Current password is incorrect."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_password != confirm_new_password:
            return Response(
                {"error": "New passwords do not match."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if current_password == new_password:
            return Response(
                {
                    "error": "New password must be different from current password."
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # Password validation
        try:
            validate_password(new_password, request.user)
            validate_password_requirements(new_password)

        except ValidationError as error:
            return Response(
                {"error": error.messages},
                status=status.HTTP_400_BAD_REQUEST
            )

        request.user.set_password(new_password)
        request.user.save(update_fields=["password"])

        return Response(
            {"message": "Password changed successfully!"},
            status=status.HTTP_200_OK
        )


class AddressListCreateView(ListCreateAPIView):
    serializer_class = AddressSerializer
    permission_classes = [IsAuthenticated,IsActiveCustomer]

    def get_queryset(self):
        return Address.objects.filter(
            user=self.request.user
        ).order_by("-is_default", "-created_at")

    def perform_create(self, serializer):
        user = self.request.user
        is_first_address = not Address.objects.filter(user=user).exists()
        make_default = serializer.validated_data.get(
            "is_default", False
        ) or is_first_address

        if make_default:
            Address.objects.filter(user=user).update(is_default=False)

        serializer.save(
            user=user,
            is_default=make_default
        )


class AddressDetailView(RetrieveUpdateDestroyAPIView):
    serializer_class = AddressSerializer
    permission_classes = [IsAuthenticated,IsActiveCustomer]



    def perform_destroy(self, instance):
        user = self.request.user
        was_default = instance.is_default

        instance.delete()

        if was_default:
            next_address = Address.objects.filter(
                user=user
            ).order_by("-created_at").first()

            if next_address:
                next_address.is_default = True
                next_address.save(update_fields=["is_default"])

    def get_queryset(self):
        return Address.objects.filter(
            user=self.request.user
        )

    def perform_update(self, serializer):
        make_default = serializer.validated_data.get(
            "is_default",
            serializer.instance.is_default
        )

        if make_default:
            Address.objects.filter(
                user=self.request.user
            ).exclude(
                pk=serializer.instance.pk
            ).update(is_default=False)

        serializer.save()


class AdminLoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):

        email = request.data.get("email", "").strip().lower()
        password = request.data.get("password", "")

        if not email or not password:
            return Response(
                {"error": "Email and password are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = authenticate(
            request,
            email=email,
            password=password
        )

        if user is None:
            user = authenticate(
                request,
                username=email,
                password=password
            )

        if user is None:
            return Response(
                {"error": "Invalid email or password."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        if user.role != User.Role.ADMIN:
            return Response(
                {"error": "You are not authorized to access the admin panel."},
                status=status.HTTP_403_FORBIDDEN
            )

        if user.account_status == User.AccountStatus.BLOCKED:
            return Response(
                {"error": "This admin account is blocked."},
                status=status.HTTP_403_FORBIDDEN
            )

        refresh = RefreshToken.for_user(user)

        return Response(
            {
                "message": "Admin login successful!",
                "refresh": str(refresh),
                "access": str(refresh.access_token),
                "user": {
                    "id": user.id,
                    "email": user.email,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "role": user.role
                }
            },
            status=status.HTTP_200_OK
        )
class AdminCustomerListView(generics.ListAPIView):

    serializer_class = AdminCustomerListSerializer
    permission_classes = [IsAdminUser]
    pagination_class = CustomerListPagination

    filter_backends = [SearchFilter]
    search_fields = [
        "first_name",
        "last_name",
        "email",
    ]

    def get_queryset(self):

        queryset = User.objects.filter(
            role=User.Role.CUSTOMER
        )

        # Account Status Filter
        account_status = self.request.query_params.get(
            "status", "all"
        ).lower()

        if account_status == "active":
            queryset = queryset.filter(
                account_status=User.AccountStatus.ACTIVE
            )

        elif account_status == "blocked":
            queryset = queryset.filter(
                account_status=User.AccountStatus.BLOCKED
            )

        # Sorting
        sort_by = self.request.query_params.get(
            "sort", "newest"
        ).lower()

        sorting_options = {
            "newest": "-created_at",
            "oldest": "created_at",
            "name_asc": "first_name",
            "name_desc": "-first_name",
        }

        ordering = sorting_options.get(
            sort_by, "-created_at"
        )

        return queryset.order_by(ordering, "id")


class AdminBlockCustomerView(APIView):

    permission_classes = [IsAdminUser]

    def post(self, request, pk):

        try:
            customer = User.objects.get(
                pk=pk,
                role=User.Role.CUSTOMER
            )

        except User.DoesNotExist:
            return Response(
                {"error": "Customer not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        customer.account_status = User.AccountStatus.BLOCKED
        customer.save(update_fields=["account_status"])

        return Response({
            "message": "Customer blocked successfully.",
            "account_status": customer.account_status
        })


class AdminUnblockCustomerView(APIView):

    permission_classes = [IsAdminUser]

    def post(self, request, pk):

        try:
            customer = User.objects.get(
                pk=pk,
                role=User.Role.CUSTOMER
            )

        except User.DoesNotExist:
            return Response(
                {"error": "Customer not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        customer.account_status = User.AccountStatus.ACTIVE
        customer.save(update_fields=["account_status"])

        return Response({
            "message": "Customer unblocked successfully.",
            "account_status": customer.account_status
        })


from orders.models import Order as ShopOrder

class AdminDashboardView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        import traceback
        from orders.models import Order as DashboardOrder

        try:
            today = timezone.localdate()
            tz = timezone.get_current_timezone()

            last_7_days = today - timedelta(days=6)
            current_month_start = today.replace(day=1)

            current_month_index = today.year * 12 + today.month - 1
            last_12_months_index = current_month_index - 11

            last_12_months_start = today.replace(
                year=last_12_months_index // 12,
                month=(last_12_months_index % 12) + 1,
                day=1,
            )

            customers = User.objects.filter(role=User.Role.CUSTOMER)
            total_customers = customers.count()
            active_customers = customers.filter(
                account_status=User.AccountStatus.ACTIVE
            ).count()
            blocked_customers = customers.filter(
                account_status=User.AccountStatus.BLOCKED
            ).count()

            products = Product.objects.filter(is_deleted=False)
            total_products = products.count()
            published_products = products.filter(is_published=True).count()

            total_variants = ProductVariant.objects.filter(is_active=True).count()
            low_stock_variants = ProductVariant.objects.filter(
                is_active=True,
                stock__gt=0,
                stock__lt=models.F("low_stock_threshold"),
            ).count()
            out_of_stock_variants = ProductVariant.objects.filter(
                is_active=True,
                stock=0,
            ).count()

            total_orders = DashboardOrder.objects.count()
            pending_orders = DashboardOrder.objects.filter(
                status=DashboardOrder.OrderStatus.PENDING
            ).count()
            delivered_orders = DashboardOrder.objects.filter(
                status=DashboardOrder.OrderStatus.DELIVERED
            ).count()
            cancelled_orders = DashboardOrder.objects.filter(
                status=DashboardOrder.OrderStatus.CANCELLED
            ).count()
            today_orders = DashboardOrder.objects.filter(
                created_at__date=today
            ).count()
            monthly_orders = DashboardOrder.objects.filter(
                created_at__date__gte=current_month_start,
                created_at__date__lte=today,
            ).count()

            successful_payments = Payment.objects.filter(
                status=Payment.TransactionStatus.SUCCESS
            )

            total_sales = successful_payments.aggregate(
                total=Coalesce(Sum("amount"), Decimal("0.00"))
            )["total"]

            today_sales = successful_payments.filter(
                created_at__date=today
            ).aggregate(
                total=Coalesce(Sum("amount"), Decimal("0.00"))
            )["total"]

            monthly_sales = successful_payments.filter(
                created_at__date__gte=current_month_start,
                created_at__date__lte=today,
            ).aggregate(
                total=Coalesce(Sum("amount"), Decimal("0.00"))
            )["total"]

            weekly_sales = (
                successful_payments.filter(
                    created_at__date__gte=last_7_days,
                    created_at__date__lte=today,
                )
                .annotate(sale_date=TruncDate("created_at", tzinfo=tz))
                .values("sale_date")
                .annotate(total=Sum("amount"))
            )

            weekly_sales_map = {
                item["sale_date"]: item["total"]
                for item in weekly_sales
                if item["sale_date"] is not None
            }

            sales_trend_data = []
            for day in range(7):
                current_date = last_7_days + timedelta(days=day)
                amount = weekly_sales_map.get(current_date, Decimal("0.00"))
                sales_trend_data.append(
                    {
                        "date": current_date.strftime("%d %b"),
                        "total": str(amount),
                    }
                )

            monthly_sales_queryset = (
                successful_payments.filter(
                    created_at__date__gte=last_12_months_start,
                    created_at__date__lte=today,
                )
                .annotate(sale_month=TruncMonth("created_at", tzinfo=tz))
                .values("sale_month")
                .annotate(total=Sum("amount"))
            )

            monthly_sales_map = {
                (item["sale_month"].year, item["sale_month"].month): item["total"]
                for item in monthly_sales_queryset
                if item["sale_month"] is not None
            }

            monthly_sales_trend = []
            for month_offset in range(12):
                month_index = last_12_months_index + month_offset
                year = month_index // 12
                month = (month_index % 12) + 1
                amount = monthly_sales_map.get((year, month), Decimal("0.00"))
                month_date = today.replace(year=year, month=month, day=1)
                monthly_sales_trend.append(
                    {
                        "month": month_date.strftime("%b %Y"),
                        "total": str(amount),
                    }
                )

            completed_refunds = Refund.objects.filter(
                status=Refund.RefundStatus.COMPLETED
            )

            total_refunds = completed_refunds.aggregate(
                total=Coalesce(Sum("amount"), Decimal("0.00"))
            )["total"]

            completed_refund_count = completed_refunds.count()

            total_reviews = ProductReview.objects.count()
            visible_reviews = ProductReview.objects.filter(
                status=ProductReview.ReviewStatus.APPROVED
            ).count()
            hidden_reviews = ProductReview.objects.filter(
                status=ProductReview.ReviewStatus.HIDDEN
            ).count()

            return Response(
                {
                    "customers": {
                        "total": total_customers,
                        "active": active_customers,
                        "blocked": blocked_customers,
                    },
                    "products": {
                        "total": total_products,
                        "published": published_products,
                        "total_variants": total_variants,
                        "low_stock": low_stock_variants,
                        "out_of_stock": out_of_stock_variants,
                    },
                    "orders": {
                        "total": total_orders,
                        "pending": pending_orders,
                        "delivered": delivered_orders,
                        "cancelled": cancelled_orders,
                        "today": today_orders,
                        "monthly": monthly_orders,
                    },
                    "sales": {
                        "total": str(total_sales),
                        "today": str(today_sales),
                        "monthly": str(monthly_sales),
                        "total_refunds": str(total_refunds),
                        "completed_refund_count": completed_refund_count,
                    },
                    "sales_trend": sales_trend_data,
                    "monthly_sales_trend": monthly_sales_trend,
                    "reviews": {
                        "total": total_reviews,
                        "visible": visible_reviews,
                        "hidden": hidden_reviews,
                    },
                },
                status=status.HTTP_200_OK,
            )
        except Exception as e:
            return Response(
                {
                    "error": str(e),
                    "type": type(e).__name__,
                    "trace": traceback.format_exc().splitlines()[-5:],
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

class AdminSettingsView(APIView):

    permission_classes = [IsAdminUser]

    SETTING_DEFAULTS = {
        "store_details": {
            "store_name": "STRAP SET",
            "store_email": "",
            "store_phone": "",
            "store_address": "",
        },
        "shipping_settings": {
            "free_shipping_above": 999,
            "shipping_charge": 50,
        },
        "payment_methods": {
            "cod": True,
            "razorpay": True,
            "wallet": True,
        },
    }

    def get_settings_owner(self, request):
        return (
            User.objects
            .filter(role=User.Role.ADMIN)
            .order_by("id")
            .first()
            or request.user
        )

    def get(self, request):

        owner = self.get_settings_owner(request)

        result = {}

        for key, default_value in self.SETTING_DEFAULTS.items():

            setting, created = AdminSettings.objects.get_or_create(
                admin=owner,
                setting_key=key,
                defaults={"setting_value": default_value}
            )

            result[key] = setting.setting_value

        return Response(result, status=status.HTTP_200_OK)

    def put(self, request):

        owner = self.get_settings_owner(request)

        with transaction.atomic():

            for key in self.SETTING_DEFAULTS:

                if key not in request.data:
                    continue

                value = request.data[key]

                if not isinstance(value, dict):
                    return Response(
                        {"error": f"{key} must be an object."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                setting, created = AdminSettings.objects.get_or_create(
                    admin=owner,
                    setting_key=key,
                    defaults={
                        "setting_value": self.SETTING_DEFAULTS[key]
                    }
                )

                setting.setting_value = {
                    **setting.setting_value,
                    **value
                }

                setting.save(update_fields=["setting_value", "updated_at"])

        return Response(
            {"message": "Settings saved successfully."},
            status=status.HTTP_200_OK
        )


class AdminProfileView(APIView):

    permission_classes = [IsAdminUser]

    def get(self, request):

        serializer = AdminAccountSerializer(request.user)

        return Response(
            serializer.data,
            status=status.HTTP_200_OK
        )

    def put(self, request):

        serializer = AdminAccountSerializer(
            request.user,
            data=request.data,
            partial=True
        )

        if serializer.is_valid():

            serializer.save()

            return Response(
                {
                    "message": "Admin profile updated successfully.",
                    "user": serializer.data
                },
                status=status.HTTP_200_OK
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )