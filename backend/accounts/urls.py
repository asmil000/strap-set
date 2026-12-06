"""API URL compatibility aggregator. Feature routes keep their original strings."""
from accounts.auth_urls import urlpatterns as accounts_patterns
from products.urls import urlpatterns as products_patterns
from cart.urls import urlpatterns as cart_patterns
from promotions.urls import urlpatterns as promotions_patterns
from orders.urls import urlpatterns as orders_patterns
from payments.urls import urlpatterns as payments_patterns

urlpatterns = [
    *accounts_patterns,
    *products_patterns,
    *cart_patterns,
    *promotions_patterns,
    *orders_patterns,
    *payments_patterns,
]
