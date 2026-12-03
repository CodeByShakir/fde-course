from datetime import timedelta
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import selectinload
from sqlmodel import Session, col, select

from .models import (
    Category,
    CategoryCreate,
    CategoryUpdate,
    City,
    Customer,
    Order,
    OrderCreate,
    OrderItem,
    OrderItemCreate,
    OrderStatus,
    OrderUpdate,
    Product,
    ProductCreate,
    ProductUpdate,
    Supplier,
    utc_now,
)

FREE_DELIVERY_THRESHOLD = Decimal("2500")
STANDARD_DELIVERY_FEE = Decimal("150")


# ----------------------------------------------------------------------------
# CATEGORIES & SUPPLIERS
# ----------------------------------------------------------------------------


def list_categories(session: Session) -> list[Category]:
    statement = (
        select(Category)
        .where(col(Category.deleted_at).is_(None))
        .order_by(col(Category.category_id))
    )
    return list(session.exec(statement).all())


def get_category(session: Session, category_id: int) -> Category | None:
    category = session.get(Category, category_id)
    if category is None or category.deleted_at is not None:
        return None
    return category


def get_category_by_name(session: Session, name: str) -> Category | None:
    # WHY func.lower + deleted_at IS NULL: Checks active categories
    # case-insensitively without treating `%` or `_` as wildcards.
    statement = select(Category).where(
        func.lower(Category.name) == name.lower(),
        col(Category.deleted_at).is_(None),
    )
    return session.exec(statement).first()


def create_category(session: Session, payload: CategoryCreate) -> Category:
    # WHY restore soft-deleted match: `categories.name` has a UNIQUE constraint
    # in PostgreSQL, so re-creating a previously soft-deleted aisle restores it.
    archived = session.exec(
        select(Category).where(
            func.lower(Category.name) == payload.name.lower(),
            col(Category.deleted_at).is_not(None),
        )
    ).first()
    if archived is not None:
        archived.name = payload.name
        archived.deleted_at = None
        session.add(archived)
        session.commit()
        session.refresh(archived)
        return archived

    # WHY model_validate: Validates `payload` against the `Category` table
    # schema before inserting so only clean, typed data reaches PostgreSQL.
    category = Category.model_validate(payload)
    session.add(category)
    session.commit()
    session.refresh(category)
    return category


def update_category(
    session: Session, category: Category, payload: CategoryUpdate
) -> Category:
    # WHY exclude_unset=True: Only updates fields actually sent in the PATCH
    # request, leaving omitted fields untouched.
    category.sqlmodel_update(payload.model_dump(exclude_unset=True))
    session.add(category)
    session.commit()
    session.refresh(category)
    return category


def delete_category(session: Session, category: Category) -> None:
    # WHY soft delete: Sets `deleted_at` instead of removing the row so
    # existing products and historical orders stay intact without FK errors.
    category.deleted_at = utc_now()
    session.add(category)
    session.commit()


def list_suppliers(session: Session) -> list[Supplier]:
    statement = select(Supplier).order_by(col(Supplier.supplier_id))
    return list(session.exec(statement).all())


# ----------------------------------------------------------------------------
# PRODUCTS
# ----------------------------------------------------------------------------


def list_products(
    session: Session,
    *,
    category_id: int | None = None,
    search: str | None = None,
    in_stock: bool | None = None,
    limit: int = 20,
    offset: int = 0,
) -> list[Product]:
    statement = select(Product).where(col(Product.deleted_at).is_(None))

    if category_id is not None:
        statement = statement.where(Product.category_id == category_id)
    if search is not None:
        statement = statement.where(col(Product.name).ilike(f"%{search}%"))
    if in_stock is True:
        statement = statement.where(Product.stock_quantity > 0)
    if in_stock is False:
        statement = statement.where(Product.stock_quantity == 0)

    statement = (
        statement.order_by(col(Product.product_id)).offset(offset).limit(limit)
    )
    return list(session.exec(statement).all())


def get_product(session: Session, product_id: int) -> Product | None:
    product = session.get(Product, product_id)
    if product is None or product.deleted_at is not None:
        return None
    return product


def create_product(session: Session, payload: ProductCreate) -> Product:
    product = Product.model_validate(payload)
    # Default image_url to the category photo and image_alt to product name
    # when not explicitly provided.
    if not product.image_url:
        category = session.get(Category, product.category_id)
        if category is not None:
            slug = category.name.strip().lower().replace(" ", "-")
            product.image_url = f"/static/images/categories/{slug}.jpg"
    if not product.image_alt:
        product.image_alt = product.name

    session.add(product)
    session.commit()
    session.refresh(product)
    return product


def update_product(
    session: Session, product: Product, payload: ProductUpdate
) -> Product:
    product.sqlmodel_update(payload.model_dump(exclude_unset=True))
    session.add(product)
    session.commit()
    session.refresh(product)
    return product


def delete_product(session: Session, product: Product) -> None:
    # WHY soft delete: Preserves historical `order_items` and `reviews` rows.
    product.deleted_at = utc_now()
    session.add(product)
    session.commit()


