from decimal import Decimal, ROUND_HALF_UP

from django.utils import timezone

from orders.models import Order
from promotions.models import Offer, Coupon


ZERO = Decimal("0.00")
HUNDRED = Decimal("100.00")


def money(value):
    return Decimal(value).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )


def get_product_price(cart_item):
    """
    Variant price available aanenkil athu use cheyyum.
    Allenkil normal product price.
    """
    if cart_item.variant:
        return money(cart_item.variant.price)

    return money(cart_item.product.price)


def calculate_offer_discount(product, unit_price, offers):
    """
    Product-inu applicable aaya offers check cheyyum.
    Multiple offers match aayal highest discount select cheyyum.
    """

    category_ids = []
    category = product.category

    # Product category-um parent categories-um collect cheyyunnu.
    while category:
        category_ids.append(category.id)
        category = category.parent_category

    best_discount = ZERO

    for offer in offers:

        product_match = False
        category_match = False

        if offer.offer_type in [
            Offer.OfferType.PRODUCT,
            Offer.OfferType.BOTH
        ]:
            product_match = offer.products.filter(
                id=product.id
            ).exists()

        if offer.offer_type in [
            Offer.OfferType.CATEGORY,
            Offer.OfferType.BOTH
        ]:

            # Direct category match
            category_match = offer.categories.filter(
                id=product.category_id
            ).exists()

            # Parent category offer with subcategories enabled
            if not category_match and offer.include_subcategories:
                category_match = offer.categories.filter(
                    id__in=category_ids
                ).exists()

        if not (product_match or category_match):
            continue

        if offer.discount_type == Offer.DiscountType.PERCENTAGE:
            discount = (
                unit_price * offer.discount_value / HUNDRED
            )
        else:
            # Fixed discount is applied per unit.
            discount = offer.discount_value

        discount = min(money(discount), unit_price)

        best_discount = max(best_discount, discount)

    return money(best_discount)


def calculate_coupon_discount(coupon, amount):
    """
    Coupon percentage/fixed discount calculate cheyyunnu.
    Maximum discount limit undenkil athum apply cheyyum.
    """

    if coupon.discount_type == Coupon.DiscountType.PERCENTAGE:
        discount = amount * coupon.discount_value / HUNDRED
    else:
        discount = coupon.discount_value

    if coupon.maximum_discount is not None:
        discount = min(discount, coupon.maximum_discount)

    discount = min(discount, amount)

    return money(discount)


