
from pathlib import Path
import traceback

from django.conf import settings
from django.core.management.base import BaseCommand
from django.utils import timezone

from orders.services import release_expired_razorpay_orders


class Command(BaseCommand):

    help = "Release expired Razorpay order reservations."

    def handle(self, *args, **options):

        log_file = (
            Path(settings.BASE_DIR)
            / "release_expired_orders.log"
        )

        try:
            result = release_expired_razorpay_orders()

            timestamp = timezone.localtime().strftime(
                "%Y-%m-%d %H:%M:%S"
            )

            log_message = (
                f"[{timestamp}] "
                f"Checked: {result['checked']} | "
                f"Cancelled: {result['cancelled']} | "
                f"Skipped: {result['skipped']} | "
                f"Errors: {result['errors']}\n"
            )

            with log_file.open("a", encoding="utf-8") as file:
                file.write(log_message)

        except Exception:
            timestamp = timezone.localtime().strftime(
                "%Y-%m-%d %H:%M:%S"
            )

            log_message = (
                f"\n[{timestamp}] COMMAND FAILED\n"
                f"{traceback.format_exc()}\n"
            )

            with log_file.open("a", encoding="utf-8") as file:
                file.write(log_message)

            raise
