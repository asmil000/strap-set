
from pathlib import Path

from django.conf import settings
from django.apps import apps
from django.core.management.base import BaseCommand, CommandError
from django.db import models

import cloudinary.api
import cloudinary.uploader


class Command(BaseCommand):
    help = "Safely migrate local media files to Cloudinary"

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Preview without uploading or changing database records.",
        )

    def handle(self, *args, **options):
        media_root = Path(settings.MEDIA_ROOT)
        dry_run = options["dry_run"]

        if not media_root.exists():
            raise CommandError(f"Media folder not found: {media_root}")

        files = sorted(
            path for path in media_root.rglob("*")
            if path.is_file()
        )

        if not files:
            raise CommandError("No media files found.")

        # Collect database image references.
        references = {}

        for model in apps.get_models():
            for field in model._meta.get_fields():
                if not isinstance(field, models.FileField):
                    continue

                if not field.concrete:
                    continue

                rows = model.objects.exclude(
                    **{field.name: ""}
                ).values_list("pk", field.name)

                for pk, stored_name in rows:
                    if stored_name:
                        name = str(stored_name).replace("\\", "/")
                        references.setdefault(name, []).append(
                            (model, pk, field.name)
                        )

        # Prepare file names and Cloudinary public IDs.
        file_data = []
        seen_ids = set()

        for file_path in files:
            relative_path = file_path.relative_to(media_root)
            storage_name = relative_path.as_posix()
            public_id = relative_path.with_suffix("").as_posix()

            if public_id in seen_ids:
                raise CommandError(
                    f"Duplicate public ID: {public_id}. "
                    "Migration stopped before uploading."
                )

            seen_ids.add(public_id)
            file_data.append((file_path, storage_name, public_id))

        # Retrieve existing Cloudinary assets once.
        existing_ids = set()

        if not dry_run:
            self.stdout.write("Checking existing Cloudinary assets...")

            response = cloudinary.api.resources(
                type="upload",
                max_results=500,
            )

            while True:
                for resource in response.get("resources", []):
                    existing_ids.add(resource["public_id"])

                cursor = response.get("next_cursor")

                if not cursor:
                    break

                response = cloudinary.api.resources(
                    type="upload",
                    max_results=500,
                    next_cursor=cursor,
                )

        self.stdout.write(
            self.style.SUCCESS(
                f"Found {len(files)} local media files."
            )
        )
        self.stdout.write(
            f"Database references found: "
            f"{sum(len(items) for items in references.values())}"
        )

        if dry_run:
            self.stdout.write(
                self.style.WARNING(
                    "DRY RUN: No uploads or database changes."
                )
            )

        uploaded = 0
        skipped = 0
        updated = 0
        failed = 0

        for file_path, storage_name, public_id in file_data:
            try:
                if dry_run:
                    self.stdout.write(f"WOULD UPLOAD: {storage_name}")
                    continue

                if public_id in existing_ids:
                    self.stdout.write(
                        self.style.WARNING(
                            f"ALREADY EXISTS: {public_id}"
                        )
                    )
                    skipped += 1

                else:
                    result = cloudinary.uploader.upload(
                        str(file_path),
                        public_id=public_id,
                        resource_type="image",
                        overwrite=False,
                        unique_filename=False,
                        use_filename=False,
                    )

                    returned_id = result.get("public_id")

                    if returned_id != public_id:
                        raise CommandError(
                            f"Public ID mismatch: {storage_name}"
                        )

                    existing_ids.add(public_id)
                    uploaded += 1

                    self.stdout.write(
                        self.style.SUCCESS(f"UPLOADED: {public_id}")
                    )

                # Update database only after asset exists in Cloudinary.
                for model, pk, field_name in references.get(
                    storage_name, []
                ):
                    model.objects.filter(pk=pk).update(
                        **{field_name: public_id}
                    )
                    updated += 1

            except CommandError:
                raise

            except Exception as error:
                self.stdout.write(
                    self.style.ERROR(
                        f"FAILED: {storage_name} - {error}"
                    )
                )
                failed += 1

        self.stdout.write("\nMigration summary")
        self.stdout.write(f"Uploaded: {uploaded}")
        self.stdout.write(f"Already existed: {skipped}")
        self.stdout.write(f"Database references updated: {updated}")
        self.stdout.write(f"Failed: {failed}")

        if dry_run:
            self.stdout.write(
                self.style.WARNING(
                    "Dry run completed. Nothing was changed."
                )
            )
