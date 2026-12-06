from datetime import timedelta
from decimal import Decimal
from unittest.mock import Mock, patch
import uuid

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Address, EmailOTP, PendingRegistration, User
from cart.models import Cart, CartItem, Wishlist, WishlistItem
from orders.models import (
    Order, OrderCancellation, OrderItem, OrderStatusHistory, ReturnRequest,
)
from payments.models import Payment, Refund
from products.models import Category, Product, ProductVariant
from promotions.models import Coupon, CouponUsage, Offer

API = '/api/accounts/'


class OwnershipBusinessFlowTests(TestCase):
    def setUp(self):
        super().setUp()
        self.client = APIClient()

    @classmethod
    def setUpTestData(cls):
        cls.category = Category.objects.create(name='Audit Category', is_published=True)
        cls.product = Product.objects.create(
            category=cls.category, name='Audit Product', description='Fixture product',
            price=Decimal('120.00'), stock=20, is_published=True,
        )
        cls.customer = User.objects.create_user(
            email='customer-fixture@example.test', password='Valid!Xy9281',
            first_name='Casey', last_name='Customer', phone='9876543210',
            role=User.Role.CUSTOMER, account_status=User.AccountStatus.ACTIVE,
            is_email_verified=True,
        )
        cls.admin = User.objects.create_user(
            email='admin-fixture@example.test', password='Valid!Xy9281',
            first_name='Avery', last_name='Admin', role=User.Role.ADMIN,
            account_status=User.AccountStatus.ACTIVE, is_email_verified=True,
            is_staff=True, is_superuser=True,
        )
        cls.address = Address.objects.create(
            user=cls.customer, full_name='Casey Customer', phone='9876543210',
            address_line1='12 Test Lane', address_line2='', landmark='',
            city='Pune', state='Maharashtra', pincode='411001', country='India',
            is_default=True,
        )

    def customer_token(self, user=None, password='Valid!Xy9281'):
        user = user or self.customer
        response = self.client.post(API + 'login/', {
            'email': user.email, 'password': password,
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + response.data['access'])
        return response.data['access']

    def admin_token(self):
        response = self.client.post(API + 'admin/login/', {
            'email': self.admin.email, 'password': 'Valid!Xy9281',
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['user']['role'], User.Role.ADMIN)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + response.data['access'])
        return response.data['access']

    @staticmethod
    def response_items(response):
        data = response.data
        return data.get('results', data) if isinstance(data, dict) else data

    def make_order(self, *, user=None, product=None, method=Order.PaymentMethod.COD, status=None):
        user = user or self.customer
        product = product or self.product
        order_status = status or (
            Order.OrderStatus.PENDING if method == Order.PaymentMethod.RAZORPAY
            else Order.OrderStatus.CONFIRMED
        )
        return Order.objects.create(
            user=user, order_number='T-' + uuid.uuid4().hex[:12],
            idempotency_key='idem-' + uuid.uuid4().hex,
            shipping_address={'city': 'Pune'}, subtotal=Decimal('120.00'),
            discount_amount=Decimal('0.00'), shipping_charge=Decimal('50.00'),
            tax_amount=Decimal('0.00'), total_amount=Decimal('170.00'),
            payment_method=method, payment_status=Order.PaymentStatus.PENDING,
            status=order_status,
            stock_reserved_until=(timezone.now() + timedelta(minutes=15)
                                 if method == Order.PaymentMethod.RAZORPAY else None),
        )

    def test_registration_otp_login_jwt_and_api_contract(self):
        payload = {
            'first_name': 'Riley', 'last_name': 'Registration',
            'email': 'riley.registration@example.test', 'phone': '9876543211',
            'password': 'Strong!Riley9381', 'confirm_password': 'Strong!Riley9381',
        }
        bad = dict(payload, confirm_password='Different!9381')
        bad_response = self.client.post(API + 'register/', bad, format='json')
        self.assertEqual(bad_response.status_code, 400)
        self.assertFalse(PendingRegistration.objects.filter(email=payload['email']).exists())

        registered = self.client.post(API + 'register/', payload, format='json')
        self.assertEqual(registered.status_code, 201, registered.data)
        pending = PendingRegistration.objects.get(email=payload['email'])
        self.assertEqual(pending.phone, payload['phone'])
        self.assertFalse(User.objects.filter(email=payload['email']).exists())

        with patch('accounts.auth_views.send_otp_email') as send_email:
            sent = self.client.post(API + 'send-otp/', {'email': payload['email']}, format='json')
        self.assertEqual(sent.status_code, 200, sent.data)
        send_email.assert_called_once()
        otp = EmailOTP.objects.filter(pending_registration=pending, is_used=False).latest('created_at')
        verified = self.client.post(API + 'verify-otp/', {
            'email': payload['email'], 'otp': otp.otp,
        }, format='json')
        self.assertEqual(verified.status_code, 200, verified.data)
        user = User.objects.get(email=payload['email'])
        self.assertTrue(user.is_email_verified)
        self.assertTrue(user.check_password(payload['password']))
        self.assertFalse(PendingRegistration.objects.filter(email=payload['email']).exists())
        self.assertFalse(EmailOTP.objects.filter(pending_registration_id=pending.pk).exists())

        invalid_login = self.client.post(API + 'login/', {
            'email': payload['email'], 'password': 'Wrong!Riley9381',
        }, format='json')
        self.assertEqual(invalid_login.status_code, 401)
        login = self.client.post(API + 'login/', {
            'email': payload['email'], 'password': payload['password'],
        }, format='json')
        self.assertEqual(login.status_code, 200, login.data)
        self.assertEqual(login.data['user']['email'], payload['email'])
        self.assertTrue({'access', 'refresh', 'message', 'user'} <= set(login.data))
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + login.data['access'])
        profile = self.client.get(API + 'profile/')
        self.assertEqual(profile.status_code, 200, profile.data)
        self.assertEqual(profile.data['user']['email'], payload['email'])

    def test_product_listing_detail_visibility_and_cross_app_relationships(self):
        hidden_category = Category.objects.create(name='Unpublished Category', is_published=False)
        hidden = Product.objects.create(
            category=hidden_category, name='Hidden Fixture', price=Decimal('20.00'),
            stock=2, is_published=True,
        )
        collection = __import__('products.models', fromlist=['Collection']).Collection.objects.create(
            name='Audit Collection', is_published=True,
        )
        self.product.collections.add(collection)
        self.assertEqual(collection.products.get(pk=self.product.pk), self.product)
        listing = self.client.get(API + 'customer/products/')
        self.assertEqual(listing.status_code, 200)
        names = {item['name'] for item in self.response_items(listing)}
        self.assertIn(self.product.name, names)
        self.assertNotIn(hidden.name, names)
        detail = self.client.get(API + f'customer/products/{self.product.pk}/')
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data['category'], self.category.pk)
        hidden_detail = self.client.get(API + f'customer/products/{hidden.pk}/')
        self.assertEqual(hidden_detail.status_code, 404)

    def test_cart_add_update_remove_and_wishlist_contract(self):
        token = self.customer_token()
        added = self.client.post(API + 'customer/cart/', {
            'product': self.product.pk, 'quantity': 2,
        }, format='json')
        self.assertEqual(added.status_code, 201, added.data)
        self.assertTrue({'id', 'product', 'product_details', 'variant', 'variant_details', 'quantity'} <= set(added.data))
        cart = Cart.objects.get(user=self.customer)
        item = CartItem.objects.get(cart=cart, product=self.product)
        self.assertEqual(item.quantity, 2)
        self.assertEqual(item.product.category_id, self.category.pk)

        updated = self.client.patch(API + f'customer/cart/items/{item.pk}/', {'quantity': 4}, format='json')
        self.assertEqual(updated.status_code, 200, updated.data)
        item.refresh_from_db()
        self.assertEqual(item.quantity, 4)
        invalid = self.client.patch(API + f'customer/cart/items/{item.pk}/', {'quantity': 21}, format='json')
        self.assertEqual(invalid.status_code, 400)
        item.refresh_from_db()
        self.assertEqual(item.quantity, 4)
        removed = self.client.delete(API + f'customer/cart/items/{item.pk}/')
        self.assertEqual(removed.status_code, 200)
        self.assertFalse(CartItem.objects.filter(pk=item.pk).exists())

        wished = self.client.post(API + 'customer/wishlist/', {'product': self.product.pk}, format='json')
        self.assertEqual(wished.status_code, 201, wished.data)
        wishlist = Wishlist.objects.get(user=self.customer)
        wish_item = WishlistItem.objects.get(wishlist=wishlist, product=self.product)
        self.assertEqual(wish_item.product_id, self.product.pk)
        deleted = self.client.delete(API + f'customer/wishlist/items/{wish_item.pk}/')
        self.assertEqual(deleted.status_code, 200)
        self.assertFalse(WishlistItem.objects.filter(pk=wish_item.pk).exists())
        self.assertTrue(token)

    def test_coupon_validation_and_offer_eligibility(self):
        token = self.customer_token()
        now = timezone.now()
        offer = Offer.objects.create(
            name='Fixture Product Offer', offer_type=Offer.OfferType.PRODUCT,
            discount_type=Offer.DiscountType.PERCENTAGE, discount_value=Decimal('10'),
            start_date=now-timedelta(days=1), end_date=now+timedelta(days=1),
            is_active=True, show_on_home=True, created_by=self.admin,
        )
        offer.products.add(self.product)
        offer_response = self.client.get(API + 'customer/offers/')
        self.assertEqual(offer_response.status_code, 200, offer_response.data)
        offers = self.response_items(offer_response)
        self.assertIn(offer.pk, {row['id'] for row in offers})
        filtered = self.client.get(API + f'customer/products/?offer_id={offer.pk}')
        self.assertEqual(filtered.status_code, 200)
        self.assertIn(self.product.pk, {row['id'] for row in self.response_items(filtered)})

        coupon = Coupon.objects.create(
            code='SAVE10FIXTURE', discount_type=Coupon.DiscountType.FIXED,
            discount_value=Decimal('10.00'), minimum_order_amount=Decimal('0.00'),
            start_date=now-timedelta(days=1), expiry_date=now+timedelta(days=1),
            coupon_status=Coupon.Status.ACTIVE, created_by=self.admin,
        )
        valid = self.client.post(API + 'customer/checkout/', {
            'mode': 'single', 'product_id': self.product.pk, 'quantity': 1,
            'coupon_code': coupon.code,
        }, format='json')
        self.assertEqual(valid.status_code, 200, valid.data)
        self.assertEqual(valid.data['coupon']['code'], coupon.code)
        self.assertIn('total_amount', valid.data)
        self.assertEqual(CouponUsage.objects.filter(coupon=coupon, user=self.customer).count(), 0)
        invalid = self.client.post(API + 'customer/checkout/', {
            'mode': 'single', 'product_id': self.product.pk, 'quantity': 1,
            'coupon_code': 'NOT-A-REAL-COUPON',
        }, format='json')
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(Coupon.objects.get(pk=coupon.pk).used_count, 0)
        self.assertTrue(token)

    def test_checkout_order_creation_failure_and_cross_app_state(self):
        self.customer_token()
        before_stock = self.product.stock
        invalid_address = self.client.post(API + 'customer/orders/', {
            'mode': 'single', 'product_id': self.product.pk, 'quantity': 1,
            'address_id': 987654, 'payment_method': 'COD', 'idempotency_key': 'invalid-address-key',
        }, format='json')
        self.assertEqual(invalid_address.status_code, 400)
        self.assertEqual(Order.objects.count(), 0)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, before_stock)

        created = self.client.post(API + 'customer/orders/', {
            'mode': 'single', 'product_id': self.product.pk, 'quantity': 2,
            'address_id': self.address.pk, 'payment_method': 'COD',
            'idempotency_key': 'checkout-contract-key',
        }, format='json')
        self.assertEqual(created.status_code, 201, created.data)
        self.assertTrue({'message', 'order_id', 'order_number', 'status', 'payment_method', 'payment_status', 'pricing'} <= set(created.data))
        order = Order.objects.get(pk=created.data['order_id'])
        self.assertEqual(order.user_id, self.customer.pk)
        self.assertEqual(order.items.count(), 1)
        line = order.items.get()
        self.assertEqual(line.product_id, self.product.pk)
        self.assertEqual(line.quantity, 2)
        self.assertTrue(OrderStatusHistory.objects.filter(order=order).exists())
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, before_stock - 2)

        duplicate = self.client.post(API + 'customer/orders/', {
            'mode': 'single', 'product_id': self.product.pk, 'quantity': 2,
            'address_id': self.address.pk, 'payment_method': 'COD',
            'idempotency_key': 'checkout-contract-key',
        }, format='json')
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(Order.objects.count(), 1)

    def test_mocked_payment_success_and_failure(self):
        self.customer_token()
        order = self.make_order(method=Order.PaymentMethod.RAZORPAY)
        client = Mock()
        client.order.create.return_value = {'id': 'rzp_order_fixture_1'}
        client.payment.fetch.return_value = {
            'order_id': 'rzp_order_fixture_1', 'status': 'captured',
            'amount': 17000, 'currency': 'INR',
        }
        with patch('payments.views.razorpay.Client', return_value=client):
            failed_create_client = Mock()
            failed_create_client.order.create.side_effect = RuntimeError('mock gateway failure')
            with patch('payments.views.razorpay.Client', return_value=failed_create_client):
                failed_create = self.client.post(API + 'customer/payment/create/', {'order_id': order.pk}, format='json')
            self.assertEqual(failed_create.status_code, 500)
            self.assertFalse(Payment.objects.filter(order=order).exists())

            created = self.client.post(API + 'customer/payment/create/', {'order_id': order.pk}, format='json')
            self.assertEqual(created.status_code, 201, created.data)
            self.assertTrue({'key', 'razorpay_order_id', 'amount', 'currency', 'order_id', 'order_number'} <= set(created.data))
            payment = Payment.objects.get(order=order)
            self.assertEqual(payment.status, Payment.TransactionStatus.INITIATED)
            self.assertEqual(payment.order_id, order.pk)

            client.utility.verify_payment_signature.side_effect = ValueError('mock invalid signature')
            failure = self.client.post(API + 'customer/payment/verify/', {
                'razorpay_order_id': payment.razorpay_order_id,
                'razorpay_payment_id': 'rzp_payment_bad', 'razorpay_signature': 'bad-signature',
            }, format='json')
            self.assertEqual(failure.status_code, 400)
            payment.refresh_from_db(); order.refresh_from_db()
            self.assertEqual(payment.status, Payment.TransactionStatus.INITIATED)
            self.assertEqual(order.payment_status, Order.PaymentStatus.PENDING)

            client.utility.verify_payment_signature.side_effect = None
            success = self.client.post(API + 'customer/payment/verify/', {
                'razorpay_order_id': payment.razorpay_order_id,
                'razorpay_payment_id': 'rzp_payment_fixture_1', 'razorpay_signature': 'valid-mock-signature',
            }, format='json')
            self.assertEqual(success.status_code, 200, success.data)
            payment.refresh_from_db(); order.refresh_from_db()
            self.assertEqual(payment.status, Payment.TransactionStatus.SUCCESS)
            self.assertEqual(payment.razorpay_payment_id, 'rzp_payment_fixture_1')
            self.assertEqual(order.payment_status, Order.PaymentStatus.PAID)
            self.assertEqual(order.status, Order.OrderStatus.CONFIRMED)
            self.assertIsNone(order.stock_reserved_until)

    def test_refund_status_transitions(self):
        self.admin_token()
        order = self.make_order()
        payment = Payment.objects.create(
            order=order, provider=Payment.PaymentProvider.MANUAL,
            amount=Decimal('170.00'), status=Payment.TransactionStatus.SUCCESS,
        )
        refund = Refund.objects.create(
            order=order, payment=payment, amount=Decimal('25.00'),
            refund_method=Refund.RefundMethod.ORIGINAL_PAYMENT,
            status=Refund.RefundStatus.PENDING,
        )
        invalid = self.client.patch(API + f'admin/refunds/{refund.pk}/', {'status': 'COMPLETED'}, format='json')
        self.assertEqual(invalid.status_code, 400)
        refund.refresh_from_db(); self.assertEqual(refund.status, Refund.RefundStatus.PENDING)
        processing = self.client.patch(API + f'admin/refunds/{refund.pk}/', {'status': 'PROCESSING'}, format='json')
        self.assertEqual(processing.status_code, 200, processing.data)
        refund.refresh_from_db(); self.assertEqual(refund.status, Refund.RefundStatus.PROCESSING)
        completed = self.client.patch(API + f'admin/refunds/{refund.pk}/', {
            'status': 'COMPLETED', 'refund_reference': 'mock-refund-1',
        }, format='json')
        self.assertEqual(completed.status_code, 200, completed.data)
        refund.refresh_from_db()
        self.assertEqual(refund.status, Refund.RefundStatus.COMPLETED)
        self.assertIsNotNone(refund.processed_at)
        self.assertEqual(refund.payment_id, payment.pk)

    def test_admin_login_user_product_management_and_blocked_access(self):
        wrong = self.client.post(API + 'admin/login/', {
            'email': self.admin.email, 'password': 'Wrong!Password81',
        }, format='json')
        self.assertEqual(wrong.status_code, 401)
        admin_token = self.admin_token()
        users = self.client.get(API + 'admin/users/')
        self.assertEqual(users.status_code, 200)
        products = self.client.get(API + 'admin/products/')
        self.assertEqual(products.status_code, 200)
        changed = self.client.patch(API + f'admin/products/{self.product.pk}/', {
            'name': 'Admin Updated Fixture Product',
        }, format='json')
        self.assertEqual(changed.status_code, 200, changed.data)
        self.product.refresh_from_db()
        self.assertEqual(self.product.name, 'Admin Updated Fixture Product')

        customer_token = self.customer_token()
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + admin_token)
        blocked = self.client.post(API + f'admin/users/{self.customer.pk}/block/', {}, format='json')
        self.assertEqual(blocked.status_code, 200, blocked.data)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.account_status, User.AccountStatus.BLOCKED)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + customer_token)
        self.assertEqual(self.client.get(API + 'profile/').status_code, 403)
        self.assertEqual(self.client.get(API + 'customer/products/').status_code, 403)
        self.assertEqual(self.client.get(API + 'customer/cart/').status_code, 403)
        blocked_login = self.client.post(API + 'login/', {
            'email': self.customer.email, 'password': 'Valid!Xy9281',
        }, format='json')
        self.assertEqual(blocked_login.status_code, 403)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + admin_token)
        unblocked = self.client.post(API + f'admin/users/{self.customer.pk}/unblock/', {}, format='json')
        self.assertEqual(unblocked.status_code, 200, unblocked.data)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.account_status, User.AccountStatus.ACTIVE)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + customer_token)
        self.assertEqual(self.client.get(API + 'profile/').status_code, 200)

    def test_admin_cancellation_and_return_status_transitions(self):
        order = self.make_order()
        cancellation = OrderCancellation.objects.create(order=order, reason='Fixture cancellation request')
        return_request = ReturnRequest.objects.create(
            order=order, customer=self.customer, reason='Fixture return request',
        )
        self.admin_token()
        cancellation_response = self.client.patch(
            API + f'admin/order-cancellations/{cancellation.pk}/',
            {'cancellation_status': 'APPROVED', 'admin_note': 'Approved in isolated test'},
            format='json',
        )
        self.assertEqual(cancellation_response.status_code, 200, cancellation_response.data)
        cancellation.refresh_from_db()
        self.assertEqual(cancellation.cancellation_status, OrderCancellation.CancellationStatus.APPROVED)
        self.assertEqual(cancellation.cancelled_by_id, self.admin.pk)
        bad_cancel = self.client.patch(
            API + f'admin/order-cancellations/{cancellation.pk}/',
            {'cancellation_status': 'REQUESTED'}, format='json',
        )
        self.assertEqual(bad_cancel.status_code, 400)
        cancellation.refresh_from_db(); self.assertEqual(cancellation.cancellation_status, 'APPROVED')

        return_response = self.client.patch(
            API + f'admin/return-requests/{return_request.pk}/',
            {'status': 'APPROVED', 'admin_note': 'Approved in isolated test'},
            format='json',
        )
        self.assertEqual(return_response.status_code, 200, return_response.data)
        return_request.refresh_from_db()
        self.assertEqual(return_request.status, ReturnRequest.ReturnStatus.APPROVED)
        bad_return = self.client.patch(
            API + f'admin/return-requests/{return_request.pk}/',
            {'status': 'REFUNDED'}, format='json',
        )
        self.assertEqual(bad_return.status_code, 400)
        return_request.refresh_from_db(); self.assertEqual(return_request.status, 'APPROVED')

    def test_customer_cancellation_request_ownership_eligibility_and_duplicate(self):
        unauth = self.client.post(API + 'customer/orders/1/cancellation/', {'reason': 'Changed my mind'}, format='json')
        self.assertEqual(unauth.status_code, 401)
        self.customer_token()
        invalid = self.client.post(API + 'customer/orders/1/cancellation/', {'reason': '   '}, format='json')
        self.assertEqual(invalid.status_code, 400)
        own = self.make_order(status=Order.OrderStatus.CONFIRMED)
        other = User.objects.create_user(
            email='other-customer@example.test', password='Valid!Xy9281',
            role=User.Role.CUSTOMER, account_status=User.AccountStatus.ACTIVE,
            is_email_verified=True,
        )
        foreign = self.make_order(user=other)
        before_history = OrderStatusHistory.objects.filter(order=own).count()
        not_owner = self.client.post(API + f'customer/orders/{foreign.pk}/cancellation/', {'reason': 'Please cancel'}, format='json')
        self.assertEqual(not_owner.status_code, 404)
        shipped = self.make_order(status=Order.OrderStatus.SHIPPED)
        ineligible = self.client.post(API + f'customer/orders/{shipped.pk}/cancellation/', {'reason': 'Please cancel'}, format='json')
        self.assertEqual(ineligible.status_code, 400)
        created = self.client.post(API + f'customer/orders/{own.pk}/cancellation/', {'reason': 'Changed my mind'}, format='json')
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data['cancellation_status'], OrderCancellation.CancellationStatus.REQUESTED)
        self.assertEqual(OrderCancellation.objects.filter(order=own).count(), 1)
        own.refresh_from_db()
        self.assertEqual(own.status, Order.OrderStatus.CONFIRMED)
        self.assertEqual(OrderStatusHistory.objects.filter(order=own).count(), before_history)
        duplicate = self.client.post(API + f'customer/orders/{own.pk}/cancellation/', {'reason': 'Again'}, format='json')
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(OrderCancellation.objects.filter(order=own).count(), 1)

    def test_customer_return_creation_validation_and_image_upload(self):
        from io import BytesIO
        from PIL import Image
        from django.core.files.storage import default_storage
        from django.core.files.uploadedfile import SimpleUploadedFile
        from orders.models import ReturnRequestItem, ReturnRequestImage

        self.assertEqual(self.client.post(API + 'customer/orders/1/return-requests/', {}, format='json').status_code, 401)
        self.customer_token()
        order = self.make_order(status=Order.OrderStatus.DELIVERED)
        first = OrderItem.objects.create(order=order, product=self.product, product_name=self.product.name, quantity=2, unit_price=Decimal('120.00'), total_price=Decimal('240.00'))
        second = OrderItem.objects.create(order=order, product=self.product, product_name=self.product.name, quantity=3, unit_price=Decimal('120.00'), total_price=Decimal('360.00'))
        other_order = self.make_order(status=Order.OrderStatus.DELIVERED)
        foreign_item = OrderItem.objects.create(order=other_order, product=self.product, product_name=self.product.name, quantity=1, unit_price=Decimal('120.00'), total_price=Decimal('120.00'))
        base = API + f'customer/orders/{order.pk}/return-requests/'
        self.assertEqual(self.client.post(base, {'reason': 'Damaged', 'items': []}, format='json').status_code, 400)
        self.assertEqual(self.client.post(base, {'reason': 'Damaged', 'items': [{'order_item': foreign_item.pk, 'quantity': 1}]}, format='json').status_code, 400)
        self.assertEqual(self.client.post(base, {'reason': 'Damaged', 'items': [{'order_item': first.pk, 'quantity': 3}]}, format='json').status_code, 400)
        self.assertEqual(self.client.post(base, {'reason': 'Damaged', 'items': [{'order_item': first.pk, 'quantity': 1}, {'order_item': first.pk, 'quantity': 1}]}, format='json').status_code, 400)
        not_delivered = self.make_order(status=Order.OrderStatus.SHIPPED)
        self.assertEqual(self.client.post(API + f'customer/orders/{not_delivered.pk}/return-requests/', {'reason': 'Damaged', 'items': [{'order_item': first.pk, 'quantity': 1}]}, format='json').status_code, 400)
        history_before = OrderStatusHistory.objects.filter(order=order).count()
        created = self.client.post(base, {'reason': 'Damaged item', 'items': [{'order_item': first.pk, 'quantity': 1, 'reason': 'Screen cracked'}]}, format='json')
        self.assertEqual(created.status_code, 201, created.data)
        return_request = ReturnRequest.objects.get(pk=created.data['id'])
        line = ReturnRequestItem.objects.get(return_request=return_request)
        self.assertEqual((return_request.customer_id, return_request.order_id, line.order_item_id, line.quantity), (self.customer.pk, order.pk, first.pk, 1))
        self.assertEqual(return_request.status, ReturnRequest.ReturnStatus.REQUESTED)
        order.refresh_from_db()
        self.assertEqual(order.status, Order.OrderStatus.DELIVERED)
        self.assertEqual(OrderStatusHistory.objects.filter(order=order).count(), history_before)
        duplicate = self.client.post(base, {'reason': 'Again', 'items': [{'order_item': first.pk, 'quantity': 1}]}, format='json')
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(ReturnRequest.objects.filter(order=order).count(), 1)
        buffer = BytesIO()
        Image.new('RGB', (3, 3), 'blue').save(buffer, format='PNG')
        upload = SimpleUploadedFile('return-proof.png', buffer.getvalue(), content_type='image/png')
        image_response = self.client.post(API + f'customer/return-request-items/{line.pk}/images/', {'image': upload}, format='multipart')
        self.assertEqual(image_response.status_code, 201, image_response.data)
        self.assertEqual(ReturnRequestImage.objects.filter(return_item=line).count(), 1)
        stored_name = ReturnRequestImage.objects.get(return_item=line).image.name
        self.assertEqual(default_storage.exists(stored_name), True)
        default_storage.delete(stored_name)
        invalid_upload = self.client.post(API + f'customer/return-request-items/{line.pk}/images/', {'image': SimpleUploadedFile('bad.png', b'not an image', content_type='image/png')}, format='multipart')
        self.assertEqual(invalid_upload.status_code, 400)
        self.assertEqual(ReturnRequestImage.objects.filter(return_item=line).count(), 1)
        other = User.objects.create_user(email='return-other@example.test', password='Valid!Xy9281', role=User.Role.CUSTOMER, account_status=User.AccountStatus.ACTIVE, is_email_verified=True)
        foreign_request = ReturnRequest.objects.create(order=other_order, customer=other, reason='Other')
        foreign_line = ReturnRequestItem.objects.create(return_request=foreign_request, order_item=foreign_item, quantity=1)
        denied_image = self.client.post(API + f'customer/return-request-items/{foreign_line.pk}/images/', {'image': SimpleUploadedFile('again.png', buffer.getvalue(), content_type='image/png')}, format='multipart')
        self.assertEqual(denied_image.status_code, 404)