def calculate_checkout_totals(cart_items, user, coupon_code=None):
    """
    Complete checkout price calculation.

    Order:
    1. Product subtotal
    2. Offer discount
    3. Coupon discount
    4. Shipping charge
    5. Tax
    6. Final total
    """

    now = timezone.now()

    active_offers = list(
        Offer.objects.filter(
            is_active=True,
            start_date__lte=now,
            end_date__gte=now
        ).prefetch_related("products", "categories")
    )

    subtotal = ZERO
    total_offer_discount = ZERO
    items_data = []

    # -----------------------------
    # STEP 1: Product + Offer
    # -----------------------------

    for cart_item in cart_items:

        product = cart_item.product
        quantity = cart_item.quantity

        unit_price = get_product_price(cart_item)

        line_subtotal = money(unit_price * quantity)

        offer_discount_per_unit = calculate_offer_discount(
            product,
            unit_price,
            active_offers
        )

        line_offer_discount = money(
            offer_discount_per_unit * quantity
        )

        subtotal += line_subtotal
        total_offer_discount += line_offer_discount

        items_data.append({
            "cart_item": cart_item,
            "unit_price": unit_price,
            "offer_discount_per_unit": offer_discount_per_unit,
            "offer_discount": line_offer_discount,
            "line_subtotal": line_subtotal,
            "line_total_after_offer": money(
                line_subtotal - line_offer_discount
            )
        })

    subtotal = money(subtotal)
    total_offer_discount = money(total_offer_discount)

    amount_after_offer = money(
        subtotal - total_offer_discount
    )

    # -----------------------------
    # STEP 2: Coupon validation
    # -----------------------------

    coupon = None
    coupon_discount = ZERO

    if coupon_code:

        try:
            coupon = Coupon.objects.get(
                code__iexact=coupon_code.strip()
            )
        except Coupon.DoesNotExist:
            raise ValueError("Invalid coupon code.")

        if coupon.coupon_status != Coupon.Status.ACTIVE:
            raise ValueError("This coupon is inactive.")

        if now < coupon.start_date:
            raise ValueError("This coupon is not active yet.")

        if now > coupon.expiry_date:
            raise ValueError("This coupon has expired.")

        if (
            coupon.usage_limit is not None
            and coupon.used_count >= coupon.usage_limit
        ):
            raise ValueError("Coupon usage limit reached.")

        if amount_after_offer < coupon.minimum_order_amount:
            raise ValueError(
                f"Minimum order amount for this coupon is "
                f"₹{coupon.minimum_order_amount}."
            )

        if coupon.per_user_usage_limit is not None:

            user_usage_count = Order.objects.filter(
                coupon=coupon,
                user=user
            ).exclude(
                status=Order.OrderStatus.CANCELLED
            ).count()

            if user_usage_count >= coupon.per_user_usage_limit:
                raise ValueError(
                    "You have already used this coupon maximum times."
                )

        coupon_discount = calculate_coupon_discount(
            coupon,
            amount_after_offer
        )

    # -----------------------------
    # STEP 3: Total discount
    # -----------------------------

    total_discount = money(
        total_offer_discount + coupon_discount
    )

    total_discount = min(total_discount, subtotal)

    amount_after_discount = money(
        subtotal - total_discount
    )

    # -----------------------------
    # STEP 4: Shipping
    # -----------------------------

    if subtotal >= Decimal("999.00"):
        shipping_charge = ZERO
    else:
        shipping_charge = Decimal("50.00")

    # -----------------------------
    # STEP 5: Tax
    # -----------------------------

    tax_amount = ZERO

    # -----------------------------
    # STEP 6: Final total
    # -----------------------------

    total_amount = money(
        amount_after_discount
        + shipping_charge
        + tax_amount
    )

    return {
        "items": items_data,
        "subtotal": subtotal,
        "offer_discount": total_offer_discount,
        "coupon_discount": coupon_discount,
        "total_discount": total_discount,
        "amount_after_discount": amount_after_discount,
        "coupon": coupon,
        "coupon_code": coupon.code if coupon else "",
        "shipping_charge": shipping_charge,
        "tax_amount": tax_amount,
        "total_amount": total_amount
    }


def get_active_offers(show_on_home=False):

    now = timezone.now()

    offers = Offer.objects.filter(
        is_active=True,
        start_date__lte=now,
        end_date__gt=now
    )

    if show_on_home:
        offers = offers.filter(show_on_home=True)

    return offers.prefetch_related(
        "products",
        "categories"
    )


def get_offer_badge(offer):

    if offer.discount_type == Offer.DiscountType.PERCENTAGE:
        return f"{offer.discount_value}% OFF"

    return f"₹{offer.discount_value} OFF"


def product_has_offer(product, offers, unit_price=None):

    best_offer = None

    base_price = Decimal(
        str(unit_price if unit_price is not None else product.price)
    )

    lowest_price = base_price

    for offer in offers:

        matches = False

        if offer.offer_type in [
            Offer.OfferType.PRODUCT,
            Offer.OfferType.BOTH
        ]:
            if offer.products.filter(id=product.id).exists():
                matches = True

        if offer.offer_type in [
            Offer.OfferType.CATEGORY,
            Offer.OfferType.BOTH
        ]:
            category = product.category

            while category:
                if offer.categories.filter(id=category.id).exists():
                    matches = True
                    break

                if not offer.include_subcategories:
                    break

                category = category.parent_category

        if not matches:
            continue

        discounted_price = calculate_offer_price(
            base_price,
            offer
        )

        if discounted_price < lowest_price:
            lowest_price = discounted_price
            best_offer = offer

    return best_offer


def get_category_offer(category, offers):

    for offer in offers:

        if offer.offer_type not in [
            Offer.OfferType.CATEGORY,
            Offer.OfferType.BOTH
        ]:
            continue

        current = category

        while current:

            if offer.categories.filter(id=current.id).exists():
                return offer

            if not offer.include_subcategories:
                break

            current = current.parent_category

    return None


def calculate_offer_price(price, offer):
    price = Decimal(str(price))
    discount_value = Decimal(str(offer.discount_value))

    if offer.discount_type == Offer.DiscountType.PERCENTAGE:
        discount = price * discount_value / Decimal("100")

    elif offer.discount_type == Offer.DiscountType.FIXED:
        discount = discount_value

    else:
        return price.quantize(Decimal("0.01"))

    discounted_price = max(
        Decimal("0.00"),
        price - discount
    )

    return discounted_price.quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )    
