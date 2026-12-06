
from django.core.mail import send_mail
from django.conf import settings


# Registration email verification OTP
def send_otp_email(email, otp):

    subject = "STRAP SET - Email Verification"

    message = f"""
Hello!

Thank you for creating an account with STRAP SET.

Your email verification OTP is: {otp}

This OTP is valid for 5 minutes.

Please do not share this OTP with anyone.

Thank you,
STRAP SET Team
"""

    send_mail(
        subject,
        message,
        settings.DEFAULT_FROM_EMAIL,
        [email],
        fail_silently=False,
    )


# Password reset OTP email
def send_password_reset_otp_email(email, otp, is_resent=False):

    if is_resent:
        subject = "STRAP SET - Password Reset OTP (Resent)"
        intro = "As requested, here is your new password reset OTP."
    else:
        subject = "STRAP SET - Password Reset OTP"
        intro = "We received a request to reset your password."

    message = f"""
Hello!

{intro}

Your password reset OTP is: {otp}

This OTP is valid for 5 minutes.

If you did not request a password reset, please ignore this email.

Please do not share this OTP with anyone.

Thank you,
STRAP SET Team
"""

    send_mail(
        subject,
        message,
        settings.DEFAULT_FROM_EMAIL,
        [email],
        fail_silently=False,
    )


# Password reset success confirmation email
def send_password_reset_success_email(email):

    subject = "STRAP SET - Password Reset Successful"

    message = """
Hello!

Your STRAP SET account password has been successfully reset.

If you did not make this change, please contact our support team immediately.

Thank you,
STRAP SET Team
"""

    send_mail(
        subject,
        message,
        settings.DEFAULT_FROM_EMAIL,
        [email],
        fail_silently=False,
    )
