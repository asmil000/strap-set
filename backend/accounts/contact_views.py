
from django.conf import settings
from django.core.mail import EmailMessage

from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from rest_framework.throttling import ScopedRateThrottle
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework import status


class ContactUsSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, trim_whitespace=True)
    email = serializers.EmailField(max_length=254)
    subject = serializers.CharField(max_length=150, trim_whitespace=True)
    message = serializers.CharField(max_length=3000, trim_whitespace=True)

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("Name is required.")
        return value.strip()

    def validate_subject(self, value):
        if not value.strip():
            raise serializers.ValidationError("Subject is required.")
        return value.strip()

    def validate_message(self, value):
        if not value.strip():
            raise serializers.ValidationError("Message is required.")
        return value.strip()


class ContactUsView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "contact_us"

    def post(self, request):
        serializer = ContactUsSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        data = serializer.validated_data

        try:
            email = EmailMessage(
                subject=f"STRAP SET Contact: {data['subject']}",
                body=(
                    f"Name: {data['name']}\n"
                    f"Email: {data['email']}\n\n"
                    f"Message:\n{data['message']}"
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                to=[settings.CONTACT_EMAIL],
                reply_to=[data["email"]],
            )

            email.send(fail_silently=False)

            return Response(
                {"message": "Your message has been sent successfully."},
                status=status.HTTP_200_OK
            )

        except Exception:
            return Response(
                {
                    "message": (
                        "Unable to send your message right now. "
                        "Please try again later."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )
