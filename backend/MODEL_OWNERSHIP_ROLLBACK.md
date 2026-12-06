# Model ownership migration rollback runbook

This runbook applies only after `accounts.0024_remove_cart_user_and_more` and all dependent destination-app migrations have been applied. It reverses the ownership split in one batched `MigrationExecutor` plan. **Never reverse these apps with separate `manage.py migrate <app> zero` commands.** Separate commands emit `post_migrate` for intermediate model states, which can create duplicate content types and permissions.

Rollback has two distinct phases. Phase A is read-only planning. Review its complete plan and database identity. Phase B is a separate invocation, and stops unless an operator supplies the required authorization value outside the script. Do not combine these phases or add the authorization value to the script.

## Mandatory preconditions

1. Test the complete forward migration and this rollback procedure against a **fresh disposable PostgreSQL database** before any live use. Verify the forward state, reverse state, content types, permissions, admin log references, schema, and records there. A previous test is not a substitute for testing the exact code and procedure intended for the deployment.
2. Stop application workers and scheduled jobs so requests and background tasks cannot write to the database during rollback.
3. Create a new full PostgreSQL backup under a new timestamped filename and verify it. Never overwrite, delete, or alter `ecommerce_backup_before_restructure.dump`.
4. Make and verify a complete copy of the currently deployed code. Restore the pre-split Python model/import code so all 39 models are registered under `accounts`; keep all nine ownership migrations in place until reversal completes. Leave `accounts/migrations/0001`–`0023` untouched.
5. Verify the active Django settings and database host, port, and name. Set `MODEL_OWNERSHIP_EXPECT_DB` in the environment to the exact database name independently approved for rollback. The scripts refuse to proceed if it is absent or differs from Django's configured database name. A database-name check alone does not prove that a host is correct; verify the host and port separately.

## Phase A: read-only plan inspection

Run from the backend directory with the restored old model code and intended Django settings active. This loads migration metadata and reads migration history to construct the plan. It does not call `MigrationExecutor.migrate()`, emit `post_migrate`, or intentionally write to the database. Review the entire printed plan and confirm the database identity before proceeding.

```python
import os
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
import django
django.setup()

from django.apps import apps
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

expected = os.environ.get("MODEL_OWNERSHIP_EXPECT_DB")
if not expected or connection.settings_dict["NAME"] != expected:
    raise SystemExit("Database-name check failed; inspection stopped.")

if apps.get_model("accounts", "Product") is None:
    raise SystemExit("Expected old accounts.Product model is not loaded.")
try:
    apps.get_model("products", "Product")
except LookupError:
    pass
else:
    raise SystemExit("New products.Product is still loaded; restore old code first.")

executor = MigrationExecutor(connection)
executor.loader.check_consistent_history(connection)
targets = [
    ("accounts", "0023_alter_productvariant_low_stock_threshold"),
    ("products", None),
    ("cart", None),
    ("promotions", None),
    ("orders", None),
    ("payments", None),
]
plan = executor.migration_plan(targets)
expected_plan = [
    ("accounts", "0024_remove_cart_user_and_more"),
    ("products", "0002_productreview_reviewmoderation"),
    ("payments", "0001_initial"),
    ("orders", "0002_initial"),
    ("promotions", "0001_initial"),
    ("cart", "0002_initial"),
    ("products", "0001_initial"),
    ("cart", "0001_initial"),
    ("orders", "0001_initial"),
]
actual_plan = [(migration.app_label, migration.name) for migration, backwards in plan]
if not plan or any(not backwards for _, backwards in plan):
    raise SystemExit("Plan is empty or includes a forward operation; stop.")
if actual_plan != expected_plan:
    raise SystemExit(f"Reverse plan differs from the reviewed expected plan: {actual_plan!r}")

print(f"Database: {connection.settings_dict['NAME']}")
print("Complete reverse-only plan (in execution order):")
for app_label, migration_name in actual_plan:
    print(f"  reverse {app_label}.{migration_name}")
print("READ-ONLY INSPECTION COMPLETE. Stop here; review this output before Phase B.")
connection.close()
```

The expected sequence is tied to the validated migration graph. If the graph or migration files change, stop and revalidate the procedure; do not loosen the plan check to make it pass.

## Phase B: separately authorized execution

Only after Phase A has completed and its output has been reviewed, an operator may separately authorize a new invocation. Supply `MODEL_OWNERSHIP_ROLLBACK_CONFIRM` in the environment outside the script with the exact value `AUTHORIZE MODEL OWNERSHIP ROLLBACK`. Do not put that value in a source file or reuse the Phase A invocation. With no value, an incorrect value, or any plan/database mismatch, this script stops before calling `MigrationExecutor.migrate()`.

