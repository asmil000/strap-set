
from django.urls import path
from orders.views import (
    AdminOrderDetailView,
    AdminOrderListView,
    AdminOrderStatusHistoryView,
    AdminOrderStatusUpdateView,
    AdminReturnRequestListView,
    AdminReturnRequestUpdateView,
    AdminShipmentCreateUpdateView,
    CustomerCheckoutView,
    CustomerMyOrdersView,
    CustomerOrderCreateView,
    CustomerOrderInvoiceView,
    CustomerOrderCancellationCreateView,
    CustomerReturnRequestCreateView,
    CustomerReturnRequestImageCreateView,
)

urlpatterns = [
    path("customer/checkout/", CustomerCheckoutView.as_view(), name="customer-checkout"),
    path("customer/orders/", CustomerOrderCreateView.as_view(), name="customer-order-create"),
    path("customer/my-orders/", CustomerMyOrdersView.as_view(), name="customer-my-orders"),

    path(
        "customer/orders/<int:order_id>/invoice/",
        CustomerOrderInvoiceView.as_view(),
        name="customer-order-invoice"
    ),
    path(
        "customer/orders/<int:order_id>/cancellation/",
        CustomerOrderCancellationCreateView.as_view(),
        name="customer-order-cancellation-create"
    ),
    path(
        "customer/orders/<int:order_id>/return-requests/",
        CustomerReturnRequestCreateView.as_view(),
        name="customer-return-request-create"
    ),
    path(
        "customer/return-request-items/<int:item_id>/images/",
        CustomerReturnRequestImageCreateView.as_view(),
        name="customer-return-request-image-create"
    ),

    path("admin/orders/", AdminOrderListView.as_view(), name="admin-orders"),
    path("admin/orders/<int:pk>/", AdminOrderDetailView.as_view(), name="admin-order-detail"),
    path("admin/orders/<int:pk>/status/", AdminOrderStatusUpdateView.as_view(), name="admin-order-status-update"),
    path("admin/orders/<int:order_id>/history/", AdminOrderStatusHistoryView.as_view(), name="admin-order-status-history"),

    path("admin/return-requests/", AdminReturnRequestListView.as_view(), name="admin-return-requests"),
    path("admin/return-requests/<int:pk>/", AdminReturnRequestUpdateView.as_view(), name="admin-return-request-update"),

    path("admin/shipments/create/", AdminShipmentCreateUpdateView.as_view(), name="admin-shipment-create"),
    path("admin/shipments/<int:pk>/", AdminShipmentCreateUpdateView.as_view(), name="admin-shipment-update"),
]