# ----------------------------------------------------------------------------
# ORDERS
# ----------------------------------------------------------------------------


def list_orders(
    session: Session,
    *,
    customer_id: int | None = None,
    order_status: OrderStatus | None = None,
    city: str | None = None,
    limit: int = 20,
    offset: int = 0,
) -> list[Order]:
    statement = (
        select(Order)
        .options(selectinload(Order.customer))  # type: ignore[arg-type]
        .where(col(Order.deleted_at).is_(None))
    )

    if customer_id is not None:
        statement = statement.where(Order.customer_id == customer_id)
    if order_status is not None:
        statement = statement.where(Order.status == order_status)
    if city is not None:
        statement = statement.join(Customer).join(City).where(City.name == city)

    statement = (
        statement.order_by(col(Order.order_id).desc())
        .offset(offset)
        .limit(limit)
    )
    return list(session.exec(statement).all())


def get_order(session: Session, order_id: int) -> Order | None:
    statement = (
        select(Order)
        .options(
            selectinload(Order.customer),  # type: ignore[arg-type]
            selectinload(Order.items).selectinload(OrderItem.product),  # type: ignore[arg-type]
        )
        .where(Order.order_id == order_id, col(Order.deleted_at).is_(None))
    )
    return session.exec(statement).first()


def _merge_duplicate_items(
    raw_items: list[OrderItemCreate],
) -> dict[int, int]:
    # WHY merge by product_id: `order_items` uses `(order_id, product_id)` as
    # its primary key, so duplicate product lines are summed into one row.
    quantities_by_product: dict[int, int] = {}
    for item in raw_items:
        previous = quantities_by_product.get(item.product_id, 0)
        quantities_by_product[item.product_id] = previous + item.quantity
    return quantities_by_product


def _build_order_items(
    session: Session, raw_items: list[OrderItemCreate]
) -> tuple[list[OrderItem], Decimal]:
    quantities_by_product = _merge_duplicate_items(raw_items)
    built_items: list[OrderItem] = []
    subtotal = Decimal("0")

    for product_id, quantity in quantities_by_product.items():
        product = session.get(Product, product_id)
        if product is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Product #{product_id} not found.",
            )
        line_item = OrderItem(
            product_id=product_id,
            quantity=quantity,
            unit_price=product.unit_price,
        )
        built_items.append(line_item)
        subtotal += product.unit_price * quantity

    return built_items, subtotal


def _sync_delivered_timestamp(order: Order) -> None:
    # WHY: PostgreSQL enforces two CHECK constraints on `orders`:
    #   1) `(status = 'delivered') = (delivered_at IS NOT NULL)`
    #   2) `delivered_at > ordered_at`
    if order.status == OrderStatus.delivered:
        if order.delivered_at is None:
            now = utc_now()
            minimum_valid = order.ordered_at + timedelta(seconds=1)
            order.delivered_at = max(now, minimum_valid)
    else:
        order.delivered_at = None


def create_order(session: Session, payload: OrderCreate) -> Order:
    customer = session.get(Customer, payload.customer_id)
    if customer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Customer #{payload.customer_id} not found.",
        )

    order_items, subtotal = _build_order_items(session, payload.items)
    if payload.delivery_fee is not None:
        delivery_fee = payload.delivery_fee
    elif subtotal >= FREE_DELIVERY_THRESHOLD:
        delivery_fee = Decimal("0")
    else:
        delivery_fee = STANDARD_DELIVERY_FEE

    order = Order(
        customer_id=payload.customer_id,
        ordered_at=utc_now(),
        status=payload.status,
        delivery_fee=delivery_fee,
        items=order_items,
    )
    _sync_delivered_timestamp(order)

    session.add(order)
    session.commit()
    assert order.order_id is not None
    loaded = get_order(session, order.order_id)
    assert loaded is not None
    return loaded


def update_order(
    session: Session, order: Order, payload: OrderUpdate
) -> Order:
    if payload.status is not None:
        order.status = payload.status
    if payload.delivery_fee is not None:
        order.delivery_fee = payload.delivery_fee

    if payload.items is not None:
        new_items, subtotal = _build_order_items(session, payload.items)
        order.items.clear()
        session.flush()
        order.items.extend(new_items)
        if payload.delivery_fee is None:
            order.delivery_fee = (
                Decimal("0")
                if subtotal >= FREE_DELIVERY_THRESHOLD
                else STANDARD_DELIVERY_FEE
            )

    _sync_delivered_timestamp(order)
    session.add(order)
    session.commit()
    assert order.order_id is not None
    loaded = get_order(session, order.order_id)
    assert loaded is not None
    return loaded


def delete_order(session: Session, order: Order) -> None:
    # WHY soft delete: Marks the order archived via `deleted_at` while keeping
    # payment, review, and order_items history intact in PostgreSQL.
    order.deleted_at = utc_now()
    session.add(order)
    session.commit()