`MigrationExecutor.migrate()` changes database state. The subsequent `post_migrate` signal can also write to the database: it may create or update `ContentType` and permission rows. Both operations are intentional database-changing steps and must be covered by the separate authorization and the disposable-database rehearsal.

```python
import os
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
import django
django.setup()

from django.apps import apps
from django.core.management.sql import emit_post_migrate_signal
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

expected = os.environ.get("MODEL_OWNERSHIP_EXPECT_DB")
if not expected or connection.settings_dict["NAME"] != expected:
    raise SystemExit("Database-name check failed; rollback stopped.")
if os.environ.get("MODEL_OWNERSHIP_ROLLBACK_CONFIRM") != "AUTHORIZE MODEL OWNERSHIP ROLLBACK":
    raise SystemExit(
        "No separate rollback authorization supplied; no database change was made. "
        "Review Phase A first, then supply MODEL_OWNERSHIP_ROLLBACK_CONFIRM externally."
    )

if apps.get_model("accounts", "Product") is None:
    raise SystemExit("Expected old accounts.Product model is not loaded.")
try:
    apps.get_model("products", "Product")
except LookupError:
    pass
else:
    raise SystemExit("New products.Product is still loaded; restore old code first.")

executor = MigrationExecutor(connection)
executor.loader.check_consistent_history(connection)
targets = [
    ("accounts", "0023_alter_productvariant_low_stock_threshold"),
    ("products", None),
    ("cart", None),
    ("promotions", None),
    ("orders", None),
    ("payments", None),
]
expected_plan = [
    ("accounts", "0024_remove_cart_user_and_more"),
    ("products", "0002_productreview_reviewmoderation"),
    ("payments", "0001_initial"),
    ("orders", "0002_initial"),
    ("promotions", "0001_initial"),
    ("cart", "0002_initial"),
    ("products", "0001_initial"),
    ("cart", "0001_initial"),
    ("orders", "0001_initial"),
]
plan = executor.migration_plan(targets)
actual_plan = [(migration.app_label, migration.name) for migration, backwards in plan]
if not plan or any(not backwards for _, backwards in plan) or actual_plan != expected_plan:
    raise SystemExit(f"Reverse plan mismatch; rollback stopped: {actual_plan!r}")

# Database-changing operation: reverse all ownership migrations as one batch.
executor.migrate(targets, plan=plan)

# Also potentially database-changing: post_migrate may create/update content types
# and permissions. Emit once, only after the old accounts model registry is active.
emit_post_migrate_signal(
    verbosity=0,
    interactive=False,
    db=connection.alias,
    apps=apps,
)
connection.close()
print("Batched rollback completed. Perform all post-rollback verification below.")
```

The execution script does not print a plan and then continue automatically: it is a separate phase, refuses to act without the external confirmation value, and recomputes and validates the complete plan before either database-changing operation.

## Post-rollback verification

Compare against the verified pre-migration snapshot and record the results. Use read-only queries and inspection tools for these checks.

- **Schema:** Compare table names, columns and types, nullability/defaults, primary and foreign keys, unique/check constraints, indexes, sequences, and all five M2M through-table definitions. Confirm the ownership split created no missing, extra, or altered physical objects.
- **Records:** Compare row counts for every application table and key primary-key sets; investigate any difference rather than treating matching counts alone as proof of identical data. Verify representative relationship and M2M rows.
- **Migration history:** Confirm the destination ownership migrations are unapplied and `accounts.0023_alter_productvariant_low_stock_threshold` is applied. Confirm migration history is consistent.
- **Content types:** Compare content-type IDs and labels with the pre-migration snapshot. Confirm moved models have their original `accounts` labels and no duplicate destination labels remain.
- **Permissions:** Compare permission IDs, `content_type_id`, codenames, and names with the snapshot. Confirm each permission still references the expected content type.
- **Admin log:** Compare admin-log row counts and IDs, and verify every `django_admin_log.content_type_id` still resolves to the same content type ID/model as before rollback. Check object IDs and change messages for unexpected differences.
- **Application checks:** With the restored old code, run Django system checks and inspect admin routes and model registration. Perform business-flow verification only against a disposable environment, not as part of a read-only live check.

If any migration or verification step fails, stop. Do not retry individual app reversals or improvise SQL changes. Preserve logs and the new pre-rollback backup, assess the migration ledger, and recover to an explicitly chosen consistent target using the verified backup and recovery procedure. Keep the existing `ecommerce_backup_before_restructure.dump` untouched.
